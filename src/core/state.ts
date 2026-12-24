// Pocket Tavern's state and small helpers (AGENTS.md → Repo map, core): its settings (extension_settings.mobileUI,
// with defaults and migrations), whether it is on, the activation mode, and helpers every part shares. `settings`,
// `active` and `paused` are live bindings: other modules read them, and only this module (through its setters)
// changes them.
import { FA_MAP, svgIcon } from '../ui/icons.ts';
import { migrateSettings } from './settings.ts';
import { h } from './dom.ts';
import { safe } from './lifecycle.ts';

const SOURCE = 'state';

export { EXTENSION_ROOT } from './root.ts';

const MODULE = 'mobileUI';
const MODE_KEY = 'pt_mode';
export const LOG = '[Pocket Tavern]';

const DEFAULTS = Object.freeze({
    enabled: true,
    appShell: true,
    chatStyle: true,
    touchSizing: true,
    /** SillyTavern's Custom CSS while a Pocket Tavern theme is on (a SillyTavern theme puts its own CSS there). */
    stCustomCss: false,
    /** The Draft helper (built in from the Draft Enhancer extension): Enhance, Write and Continue in +. */
    draftHelper: true,
    /** The assistant, a chat's Story page and Scene view (4.0); their own settings (src/features/create-options.ts, story-options.ts). */
    createHelp: true,
    storyPage: true,
    sceneView: true,
    create: {},
    story: {},
    scene: {},
    /** What helps while you play (4.0): Memory, Right now, What happens next, Texts; their settings are under `play` (src/features/play-options.ts). */
    memory: true,
    rightNow: true,
    nextHelp: true,
    textThem: true,
    play: {},
    /** The first start's steps were done or left (src/shell/first-start.ts). */
    firstStartSeen: false,
    /** Voice speech-to-text microphone button in the message box with chat-context accuracy. */
    voiceInput: true,
    /** Voice input preferences (engine, language, press mode, context accuracy, Whisper endpoint/model). */
    voice: {},
    /** − and + beside sliders' numbers (issue #12: off; typing the number is quicker). */
    sliderSteppers: false,
    backGesture: true,
    lorebookPicker: true,
    longSelects: false,
    wandShortcut: true,
    theme: 'pocket',
    themeBackdrop: true,
    /** Curated accent override id ('' = theme default). */
    accentColor: '',
    /** Tint chat header and accent colour from the active character's portrait. */
    adaptiveAccent: false,
    /** Dimmer over chat background images (0-80, percent). */
    bgDim: 0,
    /** The chat background behind Chats too, while no chat is open. */
    bgOnHome: true,
    modernFont: true,
    /** 'system' | 'serif' | 'mono' | 'st' */
    readingFont: 'system',
    customIcons: true,
    /** Customize (src/themes/customize.ts → LOOK_DEFAULTS): your themes, your CSS snippets and the look's choices. */
    customThemes: [],
    userCss: [],
    /** Bar themes (src/themes/bars.ts): the one in use ('' for none), yours, where they show, and whether they move. */
    bars: '',
    customBars: [],
    barsMenu: true,
    barsTop: true,
    barsMove: true,
    /** 'quiet' | 'pictures' (DESIGN.md → Styles) */
    uiStyle: 'quiet',
    /** 'shadows' | 'lines' */
    edges: 'shadows',
    /** 'flat' | 'soft' | 'deep' */
    depth: 'soft',
    /** --pt-radius in px (4–24) */
    corners: 14,
    /** 'system' | 'rounded' | 'serif' | 'mono' | 'custom' (uiFontName) */
    uiFont: 'system',
    uiFontName: '',
    /** 'show' | 'hide' */
    chatAvatars: 'show',
    /** 'small' | 'medium' | 'large' */
    avatarSize: 'medium',
    chatNames: true,
    /** 'tight' | 'normal' | 'roomy' */
    msgSpacing: 'normal',
    /** Tab bar labels on a phone: 'always' | 'selected' | 'never' */
    tabLabels: 'always',
    /** 'full' | 'light' | 'off' */
    motion: 'full',
    /** 'xs' | 'small' | 'normal' | 'large' | 'xl' */
    textSize: 'normal',
    sendEffect: true,
    haptics: true,
    autoReload: true,
    /** SillyTavern's Chat Style before a Pocket Tavern theme put it on Flat ('' when untouched), and that theme's id. */
    stChatStyle: '',
    chatStyleFor: '',
    jumpButton: true,
    messageMenu: true,
    promptsButton: false,
    saveDrafts: true,
    keepAwake: true,
    imageViewer: true,
    niceToasts: true,
    longPress: true,
    serverWatch: true,
    fastChat: true,
    lastSeenVersion: '',
    recentLanguages: [],
    autoTranslate: false,
    charPage: true,
    charPreview: true,
    dragSwipe: true,
    foldLong: true,
    contextMeter: true,
    personaButton: true,
    /** 'quiet' | 'cards' | 'bubbles' | 'flat' | 'editorial' */
    chatLook: 'quiet',
    loreCards: true,
    /** A lorebook and its entries as Pocket Tavern's own pages; `lore` holds their choices (src/features/lore/options.ts). */
    lorePages: true,
    lore: {},
    sharpPictures: true,
    animatedPictures: true,
    recentTools: true,
    /** 'recent' (date buckets) | 'character' (grouped A-Z by character) */
    chatsView: 'recent',
    /** 'auto' (compact on small phones) | 'comfortable' | 'compact' */
    uiSize: 'auto',
    /** 'floating' | 'docked' */
    composerStyle: 'floating',
    /** 'auto' | 'phone' | 'desktop' (DESIGN.md → Layouts) */
    layout: 'auto',
    /** In a chat the bottom tabs tuck away; a button in the message box brings them back. */
    hideTabsInChat: true,
    desktopNoticeSeen: false,
    /** Guided Generations (another extension) as one button next to Send. Only matters when it is installed. */
    ggButton: true,
    /** The last Guided Generations action run from the sheet; holding the button runs it again. */
    ggLast: '',
    /** Pocket Tavern's Lorebook interface: 'both' | 'phone' | 'desktop' | 'off' (issue #16). */
    lorebookUi: 'both',
    /** Dedicated Extensions button in the navigation bar / rail (issue #18). */
    extensionsTab: false,
    /** Slim RP formatting toolbar above the message box while typing. */
    formatBar: true,
    /** Quiet calendar day dividers between messages from different days. */
    dayDividers: true,
    /** Shorten verbose message timestamps (off shows SillyTavern's full timestamps; issue #39). */
    compactTimestamps: true,
    /** The model that wrote each reply, beside the character's name. */
    modelNames: true,
    /** Avatar quick picks row at the top of Chats (also respects SillyTavern's Characters Hotswap; issue #27). */
    quickPicks: true,
    /** Lightweight story pins keyed by chat id (stored in extension settings, never touches ST chat files). */
    pinnedMessages: {},
});

/** A setting's type as saved: the default's kind (any string, any number), not its exact value. */
/** A SillyTavern theme's name and the colours Pocket Tavern keeps of it. */
export type StThemeColors = { name: string; [color: string]: unknown };

type Widen<T> = T extends string ? string : T extends number ? number : T extends boolean ? boolean : T;
/** Keys whose saved value may come from an older version in another shape: code checks them before use. */
type Loose = 'create' | 'story' | 'lore' | 'scene' | 'play' | 'voice' | 'customThemes' | 'customBars' | 'userCss' | 'recentLanguages' | 'pinnedMessages';

/**
 * Pocket Tavern's settings (extension_settings.mobileUI). Every default has its kind; keys from older
 * versions or set by name (a switch's key) are kept too, as `unknown`.
 */
export type Settings = { -readonly [K in Exclude<keyof typeof DEFAULTS, Loose>]: Widen<(typeof DEFAULTS)[K]> } & {
    voice: Record<string, unknown>;
    create: unknown;
    story: unknown;
    lore: unknown;
    scene: unknown;
    play: unknown;
    customThemes: unknown;
    customBars: unknown;
    userCss: unknown;
    recentLanguages: string[];
    pinnedMessages: unknown;
    settingsVersion?: number;
    /** SillyTavern's avatar shape, kept for Pocket Tavern's themes. */
    avatarShape?: string;
    /** The colours of the SillyTavern theme in use (st-themes.ts → stThemeColors). */
    stTheme?: StThemeColors | null;
    [key: string]: unknown;
};

/** The motion curve, the same as --pt-ease in styles/tokens.css (DESIGN.md, motion). */
export const EASE = 'cubic-bezier(0.2, 0, 0, 1)';

export const MOTION_LABELS = {
    full: 'Smooth: all animations',
    light: 'Light: quick fades only (faster)',
    off: 'Off: no animations (fastest)',
};

export function isWide() {
    return document.documentElement.classList.contains('pt-desktop');
}

/** Whether Pocket Tavern's Lorebook interface is on for the current layout (issue #16). */
export function lorebookUiOn() {
    const mode = settings?.lorebookUi ?? 'both';
    if (mode === 'off') return false;
    if (mode === 'phone') return !isWide();
    if (mode === 'desktop') return isWide();
    return true;
}

/** Visible height (px) below which the sheet drops secondary chrome: landscape or keyboard open. */
export const COMPACT_BELOW = 520;
/**
 * Wide screens (a computer, a tablet held sideways) get the desktop layout: tabs
 * as a rail on the left, pages as a panel beside the chat, sheets as dialogs.
 * A sideways phone is wide but short, so it keeps the phone layout.
 */
// Set by loadSettings() before any part of Pocket Tavern starts; nothing reads it earlier.
export let settings: Settings = null!;
export let active = false;
/** Stopped for this visit by src/core/lifecycle.ts (after an error); SillyTavern's own screens show. */
export let paused = false;

// ---------------------------------------------------------------- utilities

export function ctx() {
    return globalThis.SillyTavern.getContext();
}

/** SillyTavern's jQuery. Declared as a constant by its types, so it is read from the page here. */
export function $j(): JQueryStatic {
    return (globalThis as unknown as { jQuery: JQueryStatic }).jQuery;
}

export const icon = (classes: string) => h('i', { class: `fa-solid ${classes}`, 'aria-hidden': 'true' });
/**
 * Our own line icon (icons.js). A Font Awesome name with a matching line icon gets that icon, so menus built from
 * SillyTavern's buttons show one icon size and weight; any other Font Awesome class stays a Font Awesome glyph.
 */
export const ui = (name: string, className = '') => {
    if (!name.startsWith('fa-')) return svgIcon(name, className);
    const mapped = Object.hasOwn(FA_MAP, name) ? FA_MAP[name as keyof typeof FA_MAP] : null;
    return mapped ? svgIcon(mapped, className) : icon(`${name} ${className}`);
};

export function normalizeText(text: unknown): string {
    return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Builds a node list with every match of `query` wrapped in <mark> (never translated). */
export function highlight(text: unknown, query: string): Node[] {
    const str = String(text ?? '');
    const q = normalizeText(query.trim());
    const norm = normalizeText(str);
    if (!q || norm.length !== str.length) return [document.createTextNode(str)];
    const nodes: Node[] = [];
    let cursor = 0;
    let at = norm.indexOf(q, cursor);
    while (at !== -1) {
        if (at > cursor) nodes.push(document.createTextNode(str.slice(cursor, at)));
        nodes.push(h('mark', { raw: str.slice(at, at + q.length) }));
        cursor = at + q.length;
        at = norm.indexOf(q, cursor);
    }
    if (cursor < str.length) nodes.push(document.createTextNode(str.slice(cursor)));
    return nodes;
}

/**
 * Adds a listener to one of SillyTavern's elements only once, however often the
 * feature that needs it is switched off and on again. The handlers check whether
 * their feature is on, so a listener left behind while it is off does nothing.
 */
const wiredOnce = new WeakMap<EventTarget, Set<string>>();

export function wireOnce(element: EventTarget | null | undefined, type: string, handler: (event: Event) => void) {
    if (!element) return;
    const types = wiredOnce.get(element) ?? new Set();
    if (types.has(type)) return;
    types.add(type);
    wiredOnce.set(element, types);
    element.addEventListener(type, safe(SOURCE, handler));
}

export function readMode() {
    try {
        const value = localStorage.getItem(MODE_KEY);
        // "always" was the old way to use it on a computer; automatic does that now.
        return value === 'phone' || value === 'never' ? value : 'auto';
    } catch {
        return 'auto';
    }
}

export function writeMode(mode: string) {
    try {
        localStorage.setItem(MODE_KEY, mode);
    } catch (error) {
        console.warn(LOG, 'Could not store the activation mode', error);
    }
}

export function loadSettings() {
    const { extensionSettings } = ctx();
    extensionSettings[MODULE] = Object.assign({}, DEFAULTS, migrateSettings(extensionSettings[MODULE]));
    settings = extensionSettings[MODULE] as Settings;
}

let onSettingsSaved: (() => void) | null = null;

export function setOnSettingsSaved(fn: unknown) {
    onSettingsSaved = typeof fn === 'function' ? fn as () => void : null;
}

export function saveSettings() {
    ctx().saveSettingsDebounced();
    try { onSettingsSaved?.(); } catch { /* ignore */ }
}

// ------------------------------------------------------- phone detection

/** Best-effort phone check that survives Chrome's "Desktop site" mode. */
export function detectPhone() {
    const coarse = matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches;
    const sides = [screen.width, screen.height].filter(n => n > 0);
    const shortSide = sides.length ? Math.min(...sides) : Infinity;
    const uaPhone = /Android.+Mobile|iPhone|iPod/i.test(navigator.userAgent);
    return (coarse && shortSide <= 500) || uaPhone;
}

/**
 * Automatic means on everywhere: phones get the phone layout and wide screens
 * the desktop layout. "Phones only" keeps a computer on the original interface.
 */
export function shouldBeActive() {
    if (paused || !settings.enabled) return false;
    const mode = readMode();
    if (mode === 'never') return false;
    if (mode === 'phone') return detectPhone();
    return true;
}

export function motionAllowed() {
    return settings.motion !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A short vibration. Android only allows it right after a tap. */
export function buzz(pattern: VibratePattern = 10) {
    // Chrome logs an error for vibrate() without a real tap (for example a scripted click).
    if (active && settings.haptics && navigator.userActivation?.isActive !== false) {
        try {
            navigator.vibrate?.(pattern);
        } catch {
            // Not allowed here; nothing to do.
        }
    }
}


export function setActive(on: boolean) {
    active = on;
}

export function setPaused(on: boolean) {
    paused = on;
}
