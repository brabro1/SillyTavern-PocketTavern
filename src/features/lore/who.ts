// Who an entry is for (DESIGN.md → Lorebooks → An entry → Who and when): characters, tags and personas. SillyTavern 1.20 keeps a
// list with a rule for each; older ones and TauriTavern keep names and tags with one rule for all.
import { OLD_LORE_FILTER } from '../../st/selectors.ts';
import type { AppDeps } from '../../core/deps.ts';
import type { LoreEntry } from './book.ts';
import type { LoreFilterItem, OldLoreFilter } from '/scripts/world-info.js';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context'> = null!;

export function setupLoreWho(supplied: typeof deps) {
    deps = supplied;
}

export type Who = LoreFilterItem;
/** One rule for the whole list, no personas and no "must be there". */
export const oneRule = () => !!document.querySelector(OLD_LORE_FILTER);

export function whoOf(entry: LoreEntry): Who[] {
    const kept = entry.characterFilter;
    if (Array.isArray(kept)) return kept;
    if (!kept) return [];
    const { isExclude, names = [], tags = [] } = kept;
    const state = isExclude ? 'excluded' : 'oneOf';
    return [...names.map(name => ({ type: 'character' as const, name, state: state as Who['state'] })), ...tags.map(name => ({ type: 'tag' as const, name, state: state as Who['state'] }))];
}

export function whoField(list: Who[]): Partial<LoreEntry> {
    if (!oneRule()) return { characterFilter: list };
    const names = (type: Who['type']) => list.filter(item => item.type === type).map(item => item.name);
    const old: OldLoreFilter = { isExclude: list.some(item => item.state === 'excluded'), names: names('character'), tags: names('tag') };
    return { characterFilter: old };
}

const fileOf = (avatar: string) => avatar.replace(/\.[^/.]+$/, '');

/** Everyone an entry can be for, with the name people know. */
export function everyone(): { type: Who['type']; name: string; label: string; avatar?: string }[] {
    const { characters, tags, powerUserSettings } = deps.context();
    return [
        ...characters.map(character => ({ type: 'character' as const, name: fileOf(character.avatar), label: character.name, avatar: character.avatar })),
        ...(oneRule() ? [] : Object.entries(powerUserSettings.personas ?? {}).map(([avatar, name]) => ({ type: 'persona' as const, name: avatar, label: String(name), avatar }))),
        ...(tags ?? []).map(tag => ({ type: 'tag' as const, name: tag.id, label: tag.name })),
    ];
}

/** The replies an entry can be kept to: SillyTavern's names, and ours. */
export const REPLIES: [string, string][] = [
    ['normal', 'A usual reply'],
    ['continue', 'Continue'],
    ['swipe', 'Another version'],
    ['regenerate', 'Regenerate'],
    ['impersonate', 'Writing as you'],
    ['quiet', 'Requests in the background'],
];
