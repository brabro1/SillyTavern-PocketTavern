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
    /** The Network Information API (Chrome, Android): saveData is on when the person asked to save data. */
    readonly connection?: { readonly saveData?: boolean };
}
interface HTMLElement {
    webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void;
}

// The Web Speech API's recogniser, which TypeScript's DOM types leave out. Chrome and Safari name it
// webkitSpeechRecognition; Firefox has neither.
interface SpeechRecognition extends EventTarget {
    continuous: boolean;
    interimResults: boolean;
    maxAlternatives: number;
    lang: string;
    onresult: ((event: SpeechRecognitionEvent) => void) | null;
    onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
}
declare var SpeechRecognition: (new () => SpeechRecognition) | undefined;
declare var webkitSpeechRecognition: (new () => SpeechRecognition) | undefined;
// Safari before 14.1.
declare var webkitAudioContext: typeof AudioContext | undefined;

interface Array<T> {
    /** `list.filter(Boolean)` keeps only the values that are there, and says so. */
    filter(predicate: BooleanConstructor): Exclude<T, Falsy>[];
}

interface ReadonlyArray<T> {
    filter(predicate: BooleanConstructor): Exclude<T, Falsy>[];
}
