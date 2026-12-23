// Pocket Tavern's own folder: /scripts/extensions/third-party/<folder>/.
//
// SillyTavern loads the built files in dist/, one folder below it. The build (build.mjs) puts every
// file it makes straight into dist/, never deeper, so this holds for whichever file this code ends up in.
export const EXTENSION_ROOT = new URL('../', import.meta.url);

/** Pocket Tavern's name among SillyTavern's extensions (third-party/<folder>). */
export const EXTENSION_NAME = decodeURIComponent(EXTENSION_ROOT.pathname.match(/\/scripts\/extensions\/(.+?)\/?$/)?.[1] ?? '');
