// What the AI is asked in Create (DESIGN.md → Create): the words of each request, built from what is being made. Nothing here
// asks; create-ai.ts does. SillyTavern fills in {{macros}} in what it sends, so the AI reads and writes [CHAR] and [USER].
import { currentLang } from '../core/i18n.ts';
import { avoided, baseOf as base, createOptions } from './create-options.ts';
import { isOpening, openCharacter, PLAN, partsOf } from './create.ts';
import { currentRecap } from './story.ts';
import type { Base } from './create-options.ts';
import type { Kind, Length, Making, Part, PlanField } from './create.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupCreatePrompts(supplied: typeof deps) {
    deps = supplied;
}

const isEntry = (part: Part): part is `entry-${number}` => part.startsWith('entry-');

/** About how many words each part gets. What every message carries (who, personality, scenario) stays under about 1,500 tokens. */
const WORDS: Record<Base, Record<Length, number>> = {
    who: { short: 180, medium: 340, detailed: 540 },
    personality: { short: 130, medium: 240, detailed: 380 },
    scenario: { short: 25, medium: 45, detailed: 80 },
    talk: { short: 100, medium: 180, detailed: 300 },
    first: { short: 150, medium: 230, detailed: 350 },
    opening: { short: 150, medium: 230, detailed: 350 },
    note: { short: 25, medium: 40, detailed: 70 },
    tags: { short: 10, medium: 12, detailed: 16 },
    persona: { short: 50, medium: 90, detailed: 160 },
    lore: { short: 45, medium: 90, detailed: 160 },
};

/** How each part is called in what the AI reads. */
const TITLES: Record<Base, string> = {
    who: 'Who they are', personality: 'Personality', scenario: 'What is always true', talk: 'Example lines', first: 'First message', opening: 'Another first message',
    note: 'Note for others', tags: 'Tags', persona: 'The persona', lore: 'The entry',
};

/** What a message that opens a story must have. */
const OPENS = `- It opens on something [CHAR] does or says, in a scene already under way. Not on waking up, the weather, or who they are.
- The place through two or three exact details that [CHAR], being who they are, would notice.
- A sign that [CHAR] has a life of their own: something they were busy with before [USER] came into it.
- What [CHAR] wants from this moment, shown by what they do and never explained.
- At least two lines of speech in [CHAR]'s own way of talking, one of them a line nobody else would say.
- [USER] is there only through what [CHAR] sees and does about it. "He puts a second cup down" is right; "you sit down, tired" is wrong. Nothing [USER] does, says, thinks, feels or looks like.
- It ends on something [CHAR] does that puts weight on the moment: a thing held out, a door left open, a price named, a lie [USER] can see through. Not on a question to the player and not on [CHAR] waiting for an answer.
- Paragraphs of different lengths, and ordinary sentences between the good ones.`;

/** What each part is for and must hold: the standard a draft is written to and a card is checked against. */
const TASKS: Record<Base, string> = {
    who: `Write who [CHAR] is: the facts needed to play them in any scene. The model that plays [CHAR] reads this before every reply, so write clear reference: plain, full sentences, in the third person and the present tense. Not a story, not poetry, not a string of keywords.
It must have:
- First, one sentence that says who they are: [CHAR], their age, what they are and what they do.
- Looks: height and build, face, hair, eyes, what they usually wear and why, how they hold themselves, and one mark people remember.
- Background, as a chain of causes: what happened, what they decided because of it, and how that decision still shows today. Two or three links, not a whole biography.
- Life now: where they live, what an ordinary day is, what they are very good at, what they are bad at, and one liking or habit that has nothing to do with the story.
- People: two others by name, and what is unsettled with each of them.
- Wants: what they are after now, concrete enough to act on, and what stands in the way.
- With [USER]: what [USER] is to them, and how they treat [USER] because of it. Nothing about how [USER] looks, feels, or what [USER] did before.
How they behave and talk is written elsewhere: leave it out here.`,
    personality: `Write how [CHAR] behaves and talks: what keeps them the same person in every reply. The model reads it before every reply, so write clear reference, not a story.
It must have:
- Core: one or two sentences with their temperament and the contradiction in them, and when each side of it wins.
- In situations: five or six lines, each "When something happens: what they do and what they say". Choose moments that will come up with this person, such as meeting a stranger, being praised, being caught out, losing, being asked for help, someone they like being in trouble. Each answer must be one that only they would give.
- Underneath: what they want deep down, what they fear, what they hide, how it slips out, and one thing they say about themselves that their actions prove wrong.
- Closeness: how they are with strangers, how that changes once they trust someone, and what it takes. It goes slowly.
- Limits: what they will not do, not even for someone they love, and what they do instead.
- Voice: how long their sentences are, words and sayings they use, what they call people, how they say no, how they joke, what they talk around when it matters. End it with one short line of theirs as a sample.
Say what they do rather than what they do not do.`,
    scenario: `Write what is always true in the story between [CHAR] and [USER], in one to three plain sentences, in the present tense. The model reads it before every reply until the story ends.
It must have: where their story takes place, what [USER] is to [CHAR], what keeps bringing them together, and what is unsettled between them.
Leave out everything that is true only at the beginning, such as the hour, the weather and who stands where: the first message tells that. Nothing about what [USER] looks like, feels or will do.`,
    talk: `Write example lines that teach the model how [CHAR] sounds: three or four short exchanges. They are about the voice, not the plot, so each must fit at any point of any story: no events, no secrets told.
It must have:
- Different moods: at ease; annoyed, cold or refusing; caught off guard; kind or sincere in their own way.
- At least one where [CHAR] says no, and one where [CHAR] speaks first. Not a row of questions and answers.
- [USER]'s lines short and plain, so that the voice is all [CHAR]'s.
- [CHAR]'s answers from one to four sentences, of different lengths, speech mixed with a small action.
- Rhythm, favourite words and what is left unsaid so clear that they can be recognised without a name.
Every line starts with "[USER]: " or "[CHAR]: ", and an empty line comes between exchanges.`,
    first: `Write the first message, sent by [CHAR]. It is the most important text of all: the model copies its length, its style and its quality for the whole story.
It must have:
${OPENS}`,
    opening: `Write another first message for [CHAR], so the story can begin differently from the ones above. The situation itself is another one, not only the place: another stage of what is between them and [USER], another mood, or another need.
It must have:
${OPENS}`,
    note: 'Write a short note for someone choosing a character to talk to: what a story with [CHAR] is like, what kind of scenes it is good for, and who would enjoy it. Do not give away what they hide.',
    tags: 'Give six to ten tags people would search for (genre, setting, role, mood, kind of relationship), separated by commas, on one line.',
    persona: `Write the persona someone plays in a roleplay: what the other characters can see of [USER], or would know about them. The model reads it before every reply and treats all of it as known, so it is short and holds no secrets.
It must have:
- First, one sentence that says who they are: [USER], their age, what they are and what they do.
- Looks: what is seen first, then build, face, hair, what they usually wear, and one mark people remember.
- Manner: how they come across and how they talk.
- Known about them: one or two facts others know or easily find out, something they are good at, and something they are bad at.
In the third person and the present tense, plain sentences. The player decides everything else: no thoughts, feelings, hidden past or decisions, nothing about how others feel about [USER], and no instructions to the model.`,
    lore: `Write one lorebook entry. The model gets it only when one of its words comes up, without its title and without the other entries, so it must make sense by itself.
It must have:
- First sentence: its full name and what it is, as in "Gull Street is the ...".
- Then only what changes a scene: what is seen and heard there, who is involved and what they want, how it works, what happens to someone who gets it wrong. The most important first.
- One or two ties to other people, places or things of this world, by their names.
- Something unsettled that a story can use.
One matter only. Plain statements in the present tense: not a scene, not a tale, no "legend has it", no praise. Nothing about [USER]. If there is a secret about it that has an entry of its own, say here only what people generally know.`,
};

/** How the longer parts are laid out: their headings, for the AI to find things by. */
const HEADINGS: Partial<Record<Base, { first: string; list: string[] }>> = {
    who: { first: 'the opening sentence, then ', list: ['Looks', 'Background', 'Life now', 'People', 'Wants', 'With [USER]'] },
    personality: { first: '', list: ['Core', 'In situations', 'Underneath', 'Closeness', 'Limits', 'Voice'] },
    persona: { first: 'the opening sentence, then ', list: ['Looks', 'Manner', 'Known about them'] },
};

/** The layout of a part as a rule, or undefined when it is running text. With your own instruction the headings are its own. */
function layoutOf(item: Making, part: Part) {
    const own = createOptions().parts[base(part)]?.task;
    const found = HEADINGS[base(part)];
    if (item.of || item.form !== 'sections' || !found) return undefined;
    return `Lay it out as ${own ? '' : found.first}short sections: a heading on its own line${own ? '' : ` (${found.list.map(one => `"${one}:"`).join(', ')})`}, its text under it in full sentences${base(part) === 'personality' && !own ? ' (under "In situations:" one line for each, starting with "- ")' : ''}, an empty line between sections. The headings are in the language of the text.`;
}
/** How many headings a part is checked for. */
export const headingsOf = (item: Making, part: Part) => (layoutOf(item, part) && !createOptions().parts[base(part)]?.task ? HEADINGS[base(part)]!.list.length : 0);

/** The one entry every message has. */
const OVERVIEW = `Write the overview of this world: the one entry the model reads before every reply, so it is short.
It must have:
- First sentence: the name of this world or place and what kind of world it is.
- Its mood, and how people live there.
- The rules that always hold, plainly said, and what happens to someone who breaks them.
- The most important people and places by name, in a few words each. Their details are in entries of their own.
- What is changing or about to break.
Plain statements in the present tense: not a scene, not a tale, no praise. Nothing about [USER], and no secrets: what is said here is always known.`;

/** What a part is asked for with: your own instruction, or the built-in one. */
const taskOf = (item: Making, part: Part) => {
    const own = createOptions().parts[base(part)]?.task?.trim();
    return own ? forAi(own) : item.entries[part]?.always ? OVERVIEW : TASKS[base(part)];
};
/** The built-in texts as the settings show them. */
export const builtInTask = (which: Base) => fromAi(TASKS[which]);
export const builtInCraft = () => fromAi(CRAFT);
export const builtInWords = (which: Base, length: Length) => WORDS[which][length];

/** The lines a first draft starts with when there is no plan, so the name and the rest can be read from it. */
const HEADS: Partial<Record<Base, string[]>> = {
    who: ['First line exactly "Name: " and the character\'s name.'],
    persona: ['First line exactly "Name: " and their name.', 'Second line exactly "Title: " and two to four words for what they are.'],
    lore: ['First line exactly "Name: " and what it is called.', 'Second line exactly "Words: " and three to six words or short names, separated by commas, that people would say when it comes up.'],
};

const CRAFT = `You are a professional author of character cards, personas and lorebooks for roleplay. You write for two readers at once: the model that plays from your text, and the person who plays with it.
How you work:
- What is always read (who somebody is, how they behave, a lorebook entry) is reference: exact, plain sentences nobody can misread. The fine writing goes into first messages and example lines, because the model copies what it sees there.
- Causes before traits. What happened to them explains what they fear, what they fear explains how they act.
- Behaviour beats adjectives. "Counts the exits before sitting down" is worth more than "cautious".
- Specific beats general: names, objects, prices, places. If a line would fit a hundred other people, it is cut.
- People are uneven: small faults, a liking that serves no purpose, a gap between what they say and what they do.
- Every fact has one place. Parts agree with each other and do not repeat each other.
- The story needs room: open questions, unfinished business, reasons to come back.
- [USER] belongs to the player. Nobody else decides what [USER] does, says, thinks or feels.
- You write like a person: sentences of different lengths, everyday words, nothing in threes for the sound of it, no wise line at the end of a paragraph.
You answer with the text you are asked for and nothing else.`;
export const systemPrompt = () => forAi(createOptions().craft.trim()) || CRAFT;

/** The change that holds a text against what its part must have. */
const STANDARD = 'Bring it up to a professional standard: add what is missing from the list above, make vague lines specific, turn bare traits into behaviour, cut what repeats. It may get longer.';

export const CHANGES = {
    'All a good one has': STANDARD,
    Shorter: 'Make it shorter, about half as long. Keep what is most particular and cut what could be said of anyone.',
    Longer: 'Make it about half as long again, by adding concrete detail that tells something new, not by saying the same in more words.',
    Livelier: 'Make it livelier: exact details, actions and a voice of its own in place of general statements.',
    Clearer: 'Make it clearer: plain sentences, one thing at a time, nothing said twice, no contradictions.',
    'More detail': 'Add concrete detail where it is thin, so there is more to play with.',
    'Fewer clichés': 'Take out clichés, stock phrases and empty adjectives. Put something particular to them in their place, or nothing.',
    'Fix mistakes': 'Fix spelling, grammar, punctuation and formatting. Change nothing else.',
};

/** The change the second look asks for: what it found, and with `whole` the standard as well. */
export const mendWords = (faults: string[], whole: boolean) => [
    ...faults,
    ...(whole ? [STANDARD] : []),
].join(' ');

/** Whether the answer starts with a name and the rest: only a first draft of something new does. */
export const asksHead = (item: Making, part: Part, change: string) => !change && !item.of && !isEntry(part) && !Object.keys(item.plan).length && !!HEADS[base(part)];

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

const MARKS = {
    asterisks: '- Actions between *asterisks*, speech in "quotes". Keep to it from the first line to the last.',
    prose: '- Written like a novel: actions as plain text without asterisks, speech in "quotes". Keep to it from the first line to the last.',
};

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

/** Each question of the plan, as the AI is asked it. */
const QUESTIONS: Record<PlanField, string> = {
    concept: 'who they are in one sentence, with the thing that makes people want to know more',
    looks: 'age, build, face, what they wear and why, and the one mark people remember',
    past: 'what happened to them, what they decided because of it, and how that still decides how they act',
    known: 'one or two things about them that others know or easily find out',
    wants: 'what they are after right now, concrete enough to act on, and what stands in the way',
    fears: 'what they are afraid of, and what they do so that it does not happen',
    hides: 'what they keep from everyone, why, and how it slips out',
    clash: 'two things in them that do not fit together, and what they say about themselves that is not true',
    own: 'one liking or habit that has nothing to do with any of this',
    voice: 'how long their sentences are, words they use, what they call people, how they say no, with one short line as an example',
    tie: 'who [USER] is to them, what keeps bringing them together, and what is unsettled between the two',
    start: 'the situation of the first message: where, what [CHAR] is in the middle of, and what has just gone wrong',
    good: 'two things they are good at that others can see',
    bad: 'two things they are bad at that can get them into trouble',
    noticed: 'how they come across to a stranger, and how they talk',
};

/** The plan, for every part that is written from it. */
function planned(kind: Kind, item: Making, part: Part) {
    if (isEntry(part)) {
        const one = item.entries[part];
        return [
            '[The entries of this lorebook]',
            ...Object.values(item.entries).map(entry => `- ${entry!.name}: ${forAi(entry!.about)}`),
            '', `[The one to write now] ${one?.name}: ${forAi(one?.about ?? '')}`,
            '',
        ];
    }
    const lines = kind === 'lore' ? [] : PLAN[kind].filter(field => item.plan[field]?.trim()).map(field => `- ${field}: ${forAi(item.plan[field]!.trim())}`);
    return lines.length ? ['[The plan. Every part follows it]', ...lines, ''] : [];
}

/** Asks for the plan of a character or a persona; with `change`, for the plan there is, changed. */
export function planPrompt(kind: Exclude<Kind, 'lore'>, item: Making, change: string) {
    const now = planned(kind, item, kind === 'character' ? 'who' : 'persona');
    // A name typed before there was a plan is kept; a different plan is about somebody else.
    const named = item.name.trim() && (change || !now.length) ? item.name.trim() : '';
    return [
        ...fitting(kind, item), ...sharing(item),
        '[The idea]', forAi(item.idea.trim()) || 'Anything you like. Surprise me.', '',
        ...(named ? [`[Name] ${named}`, ''] : []), ...now,
        change ? `Make this plan again with this change: ${forAi(change)}. Keep the rest.`
            : `Plan ${WHAT[kind]}. ${now.length ? 'Go another way than the plan above. ' : ''}Think of three different takes on the idea, then choose the one with the strongest contradiction and the most to play with. Keep everything the idea says.`,
        'Answer with exactly these lines, each "word: text", one or two sentences each:',
        'name: a name that fits the place and the people',
        ...(kind === 'persona' ? ['title: two to four words for what they are'] : []),
        ...PLAN[kind].map(field => `${field}: ${QUESTIONS[field]}`),
        '', 'Rules:', ...choices(kind, item, 'who'),
        ...(named ? ['- Keep the name.'] : ['- The name is one that people of that place, time and language really have, first and last. Not the first that comes to mind, and none of these: Elara, Lyra, Kael, Seraphina, Thorne.']),
        kind === 'character' ? '- The lines must need each other: the past explains the fear, the fear blocks the want, the secret makes the tie to [USER] matter.' : '- Only what others can see, hear or find out about them. What they think, feel and hide is the player\'s.',
        '- Specific and concrete. No clichés, no chosen ones, no amnesia unless the idea has it.',
        languageRule(item, ''), '- Only the words before the colons (name, concept and so on) stay in English.',
    ].join('\n');
}

/** Asks for the entries of a lorebook. `known` is what the lorebook it goes in already has. */
export function bookPrompt(item: Making, count: number, known: string[], change: string) {
    const now = Object.values(item.entries).map(entry => `- ${entry!.name}: ${forAi(entry!.about)}`);
    return [
        ...fitting('lore', item), ...sharing(item),
        '[The idea]', forAi(item.idea.trim()) || 'Anything you like. Surprise me.', '',
        ...(known.length ? ['[Already in this lorebook. Fit in with it and do not repeat it]', ...known, ''] : []),
        ...(now.length ? [change ? '[The plan now]' : '[An earlier plan. Go another way]', ...now, ''] : []),
        change ? `Make the plan again with this change: ${forAi(change)}. Keep the rest.` : `Plan ${known.length ? `${count} more entries for this lorebook` : `a lorebook of ${count} entries`}.`,
        ...(known.length ? [] : ['The first entry is the overview: the world in short, its mood and its rules.']),
        'A good lorebook covers what comes up in play: places people go, people and groups with something to gain, things and customs of everyday life, one or two rules of this world, one event that still matters, one trouble that is growing. Choose what this idea needs. Each entry is about one matter only.',
        'If the world has a secret, it gets an entry of its own, with the words that only come up when somebody is close to it. The other entries do not give it away.',
        ...(known.length ? [] : ['First a line exactly "Lorebook: " and a short name for this world.']),
        `Then one line for each entry, ${count} lines, exactly like this:`,
        'name | what it is and why it matters, 15 to 30 words | three to six words that bring it up, separated by commas',
        'Rules:', ...choices('lore', item, 'lore'),
        '- The entries belong together: each one is tied to at least one other by name.',
        '- The words are what people really say in a scene: its name, its short name, what it is called in the street, one and many of it. No word so common that it comes up all the time (man, city, night, magic).',
        '- Specific and concrete, no clichés. Nothing before or after the lines.',
        languageRule(item, ''),
    ].join('\n');
}

/** The rest of what is being made, so every part agrees with the others. A long card is cut, not left out. */
function rest(kind: Kind, item: Making, part: Part) {
    // The plan already says what a new lorebook's other entries are; all their texts would be too long.
    const others = isEntry(part) ? [] : partsOf(kind, item).filter(other => other !== part && !['note', 'tags'].includes(base(other)) && item.texts[other]?.trim());
    return [
        ...(item.name.trim() && !isEntry(part) ? [`[Name] ${item.name.trim()}`, ''] : []),
        ...planned(kind, item, part),
        ...others.flatMap(other => [`[${TITLES[base(other)]}, already written]`, cut(forAi(item.texts[other]!), isOpening(other) ? 700 : 4000), '']),
    ];
}

const languageRule = (item: Making, now: string) => (item.language.trim() ? `- Write in ${item.language.trim()}.` : now ? '- Write in the language the text is in.' : '- Write in the language of the idea.');

export function wordsFor(item: Making, part: Part) {
    return createOptions().parts[base(part)]?.words || WORDS[base(part)][item.length];
}

/** The request for one part: a draft, or with `change` the text there is (`text`), changed. `chosen` is the piece to change alone. */
export function partPrompt(kind: Kind, item: Making, part: Part, change: string, chosen = '', text = item.texts[part] ?? '') {
    const now = text.trim();
    const which = base(part);
    const heads = asksHead(item, part, change) ? HEADS[which]! : [];
    const layout = change ? undefined : layoutOf(item, part);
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
            '- Concrete and specific: a detail only this one has beats a general statement.',
            '- No strings of adjectives, no "not this, but that", no summing up at the end.',
            // The built-in list would only put these words into the plain parts' heads; the second look finds them there.
            ...(['first', 'opening', 'talk'].includes(which) || createOptions().avoid.trim() ? [`- Never use these or anything like them (… stands for any words): ${avoided().map(phrase => phrase.replace(/\*/g, '…')).join('; ')}.`] : []),
        ]),
        ...(!item.name.trim() && heads.length ? ['- Choose a name that people of that place, time and language really have, not the first one that comes to mind.'] : []),
        ...(item.name.trim() && heads.length ? ['- Keep the name given above.'] : []),
        ...(kind === 'character' ? ['- Write [CHAR] for the character and [USER] for the person who talks to them, exactly like that.'] : []),
        ...(['first', 'opening', 'talk'].includes(which) ? [change ? '- Keep how actions and speech are marked.' : MARKS[createOptions().marks]] : []),
        languageRule(item, now),
        change ? '- Keep the way it is written down (paragraphs, lists, brackets, headings), and keep anything in [[double brackets]] exactly.' : layout ? `- ${layout}` : '- Plain running text: no headings, no lists, no notes.',
        '- Only the text itself: no introduction and no remarks.',
    ];
    if (chosen) {
        return [...head, `[${TITLES[which]}, the whole text]`, forAi(now), '', '[Only this piece of it changes]', forAi(chosen), '',
            `Write that piece again with this change: ${forAi(change)}`, 'Answer with the new piece alone. It must fit exactly where the old one was.', '', 'Rules:', ...rules].join('\n');
    }
    if (change && now) {
        return [...head, `[${TITLES[which]}, the text now]`, forAi(now), '',
            ...(change.includes(STANDARD) ? ['What this text is for and must have:', taskOf(item, part), '', ...(layoutOf(item, part) ? [layoutOf(item, part)!, ''] : [])] : []),
            `Write it again with this change: ${forAi(change)}`, 'Keep every fact and everything the change does not touch. Keep about the same length unless the change says otherwise.', '', 'Rules:', ...rules].join('\n');
    }
    return [...head, taskOf(item, part), ...heads, ...(heads.length ? ['Then an empty line, then the text.'] : []), '',
        ...(change ? [`Mind this above all: ${forAi(change)}`, ''] : []),
        ...(now ? ['Take another way than this earlier try:', cut(forAi(now), 1500), ''] : []),
        'Rules:', `- About ${wordsFor(item, part)} words.`, ...rules].join('\n');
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
        ...(kind === 'character' ? parts.length < 5 ? [`Empty: ${(['who', 'personality', 'scenario', 'talk', 'first'] as Part[]).filter(part => !parts.includes(part)).join(', ')}. That is fine when another part says it.`, ''] : [] : []),
        `This is ${WHAT[kind]}. Read it as a strict but fair editor.`,
        `What a good one has: ${kind === 'persona' ? 'looks, manner, one or two things others know, something they are good and bad at, and nothing others could not see or find out' : 'a past that explains what they fear and want, something hidden, a contradiction, traits shown as what they do in situations, limits, a tie to [USER], a voice of its own, example lines that would fit any story, a scenario that stays true to the end, and a first message that starts in the middle, never acts for [USER] and ends on something that makes an answer needed'}.`,
        'Find what is missing from that, and what would make the roleplay worse: parts that contradict each other, text that decides what [USER] does or feels, empty general statements, things said twice, worn-out phrases, a way of talking that does not match the personality, mistakes.',
        'Give the ones that matter, six at most. One line each, exactly like this:',
        'part | what is wrong, in at most 15 words | what to change, as an instruction',
        `"part" is one of: ${partsOf(kind, item).join(', ')}. Write the other two in ${appLanguage()}. If it is good as it is, answer only: Nothing.`,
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
            `Write what ${kind === 'persona' ? 'they answer' : '[CHAR] answers'}, 40 to 100 words. Only the answer. Same language as the last line.`, MARKS[createOptions().marks],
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
