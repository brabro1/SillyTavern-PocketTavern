// SillyTavern's /scripts/tags.js: only what Pocket Tavern uses (types/README.md).
export function importTags(character: StCharacter, options?: { importSetting?: number }): Promise<boolean>;
export function renameTagKey(oldKey: string, newKey: string): void;
export function applyTagsOnCharacterSelect(chid?: string | number | null): void;
export function addTagsToEntity(tag: StTag | StTag[], entityId: string | string[], options?: Record<string, unknown>): boolean;
export function removeTagFromEntity(tag: StTag, entityId: string | string[], options?: Record<string, unknown>): boolean;
export const tag_import_setting: Record<string, number>;
