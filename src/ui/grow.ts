// A long list drawn a part at a time: more rows come as the page is scrolled to them.
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';

/** Rows drawn at once. */
export const CHUNK = 60;

/** Fills `list` with the first `count` rows; `drawn` hears how many there are after each part. */
export function growList(list: HTMLElement, rows: (() => Node)[], count: number, drawn: (count: number) => void) {
    let at = 0;
    const more = (next: number) => {
        list.append(...rows.slice(at, at + next).map(make => make()));
        at = Math.min(rows.length, at + next);
        drawn(at);
    };
    more(Math.max(CHUNK, count));
    if (at >= rows.length) return list;
    const end = h(list.tagName === 'TBODY' ? 'tr' : 'div', { class: 'pt-grow-end' });
    const watch = new IntersectionObserver(safe('grow-list', ([seen]: IntersectionObserverEntry[]) => {
        if (!end.isConnected) return watch.disconnect();
        if (!seen.isIntersecting) return;
        end.remove();
        more(CHUNK);
        if (at >= rows.length) return watch.disconnect();
        list.append(end);
        // Watched afresh, so it says so again when it is still in sight.
        watch.unobserve(end);
        watch.observe(end);
    }), { rootMargin: '1200px' });
    list.append(end);
    watch.observe(end);
    return list;
}
