// Settings → Pocket Tavern → Lorebook pages (DESIGN.md → Lorebooks → Settings).
import { h } from '../core/dom.ts';
import { button } from '../ui/button.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { settingGroups } from '../ui/setting-fields.ts';
import { LORE_SECTIONS } from '../features/lore/options.ts';
import type { LoreOptions } from '../features/lore/options.ts';
import type { PageSpec } from '../shell/page.ts';
import type { SettingActions } from '../ui/setting-fields.ts';

export function loreSettingsPage(actions: SettingActions<LoreOptions> & { enabled: () => boolean; setEnabled: () => void; reset: () => void; refresh: () => void }): PageSpec {
    return {
        title: 'Lorebook pages',
        icon: 'book',
        render: body => {
            body.append(listGroup({ rows: [listRow({ title: 'Lorebook pages', subtitle: "A lorebook and its entries as pages of their own. Off opens SillyTavern's editor.", end: 'toggle', checked: actions.enabled(), onToggle: () => {
                actions.setEnabled();
                actions.refresh();
            } })] }));
            if (!actions.enabled()) return;
            body.append(...settingGroups(LORE_SECTIONS, actions), h('div', { class: 'pt-draft-buttons' }, [button({ label: 'Reset to defaults', icon: 'reset', onClick: actions.reset })]));
        },
    };
}
