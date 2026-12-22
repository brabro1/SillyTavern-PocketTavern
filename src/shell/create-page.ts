// Opens Create (src/views/create.ts) for something new or one you have, remembering where Back returns, and its sheets: which
// characters an entry is for, whose world it shares, which lorebook it goes in, and its picture.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { avatar } from '../ui/avatar.ts';
import { searchBox } from '../ui/field.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { showImproving, showKind } from '../views/create.ts';
import { SUB_PAGES } from '../views/settings.ts';
import { lorebookNames } from './chats-home.ts';
import { openChoiceSheet } from './choice-sheet.ts';
import { currentPageId, openPage } from './pages.ts';
import { closeSheet, MenuSheet, showSheet } from './sheet.ts';
import { canDraw, drawPicture } from '../features/create-ai.ts';
import { findCharacter, findEntry, findPersona } from '../features/create-save.ts';
import { improve, isLive, setPicture } from '../features/create.ts';
import { redrawCreate } from '../views/create.ts';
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
    // From its own settings: Back goes where it went before, not round in a circle.
    if (from !== 'pt-create-settings' && from !== 'pt-create-part') SUB_PAGES['pt-create'] = from ?? 'pt-chats';
    openPage('pt-create');
}

/** Create's settings; Back returns to the page they were opened from. */
export function openCreateSettings(from: 'pt-create' | 'pt-pocket') {
    SUB_PAGES['pt-create-settings'] = from;
    openPage('pt-create-settings');
}

export function openCreate(kind: Kind) {
    showKind(kind);
    open();
}

/** Reads one people have from SillyTavern, to improve it; null when it is gone. */
export async function toImprove(kind: Kind, id: string, book = '') {
    const found = await (kind === 'character' ? findCharacter(id) : kind === 'persona' ? findPersona(id) : findEntry(book, id));
    return found && improve(kind, found);
}

/** Improve with help: opens one people have (a character's or persona's avatar file, or an entry's number and its lorebook). */
export const openImprove = safe('create', async (kind: Kind, id: string, book = '') => {
    const item = await toImprove(kind, id, book);
    if (!item) return void globalThis.toastr?.warning(t('It is no longer there.'));
    showImproving(kind, item);
    open();
});

type Row = { name: string; node: HTMLElement };

/** Rows with a filter field over them when there are many. */
function filtered(body: HTMLElement, rows: Row[]) {
    if (rows.length > FILTER_FROM) {
        const names = rows.map(row => deps.normalizeText(row.name));
        body.append(searchBox({
            placeholder: 'Search characters',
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

/** Pictures are kept no larger than this: SillyTavern shows them smaller, and the browser has little room to keep them. */
const LARGEST = 1024;

const readAsUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = safe('create', () => resolve(String(reader.result)));
    reader.onerror = safe('create', () => reject(reader.error));
    reader.readAsDataURL(blob);
});

async function smaller(url: string) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, LARGEST / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = h('canvas', { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    const pen = canvas.getContext('2d')!;
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    // A cut-out picture stays cut out; the rest take a tenth of the room.
    const corner = pen.getImageData(0, 0, 1, 1).data[3];
    return canvas.toDataURL(corner < 255 ? 'image/png' : 'image/jpeg', 0.92);
}

/** Has SillyTavern crop it, as it does for every picture, and puts it on the one being made. */
async function takePicture(kind: Kind, item: Making, blob: Blob) {
    const context = deps.context();
    try {
        let url = await readAsUrl(blob);
        if (!context.powerUserSettings.never_resize_avatars) {
            const cropped = await context.callGenericPopup(t('Set the crop position of the avatar image'), context.POPUP_TYPE.CROP, '', { cropAspect: 2 / 3, cropImage: url });
            // Cancelled: the picture stays as it was.
            if (!cropped) return;
            url = String(cropped);
        }
        const picture = await smaller(url);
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
