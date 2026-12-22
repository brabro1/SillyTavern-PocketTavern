// Voice speech-to-text controller (DESIGN.md → The chat → Message box → Voice input):
// Lightweight entry point — the actual capture & context engine (engine.js, context.js) is dynamically
// imported on first mic press so startup pays zero cost.
import { h } from '../../core/dom.ts';
import { t } from '../../core/i18n.ts';
import { safe } from '../../core/lifecycle.ts';
import { MESSAGE_BOX, SEND_BUTTON, STOP_BUTTON } from '../../st/selectors.ts';
import { voiceBar } from '../../views/voice-bar.ts';

import type { AppDeps } from '../../core/deps.ts';
import type { ChatContext } from './context.ts';
const SOURCE = 'voice';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'buzz' | 'context' | 'dismissDraftBar' | 'isDrafting' | 'settings' | 'ui'> & {
    openVoiceSettings: () => void;
} = null!;
let enginePromise: Promise<typeof import('./engine.ts')> | null = null;
const loadEngine = () => (enginePromise ??= import('./engine.ts'));

/** The last dictation put in the box, so Undo and Polish can find it again. */
type Insertion = { before: string; selEnd: number; inserted: string; start: number; end: number; raw: string; chatCtx: ChatContext };

const state = {
    listening: false,
    busy: false,
    polishing: false,
    session: null as { stop: () => void; cancel: () => void } | null,
    bar: null as ReturnType<typeof voiceBar> | null,
    micBtn: null as HTMLButtonElement | null,
    timerId: 0,
    startedAt: 0,
    lastInsertion: null as Insertion | null,
    holdActive: false,
    holdPointerId: null as number | null,
};

export function setupVoice(supplied: typeof deps) {
    deps = supplied;
}

export function isVoiceActive() {
    return state.listening || state.busy;
}

function getBox() {
    return document.querySelector(MESSAGE_BOX);
}

function isReplyGenerating() {
    const stop = document.querySelector(STOP_BUTTON);
    return !!stop && getComputedStyle(stop).display !== 'none';
}

function canUseAiPolish(context: SillyTavernContext | null | undefined) {
    if (typeof context?.generateRaw !== 'function') return false;
    if (context.onlineStatus === 'no_connection' || context.onlineStatus === '') return false;
    return !isReplyGenerating();
}

function setMicVisual(on: boolean) {
    if (!state.micBtn) return;
    state.micBtn.classList.toggle('pt-mic-btn--live', on);
    state.micBtn.setAttribute('aria-pressed', String(on));
    const label = t(on ? 'Stop voice input' : 'Voice input');
    state.micBtn.setAttribute('aria-label', label);
    state.micBtn.title = label;
}

function ensureBar() {
    if (!state.bar) {
        state.bar = voiceBar({ onAction: handleBarAction });
    }
    return state.bar;
}

function stopTimer() {
    window.clearInterval(state.timerId);
    state.timerId = 0;
}

/** Inserts dictated text cleanly at the cursor/selection in #send_textarea, preserving undo history. */
function insertTranscript(text: string) {
    const box = getBox();
    if (!box) return null;
    const before = box.value;
    const selStart = box.selectionStart ?? before.length;
    const selEnd = box.selectionEnd ?? before.length;
    const head = before.slice(0, selStart);
    const tail = before.slice(selEnd);
    const needLead = head.length > 0 && !/[\s(\["*]$/.test(head) && !/^[,.;:!?…\n]/.test(text);
    const needTrail = tail.length > 0 && !/^[\s)\]"*.,;:!?…]/.test(tail) && !/\s$/.test(text);
    const inserted = `${needLead ? ' ' : ''}${text}${needTrail ? ' ' : ''}`;
    box.value = head + inserted + tail;
    const caret = head.length + inserted.length;
    box.setSelectionRange(caret, caret);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    return { before, selEnd, inserted, start: head.length, end: caret };
}

function replaceLastInsertion(nextText: string) {
    const box = getBox();
    const rec = state.lastInsertion;
    if (!box || !rec) return;
    // Locate the dictated span either at its exact offset or shifted by earlier edits — never wipe the whole draft.
    let start = rec.start;
    let end = rec.end;
    if (box.value.slice(start, end) !== rec.inserted) {
        const idx = rec.inserted ? box.value.indexOf(rec.inserted) : -1;
        if (idx === -1) return;
        start = idx;
        end = idx + rec.inserted.length;
    }
    const head = box.value.slice(0, start);
    const tail = box.value.slice(end);
    const needLead = head.length > 0 && !/[\s(\["*]$/.test(head) && !/^[,.;:!?…\n]/.test(nextText);
    const needTrail = tail.length > 0 && !/^[\s)\]"*.,;:!?…]/.test(tail) && !/\s$/.test(nextText);
    const inserted = `${needLead ? ' ' : ''}${nextText}${needTrail ? ' ' : ''}`;
    box.value = head + inserted + tail;
    const caret = head.length + inserted.length;
    box.setSelectionRange(caret, caret);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    rec.start = start;
    rec.end = caret;
    rec.inserted = inserted;
}

async function handleBarAction(action: string) {
    if (action === 'stop') {
        deps?.buzz(8);
        stopVoice();
        return;
    }
    if (action === 'cancel') {
        deps?.buzz(6);
        cancelVoice();
        return;
    }
    if (action === 'keep') {
        deps?.buzz(6);
        state.lastInsertion = null;
        state.bar?.hide();
        return;
    }
    if (action === 'settings') {
        state.bar?.hide();
        deps?.openVoiceSettings?.();
        return;
    }
    if (action === 'undo') {
        const box = getBox();
        const rec = state.lastInsertion;
        if (box && rec) {
            deps?.buzz(6);
            const expected = rec.before.slice(0, rec.start) + rec.inserted + rec.before.slice(rec.selEnd ?? rec.start);
            if (box.value === expected) {
                box.value = rec.before;
                box.setSelectionRange(rec.start, rec.start);
            } else if (rec.inserted && box.value.includes(rec.inserted)) {
                // Preserve any manual edits made after dictation by removing only the dictated span.
                const idx = box.value.indexOf(rec.inserted);
                box.value = box.value.slice(0, idx) + box.value.slice(idx + rec.inserted.length);
                box.setSelectionRange(idx, idx);
            }
            box.dispatchEvent(new Event('input', { bubbles: true }));
        }
        state.lastInsertion = null;
        state.bar?.hide();
        return;
    }
    if (action === 'polish') {
        const rec = state.lastInsertion;
        if (!rec || state.busy) return;
        deps?.buzz(8);
        state.busy = true;
        state.polishing = true;
        const bar = ensureBar();
        bar.busy('Polishing with chat context…');
        try {
            const engine = await loadEngine();
            const context = deps.context();
            const chatCtx = rec.chatCtx || engine.extractChatContext(context);
            const polished = await engine.polishTranscriptWithAI(rec.raw, chatCtx, rec.before, context);
            if (!state.busy) return; // cancelled while waiting
            state.busy = false;
            state.polishing = false;
            replaceLastInsertion(polished);
            bar.result({ polished: true, canPolish: false });
        } catch (err) {
            if (!state.busy) return;
            state.busy = false;
            state.polishing = false;
            // Keep Undo and retry accessible on the result bar instead of wiping them with an error row.
            bar.result({ polished: false, canPolish: canUseAiPolish(deps.context()) });
            globalThis.toastr?.error?.(String((err as Error | null)?.message || t('Could not polish transcript with AI.')), t('Voice input'));
        }
    }
}

export async function startVoice() {
    if (!deps?.active() || !deps.settings().voiceInput) return;
    if (state.listening || state.busy) return;
    if (deps.isDrafting?.()) {
        globalThis.toastr?.warning?.(t('Wait for the Draft helper to finish.'), t('Voice input'));
        return;
    }
    deps.dismissDraftBar?.();
    state.listening = true;
    state.lastInsertion = null;
    setMicVisual(true);
    const bar = ensureBar();
    state.startedAt = Date.now();
    const initialEngine = deps.settings().voice?.engine || 'browser';
    bar.listening({ elapsed: 0, interim: '', showMeter: initialEngine === 'whisper' });
    stopTimer();
    state.timerId = window.setInterval(safe(SOURCE, () => {
        if (!state.listening) return;
        bar.setElapsed(Math.floor((Date.now() - state.startedAt) / 1000));
    }), 500);

    try {
        const engine = await loadEngine();
        if (!state.listening) return; // cancelled while engine loaded
        const config = engine.voiceConfig(deps.settings());
        const context = deps.context();
        const currentDraft = getBox()?.value ?? '';
        let sessionRef: { stop: () => void; cancel: () => void; } | null = null;
        const isCurrent = () => sessionRef === null || state.session === sessionRef;
        sessionRef = engine.createVoiceSession({
            config,
            context,
            currentDraft,
            onInterim: safe(SOURCE, text => {
                if (state.listening && isCurrent()) bar.setInterim(text);
            }),
            onLevel: safe(SOURCE, level => {
                if (state.listening && isCurrent()) bar.setLevel(level);
            }),
            onBusy: safe(SOURCE, label => {
                if (!isCurrent()) return;
                state.listening = false;
                state.busy = true;
                stopTimer();
                setMicVisual(false);
                bar.busy(label);
            }),
            onResult: safe(SOURCE, ({ text, raw, polished, chatCtx }) => {
                if (!isCurrent()) return;
                state.listening = false;
                state.busy = false;
                state.session = null;
                stopTimer();
                setMicVisual(false);
                const inserted = insertTranscript(text);
                if (!inserted) {
                    bar.hide();
                    return;
                }
                state.lastInsertion = { ...inserted, raw, chatCtx };
                deps?.buzz(10);
                const sendBtn = document.querySelector(SEND_BUTTON);
                const canSendNow = !!sendBtn && getComputedStyle(sendBtn).display !== 'none' && !isReplyGenerating();
                if (config.autoSend && canSendNow) {
                    bar.hide();
                    state.lastInsertion = null;
                    sendBtn.click();
                    return;
                }
                bar.result({ polished, canPolish: canUseAiPolish(deps.context()) });
            }),
            onError: safe(SOURCE, (message, code) => {
                if (!isCurrent()) return;
                state.listening = false;
                state.busy = false;
                state.session = null;
                stopTimer();
                setMicVisual(false);
                const showSettings = code === 'unsupported' || code === 'config' || code === 'api';
                const isRaw = code === 'api' || code === 'start-failed';
                bar.error(message, showSettings, isRaw);
            }),
        });
        if (state.listening || state.busy) state.session = sessionRef;
    } catch (err) {
        state.listening = false;
        state.busy = false;
        stopTimer();
        setMicVisual(false);
        bar.error((err as Error | null)?.message || t('Could not start voice input.'), true, !!(err as Error | null)?.message);
    }
}

export function stopVoice() {
    if (!state.listening) return;
    if (!state.session) {
        // Released before the lazy-loaded engine finished initializing: abort cleanly.
        cancelVoice();
        return;
    }
    state.listening = false;
    state.busy = true;
    stopTimer();
    setMicVisual(false);
    state.bar?.busy('Finishing…');
    state.session.stop();
}

export function cancelVoice() {
    const wasPolishing = state.polishing;
    state.listening = false;
    state.busy = false;
    state.polishing = false;
    state.holdActive = false;
    state.holdPointerId = null;
    stopTimer();
    setMicVisual(false);
    try { state.session?.cancel(); } catch { /* ignore */ }
    if (wasPolishing) {
        try { deps?.context?.()?.stopGeneration?.(); } catch { /* ignore */ }
    }
    state.session = null;
    state.bar?.hide();
}

export function toggleVoice() {
    if (state.listening) stopVoice();
    else if (state.busy) cancelVoice();
    else startVoice();
}

/** Dismisses any active or post-dictation/error voice bar when sending or switching chats. */
export function onVoiceChatReset() {
    if (state.listening || state.busy) {
        cancelVoice();
    } else {
        state.lastInsertion = null;
        state.bar?.hide();
    }
}

/** Builds the 44px round microphone button for the message box (supports both tap-to-talk and hold-to-talk). */
export function buildMicButton() {
    const btn = h('button', {
        type: 'button',
        class: 'pt-mic-btn pt-focus',
        'aria-label': 'Voice input',
        'aria-pressed': 'false',
        title: 'Voice input',
    }, [deps.ui('mic')]);

    btn.addEventListener('contextmenu', safe(SOURCE, event => {
        if ((deps?.settings()?.voice?.pressMode ?? 'tap') === 'hold') event.preventDefault();
    }));

    btn.addEventListener('pointerdown', safe(SOURCE, event => {
        if (event.button > 0) return;
        const mode = deps?.settings()?.voice?.pressMode ?? 'tap';
        if (mode !== 'hold') return;
        event.preventDefault();
        state.holdActive = true;
        state.holdPointerId = event.pointerId;
        try { btn.setPointerCapture?.(event.pointerId); } catch { /* ignore */ }
        deps?.buzz(10);
        startVoice();
    }));

    const endHold = safe(SOURCE, event => {
        if (!state.holdActive) return;
        if (state.holdPointerId !== null && event?.pointerId === state.holdPointerId) {
            try { btn.releasePointerCapture?.(state.holdPointerId); } catch { /* ignore */ }
        }
        state.holdActive = false;
        state.holdPointerId = null;
        if (state.listening) stopVoice();
    });
    btn.addEventListener('pointerup', endHold);
    btn.addEventListener('pointercancel', endHold);

    btn.addEventListener('click', safe(SOURCE, event => {
        const mode = deps?.settings()?.voice?.pressMode ?? 'tap';
        // In hold-to-talk mode, ignore pointer clicks (handled by pointerdown/up) but allow keyboard Enter/Space (detail === 0).
        if (mode === 'hold' && event.detail !== 0) {
            event.preventDefault();
            return;
        }
        deps?.buzz(8);
        toggleVoice();
    }));

    state.micBtn = btn;
    return btn;
}

export function teardownVoice() {
    cancelVoice();
    state.lastInsertion = null;
    state.bar?.destroy();
    state.bar = null;
    state.micBtn = null;
}
