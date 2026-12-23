// What a talk with the assistant is about, and what it proposed there (DESIGN.md → The assistant): shared by the talk itself
// (talk.ts) and by what each topic does (entries.ts for a lorebook, cards.ts for a character or a persona, chat.ts for the open
// chat, replies.ts for how the AI is set up, home.ts for the rest).
import type { AppDeps } from '../../core/deps.ts';
import type { LoreEntry } from '../lore/book.ts';
import type { LoreValues } from '../lore/fields.ts';
import type { Kind } from '../create.ts';
import type { Answer, Block, Op } from './answer.ts';
import type { Side } from './app.ts';
import type { Reading } from './ask-book.ts';

/**
 * A lorebook by its name, a character or a persona by their avatar file, a chat by its file; `replies`: how the AI answers; or
 * `home`: anything they have or want to make.
 */
export type Topic = { kind: 'home' | 'book' | 'character' | 'persona' | 'chat' | 'replies'; id: string };
export const HOME: Topic = { kind: 'home', id: '' };
export const REPLIES: Topic = { kind: 'replies', id: '' };
export const keyOf = ({ kind, id }: Topic) => (id ? `${kind}:${id}` : kind);

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
export let deps: Pick<AppDeps, 'context'> & {
    /** The latest messages of the open chat, oldest first, and the card of its character. */
    chat: () => string[]; card: () => string;
    /** Something was said, or it started or stopped. */
    onChange: () => void;
} = null!;

export function setupTopics(supplied: typeof deps) {
    deps = supplied;
}

/** A proposed change. `state`: waiting, taken, refused, or taken back; `why` says why it cannot be made. */
export type Change = {
    op: Exclude<Op, 'note'>; name: string; content?: string;
    state: 'open' | 'taken' | 'refused' | 'back'; why?: string;
    /** Takes much of a text away, or the whole thing: asked for by itself. */
    heavy?: boolean;
    /** An entry of a lorebook. `twin`: there is one with this name already. */
    uid?: number; title?: string; keys?: string[]; second?: string[]; folder?: string; set: Partial<LoreValues>; twin?: boolean;
    /** A part of a character or a persona, or the note of a chat. */
    part?: string;
    /** What is made or opened, and which one. */
    kind?: Kind; target?: string;
    /** A setting: where it is, how it was and is to be, whether it is a switch, that way already, and what changed with it. */
    where?: string; was?: string; to?: string; onOff?: boolean; same?: boolean; side?: Side[];
    /** What it takes to take it back. */
    made?: number; before?: Partial<LoreEntry>; after?: Partial<LoreEntry>;
};
export type Turn = { you: boolean; text: string; about?: number[]; changes?: Change[]; reading?: Reading; broken?: boolean; cut?: boolean };

/** One question about a topic, from what is there when it is sent. */
export type Session = {
    /** Every {{macro}} in it, so the ones in an answer can be told from words. */
    macros: string;
    /** `last`: it has asked for more often enough and answers now. */
    question: (last: boolean) => { systemPrompt: string; prompt: string; reading?: Reading };
    /** Takes what an answer asks to read, and says how much it has asked for so far; 0 when nothing new. */
    more?: (got: Answer, reading?: Reading) => number | Promise<number>;
    change: (block: Block, reading?: Reading) => Change | null | Promise<Change | null>;
};
export type Asked = {
    /** What was said now, the entries it is about, and what was said before. */
    words: string; about: number[]; before: Turn[]; said: { you: boolean; text: string }[];
    /** Tokens the whole question may take; only words come back; what is read besides, and what is minded in everything. */
    room: number; talk: boolean; chat: string[]; card: string; mind: string;
};
/** What a topic does. `take` and `back` return what is said when it could not be done, or ''. */
export type Handler = {
    session: (asked: Asked) => Session | Promise<Session>;
    take: (change: Change) => Promise<string>;
    back: (change: Change) => Promise<string>;
};

/** Whether a new text takes much of the old one away. */
export const isHeavy = (before: string, after: string) => !!before.trim() && (!after.trim() || (before.length > 160 && after.length < before.length * 0.5));

export const GONE = 'It is no longer there.';
export const CHANGED = 'You changed it since, so it stays as it is.';
