// The Story page's own work (DESIGN.md → Story): the recap, kept in the chat's own metadata through SillyTavern so it
// goes wherever the chat goes; the paths a chat branched into, read from SillyTavern's saved chats; its numbers.
import { t } from '../core/i18n.ts';
import { chatTitle } from '../ui/chat-row.ts';
import { replyIsRunning, responseTokens } from './draft/draft.ts';
import type { AppDeps } from '../core/deps.ts';
import type { RecentChat } from '../ui/chat-row.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context' | 'isConnected'> & { onChange: () => void } = null!;

export function setupStory(supplied: typeof deps) {
    deps = supplied;
}

/** The chat metadata key Pocket Tavern keeps the recap under. */
const KEY = 'pocket_tavern';
/** Room asked for the recap's own words, in tokens. */
const RECAP_TOKENS = 700;
/** More saved chats than this are not compared for the Map. */
const MAX_PATHS = 60;

export type Recap = {
    text: string;
    /** How many of the chat's messages it covers. */
    upTo: number;
    /** SillyTavern's Summarize wrote it; there is none of Pocket Tavern's yet. */
    summarize?: boolean;
};

/* -- The recap --------------------------------------------------------------------------------------- */

const messages = () => deps.context().chat ?? [];

/** This chat's recap: its own, or what SillyTavern's Summarize last wrote for it. */
export function currentRecap(): Recap | null {
    const chat = messages();
    const saved = (deps.context().chatMetadata?.[KEY] as { recap?: Partial<Recap> } | undefined)?.recap;
    if (typeof saved?.text === 'string' && saved.text.trim()) return { text: saved.text, upTo: Math.min(Number(saved.upTo) || 0, chat.length) };
    for (let i = chat.length - 1; i >= 0; i--) {
        const memory = chat[i]?.extra?.memory;
        if (typeof memory === 'string' && memory.trim()) return { text: memory.trim(), upTo: i + 1, summarize: true };
    }
    return null;
}

/** Saves the recap with the chat, through SillyTavern. Empty text removes it. */
export async function saveRecap(text: string, upTo: number) {
    const context = deps.context();
    const own = { ...(context.chatMetadata[KEY] as Record<string, unknown> | undefined) };
    if (text.trim()) own.recap = { text: text.trim(), upTo };
    else delete own.recap;
    if (Object.keys(own).length) context.chatMetadata[KEY] = own;
    else delete context.chatMetadata[KEY];
    await context.saveMetadata();
}

/** The recap being written: which messages it reads now, out of how many. */
export const recapRun: { busy: boolean; from: number; to: number; total: number } = { busy: false, from: 0, to: 0, total: 0 };
let stopped = false;
/** Ends the wait for a reply that is no longer wanted. */
let letGo = () => {};

/** A message as the recap reads it. */
function line(message: StMessage) {
    const words = String(message.mes ?? '').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();
    return words ? `${message.name}: ${words}` : '';
}

/** About how many tokens a text is: other scripts take more of them per letter than English does. */
function weigh(text: string) {
    let other = 0;
    for (const letter of text) if (letter.charCodeAt(0) > 0x2ff) other++;
    return other + (text.length - other) / 3.6;
}

/** How much of the chat one request can hold. */
function roomFor() {
    const context = deps.context();
    const limit = context.mainApi === 'openai' ? Number(context.chatCompletionSettings?.openai_max_context) : Number(context.maxContext);
    return Math.min(16000, Math.max(1200, ((limit || 4096) - RECAP_TOKENS - 500) * 0.75));
}

function recapPrompt(before: string, lines: string[]) {
    const you = deps.context().name1;
    return {
        systemPrompt: 'You keep the notes of a roleplay for its reader. You are not a character in it, and you never continue the story.',
        prompt: [
            `${you} comes back to this story after a break. Write a recap of everything that has happened so far.`,
            '',
            'Rules:',
            `- Speak to the reader as "you": you is ${you}.`,
            '- Two or three short paragraphs, 160 words at most. Say what happened, who matters, and what was promised or is still open. The last paragraph says where things stand now.',
            '- Only what the messages say. Invent nothing.',
            '- Write in the language of the messages.',
            '- Plain text only: no title, no list, no notes about the recap.',
            '',
            ...(before ? ['[The recap so far]', before, ''] : []),
            before ? '[What happened after it]' : '[The story]',
            ...lines,
            '',
            before ? 'Write the new recap of all of it, the old part and the new part together.' : 'Write the recap.',
        ].join('\n'),
    };
}

const clean = (text: string) => String(text ?? '')
    .replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '')
    .replace(/^\s*(\*\*|#+\s*)?(recap|the story so far)(\*\*)?\s*:?\s*\n+/i, '')
    .trim();

/**
 * Writes the recap, or brings it up to date: the messages since the last one are added to it. When nothing is new, it is
 * written again from the first message. A long story is read in parts; what is done is kept when you stop.
 */
export async function writeRecap() {
    if (recapRun.busy) return;
    const context = deps.context();
    const toast = (kind: 'warning' | 'error', text: string) => globalThis.toastr?.[kind](t(text));
    if (!deps.isConnected()) return void toast('warning', 'Connect to an AI first.');
    if (replyIsRunning()) return void toast('warning', 'Wait for the current reply to finish.');
    const chatId = context.getCurrentChatId();
    const chat = [...messages()];
    const old = currentRecap();
    const fresh = !old || old.upTo >= chat.length;
    let text = fresh ? '' : old.text;
    let next = fresh ? 0 : old.upTo;
    const same = () => deps.context().getCurrentChatId() === chatId;
    Object.assign(recapRun, { busy: true, from: next + 1, to: next + 1, total: chat.length });
    stopped = false;
    try {
        const room = roomFor();
        while (next < chat.length) {
            const lines: string[] = [];
            const start = next;
            for (let used = weigh(text); next < chat.length; next++) {
                const words = chat[next]?.is_system ? '' : line(chat[next]);
                const size = weigh(words);
                if (lines.length && used + size > room) break;
                // One message longer than the room keeps its start.
                if (words) lines.push(size > room ? words.slice(0, Math.floor(room * 2)) : words);
                used += size;
            }
            if (!lines.length) break;
            Object.assign(recapRun, { from: start + 1, to: next });
            deps.onChange();
            const have = responseTokens();
            const reply = clean(await Promise.race([
                context.generateRaw({ ...recapPrompt(text, lines), trimNames: false, ...(have < RECAP_TOKENS ? { responseLength: RECAP_TOKENS } : {}) }),
                new Promise<string>(resolve => { letGo = () => resolve(''); }),
            ]));
            if (stopped || !same()) return;
            if (!reply) throw new Error('The recap came back empty.');
            text = reply;
            await saveRecap(text, next);
        }
    } catch (error) {
        if (stopped || !same()) return;
        console.warn('[Pocket Tavern]', 'Story: the recap could not be written.', error);
        toast('error', 'The recap could not be written. Check the connection and try again.');
    } finally {
        recapRun.busy = false;
        deps.onChange();
    }
}

export function stopRecap() {
    if (!recapRun.busy) return;
    stopped = true;
    deps.context().stopGeneration();
    letGo();
}

/* -- The Map ----------------------------------------------------------------------------------------- */

/** One saved chat in the family of the open one. */
export type StoryPath = {
    /** The chat file's name, without its ending. */
    file: string;
    /** Its own name, or the first words written on it. The user's words, never translated. */
    title: string;
    /** The message it leaves its parent after (1 is the first), or 0 for the first chat. */
    from: number;
    /** How many messages it has. */
    count: number;
    /** It is the chat open now. */
    here: boolean;
    /** It is the open chat, or one it came from. */
    onWay: boolean;
    paths: StoryPath[];
};

type Saved = { file: string; parent: string; messages: StMessage[] | null };

const bare = (name: unknown) => String(name ?? '').replace(/\.jsonl$/i, '');

async function post(url: string, body: Record<string, unknown>) {
    const response = await fetch(url, { method: 'POST', headers: deps.context().getRequestHeaders(), body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
}

/** A saved chat's messages and the chat it came from, from SillyTavern. */
async function readChat(file: string): Promise<{ parent: string; messages: StMessage[] }> {
    const context = deps.context();
    const character = context.characters[context.characterId as number];
    const lines = await (context.groupId ? post('/api/chats/group/get', { id: file }) : post('/api/chats/get', { ch_name: character?.name, file_name: file, avatar_url: character?.avatar }));
    const list = (Array.isArray(lines) ? lines : []) as (StMessage & { chat_metadata?: { main_chat?: string } })[];
    const head = list[0]?.chat_metadata ? list[0] : null;
    return { parent: bare(head?.chat_metadata?.main_chat), messages: head ? list.slice(1) : list };
}

/** Every saved chat with this character or group, and the chat each one came from. */
async function savedChats(): Promise<Map<string, Saved>> {
    const context = deps.context();
    const found = new Map<string, Saved>();
    if (context.groupId) {
        // SillyTavern lists a group's chats by name only, so each one is read.
        const group = context.groups.find(item => String(item.id) === String(context.groupId));
        const files = (group?.chats ?? []).slice(-MAX_PATHS);
        await Promise.all(files.map(async file => {
            const chat = await readChat(file).catch(() => null);
            if (chat) found.set(file, { file, ...chat });
        }));
        return found;
    }
    const list = await post('/api/characters/chats', { avatar_url: context.characters[context.characterId as number]?.avatar, metadata: true });
    for (const chat of Object.values(list ?? {}) as (RecentChat & { chat_metadata?: { main_chat?: string } })[]) {
        if (!chat?.file_name) continue;
        const file = bare(chat.file_name);
        found.set(file, { file, parent: bare(chat.chat_metadata?.main_chat), messages: null });
    }
    return found;
}

/** How many messages two chats share from the start. */
function shared(a: StMessage[], b: StMessage[]) {
    let count = 0;
    while (count < a.length && count < b.length) {
        const [one, two] = [a[count], b[count]];
        const same = one.is_user === two.is_user && one.name === two.name && (one.mes === two.mes || (!!one.send_date && one.send_date === two.send_date && one.swipe_id === two.swipe_id));
        if (!same) break;
        count++;
    }
    return count;
}

/** The open chat's family: the chat it all started in, with every path that left it. */
export async function storyMap(): Promise<StoryPath | null> {
    const context = deps.context();
    const open = bare(context.getCurrentChatId());
    if (!open) return null;
    const chats = await savedChats();
    chats.set(open, { file: open, parent: bare(context.chatMetadata?.main_chat), messages: messages() });
    // Up to where it started; a chat that is gone, or a circle, ends the climb.
    const way = [open];
    for (let up = chats.get(open)!.parent; up && chats.has(up) && !way.includes(up); up = chats.get(up)!.parent) way.push(up);
    const family = [way[way.length - 1]];
    for (const file of family) {
        for (const chat of chats.values()) if (chat.parent === file && !family.includes(chat.file) && family.length < MAX_PATHS) family.push(chat.file);
    }
    await Promise.all(family.map(async file => {
        const chat = chats.get(file)!;
        chat.messages ??= (await readChat(file).catch(() => null))?.messages ?? [];
    }));
    const build = (file: string, parent: Saved | null): StoryPath => {
        const chat = chats.get(file)!;
        const own = chat.messages ?? [];
        const from = parent ? shared(parent.messages ?? [], own) : 0;
        // A name someone gave it, or else what happens first on this path.
        const named = chatTitle(file);
        const given = named.raw && !/(Branch|Checkpoint) #\d+/.test(file);
        const first = parent ? own.slice(from).find(message => !message.is_system && message.mes?.trim()) : null;
        const words = first ? String(first.extra?.display_text ?? first.mes).replace(/<[^>]+>/g, ' ').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90) : '';
        return {
            file,
            title: given || !words ? named.text : words,
            from,
            count: own.length,
            here: file === open,
            onWay: way.includes(file),
            paths: family.filter(other => other !== file && chats.get(other)!.parent === file && other !== family[0]).map(other => build(other, chat)).sort((a, b) => a.from - b.from),
        };
    };
    return build(family[0], null);
}

/* -- In numbers -------------------------------------------------------------------------------------- */

export type StoryNumbers = { words: number; minutes: number; yours: number; theirs: number; share: number; reply: number };

/** The open chat in numbers, or null while it has no messages. */
export function storyNumbers(): StoryNumbers | null {
    const count = { yours: 0, theirs: 0, yourWords: 0, theirWords: 0 };
    for (const message of messages()) {
        if (!message || message.is_system) continue;
        const words = String(message.extra?.display_text ?? message.mes ?? '').split(/\s+/).filter(Boolean).length;
        if (message.is_user) {
            count.yours++;
            count.yourWords += words;
        } else {
            count.theirs++;
            count.theirWords += words;
        }
    }
    if (!count.yours && !count.theirs) return null;
    const words = count.yourWords + count.theirWords;
    return {
        words,
        minutes: Math.max(1, Math.round(words / 220)),
        yours: count.yours,
        theirs: count.theirs,
        share: words ? Math.round((count.yourWords / words) * 100) : 0,
        reply: count.theirs ? Math.round(count.theirWords / count.theirs) : 0,
    };
}
