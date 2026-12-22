// Create's own work (DESIGN.md → Create): what is being made, what the AI is asked for each part, and saving it. A
// character, a persona and a lorebook entry are all made by SillyTavern itself: its form and its own create and save.
import { t } from '../core/i18n.ts';
import { CREATE_CHARACTER_BUTTON, CREATE_FIELDS, OLD_LORE_FILTER } from '../st/selectors.ts';
import { ask, readyToAsk } from './ask.ts';
import { currentRecap } from './story.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export type Kind = 'character' | 'persona' | 'lore';
export type Length = 'short' | 'medium' | 'detailed';
/** One part of it: a page of its own, kept before the next one starts. */
export type Part = 'who' | 'personality' | 'talk' | 'first' | 'persona' | 'lore';
export type Scope = 'all' | 'only' | 'not';

/** Something being made. `{{char}}` and `{{user}}` stand in its texts; people see the names (shown() and written()). */
export type Making = {
    idea: string;
    feel: string[];
    length: Length;
    /** Made to fit the character of the open chat. */
    fit: boolean;
    /** Past the idea: the parts are open. */
    started: boolean;
    /** The AI drafts each part as it is reached; otherwise you write and it helps when asked. */
    helped: boolean;
    at: number;
    name: string;
    /** A persona's title. */
    title: string;
    texts: Partial<Record<Part, string>>;
    /** What the text was before the AI last changed it. */
    before: { part: Part; text: string } | null;
    /** The words that bring a lorebook entry up. */
    keys: string[];
    /** The lorebook it goes in, or '' for a new one called `newBook`. */
    book: string;
    newBook: string;
    scope: Scope;
    /** The characters its scope is about (avatar file names). */
    who: string[];
};

export const PARTS: Record<Kind, Part[]> = { character: ['who', 'personality', 'talk', 'first'], persona: ['persona'], lore: ['lore'] };
export const FEELS = ['Warm', 'Funny', 'Dark', 'Mysterious', 'Romantic', 'Epic'];

const fresh = (): Making => ({ idea: '', feel: [], length: 'medium', fit: true, started: false, helped: false, at: 0, name: '', title: '', texts: {}, before: null, keys: [], book: '', newBook: '', scope: 'all', who: [] });

/** One of each, so looking at another kind never loses the one you were on. Kept in the browser until it is saved. */
const STORE = 'pt-create';
const makings: Record<Kind, Making> = { character: fresh(), persona: fresh(), lore: fresh() };

export function setupCreate(supplied: typeof deps) {
    deps = supplied;
    try {
        const kept = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Record<Kind, Partial<Making>>>;
        for (const kind of Object.keys(makings) as Kind[]) if (kept[kind]) makings[kind] = { ...fresh(), ...kept[kind], before: null };
    } catch {
        // Nothing kept, or it cannot be read: start empty.
    }
}

export const making = (kind: Kind) => makings[kind];

export function keepMaking() {
    try {
        localStorage.setItem(STORE, JSON.stringify(makings));
    } catch {
        // Storage is full or off: it still lives while the page is open.
    }
}

/** Clears one: all of it, or only what came after the idea. */
export function startOver(kind: Kind, keepIdea = false) {
    const { idea, feel, length, fit, book } = makings[kind];
    makings[kind] = { ...fresh(), ...(keepIdea ? { idea, feel, length, fit, book } : {}) };
    keepMaking();
}

/* -- Names and what stands for them ------------------------------------------------------------------- */

/** The character of the open chat, or null (a group, or no chat). */
export function openCharacter() {
    const context = deps.context();
    if (context.groupId || context.characterId === undefined || context.getCurrentChatId() === undefined) return null;
    return context.characters[context.characterId as number] ?? null;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The name behind each stand-in, for this kind. A persona's text says {{user}} for the persona itself. */
function names(kind: Kind): [string, string][] {
    const item = makings[kind];
    if (kind === 'persona') return [['{{user}}', item.name]];
    return [...(kind === 'character' ? [['{{char}}', item.name] as [string, string]] : []), ['{{user}}', deps.context().name1]];
}

/** A text as people read it: names where SillyTavern puts them. */
export const shown = (kind: Kind, text: string) => names(kind).reduce((words, [macro, name]) => (name.trim() ? words.replaceAll(macro, name.trim()) : words), text);

/** What someone typed, with the stand-ins back, so the card still works with another persona or a new name. */
export const written = (kind: Kind, text: string) => names(kind).reduce((words, [macro, name]) => {
    if (name.trim().length < 2) return words;
    return words.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${escape(name.trim())}(?![\\p{L}\\p{N}])`, 'gu'), (_, before: string) => before + macro);
}, text);

/* -- What the AI is asked ------------------------------------------------------------------------------ */

const WORDS: Record<Part, Record<Length, number>> = {
    who: { short: 60, medium: 120, detailed: 220 },
    personality: { short: 50, medium: 100, detailed: 180 },
    talk: { short: 60, medium: 100, detailed: 160 },
    first: { short: 60, medium: 130, detailed: 250 },
    persona: { short: 50, medium: 100, detailed: 180 },
    lore: { short: 40, medium: 80, detailed: 150 },
};

const TASKS: Record<Part, string> = {
    who: 'Write who this character is: age, looks, what they do, where they live, and the one thing about their past that matters. First line exactly "Name: " and the character\'s name. Then an empty line, then the text.',
    personality: 'Write this character\'s personality: how they treat people, what they want, what they hide, their habits and their limits. Show it through what they do, not a list of adjectives.',
    talk: 'Write example lines that show how this character talks. Two or three short exchanges. Every line starts with "[USER]: " or "[CHAR]: ", and an empty line comes between exchanges.',
    first: 'Write the first message this character sends, the one that opens the story: where it happens, what [CHAR] is doing, and something [USER] can answer. Actions between *asterisks*, speech in quotes. Never say what [USER] does, thinks or says.',
    persona: 'Write the persona the user plays in the roleplay: looks, manner, what they are good and bad at, and what they want. Write about them as [USER], in the third person. First line exactly "Name: " and their name. Second line exactly "Title: " and two to four words for what they are. Then an empty line, then the text.',
    lore: 'Write one lorebook entry: a place, a thing, a group, an event or a rule of this story\'s world, as facts another writer can use. First line exactly "Name: " and what it is called. Second line exactly "Words: " and three to five words or short names, separated by commas, that people would say when it comes up. Then an empty line, then the text.',
};

const cut = (text: string | undefined, most: number) => {
    const words = String(text ?? '').trim();
    return words.length > most ? `${words.slice(0, most)}…` : words;
};

/** SillyTavern fills in {{macros}} in what it sends, so the AI reads and writes [CHAR] and [USER] instead. */
const forAi = (text: string) => text.replaceAll('{{char}}', '[CHAR]').replaceAll('{{user}}', '[USER]');
const fromAi = (text: string) => text.replaceAll('[CHAR]', '{{char}}').replaceAll('[USER]', '{{user}}');

/** The open chat's character and where the story is, for a persona or lore made to fit it. */
function fitting(kind: Kind) {
    const character = kind !== 'character' && makings[kind].fit ? openCharacter() : null;
    if (!character) return [];
    const context = deps.context();
    const real = (text: string | undefined, most: number) => cut(String(text ?? '').replaceAll('{{char}}', character.name).replaceAll('{{user}}', context.name1), most);
    const recap = currentRecap()?.text ?? context.chat.filter(message => !message.is_system).slice(-6).map(message => `${message.name}: ${cut(message.mes, 500)}`).join('\n');
    return [
        `[It must fit this story with ${character.name}]`,
        real(character.data?.description ?? character.description, 3000),
        real(character.data?.personality ?? character.personality, 1000),
        ...(recap ? ['[The story so far]', real(recap, 3000)] : []),
        '',
    ].filter((text, i) => text || i > 3);
}

function promptFor(kind: Kind, part: Part, change: string) {
    const item = makings[kind];
    const now = item.texts[part] ?? '';
    const earlier = PARTS[kind].slice(0, PARTS[kind].indexOf(part)).filter(name => item.texts[name]?.trim());
    const head = [
        ...fitting(kind),
        '[The idea]',
        item.idea.trim() || 'Anything you like. Surprise me.',
        ...(item.feel.length ? [`The feel: ${item.feel.join(', ').toLowerCase()}.`] : []),
        '',
        ...(item.name.trim() ? [`[Name] ${item.name.trim()}`, ''] : []),
        ...earlier.flatMap(name => ['[Already written]', forAi(item.texts[name]!), '']),
    ];
    const rules = [
        `- About ${WORDS[part][item.length]} words${change ? ', unless the change asks for another length' : ''}.`,
        '- Concrete and specific. No clichés, no lists of adjectives, nothing about the text itself.',
        ...(kind === 'character' ? ['- Write [CHAR] for the character and [USER] for the person who talks to them, exactly like that.'] : []),
        ...(item.name.trim() && part !== 'personality' && part !== 'talk' && part !== 'first' ? ['- Keep the name given above.'] : []),
        '- Write in the language of the idea.',
        '- Plain text only: no headings, no notes, no introduction.',
    ];
    const text = change
        ? [...head, '[The text now]', ...lead(kind, part), forAi(now), '', `Write it again with this change: ${change}`, 'Keep everything the change does not touch, and keep the same first lines.', '', TASKS[part], '', 'Rules:', ...rules]
        : [...head, TASKS[part], '', 'Rules:', ...rules];
    return text.join('\n');
}

/** The first lines a part has besides its text, as the AI writes them. */
function lead(kind: Kind, part: Part) {
    const item = makings[kind];
    if (part === 'who') return [`Name: ${item.name}`, ''];
    if (part === 'persona') return [`Name: ${item.name}`, `Title: ${item.title}`, ''];
    if (part === 'lore') return [`Name: ${item.name}`, `Words: ${item.keys.join(', ')}`, ''];
    return [];
}

/** Takes "Name:", "Title:" and "Words:" off the top of an answer; whatever is left is the text. */
function read(answer: string) {
    const found: Record<string, string> = {};
    const lines = answer.replace(/^```\w*\n?|```$/g, '').trim().split('\n');
    while (lines.length) {
        const line = lines[0].replace(/[*_#]/g, '').trim();
        const match = /^(name|title|words)\s*[:：]\s*(.*)$/i.exec(line);
        if (!match && line) break;
        if (match) found[match[1].toLowerCase()] = match[2].trim().replace(/^["“]|["”]$/g, '');
        lines.shift();
    }
    return { name: found.name, title: found.title, words: found.words, text: lines.join('\n').trim() };
}

/** The part being written right now. */
export const createRun: { busy: Kind | null } = { busy: null };

/** Writes a part, or changes the one there is. `onChange` runs when it starts and when it ends. */
export async function writePart(kind: Kind, part: Part, change: string, onChange: () => void) {
    if (!readyToAsk()) return;
    const item = makings[kind];
    createRun.busy = kind;
    onChange();
    try {
        const answer = await ask({
            systemPrompt: 'You help someone write for a roleplay: characters, personas and the world they live in. You answer with the text they asked for and nothing else.',
            prompt: promptFor(kind, part, change),
            // Room for languages that take more tokens a word.
            tokens: Math.max(400, WORDS[part][item.length] * 4 + 150),
        });
        // Stopped, or started over while it was written.
        if (answer === null || makings[kind] !== item) return;
        const got = read(answer);
        if (!got.text) throw new Error('The answer came back empty.');
        const old = item.texts[part] ?? '';
        item.before = old.trim() ? { part, text: old } : null;
        if (got.name && (part === 'who' || part === 'persona' || part === 'lore') && !item.name.trim()) item.name = got.name;
        if (got.title && part === 'persona') item.title = got.title;
        if (got.words && part === 'lore') item.keys = [...new Set(got.words.split(/[,，、]/).map(word => word.trim()).filter(Boolean))].slice(0, 8);
        item.texts[part] = written(kind, fromAi(got.text));
        keepMaking();
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Create: the part could not be written.', error);
        globalThis.toastr?.error(t('It could not be written. Check the connection and try again.'));
    } finally {
        createRun.busy = null;
        onChange();
    }
}

/* -- Saving, through SillyTavern ----------------------------------------------------------------------- */

/** SillyTavern keeps a half-written new character in this object, by field name. */
type CreateSave = Record<string, unknown>;

/** Example lines as SillyTavern's cards hold them: a <START> before each exchange. */
const examples = (text: string) => text.replace(/^(user|you)(?=\s*:)/gim, '{{user}}').trim().split(/\n\s*\n/).filter(part => part.trim()).map(part => `<START>\n${part.trim()}`).join('\n');

/** Makes the character with SillyTavern's own form and Create. Returns its avatar file name, or null when it was not made. */
export async function saveCharacter(): Promise<string | null> {
    const context = deps.context();
    const item = makings.character;
    const { createOrEditCharacter } = await import('/script.js');
    const form = context.createCharacterData as CreateSave;
    // A new character someone left half-written in SillyTavern's form comes back as it was.
    const kept = { ...form };
    const known = new Set(context.characters.map(character => character.avatar));
    const values: Record<keyof typeof CREATE_FIELDS, string> = {
        name: item.name.trim(),
        description: item.texts.who?.trim() ?? '',
        personality: item.texts.personality?.trim() ?? '',
        first_message: item.texts.first?.trim() ?? '',
        mes_example: examples(item.texts.talk ?? ''),
    };
    const blank = { creator_notes: '', post_history_instructions: '', system_prompt: '', tags: '', creator: '', character_version: '', scenario: '', depth_prompt_prompt: '', world: '', extra_books: [], alternate_greetings: [], avatar: null, extensions: {} };
    try {
        Object.assign(form, blank, values);
        document.querySelector(CREATE_CHARACTER_BUTTON)?.click();
        for (const [key, selector] of Object.entries(CREATE_FIELDS)) {
            const field = document.querySelector<HTMLInputElement>(selector);
            if (!field) throw new Error(`SillyTavern's form has no ${key}.`);
            field.value = values[key as keyof typeof values];
        }
        await createOrEditCharacter();
    } finally {
        Object.assign(form, kept);
    }
    return deps.context().characters.find(character => !known.has(character.avatar))?.avatar ?? null;
}

/** Makes the persona with SillyTavern's own command. Returns its avatar file name, or null when it was not made. */
export async function savePersona(): Promise<string | null> {
    const item = makings.persona;
    const command = deps.context().SlashCommandParser.commands['persona-create'] as { callback?: (args: Record<string, string>, value: string) => Promise<string> } | undefined;
    if (!command?.callback) throw new Error('SillyTavern has no command to make a persona.');
    return (await command.callback({ name: item.name.trim(), title: item.title.trim(), description: item.texts.persona?.trim() ?? '', select: 'false' }, '')) || null;
}

/** Adds the entry to its lorebook, a new one if it was asked for. Returns the lorebook's name, or null when it was not saved. */
export async function saveLore(): Promise<string | null> {
    const item = makings.lore;
    const context = deps.context();
    const world = await import('/scripts/world-info.js');
    const book = item.book || item.newBook.trim();
    if (!item.book && !(await world.createNewWorldInfo(book))) return null;
    const data = await context.loadWorldInfo(book);
    const entry = data && world.createWorldInfoEntry(book, data);
    if (!data || !entry) throw new Error('The lorebook could not be opened.');
    Object.assign(entry, { comment: item.name.trim(), key: [...item.keys], content: item.texts.lore?.trim() ?? '', addMemo: true });
    if (item.scope !== 'all' && item.who.length) {
        // SillyTavern names a character here by its file, without the ending.
        const files = item.who.map(avatar => avatar.replace(/\.[^.]+$/, ''));
        entry.characterFilter = document.querySelector(OLD_LORE_FILTER)
            ? { isExclude: item.scope === 'not', names: files, tags: [] }
            : files.map(name => ({ type: 'character', name, state: item.scope === 'not' ? 'excluded' : 'oneOf' }));
    }
    await world.saveWorldInfo(book, data, true);
    // Its editor, if this lorebook is the one in it, shows the new entry.
    world.reloadEditor(book);
    return book;
}
