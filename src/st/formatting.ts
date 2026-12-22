// Formatting's Context template, Instruct template and System prompt (DESIGN.md → AI → Formatting):
// - Instruct mode and the System prompt get a plain switch row at the top, in place of SillyTavern's
//   small ⏻ button. The row presses SillyTavern's own hidden checkbox, so its saving runs as always.
// - With Chat Completion, SillyTavern greys out what it ignores; a note says so and leads to its Prompts.
// Each own node sits before the section's first block (outside SillyTavern's greyed-out boxes) and is
// marked with that section, so it shows and hides with it. Nothing of SillyTavern's moves.
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';
import { button } from '../ui/button.ts';
import { notice } from '../ui/feedback.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { setToggle } from '../ui/toggle.ts';
import { openPresetsOn } from './ai.ts';
import { CONTEXT_SETTINGS, INSTRUCT_COLUMN, INSTRUCT_ENABLED, MAIN_API, SYSPROMPT_BLOCK, SYSPROMPT_ENABLED } from './selectors.ts';

/** Own nodes and listeners, undone by removeFormattingRows(). */
let made: HTMLElement[] = [];
let unlisten: (() => void)[] = [];
/** Each switch and the checkbox it shows. */
let switches: { control: HTMLElement; box: Selector<HTMLInputElement> }[] = [];
/** The Chat Completion notes, shown while that is the API. */
let notes: HTMLElement[] = [];

/** Shows the notes only with Chat Completion (SillyTavern's own test for its "Grayed-out options…" notice). */
function syncChatCompletionNotes() {
    const chatCompletion = document.querySelector(MAIN_API)?.value === 'openai';
    for (const note of notes) note.hidden = !chatCompletion;
}

const SWITCHES: Record<string, { box: Selector<HTMLInputElement>; title: string; subtitle: string; icon: string }> = {
    instruct: { box: INSTRUCT_ENABLED, title: 'Instruct mode', subtitle: "Wraps each message in the template's sequences", icon: 'list-ordered' },
    sysprompt: { box: SYSPROMPT_ENABLED, title: 'Use the system prompt', subtitle: 'Sends these instructions before the chat', icon: 'scroll' },
};

/** The note shown only while Chat Completion is the API (syncChatCompletionNotes). */
function chatCompletionNote() {
    const note = h('div', { class: 'pt-fmt-cc', 'data-pt': '1' }, [
        notice({ status: 'info', text: 'Chat Completion ignores the greyed-out settings here. What it sends is set in AI → Prompts.' }),
        button({ label: 'Open Prompts', icon: 'list', onClick: () => openPresetsOn('prompts') }),
    ]);
    notes.push(note);
    return note;
}

function switchRow(id: string) {
    const spec = SWITCHES[id];
    const box = document.querySelector(spec.box);
    if (!box) return null;
    const row = listRow({
        title: spec.title, subtitle: spec.subtitle, icon: spec.icon, end: 'toggle', checked: box.checked,
        onToggle: on => {
            // SillyTavern's own checkbox: clicking it toggles it and fires its change, which saves.
            const now = document.querySelector(spec.box);
            if (now && now.checked !== on) now.click();
        },
    });
    const control = row.querySelector('[role="switch"]')!;
    switches.push({ control, box: spec.box });
    const sync = safe('formatting', () => setToggle(control, !!document.querySelector(spec.box)?.checked));
    box.addEventListener('change', sync);
    unlisten.push(() => box.removeEventListener('change', sync));
    return listGroup({ rows: [row] });
}

/**
 * Puts the switch rows and the Chat Completion note before each section's first block.
 * @param markAs the page's section marker
 */
export function addFormattingRows(markAs: (element: Element, id: string) => void) {
    removeFormattingRows();
    const places: [string, Element | null | undefined][] = [
        ['context', document.querySelector(CONTEXT_SETTINGS)],
        ['instruct', document.querySelector(INSTRUCT_COLUMN)],
        // The System prompt's heading (with its ⏻) comes just before its block.
        ['sysprompt', document.querySelector(SYSPROMPT_BLOCK)?.previousElementSibling ?? document.querySelector(SYSPROMPT_BLOCK)],
    ];
    for (const [id, first] of places) {
        if (!first?.parentElement) continue;
        const own = h('div', { class: 'pt-fmt-top', 'data-pt': '1' }, [SWITCHES[id] ? switchRow(id) : null, chatCompletionNote()]);
        first.before(own);
        markAs(own, id);
        made.push(own);
    }
    syncChatCompletionNotes();
    // The API picker: a person's pick fires its change; SillyTavern's own switches (a connection profile) announce it.
    const api = document.querySelector(MAIN_API);
    const onApi = safe('formatting', syncChatCompletionNotes);
    api?.addEventListener('change', onApi);
    const { eventSource, eventTypes } = globalThis.SillyTavern?.getContext?.() ?? {};
    const event = eventTypes?.MAIN_API_CHANGED;
    if (event) eventSource?.on?.(event, onApi);
    unlisten.push(() => {
        api?.removeEventListener('change', onApi);
        if (event) eventSource?.removeListener?.(event, onApi);
    });
}

/** SillyTavern may set a checkbox without telling anyone (loading settings): read them again. */
export function refreshFormattingRows() {
    for (const { control, box } of switches) setToggle(control, !!document.querySelector(box)?.checked);
    syncChatCompletionNotes();
}

export function removeFormattingRows() {
    for (const off of unlisten) off();
    for (const node of made) node.remove();
    made = [];
    unlisten = [];
    switches = [];
    notes = [];
}
