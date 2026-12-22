// The segmented control (DESIGN.md → Components → Segmented control): 2–4 options that change a view
// or a mode. Arrow keys move between them. Styles in styles/components/segments.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';

/** A soft hyphen where a joined name changes case ("Silly­Tavern's"), so a narrow segment breaks it there. */
const softHyphens = (text: string) => String(text).replace(/(\p{Ll})(\p{Lu})/gu, '$1­$2');

/** One choice: Pocket Tavern's own `label` (translated), or a `rawLabel` shown as it is. */
export type SegmentOption = { value: string; ariaLabel?: string; title?: string } & ({ label: string; rawLabel?: undefined } | { rawLabel: string; label?: string });

/**
 * @param options.label what it chooses, for screen readers (translated)
 * @param options.options 2–4 options (labels translated)
 */
export function segments({ label, options, value, onChange }: { label: string; options: SegmentOption[]; value: string; onChange?: (value: string) => void; }) {
    const buttons = options.map(option => h('button', {
        type: 'button',
        role: 'radio',
        class: 'pt-segment pt-focus',
        'data-value': option.value,
        ...(option.ariaLabel ? { 'aria-label': option.ariaLabel } : {}),
        ...(option.title ? { title: option.title } : {}),
        ...(option.rawLabel !== undefined ? { raw: option.rawLabel } : { raw: softHyphens(t(option.label)) }),
    }));
    const group = h('div', { class: options.length >= 4 ? 'pt-segments pt-segments--many' : 'pt-segments', role: 'radiogroup', 'aria-label': label }, buttons);
    const select = (next: string | undefined, notify: boolean) => {
        // Every segment has a data-value, so `next` is always one of the options' values.
        for (const button of buttons) {
            const on = button.dataset.value === next;
            button.setAttribute('aria-checked', String(on));
            button.tabIndex = on ? 0 : -1;
        }
        if (notify) onChange?.(next!);
    };
    group.addEventListener('click', event => {
        const button = (event.target as Element).closest('.pt-segment');
        if (button && button.getAttribute('aria-checked') !== 'true') select(button.dataset.value, true);
    });
    group.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const rtl = getComputedStyle(group).direction === 'rtl';
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const forward = (event.key === 'ArrowRight') !== rtl;
        const to = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (at + (forward ? 1 : -1) + buttons.length) % buttons.length;
        buttons[to].focus();
        select(buttons[to].dataset.value, true);
    });
    select(value, false);
    return group;
}

/**
 * A setting chosen with a segmented control, as a group on a settings page: its name above, the
 * control, and one line about the current choice under it.
 * @param options.title (translated)
 * @param [options.note] one line (translated), or one per choice
 */
export function choiceSetting({ title, options, value, note, onChange }: { title: string; options: SegmentOption[]; value: string; note?: string | ((value: string) => string); onChange: (value: string) => void; }) {
    const line = h('p', { class: 'pt-choice-note' });
    const show = (current: string) => {
        const text = typeof note === 'function' ? note(current) : note;
        line.textContent = text ? t(text) : '';
        line.hidden = !text;
    };
    show(value);
    const control = segments({ label: title, options, value, onChange: next => { show(next); onChange(next); } });
    return h('section', { class: 'pt-list-section pt-choice-setting' }, [
        h('div', { class: 'pt-list-header', text: title }),
        control,
        line,
    ]);
}

/**
 * A setting chosen with a slider, as a group on a settings page: its name above, the slider and its value, one line
 * under it. `onChange` runs when the slider is let go (the value shows while dragging).
 */
export function rangeSetting({ title, min, max, step = 1, value, unit, note, onChange }: { title: string; min: number; max: number; step?: number; value: number; unit: string; note: string; onChange: (value: number) => void; }) {
    const shown = h('span', { class: 'pt-width-value', 'aria-hidden': 'true' });
    const input = h('input', { type: 'range', class: 'pt-width-range pt-focus', min: String(min), max: String(max), step: String(step), 'aria-label': title });
    input.value = String(value);
    const show = () => {
        input.style.setProperty('--pt-share', String((Number(input.value) - min) / (max - min)));
        shown.textContent = `${input.value}${unit}`;
    };
    show();
    input.addEventListener('input', () => show());
    input.addEventListener('change', () => onChange(Number(input.value)));
    return h('section', { class: 'pt-list-section pt-choice-setting' }, [
        h('div', { class: 'pt-list-header', text: title }),
        h('div', { class: 'pt-width-row' }, [input, shown]),
        h('p', { class: 'pt-choice-note', text: note }),
    ]);
}
