// Context-aware speech-to-text accuracy engine (pure JS, zero DOM, lazy-loaded):
// - Extracts active character names, group members, persona name, lorebook terms and recent chat turns.
// - Builds a compact Whisper API context prompt so fantasy names & dialogue style transcribe cleanly.
// - Runs an instant offline phonetic + fuzzy name matcher on transcripts (single-word & split 2-word names).
// - Optionally converts spoken punctuation / RP cues and offers faithful AI transcript polish via generateRaw.

const COMMON_WORDS = new Set([
    'the', 'and', 'that', 'have', 'for', 'not', 'with', 'you', 'this', 'but', 'his', 'from', 'they',
    'she', 'her', 'him', 'his', 'was', 'were', 'are', 'been', 'will', 'would', 'could', 'should',
    'what', 'when', 'where', 'which', 'who', 'why', 'how', 'all', 'each', 'every', 'both', 'few',
    'more', 'most', 'other', 'some', 'such', 'only', 'own', 'same', 'than', 'too', 'very', 'just',
    'into', 'over', 'after', 'before', 'between', 'under', 'again', 'then', 'once', 'here', 'there',
    'about', 'because', 'while', 'through', 'still', 'back', 'even', 'well', 'also', 'never', 'always',
    'said', 'says', 'look', 'looks', 'looked', 'turn', 'turns', 'turned', 'walk', 'walks', 'walked',
    'hand', 'hands', 'eyes', 'head', 'face', 'voice', 'door', 'room', 'time', 'night', 'light', 'dark',
    'good', 'long', 'make', 'take', 'come', 'came', 'know', 'knew', 'think', 'thought', 'want', 'wanted',
    'tell', 'told', 'give', 'gave', 'keep', 'kept', 'feel', 'felt', 'left', 'right', 'down', 'away',
    'hello', 'yeah', 'okay', 'sure', 'please', 'thanks', 'thank', 'sorry', 'wait', 'stop', 'start',
]);

/** Lightweight phonetic signature (simplified Metaphone-inspired) for fuzzy name matching. */
export function phoneticKey(word: string) {
    let s = String(word || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
    if (!s) return '';
    s = s
        .replace(/^kn|^gn|^pn|^wr/, m => m[1])
        .replace(/^x/, 's')
        .replace(/ph/g, 'f')
        .replace(/ch|sh|sch/g, 'x')
        .replace(/th/g, '0')
        .replace(/ck/g, 'k')
        .replace(/qu/g, 'kw')
        .replace(/c(?=[eiy])/g, 's')
        .replace(/c/g, 'k')
        .replace(/g(?=[eiy])/g, 'j')
        .replace(/z/g, 's')
        .replace(/v/g, 'f')
        .replace(/w(?![aeiou])/g, '')
        .replace(/h(?![aeiou])/g, '')
        .replace(/(.)\1+/g, '$1');
    // Keep leading vowel, drop interior vowels so "Serafina" and "Seraphina" map to the same key.
    return s[0] + s.slice(1).replace(/[aeiouy]/g, '');
}

/** Normalized Levenshtein similarity in [0, 1]. */
export function similarity(a: string, b: string) {
    const x = String(a || '').toLowerCase();
    const y = String(b || '').toLowerCase();
    if (!x || !y) return 0;
    if (x === y) return 1;
    const m = x.length;
    const n = y.length;
    if (Math.abs(m - n) > Math.max(3, Math.floor(Math.max(m, n) * 0.4))) return 0;
    const prev = new Array(n + 1);
    const curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
        curr[0] = i;
        for (let j = 1; j <= n; j++) {
            const cost = x[i - 1] === y[j - 1] ? 0 : 1;
            curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        }
        for (let j = 0; j <= n; j++) prev[j] = curr[j];
    }
    return 1 - prev[n] / Math.max(m, n);
}

/** Strips HTML tags, reasoning blocks and collapses whitespace for compact context snippets. */
function cleanSnippet(raw: string, maxLen = 280) {
    const text = String(raw || '')
        .replace(/<(think|thinking|reasoning|thought)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

/** Pulls capitalized proper-noun candidates from prose (skipping sentence-initial common words). */
function extractProperNouns(text: string, outSet: Set<string>) {
    const clean = String(text || '');
    const regex = /\b([A-Z][a-z'’-]{2,}(?:\s+[A-Z][a-z'’-]{2,})?)\b/g;
    let match;
    while ((match = regex.exec(clean)) !== null) {
        const phrase = match[1].trim();
        const words = phrase.split(/\s+/);
        if (words.every(w => COMMON_WORDS.has(w.toLowerCase()))) continue;
        // Prefer names not sitting at index 0 after sentence-ending punctuation unless multi-word or uncommon.
        const before = clean.slice(Math.max(0, match.index - 3), match.index);
        const atStart = match.index === 0 || /[.!?\n]\s*$/.test(before);
        if (atStart && words.length === 1 && phrase.length < 5) continue;
        outSet.add(phrase);
        if (words.length > 1) {
            for (const part of words) {
                if (part.length >= 3 && !COMMON_WORDS.has(part.toLowerCase())) outSet.add(part);
            }
        }
    }
}

/** What dictation knows about the chat: names and terms to listen for, and the last few turns. */
export type ChatContext = {
    userName: string;
    charNames: string[];
    loreTerms: string[];
    lexicon: { term: string; lower: string; key: string; priority: number; words: number }[];
    recentTurns: { speaker: string; isUser: boolean; text: string }[];
    usesAsterisks: boolean;
};

/**
 * Extracts active chat context from SillyTavern's getContext():
 * character(s), persona, lorebook keywords, recent turns, and ranked proper-noun lexicon.
 */
export function extractChatContext(context: SillyTavernContext | null | undefined): ChatContext {
    if (!context) {
        return { userName: '', charNames: [], loreTerms: [], lexicon: [], recentTurns: [], usesAsterisks: false };
    }
    const userName = String(context.name1 || '').trim();
    const charNames: string[] = [];
    const loreTerms: string[] = [];
    const primaryNames = new Set<string>();
    const secondaryNames = new Set<string>();

    if (userName) primaryNames.add(userName);

    const pushCharacter = (char: StCharacter | undefined) => {
        if (!char) return;
        const name = String(char.name || '').trim();
        if (name) {
            charNames.push(name);
            primaryNames.add(name);
            for (const part of name.split(/\s+/)) {
                if (part.length >= 3 && !COMMON_WORDS.has(part.toLowerCase())) primaryNames.add(part);
            }
        }
        // Pull key proper nouns from character book / lorebook entries if attached directly to the card.
        const bookEntries = char.data?.character_book?.entries;
        const entryList = Array.isArray(bookEntries) ? bookEntries : (bookEntries && typeof bookEntries === 'object' ? Object.values(bookEntries) : []);
        for (const entry of entryList) {
            if (!entry || entry.disable || entry.enabled === false) continue;
            const keys = Array.isArray(entry.keys) ? entry.keys : (Array.isArray(entry.key) ? entry.key : []);
            for (const k of keys) {
                const trimmed = String(k || '').trim();
                if (trimmed.length >= 3 && trimmed.length <= 32 && !/^\/.*\/[a-z]*$/.test(trimmed)) {
                    loreTerms.push(trimmed);
                    if (/^[A-Z]/.test(trimmed)) primaryNames.add(trimmed);
                }
            }
        }
        if (char.scenario) extractProperNouns(char.scenario.slice(0, 1200), secondaryNames);
    };

    if (context.groupId) {
        const group = (context.groups || []).find(g => String(g.id) === String(context.groupId));
        for (const avatar of group?.members || []) {
            pushCharacter((context.characters || []).find(c => c.avatar === avatar));
        }
    } else if (context.characterId !== undefined && context.characters?.[context.characterId as number]) {
        pushCharacter(context.characters[context.characterId as number]);
    } else if (context.name2) {
        const name = String(context.name2).trim();
        if (name) {
            charNames.push(name);
            primaryNames.add(name);
        }
    }

    const story = (context.chat || []).filter(m => m && !m.is_system && String(m.mes || '').trim());
    const recent = story.slice(-10);
    const recentTurns: { speaker: string; isUser: boolean; text: string; }[] = [];
    let asteriskCount = 0;

    for (const msg of recent) {
        const speaker = String(msg.name || (msg.is_user ? userName : charNames[0]) || '').trim();
        if (speaker) primaryNames.add(speaker);
        const text = String(msg.mes || '');
        if (/\*[^*\n]{2,}\*/.test(text)) asteriskCount++;
        extractProperNouns(text.slice(0, 1600), secondaryNames);
        recentTurns.push({
            speaker: speaker || (msg.is_user ? 'User' : 'Character'),
            isUser: !!msg.is_user,
            text: cleanSnippet(text, 260),
        });
    }

    // Deduplicate ranked lexicon: primary names (character, persona, lorebook keys) first, then scene nouns.
    const seenLower = new Set<string>();
    const lexicon: { term: string; lower: string; key: string; priority: number; words: number; }[] = [];
    const addLex = (term: unknown, priority: number) => {
        const t = String(term || '').trim();
        const low = t.toLowerCase();
        if (t.length < 3 || seenLower.has(low) || COMMON_WORDS.has(low)) return;
        seenLower.add(low);
        lexicon.push({ term: t, lower: low, key: phoneticKey(t), priority, words: t.split(/\s+/).length });
    };
    for (const term of primaryNames) addLex(term, 2);
    for (const term of secondaryNames) addLex(term, 1);

    const uniqueLore = [...new Set(loreTerms)].slice(0, 24);
    return {
        userName,
        charNames: [...new Set(charNames)],
        loreTerms: uniqueLore,
        lexicon: lexicon.slice(0, 80),
        recentTurns,
        usesAsterisks: asteriskCount >= Math.max(1, Math.floor(recent.length / 3)),
    };
}

/**
 * Builds a concise Whisper API `prompt` string (kept under ~700 chars / ~180 tokens so it stays well
 * inside Whisper's 224-token prompt window) containing character names, lore terms, and recent context.
 */
export function buildWhisperPrompt(chatCtx: ChatContext, currentDraft = '') {
    const parts: string[] = [];
    const names = [...new Set([chatCtx.userName, ...(chatCtx.charNames || []), ...(chatCtx.loreTerms || []).slice(0, 10)].filter(Boolean))];
    if (names.length) parts.push(`Names and terms: ${names.join(', ')}.`);
    const lastTurn = chatCtx.recentTurns?.at(-1);
    if (lastTurn?.text) parts.push(`${lastTurn.speaker}: ${cleanSnippet(lastTurn.text, 220)}`);
    const draft = String(currentDraft || '').trim();
    if (draft) parts.push(cleanSnippet(draft.slice(-160), 160));
    const joined = parts.join(' ');
    return joined.length > 720 ? joined.slice(0, 720) : joined;
}

/** Converts spoken punctuation and lightweight RP commands at clear word boundaries. */
export function applySpokenCommands(input: string) {
    let text = String(input || '');
    if (!text.trim()) return '';
    // Multi-word commands first so shorter rules don't split them.
    text = text
        .replace(/\bnew paragraph\b/gi, '\n\n')
        .replace(/\bnew line\b/gi, '\n')
        .replace(/\bquestion mark\b/gi, '?')
        .replace(/\bexclamation (?:mark|point)\b/gi, '!')
        .replace(/\b(?:full stop|period)\b/gi, '.')
        .replace(/\bcomma\b/gi, ',')
        .replace(/\bsemicolon\b/gi, ';')
        .replace(/\bcolon\b/gi, ':')
        .replace(/\b(?:ellipsis|dot dot dot)\b/gi, '…')
        .replace(/\bopen quote\b\s*/gi, '"')
        .replace(/\s*\bclose quote\b/gi, '"')
        .replace(/\bstart action\b\s*/gi, '*')
        .replace(/\s*\bend action\b/gi, '*');
    // Tidy spacing around inserted punctuation (never inject a space before closing quotes or asterisks).
    text = text
        .replace(/[ \t]+([,.!?;:…])/g, '$1')
        .replace(/([,.!?;:…])(?=[A-Za-z0-9])/g, '$1 ')
        .replace(/[ \t]*\n[ \t]*/g, '\n')
        .replace(/\n{3,}/g, '\n\n');
    return text;
}

/**
 * Matches a spoken token (or pair of tokens joined together, e.g. "sara fina" → "Seraphina")
 * against the active chat's proper-noun lexicon using phonetic key + Levenshtein similarity.
 */
function bestLexiconMatch(rawWord: string, lexicon: ChatContext['lexicon']) {
    const clean = rawWord.replace(/^[^A-Za-z\u00C0-\u024F]+|[^A-Za-z\u00C0-\u024F]+$/g, '');
    if (clean.length < 3) return null;
    const low = clean.toLowerCase();
    if (COMMON_WORDS.has(low)) return null;
    const key = phoneticKey(clean);
    let best: string | null = null;
    let bestScore = 0;

    for (const entry of lexicon) {
        if (entry.words > 1) continue;
        // Exact case-insensitive match: fix capitalization only.
        if (entry.lower === low) return entry.term;
        if (Math.abs(entry.lower.length - low.length) > 3) continue;
        const sim = similarity(low, entry.lower);
        const samePhonetic = key.length >= 3 && entry.key === key;
        const threshold = entry.priority >= 2 ? (samePhonetic ? 0.62 : 0.78) : (samePhonetic ? 0.72 : 0.85);
        const score = sim + (samePhonetic ? 0.14 : 0) + (entry.priority >= 2 ? 0.04 : 0);
        if (sim >= threshold && score > bestScore) {
            bestScore = score;
            best = entry.term;
        }
    }
    return best;
}

/**
 * Instant, zero-latency local context correction:
 * 1) Optional spoken punctuation/RP cues
 * 2) Character, persona, and lorebook name restoration (including split 2-word mishearings like "Sara fina")
 * 3) Clean capitalization and spacing
 */
export function applyLocalContextCorrection(transcript: string, chatCtx: ChatContext, options: { spokenCommands?: boolean; fixNames?: boolean } = {}) {
    let text = String(transcript || '').trim();
    if (!text) return '';
    if (options.spokenCommands !== false) text = applySpokenCommands(text);

    const lexicon = chatCtx?.lexicon || [];
    if (options.fixNames !== false && lexicon.length) {
        // Split into tokens preserving whitespace/newlines.
        const parts = text.split(/([ \t\n]+)/);
        const out: string[] = [];
        for (let i = 0; i < parts.length; i++) {
            const token = parts[i];
            if (!token || /^[ \t\n]+$/.test(token)) {
                out.push(token);
                continue;
            }
            // Check 2-word split mishearing first (e.g. "Sara fina" → "Seraphina").
            if (i + 2 < parts.length && parts[i + 1] === ' ') {
                const nextToken = parts[i + 2];
                const lead = token.match(/^([^A-Za-z\u00C0-\u024F]*)/)![1];
                const trail = nextToken.match(/([^A-Za-z\u00C0-\u024F]*)$/)![1];
                const leftCore = token.slice(lead.length);
                const rightCore = nextToken.slice(0, nextToken.length - trail.length);
                if (/^[A-Za-z\u00C0-\u024F]{2,}$/.test(leftCore) && /^[A-Za-z\u00C0-\u024F]{2,}$/.test(rightCore)) {
                    const combined = leftCore + rightCore;
                    const pairMatch = bestLexiconMatch(combined, lexicon);
                    if (pairMatch && pairMatch.length >= 5) {
                        out.push(`${lead}${pairMatch}${trail}`);
                        i += 2;
                        continue;
                    }
                }
            }
            // Single-word match preserving leading/trailing punctuation and possessive 's.
            const m = token.match(/^([^A-Za-z\u00C0-\u024F]*)([A-Za-z\u00C0-\u024F]+)('s|’s)?([^A-Za-z\u00C0-\u024F]*)$/);
            if (m) {
                const [, lead, core, poss = '', trail] = m;
                const matched = bestLexiconMatch(core, lexicon);
                if (matched) {
                    out.push(`${lead}${matched}${poss}${trail}`);
                    continue;
                }
            }
            out.push(token);
        }
        text = out.join('');
    }

    // Capitalize standalone "i" and sentence starts cleanly.
    text = text
        .replace(/\bi(?=(?:['’](?:m|ve|ll|d))?\b)/g, 'I')
        .replace(/(^|[.!?…]\s+|\n+)([a-z])/g, (_, pre, ch) => `${pre}${ch.toUpperCase()}`);

    return text.replace(/[ \t]{2,}/g, ' ').trim();
}

/** Strips reasoning blocks, code fences, and chatty preambles from an AI-polished transcript. */
function cleanPolishedOutput(raw: unknown) {
    let text = String(raw || '')
        .replace(/<(think|thinking|reasoning|thought)[^>]*>[\s\S]*?<\/\1>/gi, '')
        .replace(/^```[^\n]*\n?|\n?```$/g, '')
        .replace(/^(?:here(?:'s| is) the (?:cleaned|polished|corrected) (?:text|message|transcript)\s*:\s*)/i, '')
        .trim();
    // Unwrap accidental surrounding quotes only if the entire output was wrapped by the model.
    if (text.length >= 2 && text.startsWith('"') && text.endsWith('"') && text.indexOf('"', 1) === text.length - 1) {
        const inner = text.slice(1, -1).trim();
        if (inner) text = inner;
    }
    return text.trim();
}

/**
 * Uses SillyTavern's active AI connection (`generateRaw`) to context-polish a voice transcript:
 * fixes misheard names, homophones, punctuation and natural RP formatting using the active chat,
 * while strictly preserving the speaker's exact meaning and length.
 */
export async function polishTranscriptWithAI(rawText: string, chatCtx: ChatContext, currentDraft: string, context: SillyTavernContext | null | undefined) {
    const clean = String(rawText || '').trim();
    if (!clean) return '';
    if (typeof context?.generateRaw !== 'function') {
        throw new Error('AI polish requires an active SillyTavern connection.');
    }

    const lines: string[] = [];
    if (chatCtx.userName) lines.push(`Speaker (user persona): ${chatCtx.userName}`);
    if (chatCtx.charNames?.length) lines.push(`Character(s): ${chatCtx.charNames.join(', ')}`);
    if (chatCtx.loreTerms?.length) lines.push(`Key lore/world terms: ${chatCtx.loreTerms.slice(0, 14).join(', ')}`);
    if (chatCtx.recentTurns?.length) {
        lines.push('Recent chat:');
        for (const turn of chatCtx.recentTurns.slice(-5)) {
            lines.push(`- ${turn.speaker}: ${turn.text}`);
        }
    }
    const prior = String(currentDraft || '').trim();
    if (prior) lines.push(`Existing draft before this dictation: ${cleanSnippet(prior.slice(-240), 240)}`);

    const systemPrompt = [
        'You are a precise speech-to-text transcript editor for a roleplay chat.',
        'Your ONLY job is to clean the spoken transcript using the chat context:',
        '1. Fix misheard character names, persona names, lorebook terms, and homophones.',
        '2. Fix punctuation, capitalization, and obvious speech-recognition errors.',
        chatCtx.usesAsterisks
            ? '3. If the speaker clearly describes an action alongside dialogue, format actions in *asterisks* and speech in "quotes" to match the chat.'
            : '3. Keep formatting clean and natural to match the chat.',
        '4. Preserve the speaker\'s EXACT meaning, tone, language, and length. Never add new plot beats, extra sentences, commentary, or preambles.',
        '5. Output ONLY the cleaned message text.',
    ].join('\n');

    const prompt = `${lines.join('\n')}\n\nSpoken transcript to clean:\n${clean}\n\nCleaned message:`;
    const result = await context.generateRaw({
        prompt,
        systemPrompt,
        quietToLoud: false,
    });
    const polished = cleanPolishedOutput(result);
    if (!polished) return clean;
    // Guard against runaway hallucinations (e.g. a small model writing a whole story instead of cleaning).
    if (polished.length > Math.max(400, clean.length * 3.2)) return clean;
    return polished;
}
