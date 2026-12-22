// What Pocket Tavern keeps with a chat (its recap, whether it shows as a scene): under one key of the chat's own metadata,
// saved by SillyTavern, so it goes wherever the chat goes.
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupChatStore(supplied: typeof deps) {
    deps = supplied;
}

const KEY = 'pocket_tavern';

export function readFromChat(name: string): unknown {
    return (deps.context().chatMetadata?.[KEY] as Record<string, unknown> | undefined)?.[name];
}

/** Keeps a value with the open chat; undefined removes it. `later` leaves the saving to SillyTavern, which is about to save this chat. */
export async function saveWithChat(name: string, value: unknown, later = false) {
    const context = deps.context();
    const own = { ...(context.chatMetadata[KEY] as Record<string, unknown> | undefined) };
    if (value === undefined) delete own[name];
    else own[name] = value;
    if (Object.keys(own).length) context.chatMetadata[KEY] = own;
    else delete context.chatMetadata[KEY];
    if (!later) await context.saveMetadata();
}
