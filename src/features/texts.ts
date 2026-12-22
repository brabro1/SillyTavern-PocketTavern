// Texts (DESIGN.md → Playing along): messages with a character on the phone, beside the story. They are kept with the chat, a
// thread for each character, and the story knows about them unless you say otherwise.
import { t } from '../core/i18n.ts';
import { ask, readyToAsk, stopAsking } from './ask.ts';
import { readFromChat, saveWithChat } from './chat-store.ts';
import { knownStory } from './known-story.ts';
import { readTexts, textsNote, textsPrompt } from './play-prompts.ts';
import { playOffered, playOptions } from './play-options.ts';
import type { Text } from './play-prompts.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> & {
    /** Something was written, or they started or stopped typing. */
    onChange: () => void;
} = null!;

export function setupTexts(supplied: typeof deps) {
    deps = supplied;
}

/** Texts kept in a thread, and how many of the latest the AI reads, there and in the story. */
const MOST = 300;
const READ = 30;
const TOLD = 10;

/** Who is typing now. */
export const typing = { who: '' };

type Threads = Record<string, Text[]>;
const threads = (): Threads => {
    const saved = readFromChat('texts');
    return saved && typeof saved === 'object' ? saved as Threads : {};
};

export const threadWith = (avatar: string): Text[] => (Array.isArray(threads()[avatar]) ? threads()[avatar] : []);

async function save(avatar: string, thread: Text[]) {
    const all = { ...threads(), [avatar]: thread.slice(-MOST) };
    if (!thread.length) delete all[avatar];
    await saveWithChat('texts', Object.keys(all).length ? all : undefined);
}

const text = (me: boolean, words: string): Text => ({ me, text: words, at: Date.now(), story: deps.context().chat?.length ?? 0 });

/** They write: an answer, or with `first` something of their own. */
async function theyWrite(avatar: string, first: boolean) {
    const chatId = deps.context().getCurrentChatId();
    const options = playOptions('texts');
    const tokens = options.length === 'normal' ? 350 : 200;
    const thread = threadWith(avatar);
    const story = knownStory(avatar, options.story, tokens + 300);
    typing.who = avatar;
    deps.onChange();
    try {
        const answer = await ask({ ...textsPrompt(story, thread.slice(-READ), options, { first }), tokens, profile: options.profile });
        if (answer === null || deps.context().getCurrentChatId() !== chatId) return;
        const texts = readTexts(answer, story.who);
        if (!texts.length) throw new Error('The answer came back empty.');
        await save(avatar, [...threadWith(avatar), ...texts.map(words => text(false, words))]);
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Texts: no answer.', error);
        globalThis.toastr?.error(t('No answer came. Check the connection and try again.'));
    } finally {
        typing.who = '';
        deps.onChange();
    }
}

/** Sends a text and waits for theirs. Returns false when the AI cannot be asked now, so the words stay in the field. */
export async function sendText(avatar: string, words: string) {
    if (typing.who || !words.trim() || !readyToAsk()) return false;
    void (async () => {
        await save(avatar, [...threadWith(avatar), text(true, words.trim())]);
        await theyWrite(avatar, false);
    })();
    return true;
}

/** Has them write, without a text from you: something of their own, or an answer that never came. */
export async function letThemWrite(avatar: string) {
    if (typing.who || !readyToAsk()) return;
    const thread = threadWith(avatar);
    await theyWrite(avatar, !thread[thread.length - 1]?.me);
}

/** Their last texts again: what they wrote since your last one goes. */
export async function writeAgain(avatar: string) {
    if (typing.who || !readyToAsk()) return;
    const thread = [...threadWith(avatar)];
    while (thread.length && !thread[thread.length - 1].me) thread.pop();
    await save(avatar, thread);
    await theyWrite(avatar, !thread.length);
}

export const removeText = (avatar: string, index: number) => save(avatar, threadWith(avatar).filter((_, i) => i !== index));
export const clearTexts = (avatar: string) => save(avatar, []);

export function stopTyping() {
    if (typing.who) stopAsking();
}

/** What the story is told about the texts with those who are in it. */
export function textsNoteHere(): string {
    if (!playOffered('texts') || !playOptions('texts').known) return '';
    const context = deps.context();
    return Object.entries(threads()).map(([avatar, thread]) => {
        const who = context.characters.find(character => character.avatar === avatar)?.name;
        return who && Array.isArray(thread) ? textsNote(context.name1, who, thread.slice(-TOLD)) : '';
    }).filter(Boolean).join('\n');
}
