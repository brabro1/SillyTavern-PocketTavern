// The lorebook assistant (DESIGN.md → Lorebooks → The assistant): the talk about a lorebook, the changes it proposed, and what
// became of them. It asks only when something is sent, and changes nothing that was not accepted. The idea of blocks to accept one
// by one, of a list to read from and of telling it what was refused comes from SillyTavern-WorldInfo-Workspace by Alamion (MIT).
import { ask, readyToAsk, stopAsking } from '../ask.ts';
import { fromAi } from '../create-prompts.ts';
import { readAnswer } from './assistant-answer.ts';
import { findEntries, questionFor } from './assistant-ask.ts';
import { addEntry, allEntries, changeEntry, entryOf, folderField, folderOf, openBook, removeEntries } from './book.ts';
import { fieldsFor, valuesOf } from './fields.ts';
import { loreOptions, newEntryValues } from './options.ts';
import { clean, nameOf } from './order.ts';
import type { Block, Op } from './assistant-answer.ts';
import type { Reading } from './assistant-ask.ts';
import type { LoreEntry } from './book.ts';
import type { AppDeps } from '../../core/deps.ts';
import type { LoreValues } from './fields.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> & {
    /** The latest messages of the open chat, oldest first, and the character's card. */
    chat: () => string[]; card: () => string;
    /** Something was said, or it started or stopped. */
    onChange: () => void;
} = null!;

export function setupAssistant(supplied: typeof deps) {
    deps = supplied;
}

/** A proposed change. `state`: waiting, taken, refused, or taken back; `why` says why it cannot be made. */
export type Change = {
    op: Op; uid?: number; name: string;
    title?: string; keys?: string[]; second?: string[]; content?: string; folder?: string; set: Partial<LoreValues>;
    state: 'open' | 'taken' | 'refused' | 'back'; why?: string;
    /** Takes much of a text away, or the whole entry: asked for by itself. */
    heavy?: boolean;
    /** There is an entry with this name already. */
    twin?: boolean;
    /** What it takes to take it back. */
    made?: number; before?: Partial<LoreEntry>; after?: Partial<LoreEntry>;
};
export type Turn = { you: boolean; text: string; about?: number[]; changes?: Change[]; reading?: Reading; broken?: boolean; cut?: boolean };

/** What is being done now, for which lorebook; `reads` counts the entries it asked for. */
export const assistantRun = { book: '', reads: 0, failed: '' };
let stopped = false;

/* -- Kept in this browser, a talk for each lorebook ----------------------------------------------------- */

const KEY = 'pt_lore_talks';
const TURNS = 40;
const BOOKS = 12;
let talks: Record<string, Turn[]> | null = null;

function all() {
    if (talks) return talks;
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
        talks = saved && typeof saved === 'object' ? saved as Record<string, Turn[]> : {};
    } catch {
        talks = {};
    }
    return talks;
}

export const talkOf = (book: string): Turn[] => (Array.isArray(all()[book]) ? all()[book] : []);

function keep(book: string, turns: Turn[]) {
    // The latest talked about comes last; the oldest go.
    const { [book]: _was, ...rest } = all();
    talks = { ...rest, ...(turns.length ? { [book]: turns.slice(-TURNS) } : {}) };
    for (const old of Object.keys(talks).slice(0, -BOOKS)) delete talks[old];
    try {
        localStorage.setItem(KEY, JSON.stringify(talks));
    } catch {
        // No room left: it stays until the page is reloaded.
    }
}

export function talkMoved(from: string, to: string) {
    const turns = talkOf(from);
    keep(from, []);
    if (to && turns.length) keep(to, turns);
}
export function startOver(book: string) {
    assistantRun.failed = '';
    keep(book, []);
}

/* -- From an answer to changes -------------------------------------------------------------------------- */

/** What the entry is now, where the change says something else. */
export function changedFields(change: Change, entry: LoreEntry | null): Partial<LoreEntry> {
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const fields: Partial<LoreEntry> = {};
    if (change.title !== undefined) fields.comment = change.title;
    if (change.keys) fields.key = change.keys;
    if (change.second) Object.assign(fields, { keysecondary: change.second, selective: true });
    if (change.content !== undefined) fields.content = change.content;
    if (change.folder !== undefined && change.folder !== (entry ? folderOf(entry) : '')) Object.assign(fields, folderField(entry ?? {}, change.folder));
    for (const [key, value] of Object.entries(change.set)) if (!entry || !same(valuesOf(entry)[key as keyof LoreValues], value)) Object.assign(fields, fieldsFor(key, value, entry ?? {} as LoreEntry));
    if (entry) for (const key of Object.keys(fields)) if (same(fields[key], entry[key])) delete fields[key];
    return fields;
}

function changeOf(block: Block, entries: LoreEntry[], reading: Reading, macros: string): Change | null {
    const back = (text: string | undefined) => (text === undefined ? undefined : fromAi(text, macros));
    const { op, id, set, folder } = block;
    const change: Change = { op, name: '', title: back(block.title), keys: block.keys?.map(key => fromAi(key, macros)), second: block.second?.map(key => fromAi(key, macros)), content: back(block.content), folder, set, state: 'open' };
    if (op === 'new') {
        change.name = change.title!;
        change.twin = entries.some(entry => clean(entry.comment) === clean(change.title!));
        return change;
    }
    // Some answer with the name in place of the ID.
    const entry = entries.find(one => `e${one.uid}` === id.toLowerCase()) ?? entries.find(one => clean(nameOf(one)) === clean(id));
    if (!entry) return { ...change, name: change.title ?? id, why: 'It names an entry that is not here.' };
    change.uid = entry.uid;
    change.name = nameOf(entry);
    const read = reading.whole.some(one => one.uid === entry.uid);
    if (!read && (op === 'delete' || change.content !== undefined)) return { ...change, why: 'It had not read this entry. Ask it to read it first.' };
    if (op === 'delete') return { ...change, heavy: true };
    if (!Object.keys(changedFields(change, entry)).length) return null;
    change.heavy = change.content !== undefined && !!entry.content.trim() && (!change.content.trim() || (entry.content.length > 160 && change.content.length < entry.content.length * 0.5));
    return change;
}

/** What it said before, with what became of its changes, so it does not propose again what was refused. */
function said(turn: Turn) {
    const names = (state: Change['state'][]) => (turn.changes ?? []).filter(change => state.includes(change.state) && !change.why).map(change => `${change.op} "${change.name}"`).join(', ');
    const notes = [['Accepted', names(['taken'])], ['Refused', names(['refused', 'back'])], ['Not decided', names(['open'])]].filter(([, list]) => list).map(([what, list]) => `${what}: ${list}.`);
    const text = turn.text.length > 1600 ? `${turn.text.slice(0, 1600)}…` : turn.text;
    return [text, notes.length ? `(You proposed changes. ${notes.join(' ')})` : ''].filter(Boolean).join('\n');
}

/** How many times it may ask for more entries before it has to answer. */
const ROUNDS = 3;
const ANSWER = 2500;

export const assistantBusy = () => !!assistantRun.book;

/** Sends something about the open lorebook. False when the AI cannot be asked now, so the words stay in the field. */
export function sendToAssistant(words: string, about: number[]) {
    const book = openBook();
    if (!book || !words.trim() || assistantBusy() || !readyToAsk()) return false;
    keep(book, [...talkOf(book), { you: true, text: words.trim(), about }]);
    void answer(book);
    return true;
}

/** Asks again for the last thing said, in place of the answer it got. */
export function askAgain() {
    const book = openBook();
    const turns = talkOf(book);
    const last = turns.findLastIndex(turn => turn.you);
    if (last < 0 || assistantBusy() || !readyToAsk()) return;
    keep(book, turns.slice(0, last + 1));
    void answer(book);
}

export function stopAssistant() {
    stopped = true;
    stopAsking();
}

async function answer(book: string) {
    const turns = talkOf(book);
    const now = turns.at(-1)!;
    const entries = allEntries();
    const options = loreOptions();
    const macros = entries.map(entry => `${entry.content} ${entry.key.join(' ')}`).join(' ');
    const context = deps.context();
    const limit = Number(context.mainApi === 'openai' ? context.chatCompletionSettings?.openai_max_context : context.maxContext) || 8192;
    // Another connection has its own limit, which nobody can ask for: what was chosen is taken.
    const fits = options.profile ? 32000 : limit;
    const room = Math.max(1500, Math.min(Number(options.reads) || Infinity, fits - ANSWER - 500));
    const asked = new Set<number>();
    stopped = false;
    Object.assign(assistantRun, { book, reads: 0, failed: '' });
    deps.onChange();
    try {
        // The entries it proposed to change last stay whole, so "make it shorter" knows which one.
        const lately = turns.slice(0, -1).findLast(turn => turn.changes?.length)?.changes?.flatMap(change => change.made ?? change.uid ?? []) ?? [];
        for (let round = 0; ; round++) {
            const { systemPrompt, prompt, reading } = questionFor({
                entries, name: book, about: now.about ?? [], asked: [...asked, ...lately], words: round < ROUNDS ? now.text : `${now.text}\n\n(Answer now with what you have read.)`,
                chat: options.chat ? deps.chat() : [], card: options.card ? deps.card() : '',
                said: turns.slice(0, -1).slice(-8).map(turn => ({ you: turn.you, text: said(turn) })), talk: options.talk, told: options.told, room,
            });
            const reply = await ask({ systemPrompt, prompt, tokens: ANSWER, profile: options.profile });
            if (reply === null || stopped) return;
            const got = readAnswer(reply);
            const wanted = [...entries.filter(entry => got.reads.some(id => id.toLowerCase() === `e${entry.uid}` || clean(id) === clean(nameOf(entry)))), ...got.finds.flatMap(words => findEntries(entries, words))]
                .map(entry => entry.uid).filter(uid => !reading.whole.some(one => one.uid === uid));
            if (wanted.length && !got.blocks.length && round < ROUNDS) {
                for (const uid of wanted) asked.add(uid);
                assistantRun.reads = asked.size;
                deps.onChange();
                continue;
            }
            const changes = options.talk ? [] : got.blocks.map(block => changeOf(block, entries, reading, macros)).filter((change): change is Change => !!change);
            const text = fromAi(got.words, macros);
            if (!text && !changes.length && !got.broken && !got.cut) throw new Error('The answer came back empty.');
            keep(book, [...talkOf(book), { you: false, text, changes, reading, broken: got.broken > 0, cut: got.cut }]);
            return;
        }
    } catch (error) {
        console.warn('[Pocket Tavern]', 'The lorebook assistant got no answer.', error);
        assistantRun.failed = book;
    } finally {
        assistantRun.book = '';
        deps.onChange();
    }
}

/* -- Accept, refuse, take back -------------------------------------------------------------------------- */

/** What is said when a change can no longer be made or taken back, or '' when it was. */
export async function takeChange(change: Change): Promise<string> {
    if (change.state === 'taken') return '';
    if (change.op === 'new') {
        const values = { ...newEntryValues(), ...change.set };
        const start: Partial<LoreEntry> = {};
        for (const [key, value] of Object.entries(values)) Object.assign(start, fieldsFor(key, value, {} as LoreEntry));
        const uid = await addEntry({ ...start, ...changedFields({ ...change, set: {} }, null) });
        if (uid === null) return 'It could not be saved. Try again.';
        change.made = uid;
        change.after = { content: change.content, comment: change.title };
    } else {
        const entry = entryOf(change.uid!);
        if (!entry) return 'This entry is no longer there.';
        if (change.op === 'delete') {
            change.before = structuredClone(entry);
            await removeEntries([entry.uid]);
        } else {
            const fields = changedFields(change, entry);
            change.before = structuredClone(Object.fromEntries(Object.keys(fields).map(key => [key, entry[key]]))) as Partial<LoreEntry>;
            change.after = structuredClone(fields);
            changeEntry(entry.uid, fields);
        }
    }
    change.state = 'taken';
    saved();
    return '';
}

export async function takeBack(change: Change): Promise<string> {
    if (change.state !== 'taken') return '';
    const uid = change.op === 'new' ? change.made : change.uid;
    const entry = uid === undefined ? null : entryOf(uid);
    if (change.op === 'delete') {
        const { uid: _uid, ...fields } = change.before ?? {};
        const again = await addEntry(fields);
        if (again === null) return 'It could not be saved. Try again.';
        // It comes back under a new number; what was said about it follows.
        for (const turn of talkOf(openBook())) for (const other of turn.changes ?? []) {
            if (other.uid === change.uid) other.uid = again;
            if (other.made === change.uid) other.made = again;
        }
        change.uid = again;
    } else if (!entry) return 'This entry is no longer there.';
    // Someone worked on it since: that is not thrown away.
    else if (Object.entries(change.after ?? {}).some(([key, value]) => value !== undefined && JSON.stringify(entry[key]) !== JSON.stringify(value))) return 'You changed it since, so it stays as it is.';
    else if (change.op === 'new') await removeEntries([entry.uid]);
    else changeEntry(entry.uid, change.before ?? {});
    change.state = 'back';
    saved();
    return '';
}

/** Writes down what became of the changes. */
export function saved() {
    const book = openBook();
    keep(book, talkOf(book));
}
