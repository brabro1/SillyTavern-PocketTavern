// TauriTavern (Darkatse/TauriTavern: SillyTavern as an app for phones and computers, issue #47). It loads Pocket Tavern as
// SillyTavern does. It updates itself, and its own settings sit behind a button at the end of SillyTavern's. Its entry
// watcher is handled in styles/compat/tauritavern.css, and chats listed without their origin in src/features/story.ts.
const SETTINGS_BUTTON = '#tauritavern_settings_button';

/** Whether Pocket Tavern runs inside TauriTavern. */
export const inTauriTavern = () => '__TAURITAVERN__' in window;

/** Opens TauriTavern's own settings, or null outside it. */
export function tauriTavernSettings(): (() => void) | null {
    if (!inTauriTavern() || !document.querySelector(SETTINGS_BUTTON)) return null;
    return () => document.querySelector(SETTINGS_BUTTON)?.click();
}
