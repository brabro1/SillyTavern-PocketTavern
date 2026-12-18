// Voice input bar above the message box (DESIGN.md → The chat → Message box → Voice input):
// shows listening state (live audio meter, timer, interim transcript, Stop & Cancel), busy state
// (Transcribing / Polishing with chat context), or the post-dictation action bar (Polish with context,
// Undo, dismiss). Mutually exclusive with the formatting bar via html.pt-voice-open.
// Styles in styles/views/voice.css.
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';
import { t } from '../core/i18n.ts';
import { MESSAGE_FORM, SEND_FORM } from '../st/selectors.ts';
import { svgIcon } from '../ui/icons.ts';

function formatElapsed(sec: number) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

/** What a press on the voice bar asks for. */
export type VoiceAction = 'stop' | 'cancel' | 'polish' | 'undo' | 'keep' | 'settings';

/** The voice input bar above the message box. */
export function voiceBar({ onAction }: { onAction: (action: VoiceAction) => void }) {
    const pill = (action: VoiceAction, label: string, icon: string, extra = '') => h('button', {
        type: 'button',
        class: `pt-voice-btn pt-focus pt-press ${extra}`,
        'data-action': action,
        onclick: () => onAction(action),
    }, [icon ? svgIcon(icon, 'pt-voice-btn-icon') : null, h('span', { text: label })]);

    const levelFill = h('span', { class: 'pt-voice-level-fill', 'aria-hidden': 'true' });
    const levelMeter = h('span', { class: 'pt-voice-level', 'aria-hidden': 'true' }, [levelFill]);
    const timerEl = h('span', { class: 'pt-voice-timer', raw: '0:00' });
    const interimEl = h('span', { class: 'pt-voice-interim', dir: 'auto' });

    const listenRow = h('div', { class: 'pt-voice-listen' }, [
        h('div', { class: 'pt-voice-status' }, [
            h('span', { class: 'pt-voice-dot', 'aria-hidden': 'true' }),
            timerEl,
            levelMeter,
            interimEl,
        ]),
        h('div', { class: 'pt-voice-controls' }, [
            pill('stop', 'Stop', 'stop', 'pt-voice-btn--primary'),
            pill('cancel', 'Cancel', 'x'),
        ]),
    ]);

    const busyText = h('span', { class: 'pt-voice-busy-text', text: 'Transcribing…' });
    const busyRow = h('div', { class: 'pt-voice-busy', role: 'status', 'aria-live': 'polite' }, [
        h('span', { class: 'pt-voice-dots', 'aria-hidden': 'true' }, [h('span'), h('span'), h('span')]),
        busyText,
        pill('cancel', 'Cancel', 'x'),
    ]);

    const resultNote = h('span', { class: 'pt-voice-result-note', text: 'Voice added' });
    const polishBtn = pill('polish', 'Polish with context', 'sparkles', 'pt-voice-btn--accent');
    const undoBtn = pill('undo', 'Undo', 'reset');
    const closeBtn = h('button', {
        type: 'button',
        class: 'pt-voice-close pt-focus pt-press',
        'aria-label': 'Close',
        title: 'Close',
        onclick: () => onAction('keep'),
    }, [svgIcon('x')]);
    const resultRow = h('div', { class: 'pt-voice-result' }, [resultNote, polishBtn, undoBtn, closeBtn]);

    const errorText = h('span', { class: 'pt-voice-error-text' });
    const settingsBtn = pill('settings', 'Voice input', 'settings');
    const errCloseBtn = h('button', {
        type: 'button',
        class: 'pt-voice-close pt-focus pt-press',
        'aria-label': 'Close',
        title: 'Close',
        onclick: () => onAction('keep'),
    }, [svgIcon('x')]);
    const errorRow = h('div', { class: 'pt-voice-error', role: 'alert' }, [
        svgIcon('alert-triangle', 'pt-voice-error-icon'),
        errorText,
        settingsBtn,
        errCloseBtn,
    ]);

    const el = h('div', {
        id: 'pt-voice-bar',
        class: 'pt-voice-bar',
        role: 'region',
        'aria-label': t('Voice input'),
        hidden: true,
    }, [listenRow, busyRow, resultRow, errorRow]);

    const place = () => {
        if (el.isConnected) return;
        const form = document.querySelector(MESSAGE_FORM);
        const row = document.querySelector(SEND_FORM);
        if (row?.parentElement) row.before(el);
        else form?.append(el);
    };

    const setMode = (mode: string | undefined) => {
        el.dataset.mode = mode;
        place();
        el.hidden = false;
        document.documentElement.classList.add('pt-voice-open');
        requestAnimationFrame(safe('the voice bar', () => el.classList.add('pt-voice-bar--in')));
    };

    return {
        listening({ elapsed = 0, interim = '', showMeter = false } = {}) {
            timerEl.textContent = formatElapsed(elapsed);
            levelMeter.hidden = !showMeter;
            interimEl.textContent = interim || t('Listening…');
            interimEl.classList.toggle('pt-voice-interim--placeholder', !interim);
            setMode('listen');
        },
        setElapsed(sec: number) {
            timerEl.textContent = formatElapsed(sec);
        },
        setInterim(text: string) {
            interimEl.textContent = text || t('Listening…');
            interimEl.classList.toggle('pt-voice-interim--placeholder', !text);
        },
        setLevel(level: number) {
            const pct = Math.max(0.08, Math.min(1, level));
            levelFill.style.transform = `scaleX(${pct.toFixed(3)})`;
        },
        busy(label?: string) {
            busyText.textContent = t(label || 'Transcribing…');
            setMode('busy');
        },
        result({ polished = false, canPolish = true } = {}) {
            resultNote.textContent = t(polished ? 'Polished with context' : 'Voice added');
            polishBtn.hidden = !canPolish || polished;
            setMode('result');
        },
        error(message: string, showSettings = false, raw = false) {
            errorText.textContent = raw ? String(message) : t(message);
            settingsBtn.hidden = !showSettings;
            setMode('error');
        },
        hide() {
            el.classList.remove('pt-voice-bar--in');
            el.hidden = true;
            delete el.dataset.mode;
            levelFill.style.transform = 'scaleX(0.08)';
            document.documentElement.classList.remove('pt-voice-open');
        },
        destroy() {
            document.documentElement.classList.remove('pt-voice-open');
            el.remove();
        },
    };
}
