// The moves (DESIGN.md → Motion): every page change in Pocket Tavern is one of three, made here and nowhere else.
//   tab  another place, or the same page showing something else: it fades in
//   push a page opened from this one: it comes in from the end edge
//   back the page you came from: it comes in from the start edge
// Sheets, menus and popups rise from the bottom instead (styles/shell/motion.css). Only transform and opacity move.
import type { AppDeps } from '../core/deps.ts';
import { isRtl } from '../core/i18n.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'EASE' | 'active' | 'motionAllowed' | 'settings'> = null!;

export function setupMoves(supplied: typeof deps) {
    deps = supplied;
}

export type Move = 'tab' | 'push' | 'back';

/** How far a page slides, in px, and how long each move takes, in ms (inside --pt-dur-fast … --pt-dur-slow). */
const DISTANCE = 32;
const TIME = { tab: 160, push: 240, back: 200 };
/** Marks these animations, so a new move ends the one before it. */
const ID = 'pt-move';

/**
 * Moves elements in. They are already in their place: nothing waits for the animation, and an animation that
 * is cut short leaves everything where it belongs.
 */
export function enter(targets: Iterable<Element | null | undefined>, move: Move) {
    if (!deps?.active() || !deps.motionAllowed()) return;
    // "Light" keeps the fades only.
    const slide = move !== 'tab' && deps.settings().motion === 'full';
    const from = (move === 'back' ? -1 : 1) * (isRtl() ? -1 : 1) * DISTANCE;
    for (const element of targets) {
        if (!element) continue;
        for (const running of element.getAnimations?.() ?? []) if (running.id === ID) running.cancel();
        element.animate?.(
            slide ? [{ opacity: 0, transform: `translate3d(${from}px, 0, 0)` }, { opacity: 1, transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }],
            { duration: slide ? TIME[move] : TIME.tab, easing: deps.EASE(), id: ID },
        );
    }
}
