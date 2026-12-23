// Picks: pictures with names in a row that scrolls sideways (DESIGN.md → Chats (home) → Quick picks, and
// Characters list → Favorites). Styles in styles/components/picks.css.
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';
import { avatar } from './avatar.ts';
import { svgIcon } from './icons.ts';

/**
 * A row that scrolls sideways, made easy with a mouse too: the wheel scrolls it, it can be dragged, and on desktop
 * ‹ and › appear at its ends while there is more to see. A drag never counts as a tap on what is under it.
 * @param track the scrolling row
 * @returns the row with its ‹ › buttons
 */
export function scrollRow(track: HTMLElement): HTMLElement {
    const step = () => Math.max(160, track.clientWidth * 0.8);
    const forward = () => getComputedStyle(track).direction !== 'rtl';
    const arrow = (dir: string, icon: string, label: string) => h('button', {
        type: 'button', class: `pt-scroll-arrow pt-scroll-arrow--${dir} pt-focus`, 'aria-label': label, title: label, tabindex: '-1',
        onclick: safe('quick picks', () => track.scrollBy({ left: (dir === 'end') === forward() ? step() : -step(), behavior: 'smooth' })),
    }, [svgIcon(icon)]);
    const wrap = h('section', { class: 'pt-scroll-row' }, [arrow('start', 'chevron-left', 'Scroll back'), track, arrow('end', 'chevron-right', 'Scroll on')]);
    const sync = () => {
        const max = track.scrollWidth - track.clientWidth;
        const at = Math.abs(track.scrollLeft);
        wrap.classList.toggle('pt-scroll-row--start', at > 4);
        wrap.classList.toggle('pt-scroll-row--end', at < max - 4);
    };
    track.addEventListener('scroll', safe('quick picks', sync), { passive: true });
    // Measured when the browser has just laid the row out, so nothing is worked out twice: once when it appears, and
    // when the room it has changes (a panel opens beside it). Taken out of the page it gets one last call and stops.
    const resized = new ResizeObserver(safe('quick picks', () => {
        if (track.isConnected) sync();
        else resized.disconnect();
    }));
    resized.observe(track);
    // The mouse wheel scrolls the row sideways while it can still move that way.
    track.addEventListener('wheel', safe('quick picks', event => {
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
        if (track.scrollWidth - track.clientWidth <= 0) return;
        const before = track.scrollLeft;
        track.scrollLeft += event.deltaY;
        if (track.scrollLeft !== before) event.preventDefault();
    }), { passive: false });
    // Dragged with the mouse, like a list on a phone.
    let drag: { x: number; left: number; moved: boolean; id: number; } | null = null;
    track.addEventListener('pointerdown', safe('quick picks', event => {
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        drag = { x: event.clientX, left: track.scrollLeft, moved: false, id: event.pointerId };
    }));
    track.addEventListener('pointermove', safe('quick picks', event => {
        if (!drag || event.pointerId !== drag.id) return;
        const dx = event.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) < 6) return;
        if (!drag.moved) {
            drag.moved = true;
            track.classList.add('pt-scroll-row-dragging');
            try {
                track.setPointerCapture(event.pointerId);
            } catch {
                // The pointer is already gone.
            }
        }
        track.scrollLeft = drag.left - dx;
    }));
    const end = safe('quick picks', () => {
        if (drag?.moved) {
            // The click that follows a drag is not a tap on a pick.
            track.addEventListener('click', click => {
                click.stopPropagation();
                click.preventDefault();
            }, { capture: true, once: true });
            requestAnimationFrame(safe('quick picks', () => track.classList.remove('pt-scroll-row-dragging')));
        }
        drag = null;
    });
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    return wrap;
}

/**
 * One pick: a 56px picture, name and optional usage caption in a compact card.
 * @param options.name (user data)
 * @param options.label what tapping it does (translated)
 * @param [options.meta] short usage caption (already translated, e.g. "2 chats")
 * @param [options.open] the chat open right now (an accent ring)
 * @param [options.top] the #1 most chatted character (subtle accent highlight)
 */
export function pick({ name, picture, label, meta = '', onClick, open = false, top = false }: { name: string; picture?: string; label: string; meta?: string; onClick: () => void; open?: boolean; top?: boolean; }) {
    return h('button', {
        type: 'button',
        class: `pt-quick-pick pt-focus pt-press${open ? ' pt-quick-pick--open' : ''}${top ? ' pt-quick-pick--top' : ''}`,
        'aria-label': label,
        title: label,
        onclick: onClick,
    }, [
        avatar({ name, src: picture, size: 56 }),
        h('span', { class: 'pt-quick-pick-name', raw: name, dir: 'auto' }),
        meta ? h('span', { class: 'pt-quick-pick-meta', raw: meta }) : null,
    ]);
}

/**
 * A pick as a small portrait card (Characters → Favorites): the picture fills a 3:4 card and the name sits on
 * a neutral scrim at its foot, like the character grid's cards. Same options as pick().
 */
export function pickCard({ name, picture, label, onClick }: { name: string; picture?: string; label: string; onClick: () => void; }) {
    return h('button', {
        type: 'button',
        class: 'pt-pick-card pt-focus pt-press',
        'aria-label': label,
        title: label,
        onclick: onClick,
    }, [
        avatar({ name, src: picture, size: 'card' }),
        h('span', { class: 'pt-pick-card-name', raw: name, dir: 'auto' }),
    ]);
}

/**
 * The row of picks, with its ‹ › on desktop.
 * @param label the row's name for screen readers (translated)
 */
export function pickRow(picks: HTMLElement[], label: string) {
    return scrollRow(h('div', { class: 'pt-quick-picks', 'aria-label': label }, picks));
}
