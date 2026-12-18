// SillyTavern's own modules that Pocket Tavern imports by absolute path. The build leaves these imports
// alone (`external` in build.mjs), so SillyTavern's real files load at run time. Written by us from how
// Pocket Tavern calls them; only what Pocket Tavern uses is listed.

declare module '/script.js' {
    export function getCharacters(): Promise<void>;
    export function select_selected_character(chid: number | string, options?: Record<string, unknown>): void;
    export function createOrEditCharacter(event?: Event | JQuery.Event): Promise<void>;
    export function deleteCharacter(avatar: string, options?: { deleteChats?: boolean }): Promise<void>;
    export function duplicateCharacter(): Promise<unknown>;
    export function getCharacterSource(chid?: number | string): string;
    export function processDroppedFiles(files: File[] | FileList, data?: Map<File, string>): Promise<void>;
    export function unshallowCharacter(chid?: number | string): Promise<void>;
    export function renameGroupOrCharacterChat(options: { characterId?: number | string; groupId?: string; oldFileName: string; newFileName: string; loader?: boolean }): Promise<void>;
    export function updateRemoteChatName(characterId: number | string, newName: string): Promise<void>;
    export function setActiveGroup(group: string | null): void;
    export function setUserName(name: string, options?: Record<string, unknown>): void;
    export function deleteCharacterChatByName(characterId: string, fileName: string): Promise<void>;
    export function setOnlineStatus(status: string): void;
    export function saveSettings(): Promise<void>;
    export const displayVersion: string;
    export let this_chid: number | string | undefined;
}

declare module '/scripts/tags.js' {
    export function importTags(character: StCharacter, options?: { importSetting?: number }): Promise<boolean>;
    export function renameTagKey(oldKey: string, newKey: string): void;
    export function applyTagsOnCharacterSelect(this: HTMLElement, ...args: unknown[]): void;
    export const tag_import_setting: Record<string, number>;
}

declare module '/scripts/world-info.js' {
    export let world_names: string[];
    export const world_info: Record<string, unknown> & { globalSelect?: string[]; charLore?: { name: string; extraBooks: string[] }[] };
    export function checkEmbeddedWorld(chid: number | string): Promise<boolean>;
    export function convertCharacterBook(characterBook: unknown): { entries: Record<string, unknown>; originalData?: unknown };
    export function saveWorldInfo(name: string, data: unknown, immediately?: boolean): Promise<void>;
    export function setWorldInfoButtonClass(chid: number | string | undefined, forceValue?: boolean): void;
    export function updateWorldInfoList(): Promise<void>;
}

declare module '/scripts/group-chats.js' {
    export function openGroupById(groupId: string): Promise<boolean>;
    export function openGroupChat(groupId: string, chatId: string): Promise<void>;
    export function deleteGroupChatByName(groupId: string, chatName: string): Promise<void>;
}

declare module '/scripts/personas.js' {
    export function convertCharacterToPersona(characterId?: number): Promise<void>;
    export function setPersonaLockState(state: boolean, type?: string): Promise<void>;
}

declare module '/scripts/utils.js' {
    export function getCharaFilename(chid?: number | string | null, options?: { manualAvatarKey?: string }): string | null;
    export function importFromExternalUrl(url: string, options?: Record<string, unknown>): Promise<void>;
}

declare module '/scripts/welcome-screen.js' {
    export function assignCharacterAsAssistant(characterId: number | string): Promise<void>;
    export function getPermanentAssistantAvatar(): string;
    export function openPermanentAssistantChat(options?: { tryCreate?: boolean; created?: boolean }): Promise<void>;
}

declare module '/scripts/util/AccountStorage.js' {
    export const accountStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
}

declare module '/scripts/BulkEditOverlay.js' {
    export const CharacterContextMenu: { favorite(characterId: number | string): Promise<void>; [key: string]: unknown };
}

declare module '/scripts/itemized-prompts.js' {
    export const itemizedParams: Record<string, unknown>[] | undefined;
}

declare module '/scripts/extensions/translate/index.js' {
    export function translate(text: string, lang: string, provider?: string | null): Promise<string>;
}
