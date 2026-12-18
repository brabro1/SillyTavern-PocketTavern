// The number row (DESIGN.md → Components → Number and slider, issue #12): a label, the value pill at
// the end and a slider under them. No −/+ buttons, ever. Styles in styles/components/number.css.
//
// The value pill: tapping selects the number and opens the numeric keyboard; Enter or leaving
// commits; Escape reverts; out-of-range values snap to the limit; ↑/↓ change by one step (Shift ×10).
import { h } from '../core/dom.ts';

let next = 0;

/** A number row, which can show a value that changed elsewhere. */
export type NumberRow = HTMLDivElement & { setValue(value: number): void };

const decimals = (step: number) => (String(step).split('.')[1] ?? '').length;

/**
 * @param options.label (translated)
 * @param [options.hint] optional one-line description under the label (translated)
 * @param [options.min] without min and max it is just the value pill
 * @param [options.unit] shown after the number in secondary text (translated)
 * @param [options.onChange] after a commit or while the slider moves
 */
export function numberRow({ label, hint, value, min, max, step = 1, unit, onChange }: { label: string; hint?: string; value: number; min?: number; max?: number; step?: number; unit?: string; onChange?: (value: number) => void }): NumberRow {
    const id = `pt-number-${++next}`;
    const ranged = Number.isFinite(min) && Number.isFinite(max);
    const places = decimals(step);
    // min and max are both numbers whenever `ranged` is true.
    const clamp = (n: number) => (ranged ? Math.min(max!, Math.max(min!, n)) : n);
    const show = (n: number) => (Number.isFinite(n) ? n.toFixed(places) : '');
    let current = clamp(Number(value));

    const input = h('input', { id, class: 'pt-value-input pt-focus', type: 'text', inputmode: places ? 'decimal' : 'numeric', autocomplete: 'off', spellcheck: 'false' });
    input.value = show(current);
    const pill = h('span', { class: 'pt-value-pill' }, [input, unit ? h('span', { class: 'pt-value-unit', text: unit }) : null]);
    const slider = ranged
        ? h('input', { class: 'pt-slider pt-focus', type: 'range', min, max, step, 'aria-labelledby': `${id}-label` })
        : null;
    if (slider) slider.value = String(current);

    const paint = () => {
        input.value = show(current);
        if (!slider) return;
        slider.value = String(current);
        slider.style.setProperty('--pt-fill', `${((current - min!) / (max! - min! || 1)) * 100}%`);
    };
    const set = (n: number | string, notify: boolean) => {
        const parsed = Number(String(n).replace(',', '.'));
        if (!Number.isFinite(parsed)) return paint();
        current = clamp(Number(parsed.toFixed(places)));
        paint();
        if (notify) onChange?.(current);
    };

    input.addEventListener('focus', () => input.select());
    input.addEventListener('change', () => set(input.value, true));
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
            event.preventDefault();
            input.blur();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            paint();
            input.blur();
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const by = step * (event.shiftKey ? 10 : 1) * (event.key === 'ArrowUp' ? 1 : -1);
            set(current + by, true);
            input.select();
        }
    });
    slider?.addEventListener('input', () => set(slider.value, true));

    // setValue is added below, before the row is handed out.
    const row = h('div', { class: `pt-number-row${ranged ? '' : ' pt-number-row--plain'}` }, [
        h('label', { class: 'pt-number-label', id: `${id}-label`, for: id, text: label }),
        pill,
        hint ? h('p', { class: 'pt-number-hint', text: hint }) : null,
        slider,
    ]) as NumberRow;
    paint();
    /** Shows a value that changed elsewhere (SillyTavern), without calling onChange. */
    row.setValue = (n: number) => set(n, false);
    return row;
}
