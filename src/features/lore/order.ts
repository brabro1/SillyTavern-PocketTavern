// Which entries of a lorebook show, and in what order (DESIGN.md → Lorebooks → A lorebook).
import { folderOf } from './book.ts';
import type { LoreEntry } from './book.ts';

export const LORE_SORTS: [string, string][] = [
    ['custom', 'Your order'],
    ['order', 'Order, highest first'],
    ['name', 'Name'],
    ['place', 'Where it goes'],
    ['long', 'Longest first'],
    ['new', 'Newest first'],
];
export const LORE_FILTERS: [string, string][] = [
    ['all', 'All'],
    ['on', 'On'],
    ['off', 'Off'],
    ['always', 'Always'],
    ['keys', 'Keywords'],
    ['meaning', 'By meaning'],
    ['silent', 'Never used'],
];

export const clean = (text: string) => String(text ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim();
export const useOf = (entry: LoreEntry) => (entry.constant ? 'always' : entry.vectorized ? 'meaning' : 'keys');
/** Its name: its title, else its keywords. */
export const nameOf = (entry: LoreEntry) => entry.comment.trim() || entry.key.join(', ');
/** On, but with nothing that could ever bring it in, or nothing to say. */
export const neverUsed = (entry: LoreEntry) => !entry.disable && (!entry.content.trim() || (useOf(entry) === 'keys' && !entry.key.some(key => key.trim())));
/** About as many tokens as the AI reads for it, the way SillyTavern guesses. */
export const tokensOf = (text: string) => Math.ceil(text.length / 3.35);

const PLACE_RANK: Record<number, number> = { 0: 0, 1: 1, 5: 2, 6: 3, 2: 4, 3: 5, 4: 6, 7: 7 };
const byIndex = (a: LoreEntry, b: LoreEntry) => a.displayIndex - b.displayIndex || a.uid - b.uid;
const SORTS: Record<string, (a: LoreEntry, b: LoreEntry) => number> = {
    custom: byIndex,
    order: (a, b) => b.order - a.order,
    name: (a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true }),
    place: (a, b) => PLACE_RANK[a.position] - PLACE_RANK[b.position] || b.depth - a.depth || a.order - b.order,
    long: (a, b) => b.content.length - a.content.length,
    new: (a, b) => b.uid - a.uid,
};
const FILTERS: Record<string, (entry: LoreEntry) => boolean> = {
    all: () => true,
    on: entry => !entry.disable,
    off: entry => !!entry.disable,
    always: entry => useOf(entry) === 'always',
    keys: entry => useOf(entry) === 'keys',
    meaning: entry => useOf(entry) === 'meaning',
    silent: neverUsed,
};

export function countFilters(entries: LoreEntry[]) {
    return Object.fromEntries(Object.entries(FILTERS).map(([id, fits]) => [id, entries.filter(fits).length]));
}

export function listEntries(entries: LoreEntry[], { sort, filter, search }: { sort: string; filter: string; search: string }) {
    const words = clean(search).split(/\s+/).filter(Boolean);
    const fits = FILTERS[filter] ?? FILTERS.all;
    const order = SORTS[sort] ?? byIndex;
    return entries.filter(entry => {
        if (!fits(entry)) return false;
        if (!words.length) return true;
        const text = clean(`${entry.comment} ${entry.key.join(' ')} ${entry.keysecondary.join(' ')} ${folderOf(entry)} ${entry.group ?? ''} ${entry.content}`);
        return words.every(word => text.includes(word));
    }).sort((a, b) => order(a, b) || byIndex(a, b));
}
