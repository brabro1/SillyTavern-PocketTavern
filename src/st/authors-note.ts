// SillyTavern's Author's Note of the open chat: read from the chat, and written through its own fields, which save it.
import { AUTHORS_NOTE, AUTHORS_NOTE_EVERY } from './selectors.ts';
import { ctx } from '../core/state.ts';
import type { ChatNote } from '../features/assistant/chat.ts';

/** How SillyTavern says that the character's own note stands in for the chat's. */
const REPLACES = 0;

export function chatNote(): ChatNote {
    const context = ctx();
    const { note_prompt: text, note_interval: every } = context.chatMetadata;
    const file = context.groupId ? '' : context.characters[Number(context.characterId)]?.avatar?.replace(/\.[^/.]+$/, '');
    const own = file ? context.extensionSettings.note?.chara?.find(one => one.name === file) : undefined;
    return { text: String(text ?? ''), every: Number(every ?? 1), covered: !!own?.useChara && Number(own.position ?? REPLACES) === REPLACES };
}

/** Writes it, and how often it is sent when that is given. False when SillyTavern has no such field. */
export function setChatNote(text: string, every?: number) {
    const type = (selector: string, value: string) => {
        const field = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
        if (!field) return false;
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
    };
    return type(AUTHORS_NOTE, text) && (every === undefined || type(AUTHORS_NOTE_EVERY, String(every)));
}
