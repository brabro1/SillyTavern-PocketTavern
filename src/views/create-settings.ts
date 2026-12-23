// Settings → Pocket Tavern → Assistant, and one page for how each part is written (DESIGN.md → The assistant → Its settings).
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button } from '../ui/button.ts';
import { filterField } from '../ui/filter.ts';
import { byHand, listGroup, listRow } from '../ui/list.ts';
import { fieldNode, settingGroups } from '../ui/setting-fields.ts';
import type { PageSpec } from '../shell/page.ts';
import type { SettingActions, SettingSection } from '../ui/setting-fields.ts';
import type { Base, CreateOptions } from '../features/create-options.ts';

/** The writer, who has a hand in all of them, or one part. */
type Which = 'craft' | Base;

type CreateSettingsActions = SettingActions<CreateOptions> & {
    sections: SettingSection<CreateOptions>[];
    enabled: () => boolean;
    setEnabled: (on: boolean) => void;
    setPart: (part: Base, change: { task?: string; words?: number }) => void;
    /** The built-in instruction, and about how many words a part gets with the length that is chosen. */
    builtInTask: (which: Which) => string;
    builtInWords: (part: Base) => number;
    openPart: () => void;
    /** The assistant itself, on its first page. */
    open: () => void;
    refresh: () => void;
    reset: () => void;
};

const PARTS: [Base, string][] = [
    ['who', 'Who they are'], ['personality', 'Personality'], ['scenario', 'What is always true'], ['talk', 'How they talk'], ['first', 'First message'],
    ['opening', 'Another opening'], ['note', 'Note for others'], ['persona', 'Persona'], ['lore', 'Lorebook entry'],
];
/** The one whose page is open. */
let which: Which = 'craft';

export function createSettingsPage(actions: CreateSettingsActions): PageSpec {
    return {
        title: 'Assistant',
        long: 'Where it is, what it reads, how it writes',
        icon: 'bot',
        render: body => {
            body.append(filterField(body));
            body.append(listGroup({ rows: [
                byHand(listRow({ title: 'Assistant', subtitle: 'Makes and improves characters, personas and lorebooks with you, and helps with your chats and the app.', end: 'toggle', checked: actions.enabled(), onToggle: actions.setEnabled })),
                actions.enabled() ? listRow({ title: 'Open the assistant', icon: 'bot', onClick: actions.open }) : null,
            ] }));
            body.append(...settingGroups(actions.sections, actions));
            const { craft, parts } = actions.settings();
            const row = (part: Which, title: string) => {
                const own = part === 'craft' ? !!craft.trim() : !!parts[part];
                return listRow({ title, value: own ? t('Yours') : undefined, end: own ? 'picker' : 'nav', onClick: () => {
                    which = part;
                    actions.openPart();
                } });
            };
            body.append(listGroup({ header: 'What the AI is told', rows: [row('craft', 'The writer'), ...PARTS.map(([part, title]) => row(part, title))] }));
            body.append(h('div', { class: 'pt-draft-buttons' }, [button({ label: 'Reset to defaults', icon: 'reset', onClick: actions.reset })]));
        },
    };
}

/** What the AI is told for one part: your own words in place of the built-in ones, and how long it gets. */
export function createPartPage(actions: CreateSettingsActions): PageSpec {
    const title = () => (which === 'craft' ? 'The writer' : PARTS.find(([part]) => part === which)![1]);
    return {
        title: 'What the AI is told',
        rawTitle: () => t(title()),
        icon: 'bot',
        render: body => {
            const part = which;
            const { craft, parts } = actions.settings();
            const own = part === 'craft' ? craft : parts[part]?.task ?? '';
            const field = fieldNode<Record<string, string>>({
                key: 'task', type: 'area', def: '', label: 'Your own instruction', fill: part,
                placeholder: 'Empty uses the built-in one.',
                hint: part === 'craft' ? 'Who the AI is while it writes and what it holds to, for every part.' : '{{char}} is the character, {{user}} the person who plays.',
            }, own, value => (part === 'craft' ? actions.set('craft', value) : actions.setPart(part, { task: String(value) })), { ...actions, builtIn: name => actions.builtInTask(name as Which) });
            field.classList.add('pt-create-own');
            body.append(h('p', { class: 'pt-choice-note pt-draft-note', text: 'Insert the built-in instruction and change what you like, or write your own. Clear it to go back.' }),
                h('section', { class: 'pt-list-section pt-draft-fields' }, [field]));
            if (part !== 'craft') {
                body.append(listGroup({ rows: [fieldNode<Record<string, number>>({
                    key: 'words', type: 'number', def: 0, min: 0, max: 1500, step: 10, label: 'About how many words',
                    hint: t('0 follows the length you choose: about {count} now.', { count: actions.builtInWords(part) }),
                }, parts[part]?.words ?? 0, value => actions.setPart(part, { words: Number(value) }), actions)] }));
            }
            if (own.trim() || (part !== 'craft' && parts[part])) {
                body.append(h('div', { class: 'pt-draft-buttons' }, [button({ label: 'Back to the built-in one', icon: 'reset', onClick: () => {
                    if (part === 'craft') actions.set('craft', '');
                    else actions.setPart(part, { task: '', words: 0 });
                    actions.refresh();
                } })]));
            }
        },
    };
}
