// Pocket Tavern works with HTML elements: SillyTavern's and its own. TypeScript's DOM types return a plain
// Element from a selector lookup, which would need a cast at nearly every one of hundreds of lookups.
// These overloads make HTMLElement the default instead. A lookup by tag name keeps its exact type
// ('input' gives HTMLInputElement); a lookup that can find an SVG element names its type:
// `querySelector<SVGElement>('.icon')`. A selector constant from src/st/selectors.ts that always finds one kind of
// element carries it (`'#send_textarea' as Selector<HTMLTextAreaElement>`), so its lookups return that type.

/** A CSS selector string that finds elements of type E. Only a type: at runtime it is the plain string. */
type Selector<E extends Element> = string & { readonly __selects: E };

// A selector written in place whose last part starts with a tag name finds that kind of element:
// 'select[name="key"]', ':scope > textarea.x' and 'input:checked' give the select, textarea and input types.
// A list ('a, b') or anything else gives HTMLElement.
type LastCompound<S extends string> = S extends `${string} ${infer R}` ? LastCompound<R> : S extends `${string}>${infer R}` ? LastCompound<R> : S;
type CutAt<S extends string, D extends string> = S extends `${infer A}${D}${string}` ? A : S;
type TagOfSelector<S extends string> = CutAt<CutAt<CutAt<CutAt<LastCompound<S>, '['>, '.'>, ':'>, '#'>;
type SelectedElement<S extends string> = string extends S
    ? HTMLElement
    : S extends `${string},${string}`
        ? HTMLElement
        : TagOfSelector<S> extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[TagOfSelector<S>] : HTMLElement;

interface ParentNode {
    querySelector<E extends Element>(selectors: Selector<E>): E | null;
    querySelector<K extends keyof HTMLElementTagNameMap>(selectors: K): HTMLElementTagNameMap[K] | null;
    querySelector<K extends keyof SVGElementTagNameMap>(selectors: K): SVGElementTagNameMap[K] | null;
    querySelector<S extends string>(selectors: S): SelectedElement<S> | null;
    querySelector<E extends Element = HTMLElement>(selectors: string): E | null;
    querySelectorAll<E extends Element>(selectors: Selector<E>): NodeListOf<E>;
    querySelectorAll<K extends keyof HTMLElementTagNameMap>(selectors: K): NodeListOf<HTMLElementTagNameMap[K]>;
    querySelectorAll<K extends keyof SVGElementTagNameMap>(selectors: K): NodeListOf<SVGElementTagNameMap[K]>;
    querySelectorAll<S extends string>(selectors: S): NodeListOf<SelectedElement<S>>;
    querySelectorAll<E extends Element = HTMLElement>(selectors: string): NodeListOf<E>;
}

interface Element {
    closest<E extends Element>(selectors: Selector<E>): E | null;
    closest<K extends keyof HTMLElementTagNameMap>(selector: K): HTMLElementTagNameMap[K] | null;
    closest<S extends string>(selectors: S): SelectedElement<S> | null;
    closest<E extends Element = HTMLElement>(selectors: string): E | null;
}

interface Document {
    getElementById<E extends HTMLElement = HTMLElement>(elementId: string): E | null;
}

// An element's children, walked with for…of or [...children], are HTML elements here, as with the lookups above.
interface HTMLCollection {
    [index: number]: HTMLElement;
    [Symbol.iterator](): ArrayIterator<HTMLElement>;
}
