// The first seconds (DESIGN.md → Starting): Pocket Tavern is there well before SillyTavern is. While SillyTavern
// still starts, its splash screen is see-through, so Chats is on screen already, with a line at the top while it
// starts. The splash itself stays open and takes every tap, so nothing runs before SillyTavern can handle it:
// a tap on a chat or a tab is remembered and happens the moment SillyTavern is ready.
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';
import { SPLASH } from '../st/selectors.ts';

const SOURCE = 'the first seconds';
const CLASS = 'pt-early';
const MARK = 'pt-early-splash';
const WANTED = 'pt-early-wanted';
/** What can be asked for early. */
const TARGETS = '.pt-chat-row-main, .pt-quick-pick, .pt-pick-card, .pt-hero-card, #pt-tabbar button, .pt-chats-search input';
/** A finger may move this far and still be a tap. */
const TAP = 10;

/** SillyTavern said it is ready. */
let ready = false;
let wanted: HTMLElement | null = null;
/** Makes the splash as it was, while it is see-through. */
let cover: (() => void) | null = null;

/** The control at this point. The splash is above all of them, so their places on screen are compared. */
function controlAt(x: number, y: number) {
    return [...document.querySelectorAll(TARGETS)].find(element => {
        const box = element.getBoundingClientRect();
        return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    }) ?? null;
}

function want(target: HTMLElement | null) {
    wanted?.classList.remove(WANTED);
    wanted = target;
    wanted?.classList.add(WANTED);
}

/** SillyTavern is ready: what was tapped meanwhile happens now. */
export function endEarly() {
    ready = true;
    cover?.();
    let target = wanted;
    want(null);
    // Chats was drawn again in between: the same row.
    if (target && !target.isConnected) {
        const { className, textContent } = target;
        target = [...document.querySelectorAll(TARGETS)].find(other => other.className === className && other.textContent === textContent) ?? null;
    }
    if (target instanceof HTMLInputElement) target.focus();
    else target?.click();
}

/** Pocket Tavern went off: SillyTavern's splash screen is as it was, and nothing waits any more. */
export function dropEarly() {
    cover?.();
    want(null);
}

/** Shows Pocket Tavern through SillyTavern's splash screen until SillyTavern is ready. */
export function startEarly() {
    if (cover || ready) return;
    const splash = document.querySelector(SPLASH)?.closest('dialog');
    if (!splash) return;
    const root = document.documentElement;
    const line = h('div', { class: 'pt-early-line', role: 'progressbar', 'aria-label': 'SillyTavern is starting' });
    let press: { x: number; y: number; lastY: number; moved: boolean } | null = null;
    const list = () => document.querySelector('.pt-page-body');

    const onDown = safe(SOURCE, (event: PointerEvent) => {
        press = { x: event.clientX, y: event.clientY, lastY: event.clientY, moved: false };
    });
    const onMove = safe(SOURCE, (event: PointerEvent) => {
        if (!press) return;
        if (!press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) < TAP) return;
        press.moved = true;
        if (event.pointerType !== 'mouse') list()?.scrollBy(0, press.lastY - event.clientY);
        press.lastY = event.clientY;
    });
    const onUp = safe(SOURCE, (event: PointerEvent) => {
        const target = press && !press.moved ? controlAt(event.clientX, event.clientY) : null;
        press = null;
        if (target) want(target);
    });
    const onWheel = safe(SOURCE, (event: WheelEvent) => list()?.scrollBy(0, event.deltaY));
    // The splash can leave before SillyTavern is ready (someone new is asked for a name first).
    const watch = new MutationObserver(safe(SOURCE, () => {
        if (!splash.isConnected || !splash.open) cover?.();
    }));

    root.classList.add(CLASS);
    splash.classList.add(MARK);
    document.body.append(line);
    splash.addEventListener('pointerdown', onDown);
    splash.addEventListener('pointermove', onMove);
    splash.addEventListener('pointerup', onUp);
    splash.addEventListener('wheel', onWheel, { passive: true });
    watch.observe(document.body, { childList: true });
    cover = () => {
        cover = null;
        watch.disconnect();
        root.classList.remove(CLASS);
        splash.classList.remove(MARK);
        splash.removeEventListener('pointerdown', onDown);
        splash.removeEventListener('pointermove', onMove);
        splash.removeEventListener('pointerup', onUp);
        splash.removeEventListener('wheel', onWheel);
        line.remove();
    };
}
