// Settings → Appearance → Bar themes (DESIGN.md → Bar themes): the ones that come with Pocket Tavern, yours, and where they
// show; and Find themes, Firefox's themes on Mozilla's site. Every action is supplied by src/core/bar-pages.ts.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { barPreview } from '../ui/bar-preview.ts';
import { button } from '../ui/button.ts';
import { emptyState } from '../ui/feedback.ts';
import { searchBox } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import type { Found, Shelf } from '../features/firefox-themes.ts';
import type { PageSpec } from '../shell/page.ts';
import type { BarTheme } from '../themes/bars.ts';

function barCard({ theme, name, note, selected, onPick }: { theme: BarTheme | null; name: { text?: string; raw?: string }; note?: string; selected: boolean; onPick: () => void }) {
    return h('button', { type: 'button', class: `pt-theme-card pt-focus ${selected ? 'pt-theme-on' : ''}`, 'aria-pressed': String(selected), 'data-bars': theme?.id ?? '', onclick: onPick }, [
        barPreview(theme),
        h('span', { class: 'pt-theme-name' }, [h('span', name.raw !== undefined ? { raw: name.raw } : { text: name.text }), selected ? svgIcon('check', 'pt-theme-check') : null]),
        note ? h('span', { class: 'pt-theme-note', raw: note }) : null,
    ]);
}

export function barsPage(actions: {
    /** The id of the one in use, or ''. */
    current: () => string;
    ready: () => BarTheme[];
    yours: () => BarTheme[];
    pick: (id: string) => void;
    edit: () => void;
    find: () => void;
    make: (anchor: HTMLElement) => void;
    openFile: () => void;
    get: (key: 'barsMenu' | 'barsTop' | 'barsMove') => boolean;
    set: (key: 'barsMenu' | 'barsTop' | 'barsMove', on: boolean) => void;
}): PageSpec {
    return {
        title: 'Bar themes',
        long: 'A picture or colours for the menu and the top bar',
        icon: 'panel-left',
        render: body => {
            const current = actions.current();
            const yours = actions.yours();
            const mine = yours.find(theme => theme.id === current);
            body.append(listGroup({ rows: [
                mine ? listRow({ rawTitle: t('Edit {name}', { name: mine.name }), subtitle: 'Its picture and every colour, live', icon: 'pencil', onClick: actions.edit }) : null,
                listRow({ title: 'Find themes', subtitle: "Thousands of free ones made for Firefox, on Mozilla's site", icon: 'search', onClick: actions.find }),
                listRow({ title: 'Make your own', subtitle: 'From a picture, from colours, or from the one in use', icon: 'plus', onClick: event => actions.make(event.currentTarget) }),
                listRow({ title: 'Open a file', subtitle: 'A Firefox theme (.xpi), a picture, or a bar theme someone shared', icon: 'file-import', onClick: actions.openFile }),
            ] }));
            if (yours.length) body.append(h('section', { class: 'pt-list-section' }, [
                h('div', { class: 'pt-list-header', text: 'Yours' }),
                h('div', { class: 'pt-themes' }, yours.map(theme => barCard({ theme, name: { raw: theme.name }, note: theme.author ? t('by {name}', { name: theme.author }) : '', selected: theme.id === current, onPick: () => actions.pick(theme.id) }))),
            ]));
            body.append(h('section', { class: 'pt-list-section' }, [
                h('div', { class: 'pt-list-header', text: 'Ready made' }),
                h('div', { class: 'pt-themes' }, [
                    barCard({ theme: null, name: { text: 'None' }, selected: !current, onPick: () => actions.pick('') }),
                    ...actions.ready().map(theme => barCard({ theme, name: { text: theme.name }, selected: theme.id === current, onPick: () => actions.pick(theme.id) })),
                ]),
                h('p', { class: 'pt-choice-note', text: 'They go over any theme: the pages keep its colours.' }),
            ]));
            const toggle = (key: 'barsMenu' | 'barsTop' | 'barsMove', title: string, subtitle: string) => listRow({ title, subtitle, end: 'toggle', checked: actions.get(key), onToggle: on => actions.set(key, on) });
            body.append(listGroup({ header: 'Where they show', rows: [
                toggle('barsMenu', 'On the menu', 'The tabs at the bottom on a phone, the menu at the side on a computer.'),
                toggle('barsTop', 'On the top bar', 'The bar with the title, over every page.'),
                toggle('barsMove', 'Moving pictures', 'Some twinkle or move. Off, they stand still.'),
            ] }));
        },
    };
}

const SHELVES: [Shelf, string][] = [
    ['recommended', 'Recommended'], ['popular', 'Popular'], ['animated', 'Animated'], ['nature', 'Nature'], ['scenery', 'Scenery'],
    ['abstract', 'Abstract'], ['seasonal', 'Seasonal'], ['music', 'Music'], ['film-and-tv', 'Film and TV'], ['new', 'New'],
];

export type FindState = { query: string; shelf: Shelf; themes: Found[]; more: boolean; status: 'idle' | 'loading' | 'failed'; /** The one being downloaded. */ getting: number };

export function findBarsPage(actions: {
    state: () => FindState;
    /** Runs `drawn` each time the list changed while this page is open. */
    onChange: (drawn: () => void) => void;
    search: (query: string) => void;
    shelf: (shelf: Shelf) => void;
    more: () => void;
    again: () => void;
    get: (found: Found) => void;
    /** The link of the theme in use, when it came from here. */
    inUse: () => string;
}): PageSpec {
    return {
        title: 'Find themes',
        long: "Firefox's themes for the bars",
        icon: 'search',
        render: body => {
            const field = searchBox({ placeholder: "Search Firefox's themes", onSearch: actions.search });
            const input = field.querySelector('input');
            if (input) input.value = actions.state().query;
            const shelves = h('div', { class: 'pt-bar-shelves', role: 'group', 'aria-label': 'Kinds of themes' });
            const list = h('div', { class: 'pt-bar-found', 'aria-live': 'polite' });
            const foot = h('div', { class: 'pt-bar-foot' });
            const card = (found: Found) => {
                const [on, busy] = [found.link !== '' && found.link === actions.inUse(), actions.state().getting === found.id];
                return h('button', { type: 'button', class: `pt-bar-card pt-focus ${on ? 'pt-theme-on' : ''}`, 'data-id': found.id, 'aria-pressed': String(on), 'aria-busy': busy ? 'true' : null, onclick: () => actions.get(found) }, [
                    found.preview ? h('img', { class: 'pt-bar-card-picture', src: found.preview, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('span', { class: 'pt-bar-card-picture' }),
                    h('span', { class: 'pt-bar-card-line' }, [
                        h('span', { class: 'pt-bar-card-text' }, [
                            h('span', { class: 'pt-bar-card-name', dir: 'auto', raw: found.name }),
                            found.author ? h('span', { class: 'pt-bar-card-by', raw: t('by {name}', { name: found.author }) }) : null,
                        ]),
                        h('span', { class: 'pt-bar-card-end' }, [on ? svgIcon('check', 'pt-theme-check') : h('span', { text: busy ? 'Getting it…' : 'Use' })]),
                    ]),
                ]);
            };
            const redraw = () => {
                const { query, shelf, themes, more, status } = actions.state();
                shelves.replaceChildren(...SHELVES.map(([value, label]) => h('button', { type: 'button', class: 'pt-bar-shelf pt-focus', 'aria-pressed': String(!query && value === shelf), text: label, onclick: () => { if (input) input.value = ''; actions.shelf(value); } })));
                list.replaceChildren(...themes.map(card));
                foot.replaceChildren();
                if (status === 'loading') foot.append(h('p', { class: 'pt-choice-note', role: 'status', text: 'Looking for themes…' }));
                else if (status === 'failed') foot.append(emptyState({ icon: 'cloud-download', text: "Mozilla's site did not answer. Check your connection.", action: { label: 'Try again', onClick: actions.again } }));
                else if (!themes.length) foot.append(emptyState({ icon: 'search', text: 'No themes with these words.' }));
                else if (more) foot.append(button({ label: 'Show more', onClick: actions.more }));
            };
            body.append(
                field, shelves, list, foot,
                h('p', { class: 'pt-choice-note', text: "These are Firefox's themes. What you search for goes to Mozilla (addons.mozilla.org), and a theme you use is downloaded from there and kept in your SillyTavern. Each belongs to the person who made it." }),
            );
            actions.onChange(redraw);
            redraw();
        },
    };
}
