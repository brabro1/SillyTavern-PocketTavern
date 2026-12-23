// Reading the assistant's answer: words, and a block for everything it proposes (DESIGN.md → The assistant).
// The way it reads blocks is taken from SillyTavern-WorldInfo-Workspace by Alamion (https://github.com/Alamion/SillyTavern-WorldInfo-Workspace,
// MIT License, Copyright (c) 2026 Alamion; the full notice is in THIRD_PARTY_NOTICES.md), and changed for Pocket Tavern.
// Not an XML reader on purpose: a text is taken as it stands, and one broken block never loses the others.
import { clean } from '../lore/order.ts';
import type { LoreValues } from '../lore/fields.ts';
import type { Kind } from '../create.ts';

/** `make` starts something new on the guided page, `open` goes to one they have; `set` changes a setting and `show` goes to it; `note` is a chat's note. */
export type Op = 'new' | 'change' | 'delete' | 'make' | 'open' | 'set' | 'show' | 'note';
export type Block = {
    op: Op; id: string;
    title?: string; keys?: string[]; second?: string[]; content?: string; folder?: string;
    set: Partial<LoreValues>;
    /** The part of a character or persona, and what is made or opened. */
    part: string; kind?: Kind;
};
export type Answer = {
    /** What it says, without its thinking and the blocks. */
    words: string;
    blocks: Block[];
    /** Entries it wants to read first, and words it wants to look for. */
    reads: string[]; finds: string[];
    /** Blocks that could not be read, and whether the answer stopped in the middle of one. */
    broken: number; cut: boolean;
};

/** Names other models and the extension it comes from use for the same things. */
const OPS: Record<string, Op> = { new: 'new', create: 'new', add: 'new', create_entry: 'new', new_entry: 'new', change: 'change', edit: 'change', update: 'change', edit_entry: 'change', rename: 'change', move: 'change', delete: 'delete', remove: 'delete', delete_entry: 'delete', make: 'make', open: 'open', set: 'set', set_setting: 'set', setting: 'set', show: 'show', note: 'note', authors_note: 'note' };
const KINDS: Record<string, Kind> = { character: 'character', persona: 'persona', lorebook: 'lore', lore: 'lore', world: 'lore' };

/** How changes to a lorebook are written, told to the AI. */
export const PROPOSE = `Answer with a short explanation in plain words, then one block for each change:

<op type="new">
<title>Name of the entry</title>
<keys>keyword one, keyword two</keys>
<content>
The text of the entry
</content>
</op>

<op type="change" id="ID">
only the tags you change, each with its whole new value
</op>

<op type="delete" id="ID"></op>

The tags: title, keys, second_keys, content, folder, settings.
- folder is a name; an empty one takes the entry out of its folder.
- settings is a list like: use=always, order=120. use is keywords, always or meaning; on is yes or no; place is before, after or chat (before or after the character, or inside the chat with depth=4); order and chance are numbers.
Take each ID from the lorebook below, like e12. In your explanation call entries by their names, never by their IDs. Do not write the changes anywhere but in blocks, and do not propose again what was refused. When nothing should change, answer in words only.`;
/** The same for a character or a persona. */
export const PROPOSE_CARD = `Answer with a short explanation in plain words, then one block for each change:

<op type="change" part="PART">
<content>
The whole new text of that part, not only what changed
</content>
</op>

PART is the word in square brackets over each part below. For a character you can also add another opening with <op type="new" part="opening"> and its content, or take one away with <op type="delete" part="opening-2"></op>.
Change only the parts it takes, and keep every fact and the way they are written down unless you are asked otherwise. Do not write the changes anywhere but in blocks, and do not propose again what was refused. When nothing should change, answer in words only.`;
/** Something new, and what they have: told where it can come up. */
export const MAKE = `When they want a whole new character, persona or lorebook, do not write it here. Propose it, and it is planned and written with them on its own page:
<op type="make" kind="character"><idea>The idea in two to four sentences, with everything they said about it</idea></op>
kind is character, persona or lorebook.`;
export const OPEN = `When they want to change or ask about one they have, do not guess what is in it. Open it, and they go on there:
<op type="open" kind="character"><name>Its exact name from the lists below</name></op>`;
/** The same for what a chat uses. */
export const OPEN_HERE = `When the character, their persona or a lorebook itself should change, do not write the text here. Open it, and they go on there:
<op type="open" kind="character"><name>Its exact name</name></op>
kind is character, persona or lorebook.`;
export const NOTE = `The Author's Note is a short instruction the AI reads close to the end of the chat, so it weighs a lot. To change it:
<op type="note">
The whole new note
</op>
Keep what is in it and still holds. Write to the AI, in a few plain sentences, about what it should do rather than what it should not. An empty block clears it.`;
export const TALK = 'Answer in words only, without blocks. Call entries by their names, never by their IDs.';
/** SillyTavern fills in {{macros}} in what it sends, so the AI reads and writes these instead. */
export const MARKS = '[CHAR] is the character and [USER] the person in the story. Keep both, and anything in [[double brackets]], as they are.';
export const MORE = `Entries under "Listed only" show their name and how they begin. To see whole entries, write <op type="read" ids="e12,e13"></op>, or <op type="find">words to look for</op>, and stop there: the block is the request, and you go on once you have them. Read an entry before you change its text or delete it.`;

const thinking = (text: string) => text.replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '').replace(/^\s*<(?:think|thinking|reasoning)>[\s\S]*$/i, '');

function attributes(head: string) {
    const found: Record<string, string> = {};
    // Sloppy quotes ("id='e1>") leave one behind.
    for (const match of head.matchAll(/([A-Za-z_][\w-]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) found[match[1].toLowerCase()] = (match[3] ?? match[4] ?? match[5] ?? '').replace(/^['"]|['"]$/g, '').trim();
    return found;
}

/** What is in a tag; one that is never closed takes the rest of the block. */
function inTag(body: string, ...names: string[]): string | undefined {
    for (const name of names) {
        const open = new RegExp(`<${name}\\s*>`, 'i').exec(body);
        if (!open) continue;
        const rest = body.slice(open.index + open[0].length);
        const close = new RegExp(`</${name}\\s*>`, 'i').exec(rest);
        return close ? rest.slice(0, close.index) : rest;
    }
    return undefined;
}

/** Keywords once each. A /pattern/ keeps its commas. */
export function listOf(text: string) {
    const seen = new Set<string>();
    const pieces = text.split('\n').flatMap(line => (/^\s*\/.+\/[a-z]*\s*$/.test(line) ? [line] : line.split(',')));
    return pieces.map(piece => piece.trim().replace(/^["'“”]+|["'“”]+$/g, '')).filter(piece => piece && !seen.has(clean(piece)) && !!seen.add(clean(piece)));
}

const yes = (value: string) => /^(yes|true|on|1)$/i.test(value);
const number = (value: string) => (/^\d+(\.\d+)?%?$/.test(value) ? Math.round(parseFloat(value)) : undefined);
const PLACE_WORDS: [RegExp, string][] = [[/chat|depth/, '4-system'], [/after/, '1'], [/before/, '0']];

/** use=always, order=120: what is not known is left out. */
function settingsOf(text: string): Partial<LoreValues> {
    const set: Partial<LoreValues> = {};
    for (const pair of text.split(/[,\n;]/)) {
        const at = pair.search(/[=:]/);
        if (at < 0) continue;
        const name = pair.slice(0, at).trim().toLowerCase();
        const value = pair.slice(at + 1).trim().toLowerCase().replace(/^["']|["']$/g, '');
        const n = number(value);
        if (name === 'use') set.use = /always|constant/.test(value) ? 'always' : /mean|vector/.test(value) ? 'meaning' : 'keys';
        else if (name === 'on' || name === 'enabled') set.on = yes(value);
        else if (name === 'place' || name === 'position') set.place = PLACE_WORDS.find(([words]) => words.test(value))?.[1];
        else if ((name === 'depth' || name === 'order') && n !== undefined) set[name] = n;
        else if ((name === 'chance' || name === 'probability') && n !== undefined) set.chance = Math.min(100, n);
    }
    if (set.place === undefined) delete set.place;
    return set;
}

function blockOf(op: Op, head: Record<string, string>, body: string): Block | null {
    const title = inTag(body, 'title', 'name')?.trim();
    const keys = inTag(body, 'keys', 'keywords');
    const second = inTag(body, 'second_keys', 'secondary_keys');
    const content = inTag(body, 'content', 'text');
    const folder = inTag(body, 'folder') ?? head.folder;
    const set = settingsOf(inTag(body, 'settings', 'fields') ?? '');
    const block: Block = { op, id: head.id ?? '', set, part: (head.part ?? '').toLowerCase() };
    if (title) block.title = title.replace(/\s+/g, ' ').slice(0, 200);
    if (keys !== undefined) block.keys = listOf(keys);
    if (second !== undefined) block.second = listOf(second);
    if (content !== undefined) block.content = content.replace(/^\s*\n/, '').trimEnd();
    if (folder !== undefined) block.folder = folder.trim().slice(0, 100);
    if (op === 'make' || op === 'open') {
        block.kind = KINDS[(head.kind ?? '').toLowerCase()];
        const idea = inTag(body, 'idea')?.trim();
        if (idea) block.content = idea;
        return block.kind && (op === 'make' ? idea : title) ? block : null;
    }
    if (op === 'note') return { ...block, content: (block.content ?? body).trim() };
    if (op === 'set' || op === 'show') {
        block.title ||= head.name;
        const value = inTag(body, 'value') ?? head.value ?? block.content ?? body.replace(/<[^>]*>/g, ' ');
        block.content = value.replace(/\s+/g, ' ').trim();
        return (block.id || block.title) && (op === 'show' || block.content) ? block : null;
    }
    if (op === 'new') return (block.title || block.part) && block.content?.trim() ? block : null;
    if (!block.id && !block.part) return null;
    return op === 'delete' || Object.keys(block).length > 4 || Object.keys(set).length ? block : null;
}

export function readAnswer(answer: string): Answer {
    const text = thinking(answer);
    const lower = text.toLowerCase();
    const out: Answer = { words: '', blocks: [], reads: [], finds: [], broken: 0, cut: false };
    const seen = new Set<string>();
    const words: string[] = [];
    let at = 0;
    for (;;) {
        const start = lower.slice(at).search(/<op\b/);
        if (start < 0) {
            words.push(text.slice(at));
            break;
        }
        const open = at + start;
        words.push(text.slice(at, open));
        const headEnd = text.indexOf('>', open);
        const selfClosed = headEnd > 0 && text[headEnd - 1] === '/';
        const close = selfClosed ? headEnd : headEnd < 0 ? -1 : lower.indexOf('</op>', headEnd);
        // A new block before this one is closed: the closing tag was forgotten, not the rest.
        const next = headEnd < 0 ? -1 : lower.slice(headEnd).search(/<op\b/);
        const forgotten = !selfClosed && next >= 0 && (close < 0 || headEnd + next < close);
        if (headEnd < 0 || (close < 0 && !forgotten)) {
            out.cut = true;
            break;
        }
        const end = forgotten ? headEnd + next : close;
        const head = attributes(text.slice(open, headEnd));
        const body = selfClosed ? '' : text.slice(headEnd + 1, end);
        at = forgotten ? end : selfClosed ? headEnd + 1 : close + '</op>'.length;
        const type = (head.type ?? '').toLowerCase();
        if (type === 'read') out.reads.push(...`${head.ids ?? head.id ?? ''} ${body}`.split(/[\s,]+/).filter(Boolean));
        else if (type === 'find') out.finds.push(...[(head.words ?? body).trim()].filter(Boolean));
        else {
            // The example copied as it was told, and the same block twice, are no changes.
            if (/^ID$/.test(head.id ?? '') || /^PART$/.test(head.part ?? '') || /<(idea|name)>\s*(The idea in two to four|Its exact name)/.test(body) || /<title>\s*Name of the entry\s*<\/title>/.test(body) || /^\s*The whole new note\s*$/.test(body)) continue;
            const op = OPS[type];
            const block = op ? blockOf(op, head, body) : null;
            const same = JSON.stringify(block);
            if (!block) out.broken += 1;
            else if (!seen.has(same)) {
                seen.add(same);
                out.blocks.push(block);
            }
        }
    }
    out.words = words.join('')
        // Some models say what they were given again.
        .replace(/<lorebook\b[\s\S]*?(<\/lorebook>|$)/gi, '')
        .replace(/```[a-z]*\s*```/gi, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return out;
}
