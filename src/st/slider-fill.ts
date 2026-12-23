// SillyTavern's sliders show how far they are filled (the track up to the knob in the accent), since a phone's
// native range input shows nothing of that. Kept up to date as they move.
import { mark } from '../core/dom.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, '$j'> = null!;

export function setupSliderFill(supplied: typeof deps) {
    deps = supplied;
}

// ------------------------------------------------------------ slider fill

/** SillyTavern leaves the slider's filled part at a fixed width; make it follow the value. */
function updateRangeFill(input: HTMLInputElement) {
    const min = input.min === '' ? 0 : Number(input.min);
    const max = input.max === '' ? 100 : Number(input.max);
    const value = Number(input.value);
    const percent = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;
    input.style.setProperty('--pt-fill', `${percent.toFixed(1)}%`);
}

/** Marks slider containers with plain classes instead of CSS :has(> .neo-range-slider), which caused
 *  full-drawer style invalidations on every DOM mutation inside SillyTavern's drawers. */
function markSliderHost(input: HTMLElement) {
    if (!input.classList.contains('neo-range-slider')) return;
    const col = input.parentElement;
    if (col?.classList.contains('flexFlowColumn')) {
        mark(col, 'pt-range-col');
        const row = col.parentElement;
        if (row?.classList.contains('flex-container') && row.classList.contains('flexFlowRow')) {
            mark(row, 'pt-range-row');
        }
        for (const child of col.children) {
            if (child.tagName === 'DIV' && child.querySelector(':scope > .neo-range-input')) {
                mark(child, 'pt-range-input-wrap');
            }
        }
    }
}

export function fillRanges(root: ParentNode = document) {
    for (const input of root.querySelectorAll<HTMLInputElement>('input[type="range"]')) {
        updateRangeFill(input);
        markSliderHost(input);
    }
}

export function watchRanges(on: boolean) {
    const $ = deps.$j();
    $(document).off('.ptRange');
    if (on) {
        // jQuery delegation sees both real input and SillyTavern's own .trigger('input').
        $(document).on('input.ptRange change.ptRange', 'input[type="range"]', function () {
            updateRangeFill(this);
        });
        // Keep the slider fill in sync when a user types into a paired number pill.
        $(document).on('input.ptRange change.ptRange', 'input.neo-range-input[data-for]', function () {
            const master = this.dataset.for ? document.getElementById<HTMLInputElement>(this.dataset.for) : null;
            if (master && master.type === 'range') updateRangeFill(master);
        });
        // Tapping or clicking a slider's value pill selects the number for quick replacement.
        $(document).on('focus.ptRange', 'input.neo-range-input, .range-block-counter input[type="number"]', function () {
            this.select();
        });
        fillRanges();
    } else {
        for (const input of document.querySelectorAll('input[type="range"]')) input.style.removeProperty('--pt-fill');
        for (const el of document.querySelectorAll('.pt-range-col, .pt-range-row, .pt-range-input-wrap')) {
            el.classList.remove('pt-range-col', 'pt-range-row', 'pt-range-input-wrap');
        }
    }
}
