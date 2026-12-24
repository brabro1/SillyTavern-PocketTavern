// Bar themes from files (DESIGN.md → Bar themes): Firefox's themes (.xpi, a zip with a manifest.json and pictures), a picture of
// your own, and the file Pocket Tavern shares one as. Everything in a file is someone else's: colours must parse, pictures are
// read as pictures, and nothing else in it is used.
import { colorMath } from './themes.ts';
import { completeBars, INLINE_MAX, legible, safeShade } from './bars.ts';
import type { Rgba } from './themes.ts';
import type { Align, BarLayer, BarTheme, Tile } from './bars.ts';

const { parseColor, hex, mixRgb, BLACK } = colorMath;

/** The largest file read, the largest picture kept as it is, and the widest one saved. */
const FILE_MAX = 25_000_000;
const PICTURE_MAX = 12_000_000;
const WIDTH_MAX = 2560;

/** What went wrong, in words people can read (a key of locales/). */
export class BarFileError extends Error {}

// -- The zip -----------------------------------------------------------------------------------------------------------

/** The files in a zip, by name, unpacked when asked for. */
export function readZip(buffer: ArrayBuffer): Map<string, () => Promise<Uint8Array<ArrayBuffer>>> {
    const view = new DataView(buffer);
    const files = new Map<string, () => Promise<Uint8Array<ArrayBuffer>>>();
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new BarFileError("This file can't be opened. It should be a Firefox theme, a picture or a bar theme.");
    let at = view.getUint32(end + 16, true);
    for (let count = view.getUint16(end + 10, true); count > 0 && at + 46 <= buffer.byteLength && view.getUint32(at, true) === 0x02014b50; count--) {
        const [method, packed, size, nameLength, extra, comment, local] = [view.getUint16(at + 10, true), view.getUint32(at + 20, true), view.getUint32(at + 24, true), view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true), view.getUint32(at + 42, true)];
        const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
        files.set(name, async () => {
            if (size > PICTURE_MAX) throw new BarFileError('A picture in this theme is too large.');
            const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
            const bytes = new Uint8Array(buffer.slice(start, start + packed));
            if (method === 0) return bytes;
            if (method !== 8 || typeof DecompressionStream === 'undefined') throw new BarFileError('This browser is too old to open theme files. Pictures still work.');
            const out = new Uint8Array(size);
            let filled = 0;
            const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                // A file that unpacks to more than it says is not read on.
                if (filled + value.length > size) throw new BarFileError("This file can't be opened. It should be a Firefox theme, a picture or a bar theme.");
                out.set(value, filled);
                filled += value.length;
            }
            return out;
        });
        at += 46 + nameLength + extra + comment;
    }
    return files;
}

// -- Firefox's themes ----------------------------------------------------------------------------------------------------

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? value as Raw : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

/** Firefox writes colours as [r, g, b, a] or any CSS colour; the browser turns the second into numbers (`css`). */
function firefoxColor(value: unknown, css: (value: string) => string): Rgba | null {
    if (Array.isArray(value)) {
        const [r, g, b, a = 1] = value.map(Number);
        return [r, g, b, a].every(Number.isFinite) ? { r, g, b, a } : null;
    }
    return typeof value === 'string' ? parseColor(value) ?? parseColor(css(value)) : null;
}

/** What a Firefox theme says, before its pictures are read: each layer's file name stands in `src`. */
export function readFirefoxTheme(manifest: unknown, css: (value: string) => string = value => value) {
    const theme = record(record(manifest).theme);
    if (!Object.keys(theme).length) throw new BarFileError("This is a Firefox add-on, but not a theme.");
    const [colors, images, properties] = [record(theme.colors), record(theme.images), record(theme.properties)];
    const color = (...names: string[]) => {
        for (const name of names) {
            const found = firefoxColor(colors[name], css);
            if (found && found.a > 0.3) return found;
        }
        return null;
    };
    const frame = color('frame', 'accentcolor', 'toolbar') ?? { r: 240, g: 240, b: 244, a: 1 };
    const text = color('toolbar_text', 'bookmark_text', 'tab_background_text', 'textcolor');
    const files: { file: string; align: Align; tile: Tile }[] = [];
    let shade = '';
    const [aligns, tiles] = [list(properties.additional_backgrounds_alignment), list(properties.additional_backgrounds_tiling)];
    const first = list(images.theme_frame ?? images.headerURL)[0];
    // Firefox draws theme_frame over the others, at the right, once.
    if (typeof first === 'string') files.push({ file: first, align: 'right', tile: 'none' });
    list(images.additional_backgrounds).forEach((image, index) => {
        if (typeof image === 'string') {
            const align = String(aligns[index] ?? 'left top');
            const tile = String(tiles[index] ?? 'no-repeat');
            files.push({ file: image, align: /right/.test(align) ? 'right' : /left/.test(align) ? 'left' : 'center', tile: tile === 'repeat' ? 'both' : tile === 'repeat-x' ? 'x' : 'none' });
        } else {
            const run = record(image)['linear-gradient'];
            if (typeof run === 'string') shade = safeShade(`linear-gradient(${run})`) || shade;
        }
    });
    // Firefox lays its toolbar's colour over the picture; here it is a part of the veil.
    const toolbar = firefoxColor(colors.toolbar, css);
    const [icons, accent] = [color('icons', 'tab_background_text', 'toolbar_text'), color('tab_line', 'icons_attention', 'popup_highlight', 'icons', 'toolbar_text')];
    return {
        name: String(record(manifest).name ?? ''),
        color: hex(frame),
        ...(text ? { text: hex(text) } : {}),
        ...(icons ? { icons: hex(icons) } : {}),
        ...(accent ? { accent: hex(accent) } : {}),
        veil: files.length && toolbar && toolbar.a < 1 ? Math.min(0.35, toolbar.a * 0.6) : 0,
        ...(shade ? { shade } : {}),
        files: files.slice(0, 6),
    };
}

// -- Pictures --------------------------------------------------------------------------------------------------------------

export type Picture = { type: string; data: Blob; still?: Blob; w: number; h: number; colors: Rgba[] };
const TYPES: Record<string, string> = { png: 'image/png', apng: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', bmp: 'image/bmp' };
const typeOf = (name: string) => TYPES[name.split('.').pop()?.toLowerCase() ?? ''] ?? '';

const has = (bytes: Uint8Array, word: string, within = 65536) => {
    const codes = [...word].map(letter => letter.charCodeAt(0));
    const last = Math.min(bytes.length, within) - codes.length;
    for (let at = 0; at <= last; at++) if (codes.every((code, index) => bytes[at + index] === code)) return true;
    return false;
};
/** Whether a picture moves by itself. */
export function moves(type: string, bytes: Uint8Array) {
    if (type === 'image/png') return has(bytes, 'acTL');
    if (type === 'image/webp') return has(bytes, 'ANIM', 64);
    if (type === 'image/gif') return has(bytes, 'NETSCAPE');
    return type === 'image/svg+xml' && (has(bytes, '<animate', bytes.length) || has(bytes, '@keyframes', bytes.length));
}

const draw = (image: HTMLImageElement, w: number, h: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context?.drawImage(image, 0, 0, w, h);
    return { canvas, context };
};
const blobOf = (canvas: HTMLCanvasElement) => new Promise<Blob>((done, stop) => {
    // Safari has no WebP to write and answers with a PNG.
    canvas.toBlob(blob => (blob ? done(blob) : stop(new BarFileError("This picture can't be opened."))), 'image/webp', 0.88);
});

/** The colours of the part of a picture that shows in the bars, from dark to bright, without its rare specks (stars). */
function colorsOf(context: CanvasRenderingContext2D | null, w: number, h: number): Rgba[] {
    const data = context?.getImageData(0, 0, w, h).data;
    if (!data) return [];
    const found: Rgba[] = [];
    for (let at = 0; at < data.length; at += 4) if (data[at + 3] > 150) found.push({ r: data[at], g: data[at + 1], b: data[at + 2], a: 1 });
    if (found.length < w * h * 0.04) return [];
    found.sort((a, b) => a.r * 2 + a.g * 5 + a.b - (b.r * 2 + b.g * 5 + b.b));
    return [0.06, 0.3, 0.5, 0.7, 0.94].map(share => found[Math.floor(share * (found.length - 1))]);
}

/** Reads a picture: its size, its colours, a still of one that moves, and a smaller copy of one that is too large. */
export async function readPicture(file: Blob, name = ''): Promise<Picture> {
    const type = file.type.startsWith('image/') ? file.type : typeOf(name);
    if (!type) throw new BarFileError("This picture can't be opened.");
    if (file.size > PICTURE_MAX) throw new BarFileError('This picture is too large. Pick one under 12 MB.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const data = new Blob([bytes], { type });
    const link = URL.createObjectURL(data);
    try {
        const image = new Image();
        image.src = link;
        await image.decode().catch(() => { throw new BarFileError("This picture can't be opened."); });
        const [w, h] = [image.naturalWidth || 400, image.naturalHeight || 200];
        const small = draw(image, 64, Math.max(1, Math.min(64, Math.round((64 * h) / w))));
        const colors = colorsOf(small.context, small.canvas.width, small.canvas.height);
        const share = Math.min(1, WIDTH_MAX / w, WIDTH_MAX / h);
        const smaller = () => blobOf(draw(image, Math.max(1, Math.round(w * share)), Math.max(1, Math.round(h * share))).canvas);
        if (moves(type, bytes)) {
            // One drawn as shapes is kept only when it fits in the theme; SillyTavern saves no such files.
            if (type !== 'image/svg+xml' || data.size < INLINE_MAX * 0.7) return { type, data, still: await smaller(), w, h, colors };
        }
        const plain = share === 1 && data.size < 700_000 && ['image/png', 'image/jpeg', 'image/webp'].includes(type);
        const kept = plain || (type === 'image/svg+xml' && data.size < 16_000) ? data : await smaller();
        return { type: kept.type, data: kept, w, h, colors };
    } finally {
        URL.revokeObjectURL(link);
    }
}

export const dataUrl = (blob: Blob) => new Promise<string>((done, stop) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => stop(reader.error);
    reader.readAsDataURL(blob);
});

/** Saves a picture; answers where it is. */
export type Save = (base64: string, extension: string) => Promise<string>;

async function keep(blob: Blob, save: Save) {
    const text = await dataUrl(blob);
    if (blob.type === 'image/svg+xml' || text.length < 12_000) return text;
    return save(text.slice(text.indexOf(',') + 1), blob.type.split('/')[1]);
}

/** A picture as a layer, saved. */
export async function layerFrom(picture: Picture, how: Partial<BarLayer>, save: Save): Promise<BarLayer> {
    return { src: await keep(picture.data, save), ...(picture.still ? { still: await keep(picture.still, save) } : {}), w: picture.w, h: picture.h, align: 'left', tile: 'none', fill: false, scale: 1, y: 0, ...how };
}

// -- Files -----------------------------------------------------------------------------------------------------------------

/** A CSS colour as rgb(), by the browser. */
const browserColor = (value: string) => {
    const context = document.createElement('canvas').getContext('2d');
    if (!context) return value;
    context.fillStyle = '#010203';
    context.fillStyle = value;
    return context.fillStyle === '#010203' ? '' : context.fillStyle;
};

/** What is known of a theme besides its file (Mozilla's page). */
export type Credit = { name?: string; author?: string; link?: string; license?: string };

export async function barsFromFirefox(buffer: ArrayBuffer, save: Save, credit: Credit = {}): Promise<BarTheme> {
    const files = readZip(buffer);
    const manifest = files.get('manifest.json');
    if (!manifest) throw new BarFileError("This file can't be opened. It should be a Firefox theme, a picture or a bar theme.");
    let read: ReturnType<typeof readFirefoxTheme>;
    try {
        read = readFirefoxTheme(JSON.parse(new TextDecoder().decode(await manifest())), browserColor);
    } catch (error) {
        throw error instanceof BarFileError ? error : new BarFileError("This file can't be opened. It should be a Firefox theme, a picture or a bar theme.");
    }
    const layers: BarLayer[] = [];
    const colors: Rgba[] = [];
    for (const { file, align, tile } of read.files) {
        const bytes = files.get(file.replace(/^\.?\//, ''));
        if (!bytes) continue;
        const picture = await readPicture(new Blob([await bytes()], { type: typeOf(file) }), file);
        layers.push(await layerFrom(picture, { align, tile }, save));
        // A small picture in a corner is not what the words lie on.
        if (tile !== 'none' || picture.w > 700) colors.push(...picture.colors);
    }
    const name = /^__MSG_/.test(read.name) ? '' : read.name;
    return legible(completeBars({ ...read, layers, ...credit, name: credit.name || name || 'Firefox' }, undefined)!, colors);
}

/** A theme from a picture of yours: it fills the window, and the colours are made from it. */
export async function barsFromPicture(file: Blob, name: string, save: Save): Promise<BarTheme> {
    const picture = await readPicture(file, name);
    const layer = await layerFrom(picture, looksLikeTile(picture) ? { tile: 'both' } : { fill: true }, save);
    return coloursFrom(completeBars({ name: name.replace(/\.[^.]+$/, ''), layers: [layer] })!, picture.colors);
}
const looksLikeTile = ({ w, h }: Picture) => w <= 512 && h <= 512;

/** Colours for a picture: the bars take its middle tone, made dark or light enough for words. */
export function coloursFrom(theme: BarTheme, colors: Rgba[]): BarTheme {
    if (!colors.length) return theme;
    const middle = colors[Math.floor(colors.length / 2)];
    const bright = (middle.r * 2 + middle.g * 5 + middle.b) / 8;
    const color = bright > 165 ? mixRgb(middle, { r: 255, g: 255, b: 255, a: 1 }, 0.55) : mixRgb(middle, BLACK, 0.55);
    const vivid = [...colors].sort((a, b) => spread(b) - spread(a))[0];
    return legible(completeBars({ ...theme, color: hex(color), text: undefined, icons: undefined, accent: hex(vivid), veil: 0.2 }, theme.id)!, colors);
}
const spread = ({ r, g, b }: Rgba) => Math.max(r, g, b) - Math.min(r, g, b);

/** The colours of a theme's pictures, read again (to say how well its words read). */
export async function themeColors(theme: BarTheme): Promise<Rgba[]> {
    const found: Rgba[] = [];
    for (const layer of theme.layers) {
        try {
            if (layer.tile === 'none' && !layer.fill && layer.w * layer.scale <= 700) continue;
            found.push(...(await readPicture(await (await fetch(layer.still ?? layer.src)).blob(), layer.src)).colors);
        } catch { /* a picture that is gone */ }
    }
    return found;
}

/** A theme as a file to share, its pictures inside. */
export async function barsForFile(theme: BarTheme) {
    const inside = async (src: string) => (src.startsWith('data:') ? src : dataUrl(await (await fetch(src)).blob()));
    const { id, ...rest } = theme;
    const layers = await Promise.all(theme.layers.map(async layer => ({ ...layer, src: await inside(layer.src), ...(layer.still ? { still: await inside(layer.still) } : {}) })));
    return { pocketTavern: 'bars', version: 1, theme: { ...rest, layers } };
}

/** The pictures inside a shared theme are saved like any other; nothing in it may name a file. */
export async function barsFromData(data: unknown, save: Save): Promise<BarTheme> {
    const raw = record(record(data).theme);
    if (record(data).pocketTavern !== 'bars' || !Object.keys(raw).length) throw new BarFileError("This file can't be opened. It should be a Firefox theme, a picture or a bar theme.");
    const layers: Partial<BarLayer>[] = [];
    for (const one of list(raw.layers).slice(0, 6).map(record) as Partial<BarLayer>[]) {
        if (typeof one.src !== 'string' || !one.src.startsWith('data:image/')) continue;
        const picture = await readPicture(await blobFrom(one.src));
        layers.push({ ...one, still: undefined, ...await layerFrom(picture, { align: one.align, tile: one.tile, fill: one.fill, scale: one.scale, y: one.y }, save), w: one.w ?? picture.w, h: one.h ?? picture.h });
    }
    return completeBars({ ...raw, id: undefined, layers })!;
}
const blobFrom = (data: string) => {
    const [head, body] = [data.slice(5, data.indexOf(',')), data.slice(data.indexOf(',') + 1)];
    const text = /;base64/.test(head) ? atob(body) : decodeURIComponent(body);
    const bytes = /;base64/.test(head) ? Uint8Array.from(text, letter => letter.charCodeAt(0)) : new TextEncoder().encode(text);
    return new Blob([bytes], { type: head.split(';')[0] });
};

/** Any file someone picks. */
export async function barsFromFile(file: File, save: Save): Promise<BarTheme> {
    if (file.size > FILE_MAX) throw new BarFileError('This file is too large.');
    const buffer = await file.arrayBuffer();
    const head = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
    if (head[0] === 0x50 && head[1] === 0x4b) return barsFromFirefox(buffer, save);
    if (file.type.startsWith('image/') || typeOf(file.name)) return barsFromPicture(file, file.name, save);
    let data: unknown;
    try {
        data = JSON.parse(new TextDecoder().decode(buffer));
    } catch {
        throw new BarFileError("This file can't be opened. It should be a Firefox theme, a picture or a bar theme.");
    }
    return barsFromData(data, save);
}
