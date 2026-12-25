// Only for Pocket Tavern's own browser tests (tests/). SillyTavern never loads this file.
//
// The build makes it a second entry beside dist/index.js that shares its chunks, so a test that imports
// dist/testing.js reaches the very modules the running app uses (the same state, the same crash switch),
// not fresh copies of them.
export * as dom from './core/dom.ts';
export * as i18n from './core/i18n.ts';
export * as overlay from './shell/overlay.ts';
export * as lifecycle from './core/lifecycle.ts';
export * as root from './core/root.ts';
export * as button from './ui/button.ts';
export * as list from './ui/list.ts';
export * as field from './ui/field.ts';
export * as number from './ui/number.ts';
export * as toggle from './ui/toggle.ts';
export * as segments from './ui/segments.ts';
export * as tag from './ui/tag.ts';
export * as feedback from './ui/feedback.ts';
export * as avatar from './ui/avatar.ts';
export * as fold from './ui/fold.ts';
export * as themes from './themes/themes.ts';
export * as appearance from './themes/appearance.ts';
export * as customize from './themes/customize.ts';
export * as choiceSheet from './shell/choice-sheet.ts';
export * as contextRing from './features/context-ring.ts';
export * as draft from './features/draft/draft.ts';
export * as draftEngine from './features/draft/engine.ts';
export * as draftChatPrompt from './features/draft/chat-prompt.ts';
export * as draftPresetFilter from './features/draft/preset-filter.ts';
export * as syncEngine from './features/sync/engine.ts';
export * as syncAdapters from './features/sync/adapters.ts';
export * as syncCrypto from './features/sync/crypto.ts';
export * as pictures from './features/pictures.ts';
export * as settingMap from './core/setting-map.ts';
export * as pages from './shell/pages.ts';
export * as chatsHome from './shell/chats-home.ts';
