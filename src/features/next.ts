// What happens next (DESIGN.md → Playing along): ideas for what you could do and what the story could do, thought of once for the
// place the chat is at.
import { t } from '../core/i18n.ts';
import { ask, readyToAsk, stopAsking } from './ask.ts';
import { knownStory } from './known-story.ts';
import { ideasPrompt, readIdeas } from './play-prompts.ts';
import { playOptions } from './play-options.ts';
import type { Ideas } from './play-prompts.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupNext(supplied: typeof deps) {
    deps = supplied;
}

const STORY_MESSAGES = 16;
const WORDS = { short: 40, normal: 90, long: 200 };

/** The ideas for where the chat is now, and whether they are being thought of. */
export const nextRun: { key: string; busy: '' | 'ideas' | 'words'; ideas: Ideas | null } = { key: '', busy: '', ideas: null };

/** The place in the story: another message, or another version of the last one, is another place. */
function here() {
    const { chat, getCurrentChatId } = deps.context();
    const last = chat?.[chat.length - 1];
    return `${getCurrentChatId()}|${chat?.length ?? 0}|${last?.swipe_id ?? 0}|${last?.mes?.length ?? 0}`;
}

export function ideasHere(): Ideas | null {
    return nextRun.key === here() ? nextRun.ideas : null;
}

/** The one who answers: in a group, whoever spoke last. */
function speaker() {
    const context = deps.context();
    if (!context.groupId) return context.characters[context.characterId as number]?.avatar ?? '';
    const last = [...context.chat ?? []].reverse().find(message => !message.is_user && !message.is_system);
    return context.characters.find(character => character.name === last?.name)?.avatar ?? '';
}

async function think(busy: 'ideas' | 'words', wish: string) {
    if (nextRun.busy || !readyToAsk()) return null;
    const options = playOptions('next');
    const key = here();
    const count = wish ? 1 : Math.min(6, Math.max(2, options.count));
    const tokens = 200 + count * (120 + (WORDS[options.length] ?? 90) * 2);
    nextRun.busy = busy;
    try {
        const answer = await ask({ ...ideasPrompt(knownStory(speaker(), STORY_MESSAGES, tokens), options, wish), tokens, profile: options.profile });
        if (answer === null || key !== here()) return null;
        const ideas = readIdeas(answer, count);
        if (!ideas.you.length && !ideas.story.length) throw new Error('The answer held no ideas.');
        return { key, ideas };
    } catch (error) {
        console.warn('[Pocket Tavern]', 'What happens next: no ideas came back.', error);
        globalThis.toastr?.error(t('No ideas came back. Check the connection and try again.'));
        return null;
    } finally {
        nextRun.busy = '';
    }
}

/** Thinks of new ideas for this place in the story. */
export async function thinkOfIdeas() {
    const got = await think('ideas', '');
    if (got) Object.assign(nextRun, got);
}

/** Your own idea in your own words for the chat, or '' when it did not work out. */
export async function writeWish(wish: string) {
    return (await think('words', wish))?.ideas.you[0]?.words ?? '';
}

export function stopThinking() {
    if (nextRun.busy) stopAsking();
}
