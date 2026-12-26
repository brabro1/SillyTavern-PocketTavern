// SillyTavern's /script.js: only what Pocket Tavern uses (types/README.md).
export function getCharacters(): Promise<void>;
/** One character again from the server, into the list it is already in. Missing in older versions. */
export const getOneCharacter: ((avatar: string) => Promise<void>) | undefined;
export const printCharactersDebounced: (() => void) | undefined;
export function select_selected_character(chid: number | string, options?: Record<string, unknown>): void;
export function createOrEditCharacter(event?: Event | JQuery.Event): Promise<void>;
/** One or several; false when the open chat could not be closed (nothing is deleted then). Older versions return nothing. */
export function deleteCharacter(avatar: string | string[], options?: { deleteChats?: boolean }): Promise<boolean | void>;
/** What the Characters list shows, in its order: `id` is the index of a character, or the id of a group or a tag. */
export function getEntitiesList(options?: { doFilter?: boolean; doSort?: boolean }): { type: string; id: number | string; item: unknown }[];
export const characterGroupOverlay: { browseState(): void; bulkTagPopupHandler: { show(characterIds: number[]): unknown } };
export function duplicateCharacter(options?: { avatar?: string | null; silent?: boolean }): Promise<unknown>;
export function saveCharacterDebounced(): void;
export function getCharacterSource(chid?: number | string): string;
export function processDroppedFiles(files: File[] | FileList, data?: Map<File, string>): Promise<void>;
export function unshallowCharacter(chid?: number | string): Promise<void>;
export function renameGroupOrCharacterChat(options: { characterId?: number | string; groupId?: string; oldFileName: string; newFileName: string; loader?: boolean }): Promise<void>;
export function updateRemoteChatName(characterId: number | string, newName: string): Promise<void>;
/** Draws older messages above the ones there: this many, or as many as SillyTavern's setting says. */
export function showMoreMessages(messagesToLoad?: number | null): Promise<void>;
export function setActiveGroup(group: string | null): void;
/** The character SillyTavern remembers as active (its avatar file name), for the next start. */
export let active_character: string;
export function setActiveCharacter(entityOrKey: string | null): void;
export function setUserName(name: string, options?: Record<string, unknown>): void;
export function deleteCharacterChatByName(characterId: string, fileName: string): Promise<void>;
export function setOnlineStatus(status: string): void;
export function saveSettings(): Promise<void>;
export const displayVersion: string;
export let this_chid: number | string | undefined;
