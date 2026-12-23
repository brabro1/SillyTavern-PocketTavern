// The assistant with a character or a persona (DESIGN.md → The assistant → With a character or a persona): what it is told about
// them, what an answer means for their parts, and saving one part through SillyTavern as the guided page does (create-save.ts).
import { fromAi, forAi } from '../create-prompts.ts';
import { findCharacter, findPersona, save } from '../create-save.ts';
import { copyToChange, isOpening, partTitle, shown, written } from '../create.ts';
import { weigh } from '../story-text.ts';
import { MAKE, MARKS, PROPOSE_CARD, TALK } from './answer.ts';
import { latest } from './ask-book.ts';
import { CHANGED, deps, GONE, isHeavy } from './topic.ts';
import type { Found, Making, Part } from '../create.ts';
import type { Asked, Change, Handler, Topic } from './topic.ts';

const GOOD = {
    character: `You help someone improve a character for roleplay: the card an AI reads before every reply to play them. What each part is for:
- who: the facts. Looks, background as causes, life now, people, what they want, what the player is to them. Plain reference, no story.
- personality: how they act and talk. What they do in situations, what they hide, limits, voice. Behaviour, not adjectives.
- scenario: what stays true in the whole story, in one to three sentences. Never the first scene.
- talk: example lines that teach the voice, not the plot.
- first and each opening: a first message. It starts in the middle of a scene, has lines of speech, never speaks or acts for [USER], and ends on something to answer.
- note: for people who choose a character; the AI never reads it. tags: words people search for, with commas between them.
who, personality and scenario are sent with every message, so every line must be worth its place. A fact stands in one part only.`,
    persona: `You help someone improve their persona for roleplay: what the other characters can see or would know of the player. Looks, manner, one or two things others know, something they are good and bad at. Short, plain, in the third person. No thoughts, feelings or secrets: those are the player's to play. The part "title" is two to four words for what they are.`,
};
const HOLD = 'Specific beats general, plain words beat pretty ones, no worn-out phrases. Write in the language the text is in, and talk in the language you are spoken to. Say what you think is weak and why, and be brief.';

/** The one that is talked about, as SillyTavern had it when it was last read. */
let now: { topic: string; found: Found } | null = null;
const kindOf = (topic: Topic) => topic.kind as 'character' | 'persona';
export const cardOf = (topic: Topic) => (now?.topic === `${topic.kind} ${topic.id}` ? now.found : null);
export async function readCard(topic: Topic) {
    const found = await (topic.kind === 'character' ? findCharacter(topic.id) : findPersona(topic.id));
    now = found && { topic: `${topic.kind} ${topic.id}`, found };
    return found;
}

/** Other names models use for the parts. */
const NAMES: Record<string, string> = { description: 'who', greeting: 'first', 'first message': 'first', first_message: 'first', first_mes: 'first', examples: 'talk', 'example lines': 'talk', mes_example: 'talk', notes: 'note', creator_notes: 'note', opening: 'opening-new', 'opening-new': 'opening-new' };
/** An opening's number changes when one before it goes, so a change finds its opening by the text it was about. */
const partIn = (item: Pick<Found, 'openings' | 'texts'>, part: string, text: string | undefined) => (isOpening(part as Part) ? item.openings.find(one => (item.texts[one] ?? '') === text) : part as Part);
const textIn = (found: Found, part: string) => (part === 'title' ? found.title : found.texts[part as Part] ?? '');
const partsIn = (topic: Topic, found: Found) => (topic.kind === 'persona' ? ['title', 'persona'] : ['who', 'personality', 'scenario', 'talk', 'first', ...found.openings, 'note', 'tags']);

function questionAbout(topic: Topic, found: Found, asked: Asked) {
    const told = forAi([GOOD[kindOf(topic)], HOLD, asked.talk ? TALK : `${PROPOSE_CARD}\n\n${MAKE}`, MARKS, asked.mind].filter(Boolean).join('\n\n'));
    let room = asked.room - weigh(told) - weigh(asked.words) - weigh(asked.card) - 200;
    const before = latest(asked.said.map(turn => `${turn.you ? 'Them' : 'You'}: ${turn.text}`), room * 0.25);
    const story = latest(asked.chat, room * 0.3);
    for (const line of [...before, ...story]) room -= weigh(line) + 2;
    const parts = partsIn(topic, found);
    // Everything goes along; when it does not fit, the longest texts are cut and say so.
    const texts = parts.map(part => textIn(found, part).trim());
    let most = Math.max(...texts.map(text => text.length), 1);
    while (most > 400 && texts.reduce((sum, text) => sum + weigh(text.slice(0, most)) + 12, 0) > room) most *= 0.8;
    const card = parts.map((part, i) => `[${part}]\n${texts[i].length > most ? `${texts[i].slice(0, most)}…\n(cut here: do not rewrite this part)` : texts[i] || '(empty)'}`);
    const cutParts = new Set(parts.filter((_, i) => texts[i].length > most));
    const prompt = [
        `<${topic.kind} name="${found.name.replaceAll('"', "'")}">\n${card.join('\n\n')}\n</${topic.kind}>`,
        asked.card ? `<character>\n${asked.card}\n</character>` : '',
        story.length ? `<chat>\nThe latest messages of the story:\n${story.join('\n')}\n</chat>` : '',
        before.length ? `What was said before:\n${before.join('\n\n')}` : '',
        `They say now:\n${asked.words}`,
    ].filter(Boolean).join('\n\n');
    return { systemPrompt: told, prompt: forAi(prompt), cutParts };
}

/** Saves what `edit` changes of the one as it is now, and reads it again. */
async function rewrite(topic: Topic, edit: (item: Making) => string) {
    const found = await readCard(topic);
    if (!found) return GONE;
    const item = copyToChange(found);
    const wrong = edit(item);
    if (wrong) return wrong;
    if (!await save(kindOf(topic), item)) return 'It could not be saved. Try again.';
    await readCard(topic);
    return '';
}

/** A part as a card of a change shows it: names where SillyTavern puts them. */
export const partShown = (topic: Topic, text: string) => shown(kindOf(topic), { name: cardOf(topic)?.name ?? '' }, text);
export const partWritten = (topic: Topic, text: string) => written(kindOf(topic), { name: cardOf(topic)?.name ?? '' }, text);
/** The text a change is about as it is now, or null when it is gone. */
export function partNow(topic: Topic, change: Change): string | null {
    const found = cardOf(topic);
    const part = found && partIn(found, change.part!, change.target);
    return part ? textIn(found, part) : null;
}

/** A name no opening has, also not one that was just taken away. */
const nextOpening = (item: Making) => `opening-${Math.max(0, ...Object.keys(item.texts).filter(part => part.startsWith('opening-')).map(part => Number(part.slice(8)))) + 1}` as Part;

export const cardTopic = (topic: Topic): Handler => ({
    session: asked => {
        const found = cardOf(topic)!;
        const macros = Object.values(found.texts).join(' ');
        const { cutParts, ...question } = questionAbout(topic, found, asked);
        return {
            macros,
            question: () => question,
            change: block => {
                if (block.op === 'note') return null;
                const wanted = NAMES[block.part] ?? block.part;
                const part = block.op === 'new' ? 'opening-new' : wanted;
                const known = partsIn(topic, found).includes(part) || (part === 'opening-new' && topic.kind === 'character' && block.op !== 'delete');
                const change: Change = { op: part === 'opening-new' ? 'new' : block.op, name: partTitle(part), part, target: textIn(found, part), set: {}, state: 'open' };
                if (!known) return { ...change, name: block.part || block.id, why: 'It names a part that is not here.' };
                if (block.op === 'delete') return isOpening(part as Part) ? { ...change, heavy: true } : { ...change, why: 'Only another opening can be taken away.' };
                if (!block.content?.trim()) return null;
                if (cutParts.has(part)) return { ...change, why: 'It could not read all of this part. Let it read more in its settings.' };
                const was = textIn(found, part);
                change.content = partWritten(topic, fromAi(block.content.trim(), macros));
                if (change.content.trim() === was.trim()) return null;
                change.heavy = change.op === 'change' && isHeavy(was, change.content);
                return change;
            },
        };
    },
    take: async change => {
        let before = '';
        let at = -1;
        const wrong = await rewrite(topic, item => {
            if (change.op === 'new') {
                const next = nextOpening(item);
                at = item.openings.push(next) - 1;
                item.texts[next] = change.content;
                return '';
            }
            const part = partIn(item, change.part!, change.target);
            if (!part) return GONE;
            before = change.part === 'title' ? item.title : item.texts[part] ?? '';
            at = item.openings.indexOf(part);
            if (change.op === 'delete') item.openings = item.openings.filter(one => one !== part);
            else if (change.part === 'title') item.title = change.content!;
            else item.texts[part] = change.content;
            return '';
        });
        if (wrong) return wrong;
        // SillyTavern keeps some texts its own way (example lines); what it has now is what may be taken back.
        const saved = cardOf(topic);
        change.before = { content: before };
        change.after = change.op === 'delete' || !saved ? {} : { content: at >= 0 ? saved.texts[saved.openings[at]] : textIn(saved, change.part!) };
        return '';
    },
    back: change => rewrite(topic, item => {
        const before = String(change.before?.content ?? '');
        if (change.op === 'delete') {
            // It comes back as the last one.
            const next = nextOpening(item);
            item.openings.push(next);
            item.texts[next] = before;
            return '';
        }
        const part = partIn(item, change.op === 'new' ? 'opening-1' : change.part!, change.after?.content);
        if (!part || (change.part === 'title' ? item.title : item.texts[part] ?? '') !== change.after?.content) return CHANGED;
        if (change.op === 'new') item.openings = item.openings.filter(one => one !== part);
        else if (change.part === 'title') item.title = before;
        else item.texts[part] = before;
        return '';
    }),
});
