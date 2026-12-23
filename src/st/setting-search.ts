// Search settings, in place (DESIGN.md → Key screens → Settings): the search field at the top of Settings, and of
// SillyTavern's own settings list. Typing lists the matching SillyTavern settings right under the field, in place of
// the rows below it, and tapping one jumps to it. Nothing opens first: the field is the search.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { button } from '../ui/button.ts';
import { searchBox } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';

/** The settings read for one search stay this long, so typing never reads the page again on every key. */
const FRESH_MS = 5000;

/** A setting Find a setting can show: its row on the page, its label and section, and the text it matches. */
export type SettingItem = { row: HTMLElement; control?: HTMLElement; label: string; section: string; search: string; pageId?: string; /** One of Pocket Tavern's own pages opens it itself. */ show?: () => void };

/**
 * @param options.items reads the settings
 * @param options.open jumps to one
 * @param options.normalize lower case, without accents
 * @param [options.ask] asks the assistant with the words typed, when nothing matches
 * @returns the field with its results; while there are results, its parent gets `data-pt-searching`
 *   and hides everything else in it (styles/st/settings.css)
 */
export function settingSearch<T extends SettingItem>({ items, open, normalize, ask }: { items: () => Promise<T[]>; open: (item: T) => void; normalize: (text: string) => string; ask?: (() => ((words: string) => void) | null); }): HTMLElement {
    let cache: T[] | null = null;
    let readAt = 0;
    let reading = false;
    const hits = h('div', { class: 'pt-menu-list pt-setting-search-hits', hidden: true });
    const none = h('div', { class: 'pt-setting-search-none', hidden: true });
    let wrap: HTMLElement | null = null;
    const searching = (on: boolean | undefined) => wrap?.parentElement?.toggleAttribute('data-pt-searching', on);
    /** Reads the settings when the field is tapped, so they are there with the first letter. */
    const read = () => {
        if (reading || (cache && Date.now() - readAt <= FRESH_MS)) return;
        reading = true;
        items().then(safe('search settings', (found: T[]) => {
            const first = !cache;
            cache = found;
            readAt = Date.now();
            if (first && input.value) show(input.value);
        })).finally(() => {
            reading = false;
        });
    };
    const show = (query: string) => {
        const words = normalize(query).split(/\s+/).filter(Boolean);
        if (!words.length) {
            hits.replaceChildren();
            hits.hidden = true;
            none.hidden = true;
            searching(false);
            return;
        }
        read();
        if (!cache) return;
        // Those whose name has the words come first.
        const named = (item: T) => Number(words.every(word => normalize(item.label).includes(word)));
        const found = cache.filter(item => (item.show || item.row.isConnected) && words.every(word => item.search.includes(word))).sort((a, b) => named(b) - named(a)).slice(0, 60);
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
        const asking = found.length ? null : ask?.();
        none.replaceChildren(h('p', { class: 'pt-menu-foot', text: 'No setting matches that.' }), ...(asking ? [button({ label: 'Ask the assistant', icon: 'bot', onClick: () => {
            const words = input.value.trim();
            clear();
            asking(words);
        } })] : []));
        searching(true);
    };
    const field = searchBox({ placeholder: t('Search settings'), onSearch: show });
    const input = field.querySelector('input')!;
    input.addEventListener('focus', read);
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
