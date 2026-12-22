// Asking the connected AI for a text that is not a reply in the chat (the Story recap, Create, Memory, texts): one question
// at a time, without the preset, never seen by the chat, and stopped the moment you say so. A quiet question is one nobody
// is waiting for: it steps aside for a reply, or for a question someone asks.
import { t } from '../core/i18n.ts';
import { replyIsRunning, responseTokens } from './draft/draft.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context' | 'isConnected'> = null!;

export function setupAsk(supplied: typeof deps) {
    deps = supplied;
}

/** What a model that thinks first may need on top: it counts its thoughts as part of the answer, and an answer cut short is lost. */
const THINKING = 1500;

/** The question being asked, or null. `profile` is asked on its own line, so SillyTavern's stop does not reach it. */
let current: { quiet: boolean; letGo: () => void; own: AbortController | null } | null = null;
/** The last request, until SillyTavern has put its response length back. */
let settling: Promise<unknown> = Promise.resolve();

/** Whether the AI can be asked now; says why when it cannot. A quiet question neither says anything nor waits. */
export function readyToAsk(quiet = false) {
    if (current?.quiet && !quiet) stopAsking();
    const why = !deps.isConnected() ? 'Connect to an AI first.' : current || replyIsRunning() ? 'Wait for the current reply to finish.' : '';
    if (why && !quiet) globalThis.toastr?.warning(t(why));
    return !why;
}

/** The saved connection with this name, when SillyTavern can ask it without switching to it. */
function profileId(name: string) {
    const service = deps.context().ConnectionManagerRequestService;
    try {
        return name ? service?.getSupportedProfiles().find(profile => profile.name === name)?.id : undefined;
    } catch {
        return undefined; // the Connection Manager is off
    }
}

/**
 * The answer without its thinking, or null when it was stopped. `tokens` is the room the answer needs; `profile` asks another
 * saved connection, by its name, while the chat keeps its own.
 */
export async function ask({ systemPrompt, prompt, tokens, profile = '', quiet = false }: { systemPrompt: string; prompt: string; tokens: number; profile?: string; quiet?: boolean }): Promise<string | null> {
    const context = deps.context();
    const other = profileId(profile);
    const own = other ? new AbortController() : null;
    let letGo = () => {};
    const stopped = new Promise<null>(resolve => { letGo = () => resolve(null); });
    const mine = { quiet, letGo, own };
    current = mine;
    try {
        await settling;
        if (current !== mine) return null;
        const have = responseTokens();
        const need = tokens + (other || context.mainApi === 'openai' ? THINKING : 0);
        const request = other
            ? context.ConnectionManagerRequestService!.sendRequest(other, [{ role: 'system', content: systemPrompt }, { role: 'user', content: prompt }], need, { includePreset: false, signal: own!.signal }).then(answer => answer.content)
            : context.generateRaw({ systemPrompt, prompt, trimNames: false, ...(have < need ? { responseLength: need } : {}) });
        settling = request.then(() => {}, () => {});
        const answer = await Promise.race([request, stopped]);
        return answer === null ? null : String(answer ?? '').replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '').trim();
    } finally {
        if (current === mine) current = null;
    }
}

export function stopAsking() {
    if (!current) return;
    const { letGo, own } = current;
    current = null;
    if (own) own.abort();
    else deps.context().stopGeneration();
    letGo();
}

/** A reply is starting: a question nobody waits for makes way. */
export function makeWay() {
    if (current?.quiet) stopAsking();
}
