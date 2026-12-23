// What is done to a whole lorebook (DESIGN.md → Lorebooks → A lorebook → ⋯): SillyTavern's own editor buttons, pressed for that
// lorebook. Its editor reads the lorebook first; the buttons ask what they need to ask.
import { LOREBOOK_BUTTONS, LOREBOOK_PICKER } from './selectors.ts';

/** What SillyTavern does when one of these buttons is pressed: it hangs on a new one each time its editor shows a lorebook. */
const answerOf = (button: HTMLElement) => {
    const jq = (globalThis as { jQuery?: unknown }).jQuery as { _data?: (node: HTMLElement, name: string) => { click?: { handler: unknown }[] } | undefined } | undefined;
    return jq?._data?.(button, 'events')?.click?.[0]?.handler;
};

/** Presses one of the editor's buttons for a lorebook, once the editor has put this lorebook behind it. */
export async function pressForBook(name: string, id: (typeof LOREBOOK_BUTTONS)[keyof typeof LOREBOOK_BUTTONS]) {
    const { reloadEditor } = await import('/scripts/world-info.js');
    const picker = document.querySelector<HTMLSelectElement>(LOREBOOK_PICKER);
    const button = document.getElementById(id);
    if (!picker || !button) return;
    const before = answerOf(button);
    reloadEditor(name, true);
    // A slow phone takes a while. Never pressed for the lorebook that was there before.
    for (let i = 0; i < 100 && answerOf(button) === before; i++) await new Promise(resolve => setTimeout(resolve, 50));
    if (answerOf(button) === before || picker.selectedOptions[0]?.textContent?.trim() !== name) throw new Error('The editor did not open the lorebook');
    button.click();
}

/** Who uses each lorebook: the characters and personas it belongs to, by their names. */
export function bookUsers(context: SillyTavernContext, extra: { name: string; extraBooks: string[] }[] = []): Map<string, string[]> {
    const users = new Map<string, string[]>();
    const add = (book: unknown, name: string) => {
        if (typeof book !== 'string' || !book) return;
        const names = users.get(book) ?? [];
        if (!names.includes(name)) users.set(book, [...names, name]);
    };
    const byFile = new Map<string, string>();
    for (const character of context.characters ?? []) {
        add(character.data?.extensions?.world, character.name);
        byFile.set(String(character.avatar).replace(/\.[^/.]+$/, ''), character.name);
    }
    for (const { name, extraBooks } of extra) for (const book of extraBooks ?? []) add(book, byFile.get(name) ?? name);
    const { personas = {}, persona_descriptions: about = {} } = context.powerUserSettings;
    for (const [avatar, name] of Object.entries(personas)) add((about[avatar] as { lorebook?: string } | undefined)?.lorebook, String(name));
    return users;
}
