// Avatars (DESIGN.md → Components → Avatars and pictures): 24, 32, 40 or 96px, in SillyTavern's avatar
// shape. A missing or broken picture shows the name's initial on a colour from the name.
// Styles in styles/components/avatar.css.
import { h } from '../core/dom.ts';

/** A hue from the name, so the same name always gets the same colour. */
export function nameHue(name: string) {
    let hash = 0;
    for (const char of String(name)) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
    return hash % 360;
}

/**
 * Pictures loaded before, kept so that the same one drawn again (a page opens, a list is drawn anew) is there in the same
 * frame. Otherwise the browser loads it once more, and every opening shows empty circles that fill a moment later.
 */
const loaded = new Map<string, HTMLImageElement>();
const LOADED = 300;

function keepLoaded(src: string) {
    if (loaded.has(src)) return;
    const copy = new Image();
    copy.src = src;
    loaded.set(src, copy);
    if (loaded.size > LOADED) loaded.delete(loaded.keys().next().value!);
}

/** Pictures that changed are loaded anew. */
export function forgetLoaded(gone: (src: string) => boolean) {
    for (const src of [...loaded.keys()]) if (gone(src)) loaded.delete(src);
}

const initialOf = (name: string) => [...String(name).trim()][0]?.toLocaleUpperCase() ?? '?';

/**
 * @param options.name the character's or persona's name (user data; used for the initial and alt text)
 * @param [options.src] the picture's URL
 * @param [options.size] ('card' fills its parent: styles in the parent's component)
 */
export function avatar({ name, src, size = 40 }: { name: string; src?: string; size?: 24 | 32 | 40 | 56 | 96 | 'card'; }) {
    const box = h('span', { class: `pt-avatar pt-avatar--${size}`, style: `--pt-avatar-hue: ${nameHue(name)}` });
    const showInitial = () => {
        box.replaceChildren(h('span', { class: 'pt-avatar-initial', 'aria-hidden': 'true', raw: initialOf(name) }));
        box.setAttribute('role', 'img');
        box.setAttribute('aria-label', String(name));
        box.classList.add('pt-avatar--initial');
    };
    if (!src) {
        showInitial();
        return box;
    }
    const known = loaded.has(src);
    const img = h('img', { class: 'pt-avatar-img', src, alt: String(name), loading: known ? 'eager' : 'lazy', decoding: known ? 'sync' : 'async' });
    img.addEventListener('error', showInitial, { once: true });
    if (!known) img.addEventListener('load', () => { if (img.getAttribute('src') === src) keepLoaded(src); }, { once: true });
    box.append(img);
    return box;
}
