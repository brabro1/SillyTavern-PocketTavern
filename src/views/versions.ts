// Settings → About → Older versions (DESIGN.md → Older versions): every version there was, newest first, by its first number.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { listGroup, listRow } from '../ui/list.ts';
import type { PageSpec } from '../shell/page.ts';

/** @param actions.pick asks first, then goes there; shows its progress in the row's value */
export function versionsPage(actions: { version: string; versions: readonly (readonly [string, string, string])[]; pick: (version: string, row: HTMLElement) => void }): PageSpec {
    return {
        title: 'Older versions',
        long: 'Use Pocket Tavern as it was',
        icon: 'history',
        render: body => {
            body.append(h('p', { class: 'pt-choice-note', text: 'If you liked Pocket Tavern better before, pick any version. It takes the place of this one until you come back. Your chats, characters and settings stay as they are.' }));
            const groups = new Map<string, HTMLElement[]>();
            for (const [version, date] of actions.versions) {
                const major = version.split('.')[0];
                const [year, month, day] = date.split('-').map(Number);
                const row = listRow({ rawTitle: version, end: 'picker', value: new Date(year, month - 1, day).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), onClick: () => actions.pick(version, row) });
                if (!groups.has(major)) groups.set(major, []);
                groups.get(major)!.push(row);
            }
            for (const [major, rows] of groups) body.append(listGroup({ rawHeader: t('Version {number}', { number: major }), rows }));
        },
    };
}
