// What the AI is asked in Create (DESIGN.md → Create): the words of each request, built from what is being made. Nothing here
// asks; create-ai.ts does. SillyTavern fills in {{macros}} in what it sends, so the AI reads and writes [CHAR] and [USER].
import { currentLang } from '../core/i18n.ts';
import { isOpening, openCharacter, partsOf } from './create.ts';
import { currentRecap } from './story.ts';
import type { Kind, Length, Making, Part } from './create.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupCreatePrompts(supplied: typeof deps) {
    deps = supplied;
}

type Base = Exclude<Part, `opening-${number}`> | 'opening';
const base = (part: Part): Base => (isOpening(part) ? 'opening' : part);

const WORDS: Record<Base, Record<Length, number>> = {
    who: { short: 90, medium: 180, detailed: 350 },
    personality: { short: 70, medium: 140, detailed: 260 },
    scenario: { short: 40, medium: 80, detailed: 140 },
    talk: { short: 80, medium: 150, detailed: 260 },
    first: { short: 90, medium: 180, detailed: 330 },
    opening: { short: 90, medium: 180, detailed: 330 },
    note: { short: 25, medium: 40, detailed: 70 },
    tags: { short: 10, medium: 12, detailed: 16 },
    persona: { short: 70, medium: 140, detailed: 260 },
    lore: { short: 50, medium: 110, detailed: 220 },
};

/** How each part is called in what the AI reads. */
const TITLES: Record<Base, string> = {
    who: 'Who they are', personality: 'Personality', scenario: 'Scenario', talk: 'Example lines', first: 'First message', opening: 'Another first message',
    note: 'Note for others', tags: 'Tags', persona: 'The persona', lore: 'The entry',
};

const TASKS: Record<Base, string> = {
    who: 'Write who [CHAR] is. Cover: age and how they look at first sight (two or three details someone would remember, not a full inventory), what they do all day, where they live, the people who matter to them, and the one thing in their past that still decides how they act. Give them something they want now and something in its way.',
    personality: 'Write the personality of [CHAR] as behaviour. Cover: how they treat strangers and how that changes with trust, what they want, what they hide and how it slips out, one contradiction, a habit or two, what makes them angry or soft, and what they will not do. Every trait comes with how it shows.',
    scenario: 'Write the situation the story starts in: where and when, why [CHAR] and [USER] are in the same place, and what is unsettled between them. Leave open what happens next.',
    talk: 'Write example lines that show how [CHAR] talks: three short exchanges in three different moods. Their rhythm, favourite words and what they avoid saying must be clear enough to recognise them without a name. Every line starts with "[USER]: " or "[CHAR]: ", and an empty line comes between exchanges.',
    first: 'Write the first message [CHAR] sends, the one that opens the story. Start in the middle of something [CHAR] is doing, in a place shown by one or two exact details. Let their way of talking be heard. End on something [USER] can answer or act on. Never say what [USER] does, thinks, feels or says.',
    opening: 'Write another first message for [CHAR], in another place, time or mood than the ones above, so the story can begin differently. Start in the middle of something. End on something [USER] can answer or act on. Never say what [USER] does, thinks, feels or says.',
    note: 'Write a short note for someone choosing a character to talk to: what a story with [CHAR] is like and who would enjoy it. Do not give away what they hide.',
    tags: 'Give five to eight tags people would search for (genre, role, mood), separated by commas, on one line.',
    persona: 'Write the persona someone plays in a roleplay: how they look, their manner, what they are good and bad at, what they want, and one thing others notice about them. Write about them as [USER], in the third person. Leave room for the player: no fixed feelings or decisions.',
    lore: 'Write one lorebook entry: a place, a thing, a group, an event or a rule of this story\'s world, as facts another writer can use at once. Say what it is in the first sentence, then what someone there would see or know, then what makes it matter to the story.',
};

/** The lines a first draft starts with, so the name and the rest can be read from it. */
const HEADS: Partial<Record<Base, string[]>> = {
    who: ['First line exactly "Name: " and the character\'s name.'],
    persona: ['First line exactly "Name: " and their name.', 'Second line exactly "Title: " and two to four words for what they are.'],
    lore: ['First line exactly "Name: " and what it is called.', 'Second line exactly "Words: " and three to six words or short names, separated by commas, that people would say when it comes up.'],
};

export const SYSTEM = 'You are an experienced author of characters, personas and worlds for roleplay. You write people and places that are specific, playable and a little surprising. You answer with the text you are asked for and nothing else.';

export const CHANGES = {
    Shorter: 'Make it shorter, about half as long. Keep what is most particular and cut what could be said of anyone.',
    Longer: 'Make it about half as long again, by adding concrete detail that tells something new, not by saying the same in more words.',
    Livelier: 'Make it livelier: exact details, actions and a voice of its own in place of general statements.',
    Clearer: 'Make it clearer: plain sentences, one thing at a time, nothing said twice, no contradictions.',
    'More detail': 'Add concrete detail where it is thin, so there is more to play with.',
    'Fewer clichés': 'Take out clichés, stock phrases and empty adjectives. Put something particular to them in their place, or nothing.',
    'Fix mistakes': 'Fix spelling, grammar, punctuation and formatting. Change nothing else.',
};

/** Whether the answer starts with a name and the rest: only a first draft of something new does. */
export const asksHead = (item: Making, part: Part, change: string) => !change && !item.of && !!HEADS[base(part)];

const cut = (text: string | undefined, most: number) => {
    const words = String(text ?? '').trim();
    return words.length > most ? `${words.slice(0, most)}…` : words;
};

/** {{char}} and {{user}} as the AI reads them; any other macro in square brackets, so SillyTavern does not fill it in. */
export const forAi = (text: string) => text.replace(/\{\{char\}\}|<BOT>/gi, '[CHAR]').replace(/\{\{user\}\}|<USER>/gi, '[USER]').replace(/\{\{([^{}]*)\}\}/g, '[[$1]]').replace(/^<START>\s*$/gim, '');
/** Back again. Double brackets become a macro only where the text had that macro (`before`). */
export const fromAi = (text: string, before = '') => text.replace(/\[CHAR\]/gi, '{{char}}').replace(/\[USER\]/gi, '{{user}}').replace(/\[\[([^[\]]*)\]\]/g, (all, macro: string) => (before.includes(`{{${macro}}}`) ? `{{${macro}}}` : all));

/** A card's text with real names, for the AI to read about somebody else. */
const real = (text: string | undefined, name: string, most: number) => cut(forAi(String(text ?? '')).replaceAll('[CHAR]', name).replaceAll('[USER]', deps.context().name1), most);

const about = (character: StCharacter, most: number) => [
    real(character.data?.description ?? character.description, character.name, most),
    real(character.data?.personality ?? character.personality, character.name, most / 3),
    real(character.data?.scenario ?? character.scenario, character.name, most / 3),
].filter(Boolean);

/** The open chat's character and where the story is, for a persona or lore made to fit it. */
function fitting(kind: Kind, item: Making) {
    const character = kind !== 'character' && !item.of && item.fit ? openCharacter() : null;
    if (!character) return [];
    const recap = currentRecap()?.text ?? deps.context().chat.filter(message => !message.is_system).slice(-6).map(message => `${message.name}: ${cut(message.mes, 500)}`).join('\n');
    return [
        `[It must fit this story with ${character.name}]`,
        ...about(character, 3000),
        ...(recap ? ['', '[The story so far]', real(recap, character.name, 3000)] : []),
        '',
    ];
}

/** Whose world it shares. */
function sharing(item: Making) {
    const other = item.like ? deps.context().characters.find(character => character.avatar === item.like) : null;
    return other ? [`[It lives in the same world as ${other.name}. Use that world, not that person]`, ...about(other, 2000), ''] : [];
}

const TOLD = { third: 'in the third person', first: 'in the first person, as [CHAR]', second: 'to [USER] as "you"' };

/** What was chosen about the story, as lines. */
function choices(kind: Kind, item: Making, part: Part) {
    const tells = kind === 'character' && ['first', 'opening', 'talk'].includes(base(part));
    return [
        ...(item.feel.length ? [`- The feel: ${item.feel.join(', ').toLowerCase()}.`] : []),
        ...(kind === 'character' && item.tie.trim() ? [`- To [USER], [CHAR] is: ${item.tie.trim()}.`] : []),
        ...(tells && item.told ? [`- Told ${TOLD[item.told]}.`] : []),
        ...(tells && item.tense ? [`- Told in the ${item.tense} tense.`] : []),
        ...(item.mind.trim() ? [`- Always mind this: ${forAi(item.mind.trim())}`] : []),
    ];
}

/** The rest of what is being made, so every part agrees with the others. A long card is cut, not left out. */
function rest(kind: Kind, item: Making, part: Part) {
    const others = partsOf(kind, item).filter(other => other !== part && !['note', 'tags'].includes(base(other)) && item.texts[other]?.trim());
    return [
        ...(item.name.trim() ? [`[Name] ${item.name.trim()}`, ''] : []),
        ...others.flatMap(other => [`[${TITLES[base(other)]}, already written]`, cut(forAi(item.texts[other]!), isOpening(other) ? 700 : 4000), '']),
    ];
}

const languageRule = (item: Making, now: string) => (item.language.trim() ? `- Write in ${item.language.trim()}.` : now ? '- Write in the language the text is in.' : '- Write in the language of the idea.');

export function wordsFor(item: Making, part: Part) {
    return WORDS[base(part)][item.length];
}

/** The request for one part: a draft, or with `change` the text there is, changed. `chosen` is the piece to change alone. */
export function partPrompt(kind: Kind, item: Making, part: Part, change: string, chosen = '') {
    const now = item.texts[part]?.trim() ?? '';
    const which = base(part);
    const heads = asksHead(item, part, change) ? HEADS[which]! : [];
    const idea = item.idea.trim();
    const head = [
        ...fitting(kind, item),
        ...sharing(item),
        ...(idea || !item.of ? ['[The idea]', forAi(idea) || 'Anything you like. Surprise me.', ''] : []),
        ...rest(kind, item, part),
    ];
    const rules = [
        ...choices(kind, item, part),
        ...(which === 'tags' ? [] : [
            '- Concrete and specific: a detail only this one has beats a general statement. Show, do not explain.',
            '- No clichés or stock phrases (a mysterious past, eyes that hold secrets, a voice barely above a whisper), no strings of adjectives, no summing up at the end.',
        ]),
        ...(!item.name.trim() && heads.length ? ['- Choose a name that fits the place and people, not the first one that comes to mind (no Elara, Lyra, Kael, Seraphina or Thorne).'] : []),
        ...(item.name.trim() && heads.length ? ['- Keep the name given above.'] : []),
        ...(kind === 'character' ? ['- Write [CHAR] for the character and [USER] for the person who talks to them, exactly like that.'] : []),
        ...(['first', 'opening'].includes(which) ? [change ? '- Keep how actions and speech are marked.' : '- Actions between *asterisks*, speech in "quotes".'] : []),
        languageRule(item, now),
        change ? '- Keep the way it is written down (paragraphs, lists, brackets, headings), and keep anything in [[double brackets]] exactly.' : '- Plain text only: no headings, no notes.',
        '- Only the text itself: no introduction and no remarks.',
    ];
    if (chosen) {
        return [...head, `[${TITLES[which]}, the whole text]`, forAi(now), '', '[Only this piece of it changes]', forAi(chosen), '',
            `Write that piece again with this change: ${forAi(change)}`, 'Answer with the new piece alone. It must fit exactly where the old one was.', '', 'Rules:', ...rules].join('\n');
    }
    if (change) {
        return [...head, `[${TITLES[which]}, the text now]`, forAi(now), '',
            `Write it again with this change: ${forAi(change)}`, 'Keep every fact and everything the change does not touch. Keep about the same length unless the change says otherwise.', '', 'Rules:', ...rules].join('\n');
    }
    return [...head, TASKS[which], ...heads, ...(heads.length ? ['Then an empty line, then the text.'] : []), '',
        ...(now ? ['Take another way than this earlier try:', cut(forAi(now), 1500), ''] : []),
        'Rules:', `- About ${WORDS[which][item.length]} words.`, ...rules].join('\n');
}

const WHAT = { character: 'a character to talk to in a roleplay', persona: 'the persona someone plays in a roleplay', lore: 'one thing in the world of a roleplay story: a place, a thing, a group, an event or a rule' };

export function ideasPrompt(kind: Kind, item: Making) {
    const idea = item.idea.trim();
    return [
        ...fitting(kind, item), ...sharing(item),
        ...(idea ? ['[What they have so far]', forAi(idea), ''] : []),
        `Give three ideas for ${WHAT[kind]}${idea ? ', each taking what they have somewhere else' : ', as unlike each other as you can'}.`,
        'One line each, 15 to 30 words, starting with "- ". Each says who or what it is, and the one thing that makes people want to know more.',
        'Rules:', ...choices(kind, item, 'who'), '- No names, no clichés, nothing before or after the three lines.',
        languageRule(item, ''),
    ].join('\n');
}

/** The language the app shows, by its English name: notes are for the person, whatever language the card is in. */
const appLanguage = () => new Intl.DisplayNames(['en'], { type: 'language' }).of(currentLang()) ?? 'English';

export function checkPrompt(kind: Kind, item: Making) {
    const parts = partsOf(kind, item).filter(part => item.texts[part]?.trim());
    return [
        `[Name] ${item.name.trim()}`, '',
        ...parts.flatMap(part => [`[${part}]`, cut(forAi(item.texts[part]!), 5000), '']),
        `This is ${WHAT[kind]}. Read it as a strict but fair editor. Find what would make the roleplay worse: parts that contradict each other, text that decides what [USER] does or feels, empty general statements, things said twice, a way of talking that does not match the personality, mistakes.`,
        'Give the ones that matter, five at most. One line each, exactly like this:',
        'part | what is wrong, in at most 15 words | what to change, as an instruction',
        `"part" is one of: ${parts.join(', ')}. Write the other two in ${appLanguage()}. If it is good as it is, answer only: Nothing.`,
    ].join('\n');
}

export function tryPrompt(kind: Kind, item: Making, said: { you: boolean; text: string }[]) {
    const name = item.name.trim() || 'The character';
    const text = (part: Part, title: string) => (item.texts[part]?.trim() ? [`[${title}]`, cut(forAi(item.texts[part]!), 5000), ''] : []);
    const them = kind === 'persona' ? 'somebody they meet' : name;
    return {
        systemPrompt: kind === 'persona'
            ? 'You play a passer-by who meets [USER] for the first time and reacts to what can be seen and heard of them. Never speak or act for [USER].'
            : `You play [CHAR] in a roleplay with [USER]. [CHAR] is ${name}. Stay in character and never speak or act for [USER].`,
        prompt: [
            ...(kind === 'persona' ? text('persona', 'Who [USER] is') : [...text('who', 'Who [CHAR] is'), ...text('personality', 'Personality'), ...text('scenario', 'Scenario'), ...text('talk', 'How [CHAR] talks')]),
            '[So far]', ...said.slice(-8).map(line => `${line.you ? '[USER]' : them}: ${forAi(line.text)}`), '',
            `Write what ${kind === 'persona' ? 'they answer' : '[CHAR] answers'}, 40 to 100 words. Actions between *asterisks*, speech in "quotes". Only the answer. Same language as the last line.`,
        ].join('\n'),
    };
}

export function picturePrompt(kind: Kind, item: Making) {
    const part: Part = kind === 'persona' ? 'persona' : 'who';
    return [
        `[${item.name.trim()}]`, cut(forAi(item.texts[part] ?? item.idea), 4000), '',
        'Describe a portrait of this person for an image generator: one line of 20 to 40 words, comma-separated, in English. What can be seen only: age, face, hair, eyes, clothes, expression, place, light. Fully dressed, one person, upper body. No names. Only the line.',
    ].join('\n');
}
