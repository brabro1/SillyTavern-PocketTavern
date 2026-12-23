// Connecting to an AI for people who do it for the first time (DESIGN.md → First start), through SillyTavern's own connection
// screen: its pickers, its key field and its Connect button. SillyTavern keeps the key and asks the service.
import { safe } from '../core/lifecycle.ts';
import { AUTO_CONNECT, CHAT_SOURCE, CONNECT_BUSY, CONNECT_CHAT, CUSTOM_ADDRESS, CUSTOM_MODEL, HORDE_MODELS, HORDE_REFRESH, keyField, MAIN_API, OPENROUTER_MODEL } from './selectors.ts';
import { ask } from '../features/ask.ts';
import { PROGRAMS } from '../features/providers.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context' | 'isConnected'> = null!;

export function setupConnect(supplied: typeof deps) {
    deps = supplied;
}

const wait = (ms: number) => new Promise<void>(done => { window.setTimeout(safe('connecting', done), ms); });

async function until(ready: () => boolean, ms: number) {
    for (const end = Date.now() + ms; Date.now() < end; await wait(150)) if (ready()) return true;
    return ready();
}

function choose(selector: string, value: string) {
    const select = document.querySelector<HTMLSelectElement>(selector);
    if (!select || ![...select.options].some(option => option.value === value)) return false;
    if (select.value !== value) {
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
}

function type(selector: string, value: string) {
    const field = document.querySelector<HTMLInputElement>(selector);
    if (!field) return false;
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}

/** Presses Connect and waits for SillyTavern's answer. */
async function connected() {
    const { setOnlineStatus } = await import('/script.js');
    setOnlineStatus('no_connection');
    document.querySelector(CONNECT_CHAT)?.click();
    await wait(400);
    // It saves the key first; then the button is grey while it asks.
    await until(() => deps.isConnected() || !!document.querySelector(CONNECT_BUSY), 4000);
    await until(() => !document.querySelector(CONNECT_BUSY), 25000);
    return deps.isConnected();
}

/** Opens Chat Completion on this provider. False when this SillyTavern does not know it. */
async function toProvider(source: string) {
    if (!choose(MAIN_API, 'openai')) return false;
    await wait(200);
    if (!choose(CHAT_SOURCE, source)) return false;
    // Changing it connects with whatever was saved there before.
    await wait(200);
    await until(() => !document.querySelector(CONNECT_BUSY), 10000);
    return true;
}

/** Which of these providers this SillyTavern knows. */
export function knowsProvider(source: string) {
    const select = document.querySelector(CHAT_SOURCE);
    return !!select && [...select.options].some(option => option.value === source) && !!document.querySelector(keyField(source));
}

/** Connects with a key. 'refused': the service said no. 'silent': it connected, but the AI does not answer. */
export async function connectWithKey(source: string, key: string): Promise<'ok' | 'refused' | 'silent'> {
    if (!await toProvider(source) || !type(keyField(source), key) || !await connected()) return 'refused';
    if (source === 'openrouter') pickFreeModel();
    // Some services list their models to anyone, and SillyTavern takes some keys unchecked: only an answer shows that it works.
    try {
        await ask({ systemPrompt: 'You check a connection.', prompt: 'Answer with the word OK.', tokens: 20 });
    } catch {
        return 'silent';
    }
    keepConnecting();
    return 'ok';
}

/** SillyTavern does not connect again after a reload unless this is on, and a beginner would find a chat that does not answer. */
function keepConnecting() {
    const box = document.querySelector(AUTO_CONNECT);
    if (box && !box.checked) box.click();
}

/** SillyTavern starts on "whatever the website is set to", which costs money: OpenRouter's own mix of free models does not. */
function pickFreeModel() {
    if (document.querySelector(OPENROUTER_MODEL)?.value === 'OR_Website') choose(OPENROUTER_MODEL, 'openrouter/free');
}

/** The models a program at this address offers, or null when nothing answers there. While `looking` around, no saved key goes along. */
async function modelsAt(address: string, looking = false): Promise<string[] | null> {
    const context = deps.context();
    try {
        const answer = await fetch('/api/backends/chat-completions/status', {
            method: 'POST', headers: context.getRequestHeaders(), signal: AbortSignal.timeout?.(8000),
            body: JSON.stringify({ chat_completion_source: 'custom', custom_url: address, ...(looking ? { secret_id: 'none' } : {}) }),
        });
        const { data, error } = await answer.json();
        return answer.ok && !error && Array.isArray(data) ? data.map(model => String(model?.id ?? '')).filter(Boolean) : null;
    } catch {
        return null;
    }
}

export type Program = { name: string; address: string; models: string[] };

/** Looks for a program that runs an AI on the computer SillyTavern runs on. */
export async function findPrograms(): Promise<Program[]> {
    const found = await Promise.all(PROGRAMS.map(async ({ name, port }) => {
        const address = `http://127.0.0.1:${port}/v1`;
        const models = await modelsAt(address, true);
        return models && { name, address, models };
    }));
    return found.filter(program => !!program);
}

/** Connects to a program. 'nothing': nobody answers there; 'empty': it runs, without a model. */
export async function connectToProgram(address: string): Promise<'ok' | 'nothing' | 'empty'> {
    const models = await modelsAt(address);
    if (!models) return 'nothing';
    if (!models.length) return 'empty';
    if (!await toProvider('custom') || !type(CUSTOM_ADDRESS, address) || !await connected()) return 'nothing';
    if (!models.includes(document.querySelector(CUSTOM_MODEL)?.value ?? '')) choose(CUSTOM_MODEL, models[0]);
    keepConnecting();
    return 'ok';
}

/** AI Horde, without an account: SillyTavern lists the best models first, and asking several shortens the wait. */
export async function connectToHorde() {
    if (!choose(MAIN_API, 'koboldhorde')) return false;
    if (!await until(() => deps.isConnected(), 15000)) return false;
    const models = () => document.querySelector(HORDE_MODELS);
    const real = () => [...models()?.options ?? []].filter(option => option.hasAttribute('value') && option.value);
    if (!real().length) document.querySelector(HORDE_REFRESH)?.click();
    if (!await until(() => real().length > 0, 15000)) return false;
    if (!real().some(option => option.selected)) {
        for (const option of real().slice(0, 4)) option.selected = true;
        models()!.dispatchEvent(new Event('change', { bubbles: true }));
    }
    keepConnecting();
    return true;
}

/** An AI can answer. A new SillyTavern says it is connected to AI Horde, but with no model picked there nobody answers. */
export function aiReady() {
    if (!deps.isConnected()) return false;
    return deps.context().mainApi !== 'koboldhorde' || [...document.querySelector(HORDE_MODELS)?.selectedOptions ?? []].some(option => option.hasAttribute('value') && option.value);
}

/** Nobody has set this SillyTavern up: no key, no connection, and only the characters it came with. */
export async function isUntouched() {
    if (aiReady() || deps.context().characters.length > 2) return false;
    const { secret_state } = await import('/scripts/secrets.js');
    return !Object.values(secret_state).some(Boolean);
}
