// SillyTavern's /scripts/itemized-prompts.js: only what Pocket Tavern uses (types/README.md).
/** SillyTavern's record of each prompt it sent, one per reply. */
export let itemizedPrompts: { mesId: number; [key: string]: unknown }[];
/** The token counts of one recorded prompt, as its Prompt popup shows them. */
export function itemizedParams(itemizedPrompts: { mesId: number; [key: string]: unknown }[], thisPromptSet: number, incomingMesId: number): Promise<Record<string, unknown>>;
