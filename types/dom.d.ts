// Pocket Tavern works with HTML elements: SillyTavern's and its own. TypeScript's DOM types return a plain
// Element from a selector lookup, which would need a cast at nearly every one of hundreds of lookups.
// These overloads make HTMLElement the default instead. A lookup by tag name keeps its exact type
// ('input' gives HTMLInputElement); a lookup that can find an SVG element names its type:
// `querySelector<SVGElement>('.icon')`.

interface ParentNode {
    querySelector<K extends keyof HTMLElementTagNameMap>(selectors: K): HTMLElementTagNameMap[K] | null;
    querySelector<K extends keyof SVGElementTagNameMap>(selectors: K): SVGElementTagNameMap[K] | null;
    querySelector<E extends Element = HTMLElement>(selectors: string): E | null;
    querySelectorAll<K extends keyof HTMLElementTagNameMap>(selectors: K): NodeListOf<HTMLElementTagNameMap[K]>;
    querySelectorAll<K extends keyof SVGElementTagNameMap>(selectors: K): NodeListOf<SVGElementTagNameMap[K]>;
    querySelectorAll<E extends Element = HTMLElement>(selectors: string): NodeListOf<E>;
}

interface Element {
    closest<K extends keyof HTMLElementTagNameMap>(selector: K): HTMLElementTagNameMap[K] | null;
    closest<E extends Element = HTMLElement>(selectors: string): E | null;
}

interface Document {
    getElementById(elementId: string): HTMLElement | null;
}
