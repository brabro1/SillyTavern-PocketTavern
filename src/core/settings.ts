// Pocket Tavern's own settings and their migrations (AGENTS.md → Rules, 2).
// Every migration is forward-only, never throws, and works when keys are missing or unknown.

/**
 * Each step turns settings saved by one version into the next shape. Index 0 takes unversioned
 * settings (2.x) to version 1. Add a step for every change to the shape; never edit an old one.
 */
const STEPS: ((saved: Record<string, unknown>) => void)[] = [
    // 1: 2.x settings are the 3.0 baseline; nothing changes yet.
    () => {},
    // 2: 3.1 expands modernFont (boolean) into readingFont ('system' | 'serif' | 'mono' | 'st').
    saved => {
        if (!saved.readingFont) saved.readingFont = saved.modernFont === false ? 'st' : 'system';
    },
    // 3: 3.5 adds Customize. Its lists start empty, and anything there that is not a list (a hand-edited file) goes.
    saved => {
        for (const key of ['customThemes', 'userCss']) if (key in saved && !Array.isArray(saved[key])) delete saved[key];
    },
    // 4: 4.0 draws the chat in the Quiet look. Cards was the default before, so a chat still on it moves along;
    // a look someone picked (Bubbles, Flat, Editorial) stays, and Cards is one tap away.
    saved => {
        if (!saved.chatLook || saved.chatLook === 'cards') saved.chatLook = 'quiet';
    },
    // 5: 4.0 makes one assistant of Create and the lorebooks' own. What was chosen for the lorebooks' goes with it.
    saved => {
        const { lore, create } = saved as Record<string, Record<string, unknown> | undefined>;
        if (create && 'improve' in create) {
            create.people = create.improve;
            delete create.improve;
        }
        if (!lore || typeof lore !== 'object') return;
        const { assistant, profile, reads, told, chat, card, talk, ...rest } = lore;
        const moved = Object.entries({ books: assistant, profile, reads, mind: told, chat, card, talk }).filter(([, value]) => value !== undefined && value !== '');
        saved.lore = rest;
        if (moved.length) saved.create = { ...Object.fromEntries(moved), ...create };
    },
];
export const SETTINGS_VERSION = STEPS.length;

/**
 * Brings settings saved under `extension_settings.mobileUI` up to SETTINGS_VERSION. Unknown keys
 * are kept, missing ones are left for the defaults, and a step that throws is skipped.
 * @returns the same object (or a new one when none was saved)
 */
export function migrateSettings(saved: unknown): Record<string, unknown> {
    const settings: Record<string, unknown> = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved as Record<string, unknown> : {};
    const from = Number.isInteger(settings.settingsVersion) ? settings.settingsVersion as number : 0;
    for (let version = from; version < SETTINGS_VERSION; version++) {
        try {
            STEPS[version](settings);
        } catch (error) {
            console.warn('[Pocket Tavern]', `Settings step ${version + 1} was skipped.`, error);
        }
    }
    if (from < SETTINGS_VERSION) settings.settingsVersion = SETTINGS_VERSION;
    return settings;
}

/**
 * 3.0 renamed Pocket Tavern's browser-storage keys from `stmui_*` to `pt_*` (where it runs,
 * the desktop panel width, unsent drafts). Copies each old key once, so nothing is lost.
 * The old keys stay, so going back to a 2.x version still finds them.
 */
export function migrateStorageKeys(storage = globalThis.localStorage) {
    try {
        if (!storage || storage.getItem('pt_storage_v') === '1') return;
        const old: string[] = [];
        for (let i = 0; i < storage.length; i++) {
            const key = storage.key(i);
            if (key?.startsWith('stmui_')) old.push(key);
        }
        for (const key of old) {
            const next = `pt_${key.slice('stmui_'.length)}`;
            // The key was just listed, so it has a value.
            if (storage.getItem(next) === null) storage.setItem(next, storage.getItem(key)!);
        }
        storage.setItem('pt_storage_v', '1');
    } catch {
        // Storage is blocked or full: Pocket Tavern starts with its defaults.
    }
}
