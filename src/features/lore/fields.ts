// What can be set on a lorebook entry, in plain words (DESIGN.md → Lorebooks → An entry): each choice with how it is read from
// SillyTavern's entry and written back. The entry's page, changing many at once and the table all use this one list.
import type { SettingField, SettingSection } from '../../ui/setting-fields.ts';
import type { LoreEntry } from './book.ts';

export type LoreValues = {
    on: boolean; use: string; place: string; depth: number; outlet: string; order: number;
    logic: string; letters: string; words: string; ownScan: boolean; scan: number;
    chance: number; stay: number; rest: number; wait: number;
    group: string; first: boolean; weight: number; scoring: string;
    noChain: boolean; ends: boolean; later: boolean; level: number; always: boolean; automation: string;
    persona: boolean; description: boolean; personality: boolean; note: boolean; scenario: boolean; creator: boolean;
};
type Field = SettingField<LoreValues>;

const three = (value: boolean | null | undefined) => (value == null ? 'same' : value ? 'yes' : 'no');
const fromThree = (value: unknown) => (value === 'same' ? null : value === 'yes');
const whole = (value: number, least = 0) => Math.max(least, Math.round(value) || 0);
const ROLES = ['system', 'you', 'them'];

/** Where an entry can go. Inside the chat, who says it is part of the place. */
export const PLACES: [string, string][] = [
    ['0', 'Before the character'],
    ['1', 'After the character'],
    ['5', 'Before the example messages'],
    ['6', 'After the example messages'],
    ['2', "Before the Author's Note"],
    ['3', "After the Author's Note"],
    ['4-system', 'Inside the chat'],
    ['4-you', 'Inside the chat, as you'],
    ['4-them', 'Inside the chat, as the character'],
    ['7', 'Where you put its macro'],
];
export const placeOfEntry = (entry: LoreEntry) => (Number(entry.position) === 4 ? `4-${ROLES[Number(entry.role) || 0]}` : String(entry.position));

export const USES: [string, string][] = [['keys', 'Keywords'], ['always', 'Always'], ['meaning', 'By meaning']];

export const valuesOf = (entry: LoreEntry): LoreValues => ({
    on: !entry.disable,
    use: entry.constant ? 'always' : entry.vectorized ? 'meaning' : 'keys',
    place: placeOfEntry(entry),
    depth: entry.depth,
    outlet: entry.outletName ?? '',
    order: entry.order,
    logic: String(entry.selectiveLogic ?? 0),
    letters: three(entry.caseSensitive),
    words: three(entry.matchWholeWords),
    ownScan: entry.scanDepth != null,
    scan: entry.scanDepth ?? 4,
    chance: entry.useProbability === false ? 100 : entry.probability,
    stay: entry.sticky ?? 0,
    rest: entry.cooldown ?? 0,
    wait: entry.delay ?? 0,
    group: entry.group ?? '',
    first: !!entry.groupOverride,
    weight: entry.groupWeight ?? 100,
    scoring: three(entry.useGroupScoring),
    noChain: !!entry.excludeRecursion,
    ends: !!entry.preventRecursion,
    later: !!entry.delayUntilRecursion,
    level: Number(entry.delayUntilRecursion) || 1,
    always: !!entry.ignoreBudget,
    automation: entry.automationId ?? '',
    persona: !!entry.matchPersonaDescription,
    description: !!entry.matchCharacterDescription,
    personality: !!entry.matchCharacterPersonality,
    note: !!entry.matchCharacterDepthPrompt,
    scenario: !!entry.matchScenario,
    creator: !!entry.matchCreatorNotes,
});

const WRITES: { [K in keyof LoreValues]: (value: any, entry: LoreEntry) => Partial<LoreEntry> } = { // reason: each key takes its own kind of value, given in LoreValues
    on: value => ({ disable: !value }),
    use: value => ({ constant: value === 'always', vectorized: value === 'meaning' }),
    place: value => {
        const [position, role] = String(value).split('-');
        return { position: Number(position), role: position === '4' ? ROLES.indexOf(role) : 0 };
    },
    depth: value => ({ depth: whole(value) }),
    outlet: value => ({ outletName: value }),
    order: value => ({ order: whole(value) }),
    logic: value => ({ selectiveLogic: Number(value) }),
    letters: value => ({ caseSensitive: fromThree(value) }),
    words: value => ({ matchWholeWords: fromThree(value) }),
    ownScan: value => ({ scanDepth: value ? 4 : null }),
    scan: value => ({ scanDepth: whole(value) }),
    chance: value => ({ probability: Math.min(100, whole(value)), useProbability: true }),
    stay: value => ({ sticky: whole(value) || null }),
    rest: value => ({ cooldown: whole(value) || null }),
    wait: value => ({ delay: whole(value) || null }),
    group: value => ({ group: value }),
    first: value => ({ groupOverride: value }),
    weight: value => ({ groupWeight: whole(value, 1) }),
    scoring: value => ({ useGroupScoring: fromThree(value) }),
    noChain: value => ({ excludeRecursion: value }),
    ends: value => ({ preventRecursion: value }),
    later: value => ({ delayUntilRecursion: value }),
    // SillyTavern keeps the first level as plain "on".
    level: value => ({ delayUntilRecursion: value > 1 ? value : true }),
    always: value => ({ ignoreBudget: value }),
    automation: value => ({ automationId: value }),
    persona: value => ({ matchPersonaDescription: value }),
    description: value => ({ matchCharacterDescription: value }),
    personality: value => ({ matchCharacterPersonality: value }),
    note: value => ({ matchCharacterDepthPrompt: value }),
    scenario: value => ({ matchScenario: value }),
    creator: value => ({ matchCreatorNotes: value }),
};
export const fieldsFor = (key: string, value: unknown, entry: LoreEntry) => WRITES[key as keyof LoreValues](value, entry);

const THREE = [['same', 'As in Activation settings'], ['yes', 'Yes'], ['no', 'No']];

const PLACE: Field[] = [
    { key: 'place', type: 'select', def: '0', label: 'Place', options: PLACES, hint: 'What the AI reads near the end counts most.' },
    { key: 'depth', type: 'number', def: 4, label: 'How deep', hint: 'Messages between it and the newest one. 0 is right at the end.', showIf: s => s.place.startsWith('4') },
    { key: 'outlet', type: 'text', def: '', label: 'Name of the outlet', placeholder: 'secrets', hint: 'Write {{outlet::name}} in a prompt, and the entry shows there.', showIf: s => s.place === '7' },
    { key: 'order', type: 'number', def: 100, label: 'Order', hint: 'Of two in the same place, the higher number comes later and counts more.' },
];
const KEYS: Field[] = [
    { key: 'letters', type: 'select', def: 'same', label: 'Capital letters matter', options: THREE, hint: 'Rose is then not rose.' },
    { key: 'words', type: 'select', def: 'same', label: 'Whole words only', options: THREE, hint: 'Cat is then not found in catch.' },
    { key: 'ownScan', type: 'bool', def: false, label: 'Its own scan depth', hint: 'How many messages are searched for its keywords.' },
    { key: 'scan', type: 'number', def: 4, label: 'Messages to search', hint: 'Counted from the newest.', showIf: s => s.ownScan },
];
export const LOGIC: Field = { key: 'logic', type: 'select', def: '0', label: 'The second keywords', options: [['0', 'Any of them must be there'], ['3', 'All of them must be there'], ['2', 'None of them may be there'], ['1', 'Not all of them may be there']], hint: 'Looked at once a first keyword was found.' };
const ALSO: Field[] = [
    { key: 'description', type: 'bool', def: false, label: "The character's description", hint: '' },
    { key: 'personality', type: 'bool', def: false, label: "The character's personality", hint: '' },
    { key: 'scenario', type: 'bool', def: false, label: 'The scenario', hint: '' },
    { key: 'persona', type: 'bool', def: false, label: 'Your persona', hint: '' },
    { key: 'note', type: 'bool', def: false, label: "The character's note", hint: '' },
    { key: 'creator', type: 'bool', def: false, label: "The creator's notes", hint: '' },
];
const TIMING: Field[] = [
    { key: 'chance', type: 'number', def: 100, min: 0, max: 100, step: 1, label: 'Chance', hint: 'How often it is used when it could be, in percent.' },
    { key: 'stay', type: 'number', def: 0, label: 'Stays for', hint: 'Messages it keeps being used after it was brought in. 0 is not at all.' },
    { key: 'rest', type: 'number', def: 0, label: 'Then rests for', hint: 'Messages before it can be used again.' },
    { key: 'wait', type: 'number', def: 0, label: 'Not before message', hint: 'It waits until the chat is this long.' },
];
const GROUP: Field[] = [
    { key: 'group', type: 'text', def: '', label: 'Group', placeholder: 'weather', hint: 'Of the entries in one group, only one is used at a time. Several groups: a comma between them.' },
    { key: 'first', type: 'bool', def: false, label: 'Goes first in its group', hint: 'The highest Order wins instead of chance.', showIf: s => !!s.group.trim() },
    { key: 'weight', type: 'number', def: 100, label: 'Weight', hint: 'A higher one is picked more often.', showIf: s => !!s.group.trim() },
    { key: 'scoring', type: 'select', def: 'same', label: 'Most keywords win', options: THREE, hint: 'The one with the most keywords found is used.', showIf: s => !!s.group.trim() },
];
const LIMITS: Field[] = [
    { key: 'noChain', type: 'bool', def: false, label: 'Other entries cannot bring it in', hint: 'Only the chat can.' },
    { key: 'ends', type: 'bool', def: false, label: 'It brings in no others', hint: 'Its text is not searched for keywords.' },
    { key: 'later', type: 'bool', def: false, label: 'Only other entries bring it in', hint: 'The chat alone cannot.' },
    { key: 'level', type: 'number', def: 1, min: 1, max: 20, step: 1, label: 'In which round', hint: 'Entries bringing in entries go in rounds.', showIf: s => s.later },
    { key: 'always', type: 'bool', def: false, label: 'Used even when the budget is full', hint: 'The budget is in Activation settings.' },
    { key: 'automation', type: 'text', def: '', label: 'Automation ID', placeholder: 'rain', hint: 'Quick Replies with the same ID run when this entry is used.' },
];

/** The parts of an entry beyond the everyday ones. `keys` and `who` have more of their own than these fields. */
export const LORE_PARTS = {
    keys: { title: 'Keyword rules', icon: 'key', fields: KEYS },
    also: { title: 'Also search in', icon: 'scan-text', fields: ALSO },
    who: { title: 'Who and when', icon: 'users', fields: [] },
    timing: { title: 'Chance and timing', icon: 'dices', fields: TIMING },
    group: { title: 'One of a group', icon: 'layers', fields: GROUP },
    limits: { title: 'Chain and budget', icon: 'link', fields: LIMITS },
} as const satisfies Record<string, { title: string; icon: string; fields: Field[] }>;
export type LorePart = keyof typeof LORE_PARTS;

export const placeSection: SettingSection<LoreValues> = ['Where it goes', PLACE];

/** Every field that can be set on many entries at once. */
const MANY: Field[] = [
    { key: 'use', type: 'select', def: 'keys', label: 'When it is used', options: USES, hint: '' },
    ...PLACE, LOGIC, ...KEYS, ...TIMING, ...GROUP, ...LIMITS,
];
export const MANY_FIELDS = MANY.filter(field => field.key !== 'ownScan');

/** What the table can show, and how wide. */
export const COLUMNS: { key: keyof LoreValues; label: string; kind: 'pick' | 'number' | 'text' | 'switch'; options?: [string, string][] }[] = [
    { key: 'use', label: 'When', kind: 'pick', options: USES },
    { key: 'place', label: 'Where', kind: 'pick', options: PLACES },
    { key: 'depth', label: 'Depth', kind: 'number' },
    { key: 'order', label: 'Order', kind: 'number' },
    { key: 'chance', label: 'Chance', kind: 'number' },
    { key: 'stay', label: 'Stays', kind: 'number' },
    { key: 'rest', label: 'Rests', kind: 'number' },
    { key: 'wait', label: 'Waits', kind: 'number' },
    { key: 'group', label: 'Group', kind: 'text' },
    { key: 'noChain', label: 'Chat only', kind: 'switch' },
    { key: 'ends', label: 'Ends the chain', kind: 'switch' },
    { key: 'automation', label: 'Automation ID', kind: 'text' },
];
/** Which of a part's choices are not as SillyTavern starts them, so its row can say so. */
export function changedIn(part: LorePart, entry: LoreEntry): Field[] {
    const values = valuesOf(entry);
    return LORE_PARTS[part].fields.filter(field => (field.showIf?.(values) ?? true) && values[field.key] !== field.def);
}
