// SillyTavern's /scripts/world-info.js: only what Pocket Tavern uses (types/README.md).
export let world_names: string[];
export const world_info: Record<string, unknown> & { globalSelect?: string[]; charLore?: { name: string; extraBooks: string[] }[] };
export function checkEmbeddedWorld(chid: number | string | undefined): boolean;
export function convertCharacterBook(characterBook: unknown): { entries: Record<string, unknown>; originalData?: unknown };
export function saveWorldInfo(name: string, data: unknown, immediately?: boolean): Promise<void>;
export function setWorldInfoButtonClass(chid: number | string | undefined, forceValue?: boolean): void;
export function updateWorldInfoList(): Promise<void>;
export function createNewWorldInfo(name: string, options?: { interactive?: boolean }): Promise<boolean>;
export function createWorldInfoEntry(name: string, data: { entries: Record<string, unknown> }): Record<string, unknown> | undefined;
export function reloadEditor(file: string, loadIfNotSelected?: boolean): void;
