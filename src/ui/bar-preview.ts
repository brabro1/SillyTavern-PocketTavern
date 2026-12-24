// A small window with a bar theme on (DESIGN.md → Bar themes): on its card, and in the editor.
import { h } from '../core/dom.ts';
import { barBackground, PREVIEW } from '../themes/bars.ts';
import type { BarTheme } from '../themes/bars.ts';

/** The corner of a window with a bar theme on. */
export function barPreview(theme: BarTheme | null) {
    const preview = h('span', { class: 'pt-bar-preview', 'aria-hidden': 'true' }, [
        h('span', { class: 'pt-bar-preview-page' }),
        ...[0, 1, 2].map(() => h('span', { class: 'pt-bar-preview-dot' })),
        h('span', { class: 'pt-bar-preview-title' }),
    ]);
    if (!theme) return preview;
    for (const [key, value] of Object.entries(barBackground(theme, false, PREVIEW))) preview.style.setProperty(key, value);
    preview.style.setProperty('--p-text', theme.text);
    preview.style.setProperty('--p-icons', theme.icons);
    preview.style.setProperty('--p-accent', theme.accent);
    return preview;
}
