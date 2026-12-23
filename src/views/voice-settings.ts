// Settings → Pocket Tavern → Voice input (DESIGN.md → The chat → Message box → Voice input):
// configure speech-to-text engine (Browser voice or Whisper API), language, press mode,
// chat-context name & AI polish accuracy options, and device-only Whisper API credentials.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { VOICE_DEFAULTS, VOICE_LANGUAGES, WHISPER_PRESETS, getVoiceApiKey, hasAudioCapture, hasBrowserSpeech, setVoiceApiKey } from '../features/voice/engine.ts';
import { button as uiButton } from '../ui/button.ts';
import { filterField } from '../ui/filter.ts';
import { listGroup, listRow, offers } from '../ui/list.ts';
import { choiceSetting } from '../ui/segments.ts';
import type { PageSpec } from '../shell/page.ts';
import type { VoiceConfig } from '../features/voice/engine.ts';

const ENGINES = [
    { value: 'browser', label: 'Browser voice' },
    { value: 'whisper', label: 'Whisper API' },
];

const ENGINE_NOTES: Record<string, string> = {
    browser: 'Instant live words using your browser. Free and needs no API key.',
    whisper: 'Records audio and sends it with chat context to OpenAI, Groq, or a local Whisper server.',
};

const PRESS_MODES = [
    { value: 'tap', label: 'Tap to talk' },
    { value: 'hold', label: 'Hold to talk' },
];

const PRESS_NOTES: Record<string, string> = {
    tap: 'Tap once to start listening, then tap again when done.',
    hold: 'Press and hold while speaking, then release to finish.',
};

const POLISH_MODES = [
    { value: 'manual', label: 'Manual button' },
    { value: 'auto', label: 'Auto after speaking' },
];

const POLISH_NOTES: Record<string, string> = {
    manual: 'Inserts text right away with a one-tap Polish with context button.',
    auto: 'Runs your active AI connection after speaking to fix names, homophones and RP formatting.',
};

/** Settings → Pocket Tavern → Voice input; every action is supplied by the shell. */
export function voiceSettingsPage(actions: {
    enabled: () => boolean;
    setEnabled: (on: boolean) => void;
    /** The voice settings as saved (missing keys take VOICE_DEFAULTS). */
    get: () => Partial<VoiceConfig> | null | undefined;
    /** Updates one voice setting and saves. */
    set: (key: keyof VoiceConfig, value: VoiceConfig[keyof VoiceConfig]) => void;
    /** Updates several voice settings and saves. */
    setMany: (patch: Partial<VoiceConfig>) => void;
    /** Back to the defaults. */
    reset: () => void;
    pick: (opts: { title: string; options: { value: string; label: string }[]; current: string; onPick: (value: string) => void }) => void;
    /** Draws the page again. */
    refresh: () => void;
}): PageSpec {
    return {
        title: 'Voice input',
        long: 'Speak to type with chat context',
        icon: 'mic',
        render: (body: HTMLElement) => {
            const cfg: VoiceConfig = { ...VOICE_DEFAULTS, ...(actions.get() || {}) };
            body.append(filterField(body));

            body.append(listGroup({ rows: [
                listRow({
                    title: 'Voice input',
                    subtitle: 'Show a microphone button in the message box for speech-to-text.',
                    end: 'toggle',
                    checked: actions.enabled(),
                    onToggle: on => {
                        actions.setEnabled(on);
                        actions.refresh();
                    },
                }),
            ] }));

            body.append(choiceSetting({
                title: 'Speech engine',
                options: ENGINES,
                value: cfg.engine,
                note: value => ENGINE_NOTES[value] ?? ENGINE_NOTES.browser,
                onChange: value => {
                    actions.set('engine', value);
                    actions.refresh();
                },
            }));

            if (cfg.engine === 'browser' && !hasBrowserSpeech()) {
                body.append(h('p', {
                    class: 'pt-choice-note pt-voice-warn',
                    text: 'This browser does not support built-in Browser voice. Switch to Whisper API above to use voice input here.',
                }));
            } else if (cfg.engine === 'whisper' && !hasAudioCapture()) {
                body.append(h('p', {
                    class: 'pt-choice-note pt-voice-warn',
                    text: 'Audio recording requires HTTPS or localhost in this browser.',
                }));
            }

            const currentLang = VOICE_LANGUAGES.find(item => item.value === cfg.language) ?? VOICE_LANGUAGES[0];
            const spoken = () => ({
                title: t('Spoken language'),
                options: VOICE_LANGUAGES.map(item => ({ value: item.value, label: item.value === 'auto' ? t('Automatic') : item.nativeName })),
                current: cfg.language,
                onPick: (value: string) => {
                    actions.set('language', value);
                    actions.refresh();
                },
            });
            body.append(listGroup({ header: 'Language and controls', rows: [
                offers(listRow({
                    title: 'Spoken language',
                    subtitle: 'Language to recognize when speaking.',
                    icon: 'languages',
                    end: 'picker',
                    value: currentLang.value === 'auto' ? t('Automatic') : currentLang.nativeName,
                    onClick: () => actions.pick(spoken()),
                }), spoken),
            ] }));

            body.append(choiceSetting({
                title: 'Microphone press',
                options: PRESS_MODES,
                value: cfg.pressMode,
                note: value => PRESS_NOTES[value] ?? PRESS_NOTES.tap,
                onChange: value => actions.set('pressMode', value),
            }));

            body.append(listGroup({ header: 'Chat context and accuracy', rows: [
                listRow({
                    title: 'Fix character and lore names',
                    subtitle: 'Automatically restores character, persona and lorebook names from the active chat.',
                    end: 'toggle',
                    checked: cfg.fixNames !== false,
                    onToggle: on => actions.set('fixNames', on),
                }),
                listRow({
                    title: 'Spoken punctuation and RP cues',
                    subtitle: 'Turns words like comma, period, new line and open quote into punctuation.',
                    end: 'toggle',
                    checked: cfg.spokenCommands !== false,
                    onToggle: on => actions.set('spokenCommands', on),
                }),
                listRow({
                    title: 'Auto-stop on silence',
                    subtitle: 'Finishes automatically after a short pause once you stop speaking.',
                    end: 'toggle',
                    checked: cfg.autoStopSilence !== false,
                    onToggle: on => actions.set('autoStopSilence', on),
                }),
                listRow({
                    title: 'Send automatically',
                    subtitle: 'Sends your message right after voice input finishes.',
                    end: 'toggle',
                    checked: !!cfg.autoSend,
                    onToggle: on => actions.set('autoSend', on),
                }),
            ] }));

            body.append(choiceSetting({
                title: 'AI context polish',
                options: POLISH_MODES,
                value: cfg.aiPolish === 'auto' ? 'auto' : 'manual',
                note: value => POLISH_NOTES[value] ?? POLISH_NOTES.manual,
                onChange: value => actions.set('aiPolish', value),
            }));

            if (cfg.engine === 'whisper') {
                const presetChips = h('div', { class: 'pt-voice-presets' }, WHISPER_PRESETS.map(preset => h('button', {
                    type: 'button',
                    class: 'pt-voice-preset pt-focus pt-press',
                    raw: preset.provider,
                    onclick: () => {
                        actions.setMany({ whisperUrl: preset.url, whisperModel: preset.model });
                        actions.refresh();
                    },
                })));

                const makeField = (label: string, type: string, value: string, placeholder: string, onInput: (value: string) => void) => {
                    const input = h('input', {
                        type,
                        class: 'pt-text-field pt-focus',
                        placeholder,
                        autocomplete: 'off',
                        spellcheck: 'false',
                    });
                    input.value = value || '';
                    input.addEventListener('input', () => onInput(input.value));
                    return h('label', { class: 'pt-voice-field' }, [
                        h('span', { class: 'pt-voice-field-label', text: label }),
                        input,
                    ]);
                };

                body.append(h('section', { class: 'pt-list-section pt-voice-api' }, [
                    h('div', { class: 'pt-list-header', text: 'Whisper API' }),
                    presetChips,
                    makeField('Endpoint URL', 'url', cfg.whisperUrl, 'https://api.openai.com/v1/audio/transcriptions', (v: string) => actions.set('whisperUrl', v.trim())),
                    makeField('Model', 'text', cfg.whisperModel, 'whisper-1', (v: string) => actions.set('whisperModel', v.trim())),
                    makeField('API key', 'password', getVoiceApiKey(), 'Optional for local Whisper servers', (v: string) => setVoiceApiKey(v)),
                    h('p', { class: 'pt-choice-note', text: 'Your API key stays only on this device and is never synced. Active character names and recent chat lines are sent as the Whisper context prompt.' }),
                ]));
            }

            body.append(h('div', { class: 'pt-voice-actions' }, [
                uiButton({
                    label: 'Reset to defaults',
                    kind: 'secondary',
                    onClick: () => {
                        actions.reset();
                        actions.refresh();
                    },
                }),
            ]));
        },
    };
}
