// Right now (DESIGN.md → Playing along): where everyone is and how they are, kept with the chat, shown in one line at its top and
// put before the AI while it is fresh.
import { readFromChat, saveWithChat } from './chat-store.ts';
import { NO_SCENE } from './look-prompts.ts';
import { playOffered, playOptions } from './play-options.ts';
import type { Scene } from './look-prompts.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupNow(supplied: typeof deps) {
    deps = supplied;
}

/** `at`: how many messages the chat had when it was written. */
export type Now = Scene & { at: number };

export const isEmptyScene = (scene: Scene) => !scene.where && !scene.when && !scene.people.length && !scene.you && !scene.carry && !scene.between;

export function nowOf(): Now | null {
    const saved = readFromChat('now') as Partial<Now> | undefined;
    if (!saved) return null;
    const now = { ...NO_SCENE, ...saved, people: Array.isArray(saved.people) ? saved.people : [], at: Number(saved.at) || 0 };
    return isEmptyScene(now) ? null : now;
}

/** Messages since it was written. */
export const nowAge = (now: Now) => Math.max(0, (deps.context().chat?.length ?? 0) - now.at);

/** The AI is still told, unless you turned that off. */
export const isFresh = (now: Now) => nowAge(now) <= playOptions('now').fresh;

export async function saveNow(scene: Scene | null) {
    await saveWithChat('now', scene && !isEmptyScene(scene) ? { ...scene, at: deps.context().chat?.length ?? 0 } : undefined);
}

/** What goes with a reply, or '' when there is nothing fresh. */
export function nowNote(): string {
    const now = nowOf();
    if (!now || !playOffered('now') || !playOptions('now').tell || !isFresh(now)) return '';
    const you = deps.context().name1;
    return [
        '[Right now in the story. Hold to this until the story itself changes it; do not repeat it.',
        now.where && `Place: ${now.where}`,
        now.when && `Time: ${now.when}`,
        ...now.people.map(person => (person.doing ? `${person.name}: ${person.doing}` : `${person.name} is here`)),
        now.you && `${you}: ${now.you}`,
        now.carry && `${you} carries: ${now.carry}`,
        now.between && `Between them: ${now.between}`,
    ].filter(Boolean).join('\n') + ']';
}
