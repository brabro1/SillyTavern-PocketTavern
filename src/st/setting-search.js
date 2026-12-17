// Search settings, in place (DESIGN.md → Key screens → Settings): the search field at the top of Settings, and of
// SillyTavern's own settings list. Typing lists the matching SillyTavern settings right under the field, in place of
// the rows below it, and tapping one jumps to it. Nothing opens first: the field is the search.
import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { searchBox } from '../ui/field.js';
import { svgIcon } from '../ui/icons.js';

/** The settings read for one search stay this long, so typing never reads the page again on every key. */
const FRESH_MS = 5000;

/**
 * @param {object} options
 * @param {() => { row: Element, label: string, section: string, search: string }[]} options.items reads the settings
 * @param {(item: { row: Element }) => void} options.open jumps to one
 * @param {(text: string) => string} options.normalize lower case, without accents
 * @returns {HTMLElement} the field with its results; while there are results, its parent gets `data-pt-searching`
 *   and hides everything else in it (styles/st/settings.css)
 */
export function settingSearch({ items, open, normalize }) {
    let cache = null;
    let readAt = 0;
    const hits = h('div', { class: 'pt-menu-list pt-setting-search-hits', hidden: true });
    const none = h('p', { class: 'pt-menu-foot', text: 'No setting matches that.', hidden: true });
    let wrap = null;
    const searching = on => wrap?.parentElement?.toggleAttribute('data-pt-searching', on);
    const field = searchBox({
        placeholder: t('Search settings'),
        onSearch: query => {
            const words = normalize(query).split(/\s+/).filter(Boolean);
            if (!words.length) {
                hits.replaceChildren();
                hits.hidden = true;
                none.hidden = true;
                searching(false);
                return;
            }
            if (!cache || Date.now() - readAt > FRESH_MS) {
                cache = items();
                readAt = Date.now();
            }
            const found = cache.filter(item => item.row.isConnected && words.every(word => item.search.includes(word))).slice(0, 60);
            hits.replaceChildren(...found.map(item => h('button', {
                type: 'button',
                class: 'pt-menu-row pt-focus',
                onclick: () => {
                    clear();
                    open(item);
                },
            }, [
                svgIcon('search', 'pt-menu-row-icon'),
                h('span', { class: 'pt-row-text' }, [h('span', { raw: item.label }), item.section ? h('small', { raw: item.section }) : null]),
            ])));
            hits.hidden = !found.length;
            none.hidden = found.length > 0;
            searching(true);
        },
    });
    const input = field.querySelector('input');
    // Enter opens the first result.
    input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        hits.querySelector('.pt-menu-row')?.click();
    });
    /** Empties the field and lets go of it (the keyboard goes down), so the page is whole again on return. */
    function clear() {
        input.value = '';
        input.dispatchEvent(new Event('input'));
        input.blur();
        hits.replaceChildren();
        hits.hidden = true;
        none.hidden = true;
        searching(false);
        cache = null;
    }
    wrap = h('div', { class: 'pt-setting-search' }, [field, hits, none]);
    return wrap;
}
