// SillyTavern's logo in the theme's colours (DESIGN.md → Chats → Where it lives): its red is drawn in the accent
// and its white letters in the text colour, so it sits in any theme. It is drawn once per pair of colours on a
// canvas from SillyTavern's own picture; until then (or if drawing fails) the picture shows as it is.
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';

const SOURCE = 'logo';
const PICTURE = 'img/logo.png';

/** @type {Map<string, string>} data URLs by "accent|text" */
const drawn: Map<string, string> = new Map();
let picture: Promise<HTMLImageElement> | null = null;

function loadPicture() {
    picture ??= new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => { picture = null; reject(new Error('logo')); };
        image.src = PICTURE;
    });
    return picture;
}

/** A CSS colour as [r, g, b], whatever syntax the browser resolved it to (rgb(), color(srgb …), color-mix). */
function channels(context: CanvasRenderingContext2D, color: string): number[] {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = '#000';
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b];
}

/**
 * The logo recoloured. White-ish pixels (the letters) take `text`, coloured ones (the brain and its circuits)
 * take `accent`, and the edges between blend, so anti-aliasing stays smooth.
 */
function recolour(image: HTMLImageElement, accent: string, text: string) {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    const a = channels(context, accent);
    const t = channels(context, text);
    context.clearRect(0, 0, 1, 1);
    context.drawImage(image, 0, 0);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const px = frame.data;
    for (let i = 0; i < px.length; i += 4) {
        if (!px[i + 3]) continue;
        const white = Math.min(1, Math.max(0, (Math.min(px[i], px[i + 1], px[i + 2]) - 40) / 160));
        px[i] = a[0] + (t[0] - a[0]) * white;
        px[i + 1] = a[1] + (t[1] - a[1]) * white;
        px[i + 2] = a[2] + (t[2] - a[2]) * white;
    }
    context.putImageData(frame, 0, 0);
    return canvas.toDataURL('image/png');
}

/** Colours one logo from the theme it sits in (it reads --pt-accent and --pt-text-primary where it is). */
async function paint(img: HTMLImageElement) {
    if (!img.isConnected) return;
    const style = getComputedStyle(img);
    const accent = style.getPropertyValue('--pt-accent').trim();
    const text = style.getPropertyValue('--pt-text-primary').trim();
    if (!accent || !text) return;
    // Resolve var() and color-mix() to plain colours: the browser does it for `color` and `background-color`.
    img.style.color = 'var(--pt-accent)';
    img.style.backgroundColor = 'var(--pt-text-primary)';
    const resolved = getComputedStyle(img);
    const key = `${resolved.color}|${resolved.backgroundColor}`;
    img.style.removeProperty('color');
    img.style.removeProperty('background-color');
    if (img.dataset.ptLogo === key) return;
    let url = drawn.get(key);
    if (!url) {
        const image = await loadPicture();
        const [accentColor, textColor] = key.split('|');
        url = recolour(image, accentColor, textColor);
        drawn.set(key, url);
    }
    if (!img.isConnected) return;
    img.src = url;
    img.dataset.ptLogo = key;
}

/** SillyTavern's logo as an image that takes the theme's colours once it is on the page. */
export function stLogo(className: string) {
    const img = h('img', { class: `pt-st-logo ${className ?? ''}`, src: PICTURE, alt: '' });
    requestAnimationFrame(safe(SOURCE, () => { paint(img).catch(() => {}); }));
    return img;
}

/** Recolours the logos on the page after the theme or accent changed. */
export function repaintStLogos() {
    for (const img of document.querySelectorAll<HTMLImageElement>('img.pt-st-logo')) paint(img).catch(() => {});
}
