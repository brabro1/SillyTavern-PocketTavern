// What the AI is told for What happens next and Texts (DESIGN.md → Playing along), and reading its answers. Plain functions,
// tested by tests/check.mjs.
import type { NextOptions, TextsOptions } from './play-options.ts';

/** One thing that could happen: `words` is what you would send, for something you do. */
export type Idea = { title: string; what: string; words: string };
export type Ideas = { you: Idea[]; story: Idea[] };
/** One text on the phone. `story`: how many messages the story had then. */
export type Text = { me: boolean; text: string; at: number; story: number };

/** What everyone in the story is like and what came before, as the AI reads it. */
export type Known = { you: string; who: string; about: string; persona: string; recap: string; memory: string; now: string; lines: string[] };

const known = (story: Known) => [
    ...(story.about ? [`[Who ${story.who} is]`, story.about, ''] : []),
    ...(story.persona ? [`[Who ${story.you} is]`, story.persona, ''] : []),
    ...(story.recap ? ['[The story so far]', story.recap, ''] : []),
    ...(story.memory ? [story.memory, ''] : []),
    ...(story.now ? [story.now, ''] : []),
    ...(story.lines.length ? ['[The latest messages]', ...story.lines, ''] : []),
];

const LENGTH = { short: 'one line, 20 words at most', normal: 'two or three sentences', long: `one full paragraph` };

export function ideasPrompt(story: Known, { count, length, notes }: Pick<NextOptions, 'count' | 'length' | 'notes'>, wish = '') {
    return {
        systemPrompt: 'You help the player of a roleplay decide what happens next. You are not a character in it, and you never continue the story yourself.',
        prompt: [
            ...known(story),
            wish
                ? `${story.you} wants to do this next: ${wish}. Write it for them.`
                : `Think of ${count} things ${story.you} could do or say next, and ${count} things the story could do to them.`,
            '',
            'Rules:',
            '- Each one must follow from the last message, use something this story already holds (a person, a promise, an object, a fear), and lead somewhere the others do not. Never "keep talking", never "leave".',
            ...(wish ? [] : [
                `- For ${story.you}: a real choice, with something to win or lose. At least one is quiet, at least one is bold.`,
                `- For the story: something arrives, comes out, breaks or changes. It never decides what ${story.you} does or feels.`,
            ]),
            '- The name is two to five plain words. The sentence says what it is, 15 words at most.',
            `- <words> is exactly what ${story.you} would write in the chat: ${LENGTH[length] ?? LENGTH.normal}, in the same person, tense, language and style as ${story.you}'s own messages above. Only what ${story.you} does and says.`,
            ...(notes.trim() ? [`- Always mind this: ${notes.trim()}`] : []),
            '- Write in the language of the messages.',
            '',
            'Answer with these lines only, keeping the words in capitals in English:',
            'DO: <name> | <the sentence> | <words>',
            ...(wish ? ['One line.'] : ['STORY: <name> | <the sentence>', `${count} lines of each.`]),
        ].join('\n'),
    };
}

export function readIdeas(answer: string, count: number): Ideas {
    const ideas: Ideas = { you: [], story: [] };
    // What you say may run over several lines: they belong to the DO before them.
    let last: Idea | null = null;
    for (const raw of answer.split('\n')) {
        const line = raw.trim();
        const match = /^[\s\-•>#*_\d.)]*(DO|STORY)\b[*_]*\s*\d*\s*[:：][*_]*\s*(.+)$/i.exec(line);
        if (!match) {
            if (line && last?.words && !/^(none|here|sure)\b/i.test(line)) last.words += `\n${line}`;
            continue;
        }
        const [title = '', what = '', ...rest] = match[2].split(/\s*[|｜]\s*/);
        const idea = { title: title.replace(/^[*_"“<]+|[*_"”>.]+$/g, '').trim(), what: what.replace(/^<|>$/g, '').trim(), words: rest.join(' | ').replace(/^<|>$/g, '').trim() };
        if (!idea.title) continue;
        const side = match[1].toUpperCase() === 'DO' ? ideas.you : ideas.story;
        if (side.length < count) side.push(idea);
        last = idea;
    }
    return ideas;
}

/** What the story is told to do, with the next reply only. */
export const pushNote = (you: string, wish: string) => `[For this reply only: ${wish.trim().replace(/[.\s]+$/, '')}. Let it come out of what is already there, and show it happening. Never say, do or decide anything for ${you}, and never mention this note.]`;

/** The pushes that are always there. */
export const PUSHES: { label: string; wish: string }[] = [
    { label: 'Trouble arrives', wish: 'trouble arrives: something or someone this story could truly bring makes things harder now' },
    { label: 'A quiet moment', wish: 'things slow down: a quiet moment between the characters, small gestures, something said that would not be said in a hurry' },
    { label: 'Later that day', wish: 'time moves on: skip to a later moment the same day, say briefly what changed, and open the new scene' },
    { label: 'A secret slips', wish: 'a secret slips: something a character has kept hidden shows, by accident or by a wrong word' },
    { label: 'Someone comes in', wish: 'someone comes in: a person who belongs to this world enters, with a reason of their own to be here' },
    { label: 'Good news', wish: 'something goes right: help, luck or good news comes, with a small price attached' },
];

const EMOJI = { own: 'An emoji only when this person would use one.', often: 'They like emoji and use them often.', never: 'No emoji.' };

export function textsPrompt(story: Known, thread: Text[], options: Pick<TextsOptions, 'length' | 'emoji' | 'notes'>, { first = false } = {}) {
    const { you, who } = story;
    return {
        systemPrompt: `You are ${who}, texting with ${you} on the phone. You stay ${who}: their voice, their knowledge, their mood. You write only what ${who} types, never what ${you} does.`,
        prompt: [
            ...known(story),
            `[The texts between ${who} and ${you}]`,
            ...(thread.length ? thread.map(text => `${text.me ? you : who}: ${text.text}`) : ['(none yet)']),
            '',
            first ? `${who} has something on their mind and texts first. Write it.` : `Write what ${who} texts back.`,
            '- This happens beside the story, away from the scene: they are not in the same place right now. Everything that happened in the story is true and known, as far as it concerns them.',
            options.length === 'normal' ? '- One to three texts, each one to three sentences.' : '- One to three short texts, the way people type on a phone: few words, no speeches.',
            `- Plain text messages: no *actions*, no description, no quotation marks, no name in front. ${EMOJI[options.emoji] ?? EMOJI.own}`,
            '- React to what was just said, have a mood, and sometimes ask, tease, dodge or change the subject. Do not sum up the story.',
            ...(options.notes.trim() ? [`- Always mind this: ${options.notes.trim()}`] : []),
            '- If their world has no phones, these are short notes carried back and forth; keep the same short form.',
            '- Write in the language of the texts, or of the messages when there are none.',
            'Put each text on its own line, and nothing else.',
        ].join('\n'),
    };
}

/** The texts in an answer: one a line, without the name some models put in front. */
export function readTexts(answer: string, who: string): string[] {
    const names = [who, who.split(/\s+/)[0]].map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    return answer.split(/\n+/)
        .map(line => line.trim().replace(/^(?:[-•]|\d+[.)])\s+/, '').replace(new RegExp(`^\\**(?:${names})\\**\\s*[:：]\\**\\s*`, 'i'), '').replace(/^["“](.*)["”]$/, '$1').trim())
        .filter(line => line && !/^\*[^*]+\*$/.test(line) && !/^\[.*\]$/.test(line))
        .slice(0, 5);
}

/** What the story is told about the texts. */
export function textsNote(you: string, who: string, thread: Text[]) {
    if (!thread.length) return '';
    return [`[${who} and ${you} have also been texting each other, away from the scene. ${who} knows what was said there. The latest texts:`, ...thread.map(text => `${text.me ? you : who}: ${text.text}`)].join('\n') + ']';
}
