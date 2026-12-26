// A message picture that fails to load (a removed group member, a missing file): SillyTavern swaps in a 50px "no
// picture" icon that spilled out of Pocket Tavern's smaller slot, so the slot shows the name's initials instead.
import { moonlitDraws } from '../compat/moonlit-echoes.ts';
import { CHAT } from '../st/selectors.ts';
import { safe } from '../core/lifecycle.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'missing avatars';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'settings'> = null!;

export function setupMissingAvatars(supplied: typeof deps) {
    deps = supplied;
}

// -- chat: a message picture that fails to load (a removed group member, a missing file).
// SillyTavern swaps it for a 50px "no picture" icon, which spilled out of our smaller picture slot
// (Kahvana's report). The icon is marked with the name's initials and a colour made from the name,
// and CSS draws it as a circle in the slot.

function nameHue(name: string) {
    let hash = 0;
    for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) | 0;
    return Math.abs(hash) % 360;
}

function initialsOf(name: string) {
    const firsts = String(name).trim().split(/\s+/).map(word => word.match(/[\p{L}\p{N}]/u)?.[0]).filter(Boolean);
    if (!firsts.length) return '?';
    return (firsts.length > 1 ? firsts[0] + firsts[firsts.length - 1] : firsts[0]).toLocaleUpperCase();
}

export function markMissingAvatars(root = document.querySelector(CHAT)) {
    if (!root) return;
    const want = deps.active() && deps.settings().chatStyle && !moonlitDraws();
    if (!want) {
        for (const icon of root.querySelectorAll('.mes .avatar > .missing-avatar[data-pt-initials]')) {
            delete icon.dataset.ptInitials;
            icon.style.removeProperty('--pt-hue');
        }
        return;
    }
    for (const icon of root.querySelectorAll('.mes .avatar > .missing-avatar:not([data-pt-initials])')) {
        const name = icon.closest('.mes')?.getAttribute('ch_name') ?? '';
        const initials = initialsOf(name);
        icon.dataset.ptInitials = initials;
        icon.style.setProperty('--pt-hue', String(nameHue(name)));
    }
}

export function onAvatarError(event: Event) {
    const img = event.target;
    if (!deps.active() || !deps.settings().chatStyle || moonlitDraws() || !(img instanceof HTMLImageElement)) return;
    const mes = img.closest(`${CHAT} .mes`);
    // SillyTavern's own error handler on the picture runs after this capture listener.
    if (mes && img.closest('.avatar')) setTimeout(safe(SOURCE, () => markMissingAvatars(mes)), 0);
}
