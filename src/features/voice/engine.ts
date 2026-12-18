// Voice speech-to-text capture engine (lazy-loaded on first mic tap or Voice settings open):
// Supports both:
// 1) Browser Voice (Web Speech API: SpeechRecognition / webkitSpeechRecognition) — instant live interim text.
// 2) Whisper API (OpenAI / Groq / local /v1/audio/transcriptions) — MediaRecorder + chat-context prompt injection.
import { applyLocalContextCorrection, buildWhisperPrompt, extractChatContext, polishTranscriptWithAI } from './context.ts';
import { safe } from '../../core/lifecycle.ts';
import type { ChatContext } from './context.ts';

export const VOICE_API_KEY_STORAGE = 'pt_voice_api_key';

/** Voice input's settings (`settings.voice`). */
export type VoiceConfig = {
    engine: 'browser' | 'whisper';
    language: string;
    pressMode: 'tap' | 'hold';
    fixNames: boolean;
    spokenCommands: boolean;
    aiPolish: 'manual' | 'auto';
    autoStopSilence: boolean;
    autoSend: boolean;
    whisperUrl: string;
    whisperModel: string;
};

export const VOICE_DEFAULTS: Readonly<VoiceConfig> = Object.freeze({
    engine: 'browser', // 'browser' | 'whisper'
    language: 'auto',
    pressMode: 'tap', // 'tap' | 'hold'
    fixNames: true,
    spokenCommands: true,
    aiPolish: 'manual', // 'manual' | 'auto'
    autoStopSilence: true,
    autoSend: false,
    whisperUrl: 'https://api.openai.com/v1/audio/transcriptions',
    whisperModel: 'whisper-1',
});

export const WHISPER_PRESETS = [
    { id: 'openai', provider: 'OpenAI', url: 'https://api.openai.com/v1/audio/transcriptions', model: 'whisper-1' },
    { id: 'groq', provider: 'Groq', url: 'https://api.groq.com/openai/v1/audio/transcriptions', model: 'whisper-large-v3-turbo' },
    { id: 'local', provider: 'Local Whisper', url: 'http://127.0.0.1:8080/v1/audio/transcriptions', model: 'whisper-1' },
];

export const VOICE_LANGUAGES = [
    { value: 'auto', nativeName: 'Automatic' },
    { value: 'en-US', nativeName: 'English (US)' },
    { value: 'en-GB', nativeName: 'English (UK)' },
    { value: 'es-ES', nativeName: 'Español' },
    { value: 'pt-BR', nativeName: 'Português' },
    { value: 'fr-FR', nativeName: 'Français' },
    { value: 'de-DE', nativeName: 'Deutsch' },
    { value: 'it-IT', nativeName: 'Italiano' },
    { value: 'ru-RU', nativeName: 'Русский' },
    { value: 'ja-JP', nativeName: '日本語' },
    { value: 'zh-CN', nativeName: '中文' },
    { value: 'ko-KR', nativeName: '한국어' },
    { value: 'ar-SA', nativeName: 'العربية' },
    { value: 'tr-TR', nativeName: 'Türkçe' },
    { value: 'hi-IN', nativeName: 'हिन्दी' },
];

export function getVoiceApiKey() {
    try { return localStorage.getItem(VOICE_API_KEY_STORAGE) || ''; } catch { return ''; }
}

export function setVoiceApiKey(key: string) {
    try {
        const clean = String(key || '').trim();
        if (clean) localStorage.setItem(VOICE_API_KEY_STORAGE, clean);
        else localStorage.removeItem(VOICE_API_KEY_STORAGE);
    } catch { /* ignore storage errors */ }
}

export function getSpeechRecognitionCtor() {
    return globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
}

export function hasBrowserSpeech() {
    return !!getSpeechRecognitionCtor();
}

export function hasAudioCapture() {
    return !!(navigator.mediaDevices?.getUserMedia as unknown && typeof globalThis.MediaRecorder === 'function');
}

export function voiceConfig(settings: { voice?: Partial<VoiceConfig> } | null | undefined): VoiceConfig {
    return { ...VOICE_DEFAULTS, ...(settings?.voice || {}) };
}

function resolveLang(lang: string, context: SillyTavernContext | null | undefined) {
    if (lang && lang !== 'auto') return lang;
    return context?.getCurrentLocale?.() || navigator.language || 'en-US';
}

function pickAudioMime() {
    if (typeof MediaRecorder?.isTypeSupported !== 'function') return '';
    for (const mime of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return '';
}

function extForMime(mime: string | string[]) {
    if (mime.includes('mp4')) return 'm4a';
    if (mime.includes('ogg')) return 'ogg';
    return 'webm';
}

/**
 * Starts one voice dictation session. Returns `{ stop, cancel }` to finish early or abort cleanly.
 * Guarantees every MediaStream track, AudioContext, timer and AbortController is cleaned up.
 */
/** What a voice session reports while it runs. */
export type VoiceSessionOptions = {
    config: VoiceConfig;
    context: SillyTavernContext | null | undefined;
    currentDraft: string;
    onInterim: (text: string) => void;
    onLevel: (level: number) => void;
    onBusy: (label: string) => void;
    onResult: (result: { text: string; raw: string; polished: boolean; chatCtx: ChatContext }) => void;
    onError: (message: string, code: string) => void;
};

export function createVoiceSession({ config, context, currentDraft, onInterim, onLevel, onBusy, onResult, onError }: VoiceSessionOptions) {
    const chatCtx = extractChatContext(context);
    let closed = false;
    let stopFn = () => {};
    let cancelFn = () => {};

    const finalizeText = async (rawTranscript: string) => {
        if (closed) return;
        const localFixed = applyLocalContextCorrection(rawTranscript, chatCtx, {
            fixNames: config.fixNames,
            spokenCommands: config.spokenCommands,
        });
        if (!localFixed) {
            closed = true;
            onError('No speech was detected.', 'no-speech');
            return;
        }
        let finalText = localFixed;
        let polished = false;
        if (config.aiPolish === 'auto') {
            try {
                onBusy('Polishing with chat context…');
                finalText = await polishTranscriptWithAI(localFixed, chatCtx, currentDraft, context);
                polished = true;
            } catch {
                // Fall back seamlessly to local context-corrected transcript if AI is unavailable.
                finalText = localFixed;
            }
        }
        if (closed) return;
        closed = true;
        onResult({ text: finalText, raw: localFixed, polished, chatCtx });
    };

    // ---- Mode 1: Browser Web Speech API (instant streaming) -------------------------------------
    if (config.engine !== 'whisper') {
        const Ctor = getSpeechRecognitionCtor();
        if (!Ctor) {
            closed = true;
            onError('Browser voice is not available here. Switch to Whisper API in Voice input settings.', 'unsupported');
            return { stop: () => {}, cancel: () => {} };
        }
        let rec: SpeechRecognition | null = null;
        let finalSegments: string[] = [];
        let lastInterim = '';
        let stopping = false;
        let silenceTimer = 0;
        let hadSpeech = false;

        const clearSilence = () => {
            window.clearTimeout(silenceTimer);
            silenceTimer = 0;
        };

        const bumpSilence = () => {
            clearSilence();
            if (!config.autoStopSilence || !hadSpeech || stopping || closed) return;
            silenceTimer = window.setTimeout(safe('voice', () => {
                if (!closed && !stopping) stopFn();
            }), 2200);
        };

        const combinedText = () => [...finalSegments, lastInterim].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

        let restartCount = 0;
        const startRecognizer = () => {
            if (closed || stopping) return;
            rec = new Ctor();
            rec!.continuous = true;
            rec.interimResults = true;
            rec.maxAlternatives = 1;
            rec.lang = resolveLang(config.language, context);

            rec.onresult = event => {
                if (closed) return;
                restartCount = 0;
                let interim = '';
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    const res = event.results[i];
                    const piece = res[0]?.transcript ?? '';
                    if (res.isFinal) {
                        const clean = piece.trim();
                        if (clean) finalSegments.push(clean);
                    } else {
                        interim += piece;
                    }
                }
                lastInterim = interim.trim();
                const preview = combinedText();
                if (preview) {
                    hadSpeech = true;
                    onInterim(preview);
                    bumpSilence();
                }
            };

            rec.onerror = event => {
                if (closed) return;
                const code = event?.error || 'unknown';
                if (code === 'aborted') return;
                if (code === 'no-speech' && hadSpeech) {
                    stopFn();
                    return;
                }
                clearSilence();
                closed = true;
                const msg = code === 'not-allowed' || code === 'service-not-allowed'
                    ? 'Microphone permission was blocked. Allow microphone access in your browser.'
                    : code === 'audio-capture'
                        ? 'No microphone was found on this device.'
                        : code === 'network'
                            ? 'Voice recognition could not reach its service. Check your connection or use Whisper API.'
                            : 'No speech was detected.';
                onError(msg, code);
            };

            rec.onend = () => {
                if (closed) return;
                if (lastInterim) {
                    finalSegments.push(lastInterim);
                    lastInterim = '';
                }
                if (stopping) {
                    clearSilence();
                    finalizeText(combinedText());
                    return;
                }
                // Mobile browsers often end continuous recognition on brief pauses; restart cleanly while active,
                // capped to avoid spinning when the engine stops immediately without audio.
                if (restartCount >= 3) {
                    clearSilence();
                    finalizeText(combinedText());
                    return;
                }
                restartCount += 1;
                try {
                    startRecognizer();
                } catch {
                    clearSilence();
                    finalizeText(combinedText());
                }
            };

            try {
                rec.start();
            } catch (err) {
                clearSilence();
                closed = true;
                onError((err as Error | null)?.message || 'Could not start voice recognition.', 'start-failed');
            }
        };

        stopFn = () => {
            if (closed || stopping) return;
            stopping = true;
            clearSilence();
            try { rec?.stop(); } catch { finalizeText(combinedText()); }
        };

        cancelFn = () => {
            if (closed) return;
            closed = true;
            stopping = true;
            clearSilence();
            try { rec?.abort(); } catch { /* ignore */ }
        };

        startRecognizer();
        return { stop: stopFn, cancel: cancelFn };
    }

    // ---- Mode 2: Whisper / OpenAI-compatible API (MediaRecorder + context prompt) ---------------
    const whisperUrl = String(config.whisperUrl || '').trim();
    if (!whisperUrl) {
        closed = true;
        onError('Set a Whisper API endpoint URL in Voice input settings.', 'config');
        return { stop: () => {}, cancel: () => {} };
    }
    if (/^https?:\/\/api\.(openai|groq)\.com\b/i.test(whisperUrl) && !getVoiceApiKey()) {
        closed = true;
        onError('Add your Whisper API key in Voice input settings.', 'config');
        return { stop: () => {}, cancel: () => {} };
    }
    if (!hasAudioCapture()) {
        closed = true;
        onError('Audio recording is not supported in this browser.', 'unsupported');
        return { stop: () => {}, cancel: () => {} };
    }

    let stream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;
    let audioCtx: AudioContext | null = null;
    let meterFrame = 0;
    let abortCtrl: AbortController | null = null;
    let chunks: Blob[] = [];
    let stopping = false;
    let heardVoice = false;
    let quietSince = 0;

    const releaseAudio = () => {
        cancelAnimationFrame(meterFrame);
        meterFrame = 0;
        if (stream) {
            for (const track of stream.getTracks()) {
                try { track.stop(); } catch { /* ignore */ }
            }
            stream = null;
        }
        if (audioCtx) {
            try { audioCtx.close(); } catch { /* ignore */ }
            audioCtx = null;
        }
    };

    const uploadBlob = async (blob: Blob, mime: string | string[]) => {
        if (closed) return;
        const url = String(config.whisperUrl || '').trim();
        if (!url) {
            closed = true;
            onError('Set a Whisper API endpoint URL in Voice input settings.', 'config');
            return;
        }
        onBusy('Transcribing…');
        const form = new FormData();
        form.append('file', blob, `voice.${extForMime(mime)}`);
        form.append('model', String(config.whisperModel || 'whisper-1').trim() || 'whisper-1');
        if (config.language && config.language !== 'auto') {
            form.append('language', config.language.split('-')[0]);
        }
        const prompt = buildWhisperPrompt(chatCtx, currentDraft);
        if (prompt) form.append('prompt', prompt);

        const headers: Record<string, string> = {};
        const apiKey = getVoiceApiKey();
        if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

        abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers,
                body: form,
                signal: abortCtrl?.signal,
            });
            if (closed) return;
            if (!response.ok) {
                let detail = '';
                try {
                    const body = await response.json();
                    detail = body?.error?.message || body?.detail || '';
                } catch { /* ignore */ }
                throw new Error(detail || `HTTP ${response.status}`);
            }
            const data = await response.json();
            const text = typeof data === 'string' ? data : (data?.text ?? '');
            await finalizeText(text);
        } catch (err) {
            if (closed || (err as Error | null)?.name === 'AbortError') return;
            closed = true;
            onError(`Transcription failed: ${(err as Error | null)?.message || 'network error'}`, 'api');
        }
    };

    stopFn = () => {
        if (closed || stopping) return;
        stopping = true;
        if (recorder && recorder.state !== 'inactive') {
            try { recorder.stop(); } catch { releaseAudio(); }
        } else {
            releaseAudio();
            closed = true;
            onError('No audio was recorded.', 'no-speech');
        }
    };

    cancelFn = () => {
        if (closed) return;
        closed = true;
        stopping = true;
        abortCtrl?.abort();
        if (recorder && recorder.state !== 'inactive') {
            try { recorder.stop(); } catch { /* ignore */ }
        }
        releaseAudio();
    };

    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        .then(media => {
            if (closed) {
                media.getTracks().forEach(t => t.stop());
                return;
            }
            stream = media;
            const mime = pickAudioMime();
            recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
            recorder.ondataavailable = e => {
                if (e.data && e.data.size > 0) chunks.push(e.data);
            };
            recorder.onstop = () => {
                releaseAudio();
                if (closed) return;
                const blob = new Blob(chunks, { type: mime || recorder?.mimeType || 'audio/webm' });
                chunks = [];
                if (blob.size < 400) {
                    closed = true;
                    onError('No speech was detected.', 'no-speech');
                    return;
                }
                uploadBlob(blob, mime || blob.type);
            };
            recorder.start(250);

            // Live volume meter + optional silence auto-stop.
            const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
            if (AudioCtx) {
                try {
                    audioCtx = new AudioCtx();
                    const src = audioCtx.createMediaStreamSource(stream);
                    const analyser = audioCtx.createAnalyser();
                    analyser.fftSize = 512;
                    src.connect(analyser);
                    const buf = new Uint8Array(analyser.fftSize);
                    const sample = safe('voice', () => {
                        if (closed || stopping || !audioCtx) return;
                        analyser.getByteTimeDomainData(buf);
                        let sum = 0;
                        for (let i = 0; i < buf.length; i++) {
                            const v = (buf[i] - 128) / 128;
                            sum += v * v;
                        }
                        const rms = Math.sqrt(sum / buf.length);
                        const level = Math.min(1, rms * 5.5);
                        onLevel(level);
                        const now = performance.now();
                        if (rms > 0.025) {
                            heardVoice = true;
                            quietSince = 0;
                        } else if (config.autoStopSilence && heardVoice) {
                            if (!quietSince) quietSince = now;
                            else if (now - quietSince > 2200) {
                                stopFn();
                                return;
                            }
                        }
                        meterFrame = requestAnimationFrame(sample);
                    });
                    meterFrame = requestAnimationFrame(sample);
                } catch { /* audio metering is optional */ }
            }
        })
        .catch(err => {
            releaseAudio();
            if (closed) return;
            closed = true;
            const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
            onError(denied ? 'Microphone permission was blocked. Allow microphone access in your browser.' : 'Could not access microphone.', denied ? 'not-allowed' : 'audio');
        });

    return { stop: stopFn, cancel: cancelFn };
}

export { extractChatContext, polishTranscriptWithAI };
