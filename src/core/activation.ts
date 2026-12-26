// Turning Pocket Tavern on and off (AGENTS.md → Rules, 3): the classes on <html>, the parts that run only while it is
// on (applyState), what each switch starts and stops (syncExtras), the iOS viewport, and the connection banner.
import { t, applyLanguage } from './i18n.ts';
import { startPopupWatch } from '../st/popup-watch.ts';
import { applyLayout, IS_IOS, keyboardUp, watchLayout } from '../shell/layout.ts';
import { followViewport } from '../shell/overlay.ts';
import { watchChatLoading } from '../features/chat-loading.ts';
import { watchNewestFirst } from '../features/newest-first.ts';
import { cancelSwipe, foldLongMessages, markSingleVersions, onSwipeEnd, onSwipeMove, onSwipeStart, onSwipedEvent, syncDeleteMode, syncJumpButton, syncTypingIndicator, updateJump } from '../views/messages.ts';
import { syncCharAccent } from '../features/char-accent.ts';
import { syncChatCover } from '../features/chat-cover.ts';
import { sceneChanged, syncScene } from '../features/scene.ts';
import { syncPlaying } from './play.ts';
import { syncFormatBar } from '../features/format-bar.ts';
import { syncPinnedMarks } from '../features/message-pins.ts';
import { finishPromptSlide, promptEditor, syncPromptEditorSession, syncPromptNameBox, syncPresetTabs, syncTriggerChips } from '../st/ai.ts';
import { syncToolbars } from '../st/toolbars.ts';
import { teardownBarPages } from './bar-pages.ts';
import { teardownCustomizePages } from './customize-pages.ts';
import { syncCharacterPage } from '../st/characters.ts';
import { syncPersonaTabs } from '../st/personas.ts';
import { onWideKeyDown, onWideShortcut } from '../shell/keys.ts';
import { syncToolPanels } from '../shell/tool-panels.ts';
import { onHelpClick, syncDraft } from '../shell/menus.ts';
import { syncChatsHome } from '../shell/chats-home.ts';
import { applyAppearance, applyLayoutPrefs, applyTextSize, applyChatLook, onBackgroundPick, syncThemeNotes } from '../themes/appearance.ts';
import { loadSillyTavernThemes } from '../themes/st-themes.ts';
import { currentShell, syncShell } from '../shell/app-shell.ts';
import { dropEarly } from '../shell/early.ts';
import { currentPageId, openPage } from '../shell/pages.ts';
import { LOREBOOK_PAGE } from '../views/lorebooks.ts';
import { backInApp, resetHistoryTracking, scheduleHistorySync, syncEditorState, watchOverlays } from '../shell/history.ts';
import { closeSheet, currentSheet } from '../shell/sheet.ts';
import { watchRanges } from '../st/slider-fill.ts';
import { syncPanelEdge } from '../shell/panel-edge.ts';
import { refreshOwnPage } from '../shell/page.ts';
import { syncFloatingWindows } from '../shell/windows.ts';
import { onToastTouchEnd, onToastTouchMove, onToastTouchStart } from '../shell/toast-swipe.ts';
import { markMissingAvatars } from '../features/missing-avatars.ts';
import { syncChatHistory } from '../st/chat-history.ts';
import { syncPagesRow } from '../st/pages-row.ts';
import { syncComposer } from '../views/message-box.ts';
import { onChatWidthChange, primeChatSizes, stopChatScroll } from '../features/chat-scroll.ts';
import { cancelPress, onEditCopyClick, onMessageMenuClick, onMessagePressStart, onPressAfterEffects, patchClipboard, unpatchClipboard } from '../features/message-menu.ts';
import { meter, renderMeter } from '../features/context-ring.ts';
import { closeChatFinder } from '../features/chat-finder.ts';
import { onVisibility, setAwake } from '../features/keep-awake.ts';
import { scheduleServerCheck, syncServerWatch } from '../features/server-watch.ts';
import { onDraftInput } from '../features/drafts.ts';
import { dropFirstStart, firstStartDialog } from '../shell/first-start.ts';
import { closeViewer, onAvatarClick } from '../features/picture-viewer.ts';
import { closeFullscreenEditor } from '../features/fullscreen-editor.ts';
import { onAvatarPicked, syncPictures } from '../features/pictures.ts';
import { stopTranslation } from '../features/translate.ts';
import { refreshNativeEditor } from '../features/lore/book.ts';
import { startSyncEngine, teardownSyncEngine } from '../features/sync/engine.ts';
import { onFocusGuardFocus, onFocusGuardPointer } from '../shell/focus-guard.ts';
import { clearBanners, hideBanner, showBanner } from '../shell/banners.ts';
import { scan, startObserver, stopObserver, syncLoreEntries, syncLorebookMode, syncWandShortcut, watchLorebooks } from '../st/lorebooks.ts';
import { addSliderSteppers, install, removeSettingDescriptions, removeSliderSteppers, syncManifest, syncPageSections, updateStatusLine } from '../st/settings.ts';
import { active, buzz, COMPACT_BELOW, ctx, isWide, LOG, lorebookUiOn, motionAllowed, setActive, settings, shouldBeActive } from './state.ts';
import { safe } from './lifecycle.ts';
import { CHAT, KEYBOARD_FOLLOWERS, SEND_BUTTON } from '../st/selectors.ts';
import { h } from './dom.ts';
import { CHARACTER_LIBRARY_PANEL, syncCharacterLibrary } from '../compat/character-library.ts';
import { followTauriTavernBack, holdTauriTavernPanels, watchTauriTavernAgent } from '../compat/tauritavern.ts';
import { SUMMARY_PROGRESS } from '../compat/message-summarize.ts';
import { moonlitDraws, syncMoonlit } from '../compat/moonlit-echoes.ts';
import { syncWorldInfoDrawer } from '../compat/world-info-drawer.ts';

const SOURCE = 'activation';
/** The chat's resize listener, one wrapped copy so it can be removed again. */
const onChatResize = safe(SOURCE, onChatWidthChange);

export const extras: {
    wired: boolean;
    formObserver: MutationObserver | null;
    promptObserver?: MutationObserver | null;
    generating: boolean;
    generatingType: string;
} = {
    wired: false,
    formObserver: null,
    generating: false,
    generatingType: '',
};

let sendFxTimer = 0;

/** A short press on the send button when you send (Light motion and Smooth alike). */
function playSendFx(button: HTMLElement) {
    if (!active || !settings.sendEffect || !settings.chatStyle || !motionAllowed()) return;
    button.classList.remove('pt-launch');
    void button.offsetWidth;
    button.classList.add('pt-launch');
    window.clearTimeout(sendFxTimer);
    sendFxTimer = window.setTimeout(safe(SOURCE, () => button.classList.remove('pt-launch')), 300);
}

function onSendPointerDown(event: PointerEvent) {
    if (!active || event.button > 0) return;
    if ((event.target as Element).closest?.(SEND_BUTTON)) buzz(12);
}

function onSendClick(event: MouseEvent) {
    if (!active) return;
    const button = (event.target as Element).closest?.(SEND_BUTTON);
    if (button) playSendFx(button);
}

// -- keep the screen on while a reply streams in (src/features/keep-awake.ts does the lock)

export function onGenerating(on: boolean, type = '') {
    extras.generating = !!on;
    extras.generatingType = on ? (type || 'normal') : '';
    updateJump();
    syncTypingIndicator();
    sceneChanged();
    setAwake(on);
}

// -- extras: what runs while Pocket Tavern is on, and what stops when it goes off

export function syncExtras() {
    watchLorebooks();
    syncDraft();
    if (!active) syncLorebookMode(null);
    // First: it decides who draws the messages.
    syncMoonlit();
    applyTextSize();
    applyChatLook();
    applyLayoutPrefs();
    syncComposer();
    syncFormatBar();
    // (Also takes the one-version marker off again when Pocket Tavern turns off.)
    markSingleVersions();
    syncDeleteMode();
    syncPinnedMarks();
    syncTypingIndicator();
    syncCharAccent();
    syncChatCover();
    syncScene();
    syncPlaying();
    foldLongMessages();
    markMissingAvatars();
    syncLoreEntries();
    syncWorldInfoDrawer();
    syncCharacterLibrary();
    syncTriggerChips();
    syncPresetTabs();
    syncToolbars();
    renderMeter();
    if (active && settings.touchSizing && settings.sliderSteppers) addSliderSteppers();
    else removeSliderSteppers();
    syncPageSections();
    if (!active || !settings.touchSizing) removeSettingDescriptions();
    if (!active) {
        teardownBarPages();
        teardownCustomizePages();
        // What is being written in a lorebook is saved, and SillyTavern's own editor shows it.
        void refreshNativeEditor();
        closeChatFinder();
        cancelPress();
        cancelSwipe();
        stopTranslation();
        clearBanners();
        window.clearTimeout(meter.timer);
        meter.timer = 0;
        extras.promptObserver?.disconnect();
        extras.promptObserver = null;
    } else if (!extras.promptObserver) {
        const editor = promptEditor();
        if (editor) {
            extras.promptObserver = new MutationObserver(safe(SOURCE, () => {
                if (!active) return;
                // All before the browser draws: the editor is there, filled in, or gone (never an empty page).
                finishPromptSlide();
                syncPromptNameBox();
                syncTriggerChips();
                syncPromptEditorSession();
                currentShell()?.update();
            }));
            extras.promptObserver.observe(editor, { attributes: true, attributeFilter: ['style', 'class'] });
        }
    }
    syncPictures();
    syncCharacterPage();
    syncChatsHome();
    syncChatHistory();
    syncPagesRow();
    applyLanguage(active, ctx().getCurrentLocale?.() ?? navigator.language);
    syncEditorState();
    syncServerWatch();
    syncConnectionBanner();
    syncManifest();
    syncFastChat();
    syncJumpButton();
    syncPersonaTabs();
    syncPromptNameBox();
    syncPromptEditorSession();
    syncPanelEdge();
    syncFloatingWindows();
    syncToolPanels();
    syncThemeNotes();
    if (!active || !settings.keepAwake) setAwake(false);
    if (!active || !settings.imageViewer) closeViewer(true);
    if (active) patchClipboard();
    else unpatchClipboard();
    if (active) startSyncEngine();
    else teardownSyncEngine();
    if (extras.wired) return;
    extras.wired = true;
    document.addEventListener('click', safe(SOURCE, onBackgroundPick), true);
    // Capture phase: runs before SillyTavern's own delegated handlers.
    document.addEventListener('pointerdown', safe(SOURCE, onSendPointerDown), true);
    window.addEventListener('mousedown', safe(SOURCE, onChatMouseDown), true);
    window.addEventListener('touchstart', safe(SOURCE, onChatMouseDown), { capture: true, passive: true });
    // The mark comes off at the end of the mousedown, or, when something stopped it on the way
    // (the rail's tabs do), before the mouseup and click that follow can act on it.
    window.addEventListener('mousedown', safe(SOURCE, releaseKeptOpen));
    window.addEventListener('mouseup', safe(SOURCE, releaseKeptOpen), true);
    window.addEventListener('click', safe(SOURCE, releaseKeptOpen), true);
    // Capture on window: Escape on one of SillyTavern's pages must reach Back (to AI or Settings) before
    // SillyTavern's own handler closes the drawer.
    window.addEventListener('keydown', safe(SOURCE, onWideKeyDown), true);
    document.addEventListener('keydown', safe(SOURCE, onWideShortcut));
    watchLayout(() => {
        setFeatureClasses();
        applyLayoutPrefs();
        // Rebuild tab bar / rail and banner placement when crossing the phone <-> desktop breakpoint.
        syncShell();
        syncFloatingWindows();
        syncConnectionBanner();
        // Lorebook UI can be scoped to Phone only or Desktop only (issue #16): re-sync on layout change.
        scan();
        syncLoreEntries();
        syncWorldInfoDrawer();
        syncCharacterLibrary();
        if (active && currentPageId() === 'pt-lorebooks' && !lorebookUiOn()) openPage(LOREBOOK_PAGE);
        else syncLorebookMode(currentPageId());
        currentShell()?.update();
        updateStatusLine();
        scheduleHistorySync();
    });
    document.addEventListener('click', safe(SOURCE, onSendClick), true);
    document.addEventListener('click', safe(SOURCE, onHelpClick), true);
    document.addEventListener('click', safe(SOURCE, onMessageMenuClick), true);
    document.addEventListener('click', safe(SOURCE, onEditCopyClick), true);
    document.addEventListener('click', safe(SOURCE, onAvatarClick), true);
    document.addEventListener('change', safe(SOURCE, onAvatarPicked), true);
    document.addEventListener('touchstart', safe(SOURCE, onSwipeStart), { passive: true });
    document.addEventListener('touchmove', safe(SOURCE, onSwipeMove), { passive: true });
    document.addEventListener('touchend', safe(SOURCE, onSwipeEnd));
    document.addEventListener('touchcancel', safe(SOURCE, onSwipeEnd));
    window.addEventListener('swiped-left', safe(SOURCE, onSwipedEvent), true);
    window.addEventListener('swiped-right', safe(SOURCE, onSwipedEvent), true);
    document.addEventListener('touchstart', safe(SOURCE, onToastTouchStart), { passive: true });
    document.addEventListener('touchmove', safe(SOURCE, onToastTouchMove), { passive: true });
    document.addEventListener('touchend', safe(SOURCE, onToastTouchEnd));
    document.addEventListener('touchcancel', safe(SOURCE, onToastTouchEnd));
    document.addEventListener('input', safe(SOURCE, onDraftInput), true);
    document.addEventListener('pointerdown', safe(SOURCE, onFocusGuardPointer), true);
    document.addEventListener('focusin', safe(SOURCE, onFocusGuardFocus), true);
    document.addEventListener('visibilitychange', safe(SOURCE, onVisibility));
    document.addEventListener('pointerdown', safe(SOURCE, onMessagePressStart), true);
    document.addEventListener('click', safe(SOURCE, onPressAfterEffects), true);
    document.addEventListener('contextmenu', safe(SOURCE, onPressAfterEffects), true);
    document.addEventListener('visibilitychange', safe(SOURCE, () => {
        if (document.visibilityState === 'visible') scheduleServerCheck(300);
    }));
    window.addEventListener('online', safe(SOURCE, () => scheduleServerCheck(300)));
    window.addEventListener('offline', safe(SOURCE, () => scheduleServerCheck(300)));
    window.addEventListener('beforeinstallprompt', safe(SOURCE, event => {
        // Only while Pocket Tavern is on (More -> Install as an app); off, the browser's own prompt is left alone.
        if (!active) return;
        event.preventDefault();
        install.prompt = event as typeof install.prompt;
    }));
    window.addEventListener('appinstalled', safe(SOURCE, () => {
        install.prompt = null;
        globalThis.toastr?.success(t('SillyTavern is on your home screen now.'), t('Installed'));
    }));
}

// ------------------------------------------------------------ activation

/** Messages far off screen are not drawn. Not with Moonlit Echoes: in Safari a message then stayed empty in its Echo style. */
export function syncFastChat() {
    const fastOn = active && settings.fastChat && !moonlitDraws();
    if (fastOn && !document.documentElement.classList.contains('pt-fast-chat')) primeChatSizes();
    document.documentElement.classList.toggle('pt-fast-chat', fastOn);
    if (fastOn) window.addEventListener('resize', onChatResize);
    else {
        window.removeEventListener('resize', onChatResize);
        stopChatScroll();
        document.getElementById('chat')?.classList.remove('pt-fast-prime');
    }
}

export function setFeatureClasses() {
    const root = document.documentElement;
    root.classList.toggle('pt-on', active);
    root.classList.toggle('pt-touch', active && settings.touchSizing);
    root.classList.toggle('pt-shell', active && settings.appShell);
    root.classList.toggle('pt-chat', active && settings.chatStyle);
    // How each message looks is Pocket Tavern's, unless Moonlit Echoes draws them.
    root.classList.toggle('pt-messages', active && settings.chatStyle && !moonlitDraws());
    root.classList.toggle('pt-msgmenu', active && settings.messageMenu);
    applyLayout(active && settings.appShell, settings.layout);
    root.classList.toggle('pt-lore-ui', active && lorebookUiOn());
}

/*
 * iPhones and iPads. SillyTavern asks the browser to shrink the page for the
 * keyboard; Android does, Safari does not: the keyboard covers the bottom of
 * the page and Safari pans the part you can see. So while the keyboard is up,
 * Pocket Tavern sizes its bars, the chat, pages and the message editor to the
 * visible part of the screen (the browser's visualViewport), instead of the
 * whole page. SillyTavern's transform on <html> (a fix for flicker in Chrome)
 * is turned off there too, so the bars are fixed to the screen, not the page.
 */
const ios: { frame: number; sheet: HTMLStyleElement | null } = { frame: 0, sheet: null };

/**
 * The elements that follow Safari's keyboard (styles/shell/ios.css). The visible top and height change every
 * frame while the keyboard slides, so they are set on these elements only (--pt-ios-top and --pt-ios-h do not
 * inherit): on <html> each change restyled the whole page. Each entry names an id, a class or an attribute.
 */
const IOS_KEYBOARD_ELEMENTS = [
    '.pt-appbar', '.pt-tabbar', '.pt-page', '.pt-chat-finder', '.pt-banners', '#pt-fs-editor', `${CHAT} [data-pt-editing]`,
    ...KEYBOARD_FOLLOWERS, CHARACTER_LIBRARY_PANEL, SUMMARY_PROGRESS,
].map(selector => `html.pt-ios-kb ${selector}`).join(', ');

/** Puts the visible top and height on the keyboard-following elements, or takes them away (null). */
function setIosKeyboardVars(top: string | null, height?: string) {
    if (top === null) {
        ios.sheet?.remove();
        ios.sheet = null;
        return;
    }
    if (!ios.sheet) {
        ios.sheet = h('style', { id: 'pt-ios-vars' }) as HTMLStyleElement;
        ios.sheet.textContent = `${IOS_KEYBOARD_ELEMENTS} { --pt-ios-top: 0px; --pt-ios-h: 100dvh; }`;
        document.head.append(ios.sheet);
    }
    const rule = ios.sheet.sheet?.cssRules[0] as CSSStyleRule | undefined;
    if (!rule) return;
    if (rule.style.getPropertyValue('--pt-ios-top') !== top) rule.style.setProperty('--pt-ios-top', top);
    // Given whenever top is.
    if (rule.style.getPropertyValue('--pt-ios-h') !== height) rule.style.setProperty('--pt-ios-h', height!);
}

export function syncIosViewport() {
    const root = document.documentElement;
    const on = active && IS_IOS;
    root.classList.toggle('pt-ios', on);
    const vv = window.visualViewport;
    const keyboard = on && !!vv && keyboardUp();
    root.classList.toggle('pt-ios-kb', keyboard);
    if (keyboard) setIosKeyboardVars(`${Math.round(vv.offsetTop)}px`, `${Math.round(vv.height)}px`);
    else setIosKeyboardVars(null);
}

export function scheduleIosViewport() {
    if (!IS_IOS || ios.frame) return;
    ios.frame = requestAnimationFrame(safe(SOURCE, () => {
        ios.frame = 0;
        syncIosViewport();
        currentShell()?.checkKeyboard();
    }));
}

/** Folding, unfolding or turning the device: sizes and layout (phone ⇄ desktop rail) update together. */
let resizeTimer = 0;
export function onScreenChange() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(safe(SOURCE, () => {
        if (!active) return;
        const wasWide = isWide();
        applyLayout(active && settings.appShell, settings.layout);
        applyLayoutPrefs();
        if (wasWide !== isWide()) {
            syncShell();
            syncConnectionBanner();
        }
        syncIosViewport();
    }), 250);
}

/**
 * The page itself never scrolls in Pocket Tavern: the chat and pages scroll inside
 * it. If something scrolls it anyway (the browser bringing a text box into view),
 * the fixed bars and the message editor would slide off the screen, so put it back.
 * Not on iPhones: Safari scrolls the page on purpose to show the keyboard.
 */
export function onStrayScroll() {
    if (!active || !settings.appShell || IS_IOS) return;
    if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
}

/** On the desktop layout a page stays open beside the chat while you use the chat. */
const keptOpen: HTMLElement[] = [];

/**
 * SillyTavern closes every open panel that is not pinned on any mousedown or touchstart that
 * reaches <html>. On the desktop layout a page stays open beside the chat, so it
 * is marked pinned only while this one event runs (the class has no styling).
 * The event itself still reaches document listeners: menus, pickers and other
 * extensions that close on an outside click. Back, the tab again, or Escape
 * still close the page.
 */
function onChatMouseDown(event: MouseEvent | TouchEvent) {
    const root = document.documentElement;
    if (!active || !root.classList.contains('pt-desktop') || !root.classList.contains('pt-page-open')) return;
    if ((event.target as Element).closest?.('.drawer-content')) return;
    for (const drawer of document.querySelectorAll('.openDrawer:not(.pinnedOpen)')) {
        drawer.classList.add('pinnedOpen');
        keptOpen.push(drawer);
    }
    if (!keptOpen.length) return;
    // Taken off once the event has bubbled to the window, or on the next task if something stopped it.
    window.setTimeout(safe(SOURCE, releaseKeptOpen), 0);
}

function releaseKeptOpen() {
    for (const drawer of keptOpen.splice(0)) drawer.classList.remove('pinnedOpen');
}

/** The SillyTavern popup watch (src/st/popup-watch.ts) while Pocket Tavern is on; the shell takes it over in M1c. */
let stopPopupWatch: (() => void) | null = null;
let stopViewportFollow: (() => void) | null = null;
/** Placeholder messages while a chat loads (src/features/chat-loading.ts). */
export let chatLoading: ReturnType<typeof watchChatLoading> | null = null;
/** A chat opens with its newest messages (src/features/newest-first.ts). */
export let newestFirst: ReturnType<typeof watchNewestFirst> | null = null;

export function applyState() {
    const next = shouldBeActive();
    const changed = next !== active;
    setActive(next);
    if (active) holdTauriTavernPanels(true);
    setFeatureClasses();
    applyAppearance();
    watchRanges(active && settings.touchSizing);
    if (active) {
        startObserver();
        stopPopupWatch ??= startPopupWatch();
        chatLoading ??= watchChatLoading(() => ctx().getCurrentChatId?.() !== undefined);
        newestFirst ??= watchNewestFirst({ context: ctx, settings: () => settings, generating: () => extras.generating });
        // A SillyTavern theme saved from an older version (or changed in SillyTavern since) gets its current values.
        if (changed && String(settings.theme).startsWith('st:')) loadSillyTavernThemes();
        // Kept running while on: adding and removing its page-wide variables for every sheet restyled the whole page twice.
        if (!stopViewportFollow) stopViewportFollow = followViewport(() => currentSheet()?.dialog ?? firstStartDialog(), COMPACT_BELOW);
    } else {
        stopObserver();
        stopPopupWatch?.();
        stopPopupWatch = null;
        chatLoading?.stop();
        chatLoading = null;
        newestFirst?.stop();
        newestFirst = null;
        closeSheet(true);
        closeFullscreenEditor();
        dropFirstStart();
        dropEarly();
        stopViewportFollow?.();
        stopViewportFollow = null;
    }
    syncShell();
    watchTauriTavernAgent(active ? tauriTavernAgentChanged : null);
    if (active && currentPageId() === 'pt-lorebooks' && !lorebookUiOn()) openPage(LOREBOOK_PAGE);
    else if (active && currentPageId() === LOREBOOK_PAGE) syncLorebookMode(LOREBOOK_PAGE);
    syncIosViewport();
    const backGesture = active && settings.backGesture;
    watchOverlays(backGesture);
    followTauriTavernBack(backGesture ? backInApp : null);
    if (!backGesture) resetHistoryTracking();
    else scheduleHistorySync();
    scan();
    syncWandShortcut();
    syncExtras();
    updateStatusLine();
    // Last: everything Pocket Tavern marked in those pages is cleaned first.
    if (!active) holdTauriTavernPanels(false);
    if (changed) console.info(LOG, active ? 'active' : 'inactive');
}

/** TauriTavern's agent arrived, or changed places with the formatting on their shared page: the names of both follow. */
function tauriTavernAgentChanged() {
    currentShell()?.syncTabs();
    if (currentPageId() === 'pt-ai') refreshOwnPage();
    currentShell()?.update();
}

export function isConnected() {
    const status = ctx().onlineStatus;
    return !!status && status !== 'no_connection';
}

export const connection = { timer: 0 };

/** "Not connected to an AI" with Fix (opens API on desktop, AI on phones) while a chat is open and no API is connected. */
export function syncConnectionBanner() {
    window.clearTimeout(connection.timer);
    connection.timer = 0;
    const aiTab = currentShell()?.tabs?.get('pt-ai') ?? currentShell()?.tabs?.get('sys-settings-button');
    aiTab?.classList.toggle('pt-tab-alert', active && !isConnected());
    const context = ctx();
    const inChat = !!(context.groupId || context.characterId !== undefined);
    if (!active || !inChat || isConnected()) {
        hideBanner('connection');
        return;
    }
    // SillyTavern connects by itself at start and when a profile changes; give it a moment.
    connection.timer = window.setTimeout(safe(SOURCE, () => {
        connection.timer = 0;
        if (!active || isConnected()) return;
        showBanner('connection', {
            status: 'warn',
            text: 'Not connected to an AI',
            action: { label: 'Fix', onClick: () => openPage(isWide() ? 'sys-settings-button' : 'pt-ai') },
        });
    }), 2500);
}

/** Pocket Tavern's own pages (AI, Settings) with the actions they need from here. */
/** src/views/messages.ts: versions, folding and Jump to latest, with the switches and helpers from here. */
/** src/features/: features with the switches and helpers from here. */
