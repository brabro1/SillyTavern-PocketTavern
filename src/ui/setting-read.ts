// Reads the settings a page shows, from the page itself (DESIGN.md → The assistant → On its first page it also knows the app):
// their names, how they are set, and a way to set them through the control people press. So there is no second list to keep.
import { t } from '../core/i18n.ts';
import { choicesOf } from './list.ts';

/** `switch` is 'on' or 'off', a choice goes by its label, a number is written out; `shown` can only be looked at. */
export type SettingKind = 'switch' | 'choice' | 'number' | 'shown';
export type PageSetting = {
    el: HTMLElement; kind: SettingKind;
    label: string; section: string; hint: string;
    value: () => string;
    /** What it can be: only looked up when asked, a list of connections has to be read first. */
    can?: () => Promise<{ value: string; options?: string[]; min?: number; max?: number }>;
    set?: (value: string) => void | Promise<void>;
};

const wordsOf = (node: Element | null | undefined) => (node?.textContent ?? '').replace(/­/g, '').replace(/\s+/g, ' ').trim();
/** "Little (4,000 tokens)" is shown as "Little" in its row. */
const short = (text: string) => text.replace(/\s*[(（].*$/, '').trim();
/** Whether two values are the same setting, however they are written. */
export const sameValue = (a: string, b: string) => a === b || short(a) === short(b) || (a.trim() !== '' && b.trim() !== '' && Number(a) === Number(b));

export function choose(options: string[], value: string) {
    const plain = (text: string) => text.toLowerCase().replace(/^["'“”*]+|["'“”*.]+$/g, '').trim();
    const want = plain(value);
    if (!want) return undefined;
    return options.find(one => plain(one) === want) ?? options.find(one => plain(short(one)) === plain(short(value)));
}

const changed = (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
};
export const numberSetting = (input: HTMLInputElement, min: string, max: string) => ({
    kind: 'number' as const,
    value: () => input.value,
    can: async () => ({ value: input.value, ...(min !== '' && max !== '' ? { min: Number(min), max: Number(max) } : {}) }),
    set: (value: string) => changed(input, value),
});

/** The heading a row stands under. */
function sectionOf(el: Element) {
    for (let node = el.closest('.pt-list-section'); node; node = node.parentElement?.closest('.pt-list-section') ?? null) {
        const header = node.querySelector(':scope > .pt-list-header');
        if (header) return wordsOf(header);
    }
    return '';
}

function rowSetting(row: HTMLElement): Omit<PageSetting, 'el' | 'section'> | null {
    const label = wordsOf(row.querySelector('.pt-list-row-title'));
    if (!label) return null;
    const about = { label, hint: wordsOf(row.querySelector('.pt-list-row-subtitle')) };
    const control = row.querySelector('[role="switch"]');
    if (control) {
        const value = () => (control.getAttribute('aria-checked') === 'true' ? 'on' : 'off');
        return { ...about, kind: 'switch', value, can: async () => ({ value: value() }), set: want => { if (value() !== want) control.click(); } };
    }
    const value = () => wordsOf(row.querySelector('.pt-list-row-value'));
    const choices = choicesOf(row);
    if (!choices) return { ...about, kind: 'shown', value };
    return {
        ...about, kind: 'choice', value,
        can: async () => {
            const { options, current } = await choices();
            return { value: options.find(one => one.value === current)?.label ?? value(), options: options.map(one => one.label) };
        },
        set: async want => {
            const { options, onPick } = await choices();
            const picked = options.find(one => one.label === want) ?? options.find(one => sameValue(one.label, want));
            if (picked) onPick(picked.value);
        },
    };
}

/** Buttons of which one is on: segments, colours, themes. */
function oneOf(buttons: HTMLElement[], on: string, name: (button: HTMLElement) => string, offer = (_button: HTMLElement) => true): Pick<PageSetting, 'kind' | 'value' | 'can' | 'set'> {
    const value = () => {
        const now = buttons.find(button => button.getAttribute(on) === 'true');
        return now ? name(now) : '';
    };
    return { kind: 'choice', value, can: async () => ({ value: value(), options: buttons.filter(offer).map(name) }), set: want => buttons.find(button => name(button) === want)?.click() };
}

/** Every setting on one of Pocket Tavern's own pages, which need not be on screen. */
export function settingsOn(body: HTMLElement): PageSetting[] {
    const found: PageSetting[] = [];
    const themes = [...body.querySelectorAll('.pt-theme-card')];
    for (const el of body.querySelectorAll('.pt-list-row, .pt-number-row, .pt-form-field, .pt-list-section, .pt-theme-card')) {
        if (el.closest('[hidden]') || (el.classList.contains('pt-list-row') && el.querySelector('.pt-text-field'))) continue;
        const section = sectionOf(el);
        const add = (one: Omit<PageSetting, 'el' | 'section'> | null, under = section) => {
            if (one) found.push({ ...one, el, section: under, ...(el.dataset.byHand === undefined ? {} : { kind: 'shown', can: undefined, set: undefined }) });
        };
        if (el.classList.contains('pt-theme-card')) {
            // A theme of SillyTavern's brings its own avatar shape: only people pick those.
            if (el === themes[0]) add({ label: t('Theme'), hint: '', ...oneOf(themes, 'aria-pressed', card => wordsOf(card.querySelector('.pt-theme-name span')), card => !/^st:/.test(card.dataset.theme ?? '')) }, '');
        } else if (el.classList.contains('pt-number-row')) {
            const input = el.querySelector<HTMLInputElement>('.pt-value-input')!;
            const range = el.querySelector<HTMLInputElement>('input[type="range"]');
            add({ label: wordsOf(el.querySelector('.pt-number-label')), hint: wordsOf(el.querySelector('.pt-number-hint')), ...numberSetting(input, range?.min ?? '', range?.max ?? '') });
        } else if (el.classList.contains('pt-form-field')) {
            // What people wrote themselves stays theirs.
            add({ label: wordsOf(el.querySelector('.pt-form-label')), hint: wordsOf(el.querySelector('.pt-form-help')), kind: 'shown', value: () => '' });
        } else if (el.classList.contains('pt-list-section')) {
            const about = { label: section, hint: wordsOf(el.querySelector(':scope > .pt-choice-note')) };
            const range = el.querySelector<HTMLInputElement>(':scope > .pt-width-row input[type="range"]');
            const radios = [...el.querySelectorAll(':scope > [role="radiogroup"] > [role="radio"]')];
            if (range) add({ ...about, ...numberSetting(range, range.min, range.max) }, '');
            else if (radios.length) add({ ...about, ...oneOf(radios, 'aria-checked', button => button.getAttribute('aria-label') || wordsOf(button)) }, '');
        } else add(rowSetting(el));
    }
    return found.filter(one => one.label);
}
