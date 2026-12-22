// Character Library (another extension) in its Embedded Panel mode (issues #1, #21, #45). Its panel covers
// the workspace, so Pocket Tavern watches it open and close: on desktop it fills the workspace beside the
// left rail from the top edge (hiding the column headers and panel drag edge); on a phone it sits between
// the top bar (showing ‹ and its title) and the tab bar. Back and every tab close it, the way its own button
// does. Without the extension (no panel on the page) nothing here does anything.
import { safe } from '../core/lifecycle.ts';
import { TOP_SETTINGS_HOLDER } from '../st/selectors.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'character-library';
const PANEL = '#charlib-embedded-container';
const ROOT_CLASS = 'pt-charlib-open';
/** Its embedded panel (it follows Safari's keyboard like a page: src/core/activation.ts). */
export const CHARACTER_LIBRARY_PANEL = PANEL;
const TOGGLE = '#st-gallery-btn, #charlib-launcher-dropdown [data-action="library"]';
/** Its own top-bar button's id: opening it must not close the panel it is about to open. */
export const CHARACTER_LIBRARY_BUTTON = 'st-gallery-btn';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active'> & {
    onClose: () => void;
    onOpen: () => void;
} = null!;
const state = { bodyObserver: null as MutationObserver | null, panelObserver: null as MutationObserver | null, watchedPanel: null as HTMLElement | null, wasOpen: false };

const isShown = (element: Element | null) => !!element && getComputedStyle(element).display !== 'none';

export function setupCharacterLibrary(supplied: typeof deps) {
    deps = supplied;
}

/** True while Character Library's embedded panel is visible (so startup never covers it with Chats: issue #21). */
export function characterLibraryOpen() {
    return isShown(document.querySelector(PANEL));
}

function watchPanel(panel: HTMLElement | null) {
    if (panel === state.watchedPanel) return;
    state.panelObserver?.disconnect();
    state.panelObserver = null;
    state.watchedPanel = panel ?? null;
    if (!panel) return;
    state.panelObserver = new MutationObserver(safe(SOURCE, update));
    state.panelObserver.observe(panel, { attributes: true, attributeFilter: ['style', 'class'] });
}

function update() {
    const active = !!deps?.active();
    const panel = active ? document.querySelector(PANEL) : null;
    if (active) watchPanel(panel);
    const open = active && isShown(panel);
    document.documentElement.classList.toggle(ROOT_CLASS, open);
    if (open === state.wasOpen) return;
    state.wasOpen = open;
    if (open) deps?.onOpen?.();
    else deps?.onClose?.();
}

export function syncCharacterLibrary() {
    if (!deps?.active()) {
        state.bodyObserver?.disconnect();
        state.panelObserver?.disconnect();
        state.bodyObserver = null;
        state.panelObserver = null;
        state.watchedPanel = null;
        state.wasOpen = false;
        document.documentElement.classList.remove(ROOT_CLASS);
        return;
    }
    if (!state.bodyObserver) {
        state.bodyObserver = new MutationObserver(safe(SOURCE, records => {
            for (const record of records) {
                for (const node of [...(record.addedNodes ?? []) as NodeListOf<Element>, ...(record.removedNodes ?? []) as NodeListOf<Element>] as Element[]) {
                    if (node.nodeType === 1 && node.matches?.(PANEL)) {
                        update();
                        return;
                    }
                }
            }
        }));
        state.bodyObserver.observe(document.body, { childList: true });
    }
    update();
}

/** Closes the embedded panel the way it closes itself (its button toggles it); true when it was open. */
export function closeCharacterLibrary() {
    const panel = document.querySelector(PANEL);
    if (!isShown(panel)) return false;
    const toggle = document.querySelector(TOGGLE);
    if (toggle) toggle.click();
    if (isShown(panel)) {
        panel!.style.display = 'none';
        document.querySelector(TOP_SETTINGS_HOLDER)?.style.removeProperty('display');
    }
    update();
    return true;
}

/** Its panel as one of the layers Back closes (src/shell/history.ts → OVERLAYS). */
export const CHARACTER_LIBRARY_OVERLAY = { selector: PANEL, close: () => closeCharacterLibrary() };
