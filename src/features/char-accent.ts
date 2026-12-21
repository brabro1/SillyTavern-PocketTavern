// Adaptive character accent & ambient header aura (DESIGN.md → Themes): extracts a calm dominant accent
// colour from the open character's portrait via a tiny offscreen canvas (cached per avatar URL). Always
// sets a subtle --pt-char-tint on the chat header; when settings.adaptiveAccent is on, feeds that hue
// into applyAppearance() so the chat's accent harmonizes with the character.
import { safe } from '../core/lifecycle.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'char-accent';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context' | 'settings'> & {
    leaving: () => boolean;
    onAccentChanged: () => void;
} = null!;
const cache: Map<string, string | null> = new Map();
const pending: Set<string> = new Set();
let currentUrl = '';
let currentColor = '';

export function setupCharAccent(supplied: typeof deps) {
    deps = supplied;
}

/** The active character's extracted hex accent when adaptiveAccent is on, else ''. */
export function activeCharAccent() {
    if (!deps?.active() || !deps.settings().adaptiveAccent) return '';
    return currentColor;
}

function activeAvatarUrl() {
    const context = deps?.context?.();
    // Leaving the chat for the Chats home: the home already wears the plain accent.
    if (!context || deps.leaving() || context.groupId || context.characterId === undefined) return '';
    const char = context.characters?.[context.characterId as number];
    if (!char?.avatar) return '';
    return `/thumbnail?type=avatar&file=${encodeURIComponent(char.avatar)}`;
}

function rgbToHex(r: number, g: number, b: number) {
    const to = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${to(r)}${to(g)}${to(b)}`;
}

/** How many slices the colour wheel is cut into when looking for a picture's main colour. */
const HUES = 12;

/** Red, green and blue (0-255) as hue in turns, and saturation and lightness 0-1. */
function toHsl(r: number, g: number, b: number) {
    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    const d = max - min;
    const l = (max + min) / 2;
    if (!d) return { h: 0, s: 0, l };
    const turn = max === r / 255 ? ((g - b) / 255 / d + 6) % 6 : max === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
    return { h: turn / 6, s: d / (1 - Math.abs(2 * l - 1)), l };
}

function fromHsl(h: number, s: number, l: number) {
    const a = s * Math.min(l, 1 - l);
    const channel = (n: number) => {
        const k = (n + h * 12) % 12;
        return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return rgbToHex(channel(0), channel(8), channel(4));
}

/**
 * The picture's main colour, from an already-loaded image via a 16x16 canvas: the heaviest slice of the colour wheel,
 * so pink hair in a green forest gives pink or green, never the brown in between. Kept clear and calm.
 */
function sampleImage(img: HTMLImageElement) {
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const g = canvas.getContext('2d', { willReadFrequently: true });
        if (!g) return null;
        g.drawImage(img, 0, 0, 16, 16);
        const { data } = g.getImageData(0, 0, 16, 16);
        const slices = Array.from({ length: HUES }, () => ({ r: 0, g: 0, b: 0, w: 0 }));
        for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 160) continue;
            const r = data[i];
            const gr = data[i + 1];
            const b = data[i + 2];
            const max = Math.max(r, gr, b);
            const min = Math.min(r, gr, b);
            const sat = max ? (max - min) / max : 0;
            const lum = (max + min) / 510;
            // Skip near-black, near-white and muddy neutrals; favour expressive mid-tone colours.
            if (sat < 0.22 || lum < 0.12 || lum > 0.9) continue;
            const w = sat * sat * (1 - Math.abs(lum - 0.55));
            const slice = slices[Math.floor(toHsl(r, gr, b).h * HUES) % HUES];
            slice.r += r * w;
            slice.g += gr * w;
            slice.b += b * w;
            slice.w += w;
        }
        const main = slices.reduce((a, b) => (b.w > a.w ? b : a));
        if (main.w < 0.1) return null;
        const { h: hue, s, l } = toHsl(main.r / main.w, main.g / main.w, main.b / main.w);
        return fromHsl(hue, Math.min(0.72, Math.max(0.5, s)), Math.min(0.68, Math.max(0.5, l)));
    } catch {
        return null;
    }
}

function applyTint(color: string | null) {
    const bar = document.getElementById('pt-appbar');
    if (bar) {
        if (color && deps?.active()) bar.style.setProperty('--pt-char-tint', color);
        else bar.style.removeProperty('--pt-char-tint');
    }
    const prev = currentColor;
    currentColor = color ?? '';
    if (deps?.settings().adaptiveAccent && prev !== currentColor) deps.onAccentChanged();
}

export function syncCharAccent() {
    if (!deps?.active()) {
        currentUrl = '';
        currentColor = '';
        document.getElementById('pt-appbar')?.style.removeProperty('--pt-char-tint');
        return;
    }
    const url = activeAvatarUrl();
    currentUrl = url;
    if (!url) {
        applyTint('');
        return;
    }
    if (cache.has(url)) {
        applyTint(cache.get(url) ?? '');
        return;
    }
    if (pending.has(url)) return;
    pending.add(url);
    // Defer uncached avatar decode briefly so it never competes with opening a chat on phones.
    window.setTimeout(safe(SOURCE, () => {
        if (currentUrl !== url || !deps?.active()) {
            pending.delete(url);
            return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = safe(SOURCE, () => {
            pending.delete(url);
            const color = sampleImage(img);
            cache.set(url, color);
            if (currentUrl === url && deps?.active()) applyTint(color ?? '');
        });
        img.onerror = safe(SOURCE, () => {
            pending.delete(url);
            cache.set(url, null);
            if (currentUrl === url) applyTint('');
        });
        img.src = url;
    }), 120);
}
