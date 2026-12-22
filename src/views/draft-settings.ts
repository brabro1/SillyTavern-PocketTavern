// Settings → Pocket Tavern → Draft helper (DESIGN.md → The chat → Message box → Draft helper): its settings in
// groups (General, Writing, Model compatibility, Instructions, Clean-up), then Preview the note and Reset. The
// fields come from the engine's schema (src/features/draft/engine.ts); every change is saved at once.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button } from '../ui/button.ts';
import { filterField } from '../ui/filter.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { settingGroups } from '../ui/setting-fields.ts';
import type { PageSpec } from '../shell/page.ts';
import type { DraftField, DraftSettings } from '../features/draft/engine.ts';

/** What the Draft helper's settings page reads and does; supplied by the shell. */
type DraftSettingsActions = {
    /** The schema's groups. */
    sections: [string, DraftField[]][];
    /** The Draft helper's settings. */
    settings: () => DraftSettings;
    /** Saves one setting. */
    set: (key: string, value: unknown) => void;
    pick: (o: { title: string; options: { value: string; label: string }[]; current: string; onPick: (value: string) => void }) => void;
    /** Connection profile names. */
    profiles: () => Promise<string[]>;
    /** The built-in instruction, for a custom-instruction field. */
    builtIn: (kind: string) => string;
    /** Shows what it would send now. */
    preview: () => void;
    /** Every setting back to its default. */
    reset: () => void;
    /** The Draft Enhancer extension itself is on. */
    standalone: () => boolean;
    /** The Draft helper switch. */
    enabled: () => boolean;
    setEnabled: (on: boolean) => void;
};

/** Settings → Pocket Tavern → Draft helper. */
export function draftSettingsPage(actions: DraftSettingsActions): PageSpec {
    return {
        title: 'Draft helper',
        long: 'Enhance, write or continue your message',
        icon: 'wand',
        render: (body: HTMLElement) => {
            body.append(filterField(body));
            if (actions.standalone()) {
                body.append(h('p', { class: 'pt-choice-note pt-draft-note', text: "The Draft Enhancer extension is on, so Pocket Tavern's own Draft helper stays off. Turn that extension off in Extensions to use this one." }));
            }
            body.append(listGroup({ rows: [
                listRow({ title: 'Draft helper', subtitle: 'Enhance my draft, Write for me and Continue my draft in +.', end: 'toggle', checked: actions.enabled(), onToggle: actions.setEnabled }),
            ] }));

            body.append(...settingGroups(actions.sections, actions));

            body.append(h('div', { class: 'pt-draft-buttons' }, [
                button({ label: 'Preview the note', icon: 'scan-text', onClick: actions.preview }),
                button({ label: 'Reset to defaults', icon: 'reset', onClick: actions.reset }),
            ]));
        },
    };
}
