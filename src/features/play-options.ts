// The settings of what helps while you play (DESIGN.md → Playing along): Memory, Right now, What happens next and Texts. Kept in
// Pocket Tavern's settings under `play`, one group each; whether each one is there at all is a switch of its own.
import { defaultsOf } from '../ui/setting-fields.ts';
import type { SettingField, SettingSection } from '../ui/setting-fields.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'settings'> & { save: () => void } = null!;

export function setupPlayOptions(supplied: typeof deps) {
    deps = supplied;
}

/** When the AI reads along: only when asked, every few messages, or after every reply. */
type When = { when: 'ask' | 'few' | 'reply'; every: number; profile: string };
export type MemoryOptions = When & { keep: 'ask' | 'auto'; people: boolean; promises: boolean; events: boolean; notes: string; language: string; tell: boolean; room: 'small' | 'normal' | 'large' };
export type NowOptions = When & { line: 'both' | 'place' | 'none'; people: boolean; carry: boolean; between: boolean; tell: boolean; fresh: number };
export type NextOptions = { count: number; auto: boolean; length: 'short' | 'normal' | 'long'; notes: string; choice: 'box' | 'send'; profile: string };
export type TextsOptions = { length: 'short' | 'normal'; emoji: 'own' | 'never' | 'often'; notes: string; profile: string; story: number; known: boolean };
export type PlayOptions = { memory: MemoryOptions; now: NowOptions; next: NextOptions; texts: TextsOptions };
export type PlayPart = keyof PlayOptions;

const reads = <S extends When>(every: number): SettingField<S>[] => [
    { key: 'when', type: 'select', def: 'ask', label: 'When the AI reads along', options: [['ask', 'Only when I ask'], ['few', 'Every few messages'], ['reply', 'After every reply']], hint: 'Each time is one more request to your AI.' },
    { key: 'every', type: 'number', def: every, min: 2, max: 60, step: 1, label: 'How many messages', hint: 'Yours and theirs count.', showIf: s => s.when === 'few' },
];
const profile = <S extends { profile: string }>(hint: string): SettingField<S> => ({ key: 'profile', type: 'profile', def: '', label: 'Connection profile', hint });
const CHEAPER = 'A small, cheap model is enough for this. The chat keeps its own.';

export const PLAY_SECTIONS: { [P in PlayPart]: SettingSection<PlayOptions[P]>[] } = {
    memory: [
        ['Finding what matters', [
            ...reads<MemoryOptions>(10),
            { key: 'keep', type: 'select', def: 'ask', label: 'What it finds', options: [['ask', 'Ask me first'], ['auto', 'Keep it by itself']], hint: 'You can change or remove anything later.' },
            profile(CHEAPER),
        ]],
        ['What to remember', [
            { key: 'people', type: 'bool', def: true, label: 'People', hint: 'Who they are, and how things stand between you.' },
            { key: 'promises', type: 'bool', def: true, label: 'Promises and secrets', hint: 'What was agreed, owed or hidden, and who knows.' },
            { key: 'events', type: 'bool', def: true, label: 'What happened', hint: 'Turning points the story will come back to.' },
            { key: 'notes', type: 'area', def: '', label: 'Always watch for', placeholder: 'Injuries, and who has the map.', hint: 'Goes with every look at the chat.' },
            { key: 'language', type: 'text', def: '', label: 'Language', placeholder: 'The same as the chat', hint: 'What memories are written in.' },
        ]],
        ['Reminding the AI', [
            { key: 'tell', type: 'bool', def: true, label: 'Remind the AI', hint: 'What is kept goes with every reply. Off, only you see it.' },
            { key: 'room', type: 'select', def: 'normal', label: 'How much of it', options: [['small', 'A little (about 300 tokens)'], ['normal', 'Normal (about 700 tokens)'], ['large', 'A lot (about 1500 tokens)']], hint: 'When there is more, what fits the last messages best goes first.', showIf: s => s.tell },
        ]],
    ],
    now: [
        ['Keeping it right', [...reads<NowOptions>(4), profile(CHEAPER)]],
        ['In the chat', [
            { key: 'line', type: 'select', def: 'both', label: 'Line at the top', options: [['both', 'Place and people'], ['place', 'Place only'], ['none', 'Hidden']], hint: "The chat's ⋯ opens it too." },
        ]],
        ['What to keep track of', [
            { key: 'people', type: 'bool', def: true, label: 'How everyone is', hint: 'What each one is doing, wearing or hurting from.' },
            { key: 'carry', type: 'bool', def: true, label: 'What you carry', hint: 'Things that matter to the story.' },
            { key: 'between', type: 'bool', def: true, label: 'Between you', hint: 'The mood of the moment.' },
        ]],
        ['Reminding the AI', [
            { key: 'tell', type: 'bool', def: true, label: 'Remind the AI', hint: 'So nobody changes clothes or rooms by accident.' },
            { key: 'fresh', type: 'number', def: 12, min: 2, max: 100, step: 1, label: 'Only while it is fresh', hint: 'After this many messages without a new look, the AI is no longer told.', showIf: s => s.tell },
        ]],
    ],
    next: [
        ['Ideas', [
            { key: 'auto', type: 'bool', def: false, label: 'Think of ideas as it opens', hint: 'Off, it waits until you press Give me ideas. On, each opening is one more request to your AI.' },
            { key: 'count', type: 'number', def: 3, min: 2, max: 6, step: 1, label: 'How many', hint: 'For you, and for the story.' },
            { key: 'length', type: 'select', def: 'normal', label: 'What you say or do', options: [['short', 'One line'], ['normal', 'A few lines'], ['long', 'A whole paragraph']], hint: 'How much it writes for you.' },
            { key: 'notes', type: 'area', def: '', label: 'Always mind', placeholder: 'I like it slow. No fights.', hint: 'Goes with every idea.' },
            profile('The chat keeps its own.'),
        ]],
        ['When you choose one', [
            { key: 'choice', type: 'select', def: 'box', label: 'Your words', options: [['box', 'Go in the message box'], ['send', 'Are sent at once']], hint: 'What you do or say. What the story does always happens at once.' },
        ]],
    ],
    texts: [
        ['How they text', [
            { key: 'length', type: 'select', def: 'short', label: 'Length', options: [['short', 'Short, like a phone'], ['normal', 'A little longer']], hint: 'Of each text.' },
            { key: 'emoji', type: 'select', def: 'own', label: 'Emoji', options: [['own', 'When it suits them'], ['often', 'Often'], ['never', 'Never']], hint: 'What they put in their texts.' },
            { key: 'notes', type: 'area', def: '', label: 'Always mind', placeholder: 'They answer late at night.', hint: 'Goes with every text.' },
            profile('The chat keeps its own.'),
        ]],
        ['What everyone knows', [
            { key: 'story', type: 'number', def: 12, min: 0, max: 60, step: 1, label: 'Messages of the story they read', hint: 'The latest ones. The recap and what is remembered always go along.' },
            { key: 'known', type: 'bool', def: true, label: 'The story knows about the texts', hint: 'In the chat they remember what you texted about.' },
        ]],
    ],
};

const DEFAULTS = Object.fromEntries(Object.entries(PLAY_SECTIONS).map(([part, sections]) => [part, defaultsOf(sections as SettingSection<Record<string, unknown>>[])])) as PlayOptions;
const saved = () => (deps?.settings()?.play ?? {}) as Partial<PlayOptions>;

export const playOptions = <P extends PlayPart>(part: P): PlayOptions[P] => ({ ...DEFAULTS[part], ...saved()[part] });

export function setPlayOption(part: PlayPart, key: string, value: unknown) {
    deps.settings().play = { ...saved(), [part]: { ...saved()[part], [key]: value } };
    deps.save();
}

export function resetPlayOptions(part: PlayPart) {
    deps.settings().play = { ...saved(), [part]: undefined };
    deps.save();
}

/** The switch of each one. */
export const PLAY_SWITCHES = { memory: 'memory', now: 'rightNow', next: 'nextHelp', texts: 'textThem' } as const;
export const playOffered = (part: PlayPart) => deps?.settings()?.[PLAY_SWITCHES[part]] !== false;
