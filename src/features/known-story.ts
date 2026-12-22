// What the AI is told about the story when it is asked for something beside the chat (ideas, texts): who is who, the recap, what
// is remembered, how things stand, and the latest messages, as much as fits.
import { currentRecap } from './story.ts';
import { memoryNote } from './memory.ts';
import { nowNote } from './now.ts';
import { plainLine, roomFor, weigh } from './story-text.ts';
import type { Known } from './play-prompts.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupKnownStory(supplied: typeof deps) {
    deps = supplied;
}

/** `avatar`: the character it is about; `count`: how many of the latest messages; `answer`: tokens the answer needs. */
export function knownStory(avatar: string, count: number, answer: number): Known {
    const context = deps.context();
    const character = context.characters.find(item => item.avatar === avatar);
    const fill = (text: unknown) => context.substituteParams(String(text ?? ''), { name2Override: character?.name }).trim();
    const about = character ? [character.description, character.personality, character.scenario].map(fill).filter(Boolean).join('\n\n') : '';
    let room = roomFor(context, answer);
    const cut = (text: string, share: number) => {
        const most = Math.floor(room * share * 3);
        return text.length > most ? `${text.slice(0, most)}…` : text;
    };
    const story = {
        you: context.name1,
        who: character?.name ?? context.name2,
        about: cut(about, 0.35),
        persona: cut(fill(context.powerUserSettings?.persona_description), 0.1),
        recap: cut(currentRecap()?.text ?? '', 0.15),
        memory: memoryNote(),
        now: nowNote(),
        lines: [] as string[],
    };
    room -= weigh([story.about, story.persona, story.recap, story.memory, story.now].join('\n'));
    for (const message of count > 0 ? (context.chat ?? []).filter(item => !item.is_system).slice(-count).reverse() : []) {
        const line = plainLine(message);
        const size = weigh(line);
        if (line && size > room && !story.lines.length) story.lines.unshift(line.slice(-Math.max(600, Math.floor(room * 2))));
        if (size > room) break;
        if (line) story.lines.unshift(line);
        room -= size;
    }
    return story;
}
