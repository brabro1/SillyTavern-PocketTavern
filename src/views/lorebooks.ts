// The Lorebooks place (DESIGN.md → Key screens → Lorebooks): Active lorebooks, Activation settings, New
// lorebook and Import, then every lorebook as a row that opens its page (SillyTavern's editor for that one
// lorebook). Every value is read from SillyTavern and every change goes through its own controls.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { searchBox } from '../ui/field.ts';
import { listGroup, listRow } from '../ui/list.ts';
import type { PageSpec } from '../shell/page.ts';

/** SillyTavern's World Info page belongs to the Lorebooks place: Back from it returns here. */
export const LOREBOOK_PAGE = 'WI-SP-button';

/** More lorebooks than this get a filter field. */
const FILTER_FROM = 8;

const clean = (text: string) => String(text ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim();

export type Lorebook = {
    /** Its name (user data). */
    name: string;
    /** On for every chat. */
    active: boolean;
};

/** The Lorebooks page; every action is supplied by the shell. */
export function lorebooksPage(actions: {
    /** Every lorebook, in SillyTavern's order. */
    books: () => Lorebook[];
    /** Opens the Active lorebooks picker. */
    pickActive: () => void;
    /** SillyTavern's activation settings, as a page. */
    openSettings: () => void;
    /** SillyTavern's own New button (it asks for a name). */
    create: () => void;
    /** An entry made with the AI's help. */
    /** Opens Create, or null when it is off. */
    createWithHelp: () => (() => void) | null;
    /** SillyTavern's own Import button. */
    importBook: () => void;
    /** A lorebook's page. */
    openBook: (name: string) => void;
}): PageSpec {
    return {
        title: 'Lorebooks',
        long: 'Lorebooks and their entries',
        icon: 'book',
        render: body => {
            const books = actions.books();
            const active = books.filter(book => book.active).length;
            const booksWrap = h('div', { class: 'pt-lore-books-wrap' });
            const emptyMatch = h('p', { class: 'pt-filter-none', text: 'Nothing matches that.', hidden: true });
            const bookRows = books.map(book => ({
                search: clean(book.name),
                row: listRow({ rawTitle: book.name, subtitle: book.active ? 'Active in every chat' : undefined, icon: 'book', onClick: () => actions.openBook(book.name) }),
            }));
            if (books.length > FILTER_FROM) {
                body.append(h('div', { class: 'pt-filter-bar' }, [searchBox({
                    placeholder: 'Filter lorebooks',
                    onSearch: value => {
                        const words = clean(value).split(/\s+/).filter(Boolean);
                        let shown = 0;
                        for (const item of bookRows) {
                            const hit = !words.length || words.every(word => item.search.includes(word));
                            item.row.hidden = !hit;
                            if (hit) shown += 1;
                        }
                        booksWrap.hidden = shown === 0;
                        emptyMatch.hidden = !words.length || shown > 0;
                    },
                })]));
            }
            body.append(listGroup({ rows: [
                listRow({ title: 'Global lorebooks', subtitle: 'On in every chat', icon: 'book', end: 'picker', value: t('{count} of {total}', { count: active, total: books.length }), onClick: actions.pickActive }),
                listRow({ title: 'Activation settings', subtitle: 'Scan depth, budget and recursion', icon: 'zap', onClick: actions.openSettings }),
            ] }));
            const create = actions.createWithHelp();
            body.append(listGroup({ rows: [
                listRow({ title: 'New lorebook', icon: 'plus', end: 'none', onClick: actions.create }),
                ...(create ? [listRow({ title: 'Create with help', subtitle: 'A whole lorebook or one entry from your idea', icon: 'sprout', onClick: create })] : []),
                listRow({ title: 'Import', subtitle: 'A lorebook file (.json, .lorebook or .png)', icon: 'file-import', end: 'none', onClick: actions.importBook }),
            ] }));
            if (books.length) {
                booksWrap.append(listGroup({ header: 'Lorebooks', rows: bookRows.map(item => item.row) }));
                body.append(booksWrap, emptyMatch);
            } else {
                body.append(h('p', { class: 'pt-filter-none', text: 'No lorebooks yet. New lorebook starts one.' }));
            }
        },
    };
}
