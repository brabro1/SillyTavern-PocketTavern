// Asking the connected AI for a text that is not a reply in the chat (the Story recap, Create): one question at a time,
// without the preset, never seen by the chat or the character, and stopped the moment you say so.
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

let asking = false;
/** Ends the wait for an answer that is no longer wanted. */
let letGo = () => {};

/** Whether the AI can be asked now; says why when it cannot. */
export function readyToAsk() {
    const why = !deps.isConnected() ? 'Connect to an AI first.' : asking || replyIsRunning() ? 'Wait for the current reply to finish.' : '';
    if (why) globalThis.toastr?.warning(t(why));
    return !why;
}

/** The answer without its thinking, or null when it was stopped. `tokens` is the room the answer needs. */
export async function ask({ systemPrompt, prompt, tokens }: { systemPrompt: string; prompt: string; tokens: number }): Promise<string | null> {
    asking = true;
    try {
        const have = responseTokens();
        const need = tokens + (deps.context().mainApi === 'openai' ? THINKING : 0);
        const answer = await Promise.race([
            deps.context().generateRaw({ systemPrompt, prompt, trimNames: false, ...(have < need ? { responseLength: need } : {}) }),
            new Promise<null>(resolve => { letGo = () => resolve(null); }),
        ]);
        return answer === null ? null : String(answer ?? '').replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '').trim();
    } finally {
        asking = false;
    }
}

export function stopAsking() {
    if (!asking) return;
    deps.context().stopGeneration();
    letGo();
}
