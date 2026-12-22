// Opens Create (src/views/create.ts) from Characters, Personas, Lorebooks or Search, remembering where Back returns, and
// its two pickers: which characters an entry is for, and which lorebook it goes in.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { avatar } from '../ui/avatar.ts';
import { searchBox } from '../ui/field.ts';
import { listRow } from '../ui/list.ts';
import { showKind } from '../views/create.ts';
import { SUB_PAGES } from '../views/settings.ts';
import { lorebookNames } from './chats-home.ts';
import { openChoiceSheet } from './choice-sheet.ts';
import { currentPageId, openPage } from './pages.ts';
import { MenuSheet, showSheet } from './sheet.ts';
import type { AppDeps } from '../core/deps.ts';
import type { Kind, Making } from '../features/create.ts';

/** More characters than this get a filter field. */
const FILTER_FROM = 8;

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context' | 'normalizeText'> = null!;

export function setupCreatePage(supplied: typeof deps) {
    deps = supplied;
}

export function openCreate(kind: Kind) {
    showKind(kind);
    const from = currentPageId();
    if (from !== 'pt-create') SUB_PAGES['pt-create'] = from ?? 'pt-chats';
    openPage('pt-create');
}

/** The characters an entry is only for, or never for: every character, ticked or not. */
export function pickWho(item: Making, done: () => void) {
    const { characters, getThumbnailUrl } = deps.context();
    showSheet(new MenuSheet({
        title: t(item.scope === 'only' ? 'Only for' : 'Never for'),
        fill: body => {
            const rows = characters.map(character => {
                const row = listRow({
                    rawTitle: character.name,
                    start: avatar({ name: character.name, src: getThumbnailUrl('avatar', character.avatar) }),
                    end: 'toggle',
                    checked: item.who.includes(character.avatar),
                    onToggle: on => {
                        item.who = on ? [...item.who, character.avatar] : item.who.filter(other => other !== character.avatar);
                        done();
                    },
                });
                row.dataset.search = deps.normalizeText(character.name);
                return row;
            });
            if (rows.length > FILTER_FROM) {
                body.append(searchBox({
                    placeholder: 'Search characters',
                    onSearch: query => {
                        const words = deps.normalizeText(query).split(/\s+/).filter(Boolean);
                        for (const row of rows) row.hidden = !words.every(word => row.dataset.search!.includes(word));
                    },
                }));
            }
            body.append(h('div', { class: 'pt-list-group pt-list-group--avatar' }, rows));
        },
    }));
}

/** The lorebook an entry goes in, or a new one. */
export const pickBook = safe('create', async (item: Making, done: () => void) => {
    const names = await lorebookNames();
    openChoiceSheet({
        title: t('Lorebook'),
        options: [{ value: '', label: t('New lorebook') }, ...names.map(name => ({ value: name, label: name }))],
        current: item.book,
        onPick: value => {
            item.book = value;
            done();
        },
    });
});
