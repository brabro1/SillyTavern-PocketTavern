// Reading along for Memory and Right now (DESIGN.md → Playing along): one request finds what is worth keeping and how things
// stand. It runs when asked, or by itself as often as the settings say; then quietly, and never in the way of a reply.
import { t } from '../core/i18n.ts';
import { ask, readyToAsk, stopAsking } from './ask.ts';
import { lookPrompt, readLook } from './look-prompts.ts';
import { addFound, KINDS, memoryLine, memoryOf } from './memory.ts';
import { nowAge, nowOf, saveNow } from './now.ts';
import { playOffered, playOptions } from './play-options.ts';
import { plainWords, roomFor, weigh } from './story-text.ts';
import { safe } from '../core/lifecycle.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context'> & {
    /** The look started, went on, or ended. */
    onChange: () => void;
} = null!;

export function setupLook(supplied: typeof deps) {
    deps = supplied;
}

/** Room for the answer, in tokens. */
const ANSWER = 700;
/** The first time by itself it starts here, not at a long chat's first message. */
const START = 20;
/** Messages read for Right now alone. */
const RECENT = 12;
/** After a reply: SillyTavern saves the chat, and another member of a group may speak. */
const PAUSE = 1500;

type What = { memory: boolean; now: boolean };
/** The look running now: what for, and which messages it reads. */
export const lookRun = { busy: false, memory: false, now: false, from: 0, to: 0, total: 0 };

/** Everyone in the chat but the player. */
export function othersHere() {
    const context = deps.context();
    if (!context.groupId) return context.name2 ? [context.name2] : [];
    const group = context.groups.find(item => String(item.id) === String(context.groupId));
    return (group?.members ?? []).map(avatar => context.characters.find(character => character.avatar === avatar)?.name ?? '').filter(Boolean);
}

/** Every message that says something, from `start`, as numbered lines. */
function numbered(chat: StMessage[], start: number, room: number) {
    const lines: string[] = [];
    let next = start;
    for (let used = 0; next < chat.length; next++) {
        const words = chat[next]?.is_system ? '' : plainWords(chat[next]);
        if (!words) continue;
        const line = `#${next + 1} ${chat[next].name}: ${words}`;
        const size = weigh(line);
        if (lines.length && used + size > room) break;
        lines.push(size > room ? line.slice(0, Math.floor(room * 2)) : line);
        used += size;
    }
    return { lines, next };
}

/**
 * Reads the chat for what is asked. `all` reads it again from the first message. `quiet`: nobody is waiting, so it says
 * nothing and gives way. What is finished is kept when it is stopped.
 */
export async function look({ memory, now, all = false, quiet = false }: What & { all?: boolean; quiet?: boolean }) {
    if (lookRun.busy && !quiet) stopAsking();
    if (!readyToAsk(quiet)) return;
    const context = deps.context();
    const chatId = context.getCurrentChatId();
    const chat = [...context.chat ?? []];
    if (!chatId || !chat.length) return;
    const same = () => deps.context().getCurrentChatId() === chatId;
    const options = playOptions('memory');
    const kinds = KINDS.filter(kind => options[kind]);
    const reads = memory && kinds.length > 0;
    const before = memoryOf();
    let next = 0;
    if (!reads) next = Math.max(0, chat.length - RECENT);
    else if (!all) next = before.upTo ? (before.upTo >= chat.length ? Math.max(0, chat.length - RECENT) : before.upTo) : quiet ? Math.max(0, chat.length - START) : 0;
    const from = all || !before.upTo ? next : before.from;
    const mine = {};
    running = mine;
    Object.assign(lookRun, { busy: true, memory: reads, now, from: next + 1, to: next + 1, total: chat.length });
    let fresh = 0;
    try {
        const room = roomFor(context, ANSWER + 800);
        while (next < chat.length) {
            const part = numbered(chat, next, room);
            if (!part.lines.length) break;
            Object.assign(lookRun, { from: next + 1, to: part.next });
            deps.onChange();
            const known = reads ? memoryOf().items.slice(-60) : [];
            const last = part.next >= chat.length;
            const scene = playOptions('now');
            const answer = await ask({
                ...lookPrompt({
                    you: context.name1,
                    others: othersHere(),
                    lines: part.lines,
                    memory: reads ? { kinds, known: known.map(memoryLine), notes: options.notes.trim(), language: options.language.trim() } : null,
                    now: now && last ? { before: nowOf(), people: scene.people, carry: scene.carry, between: scene.between } : null,
                }),
                tokens: ANSWER,
                profile: (reads ? options : scene).profile,
                quiet,
            });
            if (answer === null || !same() || running !== mine) return;
            const got = readLook(answer, { first: next + 1, last: part.next });
            // The chat changed while it was read (a message deleted, another version): what it found is about another chat.
            if ((deps.context().chat?.length ?? 0) < part.next) return;
            next = part.next;
            if (reads) fresh += await addFound(got.found.filter(item => kinds.includes(item.kind)), got.changed, known, { from, upTo: next });
            if (now && last && got.scene) await saveNow(got.scene);
            else if (now && last && !quiet) globalThis.toastr?.info(t('The chat does not say where everyone is yet.'));
        }
        if (reads && !fresh && !quiet) globalThis.toastr?.info(t('Nothing new to remember.'));
    } catch (error) {
        if (!same() || running !== mine) return;
        console.warn('[Pocket Tavern]', 'Reading along failed.', error);
        if (!quiet) globalThis.toastr?.error(t('The AI could not read the chat. Check the connection and try again.'));
    } finally {
        if (running === mine) {
            running = null;
            lookRun.busy = false;
            deps.onChange();
        }
    }
}

let running: object | null = null;

export function stopLook() {
    if (!lookRun.busy) return;
    stopAsking();
}

/** What is due by the settings, now that the chat has grown. */
function due(): What {
    const total = deps.context().chat?.length ?? 0;
    const grown = (part: 'memory' | 'now', since: number) => {
        const { when, every } = playOptions(part);
        return playOffered(part) && when !== 'ask' && since >= (when === 'reply' ? 1 : every);
    };
    const now = nowOf();
    return { memory: grown('memory', total - memoryOf().upTo), now: grown('now', now ? nowAge(now) : total) };
}

let timer = 0;

/** A reply is done: looks at it in a moment, when that is wanted. */
export function lookSoon() {
    window.clearTimeout(timer);
    const { memory, now } = due();
    if (!memory && !now) return;
    timer = window.setTimeout(safe('reading along', async () => {
        if (!deps.active() || !readyToAsk(true)) return;
        const together = playOptions('memory').profile === playOptions('now').profile;
        if (memory && now && !together) {
            await look({ memory: true, now: false, quiet: true });
            if (readyToAsk(true)) await look({ memory: false, now: true, quiet: true });
        } else await look({ memory, now, quiet: true });
    }), PAUSE);
}

export function dontLook() {
    window.clearTimeout(timer);
}
