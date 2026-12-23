// A talk with the assistant (DESIGN.md → The assistant): what was said about each topic, the changes it proposed, and what became
// of them. It asks only when something is sent, and changes nothing that was not accepted. The idea of blocks to accept one by one,
// of a list to read from and of telling it what was refused comes from SillyTavern-WorldInfo-Workspace by Alamion (MIT).
import { ask, readyToAsk, stopAsking } from '../ask.ts';
import { avoided, createOptions } from '../create-options.ts';
import { forAi, fromAi } from '../create-prompts.ts';
import { readAnswer } from './answer.ts';
import { cardTopic } from './cards.ts';
import { chatTopic } from './chat.ts';
import { bookTopic } from './entries.ts';
import { homeTopic } from './home.ts';
import { repliesTopic } from './replies.ts';
import { deps, HOME, keyOf, setupTopics } from './topic.ts';
import type { App } from './app.ts';
import type { ChatActions } from './chat.ts';
import type { Has } from './home.ts';
import type { Change, Handler, Topic, Turn } from './topic.ts';
import type { Block } from './answer.ts';

let more: {
    has: () => Has; app: () => App | null;
    /** The open chat and its note, how the AI is set up, and which of the AI's pages it was opened from. */
    chatNow: ChatActions; setup: () => string; page: () => { id: string; title: string };
} = null!;

export function setupAssistant(supplied: typeof deps & typeof more) {
    setupTopics(supplied);
    more = supplied;
}

/** What the page is about now. */
let topic: Topic = HOME;
/** Someone came to it from the assistant's first page, where Back returns. */
let fromHome = false;
export const topicNow = () => topic;
export function setTopic(next: Topic, home = false) {
    topic = next;
    fromHome = home;
}
export const assistantDepth = () => Number(fromHome);
/** Back from one thing to the first page. False when it was opened straight from somewhere else. */
export function backToHome() {
    if (!fromHome) return false;
    setTopic(HOME);
    return true;
}
function handlerOf(one: Topic): Handler {
    if (one.kind === 'book') return bookTopic(one.id, () => talkOf(keyOf(one)));
    if (one.kind === 'home') return homeTopic(more.has, more.app);
    if (one.kind === 'chat') return chatTopic(one, more.chatNow, more.has, more.app);
    if (one.kind === 'replies') return repliesTopic(more.app, more.setup, more.page);
    return cardTopic(one);
}

/** What is being done now, for which talk; `reads` counts the entries it asked for. */
export const assistantRun = { key: '', reads: 0, failed: '' };
let stopped = false;

/* -- Kept in this browser, a talk for each topic ----------------------------------------------------- */

const KEY = 'pt_talks';
const TURNS = 40;
const TALKS = 20;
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

export const talkOf = (key: string): Turn[] => (Array.isArray(all()[key]) ? all()[key] : []);

function keep(key: string, turns: Turn[]) {
    // The latest talked about comes last; the oldest go.
    const { [key]: _was, ...rest } = all();
    talks = { ...rest, ...(turns.length ? { [key]: turns.slice(-TURNS) } : {}) };
    for (const old of Object.keys(talks).slice(0, -TALKS)) delete talks[old];
    try {
        localStorage.setItem(KEY, JSON.stringify(talks));
    } catch {
        // No room left: it stays until the page is reloaded.
    }
}

/** One got another name, or is gone (`to` is empty). */
export function talkMoved(from: Topic, to: string) {
    const key = keyOf(from);
    const turns = talkOf(key);
    keep(key, []);
    if (to && turns.length) keep(keyOf({ ...from, id: to }), turns);
    if (keyOf(topic) === key) setTopic(to ? { ...from, id: to } : HOME, !!to && fromHome);
}
export function startOver(key: string) {
    assistantRun.failed = '';
    keep(key, []);
}

/** What it said before, with what became of its changes, so it does not propose again what was refused. */
const said = (turn: Turn) => {
    const names = (state: Change['state'][]) => (turn.changes ?? []).filter(change => state.includes(change.state) && !change.why).map(change => `${change.op} "${change.name}"`).join(', ');
    const notes = [['Accepted', names(['taken'])], ['Refused', names(['refused', 'back'])], ['Not decided', names(['open'])]].filter(([, list]) => list).map(([what, list]) => `${what}: ${list}.`);
    const text = turn.text.length > 1600 ? `${turn.text.slice(0, 1600)}…` : turn.text;
    return [text, notes.length ? `(You proposed changes. ${notes.join(' ')})` : ''].filter(Boolean).join('\n');
};

/** How many times it may ask for more entries before it has to answer. */
const ROUNDS = 3;
const ANSWER = 2500;

export const assistantBusy = () => !!assistantRun.key;

/** Sends something about the topic. False when the AI cannot be asked now, so the words stay in the field. */
export function sendToAssistant(words: string, about: number[]) {
    const key = keyOf(topic);
    if (!words.trim() || assistantBusy() || !readyToAsk()) return false;
    keep(key, [...talkOf(key), { you: true, text: words.trim(), about }]);
    void answer(key);
    return true;
}

/** Asks again for the last thing said, in place of the answer it got. */
export function askAgain() {
    const key = keyOf(topic);
    const turns = talkOf(key);
    const last = turns.findLastIndex(turn => turn.you);
    if (last < 0 || assistantBusy() || !readyToAsk()) return;
    keep(key, turns.slice(0, last + 1));
    void answer(key);
}

export function stopAssistant() {
    if (!assistantBusy()) return;
    stopped = true;
    stopAsking();
}

/** What holds for everything it writes: your own words, and the phrases you never want. */
function minded() {
    const { mind, avoid } = createOptions();
    return [mind.trim() ? `Always mind this: ${mind.trim()}` : '', avoid.trim() ? `Never use these or anything like them (… stands for any words): ${avoided().map(phrase => phrase.replace(/\*/g, '…')).join('; ')}.` : ''].filter(Boolean).join('\n');
}

/** Something new to make can be proposed everywhere; the rest is the topic's. */
const makes = (block: Block, macros: string): Change | null => (block.op === 'make' ? { op: 'make', name: '', kind: block.kind, content: fromAi(block.content!, macros), set: {}, state: 'open' } : null);

async function answer(key: string) {
    const turns = talkOf(key);
    const now = turns.at(-1)!;
    const options = createOptions();
    const context = deps.context();
    const limit = Number(context.mainApi === 'openai' ? context.chatCompletionSettings?.openai_max_context : context.maxContext) || 8192;
    // Another connection has its own limit, which nobody can ask for: what was chosen is taken.
    const fits = options.profile ? 32000 : limit;
    stopped = false;
    Object.assign(assistantRun, { key, reads: 0, failed: '' });
    deps.onChange();
    try {
        const session = await handlerOf(topic).session({
            words: now.text, about: now.about ?? [], before: turns.slice(0, -1), said: turns.slice(0, -1).slice(-8).map(turn => ({ you: turn.you, text: said(turn) })),
            room: Math.max(1500, Math.min(Number(options.reads) || Infinity, fits - ANSWER - 500)), talk: options.talk,
            chat: options.chat ? deps.chat() : [], card: options.card && !['character', 'chat', 'replies'].includes(topic.kind) ? deps.card() : '', mind: forAi(minded()),
        });
        for (let round = 0; ; round++) {
            const { systemPrompt, prompt, reading } = session.question(round >= ROUNDS);
            const reply = await ask({ systemPrompt, prompt, tokens: ANSWER, profile: options.profile });
            if (reply === null || stopped) return;
            const got = readAnswer(reply);
            const reads = !got.blocks.length && round < ROUNDS ? await session.more?.(got, reading) ?? 0 : 0;
            if (reads) {
                assistantRun.reads = reads;
                deps.onChange();
                continue;
            }
            const changes: Change[] = [];
            for (const block of options.talk ? [] : got.blocks) {
                const change = makes(block, session.macros) ?? await session.change(block, reading);
                if (change) changes.push(change);
            }
            const text = fromAi(got.words, session.macros);
            if (!text && !changes.length && !got.broken && !got.cut) throw new Error('The answer came back empty.');
            keep(key, [...talkOf(key), { you: false, text, changes, reading, broken: got.broken > 0, cut: got.cut }]);
            return;
        }
    } catch (error) {
        console.warn('[Pocket Tavern]', 'The assistant got no answer.', error);
        assistantRun.failed = key;
    } finally {
        assistantRun.key = '';
        deps.onChange();
    }
}

/* -- Accept, refuse, take back -------------------------------------------------------------------------- */

let last: Promise<unknown> = Promise.resolve();
/**
 * Makes or takes back a change once the one before it is saved: each is worked out from what is stored then.
 * Resolves to what is said when that can no longer be done, or ''.
 */
function decide(change: Change, state: 'taken' | 'back'): Promise<string> {
    const about = topic;
    const work = async () => {
        if ((change.state === 'taken') === (state === 'taken')) return '';
        const handler = handlerOf(about);
        const wrong = await (state === 'taken' ? handler.take(change) : handler.back(change));
        if (!wrong) change.state = state;
        saved(keyOf(about));
        return wrong;
    };
    const done = last.then(work, work);
    last = done;
    return done;
}
export const takeChange = (change: Change) => decide(change, 'taken');
export const takeBack = (change: Change) => decide(change, 'back');

/** Writes down what became of the changes. */
export const saved = (key = keyOf(topic)) => keep(key, talkOf(key));
