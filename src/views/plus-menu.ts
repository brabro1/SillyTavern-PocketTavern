// The message box's `+` (DESIGN.md → Key screens → The chat → Message box): quick-switch pills for the
// active connection/model/preset/lorebooks, then Write, Reply and Tools in place of SillyTavern's ☰ and
// wand menus. Each item runs SillyTavern's own control (or another extension's), passed in by the shell.
import { h } from '../core/dom.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';

type PlusItem = {
    /** Pocket Tavern's own words (translated). */
    title?: string;
    /** A label SillyTavern or another extension wrote, shown as it is. */
    rawTitle?: string;
    /** One line on what it does (translated). */
    subtitle?: string;
    /** One of Pocket Tavern's icons. */
    icon?: string;
    /** The item's own icon instead (another extension's). */
    start?: Node;
    run: () => void;
};

type QuickSwitchItem = {
    icon: string;
    /** Pocket Tavern's own words (translated). */
    label: string;
    /** The current choice (user or SillyTavern text, shown as it is). */
    value: string;
    /** It opens a page instead of a list of choices. */
    page?: boolean;
    run: () => void;
};

/** The groups of the message box's + menu. */
export function plusMenu({ quick = [], write = [], reply, tools }: { quick?: QuickSwitchItem[]; write?: PlusItem[]; reply: PlusItem[]; tools: PlusItem[]; }): HTMLElement[] {
    const row = (item: PlusItem) => listRow({ title: item.title, rawTitle: item.rawTitle, subtitle: item.subtitle, icon: item.icon, start: item.start, end: 'none', onClick: item.run });
    const groups: (HTMLDivElement | HTMLElement)[] = [];
    if (quick.length) {
        const strip = h('div', { class: 'pt-plus-quick', role: 'group', 'aria-label': 'Quick switch' }, quick.map(item => h('button', {
            type: 'button',
            class: 'pt-plus-quick-chip pt-focus pt-press',
            onclick: item.run,
        }, [
            svgIcon(item.icon, 'pt-plus-quick-icon'),
            h('span', { class: 'pt-plus-quick-label', text: item.label }),
            item.value ? h('span', { class: 'pt-plus-quick-val', raw: item.value, dir: 'auto' }) : null,
            item.page ? svgIcon('chevron-right', 'pt-plus-quick-caret pt-list-row-chevron') : svgIcon('chevron-down', 'pt-plus-quick-caret'),
        ])));
        groups.push(strip);
    }
    if (write.length) groups.push(listGroup({ header: 'Write', rows: write.map(row) }));
    if (reply.length) groups.push(listGroup({ header: 'Reply', rows: reply.map(row) }));
    if (tools.length) groups.push(listGroup({ header: 'Tools', rows: tools.map(row) }));
    return groups;
}
