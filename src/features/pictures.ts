// Sharp pictures and animated (GIF) character pictures (Settings → Pocket Tavern → Sharp pictures, Animated pictures):
// avatars are shown from the full picture scaled to their size instead of SillyTavern's small thumbnail, and a
// character can have an animated picture, kept beside its card. Every callback handed to the browser goes through
// safe() (AGENTS.md → Rules, 10).
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { dropMovingPictures, movingOriginal, movingPicture, movingPictureNow } from './moving-pictures.ts';
import { forgetLoaded } from '../ui/avatar.ts';
import { CHARACTER_CARD_PICTURES, CHARACTER_LIST, CHAT, FAVORITES_ROW } from '../st/selectors.ts';

import type { AppDeps } from '../core/deps.ts';
const LOG = '[Pocket Tavern]';
const SOURCE = 'pictures';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context' | 'isShown' | 'settings' | 'shell'> = null!;

export function setupPictures(supplied: typeof deps) {
    deps = supplied;
}

/**
 * SillyTavern shows 96×144 thumbnails everywhere; on a phone a grid card needs
 * about four times that. Pictures on screen are replaced by the original image,
 * scaled down in the browser to exactly the size the screen needs (so memory
 * stays low), and characters can have an animated GIF/WebP picture.
 */
const GIF_KEY = 'pt_animated_avatar';
const pictures = {
    observer: null as MutationObserver | null,
    seen: null as IntersectionObserver | null,
    /** Sharp pictures by file and size; the loaded <img> is kept, so putting it in again shows it in the same frame. */
    cache: new Map<string, HTMLImageElement>(),
    pending: new Map<string, Promise<string>>(),
    queue: [] as (() => Promise<void>)[],
    running: 0,
    timer: 0,
    // Pictures the on-screen watcher reported as (nearly) on screen.
    near: new Set<HTMLImageElement>(),
    // New sources waiting to be put in, all in one frame.
    swaps: new Map<HTMLImageElement, string>(),
    swapFrame: 0,
    swapTimer: 0,
    // Elements added since the last frame, scanned together.
    added: new Set<Element>(),
    addedFrame: 0,
    // The sharpest picture made of each file so far ("avatar|Aria.png" → url and width).
    last: new Map<string, { url: string; width: number }>(),
    // Animated picture links that failed to load (the file was deleted, or the
    // card came from someone else's SillyTavern), and characters whose sharp
    // picture failed. Those show SillyTavern's thumbnail instead.
    broken: new Set<string>(),
    noSharp: new Set<string>(),
    // The size a Characters card's picture was last made at, and the start-up preparation's timer and idle callback.
    gridWidth: 0,
    // Ends waiting for a new picture to be saved.
    waiting: new Set<() => void>(),
    // When a list last scrolled (picture swaps wait for it to rest).
    lastScroll: 0,
    prewarmTimer: 0,
    prewarmIdle: 0,
};

/** Which picture SillyTavern's thumbnail URL asks for: a character's ('avatar') or a persona's, and its file. */
type ThumbInfo = { type: string; file: string };

const PICTURE_CACHE_LIMIT = 160;
/** SillyTavern cuts every thumbnail to 2:3 around the middle of the picture (its `thumbnails.dimensions`). */
const THUMB_RATIO = 2 / 3;

const fileKey = (info: ThumbInfo) => `${info.type}|${info.file}`;
const isGridCard = (img: Element) => !!img.closest(CHARACTER_LIST) && document.body.classList.contains('charListGrid');

/** Puts a loaded picture in so that it is there in the very next frame. */
function putIn(img: HTMLImageElement, url: string) {
    img.loading = 'eager';
    img.decoding = 'sync';
    if (img.getAttribute('src') !== url) img.setAttribute('src', url);
}

/**
 * SillyTavern redraws its lists from scratch, with thumbnails, and Pocket Tavern's pages start with them too. When a
 * better picture of the same file is there already, wherever it was shown, it goes straight in (this runs before the page
 * is drawn), so nothing changes in front of your eyes.
 * @returns whether that is all there is to do; if not, a larger or a moving one may follow
 */
function restoreKnownPicture(img: HTMLImageElement) {
    const src = img.getAttribute('src') ?? '';
    const info = thumbInfo(src);
    if (!info) return false;
    const animated = animatedPictureFor(info);
    const moving = animated ? movingPictureNow(animated, 0) : null;
    const url = moving ?? (deps.settings().sharpPictures ? pictures.last.get(fileKey(info))?.url : null);
    if (!url) return false;
    img.dataset.ptThumb = src;
    putIn(img, url);
    return !!img.closest(CHAT) && (!animated || !!moving);
}

/**
 * Puts in new picture sources together, so the page restyles once and a list
 * turns sharp in one go instead of picture by picture. Pictures made within
 * about 100 ms of each other go in on the same frame. While a list is being
 * scrolled they wait until it rests: each new source makes SillyTavern's own
 * `:has(…)` rules on its top bar restyle that whole bar, which would
 * cost a frame in the middle of the scroll.
 */
const SCROLL_REST = 150;

function swapPicture(img: HTMLImageElement, url: string) {
    if (!deps.active()) return;
    pictures.swaps.set(img, url);
    if (pictures.swapFrame || pictures.swapTimer) return;
    armSwap(100);
}

function armSwap(delay: number) {
    pictures.swapTimer = window.setTimeout(safe(SOURCE, () => {
        pictures.swapTimer = 0;
        const sinceScroll = performance.now() - pictures.lastScroll;
        if (sinceScroll < SCROLL_REST) {
            armSwap(SCROLL_REST - sinceScroll);
            return;
        }
        pictures.swapFrame = requestAnimationFrame(safe(SOURCE, () => {
            pictures.swapFrame = 0;
            const swaps = [...pictures.swaps];
            pictures.swaps.clear();
            if (!deps.active()) return;
            for (const [image, src] of swaps) {
                if (image.isConnected && image.dataset.ptThumb) putIn(image, src);
            }
        }));
    }), delay);
}

function thumbInfo(src: string): ThumbInfo | null {
    try {
        const url = new URL(src, location.href);
        if (!url.pathname.endsWith('/thumbnail')) return null;
        const type = url.searchParams.get('type');
        const file = url.searchParams.get('file');
        if (!file || !(['avatar', 'persona'] as (string | null)[]).includes(type)) return null;
        return { type: type as string, file };
    } catch {
        return null;
    }
}

const animatedIndex = { ref: null as StCharacter[] | null, len: -1, map: new Map<string, string>() };

/** The animated picture of a character, when there is one and Animated pictures is on. */
function animatedPictureFor({ type, file }: ThumbInfo) {
    if (type !== 'avatar' || !deps.settings().animatedPictures) return null;
    const characters = deps.context().characters ?? [];
    if (animatedIndex.ref !== characters || animatedIndex.len !== characters.length) {
        animatedIndex.ref = characters;
        animatedIndex.len = characters.length;
        animatedIndex.map.clear();
        for (const item of characters) {
            const url = item?.data?.extensions?.[GIF_KEY];
            if (item?.avatar && typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) {
                animatedIndex.map.set(item.avatar, url);
            }
        }
    }
    const url = animatedIndex.map.get(file);
    return url && !pictures.broken.has(url) ? url : null;
}

function unwatchPicture(img: HTMLImageElement) {
    pictures.seen?.unobserve(img);
    pictures.near.delete(img);
    delete img.dataset.ptWatched;
}

function fullPictureUrl({ type, file }: ThumbInfo) {
    return type === 'persona' ? `/User Avatars/${encodeURIComponent(file)}` : `/characters/${encodeURIComponent(file)}`;
}

/** The original picture behind one of SillyTavern's thumbnails (the animated one, if there is one); any other address comes back as it is. */
export function fullPicture(src: string | undefined) {
    const info = src ? thumbInfo(src) : null;
    return info ? animatedPictureFor(info) ?? fullPictureUrl(info) : src;
}

/** A character's picture at its full size, from its file. */
export const characterPicture = (file: string) => animatedPictureFor({ type: 'avatar', file }) ?? fullPictureUrl({ type: 'avatar', file });

/** The width and height written at the start of a PNG (every character card is one), without decoding it. */
async function pngSize(blob: Blob) {
    const view = new DataView(await blob.slice(0, 24).arrayBuffer());
    return view.byteLength === 24 && view.getUint32(0) === 0x89504e47 ? { width: view.getUint32(16), height: view.getUint32(20) } : null;
}

/**
 * The original picture `width` pixels wide, as an object URL (made once per size, the longest unused dropped). It is cut to the
 * same shape as SillyTavern's thumbnail: made from the whole picture it was cropped differently in its frame, and seemed to
 * jump or zoom each time it took the thumbnail's place.
 */
function sharpPicture(info: ThumbInfo, width: number): Promise<string> {
    const key = `${fileKey(info)}|${width}`;
    const hit = pictures.cache.get(key);
    if (hit) {
        pictures.cache.delete(key);
        pictures.cache.set(key, hit);
        return Promise.resolve(hit.src);
    }
    if (pictures.pending.has(key)) return pictures.pending.get(key)!;
    const job = new Promise<string>((resolve, reject) => {
        pictures.queue.push(async () => {
            if (!deps.active() || !deps.settings().sharpPictures) {
                pictures.pending.delete(key);
                reject(new Error('cancelled'));
                return;
            }
            let bitmap: ImageBitmap | null = null;
            try {
                const response = await fetch(fullPictureUrl(info));
                if (!response.ok) throw new Error(String(response.status));
                const blob = await response.blob();
                if (!deps.active() || !deps.settings().sharpPictures) throw new Error('cancelled');
                const height = width / THUMB_RATIO;
                const size = await pngSize(blob);
                // Decoded straight at the size needed (the browser does it off the main thread); browsers without
                // the option decode at full size and the canvas below scales it down.
                const fill = size ? Math.max(width / size.width, height / size.height) : 1;
                try {
                    bitmap = fill < 1 ? await createImageBitmap(blob, { resizeWidth: Math.ceil(size!.width * fill), resizeHeight: Math.ceil(size!.height * fill), resizeQuality: 'high' }) : await createImageBitmap(blob);
                } catch {
                    bitmap = await createImageBitmap(blob);
                }
                const cutW = Math.min(bitmap.width, bitmap.height * THUMB_RATIO);
                const cutH = Math.min(bitmap.height, bitmap.width / THUMB_RATIO);
                const scale = Math.min(1, width / cutW);
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(cutW * scale);
                canvas.height = Math.round(cutH * scale);
                const context = canvas.getContext('2d');
                if (!context) throw new Error('no 2d context');
                context.imageSmoothingQuality = 'high';
                context.drawImage(bitmap, (bitmap.width - cutW) / 2, (bitmap.height - cutH) / 2, cutW, cutH, 0, 0, canvas.width, canvas.height);
                const out = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/webp', 0.92));
                if (!out || !deps.active() || !deps.settings().sharpPictures) throw new Error('cancelled');
                const image = new Image();
                image.src = URL.createObjectURL(out);
                // Decoded now, off the main thread, so putting it in never holds up a frame.
                await image.decode().catch(() => {});
                pictures.cache.set(key, image);
                if ((pictures.last.get(fileKey(info))?.width ?? 0) < width) pictures.last.set(fileKey(info), { url: image.src, width });
                while (pictures.cache.size > PICTURE_CACHE_LIMIT) dropSharp(pictures.cache.keys().next().value!);
                resolve(image.src);
            } catch (error) {
                reject(error);
            } finally {
                bitmap?.close?.();
                pictures.pending.delete(key);
            }
        });
        pumpPictures();
    });
    pictures.pending.set(key, job);
    return job;
}

/** One sharp picture less; nothing is offered it any more. */
function dropSharp(key: string) {
    const image = pictures.cache.get(key);
    if (!image) return;
    pictures.cache.delete(key);
    const file = key.slice(0, key.lastIndexOf('|'));
    if (pictures.last.get(file)?.url === image.src) pictures.last.delete(file);
    URL.revokeObjectURL(image.src);
}

function pumpPictures() {
    const limit = document.documentElement.classList.contains('pt-phone') ? 2 : 3;
    while (pictures.running < limit && pictures.queue.length) {
        const task = pictures.queue.shift()!;
        pictures.running++;
        task().finally(() => {
            pictures.running--;
            pumpPictures();
        });
    }
}

/** Picks the best picture for one <img>. */
function upgradePicture(img: HTMLImageElement) {
    if (!deps.active()) return;
    const current = img.getAttribute('src') ?? '';
    // SillyTavern sometimes sets the thumbnail again; remember what it asked for.
    const info = thumbInfo(current) ?? (img.dataset.ptThumb ? thumbInfo(img.dataset.ptThumb) : null);
    if (!info) {
        unwatchPicture(img);
        return;
    }
    if (thumbInfo(current)) img.dataset.ptThumb = current;
    const animated = animatedPictureFor(info);
    if (animated) {
        const shown = (img.getBoundingClientRect().width || img.clientWidth) * (window.devicePixelRatio || 1);
        if (!shown) return;
        // A plain copy for the small round pictures, a larger one for cards.
        movingPicture(animated, shown <= 200 ? 200 : 480, THUMB_RATIO).then(url => {
            if (animatedPictureFor(info) === animated) swapPicture(img, url);
        }).catch(() => {
            // The file is gone, or the card came from someone else's SillyTavern: the still picture.
            pictures.broken.add(animated);
            upgradePicture(img);
        });
        unwatchPicture(img);
        return;
    }
    if (!deps.settings().sharpPictures) {
        if (img.dataset.ptThumb && current !== img.dataset.ptThumb) img.setAttribute('src', img.dataset.ptThumb);
        unwatchPicture(img);
        return;
    }
    const dpr = window.devicePixelRatio || 1;
    // Chat avatars are ~36-40px; on <= 2.65x screens SillyTavern's 96px thumbnail is already sharp,
    // so unwatch and skip getBoundingClientRect() completely to avoid IntersectionObserver + layout work during scrolling.
    if (dpr <= 2.65 && img.closest(CHAT)) {
        unwatchPicture(img);
        return;
    }
    const shown = img.getBoundingClientRect().width || img.clientWidth;
    if (!shown) return;
    const needed = shown * dpr;
    // The thumbnail is 96 pixels wide; only bigger pictures need the original.
    if (needed <= 104 || pictures.noSharp.has(info.file)) {
        unwatchPicture(img);
        return;
    }
    const width = needed <= 200 ? 200 : needed <= 400 ? 400 : 640;
    if (isGridCard(img)) pictures.gridWidth = width;
    sharpPicture(info, width).then(url => {
        if (img.getAttribute('src') !== url) swapPicture(img, url);
        unwatchPicture(img);
    }).catch(() => {});
}

/**
 * One of Pocket Tavern's pictures failed to load. Put SillyTavern's thumbnail
 * back before SillyTavern sees the error, which would swap the picture for its
 * crossed-out "missing picture" icon until the chat is reopened.
 */
function onPictureError(event: Event) {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.ptThumb) return;
    const src = img.getAttribute('src') ?? '';
    const info = thumbInfo(img.dataset.ptThumb);
    if (!src || !info || src === img.dataset.ptThumb) return;
    event.stopImmediatePropagation();
    const moving = movingOriginal(src);
    if (moving) pictures.broken.add(moving);
    else if (src.startsWith('blob:')) pictures.noSharp.add(info.file);
    else pictures.broken.add(src);
    for (const [key, image] of [...pictures.cache]) if (image.src === src) dropSharp(key);
    img.setAttribute('src', img.dataset.ptThumb);
}

function watchPicture(img: HTMLImageElement) {
    if (!img.dataset.ptWatched) {
        img.dataset.ptWatched = '1';
        pictures.seen?.observe(img);
    }
}

/**
 * Backup for the on-screen watcher: throttled so scrolling never churns timers,
 * and skipped completely when no un-upgraded pictures are near the viewport.
 */
function scheduleVisibleCheck(event?: Event) {
    pictures.lastScroll = performance.now();
    if (!pictures.near.size || pictures.timer) return;
    // Text boxes scroll while you type; they never hold pictures.
    if (event?.target instanceof HTMLTextAreaElement || event?.target instanceof HTMLInputElement) return;
    pictures.timer = window.setTimeout(safe(SOURCE, () => {
        pictures.timer = 0;
        if (!deps.active() || !(deps.settings().sharpPictures || deps.settings().animatedPictures)) return;
        for (const img of [...pictures.near]) {
            if (!img.isConnected) {
                pictures.near.delete(img);
                continue;
            }
            if (thumbInfo(img.getAttribute('src') ?? '') || (img.dataset.ptThumb && img.getAttribute('src') === img.dataset.ptThumb)) upgradePicture(img);
        }
    }), 180);
}

/** Cards prepared while Characters is closed: the first screen of the grid and the rows just below it. */
const PREWARM_CARDS = 24;

/** The size a grid card's picture needs, before the grid has ever been on screen (3 columns on a phone). */
function gridPictureWidth() {
    if (pictures.gridWidth) return pictures.gridWidth;
    const phone = document.documentElement.classList.contains('pt-phone');
    const needed = (phone ? window.innerWidth / 3 : 140) * (window.devicePixelRatio || 1);
    return needed <= 104 ? 0 : needed <= 200 ? 200 : needed <= 400 ? 400 : 640;
}

/**
 * While Characters is closed, the first cards of its grid get their sharp pictures in idle time and wear them
 * already, so opening Characters shows them sharp at once instead of turning sharp one by one (no work, and no
 * change on screen, as you tap). Skipped when the browser asks to save data.
 */
function prewarmGrid() {
    pictures.prewarmIdle = 0;
    if (!deps.active() || !deps.settings().sharpPictures || navigator.connection?.saveData) return;
    const list = document.querySelector(CHARACTER_LIST);
    // Open (or gone): the on-screen watcher does it.
    if (!list || list.getClientRects().length || !document.body.classList.contains('charListGrid')) return;
    const width = gridPictureWidth();
    if (!width) return;
    for (const img of [...document.querySelectorAll(CHARACTER_CARD_PICTURES)].slice(0, PREWARM_CARDS)) {
        const info = thumbInfo(img.getAttribute('src') ?? '');
        if (!info || pictures.noSharp.has(info.file)) continue;
        if (animatedPictureFor(info)) continue;
        sharpPicture(info, width).then((url: string) => {
            if (!img.isConnected || !thumbInfo(img.getAttribute('src') ?? '') || img.getClientRects().length) return;
            img.dataset.ptThumb = img.getAttribute('src')!;
            putIn(img, url);
        }).catch(() => {});
    }
}

function schedulePrewarm() {
    if (pictures.prewarmTimer || pictures.prewarmIdle) return;
    pictures.prewarmTimer = window.setTimeout(safe(SOURCE, () => {
        pictures.prewarmTimer = 0;
        const run = safe(SOURCE, prewarmGrid);
        if (typeof window.requestIdleCallback === 'function') pictures.prewarmIdle = window.requestIdleCallback(run, { timeout: 3000 });
        else run();
    }), 1500);
}

function cancelPrewarm() {
    window.clearTimeout(pictures.prewarmTimer);
    pictures.prewarmTimer = 0;
    if (pictures.prewarmIdle) window.cancelIdleCallback?.(pictures.prewarmIdle);
    pictures.prewarmIdle = 0;
}

function scanPictures(root: Document | Element = document) {
    if (!deps.active()) return;
    const dpr = window.devicePixelRatio || 1;
    const images = (root as Element).matches?.('img') ? [root as HTMLImageElement] : root.querySelectorAll?.('img') ?? [];
    for (const img of images) {
        const src = img.getAttribute('src') ?? '';
        const info = thumbInfo(src);
        if (info) {
            if (restoreKnownPicture(img)) continue;
            // Fast path: 40px chat avatars without an animated replacement need no IntersectionObserver at <= 2.65x DPR.
            if (dpr <= 2.65 && img.closest(CHAT) && !animatedPictureFor(info)) continue;
            watchPicture(img);
        } else if (img.dataset.ptThumb) {
            watchPicture(img);
        }
    }
}

export function syncPictures() {
    const want = deps.active() && (deps.settings().sharpPictures || deps.settings().animatedPictures);
    if (!want) {
        pictures.observer?.disconnect();
        pictures.seen?.disconnect();
        document.removeEventListener('scroll', guarded.scroll, { capture: true });
        document.removeEventListener('error', guarded.error, { capture: true });
        pictures.observer = null;
        pictures.seen = null;
        if (!deps.active()) for (const stop of [...pictures.waiting]) stop();
        cancelPrewarm();
        pictures.gridWidth = 0;
        window.clearTimeout(pictures.timer);
        pictures.timer = 0;
        window.clearTimeout(pictures.swapTimer);
        pictures.swapTimer = 0;
        cancelAnimationFrame(pictures.swapFrame);
        pictures.swapFrame = 0;
        cancelAnimationFrame(pictures.addedFrame);
        pictures.addedFrame = 0;
        pictures.queue.length = 0;
        pictures.added.clear();
        pictures.near.clear();
        pictures.swaps.clear();
        // Put SillyTavern's own thumbnails back.
        for (const img of document.querySelectorAll('img[data-pt-thumb]')) {
            img.setAttribute('src', img.dataset.ptThumb!);
            delete img.dataset.ptThumb;
            delete img.dataset.ptWatched;
        }
        document.querySelectorAll('img[data-pt-watched]').forEach(img => delete img.dataset.ptWatched);
        for (const key of [...pictures.cache.keys()]) dropSharp(key);
        dropMovingPictures();
        return;
    }
    if (!deps.settings().sharpPictures && pictures.cache.size) {
        pictures.queue.length = 0;
        for (const img of document.querySelectorAll('img[data-pt-thumb]')) {
            const src = img.getAttribute('src') ?? '';
            if (src.startsWith('blob:') && !movingOriginal(src)) img.setAttribute('src', img.dataset.ptThumb!);
        }
        for (const key of [...pictures.cache.keys()]) dropSharp(key);
    }
    if (!deps.settings().animatedPictures) {
        for (const img of document.querySelectorAll('img[data-pt-thumb]')) {
            if (movingOriginal(img.getAttribute('src') ?? '')) img.setAttribute('src', img.dataset.ptThumb!);
        }
        dropMovingPictures();
    }
    if (!pictures.seen) {
        // Only pictures that are (nearly) on screen are upgraded, so long lists stay light.
        pictures.seen = new IntersectionObserver(safe(SOURCE, entries => {
            for (const entry of entries) {
                if (entry.isIntersecting) {
                    pictures.near.add(entry.target as HTMLImageElement);
                    upgradePicture(entry.target as HTMLImageElement);
                } else pictures.near.delete(entry.target as HTMLImageElement);
            }
        }), { rootMargin: '300px' });
    }
    if (!pictures.observer) {
        pictures.observer = new MutationObserver(safe(SOURCE, records => {
            for (const record of records) {
                if (record.type === 'attributes') {
                    const img = record.target as HTMLImageElement;
                    // SillyTavern put a thumbnail back (re-render): upgrade again.
                    if (thumbInfo(img.getAttribute('src') ?? '')) {
                        img.dataset.ptThumb = img.getAttribute('src')!;
                        if (restoreKnownPicture(img)) continue;
                        if (img.dataset.ptWatched) {
                            pictures.seen?.unobserve(img);
                            pictures.seen?.observe(img);
                        } else watchPicture(img);
                    }
                    continue;
                }
                if (record.target instanceof Element && (record.target as Element).closest('.mes_text')) continue;
                for (const node of record.addedNodes as NodeListOf<Element>) {
                    if (node.nodeType === 1 && (node.tagName === 'IMG' || node.childElementCount > 0)) pictures.added.add(node);
                }
            }
            // Added nodes are scanned once per frame (a streaming reply adds some on every token),
            // still before the frame is drawn, so a known picture never flashes its thumbnail.
            if (pictures.added.size && !pictures.addedFrame) {
                pictures.addedFrame = requestAnimationFrame(safe(SOURCE, () => {
                    pictures.addedFrame = 0;
                    const nodes = [...pictures.added];
                    pictures.added.clear();
                    let characters = false;
                    for (const node of nodes) {
                        if (!node.isConnected) continue;
                        scanPictures(node);
                        if (!characters && node.closest(CHARACTER_LIST)) characters = true;
                    }
                    // SillyTavern drew the character list again (start-up, a filter, a new character).
                    if (characters) schedulePrewarm();
                }));
            }
        }));
        pictures.observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
        document.addEventListener('scroll', guarded.scroll, { capture: true, passive: true });
        document.addEventListener('error', guarded.error, { capture: true });
    }
    // Pictures already on the page, and a refresh after the animated picture changed.
    for (const img of document.querySelectorAll('img[data-pt-watched]')) {
        pictures.seen.unobserve(img);
        pictures.seen.observe(img);
    }
    scanPictures();
    schedulePrewarm();
}

/** Re-check every picture of one character (after its animated picture changed). */
function refreshPicturesFor(file: string) {
    animatedIndex.len = -1;
    for (const img of document.querySelectorAll('img')) {
        const info = thumbInfo(img.getAttribute('src') ?? '') ?? (img.dataset.ptThumb ? thumbInfo(img.dataset.ptThumb) : null);
        if (info?.file !== file) continue;
        if (!animatedPictureFor(info) && img.dataset.ptThumb) img.setAttribute('src', img.dataset.ptThumb);
        upgradePicture(img);
    }
    deps.shell()?.update();
}

function fileToBase64(file: Blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

async function setAnimatedPicture(characterId: number, url: string) {
    const context = deps.context();
    const character = context.characters?.[characterId];
    if (!character) return;
    await context.writeExtensionField?.(characterId, GIF_KEY, url ?? '');
    character.data = character.data ?? {};
    character.data.extensions = character.data.extensions ?? {};
    character.data.extensions[GIF_KEY] = url ?? '';
    refreshPicturesFor(character.avatar);
}

/** True for a GIF, an animated WebP or an animated PNG (looks at the file's own bytes). */
async function isAnimatedImage(file: Blob) {
    const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
    const text = (start: number, length: number) => String.fromCharCode(...head.subarray(start, start + length));
    if (text(0, 4) === 'GIF8') return true;
    // WebP: RIFF....WEBP with an animation chunk.
    if (text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP') {
        for (let i = 12; i < head.length - 4; i++) {
            if (head[i] === 0x41 && text(i, 4) === 'ANIM') return true;
        }
        return false;
    }
    // PNG: an "acTL" chunk before the image data means APNG.
    if (head[0] === 0x89 && text(1, 3) === 'PNG') {
        for (let i = 8; i < head.length - 4; i++) {
            if (head[i] === 0x61 && text(i, 4) === 'acTL') return true;
            if (head[i] === 0x49 && text(i, 4) === 'IDAT') return false;
        }
    }
    return false;
}

async function uploadAnimatedFile(file: File, baseName: string | undefined) {
    const extension = (file.type.split('/')[1] ?? 'gif').replace('apng', 'png').replace(/[^a-z0-9]/gi, '') || 'gif';
    const safeName = `pt-${String(baseName || 'character').replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]+/gi, '_')}-${Date.now()}.${extension}`;
    const response = await fetch('/api/files/upload', {
        method: 'POST',
        headers: deps.context().getRequestHeaders(),
        body: JSON.stringify({ name: safeName, data: await fileToBase64(file) }),
    });
    if (!response.ok) throw new Error(String(response.status));
    const { path } = await response.json();
    return `/${String(path).replace(/^\/+/, '')}`;
}

/** A picture waiting for its new character to be created. */
let pendingAnimated: { url: string; avatars: Set<string>; at: number; } | null = null;

function invalidateAvatarCache(avatar: string) {
    if (!avatar) return;
    pictures.noSharp.delete(avatar);
    for (const key of [...pictures.cache.keys()]) if (key.startsWith(`avatar|${avatar}|`)) dropSharp(key);
    forgetLoaded(src => thumbInfo(src)?.file === avatar);
}

/** SillyTavern saved this character, after you placed its new picture. False when you did not, for ten minutes. */
function savedCharacter(avatar: string): Promise<boolean> {
    const { eventSource, eventTypes } = deps.context();
    return new Promise(resolve => {
        const done = (saved: boolean) => {
            window.clearTimeout(timer);
            pictures.waiting.delete(stop);
            eventSource.removeListener(eventTypes.CHARACTER_EDITED, onSaved);
            resolve(saved);
        };
        const stop = () => done(false);
        const onSaved = safe(SOURCE, (event?: { detail?: { character?: StCharacter } }) => {
            if (event?.detail?.character?.avatar === avatar) done(true);
        });
        const timer = window.setTimeout(safe(SOURCE, () => done(false)), 10 * 60 * 1000);
        pictures.waiting.add(stop);
        eventSource.on(eventTypes.CHARACTER_EDITED, onSaved);
    });
}

/** Counts picks: only the last picture picked counts. */
let picked = 0;

/**
 * SillyTavern's own picture picker (tap the character's picture). If the file is animated, Pocket Tavern keeps the moving
 * version next to the still card picture SillyTavern saves; a still picture replaces any earlier animation. Both wait until
 * SillyTavern has saved the still one: before that you are still placing it, or change your mind.
 */
export async function onAvatarPicked(event: Event) {
    if (!deps.active() || (event.target as HTMLInputElement | null)?.id !== 'add_avatar_button') return;
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const pick = ++picked;
    const context = deps.context();
    const creating = deps.isShown(document.getElementById('name_div'));
    // Resolve the character currently shown in #form_create (works even when editing a card without opening its chat!).
    const shownAvatar = document.getElementById<HTMLInputElement>('avatar_url_pole')?.value || '';
    const character = creating
        ? null
        : ((shownAvatar && (context.characters ?? []).find(c => c?.avatar === shownAvatar))
            || (context.characterId !== undefined ? context.characters?.[context.characterId as number] : null));
    const saved = character ? savedCharacter(character.avatar) : null;
    if (character) {
        const { avatar } = character;
        const refresh = safe(SOURCE, () => {
            if (!deps.active()) return;
            invalidateAvatarCache(avatar);
            refreshPicturesFor(avatar);
        });
        // SillyTavern reads the new picture again right after it saved it.
        void saved!.then(yes => { if (yes) window.setTimeout(refresh, 700); });
    }
    if (!deps.settings().animatedPictures) return;
    const animated = await isAnimatedImage(file).catch(() => false);
    if (pick !== picked) return;
    pendingAnimated = null;
    if (animated && file.size > 15 * 1024 * 1024) {
        globalThis.toastr?.warning(t('That picture is too big to animate (over 15 MB); the still picture is used.'));
        return;
    }
    const upload = (name: string | undefined) => uploadAnimatedFile(file, name).catch((error: unknown) => {
        console.warn(LOG, 'Animated picture upload failed', error);
        globalThis.toastr?.error(t('Could not save the animated picture; the still picture is used.'));
        return null;
    });
    if (!character) {
        if (!animated) return;
        const avatars = new Set((context.characters ?? []).map(item => item.avatar));
        const url = await upload(document.getElementById<HTMLInputElement>('character_name_pole')?.value);
        if (url && pick === picked) pendingAnimated = { url, avatars, at: Date.now() };
        return;
    }
    const { avatar, name } = character;
    // A still picture replaces the old animation.
    if (!animated && !animatedIndexed(avatar)) return;
    if (!await saved || !deps.active()) return;
    const url = animated ? await upload(avatar) : '';
    if (url === null) return;
    const index = (deps.context().characters ?? []).findIndex(item => item.avatar === avatar);
    if (index === -1) return;
    try {
        await setAnimatedPicture(index, url);
        if (url) globalThis.toastr?.success(t('Animated picture set for {name}.', { name }));
    } catch (error) {
        console.warn(LOG, 'Animated picture save failed', error);
    }
}

/** Whether the card has an animated picture, even one that does not load. */
const animatedIndexed = (avatar: string) => !!deps.context().characters?.find(item => item.avatar === avatar)?.data?.extensions?.[GIF_KEY];

/** After a new character is created, give it the animated picture it was created with. */
export function applyPendingAnimated() {
    if (!pendingAnimated) return;
    if (Date.now() - pendingAnimated.at > 10 * 60 * 1000) {
        pendingAnimated = null;
        return;
    }
    const characters = deps.context().characters ?? [];
    const created = characters.find(item => !pendingAnimated!.avatars.has(item.avatar));
    if (!created) return;
    const { url } = pendingAnimated;
    const avatar = created.avatar;
    pendingAnimated = null;
    setTimeout(safe(SOURCE, () => {
        const idx = (deps.context().characters ?? []).findIndex(item => item.avatar === avatar);
        if (idx !== -1) setAnimatedPicture(idx, url).catch(() => {});
    }), 1500);
}

/** The document's scroll and error listeners, wrapped once so the same function can be removed again. */
const guarded = { scroll: safe(SOURCE, scheduleVisibleCheck), error: safe(SOURCE, onPictureError) };
