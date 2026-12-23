// Finds every setting on SillyTavern's pages, with the section it is in: for Search settings, Find a setting and
// Chats' Search everything (DESIGN.md → Key screens → Settings).
import { normalizeText } from '../core/state.ts';
import { inActiveSection } from '../shell/choice-sheet.ts';
import { pickFromSelect } from '../shell/choice-sheet.ts';
import { numberSetting } from '../ui/setting-read.ts';
import type { PageSetting } from '../ui/setting-read.ts';
import type { SettingItem } from './setting-search.ts';

export const SEARCH_PAGES = ['ai-config-button', 'sys-settings-button', 'advanced-formatting-button', 'user-settings-button', 'extensions-settings-button'];

const NO_TEXT = new Set(['SELECT', 'OPTION', 'TEXTAREA', 'SCRIPT', 'STYLE']);

/** The words written on a control or a heading, without what is inside its fields and lists. */
export function ownText(element: Element) {
    if (element.closest('select, option, textarea, script, style, .pt-skip')) return '';
    let text = '';
    // Never goes into a list: SillyTavern's lists of models hold thousands of names.
    const read = (parent: Element) => {
        for (let node = parent.firstChild; node && text.length < 160; node = node.nextSibling) {
            if (node.nodeType === Node.TEXT_NODE) text += ` ${node.nodeValue}`;
            else if (node instanceof Element && !NO_TEXT.has(node.tagName) && !node.classList.contains('pt-skip')) read(node);
        }
    };
    read(element);
    return text.replace(/\s+/g, ' ').trim();
}

/** The section each control is in, for one page: its headings are looked up once, in the order they are written. */
function sectionFinder(root: HTMLElement) {
    // A heading of another API is not over anything that shows.
    const headings = Array.from(root.querySelectorAll('h2, h3, h4, h5, .standoutHeader')).filter(heading => inActiveSection(heading, root, true));
    const texts = new Map<Element, string>();
    const textOf = (element: Element) => {
        let text = texts.get(element);
        if (text === undefined) texts.set(element, text = ownText(element));
        return text;
    };
    return (row: HTMLElement) => {
        const parts: string[] = [];
        const drawer = row.closest('.inline-drawer');
        if (drawer && root.contains(drawer)) {
            const header = drawer.querySelector(':scope > .inline-drawer-header, :scope > .inline-drawer-toggle');
            const text = header ? textOf(header) : '';
            if (text) parts.push(text);
        }
        // The last heading written before it.
        let from = 0;
        let to = headings.length;
        while (from < to) {
            const middle = (from + to) >> 1;
            if (headings[middle].compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING) from = middle + 1;
            else to = middle;
        }
        const headingText = from ? textOf(headings[from - 1]) : '';
        if (headingText && !parts.includes(headingText)) parts.unshift(headingText);
        return parts.join(' › ').slice(0, 80);
    };
}

/** Controls Pocket Tavern hides via CSS because it owns or replaces them: keep them out of Find a setting. */
const HIDDEN_SETTINGS_SEL = '#movingUIModeCheckBlock, #blur_strength, #shadow_width, #fast_ui_mode, #noShadowsmode, #compact_input_area, #expandMessageActions, #themes, #extensions_autoconnect, #extensions_url, #settingsSearch';
/** The control itself, or the label around it, or the number beside its slider. */
const hiddenByUs = (control: Element) => !!control.closest(HIDDEN_SETTINGS_SEL) || !!(control.matches('.checkbox_label') && control.querySelector(HIDDEN_SETTINGS_SEL))
    || (/_counter$/.test(control.id) && !!document.getElementById(control.id.replace(/_counter$/, ''))?.matches(HIDDEN_SETTINGS_SEL));

/** The controls of one page, one after another: whoever asks can stop in between. Pocket Tavern's own are on its pages. */
function* walk(root: HTMLElement): Generator<SettingItem | null> {
    const seen = new Set();
    const labels = new Set();
    const sectionOf = sectionFinder(root);
    for (const control of root.querySelectorAll('input:not([type="hidden"]):not([type="file"]), select, textarea, .menu_button, .checkbox_label')) {
        yield null;
        if (control.closest('.template_element, #pt-sheet, #pt_settings') || hiddenByUs(control)) continue;
        // Include controls inside collapsed .inline-drawer-content (revealSetting opens them on tap).
        if (!inActiveSection(control, root, true)) continue;
        let row: HTMLElement | null = control;
        let label = '';
        for (let depth = 0; depth < 5 && row && row !== root; depth++, row = row.parentElement) {
            label = ownText(row) || (row === control ? (control.getAttribute('title') || control.getAttribute('placeholder') || '') : '');
            if (label.length >= 2) break;
        }
        if (!row || row === root || label.length < 2 || seen.has(row)) continue;
        seen.add(row);
        const section = sectionOf(row);
        const key = `${label}|${section}`;
        if (labels.has(key)) continue;
        labels.add(key);
        yield { row, control: control as HTMLElement, label: label.length > 90 ? `${label.slice(0, 90)}…` : label, section, search: normalizeText(`${label} ${section}`) };
    }
}

/** Every setting on this page. */
export const settingItems = (root: HTMLElement) => [...walk(root)].filter(item => item !== null);

/** How long the search may work before the screen gets its turn, in ms. */
const SLICE = 8;

/** The same for a page nobody is looking at: SillyTavern's Extensions alone can hold a thousand controls. */
export async function settingItemsInTurns(root: HTMLElement) {
    const items: SettingItem[] = [];
    let start = performance.now();
    for (const item of walk(root)) {
        if (item) items.push(item);
        if (performance.now() - start < SLICE) continue;
        await new Promise(resolve => setTimeout(resolve, 0));
        start = performance.now();
    }
    return items;
}

/** Pages whose settings the assistant may set; connections and extensions are only shown. */
const SETTABLE = ['ai-config-button', 'advanced-formatting-button', 'user-settings-button'];
/** Picking a preset or a template sets many things at once, and the language needs a reload. */
const ONLY_SHOWN = /preset|sysprompt|ui_language/i;
/** A longer list is things people have, not a setting. */
const MOST_OPTIONS = 60;

/** One of SillyTavern's settings, read and set through its own control. */
export function pageSettingOf({ row, control, label, section }: SettingItem, pageId: string): PageSetting {
    const about = { el: row, label, section, hint: control?.getAttribute('title')?.replace(/\s+/g, ' ').trim() ?? '' };
    const only: PageSetting = { ...about, kind: 'shown', value: () => '' };
    if (!SETTABLE.includes(pageId) || !control || (control as HTMLInputElement).disabled || ONLY_SHOWN.test(control.id)) return only;
    const box = control.matches('.checkbox_label') ? control.querySelector('input[type="checkbox"]') : control;
    if (box instanceof HTMLSelectElement) {
        const nameOf = (option: HTMLOptionElement | undefined) => option?.textContent?.trim() ?? '';
        const value = () => nameOf(box.selectedOptions[0]);
        const options = [...box.options].filter(option => !option.disabled);
        if (box.multiple || options.length > MOST_OPTIONS) return only;
        return { ...about, kind: 'choice', value, can: async () => ({ value: value(), options: options.map(nameOf) }), set: want => {
            const option = options.find(one => nameOf(one) === want);
            if (option) pickFromSelect(box, option.value);
        } };
    }
    if (!(box instanceof HTMLInputElement)) return only;
    if (box.type === 'checkbox') {
        const value = () => (box.checked ? 'on' : 'off');
        return { ...about, kind: 'switch', value, can: async () => ({ value: value() }), set: want => { if (value() !== want) box.click(); } };
    }
    return box.type === 'range' || box.type === 'number' ? { ...about, ...numberSetting(box, box.min, box.max) } : only;
}
