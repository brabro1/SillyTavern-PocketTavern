// SillyTavern loads dist/index.js, which manifest.json names; this file only forwards to it.
// It stays for installs updated from a version whose manifest named index.js: SillyTavern then calls the
// update hook (onPocketTavernUpdate) through this file before the page reloads.
export * from './dist/index.js';
