// Opens Create (src/views/create.ts) for something new or one you have, remembering where Back returns, and its sheets: which
// characters an entry is for, whose world it shares, which lorebook it goes in, and its picture.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { avatar } from '../ui/avatar.ts';
import { searchBox } from '../ui/field.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { showImproving, showKind } from '../views/create.ts';
import { lorebookNames } from './chats-home.ts';
import { openChoiceSheet } from './choice-sheet.ts';
import { cameFrom, currentPageId, openPage } from './pages.ts';
import { croppedPicture } from './crop-picture.ts';
import { closeSheet, MenuSheet, showSheet } from './sheet.ts';
import { canDraw, drawPicture } from '../features/create-ai.ts';
import { findCharacter, findPersona } from '../features/create-save.ts';
import { improve, isLive, setPicture } from '../features/create.ts';
import { redrawCreate } from '../views/create.ts';
import { personaPicture } from '../views/message-box.ts';
import type { AppDeps } from '../core/deps.ts';
import type { Kind, Making } from '../features/create.ts';

/** More characters than this get a filter field. */
const FILTER_FROM = 8;

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'context' | 'normalizeText'> = null!;

export function setupCreatePage(supplied: typeof deps) {
    deps = supplied;
}

function open() {
    const from = currentPageId();
    // Already here: it shows the other one.
    if (from === 'pt-create') return redrawCreate();
    cameFrom('pt-create', from);
    openPage('pt-create');
}

/** The assistant's settings; Back returns to the page they were opened from. */
export function openCreateSettings() {
    cameFrom('pt-create-settings', currentPageId());
    openPage('pt-create-settings');
}

export function openCreate(kind: Kind) {
    showKind(kind);
    open();
}

/** One people have, part by part: a character or a persona by their avatar file, as SillyTavern has them now. */
export const openImprove = safe('create', async (kind: 'character' | 'persona', id: string) => {
    const found = await (kind === 'character' ? findCharacter(id) : findPersona(id));
    if (!found) return void globalThis.toastr?.warning(t('It is no longer there.'));
    showImproving(kind, improve(kind, found));
    open();
});

type Row = { name: string; node: HTMLElement };

/** Rows with a filter field over them when there are many. */
export function filtered(body: HTMLElement, rows: Row[], placeholder = 'Search characters') {
    if (rows.length > FILTER_FROM) {
        const names = rows.map(row => deps.normalizeText(row.name));
        body.append(searchBox({
            placeholder,
            onSearch: query => {
                const words = deps.normalizeText(query).split(/\s+/).filter(Boolean);
                rows.forEach((row, i) => { row.node.hidden = !words.every(word => names[i].includes(word)); });
            },
        }));
    }
    body.append(h('div', { class: 'pt-list-group pt-list-group--avatar' }, rows.map(row => row.node)));
}

const characters = () => deps.context().characters.map(character => ({
    name: character.name,
    file: character.avatar,
    face: avatar({ name: character.name, src: deps.context().getThumbnailUrl('avatar', character.avatar) }),
}));

/** One of what people have: a character, a persona or a lorebook. */
export const pickOne = safe('create', async (kind: Kind, done: (id: string) => void) => {
    const { personas } = deps.context().powerUserSettings;
    const all = kind === 'character' ? characters()
        : kind === 'persona' ? Object.entries(personas).map(([file, name]) => ({ name, file, face: avatar({ name, src: personaPicture(file) }) }))
            : (await lorebookNames()).map(name => ({ name, file: name, face: undefined }));
    const names = { character: ['Characters', 'Search characters'], persona: ['Personas', 'Search'], lore: ['Lorebooks', 'Filter lorebooks'] }[kind];
    if (!all.length) return void globalThis.toastr?.info?.(t('There is nothing to choose from yet.'));
    all.sort((a, b) => a.name.localeCompare(b.name));
    showSheet(new MenuSheet({
        title: t(names[0]),
        fill: body => filtered(body, all.map(({ name, file, face }) => ({ name, node: listRow({ rawTitle: name, ...(face ? { start: face } : { icon: 'book' }), onClick: () => {
            closeSheet(true);
            done(file);
        } }) })), names[1]),
    }));
});

/** The characters an entry is only for, or never for: every character, ticked or not. */
export function pickWho(item: Making, done: () => void) {
    showSheet(new MenuSheet({
        title: t(item.scope === 'only' ? 'Only for' : 'Never for'),
        fill: body => filtered(body, characters().map(({ name, file, face }) => ({ name, node: listRow({
            rawTitle: name,
            start: face,
            end: 'toggle',
            checked: item.who.includes(file),
            onToggle: on => {
                item.who = on ? [...item.who, file] : item.who.filter(other => other !== file);
                done();
            },
        }) }))),
    }));
}

/** The character whose world it shares, or nobody. */
export function pickLike(item: Making, done: () => void) {
    const pick = (file: string) => () => {
        closeSheet(true);
        item.like = file;
        done();
    };
    showSheet(new MenuSheet({
        title: t('Same world as'),
        subtitle: t('The AI reads their card, so the two fit together'),
        fill: body => {
            if (item.like) body.append(listGroup({ rows: [listRow({ title: 'Nobody', icon: 'x', end: 'none', onClick: pick('') })] }));
            filtered(body, characters().map(({ name, file, face }) => ({ name, node: listRow({ rawTitle: name, start: face, end: 'none', onClick: pick(file) }) })));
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

/* -- Its picture -------------------------------------------------------------------------------------- */

/** Puts a picture on the one being made. */
async function takePicture(kind: Kind, item: Making, blob: Blob) {
    const context = deps.context();
    try {
        const picture = await croppedPicture(context, blob);
        // Cancelled: the picture stays as it was.
        if (!picture) return;
        if (isLive(kind, item)) setPicture(item, picture);
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Create: could not read the picture.', error);
        globalThis.toastr?.error(t('That picture could not be opened.'));
    }
    redrawCreate();
}

/** The field that asks for a file stays referenced while the file picker is open, or Safari forgets it. */
let field: HTMLInputElement | null = null;

export function pictureMenu(kind: Kind, item: Making, anchor: HTMLElement) {
    const row = (icon: string, title: string, run: () => void, subtitle?: string) => listRow({ title, subtitle, icon, end: 'none', onClick: () => {
        closeSheet(true);
        run();
    } });
    showSheet(new MenuSheet({
        title: t('Picture'),
        anchor,
        fill: body => body.append(listGroup({ rows: [
            row('image', 'Choose a picture', () => {
                field = h('input', { type: 'file', accept: 'image/*', onchange: () => {
                    const file = field?.files?.[0];
                    field = null;
                    if (file) void takePicture(kind, item, file);
                } });
                field.click();
            }),
            canDraw() ? row('brush', 'Draw one', safe('create', async () => {
                const path = await drawPicture(kind, item);
                if (path) await takePicture(kind, item, await (await fetch(path)).blob());
            }), 'From what is written about them') : null,
            item.picture ? row('trash', item.of ? 'Keep the old one' : 'Take it away', () => {
                setPicture(item, '');
                redrawCreate();
            }) : null,
        ] })),
    }));
}
