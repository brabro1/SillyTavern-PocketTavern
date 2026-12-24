// Pages (DESIGN.md → Information architecture): SillyTavern's top-bar drawers and Pocket Tavern's own pages, one open at
// a time; which place (tab) each belongs to; Back from a page to its place; Characters' list, page and card.
import { CHARACTER_LIBRARY_BUTTON, closeCharacterLibrary } from '../compat/character-library.ts';
import { characterTarget, endCardPeek, openCharacterPage } from '../st/characters.ts';
import { FORMATTING_PAGE, hasTauriTavernAgent, pickTauriTavernAgent, tauriTavernAgentShown, TT_AGENT } from '../compat/tauritavern.ts';
import { closePromptEditor } from '../st/ai.ts';
import { closeLoreEntry, editedLorebook, nativeLorebookOverPage, openLorebook } from '../st/lorebooks.ts';
import { CHARACTER_LIST, OPEN_PAGE, openPageContent, TOP_DRAWERS } from '../st/selectors.ts';
import { closeOwnPage, currentOwnPage, homeScreenOpen, isOwnPage, openOwnPage, refreshOwnPage } from './page.ts';
import { closeFloatingWindow, focusFloatingWindow, handlePageOpenInWindow, isFloatingWindowOpen } from './windows.ts';
import { isShown, scheduleHistorySync } from './history.ts';
import { safe } from '../core/lifecycle.ts';
import { AI_PAGES } from '../views/ai.ts';
import { CHAT_PAGES, LORE_PAGES, SETTINGS_OWN_PAGES, SETTINGS_PAGES, SUB_PAGES } from '../views/settings.ts';
import { backToHome } from '../features/assistant/talk.ts';
import { LOREBOOK_PAGE } from '../views/lorebooks.ts';
import type { AppDeps } from '../core/deps.ts';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'isWide' | 'lorebookUiOn' | 'settings' | 'showHomeNow'> & {
    refreshShell: (now?: boolean) => void;
} = null!;

export function setupPages(supplied: typeof deps) {
    deps = supplied;
}

/** SillyTavern's top-bar drawers, keyed by the id of their `.drawer` element. Icons come from icons.js. */
export const PAGES = {
    'ai-config-button': { title: 'Presets', long: 'AI response settings', icon: 'sliders' },
    'sys-settings-button': { title: 'API', long: 'API connection', icon: 'plug' },
    'advanced-formatting-button': { title: 'Formatting', long: 'Prompt formatting', icon: 'type' },
    'WI-SP-button': { title: 'Lorebooks', long: 'Lorebooks and World Info', icon: 'book' },
    'user-settings-button': { title: 'SillyTavern', long: 'User settings', icon: 'tavern' },
    'backgrounds-button': { title: 'Backgrounds', long: 'Chat backgrounds', icon: 'image' },
    'extensions-settings-button': { title: 'Extensions', long: 'Extensions and add-ons', icon: 'puzzle' },
    'persona-management-button': { title: 'Personas', long: 'Who you are in the chat', icon: 'smile' },
    'rightNavHolder': { title: 'Characters', long: 'Characters and groups', icon: 'users' },
};

export const TABS = [
    { id: 'chat', label: 'Chats', icon: 'chats' },
    { id: 'rightNavHolder', label: 'Characters', icon: 'users' },
    { id: 'pt-lorebooks', label: 'Lorebooks', icon: 'book' },
    { id: 'pt-ai', label: 'AI', icon: 'sparkles' },
    { id: 'pt-settings', label: 'Settings', icon: 'settings' },
];

/** Optional sixth place for Extensions and third-party extension menus on phones (issue #18). */
const EXTENSIONS_TAB = { id: 'pt-extensions', label: 'Extensions', icon: 'puzzle' };

/** Direct desktop rail: every primary SillyTavern tool one click away, with no mobile hub detours. */
const DESKTOP_TABS = [
    { id: 'chat', label: 'Chats', icon: 'chats' },
    { id: 'rightNavHolder', label: 'Characters', icon: 'users' },
    { id: 'pt-lorebooks', label: 'Lorebooks', icon: 'book' },
    { id: 'ai-config-button', label: 'Presets', icon: 'sliders' },
    { id: 'sys-settings-button', label: 'API', icon: 'plug' },
    { id: 'persona-management-button', label: 'Personas', icon: 'smile' },
    { id: 'advanced-formatting-button', label: 'Formatting', icon: 'type' },
    { id: 'backgrounds-button', label: 'Backgrounds', icon: 'image' },
    { id: 'pt-extensions', label: 'Extensions', icon: 'puzzle' },
    { id: 'pt-settings', label: 'Settings', icon: 'settings' },
];

/** TauriTavern's agent, only where it is (src/compat/tauritavern.ts). */
const AGENT = { title: 'Agent', long: 'TauriTavern\'s own assistant, which can use the app for you', icon: 'pointer-click' };

/** The navigation places shown right now (ten direct icons on desktop, and TauriTavern's agent; five or six tabs on phones). */
export function activeTabs() {
    if (deps?.isWide?.()) {
        if (!hasTauriTavernAgent()) return DESKTOP_TABS;
        const at = DESKTOP_TABS.findIndex(tab => tab.id === FORMATTING_PAGE);
        return [...DESKTOP_TABS.slice(0, at), { id: TT_AGENT, label: AGENT.title, icon: AGENT.icon }, ...DESKTOP_TABS.slice(at)];
    }
    return deps?.settings().extensionsTab
        ? [TABS[0], TABS[1], TABS[2], TABS[3], EXTENSIONS_TAB, TABS[4]]
        : TABS;
}

/** Top-bar drawers added by other extensions (e.g. Character Library, 3D Dice Roller). */
export function extensionDrawers() {
    return Array.from(document.querySelectorAll(TOP_DRAWERS))
        .filter(drawer => drawer.id && !TABS.some(tab => tab.id === drawer.id) && !AI_PAGES.includes(drawer.id) && drawer.id !== LOREBOOK_PAGE && !SETTINGS_PAGES.includes(drawer.id))
        .map(drawer => {
            const info = pageInfo(drawer);
            return { id: drawer.id, title: info.title, icon: info.icon };
        });
}

/** The place a SillyTavern page belongs to: its tab stays lit, and Back from it returns to that place. */
export function placeOf(pageId: string | null | undefined): string {
    if (!pageId || pageId === 'pt-chats' || CHAT_PAGES.includes(pageId)) return 'chat';
    if (pageId === 'pt-character') return 'rightNavHolder';
    if (pageId === 'pt-assistant' || pageId === 'pt-create' || pageId === 'pt-create-settings' || pageId === 'pt-lore-settings') return placeOf(SUB_PAGES[pageId]);
    if (SETTINGS_OWN_PAGES.includes(pageId!)) return 'pt-settings';
    if (pageId === LOREBOOK_PAGE || LORE_PAGES.includes(pageId!)) return 'pt-lorebooks';
    if (deps?.isWide?.()) {
        if (pageId === TT_AGENT || DESKTOP_TABS.some(tab => tab.id === pageId)) return pageId;
        if (pageId === 'extensions-settings-button') return 'pt-extensions';
        if (pageId === 'user-settings-button') return 'pt-settings';
        if (pageId === 'pt-ai') return 'ai-config-button';
        if (isOwnPage(pageId)) return pageId;
        return 'pt-extensions';
    }
    if (pageId === 'pt-extensions') return deps?.settings().extensionsTab ? 'pt-extensions' : 'pt-settings';
    if (isOwnPage(pageId) || TABS.some(tab => tab.id === pageId)) return pageId;
    if (pageId === TT_AGENT || AI_PAGES.includes(pageId!)) return 'pt-ai';
    if (deps?.settings().extensionsTab && (pageId === 'extensions-settings-button' || !SETTINGS_PAGES.includes(pageId!))) {
        return 'pt-extensions';
    }
    return 'pt-settings';
}


export function drawerById(id: string | null | undefined) {
    // Two pages in one drawer.
    const drawer = document.getElementById(id === TT_AGENT && hasTauriTavernAgent() ? FORMATTING_PAGE : id as string);
    return drawer?.classList.contains('drawer') ? drawer : null;
}

/** The id of the top-bar drawer that is currently open, if any. */
export function currentPageId() {
    const own = currentOwnPage();
    if (own) return own;
    const content = openPageContent();
    const id = content?.closest('.drawer')?.id || null;
    return id === FORMATTING_PAGE && tauriTavernAgentShown() ? TT_AGENT : id;
}

export function pageInfo(drawer: HTMLElement, id: string | null = drawer.id): { title: string; long: string; icon: string } {
    if (id === TT_AGENT) return AGENT;
    const known = (PAGES as Record<string, { title: string; long: string; icon: string }>)[drawer.id];
    if (known) return known;
    const iconEl = drawer.querySelector('.drawer-icon');
    const faClass = Array.from(iconEl?.classList ?? []).find(name => name.startsWith('fa-') && !['fa-solid', 'fa-fw', 'fa-regular'].includes(name));
    const title = iconEl?.getAttribute('title') || drawer.getAttribute('title') || drawer.id.replace(/[-_]+/g, ' ');
    return { title, long: '', icon: faClass ?? 'fa-puzzle-piece' };
}

/** Remembers where Back from a page returns: the page it was opened from ('' for the chat, with none open), unless that would lead round in a circle. */
export function cameFrom(id: string, from: string | null) {
    for (let page: string | null | undefined = from; page; page = SUB_PAGES[page]) if (page === id) return;
    SUB_PAGES[id] = from ?? '';
}

/** A page someone was shown from elsewhere: Back returns there, once ('' for the chat, with no page open). */
let shownFrom: { id: string; back: string } | null = null;
export const comeBackFrom = (id: string, back: string) => {
    shownFrom = { id, back };
};
/** Where Back goes from this page when it was shown from elsewhere. */
export const backToOf = (id: string | null | undefined) => (shownFrom && shownFrom.id === id ? shownFrom.back : null);

export function openPage(id: string | null | undefined) {
    if (shownFrom?.id !== id) shownFrom = null;
    if (id !== CHARACTER_LIBRARY_BUTTON) closeCharacterLibrary();
    pickTauriTavernAgent(id);
    // One drawer holds both: a window with the formatting makes room for the agent.
    if (id === TT_AGENT) closeFloatingWindow(FORMATTING_PAGE);
    // Chats is the main screen already (desktop with no chat open): whatever is beside it closes.
    if (id === 'pt-chats' && homeScreenOpen()) {
        closePages();
        return;
    }
    if (handlePageOpenInWindow(id)) return;
    if (isFloatingWindowOpen(id)) {
        focusFloatingWindow(id, { uncollapse: true, pulse: true });
        return;
    }
    if (isOwnPage(id)) {
        closeDrawers();
        openOwnPage(id as string);
        return;
    }
    const drawer = drawerById(id);
    if (!drawer) {
        closeOwnPage();
        return;
    }
    const content = drawer.querySelector(':scope > .drawer-content');
    // A top-bar extension button with no drawer panel of its own (e.g. Character Library, popup or tool-panel
    // triggers) will never fire the drawer observer: close our own page non-silently first so pt-page-open,
    // its header and the resize edge do not stay stuck on screen (issue #45).
    closeOwnPage(!!content);
    // One page at a time. SillyTavern leaves a locked panel (e.g. the Characters lock) open when another
    // one opens, so the page you left would stay open under the new one and its tab could not be picked
    // again. Pocket Tavern shows one page beside the chat, so a locked one closes here too.
    for (const open of document.querySelectorAll(OPEN_PAGE)) {
        if (open.parentElement !== drawer) open.parentElement!.querySelector(':scope > .drawer-toggle')?.click();
    }
    if (content?.classList.contains('openDrawer')) {
        deps?.refreshShell?.();
        return;
    }
    const toggle = drawer.querySelector(':scope > .drawer-toggle') ?? drawer;
    toggle.click();
    // If a drawer's toggle did not open its .drawer-content (e.g. it opened a popup or custom overlay instead),
    // sync the shell on the next frame so pt-page-open cannot stay stuck from the silently closed own page.
    if (content && !content.classList.contains('openDrawer')) {
        requestAnimationFrame(safe('pages', () => {
            if (!currentPageId()) deps?.refreshShell?.();
        }));
    }
}

export function closePages() {
    const open = currentPageId();
    closeOwnPage();
    closeDrawers();
    // Nothing follows it: the room it took is given back in this frame.
    if (open && !currentPageId()) deps?.refreshShell?.(true);
}

export function closeDrawers() {
    // The prompt editor lives outside the Presets drawer and would stay on screen; an open lorebook
    // entry would stay marked inside the hidden World Info drawer and hijack Back/Escape elsewhere.
    closePromptEditor();
    closeLoreEntry();
    for (const content of document.querySelectorAll(OPEN_PAGE)) {
        content.parentElement!.querySelector(':scope > .drawer-toggle')?.click();
    }
}

/** Back from a page: from one of SillyTavern's pages to the place it belongs to (AI, Settings), else to the chat. */
export function backFromPage() {
    const id = currentPageId();
    const back = backToOf(id);
    if (back) {
        openPage(back);
        return;
    }
    if (back === '') {
        shownFrom = null;
        closePages();
        return;
    }
    // Pages opened from another settings page (the Draft helper from Pocket Tavern, the theme editor from Customize).
    // The assistant about one thing, opened from its first page: back to that page.
    if (id === 'pt-assistant' && backToHome()) {
        refreshOwnPage();
        scheduleHistorySync();
        return;
    }
    if (SUB_PAGES[id as string]) {
        openPage(SUB_PAGES[id as string]);
        return;
    }
    // SillyTavern's editor of a lorebook: back to Pocket Tavern's page of it.
    if (id === LOREBOOK_PAGE && nativeLorebookOverPage()) {
        openLorebook(editedLorebook());
        return;
    }
    // A character's page opened from Chats goes back to Chats; opened from a chat header goes back to the chat.
    if (id === 'pt-character') {
        const origin = characterTarget.from;
        characterTarget.from = 'characters';
        if (origin === 'chats') {
            openPage('pt-chats');
            return;
        }
        if (origin === 'chat') {
            closePages();
            return;
        }
    }
    // A character's card (editing, a new character, a group): back to their page only when opened from
    // there, back to the chat when opened from the chat header, else to the list.
    if (id === 'rightNavHolder' && characterCardShown()) {
        const fromPage = characterTarget.editFromPage;
        const origin = characterTarget.from;
        characterTarget.editFromPage = false;
        endCardPeek();
        document.getElementById('rm_button_characters')?.click();
        if (fromPage && characterTarget.chid !== null) {
            openCharacterPage(characterTarget.chid, { from: origin });
        } else if (origin === 'chat') {
            characterTarget.from = 'characters';
            closePages();
        }
        return;
    }
    // When Pocket Tavern's Lorebook UI is off, SillyTavern's World Info is the place's root (issue #16).
    if (id === LOREBOOK_PAGE && deps && !deps.lorebookUiOn()) {
        closePages();
        return;
    }
    // On desktop or with the Extensions button on, when there are no extra extension drawers, Extensions itself is the place's root.
    if (id === 'extensions-settings-button' && (deps?.isWide?.() || deps?.settings().extensionsTab) && !extensionDrawers().length) {
        closePages();
        return;
    }
    const place = id ? placeOf(id) : null;
    if (place && place !== id && (isOwnPage(place) || drawerById(place))) {
        if (place === 'rightNavHolder') showCharacterList();
        openPage(place);
    } else closePages();
}

/** A character's card, a new character or a group is open in Characters instead of the list. */
export function characterCardShown() {
    return isShown(document.getElementById('rm_ch_create_block')) || isShown(document.getElementById('rm_group_chats_block'));
}

/** Leaves the open chat for Chats, the home. */
export function goHome() {
    const page = currentPageId() ?? '';
    // On a phone the list is the home itself. On desktop the list leaves the panel for the main screen and a page about
    // the chat goes with it; anything else stays beside the main screen as it stood beside the chat.
    if (deps?.isWide?.() ? page === 'pt-chats' || CHAT_PAGES.includes(page) || document.documentElement.classList.contains('pt-panel-full') : page !== 'pt-chats') closePages();
    // SillyTavern's own "Close chat" (it waits until a reply has finished).
    const close = () => document.getElementById('option_close_chat')?.click();
    // The Chats home is painted first (src/shell/chats-home.ts → showHomeNow), then SillyTavern closes the chat.
    if (deps?.showHomeNow?.()) requestAnimationFrame(safe('pages', () => window.setTimeout(safe('pages', close), 0)));
    else close();
}

/**
 * Shows SillyTavern's character list in the right panel. Skipped when the list is
 * already showing: asking again makes SillyTavern throw the list away and draw it anew.
 */
export function showCharacterList() {
    const block = document.getElementById('rm_characters_block');
    if (block && block.style.display !== 'none' && getComputedStyle(block).display !== 'none' && block.querySelector(`${CHARACTER_LIST} > *`)) return;
    document.getElementById('rm_button_characters')?.click();
}
