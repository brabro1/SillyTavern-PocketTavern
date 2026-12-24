// Customize (DESIGN.md → Settings inventory → Customize) on the page: Edges, Depth, Corners, the interface font and
// the chat's parts as attributes on <html>, and two stylesheets added after Pocket Tavern's own: the look's
// variables (#pt-look-css) and your CSS with the theme's (#pt-user-css). Both go when Pocket Tavern turns off.
// `?pt-safe` in the address starts Pocket Tavern without your CSS, to undo CSS that hid the page.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { completeTheme, isLight, themeForFile } from './custom-themes.ts';
import type { Theme } from './themes.ts';

/** Settings as Customize reads them: Pocket Tavern's settings, or a Customize file's `look`. */
type LookSettings = Record<string, unknown>;
/** One of your CSS snippets. */
type Snippet = { id: string; name: string; on: boolean; css: string };

/** Customize's own settings and their defaults (also in src/core/state.ts). */
export const LOOK_DEFAULTS = Object.freeze({
    uiStyle: 'quiet',
    edges: 'shadows',
    depth: 'soft',
    corners: 14,
    uiFont: 'system',
    uiFontName: '',
    chatAvatars: 'show',
    avatarSize: 'medium',
    chatNames: true,
    msgSpacing: 'normal',
    tabLabels: 'always',
});
const CHOICES: Record<string, unknown[]> = {
    uiStyle: ['quiet', 'pictures'],
    edges: ['shadows', 'lines'],
    depth: ['flat', 'soft', 'deep'],
    uiFont: ['system', 'rounded', 'serif', 'mono', 'custom'],
    chatAvatars: ['show', 'hide'],
    avatarSize: ['small', 'medium', 'large'],
    msgSpacing: ['tight', 'normal', 'roomy'],
    tabLabels: ['always', 'selected', 'never'],
};
const CORNERS_MIN = 4;
const CORNERS_MAX = 24;
const SNIPPET_MAX = 100000;

/** Only has Arabic letters (styles/fonts.css), so it comes first and the rest of the text is in the next one. */
const ARABIC_FONT = '"Pocket Tavern Arabic"';
const SYSTEM_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif';
const FONTS: Record<string, string> = {
    rounded: `${ARABIC_FONT}, ui-rounded, "SF Pro Rounded", Nunito, Quicksand, "Varela Round", ${SYSTEM_FONT}`,
    serif: `${ARABIC_FONT}, ui-serif, "Iowan Old Style", Charter, Georgia, Cambria, serif`,
    mono: `${ARABIC_FONT}, ui-monospace, "SF Mono", "Cascadia Code", "JetBrains Mono", Menlo, Consolas, monospace`,
};

/** A setting, or its default when missing or not one of its choices. */
export function lookValue(settings: LookSettings, key: string): string | number | boolean {
    const value = settings[key];
    if (key === 'corners') {
        const n = Number(value);
        return Number.isFinite(n) ? Math.round(Math.min(CORNERS_MAX, Math.max(CORNERS_MIN, n))) : LOOK_DEFAULTS.corners;
    }
    if (key === 'chatNames') return value !== false;
    if (key === 'uiFontName') return typeof value === 'string' ? value : '';
    return CHOICES[key]?.includes(value) ? value as string : LOOK_DEFAULTS[key as keyof typeof LOOK_DEFAULTS];
}

/** A font name typed by you, with only letters, digits, spaces and dashes, so it stays one CSS value. */
export function cleanFontName(name: unknown) {
    return String(name ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

/** The shadow scale for a depth, on dark or light themes (DESIGN.md → Elevation). */
function shadows(depth: unknown, light: boolean) {
    const ink = light ? '22 24 29' : '0 0 0';
    const a = (value: number) => (value * (light ? 0.42 : 1)).toFixed(2);
    const none = '0 0 0 0 transparent';
    if (depth !== 'deep') {
        return { card: none, raise: depth === 'flat' ? none : `0 1px 2px rgb(${ink} / ${a(0.2)})`, bar: none, barUp: none, barSide: none };
    }
    return {
        card: `0 1px 2px rgb(${ink} / ${a(0.32)}), 0 12px 28px -14px rgb(${ink} / ${a(0.62)})`,
        raise: `0 1px 2px rgb(${ink} / ${a(0.3)}), 0 8px 18px -10px rgb(${ink} / ${a(0.6)})`,
        bar: `0 10px 28px -18px rgb(${ink} / ${a(0.75)})`,
        barUp: `0 -10px 28px -18px rgb(${ink} / ${a(0.75)})`,
        barSide: `10px 0 28px -20px rgb(${ink} / ${a(0.7)})`,
    };
}

/** The look's variables: corners, depth and the interface font. */
function lookCss(settings: LookSettings, light: boolean) {
    const corners = lookValue(settings, 'corners') as number;
    const small = Math.max(4, Math.round(corners * 0.85));
    const inner = Math.max(3, Math.round(corners * 0.65));
    const s = shadows(lookValue(settings, 'depth'), light);
    const font = lookValue(settings, 'uiFont');
    const name = cleanFontName(lookValue(settings, 'uiFontName'));
    const family = font === 'custom' ? (name ? `"${name}", ${ARABIC_FONT}, ${SYSTEM_FONT}` : '') : FONTS[font as string] ?? '';
    // Two attributes beat a Pocket Tavern theme's own shadows (html.pt-on.pt-themed), which load before this.
    return `html.pt-on[data-pt-depth][data-pt-edges] {
    --pt-radius: ${corners}px;
    --pt-radius-sm: ${small}px;
    --pt-radius-xs: ${inner}px;
    --pt-shadow-card: ${s.card};
    --pt-shadow-raise: ${s.raise};
    --pt-shadow-bar: ${s.bar};
    --pt-shadow-bar-up: ${s.barUp};
    --pt-shadow-bar-side: ${s.barSide};${family ? `\n    --pt-font-ui: ${family};` : ''}
}
`;
}

/** Your CSS snippets as they are saved: a list of { id, name, on, css }, cleaned. */
export function snippetsOf(settings: LookSettings): Snippet[] {
    const list: Record<string, unknown>[] = Array.isArray(settings.userCss) ? settings.userCss : [];
    return list.filter(item => item && typeof item === 'object').map(item => ({
        id: typeof item.id === 'string' ? item.id : `css-${Math.random().toString(36).slice(2, 9)}`,
        name: String(item.name ?? '').slice(0, 60),
        on: item.on !== false,
        css: typeof item.css === 'string' ? item.css.slice(0, SNIPPET_MAX) : '',
    }));
}

/** Your themes as they are saved, each completed and checked. */
export function themesOf(settings: LookSettings) {
    const list: Record<string, unknown>[] = Array.isArray(settings.customThemes) ? settings.customThemes : [];
    return list.map(item => completeTheme(item, { id: typeof item?.id === 'string' && item.id.startsWith('custom:') ? item.id : undefined })).filter(Boolean) as (Theme & { css: string })[];
}

/** Whether this visit started with `?pt-safe` (or #pt-safe): your CSS stays off. */
function safeMode() {
    try {
        return new URLSearchParams(location.search).has('pt-safe') || /pt-safe/.test(location.hash);
    } catch {
        return false;
    }
}

let safeToastShown = false;

function styleElement(id: string) {
    let element = document.getElementById(id);
    if (!element) {
        element = h('style', { id });
        document.head.append(element);
    }
    return element;
}

/**
 * Puts Customize on the page, or takes it off.
 * @param options.active Pocket Tavern is on
 * @param options.theme the theme in use (null: "Your theme")
 */
export function applyCustomize({ active, settings, theme }: { active: boolean; settings: LookSettings; theme: (Theme & { css?: string; }) | null; }) {
    const root = document.documentElement;
    const attrs = {
        ptStyle: lookValue(settings, 'uiStyle'),
        ptEdges: lookValue(settings, 'edges'),
        ptDepth: lookValue(settings, 'depth'),
        ptAvatars: lookValue(settings, 'chatAvatars'),
        ptAvatarSize: lookValue(settings, 'avatarSize'),
        ptNames: lookValue(settings, 'chatNames') ? 'show' : 'hide',
        ptSpacing: lookValue(settings, 'msgSpacing'),
        ptTabLabels: lookValue(settings, 'tabLabels'),
    };
    if (!active) {
        for (const key of Object.keys(attrs)) delete root.dataset[key];
        root.classList.remove('pt-edges-lines');
        document.getElementById('pt-look-css')?.remove();
        document.getElementById('pt-user-css')?.remove();
        return;
    }
    for (const [key, value] of Object.entries(attrs)) root.dataset[key] = value as string; // the dataset turns a number or true into its text
    root.classList.toggle('pt-edges-lines', attrs.ptEdges === 'lines');
    const light = theme ? theme.mode === 'light' : isLight(getComputedStyle(root).getPropertyValue('--SmartThemeBlurTintColor').trim());
    styleElement('pt-look-css').textContent = lookCss(settings, light);
    applyUserCss(settings, theme);
}

/** Your CSS and the theme's, after everything else; left out in safe mode. Cheap: run it as you type. */
export function applyUserCss(settings: LookSettings, theme: Theme | null | undefined) {
    if (safeMode()) {
        document.getElementById('pt-user-css')?.remove();
        if (!safeToastShown) {
            safeToastShown = true;
            globalThis.toastr?.info(t('Your CSS is off for this visit (safe mode). Remove ?pt-safe from the address to turn it back on.'), '', { timeOut: 8000 });
        }
        return;
    }
    const parts: string[] = [];
    if (theme?.css) parts.push(`/* ${t("This theme's CSS")} */\n${theme.css}`);
    for (const item of snippetsOf(settings)) if (item.on && item.css.trim()) parts.push(`/* ${item.name.replace(/\*\//g, '')} */\n${item.css}`);
    if (!parts.length) {
        document.getElementById('pt-user-css')?.remove();
        return;
    }
    const element = styleElement('pt-user-css');
    // Always last in <head>, after the theme's and the look's stylesheets, so your rules win ties.
    if (element.nextElementSibling) document.head.append(element);
    element.textContent = parts.join('\n\n');
}

/** Everything Customize holds, as one file: your themes, your bar themes (as bar-files.ts writes them), your CSS and the look's settings. */
export function exportBundle(settings: LookSettings, bars: unknown[] = []) {
    const look = Object.fromEntries(Object.keys(LOOK_DEFAULTS).map(key => [key, lookValue(settings, key)]));
    return JSON.stringify({ pocketTavern: 'customize', version: 1, themes: themesOf(settings).map(themeForFile), bars, css: snippetsOf(settings).map(({ id, ...rest }) => rest), look }, null, 2);
}

/** One theme as a file. */
export function exportTheme(theme: Theme) {
    return JSON.stringify({ pocketTavern: 'theme', version: 1, theme: themeForFile(theme) }, null, 2);
}

/**
 * Reads a theme file, a bar theme's file, a Customize file, a bare theme or a list of themes. Unknown keys are dropped and every
 * colour is checked (completeTheme); look settings outside their choices are left out.
 * @returns null when it is not one of these
 */
export function parseImport(text: string): { themes: Theme[]; css: Snippet[]; look: Record<string, unknown>; /** Checked when they are added (bar-store.ts). */ bars: unknown[] } | null {
    let data;
    try {
        data = JSON.parse(String(text));
    } catch {
        return null;
    }
    if (!data || typeof data !== 'object') return null;
    const rawThemes = Array.isArray(data) ? data
        : data.pocketTavern === 'theme' ? [data.theme]
            : data.pocketTavern === 'customize' ? (Array.isArray(data.themes) ? data.themes : [])
                : data.bg || data.accent ? [data] : [];
    const themes = (rawThemes as Record<string, unknown>[]).map(raw => completeTheme(raw, { id: undefined })).filter(Boolean)
        .map(theme => ({ ...theme!, id: `custom:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }));
    const css = data.pocketTavern === 'customize' && Array.isArray(data.css) ? snippetsOf({ userCss: data.css }).map(item => ({ ...item, id: `css-${Math.random().toString(36).slice(2, 9)}` })) : [];
    const look: Record<string, unknown> = {};
    if (data.pocketTavern === 'customize' && data.look && typeof data.look === 'object') {
        for (const key of Object.keys(LOOK_DEFAULTS)) {
            if (!(key in data.look)) continue;
            const value = lookValue(data.look, key);
            look[key] = key === 'uiFontName' ? cleanFontName(value) : value;
        }
    }
    const bars = data.pocketTavern === 'bars' ? [data] : data.pocketTavern === 'customize' && Array.isArray(data.bars) ? data.bars : [];
    if (!themes.length && !css.length && !Object.keys(look).length && !bars.length) return null;
    return { themes, css, look, bars };
}
