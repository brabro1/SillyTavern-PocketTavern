// Memory (DESIGN.md → Playing along): what matters in a chat, kept in the chat's own metadata through SillyTavern, and put
// before the AI with every reply, so it is still known when the messages it came from no longer fit. What came from a message
// goes when that message is deleted or replaced; what you wrote or changed yourself stays.
import { readFromChat, saveWithChat } from './chat-store.ts';
import { alike, relevance } from './look-prompts.ts';
import { playOffered, playOptions } from './play-options.ts';
import { plainWords, weigh } from './story-text.ts';
import type { Changed, Found, MemoryKind } from './look-prompts.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupMemory(supplied: typeof deps) {
    deps = supplied;
}

/** One thing kept. `mine`: written or changed by the player, so nothing but the player takes it away. */
export type Memory = { id: string; kind: MemoryKind; name: string; text: string; at: number; mine?: boolean };
/** One thing found that waits for a yes; `replaces` is the memory it rewords. */
export type Waiting = Memory & { replaces?: string };
export type MemoryStore = {
    items: Memory[];
    waiting: Waiting[];
    /** The messages read so far: after `from`, up to `upTo`. */
    from: number;
    upTo: number;
};

/** Tokens a reply gives to what is remembered. */
const ROOM = { small: 300, normal: 700, large: 1500 };
export const KINDS: MemoryKind[] = ['people', 'promises', 'events'];

const count = () => deps.context().chat?.length ?? 0;
const newId = () => Math.random().toString(36).slice(2, 10);

/** What this chat remembers. A path that left the story earlier does not know what came later. */
export function memoryOf(): MemoryStore {
    const saved = readFromChat('memory') as Partial<MemoryStore> | undefined;
    const total = count();
    const here = (item: Memory) => !!item?.text && (item.mine || item.at <= total);
    return {
        items: (Array.isArray(saved?.items) ? saved.items : []).filter(here),
        waiting: (Array.isArray(saved?.waiting) ? saved.waiting : []).filter(here),
        from: Number(saved?.from) || 0,
        upTo: Math.min(Number(saved?.upTo) || 0, total),
    };
}

const keep = (store: MemoryStore, later = false) => saveWithChat('memory', store.items.length || store.waiting.length || store.upTo ? store : undefined, later);

/** Files what the AI found: straight in, or waiting for a yes. Returns how many are new. */
export async function addFound(found: Found[], changed: Changed[], known: Memory[], read: { from: number; upTo: number }) {
    const store = memoryOf();
    const auto = playOptions('memory').keep === 'auto';
    const fresh: Waiting[] = [];
    for (const item of found) {
        const twin = store.items.find(other => alike(other.text, item.text));
        if (twin || [...store.waiting, ...fresh].some(other => alike(other.text, item.text))) continue;
        // More about someone already known rewords what is there.
        const person = item.kind === 'people' && item.name ? store.items.find(other => other.kind === 'people' && other.name.toLowerCase() === item.name.toLowerCase()) : null;
        fresh.push({ id: newId(), ...item, ...(person ? { replaces: person.id } : {}) });
    }
    for (const change of changed) {
        const old = known[change.known - 1];
        const now = old && store.items.find(item => item.id === old.id);
        if (!now || alike(now.text, change.text) || fresh.some(item => item.replaces === now.id)) continue;
        // A person's line comes back with the name in front.
        const text = now.name && change.text.toLowerCase().startsWith(`${now.name.toLowerCase()}: `) ? change.text.slice(now.name.length + 2) : change.text;
        fresh.push({ id: newId(), kind: now.kind, name: now.name, text, at: change.at, replaces: now.id });
    }
    Object.assign(store, read);
    if (auto) for (const item of fresh) accept(store, item);
    else {
        // A newer wording takes the place of one that still waits.
        store.waiting = store.waiting.filter(item => !item.replaces || !fresh.some(other => other.replaces === item.replaces));
        store.waiting.push(...fresh);
    }
    await keep(store);
    return fresh.length;
}

function accept(store: MemoryStore, { replaces, ...item }: Waiting) {
    const at = replaces ? store.items.findIndex(other => other.id === replaces) : -1;
    if (at < 0) store.items.push(item);
    else store.items[at] = { ...item, id: store.items[at].id, ...(store.items[at].mine ? { mine: true } : {}) };
}

/** Keeps what waits: one of them, or all. */
export async function keepWaiting(id?: string) {
    const store = memoryOf();
    for (const item of store.waiting) if (!id || item.id === id) accept(store, item);
    store.waiting = id ? store.waiting.filter(item => item.id !== id) : [];
    await keep(store);
}

/** Lets go of what waits: one of them, or all. */
export async function dropWaiting(id?: string) {
    const store = memoryOf();
    store.waiting = id ? store.waiting.filter(item => item.id !== id) : [];
    await keep(store);
}

/** Saves one written or changed by hand, kept or still waiting. */
export async function writeMemory(item: { id?: string; kind: MemoryKind; name: string; text: string }) {
    const store = memoryOf();
    const waiting = store.waiting.find(other => other.id === item.id);
    if (waiting) {
        accept(store, { ...waiting, ...item, id: waiting.id });
        store.waiting = store.waiting.filter(other => other !== waiting);
        const saved = store.items.find(other => other.id === (waiting.replaces ?? waiting.id) || other.id === waiting.id);
        if (saved) saved.mine = true;
    } else {
        const old = store.items.find(other => other.id === item.id);
        if (old) Object.assign(old, item, { mine: true });
        else store.items.push({ ...item, id: newId(), at: count(), mine: true });
    }
    await keep(store);
}

export async function removeMemory(id: string) {
    const store = memoryOf();
    store.items = store.items.filter(item => item.id !== id);
    await keep(store);
}

/** Brings what another chat remembers into this one, without what is already here. Returns how many came. */
export async function bringMemories(items: Memory[]) {
    const store = memoryOf();
    const fresh = items.filter(item => item?.text && !store.items.some(other => alike(other.text, item.text)));
    store.items.push(...fresh.map(item => ({ id: newId(), kind: KINDS.includes(item.kind) ? item.kind : 'events' as const, name: String(item.name ?? ''), text: String(item.text), at: 0, mine: true })));
    if (fresh.length) await keep(store);
    return fresh.length;
}

/** Messages after `left` are gone, or were replaced: what came from them goes too. SillyTavern saves the chat itself then. */
export function rewindMemory(left: number) {
    const saved = readFromChat('memory') as MemoryStore | undefined;
    if (!saved || (saved.upTo <= left && ![...saved.items ?? [], ...saved.waiting ?? []].some(item => !item.mine && item.at > left))) return false;
    const stays = (item: Memory) => item.mine || item.at <= left;
    void keep({ from: Math.min(saved.from || 0, left), upTo: Math.min(saved.upTo || 0, left), items: (saved.items ?? []).filter(stays), waiting: (saved.waiting ?? []).filter(stays) }, true);
    return true;
}

/** A memory as one line. */
export const memoryLine = (item: Pick<Memory, 'name' | 'text'>) => (item.name ? `${item.name}: ${item.text}` : item.text);

/** What fits, the most useful first: about what was just said, then promises and people, then the newest. */
export function memoriesFor(room: number): Memory[] {
    const chat = deps.context().chat ?? [];
    const recent = chat.slice(-6).map(message => `${message.name} ${plainWords(message)}`).join(' ');
    const { items } = memoryOf();
    const ranked = items.map((item, i) => ({ item, score: relevance(memoryLine(item), recent) * 2 + (item.kind === 'events' ? 0 : 1) + i / items.length })).sort((a, b) => b.score - a.score);
    const chosen = new Set<Memory>();
    for (const { item } of ranked) {
        const size = weigh(memoryLine(item)) + 3;
        if (size > room) continue;
        room -= size;
        chosen.add(item);
    }
    return items.filter(item => chosen.has(item));
}

/** What goes with a reply, or '' when there is nothing. */
export function memoryNote(): string {
    const options = playOptions('memory');
    if (!playOffered('memory') || !options.tell) return '';
    const items = memoriesFor(ROOM[options.room] ?? ROOM.normal);
    if (!items.length) return '';
    const titles: Record<MemoryKind, string> = { people: 'People', promises: 'Promises and secrets (a secret is known only to those it names)', events: 'What happened' };
    return [
        '[Remembered from earlier in this story. All of it is true. Act on it when it matters; never list it.',
        ...KINDS.flatMap(kind => {
            const lines = items.filter(item => item.kind === kind).map(item => `- ${memoryLine(item)}`);
            return lines.length ? [`${titles[kind]}:`, ...lines] : [];
        }),
    ].join('\n') + ']';
}
