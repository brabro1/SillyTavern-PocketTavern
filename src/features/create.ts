// What Create is making (DESIGN.md → Create): the new character, persona and lorebook entry, and the ones people already
// have that they are improving, with every part's text and its versions. Asking the AI is in create-ai.ts, saving in
// create-save.ts. Kept in the browser until saved.
import { createOptions } from './create-options.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export type Kind = 'character' | 'persona' | 'lore';
export type Length = 'short' | 'medium' | 'detailed';
export type Scope = 'all' | 'only' | 'not';
/** Another opening has a number of its own; every other part is there once. */
export type Part = 'who' | 'personality' | 'scenario' | 'talk' | 'first' | `opening-${number}` | 'note' | 'tags' | 'persona' | 'lore' | `entry-${number}`;

/** What the plan of a character or a persona says, by the question it answers. */
export type PlanField = 'concept' | 'looks' | 'past' | 'known' | 'wants' | 'fears' | 'hides' | 'clash' | 'own' | 'voice' | 'tie' | 'start' | 'good' | 'bad' | 'noticed';
/** The plan's questions, in the order they are asked. */
export const PLAN: Record<Exclude<Kind, 'lore'>, PlanField[]> = {
    character: ['concept', 'looks', 'past', 'wants', 'fears', 'hides', 'clash', 'own', 'voice', 'tie', 'start'],
    persona: ['concept', 'looks', 'noticed', 'known', 'good', 'bad'],
};
/** One entry of a new lorebook: what it is about comes from the plan; `always` is the one every message has. */
export type Planned = { name: string; about: string; keys: string[]; always: boolean };

/** What of one you already have can be put back: how it was when it was opened here. */
export type Original = { title: string; texts: Partial<Record<Part, string>>; openings: Part[]; keys: string[] };

/** Something being made or improved. `{{char}}` and `{{user}}` stand in its texts; people see the names (shown() and written()). */
export type Making = {
    /** The one it improves: an avatar file, or an entry's number in `book`. Empty for something new. */
    of: string;
    idea: string;
    feel: string[];
    length: Length;
    /** Made to fit the character of the open chat. */
    fit: boolean;
    /** Who they are to you, how the story is told, its tense and language, what to mind, whose world it shares. */
    tie: string;
    told: '' | 'third' | 'first' | 'second';
    tense: '' | 'present' | 'past';
    language: string;
    mind: string;
    like: string;
    /** The parts that are not drafted (or improved) with the rest. */
    skip: Part[];
    /** What should be better, for one you have. */
    goals: string[];
    better: string;
    /** Where it is: the idea, the plan made from it, or the thing itself. One you have is always the last. */
    step: 'idea' | 'plan' | 'card';
    plan: Partial<Record<PlanField, string>>;
    /** Written under short headings, or as running text. */
    form: 'sections' | 'prose';
    /** How many entries a new lorebook gets; 1 is a single entry, which has no plan. */
    count: number;
    entries: Partial<Record<Part, Planned>>;
    open: Part | null;
    name: string;
    /** A persona's title. */
    title: string;
    texts: Partial<Record<Part, string>>;
    versions: Partial<Record<Part, { list: string[]; at: number }>>;
    openings: Part[];
    /** The words that bring a lorebook entry up. */
    keys: string[];
    /** The lorebook it goes in, or '' for a new one called `newBook`. */
    book: string;
    newBook: string;
    scope: Scope;
    /** The characters its scope is about (avatar file names). */
    who: string[];
    /** A new picture (a data URL), or ''. */
    picture: string;
    original: Original | null;
    /** When it was last worked on. */
    used: number;
};

export const FEELS = ['Warm', 'Funny', 'Dark', 'Mysterious', 'Romantic', 'Epic', 'Cozy', 'Tense', 'Sad', 'Strange'];
/** The parts a draft or an improvement leaves out unless they are picked: they cost time and are seldom missed. */
const EXTRAS: Part[] = ['note', 'tags'];
/** Versions kept for each part, and things people have that are kept half-improved. */
const VERSIONS = 10;
const KEPT = 12;
/** A new one as the settings say it starts. */
const fresh = (kind?: Kind): Making => {
    const { length, form, told, tense, language, mind, extras, count } = createOptions();
    return {
        of: '', idea: '', feel: [], length, fit: true, tie: '', told, tense, language, mind, like: '', skip: extras ? [] : [...EXTRAS], goals: [], better: '',
        step: 'idea', plan: {}, form, count: kind === 'lore' ? Math.max(1, Math.round(count)) : 1, entries: {}, open: null, name: '', title: '', texts: {}, versions: {}, openings: [], keys: [], book: '', newBook: '', scope: 'all', who: [], picture: '', original: null, used: 0,
    };
};

/** Every one that is not saved yet: a new one under its kind, one you have under its kind and what it is. */
const STORE = 'pt-create';
/** Their pictures, apart: they are large, and the rest is written at every key. */
const PICTURES = 'pt-create-pictures';
let makings: Record<string, Making> = {};

const keyOf = (kind: Kind, item?: Pick<Making, 'of' | 'book'>) => (item?.of ? `${kind}:${kind === 'lore' ? `${item.book}:` : ''}${item.of}` : kind);

export function setupCreate(supplied: typeof deps) {
    deps = supplied;
    try {
        const kept = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, Partial<Making>>;
        const pictures = JSON.parse(localStorage.getItem(PICTURES) ?? '{}') as Record<string, string>;
        makings = Object.fromEntries(Object.entries(kept).map(([key, item]) => [key, { ...fresh(), ...(item.of ? { step: 'card' as const } : {}), ...item, picture: pictures[key] ?? '' }]));
    } catch {
        // Nothing kept, or it cannot be read: start empty.
        makings = {};
    }
}

/** The new one of this kind. */
export const making = (kind: Kind): Making => (makings[kind] ??= fresh(kind));

/** The settings changed: a new one nobody has started on begins as they say now. */
export function startAsSet() {
    for (const kind of ['character', 'persona', 'lore'] as Kind[]) {
        const item = makings[kind];
        if (item && !item.idea.trim() && !item.name.trim() && !Object.keys(item.plan).length && !Object.keys(item.entries).length && !Object.values(item.texts).some(text => text?.trim())) delete makings[kind];
    }
    keepMaking();
}

/** The ones people have with changes that are not saved, last worked on first. */
export const unsaved = (kind: Kind) => Object.entries(makings)
    .filter(([key, item]) => key.startsWith(`${kind}:`) && item.of && isChanged(kind, item))
    .map(([, item]) => item)
    .sort((a, b) => b.used - a.used);

/** Whether this is still what is being made: it was not saved or started over in the meantime. */
export const isLive = (kind: Kind, item: Making) => makings[keyOf(kind, item)] === item;

export function keepMaking() {
    const kept = Object.entries(makings);
    // One you have is kept only while it has changes, and not forever.
    const spare = kept.filter(([key, item]) => item.of && !isChanged(key.split(':')[0] as Kind, item)).map(([key]) => key);
    const old = kept.filter(([key, item]) => item.of && !spare.includes(key)).sort(([, a], [, b]) => b.used - a.used).slice(KEPT).map(([key]) => key);
    try {
        localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(kept.filter(([key]) => !spare.includes(key) && !old.includes(key)).map(([key, item]) => [key, { ...item, picture: '' }]))));
    } catch {
        // Storage is full or off: it still lives while the page is open.
    }
}

/** Sets or takes away its new picture. */
export function setPicture(item: Making, picture: string) {
    item.picture = picture;
    item.used = Date.now();
    keepMaking();
    keepPictures();
}

function keepPictures() {
    try {
        localStorage.setItem(PICTURES, JSON.stringify(Object.fromEntries(Object.entries(makings).filter(([, item]) => item.picture).map(([key, item]) => [key, item.picture]))));
    } catch {
        // Too large to keep: it still lives while the page is open.
    }
}

/** Clears a new one: all of it, or only what came after the idea. */
export function startOver(kind: Kind, keepIdea = false) {
    const { idea, feel, length, fit, tie, told, tense, language, mind, like, skip, book, form, count } = making(kind);
    makings[kind] = { ...fresh(kind), ...(keepIdea ? { idea, feel, length, fit, tie, told, tense, language, mind, like, skip, book, form, count } : {}) };
    keepMaking();
    keepPictures();
}

/** After an entry is saved: the next one, with the same lorebook, feel and who it is for. */
export function nextLike(item: Making, book: string) {
    const { feel, length, fit, told, tense, language, mind, like, scope, who, form } = item;
    makings.lore = { ...fresh(), feel, length, fit, told, tense, language, mind, like, scope, who, form, book };
    keepMaking();
}

/** Forgets one: it was saved. */
export function forget(kind: Kind, item: Making) {
    if (item.of) delete makings[keyOf(kind, item)];
    else startOver(kind);
    keepMaking();
    keepPictures();
}

/* -- One you have ------------------------------------------------------------------------------------- */

/** Opens one people have, as SillyTavern has it now. What was changed here and not saved is still changed. */
export function improve(kind: Kind, found: { of: string; book?: string; name: string } & Original): Making {
    const key = keyOf(kind, { of: found.of, book: found.book ?? '' });
    const had = makings[key];
    const original: Original = { title: found.title, texts: found.texts, openings: found.openings, keys: found.keys };
    // Its own language and way of telling stay.
    const plain: Making = Object.assign(fresh(), { told: '', tense: '', language: '' });
    const item: Making = { ...plain, ...had, of: found.of, book: found.book ?? '', name: found.name, step: 'card', original, used: Date.now() };
    const was = had?.original;
    if (!was || !isChanged(kind, had)) {
        Object.assign(item, { title: found.title, texts: { ...found.texts }, openings: [...found.openings], keys: [...found.keys], versions: {}, open: item.open, skip: [...found.openings, ...EXTRAS], goals: ['All a good one has'] });
    } else {
        // Changed somewhere else since: a part nobody touched here follows it.
        for (const part of new Set([...Object.keys(found.texts), ...Object.keys(was.texts)]) as Set<Part>) {
            if ((item.texts[part] ?? '') !== (was.texts[part] ?? '')) continue;
            item.texts[part] = found.texts[part] ?? '';
            delete item.versions[part];
        }
        if (item.title === was.title) item.title = found.title;
        if (item.keys.join() === was.keys.join()) item.keys = [...found.keys];
        if (item.openings.join() === was.openings.join()) item.openings = [...found.openings];
    }
    item.open ??= kind === 'character' ? null : kind;
    makings[key] = item;
    keepMaking();
    return item;
}

/** One you have, back as it was when it was opened. */
export function putBack(item: Making) {
    const { original } = item;
    if (!original) return;
    Object.assign(item, { title: original.title, texts: { ...original.texts }, openings: [...original.openings], keys: [...original.keys], versions: {}, picture: '' });
    keepMaking();
    keepPictures();
}

/* -- Parts --------------------------------------------------------------------------------------------- */

/** Whether it is a whole new lorebook, not one entry. */
export const isBook = (kind: Kind, item: Making) => kind === 'lore' && !item.of && item.count > 1;

/** Its parts, in the order they show. */
export function partsOf(kind: Kind, item: Making): Part[] {
    if (isBook(kind, item)) return Object.keys(item.entries) as Part[];
    if (kind !== 'character') return [kind];
    return ['who', 'personality', 'scenario', 'talk', 'first', ...item.openings, 'note', 'tags'];
}

export const isOpening = (part: Part): part is `opening-${number}` => part.startsWith('opening-');

/** Whether a part of one you have is no longer how it was. A name in place of its stand-in is no change. */
export function partChanged(kind: Kind, item: Making, part: Part) {
    const now = item.texts[part] ?? '';
    const was = item.original?.texts[part] ?? '';
    return now !== was && written(kind, item, now) !== written(kind, item, was);
}

/** The parts that differ, with the title, the words, the openings' number and the picture counted as one each. */
export function changes(kind: Kind, item: Making): string[] {
    const { original } = item;
    if (!original) return [];
    const parts = new Set([...partsOf(kind, item), ...original.openings]);
    return [
        ...[...parts].filter(part => partChanged(kind, item, part) || (isOpening(part) && original.openings.includes(part) && !item.openings.includes(part))),
        ...(item.title !== original.title ? ['title'] : []),
        ...(item.keys.join('\n') !== original.keys.join('\n') ? ['keys'] : []),
        ...(item.picture ? ['picture'] : []),
    ];
}

const isChanged = (kind: Kind, item: Making) => changes(kind, item).length > 0;

export function addOpening(item: Making): Part {
    const last = Math.max(0, ...[...item.openings, ...(item.original?.openings ?? [])].map(part => Number(part.slice(8))));
    const part: Part = `opening-${last + 1}`;
    item.openings.push(part);
    item.open = part;
    keepMaking();
    return part;
}

export function removeOpening(item: Making, part: Part) {
    item.openings = item.openings.filter(other => other !== part);
    delete item.texts[part];
    delete item.versions[part];
    if (item.open === part) item.open = null;
    keepMaking();
}

/** One more entry in the plan of a lorebook, or one less. */
export function addEntry(item: Making, entry: Planned = { name: '', about: '', keys: [], always: false }): Part {
    const last = Math.max(0, ...Object.keys(item.entries).map(part => Number(part.slice(6))));
    const part: Part = `entry-${last + 1}`;
    item.entries[part] = entry;
    keepMaking();
    return part;
}

export function removeEntry(item: Making, part: Part) {
    delete item.entries[part];
    delete item.texts[part];
    delete item.versions[part];
    if (item.open === part) item.open = null;
    keepMaking();
}

/** What someone types goes to the version that shows; version 1 of one you have stays how it was. */
export function typed(item: Making, part: Part, text: string) {
    const versions = item.versions[part];
    const was = item.original?.texts[part];
    if (versions && !(versions.at === 0 && was?.trim())) versions.list[versions.at] = text;
    else if (was?.trim()) {
        const list = [...(versions?.list ?? [was]), text];
        if (list.length > VERSIONS) list.splice(1, 1);
        item.versions[part] = { list, at: list.length - 1 };
    }
    item.texts[part] = text;
    item.used = Date.now();
    keepMaking();
}

/** A new version from the AI, after the one it came from. */
export function addVersion(item: Making, part: Part, text: string) {
    const now = item.texts[part] ?? '';
    const list = [...(item.versions[part]?.list ?? (now.trim() ? [now] : [])), text];
    // The oldest goes, but never how it was.
    if (list.length > VERSIONS) list.splice(item.original?.texts[part]?.trim() ? 1 : 0, 1);
    item.versions[part] = { list, at: list.length - 1 };
    item.texts[part] = text;
    item.used = Date.now();
    keepMaking();
}

export function showVersion(item: Making, part: Part, at: number) {
    const versions = item.versions[part];
    if (!versions?.list[at] && versions?.list[at] !== '') return;
    versions.at = at;
    item.texts[part] = versions.list[at];
    keepMaking();
}

/** What a part's text is compared with: how it was, or the version before this one. */
export function comparedWith(item: Making, part: Part): string | null {
    const versions = item.versions[part];
    const was = item.original?.texts[part];
    if (was?.trim()) return was === item.texts[part] ? null : was;
    return versions && versions.at > 0 ? versions.list[versions.at - 1] : null;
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
function names(kind: Kind, item: Making): [string, string][] {
    if (kind === 'persona') return [['{{user}}', item.name]];
    return [...(kind === 'character' ? [['{{char}}', item.name] as [string, string]] : []), ['{{user}}', deps.context().name1]];
}

/** A text as people read it: names where SillyTavern puts them. */
export const shown = (kind: Kind, item: Making, text: string) => names(kind, item).reduce((words, [macro, name]) => (name.trim() ? words.replace(new RegExp(escape(macro), 'gi'), () => name.trim()) : words), text);

/** What someone typed, with the stand-ins back, so the card still works with another persona or a new name. */
export const written = (kind: Kind, item: Making, text: string) => names(kind, item).reduce((words, [macro, name]) => {
    if (name.trim().length < 2) return words;
    return words.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${escape(name.trim())}(?![\\p{L}\\p{N}])`, 'gu'), (_, before: string) => before + macro);
}, text);
