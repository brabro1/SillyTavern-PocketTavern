// SillyTavern's /scripts/utils.js: only what Pocket Tavern uses (types/README.md).
export function getCharaFilename(chid?: number | string | null, options?: { manualAvatarKey?: string }): string | null;
export function importFromExternalUrl(url: string, options?: Record<string, unknown>): Promise<void>;
/** Saves a picture (base64, without its data: head) under user/images/<subFolder>/ and answers its path. */
export function saveBase64AsFile(base64Data: string, subFolder: string, fileName: string, extension: string): Promise<string>;
