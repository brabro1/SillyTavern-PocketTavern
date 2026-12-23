// One lorebook entry (DESIGN.md → Lorebooks → An entry): its name, its words, when it is used and where it goes, on one page;
// the rest as rows that open pages. With Advanced editing everything is on it, in four tabs.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { segments } from '../ui/segments.ts';
import { LORE_PARTS } from '../features/lore/fields.ts';
import { nameOf } from '../features/lore/order.ts';
import { doRows, linkPart, nameRow, partBody, partRows, placePart, textPart, usePart } from './lore-parts.ts';
import type { LoreEntry } from '../features/lore/book.ts';
import type { LorePart } from '../features/lore/fields.ts';
import type { EntryActions } from './lore-parts.ts';
import type { PageSpec } from '../shell/page.ts';

type Tab = 'text' | 'when' | 'where' | 'links';

/** The entry and the part of it that are open. */
const open: { uid: number | null; part: LorePart; tab: Tab } = { uid: null, part: 'keys', tab: 'text' };
export const openUid = () => open.uid;
export function showEntry(uid: number | null) {
    open.uid = uid;
}
export function showPart(part: LorePart) {
    open.part = part;
}

const gone = () => h('p', { class: 'pt-filter-none', text: 'This entry is no longer there.' });

/** Everything about an entry; the page shows it, and beside the list on a wide screen too. */
export function entryBody(entry: LoreEntry, actions: EntryActions, advanced: boolean): Node[] {
    const list = (nodes: (Node | null)[]) => nodes.filter(node => !!node) as Node[];
    if (!advanced) return list([nameRow(entry, actions), textPart(entry, actions), ...usePart(entry, actions), ...placePart(entry, actions), partRows(entry, actions), doRows(entry, actions, false)]);
    const TABS: Record<Tab, () => (Node | null)[]> = {
        text: () => [textPart(entry, actions, true), doRows(entry, actions, true)],
        when: () => [...usePart(entry, actions), ...(entry.constant ? [] : [...partBody('keys', entry, actions), ...partBody('also', entry, actions)]), ...partBody('who', entry, actions), ...partBody('timing', entry, actions)],
        where: () => [...placePart(entry, actions), ...partBody('group', entry, actions), ...partBody('limits', entry, actions)],
        links: () => linkPart(entry, actions),
    };
    const body = h('div', { class: 'pt-lore-tab' }, list(TABS[open.tab]()));
    return [
        nameRow(entry, actions),
        segments({ label: t('Parts of the entry'), value: open.tab, options: [{ value: 'text', label: 'Text' }, { value: 'when', label: 'When' }, { value: 'where', label: 'Where' }, { value: 'links', label: 'Links' }], onChange: value => {
            open.tab = value as Tab;
            body.replaceChildren(...list(TABS[open.tab]()));
        } }),
        body,
    ];
}

export function entryPage(actions: EntryActions & { entry: (uid: number | null) => LoreEntry | null; advanced: () => boolean }): PageSpec {
    return {
        title: 'Entry',
        rawTitle: () => {
            const entry = actions.entry(open.uid);
            return (entry && nameOf(entry)) || t('New entry');
        },
        icon: 'note',
        render: body => {
            const entry = actions.entry(open.uid);
            body.append(...(entry ? entryBody(entry, actions, actions.advanced()) : [gone()]));
        },
    };
}

export function entryPartPage(actions: EntryActions & { entry: (uid: number | null) => LoreEntry | null }): PageSpec {
    return {
        title: 'Entry',
        rawTitle: () => t(LORE_PARTS[open.part].title),
        icon: 'note',
        render: body => {
            const entry = actions.entry(open.uid);
            body.append(...(entry ? partBody(open.part, entry, actions) : [gone()]));
        },
    };
}
