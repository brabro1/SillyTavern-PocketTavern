// What the assistant is told about a lorebook (DESIGN.md → The assistant → In a lorebook): the entries a question is about in full, the others
// by name when they do not all fit, the open chat and the character when you say so, and what was said before.
import { forAi } from '../create-prompts.ts';
import { weigh } from '../story-text.ts';
import { MAKE, MARKS, MORE, PROPOSE, TALK } from './answer.ts';
import { folderOf } from '../lore/book.ts';
import { keysIn } from '../lore/match.ts';
import { clean, nameOf, useOf } from '../lore/order.ts';
import type { LoreEntry } from '../lore/book.ts';

const TOLD = `You help someone write and tidy a lorebook: short texts about the world of a roleplay story. An entry is given to the AI that writes the story when its keywords are said in the chat.
A good entry:
- is about one thing, names it in its first sentence, and makes sense alone;
- holds facts that matter in a scene: what it is, what it wants or does, what people know and what is hidden;
- is plain and concrete, a few sentences to a few short paragraphs, never padded and never about how to write;
- fits what the other entries say. Never contradict them, and say so when they contradict each other.
Keywords are what people would really type for it: names, nicknames, short forms. A few, never a word so common that it always comes up.
Write in the language of the lorebook, and talk in the language you are spoken to.`;

/** Why an entry was read whole. */
export type Why = 'about' | 'said' | 'chat' | 'asked' | 'all';
export type Reading = { whole: { uid: number; why: Why }[]; listed: number[]; left: number };

export type Question = {
    entries: LoreEntry[]; name: string;
    /** The entries it is about, those it asked to read, and those of the changes it proposed before. */
    about: number[]; asked: number[];
    words: string; chat: string[]; card: string;
    said: { you: boolean; text: string }[];
    /** Only words, no changes; and what people want minded in everything. */
    talk: boolean; mind: string;
    /** Tokens the whole question may take. */
    room: number;
};

export const idOf = (entry: LoreEntry) => `e${entry.uid}`;
const PLACE_NAMES: Record<number, string> = { 0: 'before', 1: 'after', 4: 'chat' };

function whole(entry: LoreEntry) {
    const place = PLACE_NAMES[Number(entry.position)] ?? '';
    const about = [
        `Name: ${nameOf(entry) || '(none)'}`,
        entry.key.length ? `Keywords: ${entry.key.join(', ')}` : '',
        entry.keysecondary.length ? `Second keywords: ${entry.keysecondary.join(', ')}` : '',
        folderOf(entry) ? `Folder: ${folderOf(entry)}` : '',
        `Settings: ${[`use=${{ always: 'always', keys: 'keywords', meaning: 'meaning' }[useOf(entry)]}`, entry.disable ? 'on=no' : '', place ? `place=${place}` : '', place === 'chat' ? `depth=${entry.depth}` : '', `order=${entry.order}`].filter(Boolean).join(', ')}`,
    ].filter(Boolean).join('\n');
    return `[${idOf(entry)}]\n${about}\n${entry.content.trim() || '(no text yet)'}`;
}
const listed = (entry: LoreEntry, long: boolean) => {
    // The short summary WorldInfo Workspace keeps in an entry says best what it is.
    const summary = String(entry.extensions?.wiw_summary ?? '').trim() || entry.content.trim().replace(/\s+/g, ' ').slice(0, 110);
    return `[${idOf(entry)}] ${nameOf(entry) || '(no name)'}${folderOf(entry) ? ` (${folderOf(entry)})` : ''}${long && summary ? `: ${summary}` : ''}`;
};

/** As many of the last lines as fit: the oldest goes first. */
export function latest(all: string[], most: number) {
    const kept: string[] = [];
    for (const line of [...all].reverse()) {
        most -= weigh(line) + 2;
        if (most < 0) break;
        kept.unshift(line);
    }
    return kept;
}

/** Entries whose name, keywords or text have these words, the best first. */
export function findEntries(entries: LoreEntry[], words: string) {
    const all = clean(words);
    const each = all.split(/\s+/).filter(word => word.length > 2);
    const score = (entry: LoreEntry) => {
        const name = clean(`${nameOf(entry)} ${entry.key.join(' ')}`);
        const text = clean(entry.content);
        return (name.includes(all) ? 20 : 0) + (text.includes(all) ? 8 : 0) + each.reduce((sum, word) => sum + (name.includes(word) ? 4 : 0) + (text.includes(word) ? 1 : 0), 0);
    };
    return entries.map(entry => ({ entry, score: score(entry) })).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 8).map(item => item.entry);
}

/** Entries these words are about: a keyword or the whole name is in them. */
function spokenOf(entries: LoreEntry[], text: string) {
    const said = clean(text);
    if (!said) return [];
    return entries.filter(entry => {
        const name = clean(entry.comment);
        return (name.length > 2 && said.includes(name)) || (entry.key.length > 0 && !!keysIn(text, { ...entry, keysecondary: [], constant: false } as LoreEntry)?.length);
    });
}

export function questionFor(ask: Question): { systemPrompt: string; prompt: string; reading: Reading } {
    const reading: Reading = { whole: [], listed: [], left: 0 };
    const chat = ask.chat.join('\n');
    const told = [TOLD, ask.talk ? TALK : `${PROPOSE}\n\n${MAKE}`, MARKS, ask.mind].filter(Boolean).join('\n\n');
    const said = ask.said.map(turn => `${turn.you ? 'Them' : 'You'}: ${turn.text}`);
    let room = ask.room - weigh(told) - weigh(MORE) - weigh(ask.words) - weigh(ask.card) - 200;
    // The talk so far and the chat give way before the entries do.
    const lines = (all: string[], most: number) => {
        const kept = latest(all, most);
        room -= kept.reduce((sum, line) => sum + weigh(line) + 2, 0);
        return kept;
    };
    const before = lines(said, room * 0.25);
    const story = lines(ask.chat, room * 0.3);
    const byUid = new Map(ask.entries.map(entry => [entry.uid, entry]));
    const pick = (uids: number[]) => uids.map(uid => byUid.get(uid)).filter((entry): entry is LoreEntry => !!entry);
    const order: [Why, LoreEntry[]][] = [['about', pick(ask.about)], ['asked', pick(ask.asked)], ['said', spokenOf(ask.entries, ask.words)], ['chat', spokenOf(ask.entries, chat)]];
    const texts = new Map(ask.entries.map(entry => [entry.uid, whole(entry)]));
    const everything = [...texts.values()].reduce((sum, text) => sum + weigh(text) + 2, 0);
    const list = (long: boolean) => ask.entries.reduce((sum, entry) => sum + weigh(listed(entry, long)) + 1, 0);
    const fits = everything <= room;
    const long = !fits && list(true) < room * 0.4;
    const names = !fits && !long && list(false) < room * 0.4;
    const forTexts = fits ? room : room * 0.6;
    let left = forTexts;
    const taken = new Set<number>();
    const texted: string[] = [];
    for (const [why, entries] of fits ? [...order, ['all', ask.entries] as [Why, LoreEntry[]]] : order) {
        for (const entry of entries) {
            if (taken.has(entry.uid)) continue;
            let text = texts.get(entry.uid)!;
            const size = weigh(text) + 2;
            if (size > left) {
                // What it is about is read as far as it fits; anything else stays in the list.
                if (why !== 'about' && why !== 'asked') continue;
                if (left < 150) continue;
                text = `${text.slice(0, Math.floor(left * 2.5))}…\n(the rest did not fit)`;
            }
            left -= weigh(text) + 2;
            taken.add(entry.uid);
            reading.whole.push({ uid: entry.uid, why });
            texted.push(text);
        }
    }
    const rest = ask.entries.filter(entry => !taken.has(entry.uid));
    const lined: string[] = [];
    let forList = room * 0.4 + Math.max(0, left);
    for (const entry of rest) {
        const line = listed(entry, long || (!names && rest.length < 40));
        const size = weigh(line) + 1;
        if (size > forList) {
            reading.left += 1;
            continue;
        }
        forList -= size;
        lined.push(line);
        reading.listed.push(entry.uid);
    }
    const book = [
        `<lorebook name="${ask.name.replaceAll('"', "'")}">`,
        texted.length ? `Entries:\n\n${texted.join('\n\n')}` : 'It has no entries yet.',
        lined.length ? `Listed only:\n${lined.join('\n')}` : '',
        reading.left ? `(${reading.left} more entries are not shown; look for them with find)` : '',
        '</lorebook>',
    ].filter(Boolean).join('\n\n');
    const about = pick(ask.about).map(entry => nameOf(entry) || idOf(entry));
    const prompt = [
        book,
        ask.card ? `<character>\n${ask.card}\n</character>` : '',
        story.length ? `<chat>\nThe latest messages of the story:\n${story.join('\n')}\n</chat>` : '',
        before.length ? `What was said before:\n${before.join('\n\n')}` : '',
        about.length ? `They ask about: ${about.join(', ')}` : '',
        `They say now:\n${ask.words}`,
    ].filter(Boolean).join('\n\n');
    return { systemPrompt: forAi(rest.length ? `${told}\n\n${MORE}` : told), prompt: forAi(prompt), reading };
}
