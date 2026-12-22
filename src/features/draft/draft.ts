// The Draft helper (DESIGN.md → The chat → Message box → Draft helper): Enhance my draft, Write for me, Continue my
// draft and Refine, built in from the Draft Enhancer extension. Every request runs through SillyTavern's Impersonate
// with one note added (src/features/draft/engine.ts); the result lands in the message box and nothing is sent until
// the person sends it. Started and stopped by src/core/activation.ts (syncExtras) (while Pocket Tavern is on and the switch is on);
// every callback it hands out is wrapped in safe().
import { t } from '../../core/i18n.ts';
import { safe } from '../../core/lifecycle.ts';
import { CHAT_COMPLETION_PRESET, MESSAGE_BOX, RESPONSE_LENGTH_TEXT, SEND_BUTTON, STOP_BUTTON } from '../../st/selectors.ts';
import { draftBar } from '../../views/draft-bar.ts';
import {
    DEFAULTS, FIELDS, REFINES, assemble, buildCleanPrompt, buildNote, chatKey, clamp, clean, cleanPartial, currentSubject, echoesChat,
    fitLength, isBlockPartial, isThinkingPartial, lengthFor, looksLikeRefusal, markedDone, noteTemplate, num, parseSubject, roles, setSubject, storyLore,
    subjectChoices, trimUnfinished, useContext, words, wrongSpeaker,
} from './engine.ts';
import { prepareChatPrompt } from './chat-prompt.ts';
import type { DraftExtra, DraftRun, DraftSelection, DraftSettings, Roles } from './engine.ts';
import type { PromptMessage } from './chat-prompt.ts';

import type { AppDeps } from '../../core/deps.ts';
const TITLE = 'Draft helper';
const NOTE_KEY = 'pt_draft_note';
const NO_PROFILE = '<None>';
/** The Draft Enhancer extension's own settings key, taken over the first time. */
const STANDALONE_KEY = 'draftEnhancer';
const COMMANDS = [
    ['enhance-draft', 'enhance', 'enhance', 'Rewrites your draft into a finished message, following your preset.', 'draft (defaults to the message box)'],
    ['write-for-me', 'writeforme', 'write', 'Writes the next message for you, following your preset.', 'optional direction (defaults to the message box)'],
    ['continue-draft', 'continuedraft', 'continue', 'Finishes the draft you started, following your preset.', 'draft (defaults to the message box)'],
];

/** What start-up hands over (src/core/wiring.ts): context(), settings() (Pocket Tavern's), save(). */
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context' | 'settings'> & {
    onBusyChange: (busy: boolean) => void;
    onVoiceCancel: () => void;
    openRefine: () => void;
    save: () => void;
} = null!;
let running = false;
let bar: ReturnType<typeof draftBar> | null = null;
const listeners: (() => void)[] = [];
const state = {
    busy: false,
    cancelled: false,
    undo: [] as string[], // earlier box texts, newest last
    lastRun: null as DraftRun | null, // what Regenerate and Discard act on
    history: [] as string[], // results of the current Regenerate / Refine chain
    hIdx: 0,
    lastPrompt: '',
    ownStop: false, // the Draft helper itself stopped the reply (the message was complete): not a cancel
};

class Cancelled extends Error {}

const ctx = () => deps.context();
const box = () => document.querySelector(MESSAGE_BOX);
const toast = (kind: 'success' | 'info' | 'warning' | 'error', text: string, timeOut?: number) => globalThis.toastr?.[kind]?.(t(text), t(TITLE), timeOut ? { timeOut } : undefined);

/** True while the Draft Enhancer extension itself is loaded: then the built-in one stays off. */
export function standaloneInstalled() {
    return !!(globalThis as { DraftEnhancer?: unknown }).DraftEnhancer || !!document.getElementById('de_button');
}

/** The Draft helper's settings (Pocket Tavern's `draft`), with defaults filled in and old keys dropped. */
export function draftSettings(): DraftSettings {
    const all = deps.settings();
    if (!all.draft || typeof all.draft !== 'object') {
        // First time: take over what the Draft Enhancer extension had saved, if anything.
        const theirs = ctx().extensionSettings?.[STANDALONE_KEY];
        all.draft = theirs && typeof theirs === 'object' ? structuredClone(theirs) : {};
    }
    const s = all.draft as Record<string, unknown>;
    for (const key of Object.keys(s)) if (!(key in DEFAULTS)) delete s[key];
    for (const [key, value] of Object.entries(DEFAULTS)) if (s[key] === undefined) s[key] = structuredClone(value);
    return s as DraftSettings;
}

export function saveDraftSettings() {
    deps.save();
}

/** Every setting back to its default. */
export function resetDraftSettings() {
    deps.settings().draft = structuredClone(DEFAULTS);
    deps.save();
}

/**
 * Whether putting a result in the box may also focus it. On a phone, focusing pops the keyboard up over the result
 * you want to read, so the box is focused only when it already was (you were typing); on desktop, always.
 */
const mayFocusBox = (field: Element | null) => document.activeElement === field || document.documentElement.classList.contains('pt-desktop');

function setBox(text: string, focus = true) {
    const field = box();
    if (!field) return;
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    if (focus && mayFocusBox(field)) {
        field.focus({ preventScroll: true });
        field.setSelectionRange(text.length, text.length);
    }
}

/** Puts a new text in the box and remembers the old one for Undo. */
export function changeBox(text: string) {
    const old = box()?.value ?? '';
    if (old !== text) state.undo = [...state.undo, old].slice(-20);
    setBox(text);
}

export function replyIsRunning() {
    const stop = document.querySelector(STOP_BUTTON);
    return !!stop && stop.offsetParent !== null && getComputedStyle(stop).display !== 'none';
}

/* ------------------------------------------------------------------ */
/* Connection profiles (Connection Manager)                            */
/* ------------------------------------------------------------------ */

async function slash(command: string) {
    const result = await ctx().executeSlashCommandsWithOptions(command, { handleParserErrors: false, handleExecutionErrors: false });
    return String(result?.pipe ?? '');
}

const quoteArg = (value: string) => `"${String(value).replace(/"/g, '\\"')}"`;

/** A saved connection profile, as /profile-get gives it. */
type Profile = { name: string; mode?: string; api?: string; model?: string; 'api-url'?: string; preset?: string };

async function profileInfo(name: string): Promise<Profile | null> {
    try {
        return JSON.parse(await slash(`/profile-get ${quoteArg(name)}`));
    } catch {
        return null;
    }
}

/** The connection profiles from the Connection Manager, for the settings page. */
export async function profileNames() {
    if (!ctx().SlashCommandParser?.commands?.['profile-list']) return [];
    try {
        const names = JSON.parse(await slash('/profile-list'));
        return Array.isArray(names) ? names : [];
    } catch {
        return [];
    }
}

/** What the connection is right now, in the terms a connection profile uses. */
function liveConnection() {
    const c = ctx();
    const cs = c.chatCompletionSettings || {};
    return {
        api: c.mainApi === 'openai' ? cs.chat_completion_source : c.mainApi,
        model: c.getChatCompletionModel?.() ?? '',
        url: cs.chat_completion_source === 'custom' ? cs.custom_url : undefined,
        preset: document.querySelector(CHAT_COMPLETION_PRESET)?.selectedOptions[0]?.textContent ?? '',
    };
}

/** True when the connection is set up the way the saved profile says (fields the profile does not save are ignored). */
function matchesProfile(profile: Profile | null) {
    const live = liveConnection();
    const same = (a: unknown, b: unknown) => !a || String(a) === String(b ?? '');
    return profile?.mode === 'cc' && same(profile.api, live.api) && same(profile.model, live.model)
        && (live.url === undefined || same(profile['api-url'], live.url)) && same(profile.preset, live.preset);
}

/**
 * Runs `fn` with the drafting connection profile, then switches back. This is only safe when the connection in use
 * is exactly a saved profile: switching back loads that profile, so anything changed since it was saved would be
 * lost. In every other case the current connection is used, with a warning.
 */
export async function withProfile<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const c = ctx();
    if (!name || !c.SlashCommandParser?.commands?.profile) return fn();
    const current = await slash('/profile').catch(() => '');
    if (current === name) return fn();
    const warn = (why: string) => {
        toast('warning', why, 7000);
        return fn();
    };
    if (!current || current === NO_PROFILE) return warn('To draft with another connection profile, your own connection must be a saved profile too, so it can be switched back. Drafting with the current connection.');
    if (!matchesProfile(await profileInfo(current))) return warn('Your connection has changed since its profile was saved, so switching back would not restore it. Update that profile in the Connection Manager first. Drafting with the current connection.');
    const target = await profileInfo(name);
    if (target?.mode !== 'cc' || c.mainApi !== 'openai') return warn('That connection profile was not found, or is not a Chat Completion profile. Drafting with the current connection.');

    const applied = async (profile: Profile | null) => {
        await slash(`/profile await=true timeout=8000 ${quoteArg(profile!.name)}`);
        // The profile is applied in steps; wait until the connection really is the profile before generating.
        for (let i = 0; i < 40 && !(matchesProfile(profile) && ctx().onlineStatus !== 'no_connection'); i++) await new Promise(resolve => setTimeout(resolve, 200));
        return matchesProfile(profile);
    };
    const back = await profileInfo(current);
    try {
        if (!(await applied(target))) throw new Error(t('Could not switch to the drafting connection profile.'));
        return await fn();
    } finally {
        if (!(await applied(back).catch(() => false))) toast('error', 'Could not switch back to your connection profile. Check your connection.');
    }
}

/** The Response length (tokens) set for the API in use, or 0 when it cannot be read. */
export function responseTokens() {
    const c = ctx();
    if (c.mainApi === 'openai') return Number(c.chatCompletionSettings?.openai_max_tokens) || 0;
    return Number(document.querySelector(RESPONSE_LENGTH_TEXT)?.value) || 0;
}

/** Tokens a reply of `maxWords` needs, with room for formatting. */
const tokensFor = (maxWords: number) => Math.ceil(maxWords * 1.6) + 120;

/** Warned once per visit that the Response length is too short for the Length picked. */
let warnedLength = false;

/* ------------------------------------------------------------------ */
/* Generation                                                          */
/* ------------------------------------------------------------------ */

/**
 * Runs SillyTavern's Impersonate with the note as the last message. With Chat Completion the note is appended to the
 * finished prompt, after every preset prompt, so nothing the preset adds at the end can outrank it. Other APIs get it
 * injected at depth 0. While the reply streams in, the box shows it cleaned and put together with the rest (`display`).
 */
/** Accurate single-line status for the busy pill — always names what the user is drafting, never the AI character by mistake. */
function busyLabel(kind: string, r: Roles) {
    if (kind === 'enhance') return t('Enhancing draft…');
    if (kind === 'continue') return t('Continuing draft…');
    if (kind === 'refine') return t('Refining…');
    return r.mode === 'narrator' ? t('Writing as Narrator…') : t('Writing as {name}…', { name: r.who });
}

async function generatePreset(note: string, r: Roles, s: DraftSettings, display: (partial: string) => string, label: string) {
    const c = ctx();
    const field = box()!;
    state.lastPrompt = note;
    const event = c.eventTypes.CHAT_COMPLETION_PROMPT_READY;
    const chatCompletion = c.mainApi === 'openai' && !!event;
    const onReady = safe('the Draft helper', (data: { dryRun?: boolean; chat?: PromptMessage[] }) => {
        if (data?.dryRun || !Array.isArray(data?.chat)) return;
        const trimmed = prepareChatPrompt(data.chat!, note, r, s);
        if (s.debug && trimmed?.removed) console.log('[Pocket Tavern]', `Draft helper: fitted the preset to the draft (${trimmed.removed} part(s) taken out, ${trimmed.dropped} message(s) left out).`);
    });

    let raw = '';
    let rewriting = false;
    let showingThink = false;
    const onInput = safe('the Draft helper', () => {
        if (rewriting) return;
        raw = field.value;
        // The message between the markers is complete: what a big preset streams after it (trackers, panels) is
        // not needed, so the reply stops here, sooner and with fewer tokens.
        if (chatCompletion && !state.ownStop && markedDone(raw)) {
            state.ownStop = true;
            c.stopGeneration();
        }
        if (!s.liveClean) return;
        const cleaned = cleanPartial(raw, s, r);
        const thinking = !cleaned && ((s.cleanReasoning && isThinkingPartial(raw)) || (s.cleanPanels && isBlockPartial(raw)));
        if (thinking !== showingThink) {
            showingThink = thinking;
            bar?.working(true, thinking ? t('Thinking…') : label);
        }
        rewriting = true;
        field.value = display(cleaned);
        rewriting = false;
    });

    // Clear the placeholder while drafting so "Writing…" never duplicates right under the busy pill.
    const placeholder = field.placeholder;
    field.placeholder = '';
    setBox('', false); // SillyTavern writes the reply into the empty box
    field.addEventListener('input', onInput);
    if (chatCompletion) c.eventSource.on(event, onReady);
    else c.setExtensionPrompt(NOTE_KEY, note, 1 /* in chat */, 0 /* depth */, false, 1 /* user role */);
    try {
        // In a group, SillyTavern's Impersonate picks a member at random for the prompt: use the one being
        // written, or the one who spoke last (the one being answered), so the right card and {{char}} are in it.
        const chid = r.member ? (c.characters ?? []).indexOf(r.member) : -1;
        const ret = await c.generate('impersonate', chid >= 0 ? { force_chid: chid } : {});
        raw ||= field.value; // no input event: the box holds the reply as SillyTavern wrote it
        return raw.trim() ? raw : String(ret ?? '');
    } finally {
        state.ownStop = false;
        field.removeEventListener('input', onInput);
        field.placeholder = placeholder;
        if (chatCompletion) c.eventSource.removeListener(event, onReady);
        else c.setExtensionPrompt(NOTE_KEY, '', 1, 0, false, 1);
    }
}

/**
 * Clean (preset-free) generation through SillyTavern's official generateRaw(): bypasses heavy RP presets,
 * jailbreaks, anti-impersonation system prompts, trackers and assistant prefills.
 */
async function generateClean(kind: string, text: string, s: DraftSettings, extra: DraftExtra, maxWords: number) {
    const c = ctx();
    const field = box();
    const lore = await storyLore();
    const { systemPrompt, prompt } = buildCleanPrompt(kind, text, s, { ...extra, lore });
    state.lastPrompt = `[System]\n${systemPrompt}\n\n[Prompt]\n${prompt}`;
    const placeholder = field?.placeholder ?? '';
    if (field) field.placeholder = '';
    try {
        // Clean mode can ask for room for the Length picked, for this request only (SillyTavern's own option).
        const need = tokensFor(maxWords);
        const have = responseTokens();
        const ret = await c.generateRaw({ prompt, systemPrompt, trimNames: true, ...(have && have < need ? { responseLength: need } : {}) });
        return String(ret ?? '');
    } finally {
        if (field) field.placeholder = placeholder;
    }
}

export function cancelDraft() {
    if (!state.busy) return;
    state.cancelled = true;
    try {
        ctx().stopGeneration();
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Draft helper: could not stop the reply.', error);
    }
}

/** The part of the box that is selected, when Enhance should work on that part only. */
function boxSelection(): DraftSelection | null {
    const field = box();
    if (!field || field.selectionStart === field.selectionEnd) return null;
    const value = field.value;
    const picked = value.slice(field.selectionStart, field.selectionEnd);
    if (!picked.trim() || picked.trim() === value.trim()) return null;
    return {
        before: value.slice(0, field.selectionStart),
        after: value.slice(field.selectionEnd),
        lead: picked.match(/^\s*/)![0],
        trail: picked.match(/\s*$/)![0],
        text: picked.trim(),
    };
}

/**
 * Enhance, Write, Continue or Refine.
 * opts.original       the text Discard restores (the box before the first run)
 * opts.restoreOnError what goes back in the box if this attempt fails
 * opts.fromBar        started from the result bar (Regenerate or Refine)
 * opts.selection      for Enhance: the selected part of the box and the text around it
 * opts.instruction    for Refine: the change to make
 */
export async function runDraft(kind: string, overrideText?: string, overrideSubject?: string, opts: { original?: string; restoreOnError?: string; fromBar?: boolean; selection?: DraftSelection | null; instruction?: string } = {}) {
    if (!running) return null;
    const s = draftSettings();
    if (state.busy) {
        cancelDraft();
        return null;
    }
    const c = ctx();
    if (c.characterId === undefined && !c.groupId) {
        toast('warning', 'Open a chat first.');
        return null;
    }
    if (replyIsRunning()) {
        toast('warning', 'Wait for the current reply to finish.');
        return null;
    }

    const original = opts.original ?? (box()?.value ?? '');
    const selection = kind === 'enhance' && overrideText === undefined && !opts.fromBar ? boxSelection() : opts.selection ?? null;
    let text = selection ? selection.text : String(overrideText ?? original).trim();
    // Enhance and Continue work on your own text; writing from nothing is Write for me.
    if ((kind === 'enhance' || kind === 'continue') && !text) {
        toast('warning', 'Type a draft in the message box first, or use Write for me.');
        return null;
    }
    if (kind === 'continue') text = String(overrideText ?? original).replace(/\s+$/, ''); // keep the draft exactly as typed
    const subject = parseSubject(overrideSubject) ?? currentSubject(s);
    const r = roles(subject);
    const runInfo: DraftRun = { kind, text, subject, original, selection, instruction: opts.instruction };
    const restore = opts.restoreOnError ?? box()?.value ?? original;

    const label = busyLabel(kind, r);
    const startChat = chatKey();
    deps.onVoiceCancel?.();
    state.busy = true;
    state.cancelled = false;
    deps.onBusyChange?.(true);
    bar?.working(true, label);

    try {
        let result = '';
        let offTarget = false;
        const extra: DraftExtra = { subject, selection, instruction: opts.instruction };
        // With Chat Completion the message is asked for between markers, so whatever a preset adds around it goes.
        const note = buildNote(kind, text, s, { ...extra, marker: c.mainApi === 'openai' });
        const display = (partial: string) => (partial && chatKey() === startChat ? assemble(runInfo, partial) : '');
        const hasRaw = typeof c.generateRaw === 'function';
        const mode = s.promptMode === 'clean' && hasRaw ? 'clean' : s.promptMode === 'preset' ? 'preset' : 'smart';
        const canSwitch = mode === 'smart' && hasRaw;
        const [, maxWords] = lengthFor(kind, text, s, extra);
        const fixedLength = s.length !== 'flexible' && kind !== 'refine' && !selection;
        // Through the preset, the reply can be no longer than its Response length: say so once, when a fixed Length
        // cannot fit.
        if (fixedLength && mode !== 'clean' && !warnedLength && responseTokens() && responseTokens() < tokensFor(maxWords)) {
            warnedLength = true;
            toast('warning', 'Your Response length is too short for the Length picked here, so drafts may stop early. Raise it on the AI page, or pick a shorter Length.', 8000);
        }
        const check = () => {
            if (state.cancelled || chatKey() !== startChat) throw new Cancelled();
        };
        await withProfile(s.profile, async () => {
            let budget = 1 + clamp(num(s.retries, 1), 0, 3);
            let useClean = mode === 'clean';
            let lastError: unknown | null = null;
            let lastOff = ''; // a reply written for the wrong side, or one that repeats the chat: the last resort
            // Smart mode switches to Clean mode once, on an error, a refusal, nothing usable or the wrong voice;
            // the switch always gets its own try.
            const toClean = () => {
                if (!canSwitch || useClean) return false;
                useClean = true;
                budget = Math.max(budget, 1);
                return true;
            };
            for (let i = 0; budget > 0 && !result; i++) {
                budget--;
                check();
                if (i > 0) bar?.working(true, useClean && mode === 'smart' ? t('Trying clean mode…') : t('Retrying…'));
                let raw = '';
                try {
                    raw = useClean ? await generateClean(kind, text, s, extra, maxWords) : await generatePreset(note, r, s, display, label);
                    lastError = null;
                } catch (err) {
                    check();
                    // A preset that makes the request fail (strict alternation, a prefill conflict): Clean mode.
                    if (toClean()) {
                        lastError = err;
                        continue;
                    }
                    throw err;
                }
                check();
                if (s.debug) console.log('[Pocket Tavern]', `Draft helper: ${kind}, mode=${useClean ? 'clean' : 'preset'}, as ${subject}, attempt ${i + 1}\n--- note ---\n${state.lastPrompt}\n--- raw reply ---\n${String(raw ?? '')}`);
                const cleaned = clean(raw, s, r);
                const wrong = !!cleaned && (wrongSpeaker(raw, r) || echoesChat(cleaned, text));
                if (wrong) lastOff = cleaned;
                if (cleaned && !wrong && !(looksLikeRefusal(cleaned) && toClean())) result = cleaned;
                else if (!cleaned || wrong) toClean(); // nothing usable or the wrong voice: Smart mode tries Clean next
            }
            if (!result && lastOff) {
                result = lastOff;
                offTarget = true;
            }
            if (result && fixedLength) result = fitLength(result, maxWords);
            if (result && s.trimUnfinished) result = trimUnfinished(result);
            if (!result && lastError) throw lastError;
        });
        if (state.cancelled || chatKey() !== startChat) throw new Cancelled();
        if (!result) throw new Error(t('The model returned nothing usable. Check the connection, or raise the response length if your model uses reasoning.'));

        const full = assemble(runInfo, result);
        if (restore !== full) state.undo = [...state.undo, restore].slice(-20);
        setBox(full);
        state.lastRun = runInfo;
        state.history = [...(opts.fromBar ? state.history : []), full].slice(-8);
        state.hIdx = state.history.length - 1;
        if (offTarget) toast('warning', 'This may be written for the wrong side. Try Regenerate, or Clean in Prompt mode (Draft helper settings).', 7000);
        if (s.autoSend && !offTarget) {
            bar?.hide();
            document.querySelector(SEND_BUTTON)?.click();
        } else if (s.actionBar) {
            showBar();
        } else {
            bar?.hide();
            toast('success', ({ enhance: 'Draft enhanced', write: 'Message written', continue: 'Draft continued', refine: 'Message refined' } as Record<string, string>)[kind], 1500);
        }
        return full;
    } catch (error) {
        if (chatKey() === startChat) {
            setBox(restore, false); // never lose what was in the box
            if (opts.fromBar && state.history.length) showBar(); // a failed Regenerate or Refine keeps the earlier result
            else bar?.hide();
        } else {
            bar?.hide();
        }
        if (error instanceof Cancelled) {
            if (chatKey() === startChat) toast('info', 'Cancelled', 1500);
        } else {
            console.error('[Pocket Tavern]', 'Draft helper:', error);
            globalThis.toastr?.error?.(String((error as Error | null)?.message || error), t(TITLE));
        }
        return null;
    } finally {
        state.busy = false;
        deps.onBusyChange?.(false);
        bar?.working(false);
    }
}

export function undoDraft() {
    bar?.hide();
    if (!state.undo.length) {
        toast('info', 'Nothing to undo.', 1500);
        return;
    }
    setBox(state.undo.pop()!);
}

export const canUndo = () => state.undo.length > 0;
export const isDrafting = () => state.busy;
export function dismissDraftBar() {
    bar?.hide();
}

/* ------------------------------------------------------------------ */
/* Result bar: ‹ 1/2 › Keep / Regenerate / Refine / Discard            */
/* ------------------------------------------------------------------ */

function showBar() {
    if (!draftSettings().actionBar) return;
    const current = state.history[state.hIdx] ?? box()?.value ?? '';
    bar?.show({ index: state.hIdx, count: state.history.length, wordCount: words(current) });
}

function barAction(action: string) {
    const last = state.lastRun;
    if (action === 'cancel') return cancelDraft();
    // The person's own edits to the result shown stay in its place in the history (‹ ›).
    const edited = box()?.value;
    if (edited !== undefined && state.hIdx >= 0 && state.hIdx < state.history.length) state.history[state.hIdx] = edited;
    if (action === 'keep') {
        bar?.hide();
        const field = box();
        if (field && mayFocusBox(field)) field.focus({ preventScroll: true });
        return undefined;
    }
    if (action === 'prev' || action === 'next') {
        const i = state.hIdx + (action === 'next' ? 1 : -1);
        if (i < 0 || i >= state.history.length) return undefined;
        state.hIdx = i;
        setBox(state.history[i]);
        return showBar();
    }
    if (action === 'refine') return deps.openRefine();
    if (action === 'discard' || !last) {
        state.history = [];
        state.hIdx = 0;
        state.lastRun = null;
        if (last) changeBox(last.original);
        bar?.hide();
        return undefined;
    }
    // Regenerate: the same request again
    return runDraft(last.kind, last.kind === 'continue' || last.kind === 'refine' ? last.text : last.selection ? undefined : last.text, last.subject, {
        original: last.original, fromBar: true, selection: last.selection, instruction: last.instruction,
    });
}

/** Refine: changes the result that is in the box now (including the person's own edits) in one way. */
export function refineDraft(instruction: string) {
    const last = state.lastRun;
    const current = (box()?.value ?? '').trim();
    if (!current || !instruction) return null;
    return runDraft('refine', current, last?.subject, { original: last?.original ?? current, fromBar: true, instruction });
}

/** The refine choices, for the sheet: [id, label, the change]. */
export const refineChoices = () => REFINES;

/* ------------------------------------------------------------------ */
/* Writing as                                                          */
/* ------------------------------------------------------------------ */

/** The name "Writing as" shows: the persona's or a character's own name (user data), or the narrator. */
export function writingAsName() {
    const r = roles(currentSubject(draftSettings()));
    return r.mode === 'narrator' ? { text: 'Narrator' } : { raw: r.who };
}

/** Next "Writing as" choice: remembered per character or group, otherwise the default. */
export function cycleWritingAs() {
    const s = draftSettings();
    const choices = subjectChoices();
    const now = currentSubject(s);
    const i = choices.indexOf(now === 'char' && choices[1]?.startsWith('member:') ? choices[1] : now);
    setSubject(s, choices[(i + 1) % choices.length]);
    deps.save();
}

/**
 * What Enhance (or Write, with an empty box) would send right now, or '' outside a chat: in Clean mode the whole
 * prompt with its lorebook entries; otherwise the note, after the preset's impersonation prompt when that goes with it.
 */
export async function previewNote() {
    const c = ctx();
    if (c.characterId === undefined && !c.groupId) return '';
    const s = draftSettings();
    const text = (box()?.value ?? '').trim();
    const kind = text ? 'enhance' : 'write';
    const extra = { subject: currentSubject(s) };
    if (s.promptMode === 'clean' && typeof c.generateRaw === 'function') {
        const { systemPrompt, prompt } = buildCleanPrompt(kind, text, s, { ...extra, lore: await storyLore() });
        return `[System]\n${systemPrompt}\n\n[Prompt]\n${prompt}`;
    }
    const chatCompletion = c.mainApi === 'openai';
    const note = buildNote(kind, text, s, { ...extra, marker: chatCompletion });
    const impersonation = chatCompletion && roles(extra.subject).mode === 'user' ? String(c.substituteParams(String(c.chatCompletionSettings?.impersonation_prompt || ''))).trim() : '';
    return impersonation ? `${impersonation}\n\n${note}` : note;
}

/** The built-in instruction for a custom-instruction field to start from, with macros instead of this chat's text. */
export const builtInInstruction = (kind: string) => noteTemplate(kind);

export { FIELDS };

/* ------------------------------------------------------------------ */
/* Start and stop                                                      */
/* ------------------------------------------------------------------ */

function listen(target: EventTarget, type: string, handler: (event: never) => void, options?: boolean | AddEventListenerOptions) {
    target.addEventListener(type, handler as EventListener, options);
    listeners.push(() => target.removeEventListener(type, handler as EventListener, options));
}

function registerCommands() {
    const { SlashCommandParser, SlashCommand, SlashCommandArgument, SlashCommandNamedArgument, ARGUMENT_TYPE } = ctx();
    if (!SlashCommandParser?.addCommandObject) return;
    for (const [name, alias, kind, helpString, argHelp] of COMMANDS) {
        SlashCommandParser.addCommandObject(SlashCommand.fromProps({
            name,
            aliases: [alias],
            callback: safe('a Draft helper command', async (args: { as?: unknown } | undefined, value: unknown) => (await runDraft(kind, String(value || '').trim() || undefined, args?.as ? String(args.as) : undefined)) ?? ''),
            returns: 'the text placed in the message box',
            namedArgumentList: [SlashCommandNamedArgument.fromProps({
                name: 'as', description: "who to write as, for this run only: user, char, narrator, or a group member's name", typeList: [ARGUMENT_TYPE.STRING],
            })],
            unnamedArgumentList: [SlashCommandArgument.fromProps({ description: argHelp, typeList: [ARGUMENT_TYPE.STRING] })],
            helpString,
        }));
    }
}

/** SillyTavern has no way to remove a command; its table is cleared of ours by hand, so turning off leaves nothing. */
function unregisterCommands() {
    const commands = ctx().SlashCommandParser?.commands;
    if (!commands) return;
    for (const [name, alias] of COMMANDS) {
        for (const key of [name, alias]) if (commands[key]?.name === name) delete commands[key];
    }
}

/**
 * What start-up hands over, set once (the settings page works while the Draft helper is off).
 */
export function setupDraft(supplied: typeof deps) {
    deps = supplied;
    useContext(() => deps.context());
}

/** Starts the Draft helper (syncExtras calls this while Pocket Tavern and the Draft helper switch are on). */
export function startDraft() {
    if (running || !deps || standaloneInstalled()) return;
    running = true;
    draftSettings();
    bar = draftBar({ onAction: safe('the Draft helper bar', barAction) });
    // Keep the focus, the selection and the phone keyboard in the message box when a bar button is pressed.
    listen(window, 'mousedown', safe('the Draft helper', (event: MouseEvent) => {
        if (event.target instanceof Element && (event.target as Element).closest('#pt-draft-bar button')) event.preventDefault();
    }), true);
    listen(window, 'click', safe('the Draft helper', (event: MouseEvent) => {
        if (event.target instanceof Element && (event.target as Element).closest(SEND_BUTTON)) bar?.hide(); // the message is on its way
    }), true);
    listen(document, 'keydown', safe('the Draft helper', (event: KeyboardEvent) => {
        if (!(event.target instanceof Element) || !(event.target as Element).matches(MESSAGE_BOX)) return;
        if (!draftSettings().shortcuts || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        // By physical key position, so any keyboard layout works.
        const fn = ({ KeyE: () => runDraft('enhance'), KeyW: () => runDraft('write'), KeyC: () => runDraft('continue'), KeyZ: undoDraft } as Record<string, () => unknown>)[event.code];
        if (!fn) return;
        event.preventDefault();
        fn();
    }), true);
    const c = ctx();
    const clearSession = safe('the Draft helper', () => {
        if (state.busy) cancelDraft();
        bar?.hide();
        state.history = [];
        state.hIdx = 0;
        state.lastRun = null;
    });
    // CHAT_CHANGED also fires again for the same chat: only another chat ends the session, and takes Undo with it
    // (the texts to undo to were that chat's).
    let chatId = c.getCurrentChatId?.();
    const onChat = safe('the Draft helper', () => {
        const now = ctx().getCurrentChatId?.();
        if (now === chatId) return;
        chatId = now;
        clearSession();
        state.undo = [];
    });
    c.eventSource.on(c.eventTypes.CHAT_CHANGED, onChat);
    listeners.push(() => c.eventSource.removeListener(c.eventTypes.CHAT_CHANGED, onChat));
    if (c.eventTypes.MESSAGE_SENT) {
        c.eventSource.on(c.eventTypes.MESSAGE_SENT, clearSession);
        listeners.push(() => c.eventSource.removeListener(c.eventTypes.MESSAGE_SENT, clearSession));
    }
    if (c.eventTypes.GENERATION_STOPPED) {
        const onStopped = safe('the Draft helper', () => {
            if (state.busy && !state.ownStop) state.cancelled = true;
        });
        c.eventSource.on(c.eventTypes.GENERATION_STOPPED, onStopped);
        listeners.push(() => c.eventSource.removeListener(c.eventTypes.GENERATION_STOPPED, onStopped));
    }
    registerCommands();
}

/** Stops it and takes away everything it added. */
export function stopDraft() {
    if (!running) return;
    running = false;
    if (state.busy) cancelDraft();
    for (const remove of listeners.splice(0)) remove();
    unregisterCommands();
    bar?.destroy();
    bar = null;
    state.history = [];
    state.lastRun = null;
    state.undo = [];
}

export const draftRunning = () => running;
