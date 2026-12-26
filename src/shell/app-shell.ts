// The app shell (DESIGN.md → Layouts): the top app bar (title, ‹, the chat's picture and ⋯), the tab bar on a phone
// and the rail on desktop, the page area between them, tucking the tabs away in a chat, and following the keyboard.
// One Shell exists while Pocket Tavern's shell is on; currentShell() returns it.
import { closeCharacterLibrary } from '../compat/character-library.ts';
import { h, mark, unmark } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { isShown, scheduleHistorySync } from '../shell/history.ts';
import { IS_IOS, isTypingField, keyboardUp } from '../shell/layout.ts';
import { closedPage, closeOwnPage, currentOwnPage, homeScreenOpen, isOwnPage, pageSpec, refreshOwnPage, scrollHomeToTop, scrollOwnPageToTop } from '../shell/page.ts';
import { activeTabs, backFromPage, characterCardShown, closeDrawers, closePages, currentPageId, drawerById, extensionDrawers, goHome, openPage, pageInfo, placeOf, showCharacterList } from '../shell/pages.ts';
import { changeRoom, endLeaving, enter, glide, glides, leave, roomOf } from '../shell/moves.ts';
import type { Move } from '../shell/moves.ts';
import { closeSheet, currentSheet } from '../shell/sheet.ts';
import { isScene, sceneKnown, toggleScene } from '../features/scene.ts';
import { attachRailTabDrag, attachSidebarHeaderDrag, closeFloatingWindow, floatingTabIds, focusFloatingWindow, isFloatingWindowOpen, openFloatingWindow, syncFloatingWindowHeaders, teardownFloatingWindows, wasRecentWindowDrag } from '../shell/windows.ts';
import { leavePromptEditor, promptEditor, promptEditorMode, promptEditorOpen, promptFull, setPromptFull, promptsOffered, syncPresetTabs } from '../st/ai.ts';
import { leaveSelecting, selectingCharacters } from '../st/character-select.ts';
import { checkCardPeek, characterTarget, editCharacter, openCharacterPage, syncCharacterPage } from '../st/characters.ts';
import { shieldFromDrawerAutoClose } from '../st/drawers.ts';
import { closeLoreEntry, editedLorebook, openLoreEntry, syncLorebookMode, wiPage } from '../st/lorebooks.ts';
import { addSliderSteppers, closePageSection, describeExtensions, describeSettings, openSettingSearch, PAGE_SECTIONS, pageSections } from '../st/settings.ts';
import { SEARCH_PAGES } from '../st/setting-items.ts';
import { fillRanges } from '../st/slider-fill.ts';
import { TT_AGENT } from '../compat/tauritavern.ts';
import { AI_PAGES } from '../views/ai.ts';
import { CHAT_PAGES } from '../views/settings.ts';
import { loreOptions } from '../features/lore/options.ts';
import { LOREBOOK_PAGE } from '../views/lorebooks.ts';
import { composer } from '../views/message-box.ts';
import { atBottom } from '../views/messages.ts';
import { filledIcon } from '../ui/icons.ts';
import { CHARACTER_LIST, CHARACTER_PANEL, CHAT_SHELL, GROUP_CHATS_BLOCK, openPageContent, PAGE_DRAWERS, SELECTED_CHAR_BUTTON, TOP_DRAWERS, TOP_SETTINGS_HOLDER } from '../st/selectors.ts';
import { safe } from '../core/lifecycle.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'app shell';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'EASE' | 'active' | 'askAboutReplies' | 'askAnything' | 'buzz' | 'context' | 'isConnected' | 'isWide' | 'lorebookUiOn' | 'motionAllowed' | 'settings' | 'ui' | 'chatsHome' | 'endStartWindow' | 'ensureHomeSoon' | 'openChatMenu' | 'openPromptsFromChat' | 'syncThemeNotes'> = null!;

export function setupAppShell(supplied: typeof deps) {
    deps = supplied;
}


/** The shell while it is on, or null. */
let shell: Shell | null = null;

export function currentShell() {
    return shell;
}

/**
 * Immersive Focus mode: hides the rail/panel on desktop; on a phone the chat takes the whole screen (the
 * browser's own bars too, where it allows a page to go full screen) without the top bar and the tabs.
 */
export function isFocusMode() {
    return document.documentElement.classList.contains('pt-focus-mode');
}

/** Whether Pocket Tavern put the page in full screen (so only then does it take it out again). */
const fullscreen = { ours: false };

const fullscreenElement = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;

function enterFullscreen() {
    const root = document.documentElement;
    const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
    // iPhone Safari has no full screen for pages: Focus mode then hides Pocket Tavern's bars only.
    if (!request || fullscreenElement()) return;
    fullscreen.ours = true;
    try {
        request.call(root, { navigationUI: 'hide' })?.catch?.(() => { fullscreen.ours = false; });
    } catch {
        fullscreen.ours = false;
    }
}

function leaveFullscreen() {
    if (!fullscreen.ours) return;
    fullscreen.ours = false;
    const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
    if (!exit || !fullscreenElement()) return;
    try {
        exit.call(document)?.catch?.(() => {});
    } catch {
        // Already out of full screen.
    }
}

export function setFocusMode(on: boolean) {
    const root = document.documentElement;
    const want = !!on && !!shell?.inChat;
    if (root.classList.contains('pt-focus-mode') === want) return;
    const wide = !!deps?.isWide();
    if (want && wide) closePages();
    // Asked for while the tap is still being handled: browsers allow full screen only then.
    if (want && !wide) enterFullscreen();
    root.classList.toggle('pt-focus-mode', want);
    shell?.syncFocusControls();
    if (!wide) shell?.syncTuck(true);
    // Back ends Focus mode (src/shell/history.ts counts it as a layer).
    scheduleHistorySync();
}

export function toggleFocusMode() {
    setFocusMode(!isFocusMode());
}

/** What is on the screen, for choosing the move to the next thing (src/shell/moves.ts). */
interface Scene { place: string | null; depth: number; key: string; page: string | null; part: string }

function moveBetween(from: Scene, to: Scene): Move {
    if (from.place !== to.place || from.depth === to.depth) return 'tab';
    return to.depth > from.depth ? 'push' : 'back';
}

class Shell {
    declare lastHeadIcon: string | null;
    /** Whether the AI page on screen was drawn with a connection; null while another page shows. */
    declare aiConnected: boolean | null;
    declare lastDecoratedPage: string | null;
    declare lastRenderedPage: string | null | undefined;
    /** SillyTavern's page that is sliding away. */
    declare leavingPage: string | null | undefined;
    /** What the last render showed (see scene), so a change of it is one of the moves. */
    declare lastScene: Scene | null;
    declare cardObserver: MutationObserver | null;
    declare lastPage: string | null;
    declare glideLand: (() => void) | null;
    declare glide: Animation | null;
    declare lastFocusOn: boolean;
    declare onFullscreenChange: () => void;
    declare onPanelClick: (event: MouseEvent) => void;
    declare jumpAt: number;
    /** SillyTavern put a card in place of the list of characters, and the last press was inside that panel (keepList). */
    declare listTaken: boolean;
    declare pressedPanel: boolean;
    declare onPress: (event: PointerEvent) => void;
    declare tabCount: number;
    declare tabbar: HTMLElement;
    declare tabs: Map<string, HTMLButtonElement>;
    declare focusExit: HTMLElement;
    declare appbar: HTMLElement;
    declare deskChat: HTMLElement;
    declare deskMenu: HTMLElement;
    declare deskFocus: HTMLElement;
    declare deskScene: HTMLElement;
    declare sceneBtn: HTMLElement;
    declare promptsBtn: HTMLElement;
    declare deskPrompts: HTMLElement;
    declare deskWho: HTMLElement;
    declare deskTitle: HTMLElement;
    declare deskAvatar: HTMLElement;
    declare deskHome: HTMLElement;
    declare mainSlot: HTMLElement;
    declare panelSlot: HTMLElement;
    declare panelSlotTitle: HTMLElement;
    declare panelPopout: HTMLElement;
    declare popoutBtn: HTMLElement;
    declare menu: HTMLElement;
    declare focusBtn: HTMLElement;
    declare home: HTMLElement;
    declare search: HTMLElement;
    declare assist: HTMLElement;
    declare railAssist: HTMLElement;
    declare who: HTMLButtonElement;
    declare subEl: HTMLElement;
    declare titleEl: HTMLElement;
    declare avatar: HTMLElement;
    declare back: HTMLElement;
    declare onFocusOut: () => number;
    declare onChatWheel: () => void;
    declare onChatTouchMove: (event: TouchEvent) => void;
    declare onChatTouchStart: (event: TouchEvent) => void;
    declare touchY: number | null;
    declare inChat: boolean;
    declare tuckPending: boolean;
    declare tabsOut: boolean;
    declare onFocusIn: (event: FocusEvent) => void;
    declare lastHeight: number;
    declare onResize: () => void;
    declare timers: Set<number>;
    /** The page each place was last on (AI → Presets…), so coming back opens it again. */
    declare lastInPlace: Record<string, string>;
    declare destroyed: boolean;
    declare watchedDrawers: WeakSet<Element>;
    declare drawerObserver: MutationObserver | null;
    declare settleTimer: number;
    constructor() {
        this.drawerObserver = null;
        this.watchedDrawers = new WeakSet();
        this.destroyed = false;
        this.aiConnected = null;
        /** The page each place was last on (AI → Presets…), so coming back opens it again. */
        this.lastInPlace = {};
        this.timers = new Set();
        // Checked right away on resize, before the frame is drawn: the tab bar
        // steps aside and the chat starts its slide in the frame the window
        // changes, so there is one move, not two.
        this.onResize = safe(SOURCE, () => {
            if (this.destroyed) return;
            this.checkKeyboard();
            // The rail's tabs change height with the window.
        });
        this.lastHeight = window.innerHeight;
        this.onFocusIn = safe(SOURCE, (event: FocusEvent) => {
            if (this.destroyed) return;
            if (isTypingField(event.target as Element)) this.after(400, () => this.checkKeyboard());
            // Writing a message: the tabs go away again. With the on-screen
            // keyboard they go when it opens (one move, not two); with a
            // hardware keyboard there is no keyboard to wait for.
            if ((event.target as Element)?.id === 'send_textarea' && this.tabsOut) {
                this.tabsOut = false;
                this.tuckPending = true;
                this.after(500, () => {
                    if (!this.tuckPending) return;
                    this.tuckPending = false;
                    this.syncTuck(true);
                });
            }
        });
        this.tabsOut = false;
        this.inChat = false;
        this.touchY = null;
        // Scrolling the chat with a finger or the wheel tucks the tabs away again
        // (not the chat moving by itself while a reply streams in).
        this.onChatTouchStart = safe(SOURCE, (event: TouchEvent) => {
            this.touchY = event.touches[0]?.clientY ?? null;
        });
        this.onChatTouchMove = safe(SOURCE, (event: TouchEvent) => {
            if (this.touchY === null || !this.tabsOut) return;
            if (Math.abs((event.touches[0]?.clientY ?? this.touchY) - this.touchY) > 24) this.tuckAgain();
        });
        this.onChatWheel = safe(SOURCE, () => this.tuckAgain());
        this.onFocusOut = safe(SOURCE, () => this.after(0, () => this.checkKeyboard()));
        this.build();
    }

    after(ms: number, fn: () => void) {
        const id = window.setTimeout(safe(SOURCE, () => {
            this.timers.delete(id);
            if (!this.destroyed) fn();
        }), ms);
        this.timers.add(id);
        return id;
    }

    build() {
        // ---- top app bar
        this.back = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-back',
            'aria-label': 'Back',
            // Step back one level: prompt full-screen / dirty check first, then open lorebook entry, then settings section, then page.
            onclick: () => {
                if (promptEditorOpen()) {
                    if (promptFull()) setPromptFull(false);
                    else leavePromptEditor();
                    return;
                }
                if (openLoreEntry()) {
                    closeLoreEntry();
                    return;
                }
                if (!currentPageId() && closeCharacterLibrary()) return;
                // In a chat (phone): back to the Chats home.
                if (!currentPageId() && this.inChat) {
                    goHome();
                    return;
                }
                if (!closePageSection()) backFromPage();
            },
        }, [deps.ui('arrow-left')]);
        this.avatar = h('span', { class: 'pt-ab-avatar', 'aria-hidden': 'true' });
        this.titleEl = h('span', { class: 'pt-ab-title' });
        this.subEl = h('span', { class: 'pt-ab-sub' });
        this.who = h('button', { type: 'button', class: 'pt-ab-who', onclick: () => this.onWhoClick() }, [
            this.avatar,
            h('span', { class: 'pt-ab-text' }, [this.titleEl, this.subEl]),
        ]);
        this.search = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-search',
            'aria-label': t('Find a setting'),
            title: t('Find a setting'),
            onclick: () => openSettingSearch(),
        }, [deps.ui('search')]);
        // The assistant: its first page from Chats on a phone, how the AI answers on the AI's pages (DESIGN.md → The assistant).
        this.assist = h('button', { type: 'button', class: 'pt-ab-btn pt-ab-assist', hidden: true, 'aria-label': t('Assistant'), title: t('Assistant'), onclick: () => (AI_PAGES.includes(currentPageId() ?? '') ? deps.askAboutReplies : deps.askAnything)()?.() }, [deps.ui('bot')]);
        // Back to the Chats home: closes the chat (SillyTavern's own Close chat). Desktop; a phone has ‹.
        this.home = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-home',
            'aria-label': 'Close the chat',
            title: 'Close the chat',
            onclick: () => goHome(),
        }, [deps.ui('home')]);
        // Focus mode toggle in the chat's header (and in its ⋯); while it is on, a phone shows a floating exit pill.
        this.focusBtn = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-focus',
            'aria-label': t('Focus mode'),
            title: t('Focus mode'),
            'aria-pressed': 'false',
            onclick: () => {
                deps.buzz(6);
                toggleFocusMode();
            },
        }, [deps.ui('maximize')]);
        // Between a scene and a chat, for a chat that is one (DESIGN.md → Scene view).
        const sceneButton = () => h('button', { type: 'button', class: 'pt-ab-btn pt-ab-scene', hidden: true, onclick: toggleScene });
        this.sceneBtn = sceneButton();
        this.deskScene = sceneButton();
        // The preset's prompts, for people who change them often (a switch, off at first).
        const promptsButton = () => h('button', { type: 'button', class: 'pt-ab-btn pt-ab-prompts', hidden: true, 'aria-label': t('Prompts'), title: t('Prompts'), onclick: () => deps.openPromptsFromChat() }, [deps.ui('list')]);
        this.promptsBtn = promptsButton();
        this.deskPrompts = promptsButton();
        // The chat's ⋯ menu: everything about the open chat (DESIGN.md → The chat).
        this.menu = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-menu',
            'aria-label': 'Chat menu',
            title: 'Chat menu',
            onclick: () => deps.openChatMenu(),
        }, [deps.ui('ellipsis')]);
        // Desktop sidebar pop-out buttons: one click turns the open sidebar into a floating window.
        this.popoutBtn = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-popout',
            'aria-label': t('Open as floating window'),
            title: t('Open as floating window (or drag any tab)'),
            hidden: true,
            onclick: () => {
                const open = currentPageId();
                if (open) openFloatingWindow(open);
            },
        }, [deps.ui('pip')]);
        this.panelPopout = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-popout pt-ab-panel-popout',
            'aria-label': t('Open as floating window'),
            title: t('Open as floating window (or drag any tab)'),
            onclick: () => openFloatingWindow('pt-chats'),
        }, [deps.ui('pip')]);
        // Desktop split-view column headers (DESIGN.md → Desktop navigation):
        // - panelSlot labels the Chats page beside a chat;
        // - mainSlot holds the primary bar controls (panel header for other pages, chat header otherwise);
        // - deskChat keeps the open chat's own header visible over the chat while another panel is open.
        this.panelSlotTitle = h('span', { class: 'pt-ab-panel-title', text: 'Chats' });
        this.panelSlot = h('div', { class: 'pt-ab-panel-slot' }, [this.panelSlotTitle, this.panelPopout]);
        this.mainSlot = h('div', { class: 'pt-ab-main' }, [this.back, this.home, this.who, this.assist, this.search, this.popoutBtn, this.sceneBtn, this.promptsBtn, this.focusBtn, this.menu]);
        attachSidebarHeaderDrag(this.panelSlot, () => (currentPageId() === 'pt-chats' ? 'pt-chats' : null));
        attachSidebarHeaderDrag(this.mainSlot, () => {
            const id = currentPageId();
            return id && id !== 'pt-chats' && id !== TT_AGENT ? id : null;
        });

        this.deskHome = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-desk-home',
            'aria-label': 'Close the chat',
            title: 'Close the chat',
            hidden: true,
            onclick: () => goHome(),
        }, [deps.ui('home')]);
        this.deskAvatar = h('span', { class: 'pt-ab-avatar', 'aria-hidden': 'true' });
        this.deskTitle = h('span', { class: 'pt-ab-desk-title' });
        this.deskWho = h('button', { type: 'button', class: 'pt-ab-desk-who', hidden: true, onclick: () => this.onDeskWhoClick() }, [
            this.deskAvatar,
            h('span', { class: 'pt-ab-text' }, [this.deskTitle]),
        ]);
        this.deskFocus = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-desk-focus',
            'aria-label': t('Focus mode'),
            title: t('Focus mode'),
            'aria-pressed': 'false',
            hidden: true,
            onclick: () => {
                deps.buzz(6);
                toggleFocusMode();
            },
        }, [deps.ui('maximize')]);
        this.deskMenu = h('button', {
            type: 'button',
            class: 'pt-ab-btn pt-ab-desk-menu',
            'aria-label': 'Chat menu',
            title: 'Chat menu',
            hidden: true,
            onclick: () => deps.openChatMenu(),
        }, [deps.ui('ellipsis')]);
        this.deskChat = h('div', { class: 'pt-ab-desk-chat', hidden: true }, [this.deskHome, this.deskWho, this.deskScene, this.deskPrompts, this.deskFocus, this.deskMenu]);
        this.appbar = h('header', { id: 'pt-appbar', class: 'pt-appbar', 'data-pt': '1' }, [this.panelSlot, this.mainSlot, this.deskChat]);

        // Phone floating exit pill while Focus mode hides the top bar.
        this.focusExit = h('button', {
            type: 'button',
            id: 'pt-focus-exit',
            class: 'pt-focus-exit pt-focus pt-press',
            'aria-label': t('Exit focus mode'),
            title: t('Exit focus mode'),
            'data-pt': '1',
            onclick: () => {
                deps.buzz(6);
                setFocusMode(false);
            },
        }, [deps.ui('minimize')]);

        // ---- bottom tab bar
        this.tabs = new Map();
        this.tabbar = h('nav', { id: 'pt-tabbar', class: 'pt-tabbar', 'aria-label': 'Main', 'data-pt': '1' });
        this.tabCount = 0;
        this.syncTabs();

        for (const el of [this.appbar, this.tabbar, this.focusExit]) shieldFromDrawerAutoClose(el);

        document.body.append(this.appbar, this.tabbar, this.focusExit);

        // The Characters page switches between list, editor and group views without events.
        // On a phone, picking someone from the list lands in their chat, like a messaging app.
        // On a computer the chat is already beside the page, so the page stays and shows their card.
        this.jumpAt = 0;
        this.onPanelClick = safe(SOURCE, event => {
            const entry = (event.target as Element).closest?.(`${CHARACTER_LIST} .character_select, ${CHARACTER_LIST} .group_select`);
            if (entry && !deps.isWide() && !(event.target as Element).closest('.ch_fav_icon, .tag')) {
                this.jumpAt = Date.now();
                // Tapping the character or group you are already chatting with does not change chats.
                const context = deps.context();
                const sameChar = entry.dataset.chid !== undefined && context.characterId !== undefined && String(entry.dataset.chid) === String(context.characterId);
                const sameGroup = entry.dataset.grid !== undefined && context.groupId !== undefined && String(entry.dataset.grid) === String(context.groupId);
                if (sameChar || sameGroup) this.after(200, closePages);
            }
            this.after(80, () => this.update());
        });
        document.getElementById('right-nav-panel')?.addEventListener('click', this.onPanelClick);
        // Whether the last press was in that panel: a sheet or dialog opened from it does not change the answer.
        this.listTaken = false;
        this.pressedPanel = false;
        this.onPress = safe(SOURCE, event => {
            const target = event.target as Element;
            if (target.closest?.('dialog')) return;
            this.pressedPanel = !!target.closest?.(CHARACTER_PANEL);
            if (this.pressedPanel) this.listTaken = false;
        });
        window.addEventListener('pointerdown', this.onPress, true);
        // SillyTavern shows a card, a group or the list by their style alone: the header and the move follow in the same frame.
        this.cardObserver = new MutationObserver(safe(SOURCE, () => {
            if (this.lastScene?.page !== 'rightNavHolder' || (this.lastScene.part === 'card') === characterCardShown()) return;
            this.listTaken = characterCardShown();
            // Before it is drawn: the list stays the list while a chat opens from Chats.
            if (deps.chatsHome().opening) this.keepList();
            this.update();
        }));
        for (const id of ['rm_ch_create_block', 'rm_group_chats_block', 'rm_characters_block']) {
            const block = document.getElementById(id);
            if (block) this.cardObserver.observe(block, { attributes: true, attributeFilter: ['style'] });
        }

        // Follow SillyTavern and third-party extensions adding, opening, moving or closing top-bar drawers
        // (extensions such as Every Text Line Editor append their .drawer after Pocket Tavern starts: issue #45).
        this.drawerObserver = new MutationObserver(safe(SOURCE, records => {
            // One page at a time: a drawer SillyTavern (or anyone) just opened replaces Pocket Tavern's own page.
            // (A drawer that is still closing keeps its open class for a moment; that must not count.)
            let opened = false;
            let drawersChanged = false;
            let relevant = false;
            for (const record of records) {
                if (record.type === 'childList') {
                    if ((record.target as Element).matches?.(TOP_SETTINGS_HOLDER)) {
                        for (const node of (record.addedNodes ?? []) as NodeListOf<Element>) {
                            if (node.nodeType === 1 && node.classList?.contains('drawer')) {
                                this.watchDrawer(node);
                                drawersChanged = true;
                                if (node.querySelector(':scope > .drawer-content.openDrawer')) {
                                    opened = true;
                                    relevant = true;
                                }
                            }
                        }
                        for (const node of (record.removedNodes ?? []) as NodeListOf<Element>) {
                            if (node.nodeType === 1 && node.classList?.contains('drawer')) {
                                drawersChanged = true;
                                relevant = true;
                            }
                        }
                    } else if ((record.target as Element).classList?.contains('drawer')) {
                        for (const node of (record.addedNodes ?? []) as NodeListOf<Element>) {
                            if (node.nodeType === 1 && node.classList?.contains('drawer-content')) {
                                this.watchDrawerContent(node);
                                relevant = true;
                                if (node.classList.contains('openDrawer')) opened = true;
                            }
                        }
                        for (const node of (record.removedNodes ?? []) as NodeListOf<Element>) {
                            if (node.nodeType === 1 && node.classList?.contains('drawer-content')) {
                                relevant = true;
                            }
                        }
                    }
                    continue;
                }
                relevant = true;
                if ((record.target as Element).classList.contains('openDrawer') && !String(record.oldValue ?? '').split(/\s+/).includes('openDrawer')) {
                    opened = true;
                }
            }
            if (drawersChanged && (currentOwnPage() === 'pt-extensions' || currentOwnPage() === 'pt-settings')) refreshOwnPage();
            if (!relevant) return;
            // While starting with no chat, SillyTavern reopens its locked Characters panel; the Chats page
            // stays instead. This runs before the browser draws, so the panel never shows.
            const reopened = opened && Date.now() < deps.chatsHome().startUntil && deps.context().getCurrentChatId?.() === undefined
                && records.some(record => (record.target as Element).id === 'right-nav-panel' && (record.target as Element).classList.contains('openDrawer'));
            if (reopened && currentOwnPage() === 'pt-chats') {
                closeDrawers();
                return;
            }
            // If SillyTavern itself opens a drawer that is currently floated, close its floating frame cleanly.
            for (const record of records) {
                if (record.type === 'attributes' && (record.target as Element).classList.contains('openDrawer') && (record.target as Element).classList.contains('pt-win-drawer')) {
                    const drawerId = (record.target as Element).closest('.drawer')?.id;
                    if (drawerId) closeFloatingWindow(drawerId);
                }
            }
            if (opened && currentOwnPage()) closeOwnPage(true);
            this.update();
            deps.ensureHomeSoon();
            scheduleHistorySync();
        }));
        const topHolder = document.querySelector(TOP_SETTINGS_HOLDER);
        if (topHolder) this.drawerObserver!.observe(topHolder, { childList: true });
        for (const drawer of document.querySelectorAll(TOP_DRAWERS)) this.watchDrawer(drawer);
        for (const content of document.querySelectorAll(PAGE_DRAWERS)) this.watchDrawerContent(content);
        window.addEventListener('resize', this.onResize);
        // Leaving full screen with the system's Back or Escape also leaves Focus mode.
        this.onFullscreenChange = safe(SOURCE, () => {
            if (!fullscreen.ours || fullscreenElement()) return;
            fullscreen.ours = false;
            setFocusMode(false);
        });
        for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, this.onFullscreenChange);
        document.addEventListener('focusin', this.onFocusIn);
        document.addEventListener('focusout', this.onFocusOut);
        const chat = document.getElementById('chat');
        chat?.addEventListener('touchstart', this.onChatTouchStart, { passive: true });
        chat?.addEventListener('touchmove', this.onChatTouchMove, { passive: true });
        chat?.addEventListener('wheel', this.onChatWheel, { passive: true });
        this.checkKeyboard();
        this.update();
    }

    watchDrawerContent(content: Element) {
        if (!content || this.watchedDrawers.has(content)) return;
        this.watchedDrawers.add(content);
        this.drawerObserver?.observe(content, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    }

    watchDrawer(drawer: Element) {
        if (!drawer || !drawer.classList?.contains('drawer') || this.watchedDrawers.has(drawer)) return;
        this.watchedDrawers.add(drawer);
        this.drawerObserver?.observe(drawer, { childList: true });
        for (const content of drawer.querySelectorAll(':scope > .drawer-content')) {
            this.watchDrawerContent(content);
        }
    }

    /**
     * In a chat the tab bar tucks away: it sat right under the message box and
     * caught taps meant for it. The arrow in the message box brings it back.
     */
    syncTuck(animate = false) {
        const root = document.documentElement;
        const can = this.inChat && tabsTuckable();
        if (!can) this.tabsOut = false;
        root.classList.toggle('pt-tabs-tuckable', can);
        // A phone's Focus mode puts the tabs away too.
        const focus = this.inChat && isFocusMode() && !deps.isWide();
        this.setTucked((can && !this.tabsOut) || focus, animate);
        syncTabsButton();
    }

    setTucked(on: boolean | undefined, animate: boolean) {
        const root = document.documentElement;
        if (root.classList.contains('pt-tabs-tucked') === on) return;
        // Leaving a chat for a full-screen page covers #chat: toggle the class without forcing two
        // synchronous full-chat layouts (scrollHeight read + scrollTop write) on every tab switch.
        if (!animate && !this.inChat) {
            root.classList.toggle('pt-tabs-tucked', on);
            return;
        }
        const form = document.getElementById('form_sheld');
        const chat = document.getElementById('chat');
        const glide = animate && deps.motionAllowed() && form && !root.classList.contains('pt-keyboard');
        const wasAtBottom = !!chat && (glide ? (chat.scrollHeight - chat.scrollTop - chat.clientHeight < 40) : atBottom());
        const before = glide ? form.getBoundingClientRect().top : 0;
        root.classList.toggle('pt-tabs-tucked', on);
        if (!glide) {
            if (wasAtBottom && chat) {
                requestAnimationFrame(safe(SOURCE, () => {
                    if (!this.destroyed && this.inChat) chat.scrollTop = chat.scrollHeight;
                }));
            }
            return;
        }
        if (wasAtBottom) chat.scrollTop = chat.scrollHeight;
        // Coming back it slides up from the bottom edge (going away, CSS slides it down).
        if (!on) this.tabbar.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 220, easing: deps.EASE() });
        // The message box (and the newest message above it) glide to their new place with the tabs.
        const shift = form.getBoundingClientRect().top - before;
        if (Math.abs(shift) < 4) return;
        const frames = [{ transform: `translate3d(0, ${-shift}px, 0)` }, { transform: 'none' }];
        const timing = { duration: 220, easing: deps.EASE() };
        form.animate(frames, timing);
        if (wasAtBottom) chat.animate(frames, timing);
    }

    /** The arrow in the message box: show the tabs, or put them away again. */
    toggleTabs() {
        this.tabsOut = document.documentElement.classList.contains('pt-tabs-tucked');
        this.syncTuck(true);
    }

    tuckAgain() {
        if (!this.tabsOut) return;
        this.tabsOut = false;
        this.syncTuck(true);
    }

    destroy() {
        this.destroyed = true;
        window.clearTimeout(this.settleTimer);
        for (const id of this.timers) window.clearTimeout(id);
        this.timers.clear();
        document.getElementById('right-nav-panel')?.removeEventListener('click', this.onPanelClick);
        window.removeEventListener('pointerdown', this.onPress, true);
        this.drawerObserver?.disconnect();
        this.cardObserver?.disconnect();
        this.watchedDrawers = new WeakSet();
        window.removeEventListener('resize', this.onResize);
        for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.removeEventListener(type, this.onFullscreenChange);
        leaveFullscreen();
        document.removeEventListener('focusin', this.onFocusIn);
        document.removeEventListener('focusout', this.onFocusOut);
        const chat = document.getElementById('chat');
        chat?.removeEventListener('touchstart', this.onChatTouchStart);
        chat?.removeEventListener('touchmove', this.onChatTouchMove);
        chat?.removeEventListener('wheel', this.onChatWheel);
        this.tuckPending = false;
        this.endGlide();
        endLeaving();
        teardownFloatingWindows();
        closeOwnPage(true);
        this.appbar.remove();
        this.tabbar.remove();
        this.focusExit.remove();
        const root = document.documentElement;
        root.classList.remove('pt-page-open', 'pt-page-wide', 'pt-keyboard', 'pt-prompt-editor', 'pt-prompt-full', 'pt-tabs-tucked', 'pt-tabs-tuckable', 'pt-tabs-6', 'pt-focus-mode');
        syncTabsButton();
        delete root.dataset.ptPage;
    }

    syncFocusControls() {
        const on = isFocusMode();
        // Focus mode also ends without setFocusMode (a page opened, the chat closed): full screen ends with it.
        if (!on) leaveFullscreen();
        if (this.lastFocusOn === on) return;
        this.lastFocusOn = on;
        const label = t(on ? 'Exit focus mode' : 'Focus mode');
        for (const btn of [this.focusBtn, this.deskFocus]) {
            if (!btn) continue;
            btn.replaceChildren(deps.ui(on ? 'minimize' : 'maximize'));
            btn.setAttribute('aria-label', label);
            btn.setAttribute('aria-pressed', String(on));
            btn.title = label;
        }
    }

    /** The header's button for the other way to see this chat; only the header that belongs to the chat shows it. */
    syncSceneControls() {
        const on = isScene();
        const label = t(on ? 'Show as chat' : 'Scene view');
        const offered = this.inChat && sceneKnown();
        for (const [button, here] of [[this.sceneBtn, !this.focusBtn.hidden], [this.deskScene, !this.deskChat.hidden]] as const) {
            button.hidden = !offered || !here;
            if (button.getAttribute('aria-label') === label) continue;
            button.replaceChildren(deps.ui(on ? 'message-text' : 'clapperboard'));
            button.setAttribute('aria-label', label);
            button.title = label;
        }
    }

    /** The header's Prompts button, while its switch is on and SillyTavern has a list of prompts for this API. */
    syncPromptsControls() {
        const offered = this.inChat && deps.settings().promptsButton && promptsOffered();
        this.promptsBtn.hidden = !offered || this.focusBtn.hidden;
        this.deskPrompts.hidden = !offered || this.deskChat.hidden;
    }

    openActiveChatSubject() {
        const context = deps.context();
        if (!context.groupId && context.characterId !== undefined && context.characters?.[context.characterId as number]) {
            if (deps.settings().charPage && deps.settings().charPreview) {
                openCharacterPage(context.characterId as number, { from: 'chat' });
            } else {
                characterTarget.chid = String(context.characterId);
                characterTarget.from = 'chat';
                characterTarget.editFromPage = false;
                editCharacter(context.characterId);
                openPage('rightNavHolder');
            }
            return;
        }
        if (context.groupId) {
            characterTarget.from = 'chat';
            characterTarget.editFromPage = false;
            if (!isShown(document.querySelector(GROUP_CHATS_BLOCK))) {
                document.querySelector(SELECTED_CHAR_BUTTON)?.click();
            }
            openPage('rightNavHolder');
            return;
        }
        showCharacterList();
        openPage('rightNavHolder');
    }

    onDeskWhoClick() {
        this.openActiveChatSubject();
    }

    /** Reads the currently open chat's display name and portrait for the chat header. */
    chatHeaderInfo() {
        const context = deps.context();
        let name = t('Chats');
        // Leaving the chat: the header already says Chats while SillyTavern closes it.
        if (deps.chatsHome().leaving) return { name, image: null, hasChat: false, isGroup: false };
        let image: string | null = null;
        let hasChat = false;
        if (context.groupId) {
            const group = context.groups?.find(g => String(g.id) === String(context.groupId));
            name = group?.name ?? t('Group chat');
            hasChat = true;
        } else if (context.characterId !== undefined && context.characters?.[context.characterId as number]) {
            const character = context.characters[context.characterId as number];
            name = character.name;
            image = character.avatar && character.avatar !== 'none'
                ? (context.getThumbnailUrl?.('avatar', character.avatar) ?? `/thumbnail?type=avatar&file=${encodeURIComponent(character.avatar)}`)
                : null;
            hasChat = true;
        }
        return { name, image, hasChat, isGroup: !!context.groupId };
    }

    paintAvatar(target: HTMLElement, { image, hasChat, isGroup }: { image: string | null; hasChat: boolean; isGroup: boolean }) {
        if (image) {
            delete target.dataset.ptIcon;
            const existingImg = target.firstElementChild;
            if (!(existingImg instanceof HTMLImageElement) || existingImg.getAttribute('src') !== image) {
                target.replaceChildren(h('img', { src: image, alt: '' }));
            }
        } else {
            const iconKey = isGroup ? 'users' : (hasChat ? 'user' : 'chats');
            if (target.dataset.ptIcon !== iconKey) {
                target.dataset.ptIcon = iconKey;
                target.replaceChildren(deps.ui(iconKey));
            }
        }
    }

    /** Rebuilds the tab bar / rail when layout (phone ⇄ desktop) or the Extensions button changes. */
    syncTabs() {
        const list = activeTabs();
        if (this.tabCount === list.length && list.every(tab => this.tabs.has(tab.id))) return;
        this.tabCount = list.length;
        this.tabs.clear();
        const buttons = list.map(tab => {
            const button = h('button', {
                type: 'button',
                class: 'pt-tab',
                'data-tab': tab.id,
                'aria-label': tab.label,
                title: tab.label,
                onclick: () => this.onTab(tab.id),
            }, [
                h('span', { class: 'pt-tab-icon' }, [deps.ui(tab.icon), filledIcon(tab.icon)]),
                h('span', { class: 'pt-tab-label', text: tab.label }),
            ]);
            if (tab.id !== TT_AGENT) attachRailTabDrag(button, tab.id, tab.label, tab.icon);
            this.tabs.set(tab.id, button);
            return button;
        });
        // On the rail it is no place: a button apart from them, at the foot (DESIGN.md → Desktop navigation).
        this.railAssist = h('button', { type: 'button', class: 'pt-tab pt-tab-assist', hidden: true, 'aria-label': t('Assistant'), title: t('Assistant'), onclick: () => this.onAssist() }, [
            h('span', { class: 'pt-tab-icon' }, [deps.ui('bot'), filledIcon('bot')]),
            h('span', { class: 'pt-tab-label', text: t('Assistant') }),
        ]);
        this.tabbar.replaceChildren(...buttons, ...(deps.isWide() ? [this.railAssist] : []));
        document.documentElement.classList.toggle('pt-tabs-6', !deps.isWide() && list.length > 5);
        this.syncFloatedTabBadges();
    }

    /** Marks desktop rail icons whose tab is currently open in a floating window. */
    syncFloatedTabBadges() {
        const floated = floatingTabIds();
        for (const [id, button] of this.tabs) {
            button.classList.toggle('pt-tab--floated', floated.has(id));
        }
    }

    /**
     * The on-screen keyboard opened or closed (Android shrinks the window for it).
     * The tab bar steps aside, and the chat and the message box slide together,
     * as one piece, to their new place, so nothing jumps and nothing gaps.
     */
    checkKeyboard() {
        const root = document.documentElement;
        if (root.classList.contains('pt-desktop')) {
            this.endGlide();
            root.classList.remove('pt-keyboard');
            this.lastHeight = window.innerHeight;
            return;
        }
        const height = window.innerHeight;
        const keyboard = keyboardUp();
        const was = root.classList.contains('pt-keyboard');
        const before = this.lastHeight;
        this.lastHeight = height;
        if (height === before && keyboard === was) return;
        const sheld = document.getElementById('sheld');
        const chat = document.getElementById('chat');
        this.endGlide();
        // Where the chat ended on the screen before: the window already has its
        // new height here, so take the change back out.
        const oldBottom = sheld ? sheld.getBoundingClientRect().bottom - (height - before) : 0;
        root.classList.toggle('pt-keyboard', keyboard);
        // Tabs that were out when you started typing go away with the keyboard, in the same frame.
        if (keyboard && this.tuckPending) {
            this.tuckPending = false;
            this.syncTuck();
        }
        if (!sheld || !chat) return;
        const shift = Math.round(sheld.getBoundingClientRect().bottom - oldBottom);
        // Reading the newest message: stay there. (Further up, SillyTavern itself
        // keeps the line at the bottom edge in place when the chat changes height.)
        // (Known while the jump-to-newest button watches the chat; otherwise assume so, as before.)
        const wasAtBottom = atBottom();
        const keepBottom = () => {
            if (wasAtBottom) chat.scrollTop = chat.scrollHeight;
        };
        keepBottom();
        const glide = Math.abs(shift) >= 8 && deps.motionAllowed() && !IS_IOS
            && !root.classList.contains('pt-editing') && !currentPageId() && !currentSheet();
        if (!glide) return;
        const timing = { duration: 240, easing: deps.EASE() };
        if (shift < 0) {
            // Opening: the chat keeps its old height while it slides up (the top
            // goes under the top bar), then takes its new height when it lands.
            const tall = `${sheld.offsetHeight - shift}px`;
            sheld.style.setProperty('height', tall, 'important');
            sheld.style.setProperty('max-height', tall, 'important');
            keepBottom();
            this.glide = sheld.animate([{ transform: 'none' }, { transform: `translate3d(0, ${shift}px, 0)` }], timing);
            this.glideLand = keepBottom;
        } else {
            // Closing: the chat already has its new height; it starts where it
            // was and slides down, showing more of the chat above.
            this.glide = sheld.animate([{ transform: `translate3d(0, ${-shift}px, 0)` }, { transform: 'none' }], timing);
            this.glideLand = null;
        }
        this.glide.onfinish = safe(SOURCE, () => this.endGlide());
        this.glide.oncancel = safe(SOURCE, () => this.endGlide());
    }

    /** Ends a keyboard slide: the chat back to its normal size, in place. */
    endGlide() {
        if (!this.glide) return;
        const sheld = document.getElementById('sheld');
        this.glide.cancel();
        this.glide = null;
        sheld?.style.removeProperty('height');
        sheld?.style.removeProperty('max-height');
        this.glideLand?.();
        this.glideLand = null;
    }

    onAssist() {
        if (wasRecentWindowDrag()) return;
        const open = () => {
            deps.endStartWindow();
            if (currentSheet()) closeSheet(true);
            closeCharacterLibrary();
            deps.askAnything()?.();
        };
        deps.buzz(6);
        if (promptEditorOpen()) leavePromptEditor(open);
        else open();
    }

    onTab(id: string) {
        if (wasRecentWindowDrag()) return;
        deps.buzz(6);
        // On desktop, clicking a rail tab that is already open in a floating window brings it to the front.
        if (deps.isWide() && isFloatingWindowOpen(id)) {
            focusFloatingWindow(id, { uncollapse: true, pulse: true });
            return;
        }
        // The prompt editor sits over the Presets page and would stay over the next one.
        if (promptEditorOpen()) {
            if (currentSheet()) closeSheet(true);
            leavePromptEditor(() => this.goTab(id));
            return;
        }
        this.goTab(id);
    }

    goTab(id: string | null) {
        // A place you picked yourself is never swapped for Chats by the start-up check (syncChatsHome).
        deps.endStartWindow();
        if (currentSheet()) closeSheet(true);
        // Character Library's panel covers the chat and pages: any tab leaves it.
        if (closeCharacterLibrary() && id === 'chat') return;
        if (id === 'chat') {
            const open = currentPageId();
            // Desktop: the list in the panel beside the chat; Chats again hides it. With no chat Chats is the main
            // screen, so its tab closes what is open beside it, or goes to its top.
            // Leaving another place resets it to its root so returning to AI/Settings opens its hub (issue #32).
            if (deps.isWide()) {
                if (open && open !== 'pt-chats') delete this.lastInPlace[placeOf(open)];
                if (!open && homeScreenOpen()) scrollHomeToTop();
                else if (open === 'pt-chats') closePages();
                else openPage('pt-chats');
                return;
            }
            if (open === 'pt-chats') scrollOwnPageToTop();
            else if (!open && this.tabsOut) this.tuckAgain();
            else {
                // Leaving a place back to Chats or the chat resets that place to its root (issue #19).
                if (open) delete this.lastInPlace[placeOf(open)];
                if (deps.context().getCurrentChatId?.() === undefined) openPage('pt-chats');
                else closePages();
            }
            return;
        }
        const open = currentPageId();
        // When Pocket Tavern's Lorebook UI is off for this layout, Lorebooks opens SillyTavern's own World Info (issue #16).
        if (id === 'pt-lorebooks' && !deps.lorebookUiOn()) {
            if (open === LOREBOOK_PAGE) {
                if (deps.isWide()) {
                    delete this.lastInPlace[id];
                    closePages();
                } else {
                    drawerById(LOREBOOK_PAGE)?.querySelector(':scope > .drawer-content')?.scrollTo?.({ top: 0, behavior: 'smooth' });
                }
                return;
            }
            openPage(LOREBOOK_PAGE);
            return;
        }
        // With the Extensions button on and no extra extension top-bar drawers, open SillyTavern's Extensions directly.
        if (id === 'pt-extensions' && !extensionDrawers().length) {
            if (open === 'extensions-settings-button') {
                if (deps.isWide()) {
                    delete this.lastInPlace[id];
                    closePages();
                } else if (!closePageSection()) {
                    drawerById('extensions-settings-button')?.querySelector(':scope > .drawer-content')?.scrollTo?.({ top: 0, behavior: 'smooth' });
                }
                return;
            }
            openPage('extensions-settings-button');
            return;
        }
        // The place you are on (or one of its pages): on desktop that hides the panel and resets its
        // remembered sub-page so toggling it open again returns to its root (issue #19); on a phone
        // it goes back to the place's root, or to its top.
        if (open && placeOf(open) === id) {
            if (deps.isWide()) {
                delete this.lastInPlace[id];
                closePages();
                return;
            }
            if (isOwnPage(id)) {
                if (open === id) scrollOwnPageToTop();
                else openPage(id);
                return;
            }
        }
        if (isOwnPage(id)) {
            // On desktop, switching between places always opens the new place's hub (and resets the place you left)
            // so users never get trapped in a stale sub-page like API when clicking AI (issue #32).
            // On phones, switching tabs remembers sub-pages as tested by issue #19.
            if (deps.isWide()) {
                if (open && placeOf(open) !== id) delete this.lastInPlace[placeOf(open)];
                openPage(id);
                return;
            }
            const last = this.lastInPlace[id!];
            const validLast = last
                && last !== id
                && (isOwnPage(last) || drawerById(last))
                && placeOf(last) === id
                // Never reopen SillyTavern's duplicate User Settings section home list when returning to Settings.
                && !(last === 'user-settings-button' && !pageSections('user-settings-button')?.current())
                && !(last === LOREBOOK_PAGE && (!deps.lorebookUiOn() || (wiPage.mode === 'book' && !editedLorebook())));
            openPage(validLast ? last : id);
            return;
        }
        if (open === id) {
            // Tapping the current tab goes "home" within it.
            if (id === 'rightNavHolder') showCharacterList();
            else if (closePageSection()) return;
            else document.querySelector(`#${id} > .drawer-content`)?.scrollTo?.({ top: 0, behavior: 'smooth' });
            return;
        }
        // Switch to the list first, so the page slides in already showing it
        // instead of showing the open character's card and then changing.
        if (id === 'rightNavHolder') showCharacterList();
        openPage(id);
    }

    setSearchLabel(label: string) {
        if (this.search.title === label) return;
        this.search.title = label;
        this.search.setAttribute('aria-label', label);
    }

    /**
     * Desktop: SillyTavern shows the card of whoever you chat with in place of its list each time a chat opens. The
     * list you had open beside the chat stays, unless you picked them in it.
     */
    keepList() {
        if (!this.listTaken || this.pressedPanel || !deps.isWide() || currentPageId() !== 'rightNavHolder') return;
        this.listTaken = false;
        showCharacterList();
    }

    /** Called when SillyTavern switches chats. */
    onChatChanged() {
        this.keepList();
        if (this.jumpAt && Date.now() - this.jumpAt < 4000 && currentPageId() === 'rightNavHolder') closePages();
        this.jumpAt = 0;
        this.tabsOut = false;
        this.update();
    }

    onWhoClick() {
        const open = currentPageId();
        if (open && !(deps.isWide() && open === 'pt-chats')) return;
        this.openActiveChatSubject();
    }

    /** `now`: a page was closed with nothing to follow it, so there is no swap to wait for. */
    update(now = false) {
        checkCardPeek();
        const pageId = currentPageId();
        // When SillyTavern swaps one drawer for another, none is open for a moment
        // (SillyTavern delays drawer swaps by --animation-duration = 125ms).
        // Closing Pocket Tavern's own pages updates immediately with zero lag.
        if (!now && !pageId && this.lastPage && !isOwnPage(this.lastPage)) {
            window.clearTimeout(this.settleTimer);
            this.settleTimer = window.setTimeout(safe(SOURCE, () => {
                this.lastPage = currentPageId();
                this.render(this.lastPage);
            }), 160);
            return;
        }
        window.clearTimeout(this.settleTimer);
        this.lastPage = pageId;
        this.render(pageId);
    }

    render(pageId: string | null) {
        const before = this.titleEl.textContent;
        const room = this.beforeRoomChanges(pageId);
        this.renderContent(pageId);
        const scene = this.scene(pageId);
        const last = this.lastScene;
        this.lastScene = scene;
        if (!last || last.key === scene.key) return;
        if (room?.()) return;
        enter(this.sceneParts(scene, last), moveBetween(last, scene));
        // The title changes with the page; it fades in its place and never slides on its own.
        if (before && before !== this.titleEl.textContent) enter([this.who], 'tab');
    }

    /**
     * Desktop: a panel that opens slides out from under the rail while the chat (or Chats) beside it gives it room
     * from the left, its right edge still. Closing it is the way back. Measured here, before the layout changes; the
     * function it returns runs after, and says whether it moved everything.
     */
    beforeRoomChanges(pageId: string | null): (() => boolean) | null {
        const root = document.documentElement;
        const opening = !!pageId;
        if (!deps.isWide() || opening === root.classList.contains('pt-page-open') || !glides()) return null;
        // A window beside it (the message editor) is fixed inside the chat, so the chat stays still under it.
        if (root.classList.contains('pt-editing') || root.classList.contains('pt-panel-full')) return null;
        endLeaving();
        const beside = [...document.querySelectorAll(`${CHAT_SHELL}, .pt-banners, #pt-home`)].map(element => ({ element, room: roomOf(element) }));
        // The header is one row of columns: the panel's own, then the chat's.
        const columns = () => [...this.appbar.children].filter(column => column.getClientRects().length);
        const header = roomOf(columns().at(-1) ?? this.appbar);
        const title = (this.appbar.classList.contains('pt-ab-chats-panel') ? this.panelSlotTitle : this.titleEl).textContent;
        // One of SillyTavern's own pages stays in sight while it slides away, on the section it was on.
        const last = opening ? null : this.lastRenderedPage ?? null;
        const drawer = drawerById(last)?.querySelector<HTMLElement>(':scope > .drawer-content') ?? null;
        this.leavingPage = drawer && last;
        return () => {
            for (const { element, room } of beside) changeRoom(element, room);
            const own = columns();
            const chat = own.pop();
            if (chat) changeRoom(chat, header);
            if (!opening) {
                const own = closedPage();
                own?.page.removeAttribute('id');
                const panel = h('div', { class: `pt-leaving${drawer ? ' pt-leaving--drawer' : ''}`, 'aria-hidden': 'true', inert: true }, [h('div', { class: 'pt-leaving-title', raw: title ?? '' }), own?.page]);
                leave(panel, drawer, () => {
                    this.leavingPage = null;
                    this.resetSections(currentPageId());
                });
                const body = own?.page.querySelector('.pt-page-body');
                if (body) body.scrollTop = own!.top;
                return true;
            }
            const panel = document.getElementById('pt-page') ?? openPageContent();
            const width = panel?.getBoundingClientRect().width ?? 0;
            for (const element of [panel, document.getElementById('pt-panel-edge'), ...own]) glide(element, -width);
            return true;
        };
    }

    /** Where you are: the place, how deep in it, and what is shown there. */
    scene(pageId: string | null | undefined): Scene {
        const place = placeOf(pageId);
        if (!pageId) return { place, depth: this.inChat ? 1 : 0, key: this.inChat ? 'chat' : 'home', page: null, part: '' };
        const card = pageId === 'rightNavHolder' && characterCardShown();
        const entry = pageId === LOREBOOK_PAGE ? openLoreEntry() : null;
        const section = pageSections(pageId)?.current()?.title ?? '';
        const prompt = pageId === 'ai-config-button' && promptEditorOpen();
        const part = card ? 'card' : entry ? `entry ${entry.dataset.uid ?? entry.getAttribute('uid') ?? ''}` : prompt ? 'prompt' : section;
        const root = this.appbar.classList.contains('pt-ab-root') || (pageId === 'pt-chats');
        return { place, depth: (root ? 0 : 1) + (part ? 1 : 0), key: `${pageId} ${part} ${pageId === LOREBOOK_PAGE ? wiPage.mode : ''}`, page: pageId, part };
    }

    /** The elements that make up a scene, in place; the page behind them stays solid so nothing shows through. */
    sceneParts(scene: Scene, last: Scene): (Element | null)[] {
        if (!scene.page && !this.inChat) return last.page ? [] : [document.querySelector('#pt-home > .pt-page-body')];
        if (!scene.page) return deps.isWide() ? [] : [document.getElementById('chat')];
        if (isOwnPage(scene.page)) return [document.querySelector('#pt-page > .pt-page-body')];
        // An entry and a prompt lie over their list: they stay solid, and what is on them moves.
        if (scene.part.startsWith('entry')) return [...openLoreEntry()?.children ?? []];
        if (scene.part === 'prompt') return [...promptEditor()?.children ?? []];
        const content = drawerById(scene.page)?.querySelector(':scope > .drawer-content');
        if (!content) return [];
        // Between two sections of one page their tabs stay still. (Hidden parts are moved too: asking which ones are
        // hidden would make the browser work out the whole page's styles in the middle of opening it.)
        const sections = scene.page === last.page && scene.depth === last.depth;
        return [...content.children].filter(child => !(sections && child.classList.contains('pt-sec-pills')));
    }

    /** Pages with sections go back to their list of sections, but for the open one and the one still sliding away. */
    resetSections(pageId: string | null | undefined) {
        for (const nav of PAGE_SECTIONS) if (nav.pageId !== pageId && nav.pageId !== this.leavingPage && !isFloatingWindowOpen(nav.pageId)) nav.reset();
    }

    renderContent(pageId: string | null | undefined) {
        syncFloatingWindowHeaders();
        const root = document.documentElement;
        // Settings and Formatting open on their list of sections again next time (unless open in a floating window).
        this.resetSections(pageId);
        root.classList.toggle('pt-page-open', !!pageId);
        if (pageId) root.dataset.ptPage = pageId;
        else delete root.dataset.ptPage;

        const wide = deps.isWide();
        // Opening any side panel on desktop exits Focus Mode so the rail and panel stay aligned.
        if (wide && pageId && isFocusMode()) root.classList.remove('pt-focus-mode');
        const tabId = placeOf(pageId);
        // Closing a page back to the chat/home (e.g. an extension drawer's own Close button) forgets it so
        // tapping its tab next time opens the place's root instead of reopening the dismissed drawer (issue #45).
        if (!pageId && this.lastRenderedPage) delete this.lastInPlace[placeOf(this.lastRenderedPage)];
        this.lastRenderedPage = pageId;
        if (pageId) this.lastInPlace[tabId] = pageId;
        // A place's root has its title only; a page pushed in a place gets ‹ (DESIGN.md → Headers).
        // A character's card inside Characters, an open lorebook entry (issue #28), an open prompt editor,
        // or an open section inside Formatting / Extensions / SillyTavern settings are a level down too.
        const loreUi = deps.lorebookUiOn();
        const openEntry = pageId === LOREBOOK_PAGE && loreUi ? openLoreEntry() : null;
        const editorMode = promptEditorOpen() ? promptEditorMode() : null;
        const card = pageId === 'rightNavHolder' && characterCardShown();
        if (selectingCharacters() && (pageId !== 'rightNavHolder' || card) && !isFloatingWindowOpen('rightNavHolder')) leaveSelecting();
        const sectionOpen = !!pageSections(pageId)?.current();
        const isRoot = !openEntry && !editorMode && !sectionOpen && (tabId === pageId
            || pageId === 'pt-chats'
            || (pageId === LOREBOOK_PAGE && !loreUi)
            || (pageId === 'extensions-settings-button' && (wide || deps.settings().extensionsTab) && !extensionDrawers().length));
        this.appbar.classList.toggle('pt-ab-root', !!pageId && !card && isRoot);
        root.classList.toggle('pt-page-wide', (pageId === 'rightNavHolder' && !card) || pageId === 'backgrounds-button' || pageId === 'persona-management-button' || (pageId === 'pt-lorebook' && loreOptions().advanced));
        // The assistant has a button of its own on the rail, so no place is lit for it there.
        const assistOnRail = wide && !!deps.askAnything();
        const assisting = assistOnRail && pageId === 'pt-assistant';
        this.railAssist.hidden = !assistOnRail;
        this.railAssist.classList.toggle('pt-tab-on', assisting);
        if (assisting) this.railAssist.setAttribute('aria-current', 'page');
        else this.railAssist.removeAttribute('aria-current');
        for (const [id, button] of this.tabs) {
            // On desktop a chat with nothing (or its own story) beside it is no place on the rail: Chats lights up while the list shows.
            const on = id === tabId && !assisting && !(wide && (!pageId || CHAT_PAGES.includes(pageId)) && this.chatHeaderInfo().hasChat);
            button.classList.toggle('pt-tab-on', on);
            if (on) button.setAttribute('aria-current', 'page');
            else button.removeAttribute('aria-current');
        }

        if (pageId && !(wide && pageId === 'pt-chats')) {
            const drawer = drawerById(pageId);
            if (drawer && deps.settings().touchSizing) {
                pageSections(pageId)?.sync();
                if (this.lastDecoratedPage !== pageId) {
                    this.lastDecoratedPage = pageId;
                    const decorateId = pageId;
                    requestAnimationFrame(safe(SOURCE, () => {
                        if (this.destroyed || this.lastDecoratedPage !== decorateId) return;
                        fillRanges(drawer);
                        addSliderSteppers(drawer);
                        if (SEARCH_PAGES.includes(decorateId) || decorateId === 'persona-management-button') {
                            describeSettings(drawer);
                            // Presets, API and Personas fill parts of their page a moment later.
                            this.after(600, () => describeSettings(drawer));
                        }
                        if (decorateId === 'extensions-settings-button') describeExtensions();
                    }));
                    if (pageId === 'ai-config-button') {
                        syncPresetTabs();
                        // Chat Completion Tabs builds its own tabs up to 2 seconds after an API switch; ours step aside then.
                        this.after(2500, syncPresetTabs);
                    }
                }
            } else {
                this.lastDecoratedPage = null;
            }
            if (pageId === 'backgrounds-button' || pageId === 'user-settings-button') deps.syncThemeNotes();
            const info: { title: string; long?: string; icon: string; rawTitle?: () => string } = drawer ? pageInfo(drawer, pageId) : (pageSpec(pageId) ?? { title: '', icon: 'fa-gear' });
            // The AI page shows a banner while there is no connection: draw it again when that changes.
            const connected = pageId === 'pt-ai' ? deps.isConnected() : null;
            const changed = connected !== null && this.aiConnected !== null && connected !== this.aiConnected;
            this.aiConnected = connected;
            if (changed) refreshOwnPage();
            syncLorebookMode(pageId);
            if (openEntry) {
                const entryName = openEntry.querySelector<HTMLTextAreaElement>('textarea[name="comment"]')?.value?.trim();
                this.titleEl.textContent = entryName || t('Edit entry');
                this.subEl.textContent = editedLorebook();
            } else if (pageId === LOREBOOK_PAGE && loreUi && wiPage.mode === 'settings') {
                this.titleEl.textContent = t('Activation settings');
                this.subEl.textContent = t(info.long ?? '');
            } else if (pageId === LOREBOOK_PAGE && loreUi && editedLorebook()) {
                this.titleEl.textContent = editedLorebook();
                this.subEl.textContent = t(info.long ?? '');
            } else if (typeof info.rawTitle === 'function') {
                this.titleEl.textContent = info.rawTitle();
                this.subEl.textContent = t(info.long ?? '');
            } else {
                this.titleEl.textContent = t(info.title);
                this.subEl.textContent = t(info.long ?? '');
            }
            // Switch back to "Presets" as soon as the editor starts sliding away.
            root.classList.toggle('pt-prompt-editor', !!editorMode);
            if (editorMode === 'edit') {
                const name = document.getElementById<HTMLInputElement>('completion_prompt_manager_popup_entry_form_name')?.value?.trim();
                this.titleEl.textContent = promptFull() ? name || t('New prompt') : t('Edit prompt');
                this.subEl.textContent = promptFull() ? t('Edit prompt') : name || t('New prompt');
            } else if (editorMode === 'inspect') {
                this.titleEl.textContent = t('Prompt list');
                this.subEl.textContent = t('Prompts linked to this marker');
            }
            if (pageId === 'rightNavHolder') {
                syncCharacterPage();
                const editing = isShown(document.getElementById('rm_ch_create_block'));
                const name = document.getElementById<HTMLInputElement>('character_name_pole')?.value?.trim();
                // The card starts with their picture and name, so the bar says what you are doing here.
                if (editing) this.titleEl.textContent = name ? t('Edit character') : t('New character');
                else if (isShown(document.getElementById('rm_group_chats_block'))) this.titleEl.textContent = t('Group chat');
            }
            let headIcon = info.icon;
            const sections = pageSections(pageId);
            const section = sections?.current();
            if (section) {
                this.titleEl.textContent = section.raw ? section.title : t(section.title);
                this.subEl.textContent = t(sections!.pageTitle);
                headIcon = section.icon;
            }
            this.search.hidden = !SEARCH_PAGES.includes(pageId) || !!editorMode;
            this.assist.hidden = !!editorMode || !(AI_PAGES.includes(pageId) ? deps.askAboutReplies() : pageId === 'pt-chats' && deps.askAnything());
            this.setSearchLabel(t('Find a setting'));
            this.popoutBtn.hidden = !wide || pageId === TT_AGENT || !!editorMode || !!openEntry;
            this.menu.hidden = true;
            this.focusBtn.hidden = true;
            unmark(this.appbar, 'pt-ab-chat');
            if (this.lastHeadIcon !== headIcon) {
                this.lastHeadIcon = headIcon;
                delete this.avatar.dataset.ptIcon;
                this.avatar.replaceChildren(deps.ui(headIcon));
            }
            mark(this.avatar, 'pt-ab-avatar-icon');
            this.who.disabled = true;
            mark(this.appbar, 'pt-ab-page');
            unmark(this.appbar, 'pt-ab-chats-panel', 'pt-ab-home');
            // Desktop: keep the open chat's own column header beside the panel (DESIGN.md → Desktop navigation).
            const chat = this.chatHeaderInfo();
            const hideDesk = !(wide && chat.hasChat);
            this.deskChat.hidden = hideDesk;
            for (const child of this.deskChat.children as HTMLCollectionOf<HTMLElement>) child.hidden = hideDesk;
            if (!hideDesk) {
                this.deskTitle.textContent = chat.name;
                this.paintAvatar(this.deskAvatar, chat);
            }
            this.inChat = !hideDesk;
            if (!this.inChat && isFocusMode()) root.classList.remove('pt-focus-mode');
            this.syncFocusControls();
            this.syncSceneControls();
            this.syncPromptsControls();
            this.syncTuck();
            return;
        }

        this.lastDecoratedPage = null;
        this.lastHeadIcon = null;
        this.deskChat.hidden = true;
        for (const child of this.deskChat.children as HTMLCollectionOf<HTMLElement>) child.hidden = true;
        root.classList.remove('pt-prompt-editor');
        // Phone: Character Library's embedded panel sits between the bars, so the top bar shows ‹ and its name (issue #45).
        // html.pt-charlib-open is kept by src/compat/character-library.ts (no style read here).
        if (!wide && !pageId && root.classList.contains('pt-charlib-open')) {
            mark(this.appbar, 'pt-ab-page');
            unmark(this.appbar, 'pt-ab-root', 'pt-ab-chat', 'pt-ab-chats-panel');
            this.titleEl.textContent = t('Character Library');
            this.subEl.textContent = '';
            delete this.avatar.dataset.ptIcon;
            this.avatar.replaceChildren(deps.ui('users'));
            mark(this.avatar, 'pt-ab-avatar-icon');
            this.who.disabled = true;
            this.menu.hidden = true;
            this.focusBtn.hidden = true;
            this.popoutBtn.hidden = true;
            this.search.hidden = true;
            this.assist.hidden = true;
            this.inChat = false;
            if (isFocusMode()) root.classList.remove('pt-focus-mode');
            this.syncFocusControls();
            this.syncSceneControls();
            this.syncPromptsControls();
            this.syncTuck();
            return;
        }
        unmark(this.appbar, 'pt-ab-page');
        this.appbar.classList.toggle('pt-ab-chats-panel', wide && pageId === 'pt-chats');
        this.who.disabled = false;
        const chat = this.chatHeaderInfo();
        this.titleEl.textContent = chat.name;
        // The header never shows connection state (DESIGN.md); problems get a banner and a dot on AI.
        this.subEl.textContent = '';
        unmark(this.avatar, 'pt-ab-avatar-icon');
        this.paintAvatar(this.avatar, chat);
        // With no chat open this is a place like the others: its large title alone.
        this.appbar.classList.toggle('pt-ab-home', !chat.hasChat);
        // In a chat: ⋯ (and Focus mode on desktop). Search everything is the field on the Chats page.
        this.menu.hidden = !chat.hasChat;
        this.focusBtn.hidden = !chat.hasChat;
        this.popoutBtn.hidden = true;
        this.search.hidden = true;
        this.assist.hidden = wide || chat.hasChat || !deps.askAnything();
        this.appbar.classList.toggle('pt-ab-chat', chat.hasChat);
        this.inChat = chat.hasChat;
        if (!chat.hasChat && isFocusMode()) root.classList.remove('pt-focus-mode');
        this.syncFocusControls();
        this.syncSceneControls();
        this.syncPromptsControls();
        this.syncTuck();
    }
}

function tabsTuckable() {
    const root = document.documentElement;
    return deps.active() && deps.settings().appShell && deps.settings().chatStyle && deps.settings().hideTabsInChat && !root.classList.contains('pt-desktop');
}

export function syncTabsButton() {
    const button = composer.tabs;
    if (!button) return;
    const tucked = document.documentElement.classList.contains('pt-tabs-tucked');
    const label = t(tucked ? 'Show tabs' : 'Hide tabs');
    button.setAttribute('aria-expanded', String(!tucked));
    button.setAttribute('aria-label', label);
    button.title = label;
    button.classList.toggle('pt-tabs-btn-out', !tucked);
}

export function syncShell() {
    const want = deps.active() && deps.settings().appShell;
    if (want && !shell) shell = new Shell();
    else if (want && shell) {
        shell.syncTabs();
        shell.update();
    } else if (!want && shell) {
        shell.destroy();
        shell = null;
    }
}
