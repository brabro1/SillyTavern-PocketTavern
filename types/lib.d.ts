// Small additions to TypeScript's own library types.

/** A value that `Boolean` turns false. */
type Falsy = false | 0 | 0n | '' | null | undefined;

// Safari's prefixed full screen (iPadOS before 16.4).
interface Document {
    readonly webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
}
// iOS Safari: true when the page runs from the Home Screen.
interface Navigator {
    readonly standalone?: boolean;
}
interface HTMLElement {
    webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void;
}

interface Array<T> {
    /** `list.filter(Boolean)` keeps only the values that are there, and says so. */
    filter(predicate: BooleanConstructor): Exclude<T, Falsy>[];
}

interface ReadonlyArray<T> {
    filter(predicate: BooleanConstructor): Exclude<T, Falsy>[];
}
