// What the AI is told when it reads along for Memory and Right now (DESIGN.md → Playing along), and reading its answer: one
// line for each thing found, in a form a small model gets right too. Plain functions, tested by tests/check.mjs.

export type MemoryKind = 'people' | 'promises' | 'events';
/** One thing worth keeping. `at` is the message it comes from (1 is the first). */
export type Found = { kind: MemoryKind; name: string; text: string; at: number };
export type Changed = { known: number; text: string; at: number };
/** Where everyone is and how they are. */
export type Scene = { where: string; when: string; people: { name: string; doing: string }[]; you: string; carry: string; between: string };
export const NO_SCENE: Scene = { where: '', when: '', people: [], you: '', carry: '', between: '' };

export type LookAsk = {
    you: string;
    /** Who else is in the chat. */
    others: string[];
    /** The numbered messages to read: "#48 Mira: …". */
    lines: string[];
    /** What to look for; null leaves Memory out. */
    memory: { kinds: MemoryKind[]; known: string[]; notes: string; language: string } | null;
    /** Null leaves Right now out. */
    now: { before: Scene | null; people: boolean; carry: boolean; between: boolean } | null;
};

const FORMS: Record<MemoryKind, (you: string) => string> = {
    people: you => `PERSON #<message>: <name> | <who they are to ${you}, what is new about them, how things stand between them>`,
    promises: () => 'PROMISE #<message>: <what was promised, owed, agreed or hidden, by whom, and who knows about it>',
    events: () => 'EVENT #<message>: <what happened that the story will come back to>',
};

/** Right now as lines the AI reads, or gives back. */
export function sceneLines(scene: Scene, you: string) {
    return [
        scene.where && `PLACE: ${scene.where}`,
        scene.when && `TIME: ${scene.when}`,
        ...scene.people.map(person => `HERE: ${person.name} | ${person.doing}`),
        scene.you && `YOU: ${scene.you}`,
        scene.carry && `CARRY: ${scene.carry}`,
        scene.between && `BETWEEN: ${scene.between}`,
    ].filter(Boolean).map(line => String(line).replaceAll('{{user}}', you));
}

export function lookPrompt({ you, others, lines, memory, now }: LookAsk) {
    const them = others.join(', ') || 'the others';
    const out = [`The story is between ${you} (the player) and ${them}.`, ''];
    if (memory?.known.length) out.push('[Already remembered]', ...memory.known.map((text, i) => `${i + 1}. ${text}`), '');
    if (now?.before) out.push('[How things stood before]', ...sceneLines(now.before, you), '');
    out.push('[The messages]', ...lines, '');
    if (memory) {
        out.push(
            '[1. What must not be forgotten]',
            'Pick what a careful reader would still need fifty messages from now. Most messages hold nothing; five things at most, and none is a good answer.',
            '- Only what the messages say, never a guess. Nothing that is already remembered, no moods, no small talk, nothing that anyone can see in the character\'s own description.',
            `- Each one is one plain sentence that makes sense alone: names, never "he" or "she" without one. The player is called ${you}.`,
            '- When something already remembered has changed, give its new wording instead of a second one.',
            memory.language ? `- Write them in ${memory.language}.` : '- Write them in the language of the messages.',
            ...(memory.notes ? [`- Watch above all for: ${memory.notes}`] : []),
            'One line for each, in exactly one of these forms, with the number of the message it comes from:',
            ...memory.kinds.map(kind => FORMS[kind](you)),
            ...(memory.known.length ? ['CHANGE <its number in the list above> #<message>: <the new wording>'] : []),
            'If there is nothing: NONE',
            '',
        );
    }
    if (now) {
        out.push(
            `[${memory ? '2. ' : ''}Right now]`,
            'How things stand after the last message. A few words each, as facts, nothing about what might come. What the messages do not say stays as it stood before; leave a line out when nobody could know it.',
            'PLACE: <where they are>',
            'TIME: <day, time of day, weather, if known>',
            ...(now.people ? [`HERE: <name> | <what they are doing, how they look or feel to someone watching>   (one line for each one present, without ${you})`, `YOU: <how ${you} is, in a few words that go on from "you are">`] : []),
            ...(now.carry ? [`CARRY: <what ${you} has with them that matters>`] : []),
            ...(now.between ? [`BETWEEN: <the mood between ${you} and ${them}, in a few words>`] : []),
            '',
        );
    }
    out.push('Answer with these lines only. Keep the words in capitals in English.');
    return {
        systemPrompt: 'You keep the notes of a roleplay for its player. You are not a character in it, and you never continue the story.',
        prompt: out.join('\n'),
    };
}

const LINE = /^(PERSON|PROMISE|SECRET|EVENT|CHANGE|PLACE|TIME|HERE|YOU|CARRY|BETWEEN)\b\s*(\d+)?\.?\s*(?:[([]?\s*(?:#|message)\s*(\d+)\s*[)\]]?)?\s*[:：]\s*(.*)$/i;
const NOTHING = /^(none|nothing|unknown|n\/?a|not (known|mentioned|stated|specified)|-+|—|\?)\.?$/i;
/** Half a line: a name and what is said about it. */
const halves = (text: string): [string, string] => {
    const cut = /\s*[|｜]\s*/.exec(text) ?? /\s*(?:[:：]|\s[–—-])\s+/.exec(text);
    return cut ? [text.slice(0, cut.index).trim(), text.slice(cut.index + cut[0].length).trim()] : ['', text];
};

/** A memory is a sentence, whatever the AI began it with. */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What the answer says. `last` is the number of the last message read: a line without a number, or with a wrong one, gets it. */
export function readLook(answer: string, { first, last }: { first: number; last: number }) {
    const found: Found[] = [];
    const changed: Changed[] = [];
    const scene: Scene = { ...NO_SCENE, people: [] };
    let sceneSeen = false;
    for (const raw of answer.split('\n')) {
        const match = LINE.exec(raw.replace(/[*_`]/g, '').replace(/^[\s\-•>#\d.)]*(?=[A-Za-z])/, '').trim());
        if (!match) continue;
        const [, word, number, message] = match;
        const text = match[4].replace(/^["“]|["”]$/g, '').trim();
        if (!text || NOTHING.test(text)) continue;
        const kind = word.toUpperCase();
        // "EVENT 48:" means message 48 too.
        const given = Number(message ?? (kind === 'CHANGE' ? 0 : number));
        const at = given >= first && given <= last ? given : last;
        if (kind === 'CHANGE') {
            if (number) changed.push({ known: Number(number), text: sentence(text.replace(/\s*[|｜]\s*/, ': ')), at });
        } else if (kind === 'PERSON') {
            const [name, about] = halves(text);
            found.push({ kind: 'people', name, text: sentence(about), at });
        } else if (kind === 'PROMISE' || kind === 'SECRET') found.push({ kind: 'promises', name: '', text: sentence(text), at });
        else if (kind === 'EVENT') found.push({ kind: 'events', name: '', text: sentence(text), at });
        else {
            sceneSeen = true;
            if (kind === 'PLACE') scene.where = text;
            else if (kind === 'TIME') scene.when = text;
            else if (kind === 'YOU') scene.you = text.replace(/^you are\s+/i, '');
            else if (kind === 'CARRY') scene.carry = text;
            else if (kind === 'BETWEEN') scene.between = text;
            else {
                const [name, doing] = halves(text);
                scene.people.push(name ? { name, doing } : { name: text, doing: '' });
            }
        }
    }
    return { found: found.slice(0, 8), changed: changed.slice(0, 8), scene: sceneSeen ? scene : null };
}

const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []);

/** Two sentences say about the same thing. */
export function alike(a: string, b: string) {
    const [one, two] = [words(a), words(b)];
    if (!one.size || !two.size) return a.trim() === b.trim();
    let shared = 0;
    for (const word of one) if (two.has(word)) shared++;
    return shared / Math.min(one.size, two.size) > 0.8 && shared / Math.max(one.size, two.size) > 0.5;
}

/** What a memory is worth now: how much of it is in what was just said. */
export function relevance(text: string, recent: string) {
    const said = recent.toLowerCase();
    let score = 0;
    for (const word of words(text)) if (word.length > (/[^\p{Script=Latin}\p{Script=Cyrillic}\p{N}]/u.test(word) ? 1 : 3) && said.includes(word)) score++;
    return score;
}
