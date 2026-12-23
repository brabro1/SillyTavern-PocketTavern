// Every entry in a table (DESIGN.md → Lorebooks → Advanced editing): one choice per column, changed right in its cell. A column's
// name sorts by it; the box at the start of a row selects it.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { growList } from '../ui/grow.ts';
import { svgIcon } from '../ui/icons.ts';
import { toggle } from '../ui/toggle.ts';
import { COLUMNS, fieldsFor, valuesOf } from '../features/lore/fields.ts';
import { nameOf } from '../features/lore/order.ts';
import type { LoreEntry } from '../features/lore/book.ts';
import type { LoreValues } from '../features/lore/fields.ts';
import type { BookActions } from './lorebook.ts';

type Column = (typeof COLUMNS)[number];
const sorting: { key: keyof LoreValues | null; up: boolean } = { key: null, up: true };

const rank = (column: Column, entry: LoreEntry) => {
    const value = valuesOf(entry)[column.key];
    return column.options ? column.options.findIndex(([id]) => id === value) : value;
};

function cell(column: Column, entry: LoreEntry, actions: BookActions) {
    const value = valuesOf(entry)[column.key];
    const set = (next: unknown) => actions.change(entry, fieldsFor(column.key, next, entry));
    const name = `${t(column.label)}: ${nameOf(entry)}`;
    if (column.kind === 'switch') {
        const control = toggle({ checked: !!value, label: 'On', onChange: set });
        control.setAttribute('aria-label', name);
        return control;
    }
    if (column.kind === 'pick') {
        const label = (id: unknown) => t(column.options!.find(([one]) => one === id)?.[1] ?? '');
        const chosen = h('button', { type: 'button', class: 'pt-lore-cell pt-focus', raw: label(value), onclick: () => actions.pick({
            title: t(column.label), options: column.options!.map(([id, text]) => ({ value: id, label: t(text) })), current: String(valuesOf(entry)[column.key]), onPick: next => {
                set(next);
                chosen.textContent = label(next);
            },
        }) });
        return chosen;
    }
    const input = h('input', { class: 'pt-lore-cell pt-focus', type: 'text', inputmode: column.kind === 'number' ? 'numeric' : undefined, dir: 'auto', onchange: () => {
        const next = Number(input.value);
        if (column.kind === 'text') set(input.value.trim());
        else if (input.value.trim() && Number.isFinite(next)) set(next);
        input.value = String(valuesOf(entry)[column.key]);
    } });
    input.value = String(value);
    input.setAttribute('aria-label', name);
    return input;
}

function check(label: string, on: boolean, change: (on: boolean) => void) {
    const box = h('button', { type: 'button', role: 'checkbox', class: 'pt-lore-tick pt-focus', 'aria-checked': String(on), onclick: () => {
        const next = box.getAttribute('aria-checked') !== 'true';
        box.setAttribute('aria-checked', String(next));
        change(next);
    } }, [h('span', { class: 'pt-lore-check' }, [svgIcon('check', 'pt-lore-check-icon')])]);
    box.setAttribute('aria-label', label);
    return box;
}

export function loreTable(entries: LoreEntry[], picked: Set<number>, actions: BookActions, repaint: () => void, count: number, drawn: (count: number) => void) {
    const columns = COLUMNS.filter(column => actions.options().columns.includes(column.key));
    const by = columns.find(column => column.key === sorting.key);
    const rows = by ? [...entries].sort((a, b) => {
        const [one, two] = [rank(by, a), rank(by, b)];
        return (typeof one === 'number' && typeof two === 'number' ? one - two : String(one).localeCompare(String(two))) * (sorting.up ? 1 : -1);
    }) : entries;
    const head = h('tr', {}, [
        h('th', { scope: 'col' }, [check(t('Select all'), rows.every(entry => picked.has(entry.uid)), on => {
            for (const entry of rows) {
                if (on) picked.add(entry.uid);
                else picked.delete(entry.uid);
            }
            actions.redraw();
        })]),
        h('th', { scope: 'col', class: 'pt-lore-th-name', text: 'Name' }),
        h('th', { scope: 'col', text: 'On' }),
        ...columns.map(column => h('th', { scope: 'col', 'aria-sort': sorting.key !== column.key ? undefined : sorting.up ? 'ascending' : 'descending' }, [
            h('button', { type: 'button', class: 'pt-lore-sort pt-focus', onclick: () => {
                if (sorting.key !== column.key) Object.assign(sorting, { key: column.key, up: true });
                else if (sorting.up) sorting.up = false;
                else sorting.key = null;
                actions.redraw();
            } }, [h('span', { text: column.label }), sorting.key === column.key ? svgIcon(sorting.up ? 'chevron-up' : 'chevron-down', 'pt-lore-sort-icon') : null]),
        ])),
    ]);
    const line = (entry: LoreEntry) => {
        const row = h('tr', { 'data-uid': String(entry.uid) });
        const paint = () => {
            row.toggleAttribute('data-off', !!entry.disable);
            row.toggleAttribute('data-picked', picked.has(entry.uid));
        };
        const name = nameOf(entry) || t('No name');
        row.append(
            h('td', {}, [check(name, picked.has(entry.uid), on => {
                if (on) picked.add(entry.uid);
                else picked.delete(entry.uid);
                paint();
                repaint();
            })]),
            h('th', { scope: 'row', class: 'pt-lore-th-name' }, [h('button', { type: 'button', class: 'pt-lore-cell pt-lore-cell-name pt-focus', dir: 'auto', raw: name, onclick: () => actions.openEntry(entry.uid) })]),
            h('td', {}, [toggle({ checked: !entry.disable, label: 'On', onChange: on => {
                actions.change(entry, { disable: !on });
                paint();
            } })]),
            ...columns.map(column => h('td', { 'data-kind': column.kind }, [cell(column, entry, actions)])),
        );
        paint();
        return row;
    };
    return h('div', { class: 'pt-lore-table-box' }, [h('table', { class: 'pt-lore-table' }, [h('thead', {}, [head]), growList(h('tbody'), rows.map(entry => () => line(entry)), count, drawn)])]);
}
