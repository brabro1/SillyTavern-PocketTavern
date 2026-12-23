// What the assistant knows of the app (DESIGN.md → The assistant → On its first page it also knows the app): the settings and the
// parts of the guide that match what it looks for, and one setting as a change.
import { clean } from '../lore/order.ts';
import { weigh } from '../story-text.ts';
import { choose, sameValue } from '../../ui/setting-read.ts';
import type { PageSetting } from '../../ui/setting-read.ts';
import type { Block } from './answer.ts';
import type { Change } from './topic.ts';

/** A setting with where it is, or a whole page. */
export type AppSetting = Omit<PageSetting, 'el' | 'kind'> & { kind: PageSetting['kind'] | 'page'; key: string; path: string; show: () => void };
/** Another setting that changed along with one. */
export type Side = { key: string; was: string; to: string };
export type App = {
    settings: () => Promise<AppSetting[]>;
    guide: () => Promise<string>;
    now: (key: string) => Promise<string | null>;
    set: (key: string, value: string) => Promise<Side[] | null>;
    /** The language of the app's words. */
    language: () => string;
};

const LOOK = `They may also ask about the app itself: SillyTavern with Pocket Tavern on it, its pages and its settings. Names and places differ from what you remember, so do not answer that from memory. First look it up: write
<op type="find">two or three words, other words for it</op>
and stop there. You get the settings and the parts of the guide that match, and then you answer. Look for the words the screen would show, in the app's language and in English.`;
const SET = `When they want a setting changed, propose it, one block for each:
<op type="set" id="ID">the new value</op>
ID is the one in square brackets, like s3. The value is on or off, one of its choices word for word, or a number in its range. To take them to a setting or a page, or for one that only they can change:
<op type="show" id="ID"></op>
Propose only what was asked for, and the least that does it. When a wish can be met in several ways, propose the best one and name the others. In your words call settings by their names and say where they are, never by their IDs.`;

/** What it is told about the app: how to look, how to change a setting, or that it knows nothing of it. */
export const appTold = (knows: App | null, talk: boolean) => [
    knows ? `${LOOK}${talk ? ' That block is the only one you may write.' : `\n\n${SET}`}\nThe app's language: ${knows.language()}.` : 'You know nothing about the settings of the app: say so if they ask.',
    talk ? '' : 'Explain in a sentence or two first.',
].filter(Boolean).join('\n\n');

const wordsIn = (text: string) => clean(text).split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 1);

/** How well a text matches words: whole words count most, the beginning of one less. */
function score(words: string[], fields: [string, number][]) {
    let total = 0;
    let met = 0;
    for (const word of words) {
        let best = 0;
        for (const [text, worth] of fields) {
            const at = clean(text);
            const hit = new RegExp(`(^|[^\\p{L}\\p{N}])${word}($|[^\\p{L}\\p{N}])`, 'u').test(at) ? 1 : word.length > 2 && at.includes(word) ? 0.6 : 0;
            best = Math.max(best, hit * worth);
        }
        total += best;
        met += Number(best > 0);
    }
    return words.length ? total * (met / words.length) : 0;
}
export function bestOf<T>(all: T[], query: string, fields: (one: T) => [string, number][], most: number): T[] {
    const words = [...new Set(wordsIn(query))];
    return all.map(one => ({ one, worth: score(words, fields(one)) })).filter(({ worth }) => worth > 0).sort((a, b) => b.worth - a.worth).slice(0, most).map(({ one }) => one);
}
export const bestSettings = (all: AppSetting[], query: string, most: number) => bestOf(all, query, one => [[one.label, 3], [one.path, 1.5], [one.hint, 1]], most);

/**
 * The settings that match while someone types, without the AI. A few words are a search: all of them have to be there. A longer
 * sentence only finds a setting whose whole name is in it, so telling an idea for a character lists nothing.
 */
export function settingsFor(all: AppSetting[], text: string) {
    const words = wordsIn(text);
    if (clean(text).length < 3 || !words.length) return [];
    const search = words.length <= 3;
    const found = all.filter(one => {
        if (search) return words.every(word => clean(`${one.label} ${one.path}`).includes(word));
        const name = wordsIn(one.label);
        return name.length > 1 && ` ${words.join(' ')} `.includes(` ${name.join(' ')} `);
    });
    return bestSettings(found, text, 3);
}

/** The guide in pieces that make sense alone: each point with the headings over it. */
export function guidePieces(guide: string) {
    const pieces: { about: string; text: string }[] = [];
    const over: string[] = [];
    let text = '';
    const end = () => {
        if (text.trim()) pieces.push({ about: over.filter(Boolean).join(' › '), text: text.trim().slice(0, 1200) });
        text = '';
    };
    for (const line of guide.split('\n')) {
        const heading = /^(#{1,4})\s+(.*)$/.exec(line);
        if (heading) {
            end();
            over.length = heading[1].length - 1;
            over[heading[1].length - 1] = heading[2];
        } else {
            if (/^([-*]|\d+\.)\s|^$/.test(line)) end();
            text += `${line}\n`;
        }
    }
    end();
    return pieces;
}

const shownValue = (value: string) => value.replace(/\s+/g, ' ').slice(0, 80);
async function described(id: string, one: AppSetting) {
    const place = `[${id}] ${one.label}${one.path ? ` (${one.path})` : ''}`;
    if (one.kind === 'page') return `${place}. A page${one.hint ? `: ${one.hint}` : ''}`;
    if (!one.can) return `${place}. Only they can change it.${one.hint ? ` ${one.hint}` : ''}`;
    const { value, options, min, max } = await one.can();
    return `${place}. Now: ${shownValue(value)}. ${options ? `Choices: ${options.map(shownValue).join('; ')}.` : one.kind === 'switch' ? 'on or off.' : min === undefined ? 'A number.' : `A number from ${min} to ${max}.`}${one.hint ? ` ${one.hint}` : ''}`;
}

/** What was looked up for one question. */
export function lookUp(app: App, room: number) {
    const looked = new Set<string>();
    const lines: string[] = [];
    const told = new Set<string>();
    const ids = new Map<string, AppSetting>();
    let all: Promise<AppSetting[]> | null = null;
    const settings = () => (all ??= app.settings());
    const add = (line: string) => {
        room -= weigh(line) + 2;
        if (room > 0) lines.push(line);
        return room > 0;
    };
    /** A setting it was not told about yet, with an ID to name it by; null when it was. */
    const line = async (one: AppSetting) => {
        if (told.has(one.key)) return null;
        told.add(one.key);
        const id = `s${ids.size + 1}`;
        ids.set(id, one);
        return described(id, one);
    };
    return {
        lines,
        count: () => looked.size,
        /** The settings of one page as they are now, from the top, for at most this many tokens; the rest of it by name only. */
        async page(page: string, most: number) {
            const shown: string[] = [];
            const all = page ? (await settings()).filter(one => one.key.startsWith(`${page}|`)) : [];
            const theirs = all.filter(one => !one.can).map(one => one.label).join('; ');
            if (theirs) {
                shown.push(`Only they can change these: ${theirs.length > most ? `${theirs.slice(0, most)}…` : theirs}`);
                most -= weigh(shown[0]);
            }
            for (const one of all) {
                if (!one.can) continue;
                const text = await line(one);
                most -= weigh(text ?? '') + 2;
                if (most < 0) break;
                if (text) shown.push(text);
            }
            for (const text of shown) room -= weigh(text) + 2;
            return shown;
        },
        /** Looks for each of the words given. False when all of them were looked for before. */
        async find(asked: string[]) {
            const fresh = asked.flatMap(text => text.split(/[,;\n]/)).map(text => text.trim()).filter(text => text && !looked.has(clean(text))).slice(0, 6);
            if (!fresh.length) return false;
            const [every, pieces] = [await settings(), guidePieces(await app.guide())];
            for (const query of fresh) {
                looked.add(clean(query));
                for (const one of bestSettings(every, query, 7)) {
                    const text = await line(one);
                    if (text && !add(text)) break;
                }
                for (const piece of bestOf(pieces, query, one => [[one.text, 1.5], [one.about, 1]], 3)) {
                    if (told.has(piece.text)) continue;
                    told.add(piece.text);
                    if (!add(`From the guide (${piece.about}): ${piece.text}`)) break;
                }
            }
            if (!lines.length) lines.push('Nothing more in the settings or the guide matches those words.');
            return true;
        },
        /** One setting as a change, or the way to it. */
        async change(block: Block): Promise<Change> {
            const name = block.title ?? '';
            const one = ids.get(block.id.replace(/[[\]]/g, '')) ?? (name ? (await settings()).find(item => clean(item.label) === clean(name)) : undefined);
            const change = { name: one?.label ?? (name || block.id), target: one?.key, set: {}, state: 'open' as const };
            if (!one) return { ...change, op: 'show', why: 'There is no setting with this name.' };
            const goes: Change = { ...change, op: 'show', where: one.path };
            if (block.op === 'show' || !one.can) return goes;
            const { value, options, min, max } = await one.can();
            const said = (block.content ?? '').trim();
            const number = /^-?\d+([.,]\d+)?/.exec(said)?.[0].replace(',', '.');
            const to = one.kind === 'switch' ? (/^(on|yes|true|1)\b/i.test(said) ? 'on' : /^(off|no|false|0)\b/i.test(said) ? 'off' : undefined)
                : options ? choose(options, said)
                    : number === undefined ? undefined : String(min === undefined ? Number(number) : Math.min(max!, Math.max(min, Number(number))));
            if (to === undefined) return { ...goes, op: 'set', why: 'It has no such choice.' };
            return { ...goes, op: 'set', was: value, to, onOff: one.kind === 'switch', same: sameValue(value, to) || undefined };
        },
    };
}

export const setChange = async (app: App | null, change: Change) => {
    const side = await app?.set(change.target!, change.to!);
    if (!side) return 'It could not be changed. Show it changes it by hand.';
    change.side = side;
    return '';
};
/** Puts a setting back, and what changed with it, unless it was changed since. */
export async function unsetChange(app: App | null, change: Change) {
    const now = await app?.now(change.target!);
    if (!app || now === null || now === undefined) return 'It is no longer there.';
    if (!sameValue(now, change.to!)) return 'You changed it since, so it stays as it is.';
    if (!await app.set(change.target!, change.was!)) return 'It could not be changed. Show it changes it by hand.';
    for (const { key, was, to } of change.side ?? []) if (await app.now(key) === to) await app.set(key, was);
    return '';
}
