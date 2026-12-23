// The assistant with the open chat (DESIGN.md → The assistant → With the open chat): what it reads of the story, the character and
// how the AI is set up, so it can say why a reply came out as it did; and the Author's Note as a change to accept.
import { fromAi, forAi } from '../create-prompts.ts';
import { weigh } from '../story-text.ts';
import { MAKE, MARKS, NOTE, OPEN_HERE, TALK } from './answer.ts';
import { appTold, lookUp, setChange, unsetChange } from './app.ts';
import { latest } from './ask-book.ts';
import { openOne } from './home.ts';
import { CHANGED, GONE, isHeavy } from './topic.ts';
import type { App } from './app.ts';
import type { Has } from './home.ts';
import type { Asked, Change, Handler, Topic } from './topic.ts';

/** The chat's Author's Note. `every`: how often it is sent, 0 for never; `covered`: the character's own is used in its place. */
export type ChatNote = { text: string; every: number; covered: boolean };
/** What is open, as SillyTavern has it now. */
export type OpenChat = {
    id: string;
    people: { name: string; about: string }[];
    persona: { name: string; about: string };
    books: string[];
    /** The recap and the memories, when there are any. */
    known: string;
    /** The latest messages, oldest first, and how many there are in all. */
    lines: string[]; count: number;
    note: ChatNote;
    /** How the AI is set up, in lines. */
    ai: string;
};
export type ChatActions = { open: () => OpenChat | null; setNote: (text: string, every?: number) => boolean };

export const NOTE_PART = 'note';
const NOTE_NAME = "Author's Note";
const EVERY = 'every';

const TOLD = `Someone has a roleplay chat open in SillyTavern and asks you about it. You help with how the AI plays it, and with questions about the story so far. You are not the one who plays, and you never write a reply or their next message: the + menu of the message box has help for that, so say that when they ask.
When something bothers them, find the cause before you propose anything. Look at the latest replies and at what the AI was given: the character, their persona, the Author's Note, the settings. Name the cause in a sentence or two and quote a few words that show it. Then propose the smallest change that fixes it, where it belongs:
- a rule for this chat (it speaks for them, writes too much, repeats itself, lost the tone): the Author's Note.
- something wrong in the character, the persona or a lorebook itself: open that one.
- replies that are cut off, too wild or too flat, or a story that is forgotten: a setting.
An AI also copies its own replies: when old ones do what bothers them, say that editing or deleting the last few helps, which only they can do.
Do not guess what you cannot see. Answer briefly, in the language you are spoken to.`;

const cut = (text: string, room: number) => (weigh(text) <= room ? text : `${text.slice(0, Math.max(0, Math.floor(text.length * room / weigh(text))))}…`);

function told(asked: Asked, knows: App | null) {
    const blocks = asked.talk ? TALK : [NOTE, OPEN_HERE, MAKE].join('\n\n');
    return forAi([TOLD, blocks, appTold(knows, asked.talk), MARKS, asked.mind].filter(Boolean).join('\n\n'));
}

export const chatTopic = (topic: Topic, { open, setNote }: ChatActions, has: () => Has, app: () => App | null): Handler => {
    /** Only while it is still the one that is open. */
    const now = () => {
        const chat = open();
        return chat?.id === topic.id ? chat : null;
    };
    return {
        session: asked => {
            const chat = now();
            if (!chat) throw new Error('The chat was closed.');
            const knows = app();
            const systemPrompt = told(asked, knows);
            let room = asked.room - weigh(systemPrompt) - weigh(asked.words) - weigh(chat.note.text) - weigh(chat.ai) - 300;
            const take = (text: string, share: number) => {
                const kept = cut(text, room * share);
                return { kept, size: weigh(kept) };
            };
            const each = 0.3 / Math.max(1, chat.people.length);
            const people = chat.people.map(one => ({ name: one.name, ...take(one.about, each) }));
            const persona = take(chat.persona.about, 0.08);
            const known = take(chat.known, 0.12);
            const before = latest(asked.said.map(turn => `${turn.you ? 'Them' : 'You'}: ${turn.text}`), room * 0.15);
            room -= [...people, persona, known].reduce((sum, one) => sum + one.size, 0) + before.reduce((sum, line) => sum + weigh(line) + 2, 0);
            const looked = knows && lookUp(knows, room * 0.35);
            const story = latest(chat.lines, room * (looked ? 0.6 : 0.95));
            const { note } = chat;
            const prompt = (last: boolean) => [
                ...people.map(one => `<character name="${one.name.replaceAll('"', "'")}">\n${one.kept || '(nothing is written about them)'}\n</character>`),
                `<persona name="${chat.persona.name.replaceAll('"', "'")}">\n${persona.kept || '(nothing is written)'}\n</persona>`,
                chat.books.length ? `Lorebooks in use: ${chat.books.join('; ')}` : '',
                `<note>\n${note.text.trim() || '(empty)'}\n</note>${note.covered ? '\nIt is not sent: this character has a note of its own that is used in its place.' : note.every > 1 ? `\nIt is sent with every ${note.every}th message of theirs only.` : note.every < 1 && note.text.trim() ? '\nIt is turned off. Accepting a new one turns it on.' : ''}`,
                `<setup>\n${chat.ai}\n</setup>`,
                known.kept ? `<before>\nWhat happened earlier:\n${known.kept}\n</before>` : '',
                `<chat>\n${story.length < chat.count ? `The latest ${story.length} of ${chat.count} messages` : 'The whole chat'}, oldest first:\n${story.join('\n') || '(no messages yet)'}\n</chat>`,
                before.length ? `What was said between you before:\n${before.join('\n\n')}` : '',
                looked?.lines.length ? `<app>\nWhat you looked up:\n${looked.lines.join('\n')}\n</app>` : '',
                `They say now, to you:\n${asked.words}`,
                last && looked?.count() ? 'Answer now, with what you have.' : '',
            ].filter(Boolean).join('\n\n');
            return {
                macros: note.text,
                question: last => ({ systemPrompt, prompt: forAi(prompt(last)) }),
                more: async got => (looked && got.finds.length && await looked.find(got.finds) ? looked.count() : 0),
                change: block => {
                    if (block.op === 'set' || block.op === 'show') return looked && looked.change(block);
                    if (block.op === 'open') return openOne(has(), block);
                    if (block.op !== 'note') return null;
                    const content = fromAi((block.content ?? '').trim(), note.text);
                    if (content === note.text.trim() && note.every > 0) return null;
                    const change: Change = { op: 'change', name: NOTE_NAME, part: NOTE_PART, content, target: note.text, set: {}, state: 'open', heavy: isHeavy(note.text, content) };
                    return note.covered ? { ...change, target: undefined, why: "The character has a note of its own, which is used in place of this chat's." } : change;
                },
            };
        },
        take: async change => {
            if (change.op === 'set') return setChange(app(), change);
            const chat = now();
            if (!chat) return GONE;
            // A note that is turned off would do nothing.
            const off = chat.note.every < 1;
            if (!setNote(change.content!, off ? 1 : undefined)) return GONE;
            change.before = { content: chat.note.text };
            change.side = off ? [{ key: EVERY, was: String(chat.note.every), to: '1' }] : undefined;
            return '';
        },
        back: async change => {
            if (change.op === 'set') return unsetChange(app(), change);
            const chat = now();
            if (!chat) return GONE;
            if (chat.note.text !== change.content) return CHANGED;
            const every = change.side?.find(one => one.key === EVERY);
            return setNote(String(change.before?.content ?? ''), every && chat.note.every === Number(every.to) ? Number(every.was) : undefined) ? '' : GONE;
        },
    };
};
