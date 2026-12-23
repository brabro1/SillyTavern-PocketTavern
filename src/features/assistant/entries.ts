// The assistant in a lorebook (DESIGN.md → The assistant → In a lorebook): what an answer means for its entries, and doing it.
import { fromAi } from '../create-prompts.ts';
import { addEntry, allEntries, changeEntry, entryOf, folderField, folderOf, openBook, removeEntries } from '../lore/book.ts';
import { fieldsFor, valuesOf } from '../lore/fields.ts';
import { newEntryValues } from '../lore/options.ts';
import { clean, nameOf } from '../lore/order.ts';
import { findEntries, questionFor } from './ask-book.ts';
import { CHANGED, isHeavy } from './topic.ts';
import type { LoreEntry } from '../lore/book.ts';
import type { LoreValues } from '../lore/fields.ts';
import type { Block } from './answer.ts';
import type { Reading } from './ask-book.ts';
import type { Change, Handler, Turn } from './topic.ts';

const GONE = 'This entry is no longer there.';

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
    if (op === 'note') return null;
    const change: Change = { op, name: '', title: back(block.title), keys: block.keys?.map(key => fromAi(key, macros)), second: block.second?.map(key => fromAi(key, macros)), content: back(block.content), folder, set, state: 'open' };
    if (op === 'new') {
        if (!change.title) return null;
        change.name = change.title;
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
    change.heavy = change.content !== undefined && isHeavy(entry.content, change.content);
    return change;
}

/** `book` is its name; `turns` what was said about it, where an entry that comes back gets its new number. */
export const bookTopic = (book: string, turns: () => Turn[]): Handler => ({
    session: asked => {
        const entries = allEntries();
        const name = openBook();
        const macros = entries.map(entry => `${entry.content} ${entry.key.join(' ')}`).join(' ');
        const wanted = new Set<number>();
        // The entries it proposed to change last stay whole, so "make it shorter" knows which one.
        const lately = asked.before.findLast(turn => turn.changes?.length)?.changes?.flatMap(change => change.made ?? change.uid ?? []) ?? [];
        return {
            macros,
            question: last => questionFor({ ...asked, entries, name, asked: [...wanted, ...lately], words: last ? `${asked.words}\n\n(Answer now with what you have read.)` : asked.words }),
            more: (got, reading) => {
                const more = [...entries.filter(entry => got.reads.some(id => id.toLowerCase() === `e${entry.uid}` || clean(id) === clean(nameOf(entry)))), ...got.finds.flatMap(words => findEntries(entries, words))]
                    .map(entry => entry.uid).filter(uid => !reading!.whole.some(one => one.uid === uid));
                for (const uid of more) wanted.add(uid);
                return more.length ? wanted.size : 0;
            },
            change: (block, reading) => changeOf(block, entries, reading!, macros),
        };
    },
    take: async change => {
        if (openBook() !== book) return GONE;
        if (change.op === 'new') {
            const values = { ...newEntryValues(), ...change.set };
            const start: Partial<LoreEntry> = {};
            for (const [key, value] of Object.entries(values)) Object.assign(start, fieldsFor(key, value, {} as LoreEntry));
            const uid = await addEntry({ ...start, ...changedFields({ ...change, set: {} }, null) });
            if (uid === null) return 'It could not be saved. Try again.';
            change.made = uid;
            change.after = { content: change.content, comment: change.title };
            return '';
        }
        const entry = entryOf(change.uid!);
        if (!entry) return GONE;
        if (change.op === 'delete') {
            change.before = structuredClone(entry);
            await removeEntries([entry.uid]);
            return '';
        }
        const fields = changedFields(change, entry);
        change.before = structuredClone(Object.fromEntries(Object.keys(fields).map(key => [key, entry[key]]))) as Partial<LoreEntry>;
        change.after = structuredClone(fields);
        changeEntry(entry.uid, fields);
        return '';
    },
    back: async change => {
        if (openBook() !== book) return GONE;
        const uid = change.op === 'new' ? change.made : change.uid;
        if (change.op === 'delete') {
            const { uid: _uid, ...fields } = change.before ?? {};
            const again = await addEntry(fields);
            if (again === null) return 'It could not be saved. Try again.';
            // It comes back under a new number; what was said about it follows.
            for (const turn of turns()) for (const other of turn.changes ?? []) {
                if (other.uid === change.uid) other.uid = again;
                if (other.made === change.uid) other.made = again;
            }
            change.uid = again;
            return '';
        }
        const entry = uid === undefined ? null : entryOf(uid);
        if (!entry) return GONE;
        // Someone worked on it since: that is not thrown away.
        if (Object.entries(change.after ?? {}).some(([key, value]) => value !== undefined && JSON.stringify(entry[key]) !== JSON.stringify(value))) return CHANGED;
        if (change.op === 'new') await removeEntries([entry.uid]);
        else changeEntry(entry.uid, change.before ?? {});
        return '';
    },
});
