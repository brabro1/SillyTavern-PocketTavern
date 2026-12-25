/** `third-party/<folder>` or a built-in extension's folder. Empty until SillyTavern has looked for them. */
export const extensionNames: string[];
/** Newer SillyTaverns only. */
export const getExtensionManifest: ((name: string) => { js?: string; css?: string; version?: string } | null) | undefined;
