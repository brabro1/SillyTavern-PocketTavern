// Create asking the AI (DESIGN.md → Create): drafting parts one after another, changing one or a piece of it, ideas, checking
// it over, trying it out and drawing a picture. One thing at a time, stopped when you say so.
import { t } from '../core/i18n.ts';
import { withProfile } from './draft/draft.ts';
import { ask, readyToAsk, stopAsking } from './ask.ts';
import { addEntry, addVersion, isLive, keepMaking, PLAN, partsOf, written } from './create.ts';
import { entriesOf } from './create-save.ts';
import { faultsOf } from './create-faults.ts';
import { avoided, baseOf, createOptions } from './create-options.ts';
import { asksHead, bookPrompt, CHANGES, checkPrompt, forAi, fromAi, headingsOf, ideasPrompt, mendWords, partPrompt, picturePrompt, planPrompt, systemPrompt, tryPrompt, wordsFor } from './create-prompts.ts';
import type { Kind, Making, Part } from './create.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupCreateAi(supplied: typeof deps) {
    deps = supplied;
}

export type Doing = 'plan' | 'write' | 'ideas' | 'check' | 'try' | 'picture';
/** What is being asked right now, and for which one. */
export const createRun = { item: null as Making | null, doing: null as Doing | null, part: null as Part | null, at: 0, of: 0, again: false };
let stopped = false;
/** Draws what changed: the part that was written, or everything (null). Set by the page. */
let onChange: (part: Part | null) => void = () => {};

export function watchCreate(listener: typeof onChange) {
    onChange = listener;
}

export function stopCreate() {
    if (!createRun.doing) return;
    stopped = true;
    stopAsking();
}

/** Runs one thing from start to end; says so when it goes wrong. */
async function run(item: Making, doing: Doing, work: () => Promise<void>) {
    if (createRun.doing || !readyToAsk()) return;
    stopped = false;
    Object.assign(createRun, { item, doing, part: null, at: 0, of: 0, again: false });
    onChange(null);
    try {
        await withProfile(createOptions().profile, work);
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Create: the AI could not answer.', error);
        if (!stopped) globalThis.toastr?.error(t('It could not be written. Check the connection and try again.'));
    } finally {
        Object.assign(createRun, { item: null, doing: null, part: null, again: false });
        onChange(null);
    }
}

/** Takes "Name:", "Title:" and "Words:" off the top of a first draft; whatever is left is the text. */
function readHead(answer: string) {
    const found: Record<string, string> = {};
    const lines = answer.split('\n');
    while (lines.length) {
        const line = lines[0].replace(/[*_#]/g, '').trim();
        const match = /^(name|title|words)\s*[:：]\s*(.*)$/i.exec(line);
        if (!match && line) break;
        // A second "Name:" belongs to the text.
        if (match && found[match[1].toLowerCase()]) break;
        if (match) found[match[1].toLowerCase()] = match[2].trim().replace(/^["“]|["”]$/g, '');
        lines.shift();
    }
    return { name: found.name, title: found.title, words: found.words, text: lines.join('\n').trim() };
}

/** Without the fence, the "Here is …:" and the part's own title some models put around a text. */
const bare = (answer: string) => answer.trim()
    .replace(/^```\w*\n([\s\S]*?)\n?```$/, '$1')
    .replace(/^(?:sure|certainly|of course|here(?:'s| is| are))\b[^\n]*:\s*\n+/i, '')
    .trim();

const splitWords = (text: string) => [...new Set(text.split(/[,，、\n]/).map(word => word.replace(/^[\s\-#"“*]+|[\s"”.*]+$/g, '')).filter(Boolean))];

async function roomFor(item: Making, part: Part, change: string, piece: string, now = item.texts[part] ?? '') {
    if (!change) return Math.max(400, wordsFor(item, part) * 4 + 150);
    const text = piece || now;
    const tokens = await deps.context().getTokenCountAsync(text).catch(() => text.length / 2);
    // Held against the standard, a line can become a page.
    const full = !piece && change.includes(CHANGES['All a good one has']) ? wordsFor(item, part) * 4 : 0;
    return Math.max(400, Math.ceil(tokens * 1.8) + 200 + full);
}

/**
 * Reads what was just written against the standard, and has it written once more when something is off (or always, by the
 * settings). The better of the two stays.
 */
async function secondLook(kind: Kind, item: Making, part: Part, text: string) {
    const { second } = createOptions();
    if (second === 'never') return text;
    const look = (now: string) => faultsOf(forAi(now), {
        base: baseOf(part), avoid: avoided(), words: wordsFor(item, part), headings: headingsOf(item, part), name: item.name, second: item.told === 'second',
    });
    const faults = look(text);
    if (!faults.length && second !== 'always') return text;
    createRun.again = true;
    onChange(part);
    const change = mendWords(faults, second === 'always' || faults.some(fault => /missing/.test(fault)));
    const answer = await ask({ systemPrompt: systemPrompt(), prompt: partPrompt(kind, item, part, change, '', text), tokens: await roomFor(item, part, change, '', text) + 200 }).catch(error => {
        console.warn('[Pocket Tavern]', 'Create: the second look failed; the first text stays.', error);
        return null;
    });
    const better = answer === null || stopped ? '' : bare(answer).replace(/^\W*name\s*:[^\n]*\n\s*(?:title\s*:[^\n]*\n|words\s*:[^\n]*\n)?\s*/i, '');
    return better && look(better).length <= faults.length ? better : text;
}

/** Writes one part, or changes the one there is, or only the `piece` of it at these places. Returns whether it did. */
async function writeOne(kind: Kind, item: Making, part: Part, change: string, piece?: { from: number; to: number }) {
    const now = item.texts[part] ?? '';
    const chosen = piece ? now.slice(piece.from, piece.to) : '';
    const answer = await ask({ systemPrompt: systemPrompt(), prompt: partPrompt(kind, item, part, change, chosen), tokens: await roomFor(item, part, change, chosen) });
    // Stopped, or saved, started over or typed in while it was written.
    if (answer === null || stopped || !isLive(kind, item) || (item.texts[part] ?? '') !== now) return false;
    let text = bare(answer);
    if (asksHead(item, part, change)) {
        const got = readHead(text);
        text = got.text;
        if (got.name && !item.name.trim()) item.name = got.name;
        if (got.title && part === 'persona' && !item.title.trim()) item.title = got.title;
        if (got.words && part === 'lore' && !item.keys.length) item.keys = splitWords(got.words).slice(0, 8);
    } else if (!/^\W*name\s*:/i.test(forAi(now))) {
        // Some models start every answer with the name again.
        text = text.replace(/^\W*name\s*:[^\n]*\n\s*(?:title\s*:[^\n]*\n|words\s*:[^\n]*\n)?\s*/i, '');
    }
    if (!text) throw new Error('The answer came back empty.');
    if (part === 'tags') text = splitWords(text).slice(0, 12).join(', ');
    else if (!piece && part !== 'note' && (!change || change.includes(CHANGES['All a good one has']))) {
        text = await secondLook(kind, item, part, text);
        // Stopped now, what the first try wrote stays.
        if (!isLive(kind, item) || (item.texts[part] ?? '') !== now) return false;
    }
    text = written(kind, item, fromAi(text, now));
    if (piece) {
        const [lead] = /^\s*/.exec(chosen)!;
        const [trail] = /\s*$/.exec(chosen)!;
        text = now.slice(0, piece.from) + lead + text + trail + now.slice(piece.to);
    }
    if (written(kind, item, text) === written(kind, item, now)) {
        globalThis.toastr?.info(t('It came back the same. Say more exactly what to change.'));
        return true;
    }
    addVersion(item, part, text);
    return true;
}

/** Writes these parts one after another; with `change`, rewrites the text each has. */
export function writeParts(kind: Kind, item: Making, parts: Part[], change = '') {
    return run(item, 'write', async () => {
        createRun.of = parts.length;
        for (const [i, part] of parts.entries()) {
            if (stopped || !isLive(kind, item)) return;
            if (!partsOf(kind, item).includes(part)) continue;
            const before = createRun.part;
            Object.assign(createRun, { part, at: i + 1, again: false });
            onChange(before);
            onChange(part);
            await writeOne(kind, item, part, change);
        }
    });
}

export function writePiece(kind: Kind, item: Making, part: Part, change: string, piece: { from: number; to: number }) {
    return run(item, 'write', async () => {
        Object.assign(createRun, { part, at: 1, of: 1 });
        onChange(part);
        await writeOne(kind, item, part, change, piece);
    });
}

/** The parts a draft writes: the ones that are wanted. */
export const partsToDraft = (kind: Kind, item: Making) => partsOf(kind, item).filter(part => !item.skip.includes(part));

/** The parts with nothing in them yet. */
export const emptyParts = (kind: Kind, item: Making) => partsOf(kind, item).filter(part => !item.texts[part]?.trim());

/** The parts "Improve it" rewrites: those with text that were not taken out. Notes, tags and other openings only when asked. */
export const partsToImprove = (kind: Kind, item: Making) => partsOf(kind, item).filter(part => item.texts[part]?.trim() && !item.skip.includes(part));

/** Makes the plan of a new one: what its parts are written from. With `change`, changes the one there is. Returns whether there is one. */
export async function makePlan(kind: Kind, item: Making, change = '') {
    let made = false;
    await run(item, 'plan', async () => {
        const known = kind === 'lore' && item.book ? await entriesOf(item.book) : [];
        const prompt = kind === 'lore' ? bookPrompt(item, item.count, known.slice(0, 40).map(entry => `- ${entry.name}: ${entry.text.slice(0, 160)}`), change) : planPrompt(kind, item, change);
        const answer = await ask({ systemPrompt: systemPrompt(), prompt, tokens: kind === 'lore' ? 200 + item.count * 90 : 1000 });
        if (answer === null || stopped || !isLive(kind, item)) return;
        made = kind === 'lore' ? readBook(item, bare(answer), !known.length) : readPlan(kind, item, bare(answer));
        if (!made) throw new Error('The plan could not be read.');
        keepMaking();
    });
    return made;
}

/** Reads "word: text" lines; a line without its word goes on the one before. */
function readPlan(kind: Exclude<Kind, 'lore'>, item: Making, answer: string) {
    const found: Record<string, string> = {};
    let last = '';
    for (const line of answer.split('\n')) {
        const match = /^[\s\-*•#\d.)]*([a-z]+)[*_]*\s*[:：]\s*[*_]*(.*)$/i.exec(line);
        const word = match?.[1].toLowerCase() ?? '';
        if (match && (word === 'name' || word === 'title' || (PLAN[kind] as string[]).includes(word))) {
            last = word;
            found[word] = match[2].trim();
        } else if (last && line.trim()) found[last] = `${found[last]} ${line.trim()}`.trim();
    }
    const fields = PLAN[kind].filter(field => found[field]);
    if (fields.length < 3) return false;
    if (found.name) item.name = found.name.replace(/^["“]|["”.]$/g, '');
    if (found.title && kind === 'persona') item.title = found.title.replace(/^["“]|["”.]$/g, '');
    item.plan = Object.fromEntries(fields.map(field => [field, written(kind, item, fromAi(found[field]))]));
    return true;
}

/** Reads "name | what it is | words" lines as the entries of a new lorebook. The first of a new one is its overview. */
function readBook(item: Making, answer: string, overview: boolean) {
    const lines = answer.split('\n').map(line => line.replace(/^[\s\-*•]*(?:\d+[.)]\s*)?\|?/, '').split('|').map(piece => piece.replace(/\*\*/g, '').trim()))
        .filter(line => line.length >= 2 && line[0] && line[1] && !/^-+$/.test(line[0]) && !/^name$/i.test(line[0]));
    if (!lines.length) return false;
    const called = /^\W*lorebook\W*[:：]\W*(.+?)[\s"”*.]*$/im.exec(answer)?.[1];
    if (called) item.newBook = called;
    // New ones in place of the old, which the page may still go back to.
    Object.assign(item, { entries: {}, texts: {}, versions: {}, open: null });
    lines.slice(0, 20).forEach(([name, about, words], i) => addEntry(item, { name, about: fromAi(about), keys: splitWords(words || name).slice(0, 8), always: overview && i === 0 }));
    return true;
}

/** Three ideas for the one being made. */
export async function getIdeas(kind: Kind, item: Making): Promise<string[]> {
    let ideas: string[] = [];
    await run(item, 'ideas', async () => {
        const answer = await ask({ systemPrompt: systemPrompt(), prompt: ideasPrompt(kind, item), tokens: 500 });
        if (answer === null || stopped) return;
        ideas = bare(answer).split('\n').map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/\*\*/g, '').trim()).filter(line => line.length > 10).slice(0, 3)
            .map(line => line.replaceAll('[USER]', deps.context().name1).replaceAll('[CHAR]', t('The character')));
        if (!ideas.length) throw new Error('No ideas came back.');
    });
    return ideas;
}

export type Finding = { part: Part; wrong: string; change: string };

/** What an editor would mark, or null when it was stopped or failed. */
export async function checkOver(kind: Kind, item: Making): Promise<Finding[] | null> {
    let found: Finding[] | null = null;
    await run(item, 'check', async () => {
        const answer = await ask({ systemPrompt: 'You are an editor of characters and worlds for roleplay. You answer in exactly the form you are asked for.', prompt: checkPrompt(kind, item), tokens: 700 });
        if (answer === null || stopped) return;
        const parts = partsOf(kind, item);
        found = answer.split('\n').map(line => line.replace(/^[\s\-*•\d.)|]+/, '').split('|').map(piece => piece.trim()))
            .filter(line => line.length >= 3)
            .map(([part, wrong, change]) => ({ part: part.toLowerCase().replace(/[^a-z\d-]/g, '') as Part, wrong: plain(wrong, item), change }))
            .filter(line => parts.includes(line.part) && line.wrong && line.change).slice(0, 6);
        if (!found.length && !/nothing|fine|good/i.test(answer)) {
            found = null;
            throw new Error('The answer could not be read.');
        }
    });
    return found;
}

/** Names where the AI writes [CHAR] and [USER], for people to read. */
const plain = (text: string, item: Making) => text.replace(/\[CHAR\]/gi, item.name.trim() || t('The character')).replace(/\[USER\]/gi, deps.context().name1);

/** What they answer to the last thing you said, or null. */
export async function tryOut(kind: Kind, item: Making, said: { you: boolean; text: string }[]): Promise<string | null> {
    let reply: string | null = null;
    await run(item, 'try', async () => {
        const answer = await ask({ ...tryPrompt(kind, item, said), tokens: 400 });
        if (answer === null || stopped) return;
        const text = plain(bare(answer), item);
        const names = [item.name.trim(), t('The character'), 'somebody they meet'].filter(Boolean);
        const name = names.find(one => text.toLowerCase().startsWith(`${one.toLowerCase()}:`));
        reply = (name ? text.slice(name.length + 1) : text).trim();
        if (!reply) throw new Error('The answer came back empty.');
    });
    return reply;
}

type Imagine = { callback?: (args: Record<string, string>, prompt: string) => Promise<string | undefined> };

/** Whether SillyTavern can draw (its Image Generation extension is on). */
export const canDraw = () => !!(deps.context().SlashCommandParser.commands.imagine as Imagine | undefined)?.callback;

/** Has the AI describe them and SillyTavern's Image Generation draw that. Returns where the picture is, or null. */
export async function drawPicture(kind: Kind, item: Making): Promise<string | null> {
    let path: string | null = null;
    await run(item, 'picture', async () => {
        const line = await ask({ systemPrompt: 'You describe portraits for an image generator. You answer with one line.', prompt: picturePrompt(kind, item), tokens: 200 });
        if (line === null || stopped) return;
        const imagine = deps.context().SlashCommandParser.commands.imagine as Imagine | undefined;
        // It says itself what went wrong.
        path = (await imagine?.callback?.({ quiet: 'true', gallery: 'false' }, bare(line).replace(/\s+/g, ' '))) || null;
        if (!isLive(kind, item) || stopped) path = null;
    });
    return path;
}
