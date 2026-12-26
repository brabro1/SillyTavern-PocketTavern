// List rows and groups (DESIGN.md → Components → List rows and groups). Styles in styles/components/list.css.
import { h } from '../core/dom.ts';
import { svgIcon } from './icons.ts';
import { toggle } from './toggle.ts';

/** What a picker row lets people choose from, for the search of settings and the assistant. */
export type Choices = { title: string; options: { value: string; label: string }[]; current?: string; onPick: (value: string) => void };
const offered = new WeakMap<Element, () => Choices | Promise<Choices>>();
/** Says what a picker row's choices are, so it can be read and set without opening its sheet. */
export function offers<T extends Element>(row: T, choices: () => Choices | Promise<Choices>): T {
    offered.set(row, choices);
    return row;
}
export const choicesOf = (row: Element) => offered.get(row);
/** Only people change this one: the assistant can show it, no more. */
export function byHand<T extends HTMLElement>(row: T): T {
    row.dataset.byHand = '';
    return row;
}

/**
 * One row. Its end shows what it does:
 * - `nav`: a chevron; the row opens something
 * - `toggle`: a switch; the whole row toggles
 * - `picker`: the current value and a chevron
 * - `object`: ⋯ for the object's menu (pass `onMenu`)
 * @param options.title Pocket Tavern's own words; use `rawTitle` for user data
 * @param [options.rawTitle] a name or other user data, never translated
 * @param [options.subtitle] what it is or does, shown whole (translated)
 * @param [options.icon] a 20px icon at the start
 * @param [options.start] something else at the start instead (an avatar)
 * @param [options.value] for `picker`: the current choice, shown as is (it may be user data)
 * @param [options.checked] for `toggle`
 * @param [options.onClick] for `nav`, `picker` and `object` rows
 * @param [options.onMenu] for `object`: the ⋯ button
 */
export function listRow({ title, rawTitle, subtitle, rawSubtitle, icon, start, end = 'nav', value, checked = false, onToggle, onClick, onMenu }: { title?: string; rawTitle?: string; subtitle?: string; rawSubtitle?: string; icon?: string; start?: Node; end?: 'nav' | 'toggle' | 'picker' | 'object' | 'value' | 'none'; value?: string; checked?: boolean; onToggle?: (checked: boolean) => void; onClick?: (event: MouseEvent & { currentTarget: HTMLElement }) => void; onMenu?: (event: MouseEvent) => void; }) {
    const titleId = `pt-row-${Math.random().toString(36).slice(2, 9)}`;
    // The value stands beside the title, or under it when both do not fit; the description runs under them.
    const valued = end === 'picker' || end === 'value';
    const text = h('span', { class: `pt-list-row-text${valued ? ' pt-list-row-text--value' : ''}` }, [
        h('span', rawTitle !== undefined ? { class: 'pt-list-row-title', id: titleId, raw: rawTitle } : { class: 'pt-list-row-title', id: titleId, text: title }),
        valued ? h('span', { class: 'pt-list-row-value', raw: value ?? '' }) : null,
        subtitle ? h('span', { class: 'pt-list-row-subtitle', text: subtitle }) : null,
        // With people's own words in it (names, keywords): two lines of it.
        rawSubtitle ? h('span', { class: 'pt-list-row-subtitle pt-list-row-subtitle--cut', raw: rawSubtitle }) : null,
    ]);
    const lead = start ?? (icon ? svgIcon(icon, 'pt-list-row-icon') : null);

    if (end === 'toggle') {
        const control = toggle({ checked, labelledBy: titleId, onChange: onToggle });
        // The whole row toggles; the switch itself stays the one focusable control.
        const row = h('div', { class: 'pt-list-row pt-list-row--toggle', onclick: event => { if (!control.contains(event.target)) control.click(); } }, [lead, text, control]);
        return row;
    }

    if (end === 'object') {
        return h('div', { class: 'pt-list-row pt-list-row--object' }, [
            h('button', { type: 'button', class: 'pt-list-row-main pt-focus', onclick: onClick }, [lead, text]),
            h('button', { type: 'button', class: 'pt-icon-button pt-focus pt-press', 'aria-label': 'More actions', title: 'More actions', onclick: onMenu }, [svgIcon('ellipsis', 'pt-icon-button-icon')]),
        ]);
    }

    if (end === 'value') {
        return h('div', { class: 'pt-list-row pt-list-row--none' }, [lead, text]);
    }

    const trail = end === 'picker' || end === 'nav' ? h('span', { class: 'pt-list-row-end' }, [svgIcon('chevron-right', 'pt-list-row-chevron')]) : null;
    return h('button', { type: 'button', class: `pt-list-row pt-list-row--${end} pt-focus`, onclick: onClick }, [lead, text, trail]);
}

/**
 * Rows in a rounded group, separated by hairlines that start at the text.
 * @param [options.header] a small heading above the group (translated)
 */
export function listGroup({ header, rawHeader, rows }: { header?: string; rawHeader?: string; rows: (Node | null | undefined | false)[]; }) {
    let hasIcon = false;
    let hasAvatar = false;
    for (const row of rows) {
        if (!row || row.nodeType !== 1) continue;
        if (!hasAvatar && (row as Element).querySelector('.pt-avatar')) hasAvatar = true;
        if (!hasIcon && (row as Element).querySelector('.pt-list-row-icon')) hasIcon = true;
        if (hasAvatar) break;
    }
    const cls = `pt-list-group${hasAvatar ? ' pt-list-group--avatar' : hasIcon ? ' pt-list-group--icon' : ''}`;
    return h('section', { class: 'pt-list-section' }, [
        header ? h('div', { class: 'pt-list-header', text: header }) : null,
        rawHeader ? h('div', { class: 'pt-list-header', dir: 'auto', raw: rawHeader }) : null,
        h('div', { class: cls }, rows),
    ]);
}
