// Animated character pictures at the size they are shown (Settings → Pocket Tavern → Animated pictures). A GIF of
// 800×1200 and 15 MB in a 40px circle has every frame decoded at full size, over and over, and stutters on a phone. A small
// copy is made of it once, as an animated WebP cut to the same shape as SillyTavern's still thumbnail, and kept on this
// device. Where the browser cannot make one (Safari, or a plain http address), the original plays.
import { safe } from '../core/lifecycle.ts';

const SOURCE = 'moving pictures';
const DATABASE = 'pt-moving-pictures';
const STORE = 'copies';
/** Copies kept on this device; the longest unused go first. */
const KEPT = 40;
const MOST_FRAMES = 400;

const ready = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<string>>();
/** One at a time: each takes a phone a second or two of work in the background. */
let line: Promise<unknown> = Promise.resolve();

type Copy = { key: string; blob: Blob; used: number };
let database: Promise<IDBDatabase | null> | null = null;

const openDatabase = () => database ??= new Promise(resolve => {
    try {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => { request.result.createObjectStore(STORE, { keyPath: 'key' }); };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
    } catch {
        // No storage here (a private window): copies last for this visit.
        resolve(null);
    }
});

const answer = <T>(request: IDBRequest<T>) => new Promise<T | null>(resolve => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
});

async function savedCopy(key: string) {
    const store = (await openDatabase())?.transaction(STORE, 'readwrite').objectStore(STORE);
    if (!store) return null;
    const copy = await answer<Copy | undefined>(store.get(key));
    if (copy) store.put({ ...copy, used: Date.now() });
    return copy?.blob ?? null;
}

async function saveCopy(key: string, blob: Blob) {
    const store = (await openDatabase())?.transaction(STORE, 'readwrite').objectStore(STORE);
    if (!store) return;
    store.put({ key, blob, used: Date.now() });
    const all = await answer<Copy[]>(store.getAll());
    for (const old of (all ?? []).sort((a, b) => b.used - a.used).slice(KEPT)) store.delete(old.key);
}

const bytes = (length: number, write: (view: DataView, out: Uint8Array<ArrayBuffer>) => void) => {
    const out = new Uint8Array(length);
    write(new DataView(out.buffer), out);
    return out;
};
const chunk = (name: string, ...parts: Uint8Array<ArrayBuffer>[]) => {
    const size = parts.reduce((sum, part) => sum + part.length, 0);
    const head = bytes(8, (view, out) => {
        for (let i = 0; i < 4; i++) out[i] = name.charCodeAt(i);
        view.setUint32(4, size, true);
    });
    return [head, ...parts, ...(size % 2 ? [new Uint8Array(1)] : [])];
};
const put24 = (out: Uint8Array, at: number, value: number) => {
    out[at] = value & 255;
    out[at + 1] = (value >> 8) & 255;
    out[at + 2] = (value >> 16) & 255;
};

/** The picture data (and its transparency) of a still WebP, without the file around it. */
function pictureChunks(file: Uint8Array<ArrayBuffer>) {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const found: Uint8Array<ArrayBuffer>[] = [];
    for (let at = 12; at + 8 <= file.length;) {
        const name = String.fromCharCode(...file.subarray(at, at + 4));
        const size = view.getUint32(at + 4, true);
        const end = at + 8 + size + (size % 2);
        if (name === 'ALPH' || name === 'VP8 ' || name === 'VP8L') found.push(file.slice(at, end));
        at = end;
    }
    return found;
}

/** The moving picture, `width` wide and cut to `ratio` (width / height) around its middle; null when it cannot be made or is not needed. */
async function makeCopy(original: Blob, width: number, ratio: number): Promise<Blob | null> {
    if (typeof ImageDecoder !== 'function' || typeof OffscreenCanvas !== 'function') return null;
    const type = original.type || 'image/gif';
    if (!await ImageDecoder.isTypeSupported(type)) return null;
    const decoder = new ImageDecoder({ data: await original.arrayBuffer(), type });
    try {
        await decoder.tracks.ready;
        await decoder.completed;
        const count = decoder.tracks.selectedTrack?.frameCount ?? 0;
        if (count < 2 || count > MOST_FRAMES) return null;
        let canvas: OffscreenCanvas | null = null;
        let context: OffscreenCanvasRenderingContext2D | null = null;
        const frames: Uint8Array<ArrayBuffer>[] = [];
        for (let i = 0; i < count; i++) {
            const { image } = await decoder.decode({ frameIndex: i });
            const { displayWidth: w, displayHeight: hgt } = image;
            const cutW = Math.min(w, hgt * ratio);
            const cutH = Math.min(hgt, w / ratio);
            if (!canvas) {
                const scale = Math.min(1, width / cutW);
                canvas = new OffscreenCanvas(Math.max(1, Math.round(cutW * scale)), Math.max(1, Math.round(cutH * scale)));
                context = canvas.getContext('2d');
            }
            if (!context) return null;
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.imageSmoothingQuality = 'high';
            context.drawImage(image, (w - cutW) / 2, (hgt - cutH) / 2, cutW, cutH, 0, 0, canvas.width, canvas.height);
            // Browsers play a frame of 10 ms or less for 100 ms.
            const ms = Math.round((image.duration ?? 100000) / 1000);
            image.close();
            const still = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
            if (still.type !== 'image/webp') return null;
            const size = canvas;
            const header = bytes(16, (_view, out) => {
                put24(out, 6, size.width - 1);
                put24(out, 9, size.height - 1);
                put24(out, 12, ms <= 10 ? 100 : ms);
                // Each frame replaces the one before it.
                out[15] = 0b10;
            });
            frames.push(...chunk('ANMF', header, ...pictureChunks(new Uint8Array(await still.arrayBuffer()))));
        }
        const size = canvas!;
        const body = [
            ...chunk('VP8X', bytes(10, (_view, out) => {
                // Moves, and may be see-through.
                out[0] = 0b10010;
                put24(out, 4, size.width - 1);
                put24(out, 7, size.height - 1);
            })),
            ...chunk('ANIM', new Uint8Array(6)),
            ...frames,
        ];
        const name = new TextEncoder().encode('WEBP');
        return new Blob(chunk('RIFF', name, ...body), { type: 'image/webp' });
    } finally {
        decoder.close();
    }
}

const keyOf = (url: string, width: number) => `${url}|${width}`;

/** The picture to show for this animated file at this width, when it is loaded already: it shows in the same frame. */
export function movingPictureNow(url: string, width: number) {
    return (ready.get(keyOf(url, width)) ?? [...ready.entries()].find(([key]) => key.startsWith(`${url}|`))?.[1])?.getAttribute('src') ?? null;
}

/** The same, loaded or made first. Rejects when the file is not there. */
export function movingPicture(url: string, width: number, ratio: number): Promise<string> {
    const key = keyOf(url, width);
    const known = ready.get(key)?.getAttribute('src');
    if (known) return Promise.resolve(known);
    const running = pending.get(key);
    if (running) return running;
    const job = line.then(async () => {
        let copy = await savedCopy(key).catch(() => null);
        if (!copy) {
            const response = await fetch(url);
            if (!response.ok) throw new Error(String(response.status));
            const original = await response.blob();
            copy = await makeCopy(original, width, ratio).catch(() => null);
            if (copy) void saveCopy(key, copy).catch(() => {});
        }
        const image = new Image();
        image.src = copy ? URL.createObjectURL(copy) : url;
        // Loaded before it is put in, so the still picture stays until this one can move.
        await image.decode();
        ready.set(key, image);
        return image.getAttribute('src')!;
    }).finally(() => pending.delete(key));
    line = job.catch(() => {});
    pending.set(key, job);
    return job;
}

/** Whether this is one of the copies made here, and of which file. */
export function movingOriginal(src: string) {
    for (const [key, image] of ready) if (image.getAttribute('src') === src) return key.slice(0, key.lastIndexOf('|'));
    return null;
}

/** Forgets the copies in memory (the pictures already on screen keep theirs until they change). */
export const dropMovingPictures = safe(SOURCE, () => {
    for (const image of ready.values()) if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
    ready.clear();
});
