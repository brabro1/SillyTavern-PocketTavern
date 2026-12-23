// One lorebook (DESIGN.md → Lorebooks → A lorebook): New entry, a search, a filter and a sorting, then its entries as quiet rows
// with a switch. Select changes many at once, Change the order moves them, and Advanced editing adds a table and folders.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { button, iconButton } from '../ui/button.ts';
import { searchBox } from '../ui/field.ts';
import { CHUNK, growList } from '../ui/grow.ts';
import { svgIcon } from '../ui/icons.ts';
import { segments } from '../ui/segments.ts';
import { tag } from '../ui/tag.ts';
import { toggle } from '../ui/toggle.ts';
import { countFilters, listEntries, LORE_FILTERS, LORE_SORTS, nameOf, neverUsed, tokensOf, useOf } from '../features/lore/order.ts';
import { placeName } from './lore-parts.ts';
import { loreTable } from './lore-table.ts';
import type { LoreEntry } from '../features/lore/book.ts';
import type { LoreOptions } from '../features/lore/options.ts';
import type { PageSpec } from '../shell/page.ts';
import type { EntryActions } from './lore-parts.ts';

const SOURCE = 'lorebook-page';

type Mode = 'look' | 'select' | 'order';
/** How the open lorebook is being looked at; a lorebook starts afresh when it opens. */
export const view = { book: '', mode: 'look' as Mode, sort: '', filter: 'all', search: '', picked: new Set<number>(), top: 0, drawn: CHUNK };
export function lookAt(book: string) {
    if (view.book === book) return;
    Object.assign(view, { book, mode: 'look', sort: '', filter: 'all', search: '', top: 0, drawn: CHUNK });
    view.picked.clear();
}

export type BookActions = EntryActions & {
    book: () => string;
    /** Loads the lorebook when it is not there yet; `done` draws the page. */
    ready: () => boolean;
    options: () => LoreOptions;
    setOption: <K extends keyof LoreOptions>(key: K, value: LoreOptions[K]) => void;
    addEntry: () => void;
    menu: (button: HTMLElement) => void;
    turn: (uids: number[], on: boolean) => void;
    changeMany: (uids: number[]) => void;
    /** The entries in their new order. */
    reorder: (uids: number[]) => void;
    /** The whole width for the page, on a computer with Advanced editing. */
    full: () => { on: boolean; flip: () => void } | null;
    /** The entry beside the list, on a wide screen with Advanced editing. */
    beside: () => { uid: number | null; body: (entry: LoreEntry) => Node[] } | null;
};

const USE_ICONS: Record<string, string> = { always: 'pin', keys: 'key', meaning: 'brain' };

/** What a row says under its name: what brings it in, and with Advanced editing where it goes and how long it is. */
function metaLine(entry: LoreEntry, options: LoreOptions) {
    const use = useOf(entry);
    const words = use === 'always' ? t('Always') : entry.key.length ? entry.key.join(', ') : use === 'meaning' ? t('By meaning') : t('No keywords');
    return h('span', { class: `pt-lore-meta${neverUsed(entry) ? ' pt-lore-warn' : ''}` }, [
        svgIcon(neverUsed(entry) ? 'alert-circle' : USE_ICONS[use], 'pt-lore-meta-icon'),
        h('span', { class: 'pt-lore-meta-words', dir: 'auto', raw: words }),
        options.advanced ? h('span', { class: 'pt-lore-meta-more', raw: `${placeName(entry)} · ${entry.order} · ~${tokensOf(entry.content)}` }) : null,
    ]);
}

function entryRow(entry: LoreEntry, actions: BookActions, repaint: () => void) {
    const options = actions.options();
    const picking = view.mode === 'select';
    const name = nameOf(entry);
    const row = h('div', { class: 'pt-lore-row', 'data-uid': String(entry.uid) });
    const paint = () => {
        row.toggleAttribute('data-off', !!entry.disable);
        row.toggleAttribute('data-picked', picking && view.picked.has(entry.uid));
    };
    const pick = () => {
        if (!view.picked.delete(entry.uid)) view.picked.add(entry.uid);
        main.setAttribute('aria-pressed', String(view.picked.has(entry.uid)));
        paint();
        repaint();
    };
    const main = h('button', { type: 'button', class: 'pt-lore-row-main pt-focus', 'aria-pressed': picking ? String(view.picked.has(entry.uid)) : undefined, onclick: event => {
        if (picking) pick();
        else if ((event as MouseEvent).ctrlKey || (event as MouseEvent).metaKey) {
            view.mode = 'select';
            view.picked.add(entry.uid);
            actions.redraw();
        } else actions.openEntry(entry.uid);
    } }, [
        picking ? h('span', { class: 'pt-lore-check', 'aria-hidden': 'true' }, [svgIcon('check', 'pt-lore-check-icon')]) : null,
        h('span', { class: 'pt-lore-row-text' }, [
            h('span', { class: 'pt-lore-row-name', dir: 'auto', raw: name || t('No name') }),
            options.preview && entry.content.trim() ? h('span', { class: 'pt-lore-row-says', dir: 'auto', raw: entry.content.trim().slice(0, 240) }) : null,
            options.keys || neverUsed(entry) ? metaLine(entry, options) : null,
        ]),
    ]);
    row.append(main);
    if (!picking) {
        row.append(toggle({ checked: !entry.disable, label: 'On', onChange: on => {
            actions.change(entry, { disable: !on });
            paint();
        } }));
    }
    paint();
    return row;
}

const drawn = (count: number) => {
    view.drawn = Math.max(view.drawn, count);
};

/** The entries under their folders, those in none first; closed folders stay closed. */
function foldered(entries: LoreEntry[], actions: BookActions, repaint: () => void): (() => Node)[] {
    const make = (entry: LoreEntry) => () => entryRow(entry, actions, repaint);
    const folders = [...new Set(entries.map(actions.folderOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (!folders.length) return entries.map(make);
    const out: (() => Node)[] = entries.filter(entry => !actions.folderOf(entry)).map(make);
    for (const folder of folders) {
        const inside = entries.filter(entry => actions.folderOf(entry) === folder);
        const id = `${actions.book()}/${folder}`;
        // A search looks into closed folders too.
        const shut = !view.search && actions.options().closed.includes(id);
        out.push(() => h('button', { type: 'button', class: 'pt-lore-folder pt-focus', 'aria-expanded': String(!shut), onclick: () => {
            const { closed } = actions.options();
            actions.setOption('closed', shut ? closed.filter(one => one !== id) : [...closed, id]);
            actions.redraw();
        } }, [
            svgIcon('folder', 'pt-lore-folder-icon'),
            h('span', { class: 'pt-lore-folder-name', dir: 'auto', raw: folder }),
            h('span', { class: 'pt-lore-folder-count', raw: String(inside.length) }),
            svgIcon('chevron-down', 'pt-lore-folder-arrow'),
        ]));
        if (!shut) out.push(...inside.map(make));
    }
    return out;
}

/** Change the order: names with a handle to drag, or the arrow keys on it. */
function orderList(entries: LoreEntry[], actions: BookActions) {
    const list = h('div', { class: 'pt-lore-list pt-lore-ordering' });
    const uids = () => [...list.children].map(row => Number((row as HTMLElement).dataset.uid));
    const save = () => actions.reorder(uids());
    for (const entry of entries) {
        const name = nameOf(entry) || t('No name');
        const grip = h('button', { type: 'button', class: 'pt-lore-grip pt-focus', 'aria-label': t('Move {name}', { name }) }, [svgIcon('grip', 'pt-icon-button-icon')]);
        const row = h('div', { class: 'pt-lore-row', 'data-uid': String(entry.uid) }, [h('span', { class: 'pt-lore-row-name', dir: 'auto', raw: name }), grip]);
        row.toggleAttribute('data-off', !!entry.disable);
        grip.addEventListener('keydown', event => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            const beside = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
            if (!beside) return;
            if (event.key === 'ArrowUp') beside.before(row);
            else beside.after(row);
            grip.focus();
            save();
        });
        drag(grip, row, list, save);
        list.append(row);
    }
    return list;
}

function drag(grip: HTMLElement, row: HTMLElement, list: HTMLElement, done: () => void) {
    grip.addEventListener('pointerdown', event => {
        if (event.button) return;
        event.preventDefault();
        grip.setPointerCapture(event.pointerId);
        const scroller = list.closest('.pt-page-body');
        const height = row.offsetHeight;
        let from = event.clientY + (scroller?.scrollTop ?? 0);
        let pointer = event.clientY;
        let frame = 0;
        row.dataset.drag = '';
        const box = scroller?.getBoundingClientRect();
        const step = safe(SOURCE, () => {
            // Near an edge the page moves along.
            if (box && scroller) {
                if (pointer < box.top + 60) scroller.scrollTop -= 10;
                else if (pointer > box.bottom - 60) scroller.scrollTop += 10;
            }
            let moved = pointer + (scroller?.scrollTop ?? 0) - from;
            // The other row moves past this one: taking this one out of the page would let go of the finger.
            while (moved > height / 2 && row.nextElementSibling) {
                row.before(row.nextElementSibling);
                from += height;
                moved -= height;
            }
            while (moved < -height / 2 && row.previousElementSibling) {
                row.after(row.previousElementSibling);
                from -= height;
                moved += height;
            }
            row.style.transform = `translateY(${moved}px)`;
            frame = row.isConnected ? requestAnimationFrame(step) : 0;
        });
        const move = (next: PointerEvent) => {
            pointer = next.clientY;
        };
        const end = safe(SOURCE, () => {
            cancelAnimationFrame(frame);
            grip.removeEventListener('pointermove', move);
            grip.removeEventListener('lostpointercapture', end);
            row.style.removeProperty('transform');
            delete row.dataset.drag;
            if (row.isConnected) done();
        });
        grip.addEventListener('pointermove', move);
        grip.addEventListener('lostpointercapture', end);
        frame = requestAnimationFrame(step);
    });
}

export function lorebookPage(actions: BookActions): PageSpec {
    return {
        title: 'Lorebook',
        rawTitle: actions.book,
        icon: 'book',
        render: body => {
            if (!actions.ready()) {
                body.append(h('p', { class: 'pt-filter-none', text: 'Loading…' }));
                return;
            }
            const options = actions.options();
            const sort = view.sort || options.sort;
            const every = actions.all();
            const shown = () => listEntries(every, { sort: view.sort || actions.options().sort, filter: view.filter, search: view.search });
            const holder = h('div', { class: 'pt-lore-holder' });
            const bar = h('div', { class: 'pt-lore-bar', role: 'toolbar', 'aria-label': 'Selected entries' });
            const table = options.advanced && options.view === 'table' && view.mode !== 'order';

            const repaint = () => {
                bar.hidden = view.mode === 'look' && !view.picked.size;
                if (bar.hidden) return;
                bar.replaceChildren(...(view.mode === 'order' ? [
                    h('span', { class: 'pt-lore-bar-count', text: 'Drag the entries into your order.' }),
                    button({ label: 'Done', kind: 'primary', onClick: leave }),
                ] : selectBar(actions, shown, leave)));
            };
            const leave = () => {
                view.mode = 'look';
                view.picked.clear();
                actions.redraw();
            };
            const fill = () => {
                const entries = shown();
                if (view.mode === 'order') holder.replaceChildren(orderList(listEntries(every, { sort: 'custom', filter: 'all', search: '' }), actions));
                else if (!entries.length) holder.replaceChildren(h('p', { class: 'pt-filter-none', text: every.length ? 'Nothing matches that.' : 'No entries yet. New entry starts one.' }));
                else holder.replaceChildren(table ? loreTable(entries, view.picked, actions, repaint, view.drawn, drawn) : growList(h('div', { class: 'pt-lore-list' }), foldered(entries, actions, repaint), view.drawn, drawn));
            };

            if (view.mode !== 'order') body.append(topRow(actions, every.length));
            if (every.length && view.mode !== 'order') {
                const search = searchBox({ placeholder: 'Search the entries', onSearch: value => {
                    if (value === view.search) return;
                    view.search = value;
                    view.drawn = CHUNK;
                    fill();
                    repaint();
                } });
                if (view.search) search.querySelector('input')!.value = view.search;
                body.append(h('div', { class: 'pt-lore-find' }, [
                    h('div', { class: 'pt-lore-search' }, [
                        search,
                        view.mode === 'look' ? iconButton({ icon: 'circle-check', label: 'Select entries', onClick: () => {
                            view.mode = 'select';
                            actions.redraw();
                        } }) : null,
                        sortButton(actions, sort),
                    ]),
                    filterRow(every, actions),
                ]));
            }
            fill();
            const beside = actions.beside();
            const entry = beside && every.find(one => one.uid === beside.uid);
            if (beside) {
                holder.querySelector(`[data-uid="${beside.uid}"]`)?.setAttribute('data-open', '');
                body.append(h('div', { class: 'pt-lore-split' }, [holder, h('div', { class: 'pt-lore-beside' }, entry ? beside.body(entry) : [h('p', { class: 'pt-filter-none', text: 'Pick an entry to edit it here.' })])]));
            } else body.append(holder);
            body.append(bar);
            repaint();
        },
    };
}

function topRow(actions: BookActions, count: number) {
    const options = actions.options();
    const full = actions.full();
    const ask = actions.assistant();
    const more = iconButton({ icon: 'ellipsis', label: 'Lorebook options', onClick: () => actions.menu(more) });
    return h('div', { class: 'pt-lore-tools' }, [
        button({ label: 'New entry', kind: 'primary', icon: 'plus', onClick: actions.addEntry }),
        count && options.advanced ? segments({ label: t('How the entries show'), value: options.view, options: [{ value: 'list', label: 'List' }, { value: 'table', label: 'Table' }], onChange: value => {
            actions.setOption('view', value as LoreOptions['view']);
            actions.redraw();
        } }) : null,
        h('span', { class: 'pt-lore-gap' }),
        ask ? iconButton({ icon: 'bot', label: 'Assistant', onClick: () => ask([]) }) : null,
        full ? iconButton({ icon: full.on ? 'minimize' : 'maximize', label: full.on ? 'Beside the chat' : 'Whole width', onClick: full.flip }) : null,
        more,
    ]);
}

function sortButton(actions: BookActions, sort: string) {
    const name = LORE_SORTS.find(([id]) => id === sort)?.[1] ?? 'Your order';
    return iconButton({ icon: 'sort', label: t('Sorted by: {name}', { name: t(name) }), onClick: () => actions.pick({ title: t('Sorted by'), options: LORE_SORTS.map(([value, label]) => ({ value, label: t(label) })), current: sort, onPick: value => {
        view.sort = value;
        actions.redraw();
    } }) });
}

function filterRow(every: LoreEntry[], actions: BookActions) {
    const counts = countFilters(every);
    const filters = LORE_FILTERS.filter(([id]) => id === 'all' || id === view.filter || (counts[id] && counts[id] < every.length));
    return h('div', { class: 'pt-lore-filters', hidden: filters.length < 2 }, filters.map(([id, label]) => tag({ rawLabel: `${t(label)} ${counts[id]}`, selected: view.filter === id, onClick: () => {
            view.filter = id;
            view.drawn = CHUNK;
            actions.redraw();
        } })));
}

function selectBar(actions: BookActions, shown: () => LoreEntry[], leave: () => void) {
    const uids = [...view.picked];
    const none = !uids.length;
    const all = shown();
    const everyOne = all.length > 0 && all.every(entry => view.picked.has(entry.uid));
    const ask = actions.assistant();
    const act = (icon: string, label: string, run: () => void) => button({ label, icon, kind: 'quiet', disabled: none, onClick: run });
    return [
        h('span', { class: 'pt-lore-bar-count', text: t('{count} selected', { count: uids.length }) }),
        button({ label: everyOne ? 'None' : 'All', kind: 'quiet', onClick: () => {
            if (everyOne) view.picked.clear();
            else for (const entry of all) view.picked.add(entry.uid);
            actions.redraw();
        } }),
        h('div', { class: 'pt-lore-bar-acts' }, [
            act('eye', 'Turn on', () => actions.turn(uids, true)),
            act('eye-off', 'Turn off', () => actions.turn(uids, false)),
            actions.options().advanced ? act('sliders', 'Change', () => actions.changeMany(uids)) : null,
            actions.options().advanced ? act('folder', 'Folder', () => actions.pickFolder(uids)) : null,
            ask ? act('bot', 'Ask', () => ask(uids)) : null,
            act('book', 'Move', () => actions.send(uids)),
            act('trash', 'Delete', () => actions.remove(uids)),
        ]),
        button({ label: 'Done', kind: 'secondary', onClick: leave }),
    ];
}
