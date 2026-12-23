// The open chat as the assistant reads it (DESIGN.md → The assistant → With the open chat), and how the AI is set up.
import { currentRecap } from '../features/story.ts';
import { memoryNote } from '../features/memory.ts';
import { plainLine } from '../features/story-text.ts';
import { aiQuickRows, aiQuickSliders, aiStatus } from '../st/ai.ts';
import { chatNote } from '../st/authors-note.ts';
import { activeLorebookScopes } from '../st/lorebooks.ts';
import { ctx } from './state.ts';
import type { OpenChat } from '../features/assistant/chat.ts';

/** More than ever fits into one question. */
const MESSAGES = 400;

const story = () => (ctx().chat ?? []).filter(message => !message.is_system);
/** The latest messages, oldest first. */
export const latestLines = (count: number) => story().slice(-count).map(plainLine).filter(Boolean);

const peopleHere = () => {
    const { groupId, groups, characters, characterId } = ctx();
    if (!groupId) return [characters[Number(characterId)]].filter(Boolean);
    const members = groups.find(one => String(one.id) === String(groupId))?.members ?? [];
    return members.map(avatar => characters.find(one => one.avatar === avatar)).filter(one => !!one);
};

/** The API, the model, the preset and the samplers people know, in lines. No profile, key or address. */
export function aiSetup() {
    const { connected, api, model } = aiStatus();
    const preset = aiQuickRows().find(row => row!.title === 'Preset')?.value;
    return [
        connected ? 'Connected.' : 'Not connected: no reply can come.',
        api ? `API: ${api}` : '', model ? `Model: ${model}` : '', preset ? `Preset: ${preset}` : '',
        ...aiQuickSliders().map(({ label, value, min, max, hint }) => `${label}: ${value} (from ${min} to ${max}). ${hint}`),
    ].filter(Boolean).join('\n');
}

export function openChat(): OpenChat | null {
    const context = ctx();
    const id = context.getCurrentChatId();
    if (!id || (!context.groupId && context.characterId === undefined)) return null;
    const fill = (text: unknown, name?: string) => context.substituteParams(String(text ?? ''), { name2Override: name }).trim();
    return {
        id,
        people: peopleHere().map(one => ({ name: one.name, about: [one.description, one.personality, one.scenario].map(text => fill(text, one.name)).filter(Boolean).join('\n\n') })),
        persona: { name: context.name1, about: fill(context.powerUserSettings.persona_description) },
        books: activeLorebookScopes().all,
        known: [currentRecap()?.text, memoryNote()].filter(Boolean).join('\n\n'),
        lines: latestLines(MESSAGES),
        count: story().length,
        note: chatNote(),
        ai: aiSetup(),
    };
}

/** What the open chat goes by: who is in it. */
export function openChatName() {
    const { groupId, groups, name2 } = ctx();
    return groupId ? groups.find(one => String(one.id) === String(groupId))?.name ?? '' : name2;
}
