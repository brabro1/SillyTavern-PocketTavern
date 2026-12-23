// The pieces an entry is made of (DESIGN.md → Lorebooks → An entry): its words, its keywords, when it is used, who it is for,
// and what it is linked to. The entry's page and Advanced editing put them together.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button, iconButton } from '../ui/button.ts';
import { formField, textField } from '../ui/field.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import { settingGroups } from '../ui/setting-fields.ts';
import { tag } from '../ui/tag.ts';
import { changedIn, fieldsFor, LOGIC, LORE_PARTS, placeSection, PLACES, valuesOf } from '../features/lore/fields.ts';
import { linksOf } from '../features/lore/match.ts';
import { nameOf, tokensOf, useOf } from '../features/lore/order.ts';
import { REPLIES, whoField } from '../features/lore/who.ts';
import type { LoreEntry } from '../features/lore/book.ts';
import type { LorePart, LoreValues } from '../features/lore/fields.ts';
import type { Who } from '../features/lore/who.ts';
import type { SettingSection } from '../ui/setting-fields.ts';

/** What an entry's page reads and does; supplied by src/core/lore-pages.ts. */
export type EntryActions = {
    all: () => LoreEntry[];
    change: (entry: LoreEntry, fields: Partial<LoreEntry>, typing?: boolean) => void;
    pick: (o: { title: string; options: { value: string; label: string }[]; current: string; onPick: (value: string) => void }) => void;
    /** Draws the page again after a choice that adds or takes away others. */
    redraw: () => void;
    writeLarge: (field: HTMLTextAreaElement, button: HTMLElement) => void;
    /** Improve with help, or null when Create is off. */
    improve: (entry: LoreEntry) => (() => void) | null;
    openEntry: (uid: number) => void;
    openPart: (part: LorePart) => void;
    /** Picks a character, tag or persona for the filter. */
    addWho: (entry: LoreEntry, state: Who['state']) => void;
    who: (entry: LoreEntry) => (Who & { label: string })[];
    /** One rule for the whole list (older SillyTaverns). */
    oneRule: () => boolean;
    pickFolder: (uids: number[]) => void;
    folderOf: (entry: LoreEntry) => string;
    /** Opens the assistant about these entries, or null when it is off. */
    assistant: () => ((uids: number[]) => void) | null;
    copy: (entry: LoreEntry) => void;
    send: (uids: number[]) => void;
    remove: (uids: number[]) => void;
};

const sections = (entry: LoreEntry, list: SettingSection<LoreValues>[], actions: EntryActions) => settingGroups(list, {
    settings: () => valuesOf(entry),
    set: (key, value) => actions.change(entry, fieldsFor(key, value, entry)),
    pick: actions.pick,
});

/** About how much the AI reads for it. */
const size = (text: string) => t('About {count} tokens', { count: tokensOf(text) });

export function nameRow(entry: LoreEntry, actions: EntryActions) {
    return h('div', { class: 'pt-lore-top' }, [
        formField({ label: 'Name', control: textField({
            value: entry.comment, placeholder: 'What it is about', onInput: value => actions.change(entry, { comment: value }, true),
        }) }),
        listGroup({ rows: [listRow({ title: 'On', subtitle: 'Off keeps it here, and the AI never reads it.', end: 'toggle', checked: !entry.disable, onToggle: on => actions.change(entry, { disable: !on }) })] }),
    ]);
}

export function textPart(entry: LoreEntry, actions: EntryActions, tall = false) {
    const count = h('span', { class: 'pt-lore-size', raw: size(entry.content) });
    const area = textField({
        value: entry.content, multiline: true, placeholder: 'Facts the AI should know when this comes up.',
        onInput: value => {
            count.textContent = size(value);
            actions.change(entry, { content: value }, true);
        },
    }) as HTMLTextAreaElement;
    area.classList.add('pt-lore-text');
    area.classList.toggle('pt-lore-text--tall', tall);
    area.dataset.macros = '';
    area.setAttribute('aria-label', t('What the AI reads'));
    const large = iconButton({ icon: 'maximize', label: 'Write full screen', onClick: () => actions.writeLarge(area, large) });
    const improve = actions.improve(entry);
    return h('section', { class: 'pt-list-section' }, [
        h('div', { class: 'pt-lore-head' }, [h('div', { class: 'pt-list-header', text: 'What the AI reads' }), large]),
        area,
        h('div', { class: 'pt-lore-under' }, [count, improve ? button({ label: 'Improve with help', kind: 'quiet', icon: 'sprout', onClick: improve }) : null]),
    ]);
}

/** Words typed or pasted with commas between them; a /pattern/ may hold commas itself. */
const splitKeys = (text: string) => (/^\s*\/.+\/[a-z]*\s*$/.test(text) ? [text.trim()] : text.split(',').map(key => key.trim()).filter(Boolean));

/** Keywords as chips, with a field that adds more. */
export function keyChips(entry: LoreEntry, field: 'key' | 'keysecondary', label: string, actions: EntryActions, changed: () => void = () => {}) {
    const chips = h('div', { class: 'pt-lore-chips' });
    const save = (keys: string[]) => {
        const had = entry[field].length;
        actions.change(entry, field === 'key' ? { key: keys } : { keysecondary: keys, selective: true });
        draw();
        if (!had !== !keys.length) changed();
    };
    const add = () => {
        const more = splitKeys(input.value).filter(key => !entry[field].includes(key));
        input.value = '';
        if (more.length) save([...entry[field], ...new Set(more)]);
    };
    const input = textField({ placeholder: 'Add a keyword', onEnter: add }) as HTMLInputElement;
    input.setAttribute('aria-label', t(label));
    input.setAttribute('enterkeyhint', 'done');
    input.addEventListener('input', () => {
        if (/,\s*$/.test(input.value) && !input.value.trim().startsWith('/')) add();
    });
    input.addEventListener('blur', add);
    // The last one goes with Backspace in an empty field.
    input.addEventListener('keydown', event => {
        if (event.key === 'Backspace' && !input.value && entry[field].length) save(entry[field].slice(0, -1));
    });
    const draw = () => {
        chips.replaceChildren(...entry[field].map((key, at) => tag({ rawLabel: key, onRemove: () => save(entry[field].filter((_, i) => i !== at)) })));
        chips.hidden = !entry[field].length;
    };
    draw();
    return h('section', { class: 'pt-list-section' }, [h('div', { class: 'pt-list-header', text: label }), chips, input]);
}

const USE_NOTES: Record<string, string> = {
    keys: 'Used when one of its keywords is said in the chat.',
    always: 'Used in every reply. Keep these short.',
    meaning: 'Used when the chat is about the same thing, also without a keyword. Needs Vector Storage.',
};

export function usePart(entry: LoreEntry, actions: EntryActions) {
    const use = useOf(entry);
    const missing = use === 'keys' && !entry.key.length;
    return [
        h('section', { class: 'pt-list-section' }, [
            h('div', { class: 'pt-list-header', text: 'When it is used' }),
            segments({ label: t('When it is used'), value: use, options: [{ value: 'keys', label: 'Keywords' }, { value: 'always', label: 'Always' }, { value: 'meaning', label: 'By meaning' }], onChange: value => {
                actions.change(entry, fieldsFor('use', value, entry));
                actions.redraw();
            } }),
            h('p', { class: `pt-choice-note${missing ? ' pt-lore-warn' : ''}`, text: missing ? 'It has no keywords yet, so nothing brings it in.' : USE_NOTES[use] }),
        ]),
        use === 'always' ? null : keyChips(entry, 'key', 'Keywords', actions, actions.redraw),
    ];
}

export const placePart = (entry: LoreEntry, actions: EntryActions) => sections(entry, [placeSection], actions);

/** The keywords looked at second, with what they mean, then how all keywords are searched for. */
function keyRules(entry: LoreEntry, actions: EntryActions) {
    return [
        h('section', { class: 'pt-list-section' }, [
            keyChips(entry, 'keysecondary', 'Second keywords', actions, actions.redraw),
            h('p', { class: 'pt-choice-note', text: 'Looked at once one of its keywords was found.' }),
        ]),
        ...sections(entry, [...(entry.keysecondary.length ? [['', [{ ...LOGIC, hint: '' }]] as SettingSection<LoreValues>] : []), ['How keywords are found', [...LORE_PARTS.keys.fields]]], actions),
    ];
}

const RULES: [Who['state'], string, string][] = [
    ['oneOf', 'Only with', 'Used when one of these is in the chat. Nobody here means everyone.'],
    ['required', 'Only when all are there', 'Used when every one of these fits.'],
    ['excluded', 'Never with', 'Not used when one of these is in the chat.'],
];

function whoRules(entry: LoreEntry, actions: EntryActions) {
    const who = actions.who(entry);
    const drop = (gone: Who) => {
        actions.change(entry, whoField(who.filter(item => item !== gone).map(({ type, name, state }) => ({ type, name, state }))));
        actions.redraw();
    };
    const rules = RULES.filter(([state]) => !(actions.oneRule() && (state === 'required' || (who.length && !who.some(item => item.state === state)))));
    return [
        ...rules.map(([state, title, note]) => h('section', { class: 'pt-list-section' }, [
            h('div', { class: 'pt-list-header', text: title }),
            h('div', { class: 'pt-lore-chips' }, [
                ...who.filter(item => item.state === state).map(item => tag({ rawLabel: item.label, onRemove: () => drop(item) })),
                button({ label: 'Add', icon: 'plus', kind: 'quiet', onClick: () => actions.addWho(entry, state) }),
            ]),
            h('p', { class: 'pt-choice-note', text: note }),
        ])),
        listGroup({ header: 'For which replies', rows: REPLIES.map(([id, label]) => {
            const none = !entry.triggers.length;
            return listRow({ title: label, end: 'toggle', checked: none || entry.triggers.includes(id), onToggle: on => {
                const now = entry.triggers.length ? entry.triggers : REPLIES.map(([every]) => every);
                const next = on ? [...now, id] : now.filter(item => item !== id);
                // All of them is SillyTavern's "no limit"; so is none, which would otherwise read as never.
                actions.change(entry, { triggers: next.length === REPLIES.length ? [] : next });
                if (!next.length) actions.redraw();
            } });
        }) }),
    ];
}

export function partBody(part: LorePart, entry: LoreEntry, actions: EntryActions): Node[] {
    if (part === 'keys') return keyRules(entry, actions);
    if (part === 'who') return whoRules(entry, actions);
    const { title, fields } = LORE_PARTS[part];
    return sections(entry, [[part === 'also' ? 'Besides the chat' : title, [...fields]]], actions);
}

/** What a part's row says: what was changed in it, or what it is for. */
function partNote(part: LorePart, entry: LoreEntry, actions: EntryActions) {
    const NOTES: Record<LorePart, string> = {
        keys: 'Second keywords, whole words, scan depth',
        also: 'Descriptions, your persona, the scenario',
        who: 'For everyone, in every reply',
        timing: 'Always, as soon as it comes up',
        group: 'Only one of several at a time',
        limits: 'Entries that bring in entries',
    };
    const values = valuesOf(entry);
    if (part === 'who') {
        const names = actions.who(entry).map(item => (item.state === 'excluded' ? t('not {name}', { name: item.label }) : item.label));
        const replies = REPLIES.filter(([id]) => entry.triggers.includes(id)).map(([, label]) => t(label));
        return [...names, ...replies].join(', ') || t(NOTES.who);
    }
    const said = [
        ...(part === 'keys' && entry.keysecondary.length ? [`${t('Second keywords')}: ${entry.keysecondary.join(', ')}`] : []),
        ...changedIn(part, entry).filter(field => field.key !== 'ownScan').map(field => {
            const value = values[field.key];
            const shown = typeof value === 'boolean' ? '' : field.options ? t(field.options.find(([id]) => id === value)?.[1] ?? '') : field.key === 'chance' ? `${value}%` : String(value);
            return shown ? `${t(field.label)}: ${shown}` : t(field.label);
        }),
    ];
    return said.join(' · ') || t(NOTES[part]);
}

export function partRows(entry: LoreEntry, actions: EntryActions) {
    return listGroup({ header: 'More', rows: (Object.keys(LORE_PARTS) as LorePart[]).filter(part => !(part === 'keys' && useOf(entry) === 'always') && !(part === 'also' && useOf(entry) === 'always')).map(part => {
        const { title, icon } = LORE_PARTS[part];
        const row = listRow({ title, rawSubtitle: partNote(part, entry, actions), icon, onClick: () => actions.openPart(part) });
        row.dataset.part = part;
        return row;
    }) });
}

export function doRows(entry: LoreEntry, actions: EntryActions, withFolder: boolean) {
    const folder = actions.folderOf(entry);
    const ask = actions.assistant();
    const drop = listRow({ title: 'Delete entry', icon: 'trash', end: 'none', onClick: () => actions.remove([entry.uid]) });
    drop.classList.add('pt-lore-danger');
    return listGroup({ header: 'This entry', rows: [
        withFolder ? listRow({ title: 'Folder', icon: 'folder', end: 'picker', value: folder || t('None'), onClick: () => actions.pickFolder([entry.uid]) }) : null,
        ask ? listRow({ title: 'Ask the assistant', icon: 'bot', onClick: () => ask([entry.uid]) }) : null,
        listRow({ title: 'Duplicate', icon: 'copy', end: 'none', onClick: () => actions.copy(entry) }),
        listRow({ title: 'Move or copy to another lorebook', icon: 'book', onClick: () => actions.send([entry.uid]) }),
        drop,
    ] });
}

/** What it brings in, and what brings it in. */
export function linkPart(entry: LoreEntry, actions: EntryActions) {
    const { brings, broughtBy } = linksOf(actions.all(), entry);
    const group = (title: string, none: string, list: LoreEntry[]) => (list.length
        ? listGroup({ header: title, rows: list.map(other => listRow({ rawTitle: nameOf(other) || t('No name'), icon: 'note', onClick: () => actions.openEntry(other.uid) })) })
        : h('section', { class: 'pt-list-section' }, [h('div', { class: 'pt-list-header', text: title }), h('p', { class: 'pt-choice-note', text: none })]));
    return [
        group('It brings in', 'Its text has no keywords of other entries.', brings),
        group('It is brought in by', "No other entry's text has its keywords.", broughtBy),
        h('p', { class: 'pt-choice-note', text: 'Entries bring in others when Recursive scan is on in Activation settings.' }),
    ];
}

/** Where it goes, short: for a row in the list. */
export const placeName = (entry: LoreEntry) => {
    const place = valuesOf(entry).place;
    const name = t(PLACES.find(([id]) => id === place)?.[1] ?? '');
    return place.startsWith('4') ? `${name} · ${entry.depth}` : name;
};
