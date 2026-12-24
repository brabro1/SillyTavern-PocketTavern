// Puts the bar theme in use on the page, or takes it off (DESIGN.md → Bar themes).
import { h } from '../core/dom.ts';
import { readyBars } from './bar-art.ts';
import { barsCss, barsOf } from './bars.ts';
import type { BarTheme } from './bars.ts';

type BarSettings = { bars: string; customBars: unknown; barsMenu: boolean; barsTop: boolean; barsMove: boolean; motion: string };

/** A bar theme by its id: one of Pocket Tavern's, or yours. */
export const findBars = (id: string, yours: unknown): BarTheme | null => (id ? (id.startsWith('bars:') ? barsOf(yours) : readyBars()).find(theme => theme.id === id) ?? null : null);

/** Whether pictures may move: the switch, Animations, and the system's Reduce motion. */
export const barsMoving = (settings: BarSettings) => settings.barsMove && settings.motion !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches;

/** @returns the colour at the top of the window, or '' when no bar theme colours it */
export function applyBars(active: boolean, settings: BarSettings): string {
    const root = document.documentElement;
    const theme = active && (settings.barsMenu || settings.barsTop) ? findBars(settings.bars, settings.customBars) : null;
    root.classList.toggle('pt-bars', !!theme);
    root.classList.toggle('pt-bars-menu', !!theme && settings.barsMenu);
    root.classList.toggle('pt-bars-top', !!theme && settings.barsTop);
    let style = document.getElementById('pt-bars-css');
    if (!theme) {
        style?.remove();
        return '';
    }
    if (!style) {
        style = h('style', { id: 'pt-bars-css' });
        // Your own CSS stays last.
        document.head.insertBefore(style, document.getElementById('pt-user-css'));
    }
    const css = barsCss(theme, barsMoving(settings));
    // Written again, a moving picture would start over.
    if (style.textContent !== css) style.textContent = css;
    return settings.barsTop ? theme.color : '';
}
