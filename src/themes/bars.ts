// Bar themes (DESIGN.md → Bar themes): a picture or colours for the bars around the app: the menu (the rail on a computer,
// the tabs on a phone) and the top bar. They go over any theme. Here is what one is, how it is checked, and its CSS.
// Pictures sit in the window's own coordinates, as in Firefox: the rail and every column of the header show their part of one
// picture. styles/shell/bars.css says where each bar is (--pt-bar-x, --pt-bar-y) and gives them the theme's colours.
import { colorMath } from './themes.ts';
import type { Rgba } from './themes.ts';

const { parseColor, mixRgb, contrast, hex, rgba, readable, BLACK, WHITE } = colorMath;

export type Align = 'left' | 'center' | 'right';
export type Tile = 'none' | 'x' | 'both';
/** One picture of a bar theme. The first is on top. */
export interface BarLayer {
    /** A picture saved in SillyTavern (user/images/…) or a small one kept in the theme (data:image/…). */
    src: string;
    /** The same, standing still: only for a picture that moves. */
    still?: string;
    /** Its own size in px. */
    w: number;
    h: number;
    align: Align;
    tile: Tile;
    /** As wide as the window (at least as tall, too), instead of its own size. */
    fill: boolean;
    /** Its size when it does not fill the window, 1 being its own. */
    scale: number;
    /** Which part shows in the bars, from its top (0) to its bottom (100). */
    y: number;
}
export interface BarTheme {
    id: string;
    name: string;
    /** Under the pictures. */
    color: string;
    text: string;
    /** Icons and quiet labels. */
    icons: string;
    /** The place you are on, and main buttons. */
    accent: string;
    /** How strongly the colour lies over the pictures, 0–0.9. */
    veil: number;
    layers: BarLayer[];
    /** A colour run behind the pictures (linear-gradient(…)). */
    shade?: string;
    /** Pictures that come and go slowly over the others (Pocket Tavern's own, and copies of them). */
    glow?: BarLayer;
    /** Whose it is, where it is from and how it may be used. */
    author?: string;
    link?: string;
    license?: string;
}

const NAME_MAX = 60;
const LAYERS_MAX = 6;
/** The largest picture kept in the theme itself. */
export const INLINE_MAX = 90_000;

const clamp = (value: unknown, min: number, max: number, or: number) => {
    const n = Number(value);
    return value !== null && value !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : or;
};
const solid = (value: unknown): Rgba | null => {
    const color = parseColor(value);
    return color ? { ...color, a: 1 } : null;
};
const line = (value: unknown, max = NAME_MAX) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Only pictures of your own SillyTavern, or in the theme: a theme someone shares never loads anything from elsewhere. */
export function safeSrc(value: unknown): string {
    const src = typeof value === 'string' ? value : '';
    if (/^data:image\/(png|jpeg|webp|gif|avif|svg\+xml)[;,]/.test(src)) return src;
    return /^\/?user\/images\/[^\\"'()<>\n]+$/.test(src) && !src.includes('..') ? src : '';
}

/** A gradient with nothing but numbers and colours in it. */
export function safeShade(value: unknown): string {
    const shade = typeof value === 'string' ? value.trim() : '';
    return /^linear-gradient\([\w\s#%.,()+-]{3,600}\)$/.test(shade) && !/url|var|env|image/i.test(shade) ? shade : '';
}

function completeLayer(raw: Partial<BarLayer> | null | undefined): BarLayer | null {
    const src = safeSrc(raw?.src);
    if (!raw || !src) return null;
    const still = safeSrc(raw.still);
    return {
        src,
        ...(still ? { still } : {}),
        w: Math.round(clamp(raw.w, 1, 12000, 400)),
        h: Math.round(clamp(raw.h, 1, 12000, 200)),
        align: ['left', 'center', 'right'].includes(raw.align as string) ? raw.align as Align : 'left',
        tile: ['none', 'x', 'both'].includes(raw.tile as string) ? raw.tile as Tile : 'none',
        fill: raw.fill === true,
        scale: clamp(raw.scale, 0.1, 4, 1),
        y: clamp(raw.y, 0, 100, 0),
    };
}

export const newBarId = () => `bars:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** White or black, whichever reads better on a colour. */
const inkOn = (color: Rgba) => (contrast(WHITE, color) >= contrast(BLACK, color) ? WHITE : BLACK);

/** A full bar theme from whatever is given: every colour parses, and pictures come only from safe places. */
export function completeBars(raw: unknown, id?: string): BarTheme | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const from = raw as Record<string, unknown>;
    const color = solid(from.color) ?? { r: 24, g: 24, b: 30, a: 1 };
    const text = solid(from.text) ?? inkOn(color);
    const icons = solid(from.icons) ?? mixRgb(text, color, 0.25);
    const layers = (Array.isArray(from.layers) ? from.layers : []).slice(0, LAYERS_MAX).map(completeLayer).filter(Boolean) as BarLayer[];
    const shade = safeShade(from.shade);
    const glow = completeLayer(from.glow as Partial<BarLayer> | undefined);
    const [author, link, license] = [line(from.author), line(from.link, 300), line(from.license, 80)];
    return {
        id: id ?? (typeof from.id === 'string' && from.id.startsWith('bars:') ? from.id : newBarId()),
        name: line(from.name) || 'My bars',
        color: hex(color),
        text: hex(text),
        icons: hex(icons),
        accent: hex(solid(from.accent) ?? icons),
        veil: Math.round(clamp(from.veil, 0, 0.9, 0) * 100) / 100,
        layers,
        ...(shade ? { shade } : {}),
        ...(glow ? { glow } : {}),
        ...(author ? { author } : {}),
        ...(/^https:\/\//.test(link) ? { link } : {}),
        ...(license ? { license } : {}),
    };
}

export const barsOf = (list: unknown): BarTheme[] => (Array.isArray(list) ? list : []).map(item => completeBars(item)).filter(Boolean) as BarTheme[];

/**
 * Colours that read on a picture. The bar's colour goes over it as little as it can (at least `veil`), until the text reads on
 * the brightest and the darkest of what is under it; when even a strong veil is not enough, the text turns white or black,
 * and then the bar's own colour gives way.
 * @param samples colours taken from the pictures
 */
export function legible(theme: BarTheme, samples: Rgba[]): BarTheme {
    const color = solid(theme.color)!;
    const from = solid(theme.text)!;
    const reads = (ink: Rgba, veil: number, min: number) => [color, ...samples].every(under => contrast(ink, mixRgb(under, color, veil)) >= min);
    const veilFor = (ink: Rgba) => {
        for (let veil = theme.veil; veil <= 0.8; veil += 0.05) if (reads(ink, veil, 4.5)) return veil;
        return null;
    };
    const wanted = readable(from, color, 4.5);
    let text = wanted;
    let veil = veilFor(wanted);
    // A colour that needs a heavy veil hides the picture: plain white or black may show more of it.
    if (veil === null || veil > theme.veil + 0.25) {
        const plain = inkOn(color);
        const other = veilFor(plain);
        if (other !== null && (veil === null || other < veil - 0.15)) [text, veil] = [plain, other];
    }
    // A middle tone under a bright and dark picture reads with neither: the bar's colour moves away from its text.
    if (veil === null) return legible({ ...theme, color: hex(mixRgb(color, inkOn(color) === WHITE ? BLACK : WHITE, 0.2)) }, samples);
    veil = Math.min(0.9, veil);
    // Icons come with their names, so they read as text does.
    const over = (ink: Rgba, min: number) => {
        let out = ink;
        for (const under of [color, ...samples]) out = readable(out, mixRgb(under, color, veil!), min);
        return out;
    };
    return { ...theme, text: hex(text), icons: hex(over(solid(theme.icons)!, 4.5)), accent: hex(over(solid(theme.accent)!, 3)), veil: Math.round(veil * 100) / 100 };
}

/** How well the text reads on the worst of the picture, as a ratio (1–21). */
export function worstContrast(theme: BarTheme, samples: Rgba[]) {
    const color = solid(theme.color)!;
    return Math.min(...[color, ...samples].map(under => contrast(solid(theme.text)!, mixRgb(under, color, theme.veil))));
}

const url = (src: string) => `url("${src.replace(/["\\\n]/g, encodeURIComponent)}")`;

/** Where the window is, seen from a bar: its size and how far the bar is from its corner. */
type Place = { width: string; height: string; x: string; y: string; /** Pictures at their own size are drawn this much smaller. */ zoom: number };
const WINDOW: Place = { width: '100vw', height: '100vh', x: 'var(--pt-bar-x, 0px)', y: 'var(--pt-bar-y, 0px)', zoom: 1 };

/** The `background` parts of a layer: picture, size, position and repeat. */
function drawLayer(layer: BarLayer, moving: boolean, { width, height, x, y, zoom }: Place) {
    const ratio = (layer.w / layer.h).toFixed(4);
    const w = layer.fill ? `max(${width}, ${height} * ${ratio})` : `${Math.round(layer.w * layer.scale * zoom * 10) / 10}px`;
    const h = layer.fill ? `max(${width} / ${ratio}, ${height})` : `${Math.round(layer.h * layer.scale * zoom * 10) / 10}px`;
    const start = { left: '0px', center: `(${width} - ${w}) / 2`, right: `${width} - ${w}` }[layer.align];
    return {
        image: url(!moving && layer.still ? layer.still : layer.src),
        size: `calc(${w}) calc(${h})`,
        at: `calc(${start} - ${x}) calc(${h} * ${(-layer.y / 100).toFixed(3)} - ${y})`,
        repeat: { none: layer.fill ? 'repeat-y' : 'no-repeat', x: 'repeat-x', both: 'repeat' }[layer.tile],
    };
}

/** A bar's background as style properties. */
export function barBackground(theme: BarTheme, moving: boolean, place: Place = WINDOW): Record<string, string> {
    const color = solid(theme.color)!;
    const veil = rgba(color, theme.veil);
    const drawn = theme.layers.map(layer => drawLayer(layer, moving, place));
    if (theme.shade) drawn.push({ image: theme.shade, size: `${place.width} ${place.height}`, at: `calc(0px - ${place.x}) calc(0px - ${place.y})`, repeat: 'no-repeat' });
    if (theme.veil > 0 && drawn.length) drawn.unshift({ image: `linear-gradient(${veil}, ${veil})`, size: '100% 100%', at: '0 0', repeat: 'no-repeat' });
    return {
        'background-color': hex(color),
        'background-image': drawn.map(one => one.image).join(', ') || 'none',
        'background-size': drawn.map(one => one.size).join(', ') || 'auto',
        'background-position': drawn.map(one => one.at).join(', ') || '0 0',
        'background-repeat': drawn.map(one => one.repeat).join(', ') || 'repeat',
    };
}

/** What a small preview shows: the corner of a window 480px wide, drawn at half its size. */
export const PREVIEW: Place = { width: '240px', height: '150px', x: '0px', y: '0px', zoom: 0.5 };

/** Every bar, as styles/shell/bars.css places them. Each selector is a rule of its own there and here. */
const MENU = ['html.pt-bars-menu .pt-tabbar'];
const TOP = [
    'html.pt-phone.pt-bars-top:not(.pt-cover, .pt-scene) .pt-appbar',
    'html.pt-phone.pt-bars-top.pt-page-open .pt-appbar',
    'html.pt-desktop.pt-shell.pt-bars-top .pt-appbar .pt-ab-panel-slot',
    'html.pt-desktop.pt-shell.pt-bars-top .pt-appbar.pt-ab-page .pt-ab-main',
    'html.pt-desktop.pt-shell.pt-bars-top:not(.pt-scene) .pt-appbar .pt-ab-main',
    'html.pt-desktop.pt-shell.pt-bars-top:not(.pt-scene) .pt-appbar .pt-ab-desk-chat',
    'html.pt-desktop.pt-bars-top .pt-home-title',
    'html.pt-desktop.pt-bars-top .pt-leaving .pt-leaving-title',
];

const block = (selectors: string[], values: Record<string, string>) => `${selectors.join(',\n')} {\n${Object.entries(values).map(([key, value]) => `    ${key}: ${value};`).join('\n')}\n}\n`;

const CORNER_VEIL = 0.62;

/** The stylesheet of the bar theme in use. `html` carries its colours by name; styles/shell/bars.css hands them to the bars. */
export function barsCss(theme: BarTheme, moving: boolean) {
    const color = solid(theme.color)!;
    const accent = solid(theme.accent)!;
    const all = [...MENU, ...TOP];
    let css = block(['html.pt-bars'], {
        '--pt-bars-color': theme.color,
        '--pt-bars-text': theme.text,
        '--pt-bars-icons': theme.icons,
        '--pt-bars-accent': hex(accent),
        '--pt-bars-on-accent': hex(contrast(WHITE, accent) >= 4.5 ? WHITE : contrast(BLACK, accent) >= 4.5 ? BLACK : inkOn(accent)),
        // Words and icons over a picture stand on a little of the bar's colour, so a busy corner of it never swallows them.
        '--pt-bars-halo': theme.layers.length ? theme.color : 'transparent',
    }) + block(all, barBackground(theme, moving));
    // A picture in the left corner lies right under the first names of the side menu: there it is kept faint.
    if (theme.veil < CORNER_VEIL && theme.layers.some(layer => layer.align === 'left' && layer.tile === 'none' && !layer.fill)) {
        css += block(['html.pt-desktop.pt-bars-menu .pt-tabbar'], barBackground({ ...theme, veil: CORNER_VEIL }, moving));
    }
    if (theme.glow) {
        const glow = drawLayer(theme.glow, moving, WINDOW);
        css += block(all.map(one => `${one}::before`), {
            content: '""',
            'background-image': glow.image,
            'background-size': glow.size,
            'background-position': glow.at,
            'background-repeat': glow.repeat,
            ...(moving ? {} : { animation: 'none', opacity: '0.7' }),
        });
    }
    return css;
}
