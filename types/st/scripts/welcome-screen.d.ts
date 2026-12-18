// SillyTavern's /scripts/welcome-screen.js: only what Pocket Tavern uses (types/README.md).
export function assignCharacterAsAssistant(characterId: number | string): Promise<void>;
export function getPermanentAssistantAvatar(): string;
export function openPermanentAssistantChat(options?: { tryCreate?: boolean; created?: boolean }): Promise<void>;
