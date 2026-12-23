// The row under or above a list SillyTavern shows a page at a time (characters, personas, lorebook entries, a group's
// members): « ‹ 1–50 of 161 › ». SillyTavern's own arrows do the paging. Its "1-50 .. 161" is said in words, and the
// page you go to comes in from the side you went to (DESIGN.md → Motion). Styles in styles/st/pages-row.css.
import type { AppDeps } from '../core/deps.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { enter, type Move } from '../shell/moves.ts';
import { PAGED_LISTS, PAGER_WORDS } from './selectors.ts';

const SOURCE = 'page arrows';
type Pager = { pager: string; list: string; from: number; total: number; move: Move | null };

let deps: Pick<AppDeps, 'active' | 'settings'> = null!;
let observer: MutationObserver | null = null;
let pagers: Pager[] = [];

export function setupPagesRow(supplied: typeof deps) {
    deps = supplied;
}

/** "1-50 .. 161" in words, before the row is drawn, and which way its page just turned. */
function read(pager: Pager) {
    const words = document.querySelector(pager.pager)?.querySelector(PAGER_WORDS);
    if (!words) return;
    const [from, to, total] = (words.textContent ?? '').match(/\d+/g)?.map(Number) ?? [];
    const label = total === undefined ? '' : t('{from}–{to} of {total}', { from, to, total });
    if (words.dataset.ptRange !== label) words.dataset.ptRange = label;
    if (total === undefined) return;
    if (pager.total === total && pager.from !== from) pager.move = from > pager.from ? 'push' : 'back';
    pager.from = from;
    pager.total = total;
}

/** The rows or cards in sight: the others are in their place without moving. */
function inSight(list: Element) {
    const shown: Element[] = [];
    for (const item of list.children) {
        if (item.hasAttribute('data-pt')) continue;
        const { top, bottom, height } = item.getBoundingClientRect();
        if (top > window.innerHeight) break;
        if (height && bottom > 0) shown.push(item);
    }
    return shown;
}

export function syncPagesRow() {
    if (!deps.active() || !deps.settings().touchSizing) {
        observer?.disconnect();
        observer = null;
        pagers = [];
        for (const { pager } of PAGED_LISTS) document.querySelector(pager)?.querySelector(PAGER_WORDS)?.removeAttribute('data-pt-range');
        return;
    }
    if (observer) return;
    pagers = PAGED_LISTS.map(item => ({ ...item, from: 0, total: -1, move: null }));
    // Told before the browser draws: neither SillyTavern's own words nor the new page in its place show first.
    observer = new MutationObserver(safe(SOURCE, records => {
        for (const pager of pagers) {
            read(pager);
            if (!pager.move) continue;
            const list = document.querySelector(pager.list);
            // A lorebook's entries come a moment after its row has changed.
            const filled = records.some(record => record.target === list
                && [...record.addedNodes].some(node => node instanceof Element && !node.hasAttribute('data-pt')));
            if (!list || !filled) continue;
            enter(inSight(list), pager.move);
            pager.move = null;
        }
    }));
    for (const pager of pagers) {
        const row = document.querySelector(pager.pager);
        const list = document.querySelector(pager.list);
        if (!row || !list) continue;
        observer.observe(row, { childList: true, subtree: true });
        observer.observe(list, { childList: true });
        read(pager);
    }
}
