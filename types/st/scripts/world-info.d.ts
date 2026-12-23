// SillyTavern's /scripts/world-info.js: only what Pocket Tavern uses (types/README.md).

/** One character, tag or persona in an entry's filter (SillyTavern 1.20 and up). */
export type LoreFilterItem = { type: 'character' | 'tag' | 'persona'; name: string; state: 'oneOf' | 'required' | 'excluded' };
/** The filter in older SillyTaverns and TauriTavern. */
export type OldLoreFilter = { isExclude: boolean; names: string[]; tags: string[] };

/** An entry as SillyTavern saves it. Entries from other apps may lack any of it. */
export type LoreEntry = {
    uid: number;
    key: string[];
    keysecondary: string[];
    comment: string;
    content: string;
    constant: boolean;
    vectorized: boolean;
    selective: boolean;
    /** 0 any of the second keywords, 1 not all, 2 none, 3 all */
    selectiveLogic: number;
    order: number;
    /** 0 before the character, 1 after, 2 and 3 around the Author's Note, 4 at a depth, 5 and 6 around the examples, 7 an outlet */
    position: number;
    disable: boolean;
    ignoreBudget: boolean;
    excludeRecursion: boolean;
    preventRecursion: boolean;
    /** true, or the recursion level it waits for */
    delayUntilRecursion: boolean | number;
    probability: number;
    useProbability: boolean;
    depth: number;
    outletName: string;
    group: string;
    groupOverride: boolean;
    groupWeight: number;
    scanDepth: number | null;
    caseSensitive: boolean | null;
    matchWholeWords: boolean | null;
    useGroupScoring: boolean | null;
    automationId: string;
    role: number | null;
    sticky: number | null;
    cooldown: number | null;
    delay: number | null;
    characterFilter?: LoreFilterItem[] | OldLoreFilter;
    triggers: string[];
    displayIndex: number;
    extensions?: Record<string, unknown>;
    [field: string]: unknown;
};
export type LoreData = { entries: Record<string, LoreEntry>; originalData?: unknown; [field: string]: unknown };

export let world_names: string[];
export const world_info: Record<string, unknown> & { globalSelect?: string[]; charLore?: { name: string; extraBooks: string[] }[] };
export let world_info_depth: number;
export let world_info_recursive: boolean;
export let world_info_case_sensitive: boolean;
export let world_info_match_whole_words: boolean;
/** An entry's fields, and where each is kept in the character card a lorebook came from. */
export const originalWIDataKeyMap: Record<string, string>;
export function checkEmbeddedWorld(chid: number | string | undefined): boolean;
export function convertCharacterBook(characterBook: unknown): { entries: Record<string, unknown>; originalData?: unknown };
/** A copy: change it, then save it. */
export function loadWorldInfo(name: string): Promise<LoreData | null | undefined>;
/** SillyTavern keeps `data` itself: never change it after saving, load it again. */
export function saveWorldInfo(name: string, data: unknown, immediately?: boolean): Promise<void>;
export function setWorldInfoButtonClass(chid: number | string | undefined, forceValue?: boolean): void;
export function updateWorldInfoList(): Promise<void>;
export function createNewWorldInfo(name: string, options?: { interactive?: boolean }): Promise<boolean>;
export function createWorldInfoEntry(name: string, data: { entries: Record<string, unknown> }): LoreEntry | undefined;
export function duplicateWorldInfoEntry(data: LoreData, uid: number | string): LoreEntry | undefined;
/** Asks first unless `silent`. Takes it out of `data`; saving is the caller's. */
export function deleteWorldInfoEntry(data: LoreData, uid: number | string, options?: { silent?: boolean }): Promise<boolean | undefined>;
export function deleteWIOriginalDataValue(data: LoreData, uid: number | string): void;
export function setWIOriginalDataValue(data: LoreData, uid: number, path: string, value: unknown): void;
/** Moves or copies an entry to another lorebook and saves both. */
export function moveWorldInfoEntry(source: string, target: string, uid: number | string, options?: { deleteOriginal?: boolean }): Promise<boolean>;
export function parseRegexFromString(input: string): RegExp | null;
export function reloadEditor(file: string, loadIfNotSelected?: boolean): void;
