// Your themes (DESIGN.md → Themes → Your themes): made from a theme in use, from a built-in one or from one colour,
// edited in Settings → Customize, and shared as JSON. Every theme that comes in (an edit, a file, pasted text, a
// newer or older version's settings) goes through completeTheme(), so each colour role is filled and parses.
import { colorMath, findTheme } from './themes.ts';
import type { Rgba, Theme } from './themes.ts';

const { parseColor, mixRgb, luminance, contrast, hex, rgba, readable, BLACK, WHITE } = colorMath;

/** The solid colours the theme editor shows, in its order. */
export const SOLID_ROLES = ['bg', 'raised', 'elevated', 'text', 'muted', 'quote', 'accent', 'backdrop'];
/** The message colours: a colour and a strength (see-through amount). */
export const TINT_ROLES = ['user', 'bot'];
/** Longest name, and the most CSS a theme may carry. */
const NAME_MAX = 40;
const CSS_MAX = 100000;

const solid = (value: unknown) => {
    const color = parseColor(value);
    return color ? { ...color, a: 1 } : null;
};

/** A new id for one of your themes. */
export function newThemeId() {
    return `custom:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Text on the accent: white or a dark ink of the accent, whichever reads better. */
function inkOn(accent: Rgba) {
    const dark = mixRgb(accent, BLACK, 0.84);
    return contrast(WHITE, accent) >= contrast(dark, accent) ? WHITE : dark;
}

/**
 * A full theme from whatever is given: missing or broken colours are made from the ones there (from the mode's
 * defaults when even the background or text is missing). Names are plain text, trimmed and cut to 40 characters.
 * @param [options] keep or give the id
 */
export function completeTheme(raw: Record<string, unknown>, { id }: { id?: string; } = {}): Theme & { css: string; } | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const mode = raw.mode === 'light' ? 'light' : 'dark';
    const base = findTheme(mode === 'light' ? 'pocket-light' : 'pocket');
    const bg = (solid(raw.bg) ?? solid(base!.bg))!;
    const text = (solid(raw.text) ?? solid(base!.text))!;
    const accent = (solid(raw.accent) ?? solid(base!.accent))!;
    const light = mode === 'light';
    const raised = solid(raw.raised) ?? (light ? mixRgb(bg, WHITE, 0.7) : mixRgb(bg, text, 0.07));
    const elevated = solid(raw.elevated) ?? mixRgb(raised, text, light ? 0.06 : 0.08);
    const muted = solid(raw.muted) ?? readable(mixRgb(text, bg, 0.35), bg, 4.5);
    const quote = solid(raw.quote) ?? readable(mixRgb(accent, light ? BLACK : WHITE, 0.25), bg, 4.5);
    const onAccent = solid(raw.onAccent) ?? inkOn(accent);
    const tint = (value: unknown, fallback: string) => {
        const color = parseColor(value);
        return color ? rgba(color, Math.round(Math.min(1, Math.max(0, color.a)) * 1000) / 1000) : fallback;
    };
    const name = String(raw.name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
    return {
        id: id ?? (typeof raw.id === 'string' && raw.id.startsWith('custom:') ? raw.id : newThemeId()),
        name: name || 'My theme',
        note: '',
        mode,
        bg: hex(bg),
        raised: hex(raised),
        elevated: hex(elevated),
        text: hex(text),
        muted: hex(muted),
        accent: hex(accent),
        onAccent: hex(onAccent),
        quote: hex(quote),
        user: tint(raw.user, rgba(accent, light ? 0.08 : 0.14)),
        bot: tint(raw.bot, rgba(text, light ? 0.035 : 0.045)),
        border: tint(raw.border, rgba(text, light ? 0.11 : 0.12)),
        backdrop: hex(solid(raw.backdrop) ?? (light ? bg : mixRgb(bg, BLACK, 0.2))),
        css: typeof raw.css === 'string' ? raw.css.slice(0, CSS_MAX) : '',
        custom: true,
    };
}

/**
 * A theme made from one colour: the page, cards, text and tints all lean toward it, and the accent is moved until
 * it reads on the page (3:1) and its label on it.
 * @param color any CSS colour Pocket Tavern can read (#rrggbb, rgb())
 */
export function themeFromColor(color: string, mode: 'dark' | 'light', name: string) {
    const seed = (solid(color) ?? solid('#5b8def'))!;
    const light = mode === 'light';
    const bg = light ? mixRgb({ r: 247, g: 247, b: 249, a: 1 }, seed, 0.05) : mixRgb({ r: 13, g: 14, b: 17, a: 1 }, seed, 0.07);
    const text = light ? mixRgb({ r: 22, g: 24, b: 29, a: 1 }, seed, 0.08) : mixRgb({ r: 236, g: 238, b: 242, a: 1 }, seed, 0.05);
    const raised = light ? mixRgb(bg, WHITE, 0.75) : mixRgb(bg, seed, 0.06);
    const lifted = light ? raised : mixRgb(raised, text, 0.05);
    let accent = seed;
    for (const surface of [bg, lifted]) accent = readable(accent, surface, light ? 4.5 : 3.6);
    // completeTheme refuses only what is not an object, so this is never null.
    return completeTheme({
        name,
        mode,
        bg: hex(bg),
        raised: hex(lifted),
        text: hex(readable(text, bg, 12)),
        accent: hex(accent),
        user: rgba(accent, light ? 0.1 : 0.16),
        bot: rgba(text, light ? 0.035 : 0.05),
    })!;
}

/**
 * How well `fg` reads on `bg`, as a ratio (1–21), or 0 when either colour cannot be read.
 */
export function contrastOf(fg: string, bg: string) {
    const a = parseColor(fg);
    const b = solid(bg);
    if (!a || !b) return 0;
    return contrast({ r: a.r * a.a + b.r * (1 - a.a), g: a.g * a.a + b.g * (1 - a.a), b: a.b * a.a + b.b * (1 - a.a), a: 1 }, b);
}

/** A tint as its colour (#rrggbb) and strength (0–100). */
export function splitTint(value: unknown) {
    const color = parseColor(value);
    if (!color) return { color: '#808080', strength: 10 };
    return { color: hex(color), strength: Math.round(color.a * 100) };
}

/** A colour and a strength (0–100) as a tint. */
export function joinTint(color: string, strength: number) {
    const parsed = solid(color) ?? { r: 128, g: 128, b: 128, a: 1 };
    return rgba(parsed, Math.round(Math.min(100, Math.max(0, strength))) / 100);
}

/** Whether a background is light (for "Your theme", whose mode is not known). */
export function isLight(color: string) {
    const parsed = solid(color);
    return parsed ? luminance(parsed) > 0.4 : false;
}

/** What a theme file holds: its colours, mode, name and CSS, without its id (a new one is given on import). */
export function themeForFile(theme: Theme) {
    const { id, custom, note, ...rest } = theme;
    return rest;
}
