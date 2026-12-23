// The safe DOM builder (AGENTS.md → Rules, 6). Pocket Tavern builds every node with h() and text nodes,
// never innerHTML.
import { t } from './i18n.ts';
import { isGuarded, safe } from './lifecycle.ts';

/**
 * An event as h()'s `on…` listeners get it: it happened on this element or inside it, so its target is an element.
 */
export type ElementEvent<E extends Event = Event> = E & { target: Element; currentTarget: HTMLElement };

/** `on<event>` listeners, typed by event name (`onclick` gets a MouseEvent). */
type Listeners = { [K in keyof HTMLElementEventMap as `on${K}`]?: ((event: ElementEvent<HTMLElementEventMap[K]>) => unknown) | null | false };

/** What h() takes besides listeners: attribute values; false, null and undefined leave one out. */
export type Attrs = Listeners & { [name: string]: unknown };

/** A child: a node, a label (translated), or nothing. */
export type Child = Node | string | null | false | undefined;

/**
 * Builds an element.
 * - `text`, `title`, `aria-label`, `placeholder` and string children are Pocket Tavern's own labels:
 *   they go through t().
 * - `raw` is for user data (names, chat text, entry titles): set as text, never translated.
 * - `on<event>` adds a listener, wrapped in safe() (AGENTS.md → Rules, 10); `class` sets the class name;
 *   `true` sets an empty attribute;
 *   `false`, `null` and `undefined` leave it out.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs, children?: Child[]): HTMLElementTagNameMap[K];
export function h(tag: string, attrs?: Attrs, children?: Child[]): HTMLElement;
export function h(tag: string, attrs: Attrs = {}, children: Child[] = []): HTMLElement {
    const el = document.createElement(tag);
    // Each kind of value is checked or set as the browser would take it; the attribute types above say what is allowed.
    for (const [key, value] of Object.entries(attrs) as [string, any][]) { // reason: one loop sets strings, flags and listeners alike
        if (value === false || value === null || value === undefined) continue;
        if (key === 'class') el.className = value;
        else if (key === 'raw') el.textContent = String(value);
        else if (key === 'text') el.textContent = typeof value === 'string' ? t(value) : value;
        else if (key === 'title' || key === 'aria-label' || key === 'placeholder') el.setAttribute(key, t(String(value)));
        else if (key.startsWith('on')) el.addEventListener(key.slice(2), isGuarded(value) ? value : safe(`a ${tag} ${key}`, value));
        else el.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children) {
        if (child === null || child === false || child === undefined) continue;
        el.append(typeof child === 'string' ? t(child) : child);
    }
    return el;
}

/**
 * Adds a class that is often there already. SillyTavern looks through everything inside an element again each time
 * its class is written, also when nothing changes (its keyboard.js), so a mark is written only when it is missing.
 */
export function mark(element: Element | null | undefined, ...names: string[]) {
    for (const name of names) element?.classList.toggle(name, true);
}

/** Takes such a mark off, writing only when it is there. */
export function unmark(element: Element | null | undefined, ...names: string[]) {
    for (const name of names) element?.classList.toggle(name, false);
}
