// Back (DESIGN.md → Layouts → Back): Android's back gesture, the browser's Back and Escape close whatever is on top
// (the picture viewer, SillyTavern's popups, Guided Generations' popups, the message editor, search in the chat,
// a lorebook entry, a sheet, a settings section, a page) instead of leaving SillyTavern. One history entry per
// open layer, reconciled after every change, so layers SillyTavern opens or closes by itself stay in step.
import { CHARACTER_LIBRARY_OVERLAY } from '../compat/character-library.ts';
import { closeGuidedPopup, guidedPopups, isGuidedPopup, openGuidedPopups } from '../compat/guided-generations.ts';
import { chatFinderOpen, closeChatFinder } from '../features/chat-finder.ts';
import { sceneAside } from '../features/scene.ts';
import { closeViewer, viewerOpen } from '../features/picture-viewer.ts';
import { closeFullscreenEditor, fullscreenEditorOpen } from '../features/fullscreen-editor.ts';
import { leavePromptEditor, promptEditorOpen, promptFull, setPromptFull } from '../st/ai.ts';
import { closeLoreEntry, nativeLorebookOverPage, openLoreEntry } from '../st/lorebooks.ts';
import { LOREBOOK_PAGE } from '../views/lorebooks.ts';
import { assistantDepth } from '../features/assistant/talk.ts';
import { CHAT_PAGES, SUB_PAGES } from '../views/settings.ts';
import { closePageSection, pageSectionOpen } from '../st/settings.ts';
import { selectingCharacters, stopSelecting } from '../st/character-select.ts';
import { BULK_TAGS_CLOSE, BULK_TAGS_POPUP, CHARACTER_POPUP, CHARACTER_POPUP_CLOSE, CHAT, CHAT_HISTORY_POPUP, CHAT_HISTORY_CLOSE, MESSAGE_EDITOR, PROMPT_MANAGER_POPUP } from '../st/selectors.ts';
import { backToOf } from './pages.ts';
import { closeSheet, currentSheet } from './sheet.ts';
import { backFromStart, firstStartDepth } from './first-start.ts';
import { safe } from '../core/lifecycle.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'history';

const LOG = '[Pocket Tavern]';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, '$j' | 'active' | 'backFromPage' | 'characterCardShown' | 'currentPageId' | 'isFocusMode' | 'placeOf' | 'settings'> & {
    exitFocusMode: () => void;
    /** Whether a chat is open. */
    chatOpen: () => boolean;
    goHome: () => void;
} = null!;

export function setupHistory(supplied: typeof deps) {
    deps = supplied;
    nav.floor = history.state?.pt ?? 0;
}


/**
 * Android's back gesture should close whatever is on top (a sheet, a popup, a
 * page) instead of leaving SillyTavern. We keep one history entry per open
 * layer and reconcile after every change, so pages that SillyTavern opens or
 * closes on its own stay in step too.
 */
const nav = { depth: 0, floor: 0, suppress: 0, timer: 0, guard: 0, observer: null as MutationObserver | null };

/**
 * Older SillyTavern overlays that are plain <div>s rather than <dialog>s.
 * The prompt editor comes first: it sits on top of the Presets page.
 */
/** An overlay Back closes: how to find it, how to close it (a function, or the selector of its close button), and how to tell it is open when being on screen is not enough. */
type Overlay = { selector: string; close: string | (() => unknown); open?: () => boolean };

export const OVERLAYS: Overlay[] = [
    // Back leaves full screen first, then the editor (asking if there are unsaved changes).
    { selector: PROMPT_MANAGER_POPUP, close: () => (promptFull() ? setPromptFull(false) : leavePromptEditor()), open: () => promptEditorOpen() },
    { selector: CHAT_HISTORY_POPUP, close: CHAT_HISTORY_CLOSE },
    { selector: CHARACTER_POPUP, close: CHARACTER_POPUP_CLOSE },
    { selector: BULK_TAGS_POPUP, close: BULK_TAGS_CLOSE },
    // Character Library (another extension) in its Embedded Panel mode: a page of its own (issue #1).
    CHARACTER_LIBRARY_OVERLAY,
];

export function isShown(element: Element | null) {
    if (!element || !element.isConnected || (element as HTMLElement).hidden) return false;
    const inline = (element as HTMLElement).style.display;
    if (inline === 'none') return false;
    if (inline === 'block' || inline === 'flex' || inline === 'grid') return true;
    return getComputedStyle(element).display !== 'none';
}

// -- the message editor: SillyTavern edits a message in place; on a phone that edit gets its own full page

/** SillyTavern edits a message in place; on a phone that edit gets its own full page. */
function editingTextarea() {
    return document.querySelector(`${CHAT} ${MESSAGE_EDITOR}`);
}

export function editorOpen() {
    return deps.active() && deps.settings().chatStyle && !!editingTextarea();
}

function saveEditor() {
    editingTextarea()?.closest('.mes')?.querySelector('.mes_edit_done')?.click();
}

export function syncEditorState() {
    const on = deps.active() && editorOpen();
    document.documentElement.classList.toggle('pt-editing', on);
    if (on) sceneAside();
    // The message being edited is marked, so the full-page editor's size (styles/shell/app-shell.css →
    // --pt-bottom) is set on it alone and not on every message of the chat.
    const host = on ? editingTextarea()?.closest('.mes') : null;
    for (const marked of document.querySelectorAll('[data-pt-editing]')) if (marked !== host) marked.removeAttribute('data-pt-editing');
    if (host && !host.hasAttribute('data-pt-editing')) host.setAttribute('data-pt-editing', '');
    if (on) {
        const box = editingTextarea();
        // SillyTavern sizes the box to its text; the page gives it the whole height instead.
        box!.style.removeProperty('height');
    }
    scheduleHistorySync();
}

export function openOverlays() {
    return OVERLAYS.filter(overlay => (overlay.open ? overlay.open() : isShown(document.querySelector(overlay.selector))));
}

function pageDepth(id: string | null): number {
    if (!id || id === 'pt-chats') return 0;
    if (CHAT_PAGES.includes(id)) return 1;
    const back = backToOf(id);
    if (back !== null && back !== id) return pageDepth(back) + 1;
    if (SUB_PAGES[id] !== undefined) return pageDepth(SUB_PAGES[id]) + 1 + (id === 'pt-assistant' ? assistantDepth() : 0);
    if (id === 'rightNavHolder' && deps.characterCardShown?.()) return 2;
    if ((id === LOREBOOK_PAGE && nativeLorebookOverPage())) return 3;
    const place = deps.placeOf?.(id);
    if (place && place !== id) return 2;
    return 1;
}

function openLayerCount() {
    let count = pageDepth(deps.currentPageId());
    count += openOverlays().length;
    count += openGuidedPopups().length;
    count += document.querySelectorAll('dialog.popup[open]').length;
    if (currentSheet()) count += 1;
    count += firstStartDepth();
    if (viewerOpen()) count += 1;
    if (fullscreenEditorOpen()) count += 1;
    if (editorOpen()) count += 1;
    if (chatFinderOpen()) count += 1;
    if (openLoreEntry()) count += 1;
    if (selectingCharacters()) count += 1;
    if (pageSectionOpen()) count += 1;
    if (deps.isFocusMode?.()) count += 1;
    return count;
}

export function watchOverlays(on: boolean) {
    nav.observer?.disconnect();
    nav.observer = null;
    if (!on) return;
    // Guided Generations adds its popups to <body> and shows or hides them with their style (src/compat/guided-generations.ts).
    const watchGuidedPopup = (popup: Node) => nav.observer!.observe(popup, { attributes: true, attributeFilter: ['style'] });
    nav.observer = new MutationObserver(safe(SOURCE, records => {
        let relevant = false;
        for (const record of records) {
            if (record.type === 'attributes') {
                relevant = true;
                continue;
            }
            for (const node of (record.addedNodes ?? []) as NodeListOf<Element>) {
                if (node.nodeType !== 1) continue;
                if (isGuidedPopup(node)) {
                    watchGuidedPopup(node);
                    relevant = true;
                } else if (node.tagName === 'DIALOG' || OVERLAYS.some(overlay => node.matches(overlay.selector))) {
                    if (node.tagName !== 'DIALOG') nav.observer!.observe(node, { attributes: true, attributeFilter: ['style', 'class'] });
                    relevant = true;
                }
            }
            if (!relevant) {
                for (const node of (record.removedNodes ?? []) as NodeListOf<Element>) {
                    if (node.nodeType === 1 && (node.tagName === 'DIALOG' || isGuidedPopup(node) || OVERLAYS.some(overlay => node.matches(overlay.selector)))) {
                        relevant = true;
                        break;
                    }
                }
            }
        }
        if (relevant) scheduleHistorySync();
    }));
    for (const overlay of OVERLAYS) {
        const element = document.querySelector(overlay.selector);
        if (element) nav.observer!.observe(element, { attributes: true, attributeFilter: ['style', 'class'] });
    }
    nav.observer!.observe(document.body, { childList: true });
    guidedPopups().forEach(watchGuidedPopup);
}

export function scheduleHistorySync(delay = 220) {
    window.clearTimeout(nav.timer);
    nav.timer = window.setTimeout(safe(SOURCE, syncHistory), delay);
}

/** How many of our entries the browser is really on. The floor is what a visit before a reload left under them. */
function browserDepth(state: { pt?: number } | null = history.state) {
    return Math.max(0, (state?.pt ?? 0) - nav.floor);
}

/** Reloading: the browser's history is left alone until the page is gone. */
let reloading = false;

/**
 * Loads the page again. Stepping back in the browser's history cancels a reload that has just begun, and closing a question
 * steps back a moment later: so a step under way is waited for, and none is made after.
 */
export function reloadPage() {
    if (reloading) return;
    reloading = true;
    const since = performance.now();
    const go = safe(SOURCE, () => {
        if (nav.suppress && performance.now() - since < 5000) {
            window.setTimeout(go, 50);
            return;
        }
        // Another question on the way out (a page may ask before it goes) can keep the page here.
        window.setTimeout(safe(SOURCE, () => { reloading = false; scheduleHistorySync(); }), 10000);
        location.reload();
    });
    go();
}

function syncHistory() {
    nav.timer = 0;
    if (reloading) return;
    if (!deps.active() || !deps.settings().backGesture) return;
    if (nav.suppress) {
        scheduleHistorySync();
        return;
    }
    const want = openLayerCount();
    try {
        if (want > nav.depth) {
            while (nav.depth < want) {
                nav.depth += 1;
                history.pushState({ pt: nav.floor + nav.depth }, '');
            }
        } else if (want < nav.depth) {
            // Counted from where the browser really is: one step too many would leave SillyTavern.
            const steps = browserDepth() - want;
            nav.depth = want;
            if (steps <= 0) return;
            nav.suppress = 1;
            history.go(-steps);
            // A busy phone can take seconds to answer. Going on before it has would count its answer as a Back press.
            window.clearTimeout(nav.guard);
            nav.guard = window.setTimeout(safe(SOURCE, () => { nav.suppress = 0; nav.depth = browserDepth(); scheduleHistorySync(); }), 5000);
        }
    } catch (error) {
        console.debug(LOG, 'History sync skipped', error);
    }
}

function closeTopLayer() {
    // SillyTavern's modal popups sit above every Pocket Tavern layer that was there first (DESIGN.md → Z-index bands).
    const popups = document.querySelectorAll<HTMLDialogElement>('dialog.popup[open]');
    const top = popups[popups.length - 1];
    // What was opened from inside a popup (a lorebook list, a picture) was added after it, and closes before it.
    const above = top && [...document.querySelectorAll('dialog.pt-sheet[open], dialog.pt-viewer[open]')]
        .some(dialog => top.compareDocumentPosition(dialog) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (top && !above) {
        const ev = new Event('cancel', { cancelable: true });
        if (top.dispatchEvent(ev) && top.open) top.close();
        return true;
    }
    const guidedPopup = openGuidedPopups().pop();
    if (guidedPopup) {
        closeGuidedPopup(guidedPopup);
        return true;
    }
    if (fullscreenEditorOpen()) {
        closeFullscreenEditor();
        return true;
    }
    if (viewerOpen()) {
        closeViewer();
        return true;
    }
    if (currentSheet()) {
        closeSheet();
        return true;
    }
    if (firstStartDepth()) {
        backFromStart();
        return true;
    }
    if (editorOpen()) {
        // Back keeps your changes, like a notes app. Cancel is still a tap away.
        saveEditor();
        return true;
    }
    if (chatFinderOpen()) {
        closeChatFinder();
        return true;
    }
    if (openLoreEntry()) {
        closeLoreEntry();
        return true;
    }
    const overlays = openOverlays();
    if (overlays.length) {
        const { close } = overlays[0];
        if (typeof close === 'function') close();
        else deps.$j()(close).trigger('click');
        return true;
    }
    if (selectingCharacters()) {
        stopSelecting();
        return true;
    }
    if (closePageSection()) return true;
    if (deps.currentPageId()) {
        deps.backFromPage();
        return true;
    }
    if (deps.isFocusMode?.()) {
        deps.exitFocusMode?.();
        return true;
    }
    return false;
}

/**
 * Back in TauriTavern's Android app, where no popstate comes. One step back, from a chat to Chats, and out of the app from
 * there. Null leaves it to TauriTavern: a dialog that is not ours, or Back turned off.
 */
export function backInApp(): boolean | null {
    if (!deps.active() || !deps.settings().backGesture) return null;
    if ([...document.querySelectorAll('dialog[open]')].some(dialog => !dialog.matches('.popup, [class^="pt-"]'))) return null;
    if (openLayerCount() > 0 && closeTopLayer()) {
        scheduleHistorySync();
        return true;
    }
    if (!deps.chatOpen() || deps.currentPageId()) return false;
    deps.goHome();
    return true;
}

export function onPopState(event: PopStateEvent) {
    const at = browserDepth(event.state);
    if (nav.suppress) {
        nav.suppress = 0;
        window.clearTimeout(nav.guard);
        // Somewhere else than asked: Back was pressed at the same moment. The next sync evens it out.
        if (at !== nav.depth) scheduleHistorySync();
        nav.depth = at;
        return;
    }
    if (!deps.active() || !deps.settings().backGesture) return;
    if (at > nav.depth) {
        // Forward: what was closed stays closed.
        nav.depth = at;
        scheduleHistorySync(0);
    } else if (nav.depth > 0) {
        nav.depth = at;
        closeTopLayer();
        scheduleHistorySync(400);
    } else if (event.state?.pt) {
        // A leftover entry from before a reload: nothing is open, so keep going back.
        history.back();
    }
}

export function resetHistoryTracking() {
    window.clearTimeout(nav.timer);
    window.clearTimeout(nav.guard);
    nav.timer = 0;
    nav.guard = 0;
    nav.depth = 0;
    nav.floor = history.state?.pt ?? 0;
    nav.suppress = 0;
}
