// The moves (DESIGN.md → Motion): every page change in Pocket Tavern is one of these, made here and nowhere else.
//   tab  another place, or the same page showing something else: it fades in
//   push a page opened from this one: it comes in from the end edge
//   back the page you came from: it comes in from the start edge
//   glide  desktop: a panel opens or closes, and what is beside it goes over to its new place
// Sheets, menus and popups rise from the bottom instead (styles/shell/motion.css). Only transform and opacity move,
// but for the edges of what is beside a panel (changeRoom).
import type { AppDeps } from '../core/deps.ts';
import { isRtl } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';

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

/** The move each element is in. (Asking the element for its animations makes the browser style the page first.) */
const moving = new WeakMap<Element, Animation>();

function run(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const move = element.animate?.(frames, options);
    if (move) moving.set(element, move);
    return move;
}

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
        stopMoves(element);
        run(element,
            slide ? [{ opacity: 0, transform: `translate3d(${from}px, 0, 0)` }, { opacity: 1, transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }],
            { duration: slide ? TIME[move] : TIME.tab, easing: deps.EASE(), id: ID },
        );
    }
}

/** Slides an element that is already in its new place over from where it was, `from` px to the side. */
export function glide(element: Element | null | undefined, from: number) {
    if (!element) return;
    stopMoves(element);
    if (!glides() || Math.abs(from) < 1) return;
    run(element, [{ transform: `translate3d(${Math.round(from)}px, 0, 0)` }, { transform: 'none' }], { duration: TIME.push, easing: deps.EASE(), id: ID });
}

/** Where an element's box starts and how wide it is. */
export type Room = { left: number; width: number };
export const roomOf = (element: Element): Room => {
    const { left, width } = element.getBoundingClientRect();
    return { left, width };
};

/** The browser can animate --pt-room-left, --pt-room-width and --pt-slide (styles/shell/desktop.css). */
const roomy = () => typeof CSS !== 'undefined' && 'registerProperty' in CSS;

/**
 * Takes an element from the room it had to the room it has now, both edges moving on their own: what hangs on a
 * still edge (search, times, a message's end) never leaves it. The one move that changes the layout as it goes; its
 * CSS adds the two properties to its left and width. When only its place changed it glides, which costs nothing.
 */
export function changeRoom(element: Element | null | undefined, from: Room) {
    if (!element) return;
    stopMoves(element);
    const to = roomOf(element);
    const left = from.left - to.left;
    const width = from.width - to.width;
    if (Math.abs(width) < 1 || !roomy()) {
        glide(element, left);
        return;
    }
    if (!glides()) return;
    run(element,
        [{ '--pt-room-left': `${left}px`, '--pt-room-width': `${width}px` }, { '--pt-room-left': '0px', '--pt-room-width': '0px' }],
        { duration: TIME.push, easing: deps.EASE(), id: ID },
    );
}

/** The panel that just closed, on its way back under the rail, and SillyTavern's own drawer when that was in it. */
let leaving: { panel: HTMLElement; drawer: HTMLElement | null; after: () => void } | null = null;

/**
 * Slides a closed panel away with what was on it: nothing in it can be used, and it is gone when the move ends.
 * SillyTavern's drawer stays where it is in the page and is only kept in sight (styles/shell/desktop.css).
 * It moves by --pt-slide, not by `transform` itself: the browser draws a plain slide on its own, a frame or more ahead of what
 * changeRoom lays out beside it, and the chat background showed in the gap between the two.
 */
export function leave(panel: HTMLElement, drawer: HTMLElement | null, after: () => void) {
    endLeaving();
    if (!glides() || !panel.animate) {
        after();
        return;
    }
    const mine = leaving = { panel, drawer, after };
    document.body.append(panel);
    drawer?.setAttribute('data-pt-leaving', '');
    const width = Math.round(panel.getBoundingClientRect().width);
    const frames: Keyframe[] = roomy() ? [{ '--pt-slide': '0px' }, { '--pt-slide': `${-width}px` }] : [{ transform: 'none' }, { transform: `translate3d(${-width}px, 0, 0)` }];
    for (const element of [panel, drawer]) {
        const move = element && run(element, frames, { duration: TIME.push, easing: deps.EASE(), id: ID, fill: 'forwards' });
        if (move && element === panel) move.onfinish = move.oncancel = safe('moves', () => {
            if (leaving === mine) endLeaving();
        });
    }
}

export function endLeaving() {
    if (!leaving) return;
    const { panel, drawer, after } = leaving;
    leaving = null;
    panel.remove();
    if (drawer) {
        stopMoves(drawer);
        drawer.removeAttribute('data-pt-leaving');
    }
    after();
}

/** Whether things slide at all: not with Animations → Light or Off, or the system's Reduce motion. */
export function glides() {
    return !!deps?.active() && deps.motionAllowed() && deps.settings().motion === 'full';
}

/** Ends a move that is still running, so the element can be measured where it belongs. */
export function stopMoves(element: Element) {
    moving.get(element)?.cancel();
    moving.delete(element);
}
