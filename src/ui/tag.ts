// Chips (DESIGN.md → Components → Chips): 32px pills with a 44px hit area, for filters, tags, quick
// replies and keywords. Removable ones have a ✕ with its own 44px hit area. Styles in styles/components/tag.css.
import { h } from '../core/dom.ts';
import { svgIcon } from './icons.ts';

/**
 * @param [options.label] Pocket Tavern's own words, or
 * @param [options.rawLabel] user data (a keyword, a tag), never translated
 * @param [options.selected] for filters: shown as chosen (aria-pressed)
 * @param [options.onRemove] adds a ✕
 */
export function tag({ label, rawLabel, selected, onClick, onRemove }: { label?: string; rawLabel?: string; selected?: boolean; onClick?: () => void; onRemove?: () => void; }) {
    const text = rawLabel !== undefined ? { raw: rawLabel } : { text: label };
    const main = onClick || selected !== undefined
        ? h('button', { type: 'button', class: 'pt-tag-main pt-focus', 'aria-pressed': selected === undefined ? undefined : String(!!selected), onclick: onClick }, [h('span', { class: 'pt-tag-label', ...text })])
        : h('span', { class: 'pt-tag-main' }, [h('span', { class: 'pt-tag-label', ...text })]);
    const remove = onRemove
        ? h('button', { type: 'button', class: 'pt-tag-remove pt-focus', 'aria-label': 'Remove', title: 'Remove', onclick: onRemove }, [svgIcon('x', 'pt-tag-remove-icon')])
        : null;
    return h('span', { class: `pt-tag${selected ? ' pt-tag--selected' : ''}${onRemove ? ' pt-tag--removable' : ''}` }, [main, remove]);
}
