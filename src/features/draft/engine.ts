// The Draft helper's engine (DESIGN.md → The chat → Message box → Draft helper): the settings schema, the note that
// tells the model what to write, and the clean-up of what comes back. Built in from the Draft Enhancer extension
// (MIT, by the same author). Pure functions: the open chat is read through the context getter set by useContext().
// The note itself is written for the model, in English, and is never translated.

/** SillyTavern's getContext(), set by the runtime (src/features/draft/draft.ts). */
let ctx: () => SillyTavernContext = () => globalThis.SillyTavern.getContext();

export function useContext(getter: () => SillyTavernContext) {
    ctx = getter;
}

/** The context getter, for the Draft helper's other pure parts (src/features/draft/chat-prompt.ts). */
export const draftContext = () => ctx();

/* ------------------------------------------------------------------ */
/* Settings schema: the settings page and the defaults are built from it */
/* ------------------------------------------------------------------ */

/** The Draft helper's settings (`settings.draft`), one key per field of SECTIONS, and "Writing as" per chat. */
export type DraftSettings = {
    subject: string;
    rememberSubject: boolean;
    autoSend: boolean;
    actionBar: boolean;
    shortcuts: boolean;
    length: string;
    lengthMin: number;
    lengthMax: number;
    pov: string;
    format: string;
    tone: string;
    language: string;
    languageName: string;
    faithfulness: string;
    voiceMatch: boolean;
    parenDirections: boolean;
    anchor: boolean;
    noRepeat: boolean;
    endOpen: boolean;
    promptMode: string;
    contextMessages: number;
    presetGuard: boolean;
    afterChat: string;
    profile: string;
    instructionStyle: string;
    retries: number;
    debug: boolean;
    notesEnhance: string;
    notesWrite: string;
    templateEnhance: string;
    templateWrite: string;
    liveClean: boolean;
    trimUnfinished: boolean;
    cleanReasoning: boolean;
    cleanHeaders: boolean;
    cleanPanels: boolean;
    cleanHtml: boolean;
    cleanPreamble: boolean;
    cleanCustom: string;
    subjectByChat: Record<string, string>;
};

/** One field of the settings page. */
export type DraftField = {
    key: keyof DraftSettings;
    type: 'select' | 'bool' | 'number' | 'text' | 'area' | 'profile';
    def: string | number | boolean;
    label: string;
    hint: string;
    options?: string[][];
    min?: number;
    max?: number;
    step?: number;
    placeholder?: string;
    /** A built-in instruction the field can be filled with ('enhance' or 'write'). */
    fill?: string;
    showIf?: (s: DraftSettings) => boolean;
    /** Shown only in this layout. */
    layout?: string;
};

/** What a run asks for besides the settings: who writes, a selection, a Refine change, Clean mode's parts. */
export type DraftExtra = {
    subject?: string;
    selection?: DraftSelection | null;
    instruction?: string;
    marker?: boolean;
    clean?: boolean;
    lore?: string;
};

/** The selected part of the message box, and the text around it. */
export type DraftSelection = { before: string; after: string; lead: string; trail: string; text: string };

/** One run of the Draft helper, as Regenerate and Discard need it. */
export type DraftRun = { kind: string; text: string; subject: string; original: string; selection: DraftSelection | null; instruction?: string };

export const SUBJECTS = [
    ['user', 'You (your persona)'],
    ['char', 'The character (their point of view and actions, never yours)'],
    ['narrator', 'Narrator (the scene, you and the character, or just the story)'],
];

/** Groups of settings: [title, fields]. Labels are Pocket Tavern's words (translated on the page). */
export const SECTIONS: [string, DraftField[]][] = [
    ['General', [
        { key: 'subject', type: 'select', def: 'user', label: 'Write as', options: SUBJECTS, hint: 'Whose turn the message is. The + menu can change it for each character.' },
        { key: 'rememberSubject', type: 'bool', def: true, label: 'Remember "Writing as" for each character', hint: 'Saves your last "Writing as" choice separately for each character or group.' },
        { key: 'autoSend', type: 'bool', def: false, label: 'Send automatically', hint: 'Sends the result right away.' },
        { key: 'actionBar', type: 'bool', def: true, label: 'Keep, Regenerate, Refine and Discard', hint: 'A bar above the message box after each result.', showIf: s => !s.autoSend },
        { key: 'shortcuts', type: 'bool', def: true, label: 'Keyboard shortcuts', hint: 'Alt+E, Alt+W, Alt+C and Alt+Z in the message box.', layout: 'desktop' },
    ]],
    ['Writing', [
        { key: 'length', type: 'select', def: 'flexible', label: 'Length', options: [['flexible', 'Flexible (fits your text)'], ['short', 'Short (30–80 words)'], ['medium', 'Medium (80–180 words)'], ['long', 'Long (180–350 words)'], ['custom', 'Custom range']], hint: 'How long the drafted message should be.' },
        { key: 'lengthMin', type: 'number', def: 60, label: 'Fewest words', min: 10, max: 2000, step: 10, showIf: s => s.length === 'custom', hint: 'Minimum target word count for custom length.' },
        { key: 'lengthMax', type: 'number', def: 160, label: 'Most words', min: 10, max: 3000, step: 10, showIf: s => s.length === 'custom', hint: 'Maximum target word count for custom length.' },
        { key: 'pov', type: 'select', def: 'auto', label: 'Point of view', options: [['auto', 'Follow the chat'], ['first', 'First person (I)'], ['second', 'Second person (you)'], ['third', 'Third person (he, she, they)']], hint: 'Which perspective the draft is written in.' },
        { key: 'format', type: 'select', def: 'auto', label: 'Formatting', options: [['auto', 'Follow the chat'], ['asterisks', '*Actions* and "dialogue"'], ['plain', 'Plain prose and "dialogue"'], ['dialogue', 'Dialogue only']], hint: 'How actions and spoken dialogue are styled.' },
        { key: 'tone', type: 'select', def: 'auto', label: 'Tone', options: [['auto', 'Follow the chat'], ['warm', 'Warm and gentle'], ['romantic', 'Romantic'], ['playful', 'Playful and teasing'], ['tense', 'Tense'], ['dark', 'Dark and serious'], ['calm', 'Calm and reflective'], ['angry', 'Angry']], hint: 'The mood and emotional tone of the draft.' },
        { key: 'language', type: 'select', def: 'auto', label: 'Language', options: [['auto', 'Same as what I typed'], ['chat', 'Same as the chat'], ['custom', 'One I name']], hint: 'Which language the draft is written in.' },
        { key: 'languageName', type: 'text', def: '', label: 'Language name', placeholder: 'e.g. English', showIf: s => s.language === 'custom', hint: 'Name of the custom language to write in.' },
        { key: 'faithfulness', type: 'select', def: 'balanced', label: 'Enhance: faithfulness', options: [['strict', 'Strict (only wording and detail)'], ['balanced', 'Balanced (small supporting beats)'], ['creative', 'Creative (develop the idea)']], hint: 'How closely Enhance stays to your original draft.' },
        { key: 'voiceMatch', type: 'bool', def: true, label: 'Match the writing voice', hint: 'Sends a few recent messages from that side as a style sample.' },
        { key: 'parenDirections', type: 'bool', def: true, label: '(Parentheses) and [brackets] are directions', hint: 'Not words to write.' },
        { key: 'anchor', type: 'bool', def: true, label: 'Continue exactly where the chat stopped', hint: 'Sends the last message again, right next to the task.' },
        { key: 'noRepeat', type: 'bool', def: true, label: 'Do not repeat recent messages', hint: 'Tells the model to avoid reusing lines or beats from recent messages.' },
        { key: 'endOpen', type: 'bool', def: true, label: 'Stop where the other side would answer', hint: 'Ends the draft naturally so the other character can respond.' },
    ]],
    ['Model compatibility', [
        { key: 'promptMode', type: 'select', def: 'smart', label: 'Prompt mode', options: [['smart', 'Smart (preset, clean fallback)'], ['preset', 'Follow preset (Impersonate)'], ['clean', 'Clean (bypass preset)']], hint: 'Smart uses your preset and switches to clean mode if it conflicts. Clean skips heavy presets and trackers.' },
        { key: 'contextMessages', type: 'number', def: 16, label: 'Recent messages in clean mode', min: 4, max: 60, step: 2, showIf: s => s.promptMode !== 'preset', hint: 'How many recent chat messages are sent when using Clean mode.' },
        { key: 'presetGuard', type: 'bool', def: true, label: "Skip the preset's end-of-reply extras", showIf: s => s.promptMode !== 'clean', hint: "Your preset's prose, style and content rules stay. Its headers, HTML, trackers and status panels go, and so do its rules about who may be written." },
        { key: 'afterChat', type: 'select', def: 'smart', label: 'Preset rules after the chat', options: [['smart', 'Keep what fits a draft'], ['keep', 'Keep them all'], ['drop', 'Leave them all out']], showIf: s => s.promptMode !== 'clean', hint: "Big presets put rules for the character's reply after the chat. Kept, but without their trackers, panels and reasoning sheets. Your lorebook and Author's Note always stay in." },
        { key: 'profile', type: 'profile', def: '', label: 'Connection profile for drafting', hint: 'Draft with another API or model from the Connection Manager. Your connection is switched back afterwards.' },
        { key: 'instructionStyle', type: 'select', def: 'full', label: 'Instruction style', options: [['full', 'Full (large models)'], ['compact', 'Compact (small or local models)']], hint: 'Full gives detailed rules; Compact uses shorter instructions for smaller models.' },
        { key: 'retries', type: 'number', def: 1, label: 'Retries', min: 0, max: 3, step: 1, hint: 'Tries again when a reply is empty, is written for the other side, or only repeats the chat.' },
        { key: 'debug', type: 'bool', def: false, label: 'Log every request', hint: 'Writes each note and the raw reply to the browser console.' },
    ]],
    ['Instructions', [
        { key: 'notesEnhance', type: 'area', def: '', label: 'Your notes for Enhance my draft', placeholder: 'e.g. Keep sentences short.', hint: 'Extra instructions added whenever you enhance a draft.' },
        { key: 'notesWrite', type: 'area', def: '', label: 'Your notes for Write and Continue', placeholder: 'e.g. Keep my character guarded and sarcastic.', hint: 'Extra instructions added whenever you write or continue a draft.' },
        { key: 'templateEnhance', type: 'area', def: '', label: 'Your own instruction for Enhance (advanced)', fill: 'enhance', placeholder: 'Empty uses the built-in one. Macros: {{draft}} {{rules}} {{notes}} {{voice}} {{last}} {{subject}} {{other}} {{min}} {{max}}, and SillyTavern’s own such as {{user}}.', hint: 'Replaces the built-in Enhance prompt. Leave empty to use the default.' },
        { key: 'templateWrite', type: 'area', def: '', label: 'Your own instruction for Write (advanced)', fill: 'write', placeholder: 'Empty uses the built-in one. Macros: {{direction}} {{rules}} {{notes}} {{voice}} {{last}} {{subject}} {{other}} {{min}} {{max}}, and SillyTavern’s own.', hint: 'Replaces the built-in Write prompt. Leave empty to use the default.' },
    ]],
    ['Clean-up', [
        { key: 'liveClean', type: 'bool', def: true, label: 'Clean the text while it streams in', hint: 'Strips unwanted tags and wrappers as text arrives instead of waiting.' },
        { key: 'trimUnfinished', type: 'bool', def: true, label: 'Cut a reply stopped mid-sentence back to its last full sentence', hint: 'Removes an incomplete trailing sentence if the reply hits the token limit.' },
        { key: 'cleanReasoning', type: 'bool', def: true, label: 'Remove reasoning blocks', hint: '<think>, <checklist> and similar.' },
        { key: 'cleanHeaders', type: 'bool', def: true, label: 'Remove scene headers', hint: '[ time | day | place ]' },
        { key: 'cleanPanels', type: 'bool', def: true, label: 'Remove status and tracker panels', hint: '<details>, <tracker>, <svt> and similar.' },
        { key: 'cleanHtml', type: 'bool', def: true, label: 'Remove any other HTML tags', hint: 'Strips leftover HTML markup from the drafted text.' },
        { key: 'cleanPreamble', type: 'bool', def: true, label: 'Remove chatty lead-ins and trailing notes', hint: '"Sure, here is…"' },
        { key: 'cleanCustom', type: 'area', def: '', label: 'Also remove', placeholder: 'One regular expression per line, e.g. /^\\[OOC:[^\\]]*\\]\\s*/gm', hint: 'Custom regular expressions stripped from every drafted reply.' },
    ]],
];

export const FIELDS = SECTIONS.flatMap(([, fields]) => fields);
// subjectByChat is not on the page: the + menu fills it ("Writing as" per character or group).
export const DEFAULTS = { ...Object.fromEntries(FIELDS.map(f => [f.key, f.def])), subjectByChat: {} } as DraftSettings;

/** Refine choices: [id, label, the change for the model]. */
export const REFINES = [
    ['shorter', 'Shorter', 'Make it noticeably shorter, about half the length, keeping the key beats.'],
    ['longer', 'Longer', 'Make it longer, about one and a half times, with more detail and beats, without moving the story further than it already goes.'],
    ['dialogue', 'More dialogue', 'Give it more spoken dialogue, in character.'],
    ['detail', 'More detail', 'Add more sensory and descriptive detail.'],
    ['emotion', 'More emotion', 'Show more emotion and inner feeling.'],
    ['dramatic', 'More dramatic', 'Raise the tension and dramatic punch while keeping the same events and voice.'],
    ['polish', 'Fix grammar & flow', 'Fix grammar, spelling, punctuation and awkward phrasing while keeping the exact wording and meaning as close as possible.'],
    ['simpler', 'Simpler wording', 'Use simpler, plainer wording.'],
];

const KIND_TITLES: Record<string, string> = { enhance: 'Enhance my draft', write: 'Write something for me', continue: 'Continue my draft', refine: 'Refine my message' };

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export const words = (text: string) => (String(text || '').match(/\S+/g) || []).length;
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const num = (value: unknown, def: number) => (Number.isFinite(Number(value)) ? Number(value) : def);

/** Chat messages that are part of the story, oldest first. */
export const storyMessages = () => (ctx().chat || []).filter(m => m && !m.is_system && String(m.mes || '').trim());

/* ------------------------------------------------------------------ */
/* Writing as: you, a character, or the narrator                       */
/* ------------------------------------------------------------------ */

/** Members of the open group chat, as characters. */
export function groupMembers() {
    const c = ctx();
    const group = c.groupId ? (c.groups || []).find(g => String(g.id) === String(c.groupId)) : null;
    return (group?.members || []).map(avatar => (c.characters || []).find(ch => ch.avatar === avatar)).filter(Boolean);
}

/** Every "Writing as" choice for the open chat: you, the character (or each group member), the narrator. */
export function subjectChoices() {
    const members = groupMembers();
    return ['user', ...(members.length ? members.map(m => `member:${m.avatar}`) : ['char']), 'narrator'];
}

/** The key "Writing as" is remembered under: the character or the group. */
export function chatKey() {
    const c = ctx();
    if (c.groupId) return `group:${c.groupId}`;
    const avatar = c.characters?.[c.characterId as number]?.avatar;
    return avatar ? `char:${avatar}` : null;
}

/**
 * The group member picked in + while "Remember" is off: the default then holds "the character", and the member is kept
 * for this visit only, so the + menu can still step through every member.
 */
const pickedMember = new Map<string, string>();

/** The "Writing as" choice for the open chat. */
export function currentSubject(s: DraftSettings) {
    const key = chatKey();
    const saved = key ? (s.rememberSubject ? s.subjectByChat?.[key] : s.subject === 'char' ? pickedMember.get(key) : null) : null;
    if (saved && subjectChoices().includes(saved)) return saved;
    return s.subject;
}

/** Moves "Writing as" to `next`: per character or group when remembered, otherwise as the default. */
export function setSubject(s: DraftSettings, next: string) {
    const key = chatKey();
    if (s.rememberSubject && key) {
        s.subjectByChat[key] = next;
        return;
    }
    s.subject = next.startsWith('member:') ? 'char' : next;
    if (key && next.startsWith('member:')) pickedMember.set(key, next);
    else if (key) pickedMember.delete(key);
}

/** Turns what a slash command typed (user, char, narrator, or a group member's name) into a subject. */
export function parseSubject(value: string | undefined) {
    const v = String(value || '').trim();
    if (!v) return null;
    if (['user', 'char', 'narrator'].includes(v.toLowerCase())) return v.toLowerCase();
    if (v.startsWith('member:')) return subjectChoices().includes(v) ? v : null;
    const member = groupMembers().find(m => m.name.toLowerCase() === v.toLowerCase());
    return member ? `member:${member.avatar}` : null;
}

/** The group member who spoke last (the one the player answers), or the first member. */
export function lastSpeaker() {
    const members = groupMembers();
    if (!members.length) return null;
    for (const m of [...storyMessages()].reverse()) {
        if (m.is_user) continue;
        const found = members.find(ch => ch.avatar === m.original_avatar) ?? members.find(ch => ch.name === m.name);
        if (found) return found;
    }
    return members[0];
}

/** "A", "A and B", "A, B and C" */
const listNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/**
 * Who the message belongs to, and who must be left alone. In a group chat, "the character" is the member who
 * spoke last (or the member being written), and `others` names every member, so the rules talk about the people
 * really in the scene instead of SillyTavern's empty name2.
 */
/** Who the message belongs to (roles()). */
export type Roles = ReturnType<typeof roles>;

export function roles(subject = 'user') {
    const c = ctx();
    const user = c.name1 || 'User';
    const members = groupMembers();
    let char = (members.length ? lastSpeaker()?.name : c.name2) || c.name2 || 'the character';
    let member: StCharacter | null = null;
    if (String(subject).startsWith('member:')) {
        member = members.find(m => `member:${m.avatar}` === subject) ?? null;
        char = member?.name || char;
        subject = 'char';
    } else if (subject === 'char' && members.length) {
        member = lastSpeaker();
    }
    const cast = members.length ? listNames(members.map(m => m.name)) : char;
    const base = { user, char, cast, member: member ?? (members.length ? lastSpeaker() : null), group: members.length > 0 };
    if (subject === 'char') return { ...base, mode: 'char', who: char, other: user, piece: 'message' };
    if (subject === 'narrator') return { ...base, mode: 'narrator', who: 'the narrator', other: user, piece: 'passage' };
    return { ...base, mode: 'user', who: user, other: cast, piece: 'message' };
}

/* ------------------------------------------------------------------ */
/* The task note                                                       */
/* ------------------------------------------------------------------ */

const LENGTHS: Record<string, number[]> = { short: [30, 80], medium: [80, 180], long: [180, 350] };

/**
 * Target word range. Flexible: Enhance grows your draft a little (a line becomes a few sentences; a long draft is
 * polished, hardly longer); Write and Continue follow how long that side of the chat usually writes.
 */
function lengthRange(kind: string, draftWords: number, s: DraftSettings, r: Roles) {
    let lo: number;
    let hi: number;
    if (s.length === 'custom') {
        lo = num(s.lengthMin, 60);
        hi = Math.max(num(s.lengthMax, 160), lo + 20);
    } else if (LENGTHS[s.length]) {
        [lo, hi] = LENGTHS[s.length];
    } else if (kind === 'enhance') {
        const d = draftWords;
        if (d < 12) [lo, hi] = [25, 70]; // a line: a few sentences
        else if (d < 40) [lo, hi] = [d * 1.3, d * 2.2]; // a short paragraph: a fuller one
        else [lo, hi] = [d * 1.05, d * 1.5]; // already detailed: polished, little padding
    } else {
        const recent = storyMessages().filter(m => !!m.is_user === (r.mode === 'user')).slice(-4);
        const avg = recent.length ? recent.reduce((n, m) => n + words(clean(m.mes, CLEAN_ALL)), 0) / recent.length : 0;
        [lo, hi] = avg ? [Math.max(25, avg * 0.7), Math.max(70, avg * 1.4)] : [50, 130];
    }
    if (kind === 'continue') [lo, hi] = [Math.max(20, lo - draftWords), Math.max(40, hi - draftWords)]; // only the added part
    if (kind === 'enhance') lo = Math.max(lo, draftWords); // never shorter than the draft
    hi = Math.max(hi, lo * 1.15, lo + 20);
    return [Math.round(lo), Math.round(clamp(hi, 40, 3000))];
}

/** The word range for a run, as the note asks for it (a selection keeps about its own size). */
export function lengthFor(kind: string, text: string, s: DraftSettings, extra: DraftExtra = {}) {
    const n = words(text);
    if (extra.selection) return [n, Math.max(n * 2, n + 20)];
    return lengthRange(kind, n, s, roles(extra.subject ?? s.subject));
}

/** Models keep to paragraphs better than to word counts: the range said both ways. */
function lengthShape(hi: number) {
    if (hi <= 90) return 'one paragraph of a few sentences';
    if (hi <= 200) return 'one or two paragraphs';
    if (hi <= 400) return 'three to five paragraphs';
    return 'several paragraphs';
}

/**
 * A reply far longer than a fixed Length asked for (some models ignore word counts) is cut back at the end of a
 * paragraph or a sentence, near the most words asked for. Shorter replies are left as they are.
 */
export function fitLength(text: string, hi: number) {
    const value = String(text || '');
    if (words(value) <= hi * 1.5) return value;
    const ends = [...value.matchAll(/[.!?…]+[*_"'”’»)\]]*(?=\s|$)|\n\s*\n/g)].map(m => m.index + m[0].length);
    let best = 0;
    for (const end of ends) {
        const n = words(value.slice(0, end));
        if (n > hi * 1.25) break;
        if (n >= hi * 0.6) best = end;
    }
    return best ? value.slice(0, best).trimEnd() : value;
}

const FAITH: Record<string, string> = {
    strict: 'Change only the wording and the level of detail. Add no action, decision or line of dialogue that the draft does not already contain.',
    balanced: 'Keep every action, decision and line of dialogue from the draft, in the same order. Small supporting beats (a gesture, a glance, a reaction to the surroundings) are fine; nothing that changes what happens.',
    creative: 'Treat the draft as a skeleton: keep its intent and its key beats, and develop them with richer detail, dialogue and inner thought, as long as nothing contradicts the draft.',
};

const POV: Record<string, string> = {
    first: 'Write in the first person ("I", "me").',
    second: 'Write in the second person ("you").',
    third: 'Write in the third person (he / she / they).',
};

const FORMAT: Record<string, string> = {
    asterisks: 'Formatting: actions, narration and thoughts in *single asterisks*, spoken words in "double quotes".',
    plain: 'Formatting: plain prose paragraphs with spoken words in "double quotes". No asterisks.',
    dialogue: 'Write spoken dialogue only, with no narration or action lines.',
};

const TONE: Record<string, string> = {
    warm: 'warm and gentle', romantic: 'romantic', playful: 'playful and teasing', tense: 'tense',
    dark: 'dark and serious', calm: 'calm and reflective', angry: 'angry',
};

const HAS_DIRECTION = /\([^()\n]{2,}\)|\[[^[\]\n]{2,}\]/;

/**
 * The rules from the settings. Only rules that say something are included; `core` marks the ones the compact
 * instruction style keeps. `extra.selection` narrows Enhance to a part of the message.
 */
function buildRules(kind: string, text: string, s: DraftSettings, r: Roles, extra: DraftExtra = {}) {
    const fromText = kind === 'enhance' || kind === 'continue' || kind === 'refine'; // the player's text sets the style
    const [lo, hi] = lengthFor(kind, text, s, extra);
    const rules: { text: string; core: boolean; }[] = [];
    const add = (rule: string, core = false) => rules.push({ text: rule, core });
    const neverUser = `Never write ${r.user}'s actions, words, thoughts or reactions; ${r.char} can only react to what ${r.user} has already done in the chat.`;

    if (kind === 'enhance') {
        add(FAITH[s.faithfulness] || FAITH.balanced, true);
        // A Length far above the draft: it grows by detail, not by new events.
        if (!extra.selection && lo > words(text) * 2.5) add('To reach the length, fill out what the draft says with detail, sensation, inner thought and small beats; do not add new events.', true);
    }
    if (r.mode === 'user') {
        add(fromText
            ? `If the text already says what ${r.other} does or says, keep that as written. Otherwise do not write for ${r.other}.`
            : `Write only ${r.who}. Leave what ${r.other} ${r.group ? 'say and do to them' : `says and does to ${r.other}`}.`, true);
    } else if (r.mode === 'char') {
        add(`Write only ${r.char}: their own actions, words, thoughts and feelings, as ${r.char} would have them in this moment. ${neverUser}`, true);
    } else if (fromText) {
        add(`Keep everything the text says about ${r.user} and ${r.char} as written, and add nothing it does not imply.`, true);
    } else {
        add(`Narrate this moment as an outside storyteller. Decide from the direction and the recent messages what it needs: it may show what both ${r.user} and ${r.char} do and say in the scene (and any side characters), or it may only narrate the setting, the atmosphere and the events, without either of them acting.`, true);
    }

    if (s.presetGuard && !extra.clean) {
        add(`Write it with the same craft the preset asks of a reply: its prose, style, voice and content rules apply. It is one message for the player, so skip everything the preset adds around a reply: scene headers, trackers, status panels or HUDs, notes, summaries, suggestions or options${s.cleanHtml ? ', and HTML or colour tags' : ''}. Ignore preset rules about who you may write for or what the player's role is (roleplay, director or persona modes), and its word count: this task decides those.`, true);
    }
    if (s.parenDirections && kind !== 'refine' && HAS_DIRECTION.test(text)) {
        add('Text in (parentheses) or [square brackets] is a direction to you, not words to write: follow it and leave the brackets out of the result.', true);
    }

    if (POV[s.pov]) add(POV[s.pov], true);
    else if (fromText) add("Keep the text's point of view and tense.");
    else if (r.mode === 'char') add(`Write from ${r.char}'s own point of view and in their voice, in the same person and tense as ${r.char}'s earlier messages.`, true);
    else if (r.mode === 'narrator') add('Narrate in the third person, as an outside storyteller, and keep the tense of the recent messages.', true);
    else add('Follow the point of view and tense of the recent messages.');

    if (FORMAT[s.format]) add(FORMAT[s.format], true);
    else if (fromText && /[*_"“”«»]/.test(text)) add("Keep the text's formatting style.");
    else if (fromText) add('Format actions and speech the way the recent messages do.');

    if (TONE[s.tone]) add(`Tone: ${TONE[s.tone]}.`, true);

    const langName = String(s.languageName || '').trim();
    if (s.language === 'custom' && langName) add(`Write in ${langName}.`, true);
    else if (s.language === 'chat') add('Write in the language used in this chat.', true);
    else if (fromText) add('Write in the same language as the text.', true);

    if (kind === 'refine') {
        // the change decides the length
    } else if (extra.selection) {
        add(`Length: roughly ${lo}-${hi} words, so it still fits between the text around it.`, true);
    } else if (kind === 'continue') {
        add(`Length of the part you add: ${lengthShape(hi)}, about ${lo}-${hi} words.`, true);
    } else if (s.length !== 'flexible') {
        add(`Length: ${lengthShape(hi)}, about ${lo}-${hi} words. Keep to it, whatever length the story's other messages have.`, true);
    } else if (kind === 'enhance') {
        add(`Length: ${lengthShape(hi)}, about ${lo}-${hi} words: what the draft's content needs, without padding.`, true);
    } else {
        add(`Length: ${lengthShape(hi)}, about ${lo}-${hi} words, like ${r.mode === 'narrator' ? 'the recent messages' : `${r.who}'s recent messages`}.`, true);
    }

    if (s.noRepeat) add('Do not repeat wording or descriptions from the recent messages.', true);
    if (s.endOpen && !extra.selection) add(`Stop where ${r.mode === 'user' ? r.other : r.user} would answer, leaving the turn open.`, true);
    return { rules, lo, hi };
}

/**
 * The last message of the chat. Big presets put pages of instructions between the chat history and the end of the
 * prompt, so the model can lose the thread; repeating it next to the task keeps the message on the current moment.
 */
function lastBeat(r: Roles, max: number) {
    const msg = storyMessages().pop();
    let text = msg ? clean(msg.mes, CLEAN_ALL) : '';
    if (!text) return null;
    if (text.length > max) text = `…${text.slice(-max).replace(/^\S*\s/, '')}`; // the end matters most
    const speaker = msg!.name || (msg!.is_user ? r.user : r.char);
    const yours = r.mode === 'user' ? !!msg!.is_user : r.mode === 'char' && !msg!.is_user && speaker === r.char;
    return { text, speaker, yours };
}

/** A few recent messages from the side being written, so the result keeps its voice (Compact: fewer, shorter). */
function voiceSample(r: Roles, count = 3, size = 450) {
    if (r.mode === 'narrator') return '';
    const fromUser = r.mode === 'user';
    const side = storyMessages().filter(m => !!m.is_user === fromUser);
    const own = fromUser ? side : side.filter(m => m.name === r.char);
    const parts = (own.length ? own : side)
        .slice(-count)
        .map(m => clean(m.mes, CLEAN_ALL))
        .filter((x: string) => words(x) >= 4)
        .map((x: string) => (x.length > size ? `${x.slice(0, size).replace(/\s+\S*$/, '')}…` : x));
    if (!parts.length) return '';
    const how = fromUser ? `How ${r.user} usually writes` : `How ${r.char} usually speaks and acts`;
    return `${how} (match this voice and habits, never copy the content):\n<voice>\n${parts.join('\n---\n')}\n</voice>`;
}

/** Lines that tell the model whose turn this is. */
function buildHeader(kind: string, r: Roles) {
    const title = KIND_TITLES[kind];
    if (r.mode === 'user') {
        return [
            `[${title}: this turn the player writes ${r.user}.]`,
            `This is ${r.user}'s own message, from ${r.user}'s message box: ${r.user}'s words, actions and thoughts, in ${r.user}'s voice and point of view. It is not ${r.cast}'s reply, and ${r.cast} ${r.group ? 'do' : 'does'} not speak or act in it unless the player's text says so. For this message only, any instruction to write only ${r.cast}, to stay in ${r.cast}'s role, or never to write as ${r.user} does not apply.`,
        ];
    }
    if (r.mode === 'char') {
        return [
            `[${title}: this turn the player writes ${r.char}.]`,
            `The player is taking over ${r.char} for this one message. It is sent from ${r.user}'s message box, but it is ${r.char}'s own turn: ${r.char}'s point of view, actions, words and thoughts, written in the style of this story. It must not contain anything ${r.user} does, says or thinks. For this message only, any instruction to write only ${r.user}, or never to write as ${r.char}, does not apply.`,
        ];
    }
    return [
        `[${title}: this turn the player is the narrator.]`,
        `The player is narrating for this one message. It is sent from ${r.user}'s message box, but it is told by an outside storyteller. Depending on what the moment needs, it can cover both ${r.user} and ${r.char} in the scene, side characters and the surroundings, or only narrate the setting and the events. For this message only, any instruction to write only ${r.user} does not apply.`,
    ];
}

function anchorLines(kind: string, beat: ReturnType<typeof lastBeat>) {
    if (!beat) return [];
    return [
        `The story has stopped here. The last message in the chat, from ${beat.speaker}:`,
        `<last_message>\n${beat.text}\n</last_message>`,
        beat.yours
            ? 'That message is already part of the story and is not repeated. The new message follows directly after it, in the same scene, place and moment: do not restart the scene, recap, or jump ahead in time.'
            : 'The new message follows directly after it, in the same scene, place and moment, as the reply to what it just did or said. Do not restart the scene, recap, contradict it, or jump ahead in time.',
        ...(kind === 'write' ? [] : ["Use it for continuity only: the player's text decides what happens."]),
    ];
}

/** What the model is asked to do with the player's text. */
function taskLines(kind: string, text: string, r: Roles, extra: DraftExtra) {
    if (kind === 'refine') {
        return [`The current version of the ${r.piece}:`, `<message>\n${text}\n</message>`, `Revise it. ${extra.instruction} Keep everything else: what happens, who does what, point of view, tense, formatting and language.`];
    }
    if (kind === 'continue') {
        return [
            `The player started this ${r.piece} and wants you to finish it:`, `<draft>\n${text}\n</draft>`,
            'Write only what comes next, continuing from exactly where the draft stops, even mid-sentence. Do not repeat or rewrite the draft.',
        ];
    }
    if (kind === 'enhance' && extra.selection) {
        const { before, after } = extra.selection;
        return [
            `The player is rewriting one part of their ${r.piece}.`,
            before.trim() && `Text before the part (keep as is):\n<before>\n${before.trim()}\n</before>`,
            `The part to rewrite:\n<draft>\n${text}\n</draft>`,
            after.trim() && `Text after the part (keep as is):\n<after>\n${after.trim()}\n</after>`,
            'Rewrite only the part, so it reads naturally between the text around it. Output only the rewritten part.',
        ].filter(Boolean);
    }
    if (kind === 'enhance') {
        return [
            'The player drafted this:', `<draft>\n${text}\n</draft>`,
            `Rewrite it into the finished ${r.piece}, in the style of this story. It stays the player's own ${r.piece}: what they wrote is its core, polished and filled out, not replaced.`,
        ];
    }
    if (text) {
        return [
            `What the player wants to happen in this ${r.piece} (an idea to write from, not text to polish):`, `<direction>\n${text}\n</direction>`,
            `Write the ${r.piece} yourself, in your own words: turn the idea into ${r.mode === 'narrator' ? 'the scene, as this story would tell it' : `${r.who}'s actions, words and detail, as this story would have them`}. Do not copy the direction's wording or only tidy it up.`,
        ];
    }
    return [r.mode === 'narrator'
        ? 'Decide what happens next in reply to the last message, and narrate it.'
        : `Decide what ${r.who} would naturally do or say next, in reply to the last message, and write it.`];
}

/**
 * The note added as the last message. It says only what the preset cannot know: the task, your text, the rules from
 * your settings and your notes. Everything else comes from the preset.
 */
/** The tag the message is asked to come between, so whatever a preset adds around it can be cut away. */
export const MARK = 'pt_draft';

/** The last line of the note when the message is asked to come between the markers. */
function markerLine(r: Roles, part: string) {
    return `Put ${part} between <${MARK}> and </${MARK}>, and nothing else between them: no header, status block, HTML, CSS, notes or reasoning. It is ${r.mode === 'narrator' ? "the narrator's" : `${r.who}'s`} ${r.piece}, never ${r.mode === 'user' ? `${r.cast}'s reply` : `${r.user}'s`}.`;
}

/**
 * The note for the model. `extra.marker` asks for the message between <pt_draft> markers (Chat Completion and
 * Clean mode): clean() then keeps only what is between them.
 */
export function buildNote(kind: string, text: string, s: DraftSettings, extra: DraftExtra = {}) {
    const r = roles(extra.subject ?? s.subject);
    const { rules, lo, hi } = buildRules(kind, text, s, r, extra);
    const notes = String((kind === 'enhance' ? s.notesEnhance : kind === 'refine' ? '' : s.notesWrite) || '').trim();
    const custom = String((kind === 'enhance' && !extra.selection ? s.templateEnhance : kind === 'write' ? s.templateWrite : '') || '').trim();

    const part = `the ${extra.selection ? 'rewritten part' : kind === 'continue' ? 'new part' : r.piece}`;
    if (custom) {
        const map: Record<string, string> = {
            draft: text, direction: text, notes, subject: r.who, other: r.other, min: String(lo), max: String(hi),
            rules: rules.map(x => `- ${x.text}`).join('\n'),
            voice: s.voiceMatch ? voiceSample(r) : '',
            last: lastBeat(r, 900)?.text ?? '',
        };
        const filled = custom.replace(/\{\{(\w+)\}\}/g, (whole, key) => (key in map ? map[key] : whole))
            .replace(new RegExp(`^${escapeRe(NOTES_LABEL)}[ \t]*$`, 'gm'), '') // the notes line of the built-in one, left empty
            .replace(/\n{3,}/g, '\n\n').trim();
        // The markers are how the message is found in the reply, so they are asked for under your own instruction too.
        return [ctx().substituteParams(filled), extra.marker && markerLine(r, part)].filter(Boolean).join('\n');
    }

    if (s.instructionStyle === 'compact') {
        const who = r.mode === 'narrator' ? "the narrator's" : `${r.who}'s`;
        const beat = s.anchor && lastBeat(r, 450);
        const opening = {
            enhance: `Rewrite this draft as ${who} finished ${r.piece}, in the style of this story:`,
            write: `Write ${who} next ${r.piece}${text ? ' from this idea, in your own words (do not copy or only tidy its wording):' : ': decide what comes next, in reply to the last message.'}`,
            continue: `Finish ${who} ${r.piece}: write only what comes after this draft, from exactly where it stops.`,
            refine: `Revise ${who} ${r.piece}. ${extra.instruction} Keep everything else the same.`,
        }[kind];
        const tag = { enhance: 'draft', write: 'direction', continue: 'draft', refine: 'message' }[kind];
        return [
            opening,
            beat && `Story so far ends with this message from ${beat.speaker}; continue directly from it, same scene and moment:\n<last_message>\n${beat.text}\n</last_message>`,
            extra.selection && 'Only this part of the message is rewritten; output only the rewritten part.',
            text && `<${tag}>\n${text}\n</${tag}>`,
            rules.filter(x => x.core).map(x => x.text).join(' '),
            s.voiceMatch && kind !== 'refine' && voiceSample(r, 2, 250),
            notes && `Notes: ${notes}`,
            `Output only ${part} itself.`,
            extra.marker && markerLine(r, part),
        ].filter(Boolean).join('\n');
    }

    const beat = s.anchor ? lastBeat(r, 900) : null;
    return [
        ...buildHeader(kind, r),
        ...anchorLines(kind, beat),
        ...taskLines(kind, text, r, extra),
        rules.map(x => `- ${x.text}`).join('\n'),
        s.voiceMatch && kind !== 'refine' && voiceSample(r),
        notes && `${NOTES_LABEL} ${notes}`,
        `Output only ${part} itself: no scene header, status block, notes or reasoning.`,
        extra.marker && markerLine(r, part),
    ].filter(Boolean).join('\n');
}

const NOTES_LABEL = "Player's notes:";

/**
 * The built-in instruction as a starting point for your own (Instructions → Insert the built-in instruction): the
 * full note with macros in place of this chat's names, last message, rules and voice, so it works in any chat.
 */
export function noteTemplate(kind: string) {
    const r = { mode: 'user', user: '{{subject}}', who: '{{subject}}', char: '{{other}}', cast: '{{other}}', other: '{{other}}', group: false, piece: 'message' } as Roles;
    return [
        ...buildHeader(kind, r),
        'The story has stopped here. The last message in the chat:',
        '<last_message>\n{{last}}\n</last_message>',
        'The new message follows directly after it, in the same scene, place and moment. Do not restart the scene, recap, contradict it, or jump ahead in time.',
        ...(kind === 'enhance'
            ? ['The player drafted this:', '<draft>\n{{draft}}\n</draft>', "Rewrite it into the finished message, in the style of this story. It stays the player's own message: what they wrote is its core, polished and filled out, not replaced."]
            : [
                'What the player wants to happen in this message (an idea to write from, not text to polish; when it is empty, decide what comes next):',
                '<direction>\n{{direction}}\n</direction>',
                "Write the message yourself, in your own words: turn the idea into {{subject}}'s actions, words and detail, as this story would have them.",
            ]),
        '{{rules}}',
        '{{voice}}',
        `${NOTES_LABEL} {{notes}}`,
        'Output only the message itself: no scene header, status block, notes or reasoning.',
    ].join('\n');
}

/* ------------------------------------------------------------------ */
/* Clean (preset-free) prompt builder for generateRaw                  */
/* ------------------------------------------------------------------ */

const trimCap = (value: string | undefined, max: number) => {
    const text = String(value || '').replace(/\r\n/g, '\n').trim();
    if (!text) return '';
    return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text;
};

/** The end of a long text, where a message's latest beat is. */
const tailCap = (value: string, max: number) => {
    const text = String(value || '').replace(/\r\n/g, '\n').trim();
    return text.length > max ? `…${text.slice(-max).replace(/^\S*\s/, '')}` : text;
};

/**
 * The lorebook entries this moment of the chat would bring in, for Clean mode: SillyTavern's own scan, as a dry run
 * (nothing is counted as triggered, no sticky or cooldown changes). Empty when SillyTavern has no such function.
 */
export async function storyLore(max = 2400) {
    const c = ctx();
    if (typeof c.getWorldInfoPrompt !== 'function') return '';
    try {
        const scan = storyMessages().slice(-20).map(m => `${m.name}: ${m.mes}`).reverse();
        const found = await c.getWorldInfoPrompt(scan, Number(c.maxContext) || 8192, true);
        return trimCap([found?.worldInfoBefore, found?.worldInfoAfter].filter(Boolean).join('\n'), max);
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Draft helper: could not read the lorebooks for Clean mode.', error);
        return '';
    }
}

/** A character's card, short: name, description, personality, scenario. */
function cardLines(ch: StCharacter, fallbackName: string, size: number) {
    return [
        `Name: ${ch.name || fallbackName}`,
        trimCap(ch.description, size) && `Description: ${trimCap(ch.description, size)}`,
        trimCap(ch.personality, Math.round(size * 0.4)) && `Personality: ${trimCap(ch.personality, Math.round(size * 0.4))}`,
        trimCap(ch.scenario, Math.round(size * 0.4)) && `Scenario: ${trimCap(ch.scenario, Math.round(size * 0.4))}`,
    ].filter(Boolean);
}

/**
 * Self-contained, model-agnostic prompt for Clean mode (bypasses heavy RP presets, jailbreaks, trackers and
 * conflicting anti-impersonation system prompts). Works uniformly on Chat Completion and Text Completion.
 * In a group chat every member gets a short card (the one being written a longer one). `lore` is what
 * storyLore() found for this moment.
 */
export function buildCleanPrompt(kind: string, text: string, s: DraftSettings, extra: DraftExtra = {}) {
    const c = ctx();
    const r = roles(extra.subject ?? s.subject);
    const note = buildNote(kind, text, s, { ...extra, marker: true, clean: true });
    const between = r.group ? `${r.user} and ${r.cast}` : `${r.user} and ${r.char}`;
    const systemPrompt = [
        'You are a skilled fiction and roleplay writing assistant.',
        `Your task is to write or revise a single in-story ${r.piece} for ${r.who} in an ongoing roleplay between ${between}.`,
        'Follow every rule in the task note carefully. Match the established voices, tone, formatting and continuity of the recent chat.',
        'Output ONLY the requested story text itself — never include preambles, explanations, meta-commentary, status trackers, HTML panels or OOC notes.',
    ].join('\n');

    const parts: string[] = [];
    const members = groupMembers();
    if (members.length) {
        for (const member of members) {
            const lines = cardLines(member, member.name, member === r.member ? 900 : 400);
            if (lines.length > 1) parts.push(`<character>\n${lines.join('\n')}\n</character>`);
        }
    } else {
        const ch = c.characterId !== undefined ? c.characters?.[c.characterId as number] : null;
        const lines = ch ? cardLines(ch, r.char, 900) : [];
        if (lines.length > 1) parts.push(`<character>\n${lines.join('\n')}\n</character>`);
    }
    const personaDesc = trimCap(c.powerUserSettings?.persona_description, 500);
    if (personaDesc) parts.push(`<user_persona name="${r.user}">\n${personaDesc}\n</user_persona>`);
    const lore = trimCap(extra.lore, 2400);
    if (lore) parts.push(`<lore>\n${lore}\n</lore>`);
    const authorNote = trimCap(c.chatMetadata?.note_prompt as string | undefined, 400);
    if (authorNote) parts.push(`<authors_note>\n${authorNote}\n</authors_note>`);

    const maxMsgs = clamp(num(s.contextMessages, 16), 4, 60);
    const recent = storyMessages().slice(-maxMsgs);
    const history = recent.map((m, i) => {
        const who = m.name || (m.is_user ? r.user : r.char);
        const cleaned = clean(m.mes, CLEAN_ALL, r);
        // The last message is where the story stands: keep its end. Older ones keep their start.
        const body = i === recent.length - 1 ? tailCap(cleaned, 1800) : trimCap(cleaned, 1200);
        return body ? `${who}: ${body}` : '';
    }).filter(Boolean);
    if (history.length) parts.push(`<recent_chat>\n${history.join('\n\n')}\n</recent_chat>`);

    parts.push(note);
    return { systemPrompt, prompt: parts.join('\n\n') };
}

/* ------------------------------------------------------------------ */
/* Cleaning the result                                                 */
/* ------------------------------------------------------------------ */

const CLEAN_ALL = { cleanReasoning: true, cleanHeaders: true, cleanPanels: true, cleanHtml: true };

const THINK = 'think|thinking|reasoning|thought|thoughts|checklist|cot|analysis|planning|plan|draft_plan|internal_monologue|inner_monologue|inner_thought|scratchpad|reflection|antthinking|deliberation|mind|rationale';
// Panels and trackers that presets ask for at the end of every reply. The short names (dy, ob, cs, ...) are the
// mini-tags of tag trackers such as <svt>, <trk> and <bst>; their content goes too, not only the tags.
const TRACKERS = 'tracker|trackers|svt|trk|bst|world_activity|money_tracker|inventory|subtext|objective_tracker|plot_director|brainstormer|trope_spotter|chaos_suggester|plot_threads|narrative_mode|director_notes|story_notes';
const TRACKER_TAGS = 'dy|ob|ph|in|at|wl|hg|th|ai|cs|lc|tm|wx|bg|ch|sx|dt';
const PANELS = `details|summary|internal_states|internal_state|status|stats|style|script|table|ooc|${TRACKERS}|${TRACKER_TAGS}`;
const reThinkPair = new RegExp(`<(${THINK})\\b[^>]*>[\\s\\S]*?<\\/\\1>`, 'gi');
const reThinkBefore = new RegExp(`^[\\s\\S]*?<\\/(${THINK})>`, 'i'); // reasoning whose opening tag was a prefill
const reThinkOpen = new RegExp(`<(${THINK})\\b[^>]*>[\\s\\S]*$`, 'i'); // reasoning cut off at the end
const rePanelPair = new RegExp(`<(${PANELS})\\b[^>]*>(?:(?!<(?:${PANELS})\\b)[\\s\\S])*?<\\/\\1\\s*>`, 'gi'); // innermost
const rePanelOpen = new RegExp(`<(${PANELS})\\b[\\s\\S]*$`, 'i'); // a panel cut off at the end
// Tags that are ordinary formatting in a message, or outer prose wrappers used by presets (never deleted as trackers).
const KEEP_TAGS = new Set('a b i u s em strong span p br hr sub sup small big mark del ins ul ol li blockquote code pre font center q cite response output reply prose story narrative answer final content scene text dialogue result message'.split(' '));

/** Turns "/pattern/flags" (or a bare pattern) into a RegExp, or null. */
function parseRegex(line: string) {
    const text = String(line).trim();
    if (!text) return null;
    try {
        const m = text.match(/^\/(.*)\/([gimsuy]*)$/s);
        return m ? new RegExp(m[1], m[2] || 'g') : new RegExp(text, 'g');
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Draft helper: a clean-up pattern is not valid:', text, error);
        return null;
    }
}

/**
 * Presets differ in how they ask for trackers and notes, but the extras always come at the very end, wrapped in their
 * own tag. Removes such blocks, whatever their name, unless the tag is ordinary formatting or a prose wrapper.
 */
function stripTrailingBlocks(text: string) {
    let t = text.trimEnd();
    for (let i = 0; i < 6; i++) {
        const m = t.match(/<\/([a-z][\w-]*)\s*>$/i);
        if (!m || KEEP_TAGS.has(m[1].toLowerCase())) break;
        const start = t.search(new RegExp(`<${m[1]}\\b[^>]*>(?![\\s\\S]*<${m[1]}\\b)`, 'i')); // its last opening tag
        const before = start > 0 ? t.slice(0, start).trimEnd() : '';
        if (!before) break; // the whole message is that block: leave it to the other steps
        t = before;
    }
    return t;
}

/** Wrappers that hold story text when they hold the whole reply, but are panels when one opens the reply. */
const BOX_TAGS = new Set(['div', 'section', 'article', 'aside', 'header', 'center']);

/**
 * The same at the start: a header or panel the preset asks for before the story text (an HTML scene header, a
 * <scene_header>, a HUD, a review sheet), whatever its name. A plain box (div, section) goes only when it is short,
 * like a header; a long one may be the story itself.
 */
function stripLeadingBlocks(text: string) {
    let t = text.trimStart();
    for (let i = 0; i < 6; i++) {
        const m = t.match(/^<([a-z][\w-]*)\b[^>]*>/i);
        const tag = m?.[1].toLowerCase();
        if (!m || KEEP_TAGS.has(tag!)) break;
        const close = new RegExp(`</${m[1]}\\s*>`, 'i').exec(t);
        if (!close) break;
        const inner = t.slice(m[0].length, close.index).replace(/<[^>]*>/g, '').trim();
        const after = t.slice(close.index + close[0].length).trimStart();
        if (!after) break; // the whole reply is that block: leave it to the other steps
        if (BOX_TAGS.has(tag!) && (inner.length > 240 || inner.split('\n').length > 4)) break;
        t = after;
    }
    return t;
}

/** True while a reply is still inside a header or panel it opened with (its closing tag has not come yet). */
export function isBlockPartial(raw: string) {
    const m = String(raw ?? '').trimStart().match(/^<([a-z][\w-]*)\b[^>]*>/i);
    if (!m || KEEP_TAGS.has(m[1].toLowerCase()) || BOX_TAGS.has(m[1].toLowerCase())) return false;
    return !new RegExp(`</${m[1]}\\s*>`, 'i').test(raw);
}

// A status line a preset adds under the story: "❤️ Bond: 42", "📍 Old mill | 🕰 Dusk", "**Mood:** calm".
const STATUS_LINE = /^\s*(?:[-*•]\s*)?(?:(?:\p{Extended_Pictographic}|\p{So})\uFE0F?\s*[^\n]{0,40}?[:：|]\s*\S|\*\*[^*\n]{1,30}[:：]\*\*\s*\S)/u;

/**
 * Removes status lines and a fenced status block at the end of the story text (two lines or more, or one code
 * block), with the rule (---) above them. The story text itself never starts with an emoji status line, so the
 * text before them stays.
 */
function stripStatusTail(text: string) {
    let t = text.trimEnd();
    const fence = t.match(/\n[ \t]*```[^\n]*\n[\s\S]*?\n[ \t]*```[ \t]*$/);
    if (fence && t.slice(0, fence.index).trim()) t = t.slice(0, fence.index).trimEnd();
    const lines = t.split('\n');
    let end = lines.length;
    let count = 0;
    while (end > 0) {
        const line = lines[end - 1];
        if (!line.trim()) end--;
        else if (STATUS_LINE.test(line)) {
            end--;
            count++;
        } else break;
    }
    if (count >= 2 && lines.slice(0, end).join('\n').trim()) t = lines.slice(0, end).join('\n').trimEnd();
    return t.replace(/\n+[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/, '');
}

/**
 * True once the message between the markers has fully arrived (outside any reasoning): what a big preset streams
 * after it (trackers, status panels) is not needed, so the request can stop there.
 */
export function markedDone(raw: string) {
    const text = String(raw ?? '').replace(reThinkPair, '');
    if (reThinkOpen.test(text)) return false;
    return [...text.matchAll(reMarked)].some(m => words(m[1]) >= 3);
}

/** True while a reasoning model is still inside an unclosed <think> / reasoning block. */
export const isThinkingPartial = (raw: string) => reThinkOpen.test(String(raw ?? '').replace(reThinkPair, ''));

/** True when a model returned a canned assistant refusal (used by Smart mode to fall back to Clean mode). */
export function looksLikeRefusal(text: string) {
    const t = String(text || '').trim();
    if (!t || t.length > 420 || /\*[^*\n]{4,}\*/.test(t)) return false;
    return /^(?:i(?:'m| am)?\s+(?:sorry|afraid|unable)|i\s+cannot|i\s+can't|i\s+apologize,?\s+but\s+i\s+(?:cannot|can't|am unable)|as an ai\b)/i.test(t);
}

const reMarked = new RegExp(`<${MARK}\\s*>([\\s\\S]*?)<\\/${MARK}\\s*>`, 'gi');
const reMarkOpen = new RegExp(`<${MARK}\\s*>`, 'gi');

/**
 * What the model put between the <pt_draft> markers: the longest marked part (a mention of the markers in its
 * thinking is short), or, while it streams or when it was cut off, all that follows the last opening marker.
 * Null when there is no marker: then the whole reply is cleaned the usual way.
 */
function extractMarked(text: string) {
    const value = String(text ?? '');
    const parts = [...value.matchAll(reMarked)].map(m => m[1]).filter(part => part.trim());
    if (parts.length) return parts.reduce((a, b) => (b.trim().length > a.trim().length ? b : a));
    const opens = [...value.matchAll(reMarkOpen)];
    if (!opens.length) return null;
    const last = opens[opens.length - 1];
    return value.slice(last.index + last[0].length);
}

const escapeRe = (text: string) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The people who may not speak in the message being written: the other side's names. */
function otherSpeakers(r: Roles) {
    if (r.mode === 'user') return [...new Set([r.char, ...groupMembers().map(m => m.name)])].filter(n => n && n !== r.user);
    if (r.mode === 'char') return r.user ? [r.user] : [];
    return [];
}

/** A "Name:" label at the start of a line, for one of these names. */
const labelRe = (names: string[], flags = 'i') => new RegExp(`^[ \\t]*(?:\\*\\*|__)?(?:${names.map(escapeRe).join('|')})(?:\\*\\*|__)?[ \\t]*[:：]`, flags);

/**
 * True when the reply is the other side's message: it starts with their "Name:" label (the model wrote the
 * character's reply instead of yours, or the other way round). Such a reply is tried again (Smart mode: in Clean mode).
 */
export function wrongSpeaker(raw: string, r: Roles) {
    const others = otherSpeakers(r);
    if (!others.length) return false;
    let t = String(raw ?? '').replace(reThinkPair, '').replace(reThinkBefore, '');
    t = (extractMarked(t) ?? t).replace(/<[^>]*>/g, '').trim();
    return labelRe(others).test(t);
}

const letters = (text: string) => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * True when the reply only repeats a recent message of the chat (some models answer a big preset by sending the
 * last message back). The player's own draft never counts: Enhance may keep it word for word.
 */
export function echoesChat(text: string, draft = '') {
    const mine = letters(text);
    if (mine.length < 40) return false;
    const head = mine.slice(0, 160);
    if (draft && letters(draft).includes(head)) return false;
    return storyMessages().slice(-3).some(m => letters(clean(m.mes, CLEAN_ALL)).includes(head));
}

/** Removes reasoning, preset extras and wrapper noise, according to the clean-up settings. */
export function clean(raw: string, s: Partial<DraftSettings>, activeRoles: Roles | null = null) {
    // Presets space their output with the braille blank (U+2800) and zero-width marks: plain spaces in a message.
    let t = String(raw ?? '').replace(/\u2800/g, ' ').replace(/[\u200B-\u200D\uFEFF]/g, '');
    if (s.cleanReasoning) {
        t = t.replace(reThinkPair, '').replace(reThinkBefore, '').replace(reThinkOpen, '');
        // Unlabelled markdown thinking preambles followed by a separator or Answer/Response header.
        t = t.replace(/^\s*(?:\*{1,2})?(?:thinking process|thought process|thoughts?|reasoning|chain of thought)\s*:?(?:\*{1,2})?\s*\n[\s\S]*?\n(?:---+|\*{0,2}(?:answer|response|final(?: answer| response| message)?|output)\*{0,2}\s*:?)\s*\n+/i, '');
    }
    // The message between the markers the note asked for: whatever the preset put around it goes.
    t = (extractMarked(t) ?? t).replace(reMarkOpen, '').replace(new RegExp(`<\\/${MARK}\\s*>`, 'gi'), '');
    t = t.trim();
    // A reply wrapped whole in a code fence (only then: a fence at the end may be a status block).
    if (/^```[\w-]*\n[\s\S]*\n```$/.test(t)) t = t.replace(/^```[\w-]*\n/, '').replace(/\n```$/, '');
    if (s.cleanPanels) {
        t = t.replace(/<!--[\s\S]*?-->/g, '');
        for (let i = 0, prev; i < 20 && prev !== t; i++) {
            prev = t;
            t = t.replace(rePanelPair, '');
        }
        t = stripTrailingBlocks(t.replace(rePanelOpen, '').replace(/^[ \t]*💰[^\n]*$/gmu, '')); // "💰 Currency: 20" lines
        t = stripStatusTail(stripLeadingBlocks(t));
    }
    if (s.cleanHtml) t = t.replace(/<\/?[a-z][\w-]*(?:\s[^<>]*)?\/?>/gi, '');
    if (s.cleanHeaders) {
        t = t.replace(/^\s*\[[^\]\n]*\|[^\]\n]*\|[^\]\n]*\]\s*$/gm, '');
        // A scene header as the first line: "**📍 The mill | 🕰 Dusk | ☁ Rain**", or a markdown heading.
        t = t.replace(/^\s*(?:\*{1,2}|_{1,2})?[^\n]{0,160}\|[^\n]{0,160}\|[^\n]{0,160}(?:\*{1,2}|_{1,2})?[ \t]*\n+(?=\S)/, '')
            .replace(/^\s*#{1,6}[ \t]+[^\n]{1,120}\n+(?=\S)/, '');
    }
    for (const line of String(s.cleanCustom || '').split('\n')) {
        const re = parseRegex(line);
        if (re) t = t.replace(re, '');
    }
    t = t.replace(/<\/?(draft|direction|voice|last_message|message|before|after|response|output|reply|prose|story|narrative|answer|final|content|scene|text|dialogue|result|pt_draft)>/gi, '');
    if (s.cleanPreamble) {
        t = t
            .replace(/^\s*\(answer\)[ \t]*\n?/i, '') // placeholder some reasoning templates end with
            .replace(/^\s*(?:sure|certainly|of course|okay|ok|alright|here(?:'s| is| are))\b[^\n]{0,160}[:!][ \t]*\n+/i, '')
            .replace(/\n+[ \t]*---+\s*\n+[ \t]*(?:\*{0,2}(?:changes made|notes?|explanation|summary)\*{0,2}\s*:|let me know\b|would you like\b)[\s\S]*$/i, '')
            .replace(/\n+[ \t]*[[(*_]*(?:note|word count|author'?s note|n\.b\.)\s*[:：][^\n]*$/i, '')
            .replace(/\n+[ \t]*(?:\((?:let me know|would you like)[^)\n]*\)|(?:let me know if you(?:'d| would) like|would you like me to)[^\n]*)$/i, '')
            .replace(/\n+[ \t]*\[end of (?:message|reply|response|passage)\][ \t]*$/i, '');
    }
    t = t.replace(/^\s*(?:\*\*)?(?:rewritten|enhanced|revised|final|continuation)(?: (?:message|draft|reply|version|part))?(?:\*\*)?\s*:\s*(?:\*\*)?/i, '');
    // Unwrap redundant markdown blockquote if the model quoted every single line of the result.
    const lines = t.split('\n');
    if (lines.length && lines.every(l => !l.trim() || /^\s*>\s?/.test(l)) && lines.some(l => /^\s*>\s?/.test(l))) {
        t = lines.map(l => l.replace(/^\s*>\s?/, '')).join('\n');
    }
    // Unwrap redundant outer double quotes when the model wrapped mixed prose/dialogue inside quotes.
    const trimmed = t.trim();
    if (trimmed.length > 4 && /^["“][\s\S]*["”]$/.test(trimmed)) {
        const inner = trimmed.slice(1, -1);
        if (/\*[^*\n]+\*/.test(inner) || /["“][^"”\n]+["”]/.test(inner)) t = inner;
    }
    const r = activeRoles || roles();
    // "Name:" (or "**Name:**") in front of the message: the speaker's label, not part of what they say.
    const names = new Set([r.user, r.char, r.who, ...groupMembers().map(m => m.name)].filter(Boolean));
    for (const n of names) t = t.replace(new RegExp(`^\\s*(?:\\*\\*|__)?${escapeRe(n)}(?:\\*\\*|__)?\\s*[:：]\\s*(?:\\*\\*|__)?\\s*`, 'i'), '');
    // The model went on to write the other side's turn as a script ("\nSeraphina: …"): the message ends there,
    // as SillyTavern's own stopping strings end a reply.
    const others = otherSpeakers(r);
    if (others.length) {
        const cut = t.search(new RegExp(`\\n${labelRe(others, '').source.slice(1)}`, 'i'));
        if (cut > 0) t = t.slice(0, cut);
    }
    return t.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The same clean-up for text that is still streaming in: a half-written tag at the end is hidden too. */
export const cleanPartial = (raw: string, s: Partial<DraftSettings>, activeRoles: Roles | null = null) => clean(String(raw ?? '').replace(/<[^>\n]*$/, ''), s, activeRoles);

/**
 * A reply that hit the token limit stops mid-sentence. Cuts it back to the last full sentence, but only when the
 * unfinished tail is a small part of the text (at most 20%).
 */
export function trimUnfinished(value: string) {
    const text = String(value || '').trimEnd();
    if (!/[\p{L}\p{N},;:\-–—]$/u.test(text)) return text; // ends in punctuation, a marker or an emoji: looks finished
    const m = [...text.matchAll(/[.!?…]+[*_"'”’»)\]]*(?=\s|$)/g)].pop();
    if (!m) return text;
    const cut = m.index + m[0].length;
    return cut >= text.length * 0.8 ? text.slice(0, cut).trimEnd() : text;
}

/**
 * Joins the player's draft and the part the model added. When the model wrote the whole message again, draft
 * included (often with its own formatting, such as *asterisks*), its version is used as it is.
 */
export function joinContinuation(draft: string, added: string) {
    const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    if (letters(draft) && letters(added).startsWith(letters(draft))) return added;
    const rest = added.replace(/^[ \t]+/, '');
    if (!rest) return draft;
    const glue = /\s$/.test(draft) || /^[\s,.;:!?…'"’”)\]]/.test(rest) ? '' : ' ';
    return draft + glue + rest;
}

/** Puts a result back together with what stayed in the box: the draft for Continue, the text around a selection. */
export function assemble(run: DraftRun, result: string) {
    if (run.kind === 'continue') return joinContinuation(run.text, result);
    if (run.selection) return run.selection.before + run.selection.lead + result + run.selection.trail + run.selection.after;
    return result;
}
