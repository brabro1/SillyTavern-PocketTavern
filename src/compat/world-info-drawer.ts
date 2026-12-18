// World Info Drawer (SillyTavern-WorldInfoDrawer, issue #20): replaces SillyTavern's #WorldInfo body with a
// wide split-pane Book Browser + Entry Editor (body.stwid--). When Pocket Tavern's own Lorebook UI is off
// (or scoped away from this layout), #WorldInfo expands beside the desktop rail and fits between phone bars
// (styles/compat/world-info-drawer.css). Keyed strictly on body.stwid--, so it does nothing when absent.
import { WORLD_INFO_DRAWER } from '../st/selectors.ts';
import { safe } from '../core/lifecycle.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'world-info-drawer';
const BODY_CLASS = 'stwid--';
const ROOT_CLASS = 'pt-stwid-open';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'lorebookUiOn'> = null!;
const state = { bodyObserver: null as MutationObserver | null, drawerObserver: null as MutationObserver | null, wasOpen: false, resizeFrame: 0 };

export function setupWorldInfoDrawer(supplied: typeof deps) {
    deps = supplied;
}

function update() {
    const active = !!deps?.active();
    const drawer = document.querySelector(WORLD_INFO_DRAWER);
    const open = active
        && !deps.lorebookUiOn()
        && document.body.classList.contains(BODY_CLASS)
        && !!drawer?.classList.contains('openDrawer');
    document.documentElement.classList.toggle(ROOT_CLASS, open);
    // Notify World Info Drawer's splitter once the expanded width is in layout so its bounds recalculate cleanly.
    if (open && !state.wasOpen) {
        cancelAnimationFrame(state.resizeFrame);
        state.resizeFrame = requestAnimationFrame(safe(SOURCE, () => {
            state.resizeFrame = 0;
            if (document.documentElement.classList.contains(ROOT_CLASS)) {
                window.dispatchEvent(new Event('resize'));
            }
        }));
    }
    state.wasOpen = open;
}

export function syncWorldInfoDrawer() {
    if (!deps?.active()) {
        state.bodyObserver?.disconnect();
        state.drawerObserver?.disconnect();
        state.bodyObserver = null;
        state.drawerObserver = null;
        cancelAnimationFrame(state.resizeFrame);
        state.resizeFrame = 0;
        state.wasOpen = false;
        document.documentElement.classList.remove(ROOT_CLASS);
        return;
    }
    if (!state.bodyObserver) {
        state.bodyObserver = new MutationObserver(safe(SOURCE, update));
        state.bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    const drawer = document.querySelector(WORLD_INFO_DRAWER);
    if (drawer && !state.drawerObserver) {
        state.drawerObserver = new MutationObserver(safe(SOURCE, update));
        state.drawerObserver.observe(drawer, { attributes: true, attributeFilter: ['class'] });
    }
    update();
}
