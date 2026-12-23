// Which entries a text would bring in, and why (DESIGN.md → Lorebooks → Try it). It follows SillyTavern's own rules for
// keywords, second keywords, scan depth and recursion, and asks no AI. What only shows while a reply is written (chance, timing,
// groups, budget, who is there) is named as a condition instead.
import { loreWorld } from './book.ts';
import { useOf } from './order.ts';
import type { LoreEntry } from './book.ts';

export type Fired = { entry: LoreEntry; /** 0 from the text itself, then by the entries before it */ round: number; keys: string[]; by: LoreEntry | null };
export type Quiet = { entry: LoreEntry; why: 'off' | 'nokeys' | 'nomatch' | 'second' | 'meaning' | 'later' };

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function keyFound(text: string, key: string, entry: LoreEntry) {
    const world = loreWorld()!;
    const needle = key.trim();
    if (!needle) return false;
    const regex = world.parseRegexFromString(needle);
    if (regex) return regex.test(text);
    const same = entry.caseSensitive ?? world.world_info_case_sensitive;
    const hay = same ? text : text.toLowerCase();
    const word = same ? needle : needle.toLowerCase();
    if (!(entry.matchWholeWords ?? world.world_info_match_whole_words) || /\s/.test(word)) return hay.includes(word);
    return new RegExp(`(?:^|\\W)(${escaped(word)})(?:$|\\W)`).test(hay);
}

/** The keywords of an entry in a text; null when its second keywords forbid it. */
export function keysIn(text: string, entry: LoreEntry): string[] | null {
    const found = entry.key.filter(key => keyFound(text, key, entry));
    const second = entry.keysecondary.filter(key => key.trim());
    if (!found.length || !second.length || entry.selective === false) return found;
    const hits = second.filter(key => keyFound(text, key, entry)).length;
    const fine = [hits > 0, hits < second.length, hits === 0, hits === second.length][entry.selectiveLogic] ?? true;
    return fine ? found : null;
}

/** `messages` newest first. */
export function tryText(entries: LoreEntry[], messages: string[]): { fired: Fired[]; quiet: Quiet[] } {
    const world = loreWorld()!;
    const fired: Fired[] = [];
    const quiet = new Map<LoreEntry, Quiet['why']>();
    let waiting = entries.filter(entry => {
        if (entry.disable) quiet.set(entry, 'off');
        return !entry.disable;
    });
    const read = (entry: LoreEntry) => messages.slice(0, entry.scanDepth ?? world.world_info_depth).join('\n');
    for (let round = 0; waiting.length; round += 1) {
        // What the round before brought in is read too, when recursion is on.
        const before = fired.filter(item => item.round === round - 1 && !item.entry.preventRecursion);
        if (round && (!world.world_info_recursive || !before.length)) break;
        const next: Fired[] = [];
        waiting = waiting.filter(entry => {
            const level = Number(entry.delayUntilRecursion) || 0;
            if (round < level) {
                quiet.set(entry, 'later');
                return true;
            }
            if (round && entry.excludeRecursion) return true;
            if (entry.constant) {
                next.push({ entry, round, keys: [], by: null });
                return false;
            }
            const own = keysIn(read(entry), entry);
            if (own?.length) {
                next.push({ entry, round, keys: own, by: null });
                return false;
            }
            for (const { entry: source } of before) {
                const keys = keysIn(`${read(entry)}\n${source.content}`, entry);
                if (keys?.length) {
                    next.push({ entry, round, keys, by: source });
                    return false;
                }
            }
            quiet.set(entry, own === null ? 'second' : useOf(entry) === 'meaning' ? 'meaning' : entry.key.some(key => key.trim()) ? 'nomatch' : 'nokeys');
            return true;
        });
        fired.push(...next);
    }
    for (const { entry } of fired) quiet.delete(entry);
    return { fired, quiet: [...quiet].map(([entry, why]) => ({ entry, why })) };
}

/** Entries whose keywords this entry's text has, and entries whose text has this one's keywords. */
export function linksOf(entries: LoreEntry[], entry: LoreEntry) {
    const others = entries.filter(other => other.uid !== entry.uid && !other.disable);
    return {
        brings: entry.preventRecursion ? [] : others.filter(other => !other.constant && !other.excludeRecursion && keysIn(entry.content, other)?.length),
        broughtBy: entry.constant || entry.excludeRecursion ? [] : others.filter(other => !other.preventRecursion && keysIn(other.content, entry)?.length),
    };
}
