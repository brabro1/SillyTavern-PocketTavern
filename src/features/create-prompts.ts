// What the AI is asked in Create (DESIGN.md → Create): the words of each request, built from what is being made. Nothing here
// asks; create-ai.ts does. SillyTavern fills in {{macros}} in what it sends, so the AI reads and writes [CHAR] and [USER].
import { currentLang } from '../core/i18n.ts';
import { isOpening, openCharacter, PLAN, partsOf } from './create.ts';
import { currentRecap } from './story.ts';
import type { Kind, Length, Making, Part, PlanField } from './create.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupCreatePrompts(supplied: typeof deps) {
    deps = supplied;
}

type Base = Exclude<Part, `opening-${number}` | `entry-${number}`> | 'opening';
const base = (part: Part): Base => (isOpening(part) ? 'opening' : isEntry(part) ? 'lore' : part);
const isEntry = (part: Part): part is `entry-${number}` => part.startsWith('entry-');

const WORDS: Record<Base, Record<Length, number>> = {
    who: { short: 150, medium: 300, detailed: 550 },
    personality: { short: 120, medium: 250, detailed: 450 },
    scenario: { short: 50, medium: 90, detailed: 150 },
    talk: { short: 100, medium: 200, detailed: 320 },
    first: { short: 120, medium: 230, detailed: 400 },
    opening: { short: 120, medium: 230, detailed: 400 },
    note: { short: 25, medium: 40, detailed: 70 },
    tags: { short: 10, medium: 12, detailed: 16 },
    persona: { short: 90, medium: 180, detailed: 320 },
    lore: { short: 50, medium: 110, detailed: 200 },
};

/** How each part is called in what the AI reads. */
const TITLES: Record<Base, string> = {
    who: 'Who they are', personality: 'Personality', scenario: 'Scenario', talk: 'Example lines', first: 'First message', opening: 'Another first message',
    note: 'Note for others', tags: 'Tags', persona: 'The persona', lore: 'The entry',
};

/** What each part is for and must hold: the standard a draft is written to and a card is checked against. */
const TASKS: Record<Base, string> = {
    who: `Write who [CHAR] is: the facts another writer needs to play them in any scene. The model that plays [CHAR] reads this before every reply, so every line must be useful to it.
It must have:
- One sentence first that says who they are: name as [CHAR], age, what they are, what they do.
- Looks: height and build, face, hair, eyes, what they usually wear, how they move, and one or two marks people remember.
- Background: two or three events that made them who they are now, each with what it left in them.
- Life now: where they live, what a normal day is, what they are good at and bad at.
- People: two or three others in their life by name, and how things stand between them.
- What they want now, and what stands in the way.
- Where they and [USER] stand.
Leave out how they behave and talk: that is written elsewhere.`,
    personality: `Write how [CHAR] behaves: the part that keeps them the same person in every reply.
It must have:
- Four to six traits, each with how it shows in what they do ("Proud: pays for everyone, then skips meals"), never a bare list of adjectives.
- The contradiction in them, and when each side wins.
- What they want deep down, what they fear, and what they hide; how the hidden thing slips out.
- With strangers, with people they trust, and with [USER]: three different ways of being, and what moves them from one to the next.
- When angry, when hurt, when happy, when alone.
- Likes, dislikes and two small habits.
- How they talk: pace, favourite words, what they avoid saying, how they show feelings without naming them.
- What they would never do.`,
    scenario: `Write the situation the story starts in, in the present tense.
It must have: where and when; why [CHAR] and [USER] are both there; what each of them needs from it; what is unsettled between them; what is about to happen if nobody acts. Leave the outcome open.`,
    talk: `Write example lines that teach the model how [CHAR] sounds: four short exchanges.
They must be in four different moods: at ease, under pressure, caught off guard, and close to something they hide. Each answer of [CHAR] is one to four sentences and mixes speech with a small action. Rhythm, favourite words and what is left unsaid must be so clear that they can be recognised without a name. No exchange repeats a fact from the card just to say it.
Every line starts with "[USER]: " or "[CHAR]: ", and an empty line comes between exchanges.`,
    first: `Write the first message, sent by [CHAR]. It sets the length, style and quality of the whole story, because the model copies it.
It must have:
- A start in the middle of something [CHAR] is doing. No waking up, no weather report, no introduction of who they are.
- The place through two or three exact details of different senses.
- What [CHAR] wants from this moment, shown by what they do.
- Their own way of talking, in at least two lines of speech.
- An end that hands [USER] something to answer, decide or act on.
Never say what [USER] does, thinks, feels, says or looks like.`,
    opening: `Write another first message for [CHAR], so the story can begin differently from the ones above: another place, another time or another stage of what is between them and [USER]. Same standard: start in the middle of something, two or three exact details, what [CHAR] wants shown by what they do, their own way of talking, and an end [USER] can answer or act on. Never say what [USER] does, thinks, feels or says.`,
    note: 'Write a short note for someone choosing a character to talk to: what a story with [CHAR] is like, what kind of scenes it is good for, and who would enjoy it. Do not give away what they hide.',
    tags: 'Give six to ten tags people would search for (genre, setting, role, mood, kind of relationship), separated by commas, on one line.',
    persona: `Write the persona someone plays in a roleplay: what the other characters can see and know, so they can react to it.
It must have:
- One sentence first that says who they are: [USER], age, what they are, what they do.
- Looks: build, face, hair, eyes, clothes, and what people notice first.
- Manner: how they come across to strangers, how they talk.
- Background in two or three facts others could know or find out.
- What they are good at, and what they are bad at.
- What they want.
Write about them as [USER], in the third person. The player decides everything else: no feelings, thoughts or decisions made for them, nothing about how others must treat them.`,
    lore: `Write one lorebook entry. It is put before the model only when its words come up, alone and without the rest of the lorebook, so it must make sense by itself.
It must have:
- First sentence: its full name and what it is.
- Then the facts a scene needs: what is seen, heard or known there, who is involved, how it works.
- How it ties to other people, places and things of this world, by their names.
- What is at stake or unsettled about it, so a story can use it.
- What only few know, marked as such, if there is something.
Facts in the present tense, not a scene and not a tale. Nothing about [USER]. No "legend has it", no praise.`,
};

/** How the longer parts are laid out. */
const LAYOUT: Partial<Record<Base, string>> = {
    who: 'Lay it out as the opening sentence, then short sections: a heading on its own line ("Looks:", "Background:", "Life now:", "People:", "Wants:", "With [USER]:"), its text under it, an empty line between sections.',
    personality: 'Lay it out as short sections: a heading on its own line ("Traits:", "Contradiction:", "Wants, fears, hides:", "With others:", "Moods:", "Likes and dislikes:", "How they talk:", "Never:"), lines starting with "- " under it, an empty line between sections.',
    persona: 'Lay it out as the opening sentence, then short sections: a heading on its own line ("Looks:", "Manner:", "Background:", "Good at:", "Bad at:", "Wants:"), its text under it, an empty line between sections.',
};

/** The lines a first draft starts with when there is no plan, so the name and the rest can be read from it. */
const HEADS: Partial<Record<Base, string[]>> = {
    who: ['First line exactly "Name: " and the character\'s name.'],
    persona: ['First line exactly "Name: " and their name.', 'Second line exactly "Title: " and two to four words for what they are.'],
    lore: ['First line exactly "Name: " and what it is called.', 'Second line exactly "Words: " and three to six words or short names, separated by commas, that people would say when it comes up.'],
};

export const SYSTEM = `You are a professional author of character cards, personas and lorebooks for roleplay. Yours are known for people who feel real after a hundred messages.
What you know about the craft:
- A person is made of what they want, what they fear, what they hide, and a contradiction between two of those.
- Behaviour beats adjectives. "Counts the exits before sitting down" is worth more than "cautious".
- Specific beats general: names, objects, prices, places, dates. If a line would fit a hundred other characters, it is cut.
- Every part agrees with every other part, and none repeats another.
- The story needs room: open questions, unfinished business, reasons to come back.
- [USER] belongs to the player. Nobody else decides what [USER] does, says or feels.
You answer with the text you are asked for and nothing else.`;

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
    looks: 'age, build, face, clothes, and the one thing people remember',
    past: 'the event that still decides how they act',
    wants: 'what they want right now, concrete enough to act on, and what stands in the way',
    fears: 'what they are afraid of, and what they do to avoid it',
    hides: 'what they keep from everyone, and how it slips out',
    clash: 'two things in them that do not fit together',
    voice: 'how they talk: pace, favourite words, what they never say, with one short line as an example',
    tie: 'who [USER] is to them, and what is unfinished between the two',
    start: 'where the story opens, what is happening, and what is about to go wrong',
    good: 'two or three things they are good at',
    bad: 'two or three things they are bad at, that can get them into trouble',
    noticed: 'what other people notice about them first, and what they get wrong about them',
};

/** The plan, for every part that is written from it. */
function planned(kind: Kind, item: Making, part: Part) {
    if (isEntry(part)) {
        const one = item.entries[part];
        return [
            '[The entries of this lorebook]',
            ...Object.values(item.entries).map(entry => `- ${entry!.name}: ${forAi(entry!.about)}`),
            '', `[The one to write now] ${one?.name}: ${forAi(one?.about ?? '')}`,
            ...(one?.always ? ['It is the overview every message has: the world in short, its mood and its rules. Name the most important people and places, and leave the details to their own entries.'] : []),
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
        ...(named ? ['- Keep the name.'] : ['- Not the first name that comes to mind (no Elara, Lyra, Kael, Seraphina or Thorne).']),
        '- The lines must need each other: the past explains the fear, the fear blocks the want, the secret makes the tie to [USER] matter.',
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
        'A good lorebook covers what comes up in play: places people go, people and groups with something to gain, things and customs of everyday life, one or two rules of this world, one event that still matters, one trouble that is growing. Choose what this idea needs.',
        ...(known.length ? [] : ['First a line exactly "Lorebook: " and a short name for this world.']),
        `Then one line for each entry, ${count} lines, exactly like this:`,
        'name | what it is and why it matters, 15 to 30 words | three to six words that bring it up, separated by commas',
        'Rules:', ...choices('lore', item, 'lore'),
        '- The entries belong together: each one is tied to at least one other by name.',
        '- The words are what people really say in a scene: its name, its short name, what it is called in the street. No word so common that it comes up all the time (man, city, night).',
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
    return WORDS[base(part)][item.length];
}

/** The request for one part: a draft, or with `change` the text there is, changed. `chosen` is the piece to change alone. */
export function partPrompt(kind: Kind, item: Making, part: Part, change: string, chosen = '') {
    const now = item.texts[part]?.trim() ?? '';
    const which = base(part);
    const heads = asksHead(item, part, change) ? HEADS[which]! : [];
    const layout = !item.of && !change && item.form === 'sections' ? LAYOUT[which] : undefined;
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
        change ? '- Keep the way it is written down (paragraphs, lists, brackets, headings), and keep anything in [[double brackets]] exactly.' : layout ? `- ${layout} The headings are in the language of the text.` : '- Plain running text: no headings, no lists, no notes.',
        '- Only the text itself: no introduction and no remarks.',
    ];
    if (chosen) {
        return [...head, `[${TITLES[which]}, the whole text]`, forAi(now), '', '[Only this piece of it changes]', forAi(chosen), '',
            `Write that piece again with this change: ${forAi(change)}`, 'Answer with the new piece alone. It must fit exactly where the old one was.', '', 'Rules:', ...rules].join('\n');
    }
    if (change && now) {
        return [...head, `[${TITLES[which]}, the text now]`, forAi(now), '',
            ...(change.includes(STANDARD) ? ['What this text is for and must have:', TASKS[which], ''] : []),
            `Write it again with this change: ${forAi(change)}`, 'Keep every fact and everything the change does not touch. Keep about the same length unless the change says otherwise.', '', 'Rules:', ...rules].join('\n');
    }
    return [...head, TASKS[which], ...heads, ...(heads.length ? ['Then an empty line, then the text.'] : []), '',
        ...(change ? [`Mind this above all: ${forAi(change)}`, ''] : []),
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
        ...(kind === 'character' ? parts.length < 5 ? [`Empty: ${(['who', 'personality', 'scenario', 'talk', 'first'] as Part[]).filter(part => !parts.includes(part)).join(', ')}. That is fine when another part says it.`, ''] : [] : []),
        `This is ${WHAT[kind]}. Read it as a strict but fair editor.`,
        `What a good one has: ${kind === 'persona' ? 'looks, manner, background, strengths and weaknesses, a wish, and room for the player' : 'a clear want, a fear, something hidden, a contradiction, traits shown as behaviour, a tie to [USER], a voice of its own, and a first message that hands [USER] something to do'}.`,
        'Find what is missing from that, and what would make the roleplay worse: parts that contradict each other, text that decides what [USER] does or feels, empty general statements, things said twice, a way of talking that does not match the personality, mistakes.',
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
