// SillyTavern's /scripts/personas.js: only what Pocket Tavern uses (types/README.md).
export function convertCharacterToPersona(characterId?: number): Promise<void>;
export function setPersonaLockState(state: boolean, type?: string): Promise<void>;
export function setUserAvatar(avatar: string): Promise<void>;
export function getUserAvatars(doRender?: boolean, openPageAt?: string): Promise<string[]>;
export function setPersonaDescription(): void;
export let user_avatar: string;
