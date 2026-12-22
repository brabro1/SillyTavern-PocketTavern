// What helps while you play (DESIGN.md → Playing along): what goes with every reply (Memory, Right now, texts, a push for the
// story).
import { memoryNote } from './memory.ts';
import { nowNote } from './now.ts';
import { textsNoteHere } from './texts.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context'> = null!;

export function setupPlay(supplied: typeof deps) {
    deps = supplied;
}

/** SillyTavern's places for a note: in the chat, this many messages from its end, as the system. */
const IN_CHAT = 1;
const SYSTEM = 0;
const NOTES = { memory: ['pt_memory', 4], texts: ['pt_texts', 3], now: ['pt_now', 1], push: ['pt_push', 0] } as const;

/** What the story is told to do next, with one reply. */
let push = '';

function put(which: keyof typeof NOTES, text: string) {
    const [key, depth] = NOTES[which];
    const context = deps.context();
    if (!text && !context.extensionPrompts?.[key]?.value) return;
    context.setExtensionPrompt(key, text, IN_CHAT, depth, false, SYSTEM);
}

/** Before every reply (and SillyTavern's own count of one): SillyTavern forgets the notes when the chat changes. */
export function putNotes() {
    const on = deps.active();
    put('memory', on ? memoryNote() : '');
    put('now', on ? nowNote() : '');
    put('texts', on ? textsNoteHere() : '');
    put('push', on ? push : '');
}

/** Takes every note back (Pocket Tavern turning off). */
export function clearNotes() {
    push = '';
    for (const which of Object.keys(NOTES) as (keyof typeof NOTES)[]) put(which, '');
}

/** Has the next reply do something, and asks for it. What waits in the message box stays there. */
export async function pushStory(note: string, box: { take: () => string; put: (text: string) => void }) {
    push = note;
    const draft = box.take();
    try {
        await deps.context().generate('normal', { automatic_trigger: true });
    } finally {
        push = '';
        put('push', '');
        if (draft) box.put(draft);
    }
}
