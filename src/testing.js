// Only for Pocket Tavern's own browser tests (tests/). SillyTavern never loads this file.
//
// The build makes it a second entry beside dist/index.js that shares its chunks, so a test that imports
// dist/testing.js reaches the very modules the running app uses (the same state, the same crash switch),
// not fresh copies of them.
export * as dom from './core/dom.js';
export * as lifecycle from './core/lifecycle.js';
export * as root from './core/root.js';
export * as button from './ui/button.js';
export * as list from './ui/list.js';
export * as field from './ui/field.js';
export * as number from './ui/number.js';
export * as toggle from './ui/toggle.js';
export * as segments from './ui/segments.js';
export * as tag from './ui/tag.js';
export * as feedback from './ui/feedback.js';
export * as avatar from './ui/avatar.js';
export * as fold from './ui/fold.js';
export * as themes from './themes/themes.js';
export * as customize from './themes/customize.js';
export * as choiceSheet from './shell/choice-sheet.js';
export * as contextRing from './features/context-ring.js';
export * as draft from './features/draft/draft.js';
export * as draftEngine from './features/draft/engine.js';
export * as draftChatPrompt from './features/draft/chat-prompt.js';
export * as draftPresetFilter from './features/draft/preset-filter.js';
export * as syncEngine from './features/sync/engine.js';
export * as syncAdapters from './features/sync/adapters.js';
export * as syncCrypto from './features/sync/crypto.js';
