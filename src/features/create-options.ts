// The assistant's settings (DESIGN.md → The assistant → Its settings): where it is, how much it reads, what new ones start with,
// how it writes, what the guided page shows, and the words each part is asked for with. Kept in Pocket Tavern's settings under
// `create`; whether it is there at all is the switch `createHelp`.
import { defaultsOf } from '../ui/setting-fields.ts';
import type { SettingSection } from '../ui/setting-fields.ts';
import type { AppDeps } from '../core/deps.ts';
import type { Length, Making, Part } from './create.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'settings'> & { save: () => void } = null!;

export function setupCreateOptions(supplied: typeof deps) {
    deps = supplied;
}

/** A part as its instruction goes by: every other opening shares one, and so does every entry. */
export type Base = Exclude<Part, `opening-${number}` | `entry-${number}`> | 'opening' | 'lore';
export const baseOf = (part: Part): Base => (part.startsWith('opening-') ? 'opening' : part.startsWith('entry-') ? 'lore' : part as Base);

export type CreateOptions = {
    length: Length;
    form: Making['form'];
    told: Making['told'];
    tense: Making['tense'];
    marks: 'asterisks' | 'prose';
    count: number;
    extras: boolean;
    language: string;
    mind: string;
    plan: boolean;
    second: 'never' | 'needed' | 'always';
    profile: string;
    avoid: string;
    ideas: boolean;
    check: boolean;
    tryOut: boolean;
    picture: boolean;
    /** Where it is: with characters and personas, in lorebooks, on the main screen, in chats, on the AI's pages, and with the app and its settings. */
    people: boolean;
    books: boolean;
    main: boolean;
    chats: boolean;
    ai: boolean;
    app: boolean;
    /** Tokens it reads for one question in a talk, and what goes along: the open chat, its character; or only words come back. */
    reads: string;
    chat: boolean;
    card: boolean;
    talk: boolean;
    /** Your own instruction for the writer, or '' for the built-in one. */
    craft: string;
    /** For each part your own instruction and number of words; what is missing is built in. */
    parts: Partial<Record<Base, { task?: string; words?: number }>>;
};

export const CREATE_SECTIONS: SettingSection<CreateOptions>[] = [
    ['Where it is', [
        { key: 'main', type: 'bool', def: true, label: 'On the main screen', hint: 'The robot at the top of Chats on a phone, and in the menu at the side on a computer.' },
        { key: 'people', type: 'bool', def: true, label: 'With characters and personas', hint: 'In their menus.' },
        { key: 'books', type: 'bool', def: true, label: 'In lorebooks', hint: 'Beside New entry, and in the menu of an entry.' },
        { key: 'chats', type: 'bool', def: true, label: 'In chats', hint: 'In the + menu: why the AI answers like this, and what would help.' },
        { key: 'ai', type: 'bool', def: true, label: "On the AI's pages", hint: 'The robot at the top of API, Presets and Formatting. Only together with the app and its settings.' },
        { key: 'app', type: 'bool', def: true, label: 'With the app and its settings', hint: 'How things work, and settings it changes when you accept.' },
    ]],
    ['What it knows', [
        { key: 'profile', type: 'profile', def: '', label: 'Who is asked', hint: 'Another saved connection, while your chat keeps its own.' },
        { key: 'reads', type: 'select', def: '12000', label: 'How much it reads', options: [['4000', 'Little (4,000 tokens)'], ['12000', 'Normal (12,000 tokens)'], ['32000', 'Much (32,000 tokens)'], ['0', 'All that fits']], hint: 'At most, for each question in a talk. Entries of a lorebook that do not fit are listed by name, and it asks for those it needs.' },
        { key: 'mind', type: 'area', def: '', label: 'Always mind', placeholder: 'No magic. They never lie. Set in 1920.', hint: 'Goes with everything it writes. You can still change it for each new one.' },
    ]],
    ['New ones start with', [
        { key: 'length', type: 'select', def: 'medium', label: 'Length', options: [['short', 'Short'], ['medium', 'Medium'], ['detailed', 'Detailed']], hint: 'How much is written for each part.' },
        { key: 'form', type: 'select', def: 'sections', label: 'Layout', options: [['sections', 'With headings'], ['prose', 'Running text']], hint: 'Headings help the AI find things.' },
        { key: 'told', type: 'select', def: '', label: 'How the story is told', options: [['', 'Any'], ['third', 'She / he'], ['first', 'I'], ['second', 'You']], hint: 'For the first message, other openings and example lines.' },
        { key: 'tense', type: 'select', def: '', label: 'Past or present', options: [['', 'Any'], ['present', 'Present'], ['past', 'Past']], hint: 'For the first message, other openings and example lines.' },
        { key: 'marks', type: 'select', def: 'asterisks', label: 'Actions and speech', options: [['asterisks', '*Actions* ("speech")'], ['prose', 'Like a novel (no asterisks)']], hint: 'The first message sets the style for the whole chat.' },
        { key: 'count', type: 'number', def: 6, min: 2, max: 20, step: 1, label: 'Entries in a new lorebook', hint: '' },
        { key: 'extras', type: 'bool', def: false, label: 'Write the note and the tags too', hint: 'The AI never reads them; they help you find a character again.' },
        { key: 'language', type: 'text', def: '', label: 'Language', placeholder: 'The same as your idea', hint: 'What new ones are written in.' },
    ]],
    ['How the AI writes', [
        { key: 'plan', type: 'bool', def: true, label: 'Make a plan first', hint: 'You see and change the plan before anything is written. Off writes a character or persona straight from your idea.' },
        { key: 'second', type: 'select', def: 'needed', label: 'Second look', options: [['needed', 'When something is off'], ['always', 'Always (better, takes twice as long)'], ['never', 'Never']], hint: 'Reads each part again and rewrites worn-out phrases, words put in your mouth, and what is missing or far too long. Each time is one more request to your AI.' },
        { key: 'avoid', type: 'area', def: '', label: 'Words and phrases to avoid', fill: 'avoid', placeholder: 'One on each line. * stands for any words. Empty uses the built-in list.', hint: 'The AI is told not to use them, and the second look takes them out.' },
    ]],
    ['While you make one', [
        { key: 'ideas', type: 'bool', def: true, label: 'Give me ideas', hint: 'Three ideas to pick from.' },
        { key: 'check', type: 'bool', def: true, label: 'Check it over', hint: 'Finds what is missing or does not fit.' },
        { key: 'tryOut', type: 'bool', def: true, label: 'Try them out', hint: 'Say something and see how they answer.' },
        { key: 'picture', type: 'bool', def: true, label: 'Picture', hint: 'Choose or draw one while you make them.' },
    ]],
];
const DEFAULTS = { ...defaultsOf(CREATE_SECTIONS), craft: '', parts: {}, chat: false, card: false, talk: false } as CreateOptions;

/** The settings as they are now, whatever an older or newer version left there. */
export function createOptions(): CreateOptions {
    const saved = (deps?.settings()?.create ?? {}) as Partial<CreateOptions>;
    const parts = saved.parts && typeof saved.parts === 'object' ? saved.parts : {};
    return { ...DEFAULTS, ...saved, parts };
}

const keep = (create: Partial<CreateOptions>) => {
    deps.settings().create = create;
    deps.save();
};
const saved = () => ({ ...(deps.settings().create as Partial<CreateOptions> | undefined) });

export const setCreateOption = (key: string, value: unknown) => keep({ ...saved(), [key]: value });

/** Your own words or length for one part; empty and 0 go back to the built-in ones. */
export function setPartOption(part: Base, change: { task?: string; words?: number }) {
    const parts = { ...createOptions().parts };
    const { task, words } = { ...parts[part], ...change };
    if (task?.trim() || words) parts[part] = { ...(task?.trim() ? { task } : {}), ...(words ? { words } : {}) };
    else delete parts[part];
    keep({ ...saved(), parts });
}

export const resetCreateOptions = () => keep({});

/** Whether the assistant is there at all, and in these places. */
export const createOffered = () => deps?.settings()?.createHelp !== false;
export const withPeople = () => createOffered() && createOptions().people;
export const inBooks = () => createOffered() && createOptions().books;
export const onMainScreen = () => createOffered() && createOptions().main;
export const inChats = () => createOffered() && createOptions().chats;
export const onAiPages = () => knowsApp() && createOptions().ai;
export const knowsApp = () => createOffered() && createOptions().app;

/* -- Words to avoid ----------------------------------------------------------------------------------- */

/** What models write when they are not thinking. `*` stands for a few words. */
export const AVOID = [
    'barely above a whisper', 'voice like velvet', 'eyes sparkl* with', 'eyes that hold secrets', 'smile that does* reach * eyes', 'not quite reach* * eyes',
    'breath * did* know * holding', 'breath hitch*', 'shiver* down * spine', 'heart pound* in * chest', 'heart hammer*', 'the air * thick with', 'a mix of * and',
    'a testament to', 'a tapestry of', 'a symphony of', 'dance of shadows', 'dust motes', 'unreadable expression', 'mysterious past', 'predatory grin', 'the silence stretch*',
    'something shift*', 'a mask of', 'walls * built around', 'like a moth to', 'ministrations', 'little did * know', 'Elara', 'Lyra', 'Kael', 'Seraphina', 'Thorne', 'Blackwood',
];
export const avoided = () => {
    const own = createOptions().avoid.split('\n').map(line => line.trim()).filter(Boolean);
    return own.length ? own : AVOID;
};
