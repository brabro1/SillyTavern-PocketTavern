// Input History (another extension, by LenAnderson): arrows and a history button at the end of the message
// box (styles/compat/input-history.css). Its arrows show while the box is empty, and after they bring back
// an earlier message they stay until you type your own words (html class pt-ih-browse on the box's row).
// Keyed on its own .stih-- markup: without it nothing here does anything.
import { safe } from '../core/lifecycle.ts';
import { MESSAGE_BOX, MESSAGE_ROW } from '../st/selectors.ts';
import type { AppDeps } from '../core/deps.ts';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'settings'> = null!;

export function setupInputHistory(supplied: typeof deps) {
    deps = supplied;
}

/** A press on its arrows: browsing earlier messages, so the arrows stay. */
export const onInputHistoryClick = safe('input history', event => {
    if (!deps?.active() || !deps.settings().chatStyle) return;
    if ((event.target as Element).closest?.(`${MESSAGE_ROW} .stih--arrows`)) document.querySelector(MESSAGE_ROW)?.classList.add('pt-ih-browse');
});

/** Your own typing ends the browsing. */
export const onComposerInput = safe('input history', event => {
    if (!deps?.active()) return;
    if (event.isTrusted && (event.target as Element | null)?.matches?.(MESSAGE_BOX)) endInputHistoryBrowse();
});

export function endInputHistoryBrowse() {
    document.querySelector(MESSAGE_ROW)?.classList.remove('pt-ih-browse');
}
