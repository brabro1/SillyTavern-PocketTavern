// Create's saving and opening of what people have (DESIGN.md → Create). SillyTavern does all of it: its new character form,
// its /char-update, /persona-create, /persona-update and /persona-duplicate commands, and its lorebook save. Something people
// already have gets only the parts that differ.
import { CREATE_CHARACTER_BUTTON, CREATE_FIELDS, OLD_LORE_FILTER } from '../st/selectors.ts';
import { changes, isBook, isOpening, partChanged, partsOf, written } from './create.ts';
import type { Kind, Making, Original, Part } from './create.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupCreateSave(supplied: typeof deps) {
    deps = supplied;
}

/** One of SillyTavern's slash commands, run directly: its texts may hold anything, quotes and macros included. */
async function command(name: string, args: Record<string, string>) {
    const found = deps.context().SlashCommandParser.commands[name] as { callback?: (args: Record<string, string>, value: string) => Promise<string> } | undefined;
    if (!found?.callback) throw new Error(`SillyTavern has no /${name}.`);
    return (await found.callback(args, '')) || null;
}

/* -- Opening one people have --------------------------------------------------------------------------- */

type Found = { of: string; book?: string; name: string } & Original;

export async function findCharacter(avatar: string): Promise<Found | null> {
    const { unshallowCharacter } = await import('/script.js');
    const at = deps.context().characters.findIndex(character => character.avatar === avatar);
    if (at < 0) return null;
    // With lazy loading, SillyTavern keeps only a character's name until it is needed.
    await unshallowCharacter(String(at));
    const character = deps.context().characters[at];
    const data = character.data ?? {};
    const greetings = (data.alternate_greetings ?? []).map((text, i) => [`opening-${i + 1}` as Part, text] as const);
    return {
        of: avatar,
        name: character.name,
        title: '',
        keys: [],
        openings: greetings.map(([part]) => part),
        texts: {
            who: data.description ?? character.description ?? '',
            personality: data.personality ?? character.personality ?? '',
            scenario: data.scenario ?? character.scenario ?? '',
            talk: data.mes_example ?? character.mes_example ?? '',
            first: data.first_mes ?? character.first_mes ?? '',
            note: data.creator_notes ?? character.creatorcomment ?? '',
            tags: (data.tags ?? character.tags ?? []).join(', '),
            ...Object.fromEntries(greetings),
        },
    };
}

export function findPersona(avatar: string): Found | null {
    const { personas, persona_descriptions: descriptions } = deps.context().powerUserSettings;
    if (!(avatar in personas)) return null;
    return { of: avatar, name: personas[avatar], title: descriptions[avatar]?.title ?? '', keys: [], openings: [], texts: { persona: descriptions[avatar]?.description ?? '' } };
}

export async function findEntry(book: string, uid: string): Promise<Found | null> {
    const entry = (await deps.context().loadWorldInfo(book))?.entries[uid];
    if (!entry) return null;
    return { of: uid, book, name: String(entry.comment || (entry.key ?? [])[0] || ''), title: '', keys: [...(entry.key ?? [])], openings: [], texts: { lore: String(entry.content ?? '') } };
}

/** A lorebook's entries, in the order SillyTavern shows them. */
export async function entriesOf(book: string) {
    const entries = (await deps.context().loadWorldInfo(book))?.entries ?? {};
    return Object.entries(entries).sort(([, a], [, b]) => (a.displayIndex ?? 0) - (b.displayIndex ?? 0))
        .map(([uid, entry]) => ({ uid, name: String(entry.comment || (entry.key ?? [])[0] || ''), text: String(entry.content ?? '') }));
}

/* -- Saving something new ------------------------------------------------------------------------------- */

/** SillyTavern keeps a half-written new character in this object, by field name. */
type CreateSave = Record<string, unknown>;

/** Example lines as SillyTavern's cards hold them: a <START> before each exchange. Lines that have theirs stay as they are. */
const examples = (text: string) => (/^<START>/im.test(text) ? text : text.replace(/^(user|you)(?=\s*:)/gim, '{{user}}').trim().split(/\n\s*\n/).filter(part => part.trim()).map(part => `<START>\n${part.trim()}`).join('\n'));

const textOf = (item: Making, part: Part) => item.texts[part]?.trim() ?? '';
const openingsOf = (item: Making) => item.openings.map(part => item.texts[part] ?? '').filter(text => text.trim());

/** Makes the character with SillyTavern's own form and Create. Returns its avatar file name, or null when it was not made. */
async function newCharacter(item: Making): Promise<string | null> {
    const context = deps.context();
    const { createOrEditCharacter } = await import('/script.js');
    const form = context.createCharacterData as CreateSave;
    // A new character someone left half-written in SillyTavern's form comes back as it was.
    const kept = { ...form };
    const known = new Set(context.characters.map(character => character.avatar));
    const values: Record<keyof typeof CREATE_FIELDS, string> = {
        name: item.name.trim(),
        description: textOf(item, 'who'),
        personality: textOf(item, 'personality'),
        scenario: textOf(item, 'scenario'),
        first_message: textOf(item, 'first'),
        mes_example: examples(textOf(item, 'talk')),
        creator_notes: textOf(item, 'note'),
        tags: textOf(item, 'tags'),
    };
    const blank = { post_history_instructions: '', system_prompt: '', creator: '', character_version: '', depth_prompt_prompt: '', world: '', extra_books: [], alternate_greetings: openingsOf(item), avatar: null, extensions: {} };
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
    const made = deps.context().characters.find(character => !known.has(character.avatar))?.avatar ?? null;
    if (made && item.picture) await command('char-update', { char: made, avatar: item.picture, avatarPromptResize: 'false' });
    return made;
}

/** Your persona's name, what others know about you, and its picture ('' keeps what is there). */
export const savePersona = (avatar: string, { name, about, picture }: { name: string; about: string; picture: string }) => command('persona-update', {
    persona: avatar, name, description: about, ...(picture ? { avatar: picture, avatarPromptResize: 'false' } : {}),
});

const newPersona = (item: Making) => command('persona-create', {
    name: item.name.trim(), title: item.title.trim(), description: textOf(item, 'persona'), select: 'false',
    ...(item.picture ? { avatar: item.picture, avatarPromptResize: 'false' } : {}),
});

/** Adds the entry, or all of a new lorebook's, to its lorebook, a new one if it was asked for. Returns the lorebook's name, or null when it was not saved. */
async function newEntries(item: Making): Promise<string | null> {
    const context = deps.context();
    const world = await import('/scripts/world-info.js');
    const book = item.book || item.newBook.trim();
    if (!item.book && !(await world.createNewWorldInfo(book))) return null;
    const data = await context.loadWorldInfo(book);
    if (!data) throw new Error('The lorebook could not be opened.');
    const all = isBook('lore', item)
        ? partsOf('lore', item).filter(part => textOf(item, part)).map(part => ({ ...item.entries[part]!, text: textOf(item, part) }))
        : [{ name: item.name, keys: item.keys, always: false, text: textOf(item, 'lore') }];
    for (const one of all) {
        const entry = world.createWorldInfoEntry(book, data);
        if (!entry) throw new Error('The entry could not be made.');
        // The overview is in every message, before the entries that come and go.
        Object.assign(entry, { comment: one.name.trim(), key: [...one.keys], content: one.text, addMemo: true, ...(one.always ? { constant: true, order: 10 } : {}) });
        if (item.scope === 'all' || !item.who.length) continue;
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

/* -- Saving changes ------------------------------------------------------------------------------------- */

/** /char-update's name for each part. */
const CHARACTER_ARGS: [Part, string][] = [['who', 'description'], ['personality', 'personality'], ['scenario', 'scenario'], ['talk', 'messageExamples'], ['first', 'firstMessage'], ['note', 'creatorNotes'], ['tags', 'tags']];

/** Writes what differs to this character: `avatar` is the one itself, or its copy. */
async function changeCharacter(item: Making, avatar: string) {
    const args: Record<string, string> = {};
    for (const [part, arg] of CHARACTER_ARGS) if (partChanged('character', item, part)) args[arg] = part === 'talk' ? examples(textOf(item, part)) : textOf(item, part);
    if (item.picture) Object.assign(args, { avatar: item.picture, avatarPromptResize: 'false' });
    if (changes('character', item).some(part => isOpening(part as Part))) {
        // /char-update cannot write these; this is the endpoint it uses (AGENTS.md → Rules, 1).
        const response = await fetch('/api/characters/merge-attributes', {
            method: 'POST',
            headers: deps.context().getRequestHeaders(),
            body: JSON.stringify({ avatar, data: { alternate_greetings: openingsOf(item) } }),
        });
        if (!response.ok) throw new Error(`The other openings were not saved (${response.status}).`);
        // With nothing else to write, the same text again makes SillyTavern read the character anew.
        if (!Object.keys(args).length) args.description = item.original!.texts.who ?? '';
    }
    return Object.keys(args).length ? command('char-update', { char: avatar, ...args }) : avatar;
}

async function changePersona(item: Making, avatar: string) {
    const args: Record<string, string> = {};
    if (partChanged('persona', item, 'persona')) args.description = textOf(item, 'persona');
    if (item.title !== item.original!.title) args.title = item.title.trim();
    if (item.picture) Object.assign(args, { avatar: item.picture, avatarPromptResize: 'false' });
    return Object.keys(args).length ? command('persona-update', { persona: avatar, ...args }) : avatar;
}

async function changeEntry(item: Making) {
    const world = await import('/scripts/world-info.js');
    const data = await deps.context().loadWorldInfo(item.book);
    const entry = data?.entries[item.of];
    if (!data || !entry) throw new Error('The entry is no longer there.');
    if (partChanged('lore', item, 'lore')) entry.content = textOf(item, 'lore');
    if (item.keys.join('\n') !== item.original!.keys.join('\n')) entry.key = [...item.keys];
    await world.saveWorldInfo(item.book, data, true);
    world.reloadEditor(item.book);
    return item.book;
}

/** A copy made by SillyTavern, with everything Create does not show, for the changes to go to. */
async function copyOf(kind: Kind, item: Making) {
    if (kind === 'persona') return command('persona-duplicate', { persona: item.of, select: 'false' });
    const { duplicateCharacter, getCharacters } = await import('/script.js');
    const made = String((await duplicateCharacter({ avatar: item.of, silent: true })) || '') || null;
    if (made && !deps.context().characters.some(character => character.avatar === made)) await getCharacters();
    return made;
}

/** Saves it. Returns what was made or changed (an avatar file name, a lorebook's name), or null when SillyTavern did not. */
export async function save(kind: Kind, item: Making, asNew = false): Promise<string | null> {
    if (!item.of) return kind === 'character' ? newCharacter(item) : kind === 'persona' ? newPersona(item) : newEntries(item);
    if (kind === 'lore') return changeEntry(item);
    const target = asNew ? await copyOf(kind, item) : item.of;
    if (!target) return null;
    return kind === 'character' ? changeCharacter(item, target) : changePersona(item, target);
}

/** The text a card takes in every request, as SillyTavern counts it. */
export async function tokensOf(kind: Kind, item: Making) {
    // A lorebook's entries come and go with their words; only its overview is always there.
    const parts: Part[] = kind === 'character' ? ['who', 'personality', 'scenario'] : kind === 'persona' ? [kind] : partsOf(kind, item).filter(part => item.entries[part]?.always);
    const text = parts.map(part => textOf(item, part)).filter(Boolean).map(text => written(kind, item, text)).join('\n');
    return text ? deps.context().getTokenCountAsync(text) : 0;
}
