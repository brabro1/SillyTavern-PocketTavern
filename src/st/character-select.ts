// Select several in the Characters list (DESIGN.md → Characters list): ticks on the cards and a bar with what can be
// done with the chosen ones. SillyTavern's own bulk edit forgets the choice with every search, sort and page, and
// its buttons and menu are hidden here, so the choice is kept here (by picture file, which never changes) and every
// change goes through SillyTavern's own functions.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { button } from '../ui/button.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { BULK_MODE_CLASS, CHARACTER_LIST, CHARACTER_LIST_BLOCK, TOASTS } from './selectors.ts';

import type { AppDeps } from '../core/deps.ts';
import type { MenuSheet } from '../shell/sheet.ts';

const SOURCE = 'select several';
/** Up to this many, each changed character is read again on its own; above it, the whole list once. */
const ONE_BY_ONE = 20;

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'closeSheet' | 'context' | 'settings' | 'showSheet'> & {
    menuSheet: (options: ConstructorParameters<typeof MenuSheet>[0]) => MenuSheet;
    /** The mode began or ended, or the choice changed what the page shows. */
    changed: () => void;
    /** Leaves a character's card that is shown without its chat, before characters go. */
    leaveCard: () => void;
} = null!;

export function setupCharacterSelect(supplied: typeof deps) {
    deps = supplied;
}

const state = { on: false, busy: false, picked: new Set<string>(), last: '', bar: null as HTMLElement | null, list: null as HTMLElement | null };

export const selectingCharacters = () => state.on;

const people = () => deps.context().characters ?? [];
const isFavorite = (character: StCharacter) => character.fav === true || String(character.fav) === 'true';
const chosen = () => people().filter(character => state.picked.has(character.avatar));
const cards = () => [...document.querySelectorAll(`${CHARACTER_LIST} > .character_select[data-chid]`)];
const avatarOf = (card: HTMLElement) => people()[Number(card.dataset.chid)]?.avatar ?? '';

/** The ticks and the bar as the choice is now. Runs again after every drawing of SillyTavern's list. */
export function syncCharacterSelect() {
    if (!state.on) return;
    watchList();
    for (const card of cards()) {
        const on = state.picked.has(avatarOf(card));
        if (!card.querySelector(':scope > .pt-lore-check')) card.prepend(h('span', { class: 'pt-lore-check pt-char-tick', 'aria-hidden': 'true' }, [svgIcon('check', 'pt-lore-check-icon')]));
        card.toggleAttribute('data-picked', on);
        card.setAttribute('aria-pressed', String(on));
    }
    drawBar();
}

function drawBar() {
    const block = document.querySelector(CHARACTER_LIST_BLOCK);
    if (!block) return;
    state.bar ??= h('div', { id: 'pt_char_select', class: 'pt-char-select', role: 'toolbar', 'aria-label': 'Selected characters', 'data-pt': '1' });
    const focused = [...state.bar.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    const picked = chosen();
    const act = (icon: string, label: string, run: () => unknown) => button({ label, icon, kind: 'quiet', disabled: state.busy || !picked.length, onClick: () => void run() });
    const star = act('star', 'Favorite', favorite);
    star.setAttribute('aria-pressed', String(picked.length > 0 && picked.every(isFavorite)));
    state.bar.replaceChildren(
        h('span', { class: 'pt-lore-bar-count', role: 'status', text: picked.length ? t('{count} selected', { count: picked.length }) : 'Choose characters' }),
        button({ label: 'All', kind: 'quiet', disabled: state.busy, onClick: () => void pickAll() }),
        button({ label: 'Done', kind: 'secondary', disabled: state.busy, onClick: stopSelecting }),
        h('div', { class: 'pt-lore-bar-acts' }, [
            act('tag', 'Tags', openTags),
            star,
            act('copy', 'Duplicate', duplicate),
            act('user', 'Persona', toPersonas),
            act('trash', 'Delete', remove),
        ]),
    );
    if (state.bar.parentElement !== block) block.append(state.bar);
    if (focused >= 0) state.bar.querySelectorAll('button')[focused]?.focus({ preventScroll: true });
}

/** Turns the mode on; `chid` is the card it was started from, chosen already. */
export function startSelecting(chid?: string | number | null) {
    const first = chid === undefined || chid === null ? '' : people()[Number(chid)]?.avatar;
    if (first) state.picked.add(first);
    state.last = first || '';
    state.on = true;
    syncCharacterSelect();
    deps.changed();
}

export function stopSelecting() {
    if (!state.on) return;
    state.on = false;
    state.busy = false;
    state.picked.clear();
    state.last = '';
    state.bar?.remove();
    state.bar = null;
    unwatchList();
    for (const card of cards()) {
        card.querySelector(':scope > .pt-char-tick')?.remove();
        card.removeAttribute('data-picked');
        card.removeAttribute('aria-pressed');
    }
    deps.changed();
}

/** The list is no longer on screen: a mode nobody can see must not go on. */
export function leaveSelecting() {
    if (!state.busy) stopSelecting();
}

// -- choosing

/** Before SillyTavern's own click on a card. A folder still opens; a group cannot be chosen. */
const onPick = safe(SOURCE, (event: MouseEvent) => {
    const entry = (event.target as Element).closest<HTMLElement>(`${CHARACTER_LIST} > :is(.character_select, .group_select)`);
    if (!entry) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const avatar = entry.dataset.chid === undefined ? '' : avatarOf(entry);
    if (!avatar || state.busy) return;
    const on = !state.picked.has(avatar);
    const shown = cards().map(avatarOf);
    const from = event.shiftKey ? shown.indexOf(state.last) : -1;
    const to = shown.indexOf(avatar);
    // Shift takes everything from the last one to this one, as in any list on a computer.
    const run = from < 0 ? [avatar] : shown.slice(Math.min(from, to), Math.max(from, to) + 1);
    if (event.shiftKey) document.getSelection()?.removeAllRanges();
    for (const one of run) if (on) state.picked.add(one); else state.picked.delete(one);
    state.last = avatar;
    syncCharacterSelect();
});

function watchList() {
    const list = document.querySelector(CHARACTER_LIST);
    if (list === state.list) return;
    unwatchList();
    list?.addEventListener('click', onPick, true);
    list?.toggleAttribute('data-pt-selecting', true);
    state.list = list;
}

function unwatchList() {
    state.list?.removeEventListener('click', onPick, true);
    state.list?.removeAttribute('data-pt-selecting');
    state.list = null;
}

/** Everyone the search and filters show, on every page of the list; none when they are all chosen. */
async function pickAll() {
    const { getEntitiesList } = await import('/script.js');
    const all = getEntitiesList({ doFilter: true }).filter(entity => entity.type === 'character').map(entity => people()[Number(entity.id)]?.avatar).filter((avatar): avatar is string => !!avatar);
    if (all.every(avatar => state.picked.has(avatar))) for (const avatar of all) state.picked.delete(avatar);
    else for (const avatar of all) state.picked.add(avatar);
    syncCharacterSelect();
}

// -- what can be done with them

/** The bar waits while SillyTavern works, so nothing is pressed twice. */
async function working(run: () => Promise<unknown>) {
    if (state.busy) return;
    state.busy = true;
    drawBar();
    try {
        await run();
    } catch (error) {
        console.error('[Pocket Tavern]', error);
        globalThis.toastr?.error(t('Something went wrong. Some characters may not have changed.'));
    } finally {
        state.busy = false;
        syncCharacterSelect();
    }
}

/** "Aria, Bram, Cleo and 12 more": who a question is about. */
function names(picked: StCharacter[]) {
    const first = picked.slice(0, 3).map(character => character.name).join(', ');
    return picked.length > 3 ? t('{names} and {count} more', { names: first, count: picked.length - 3 }) : first;
}

const chidOf = (avatar: string) => people().findIndex(character => character.avatar === avatar);

/** ★ for all of them; when they all have it, it comes off. */
const favorite = () => working(async () => {
    const [{ CharacterContextMenu }, st] = await Promise.all([import('/scripts/BulkEditOverlay.js'), import('/script.js')]);
    const picked = chosen();
    const want = !picked.every(isFavorite);
    const change = picked.filter(character => isFavorite(character) !== want).map(character => character.avatar);
    for (const avatar of change) {
        try {
            await CharacterContextMenu.favorite(chidOf(avatar));
        } catch (error) {
            // Saved, but SillyTavern then marks its card in the list, which has none for one on another page of it.
            console.debug('[Pocket Tavern]', error);
        }
    }
    if (change.length <= ONE_BY_ONE && st.getOneCharacter) for (const avatar of change) await st.getOneCharacter(avatar);
    else await st.getCharacters();
    // The open character's editor holds the old ★ and would save it back.
    const context = deps.context();
    const open = context.characterId === undefined || context.groupId ? '' : people()[Number(context.characterId)]?.avatar;
    if (open && change.includes(open)) st.select_selected_character(Number(context.characterId), { switchMenu: false });
    st.printCharactersDebounced?.();
});

async function duplicate() {
    const context = deps.context();
    const picked = chosen();
    if (!await context.callGenericPopup(h('div', { raw: t('Duplicate {name}?', { name: names(picked) }) }), context.POPUP_TYPE.CONFIRM)) return;
    await working(async () => {
        const [{ CharacterContextMenu }, st] = await Promise.all([import('/scripts/BulkEditOverlay.js'), import('/script.js')]);
        try {
            for (const { avatar } of picked) await CharacterContextMenu.duplicate(chidOf(avatar));
        } finally {
            await st.getCharacters();
        }
        stopSelecting();
    });
}

/** SillyTavern asks by itself before it writes over a persona. */
const toPersonas = () => working(async () => {
    const { convertCharacterToPersona } = await import('/scripts/personas.js');
    const { unshallowCharacter } = await import('/script.js');
    for (const { avatar } of chosen()) {
        await unshallowCharacter?.(chidOf(avatar));
        await convertCharacterToPersona(chidOf(avatar));
    }
    stopSelecting();
});

async function remove() {
    const context = deps.context();
    const picked = chosen();
    const chats = h('input', { type: 'checkbox', id: 'pt_char_delete_chats' });
    const sure = await context.callGenericPopup(h('div', { class: 'pt-char-delete' }, [
        // As text: SillyTavern's popup reads a string as HTML, and a character's name is user data.
        h('div', { raw: t('Delete {name}?', { name: names(picked) }) }),
        h('div', { text: 'This cannot be undone.' }),
        h('label', { class: 'checkbox_label' }, [chats, h('span', { text: 'Delete their chats too' })]),
    ]), context.POPUP_TYPE.CONFIRM);
    if (!sure) return;
    await working(async () => {
        deps.leaveCard();
        const { deleteCharacter } = await import('/script.js');
        // False when SillyTavern could not close the open chat: nothing was deleted, and the choice stays.
        if (await deleteCharacter(picked.map(character => character.avatar), { deleteChats: chats.checked }) === false) return;
        const gone = picked.filter(character => chidOf(character.avatar) === -1).length;
        // SillyTavern says so once for each, which covers a phone's screen: once for all of them, if none failed.
        if (picked.length > 1 && gone === picked.length) {
            // One that slides under the finger or the mouse while they go would count as held, and stay.
            for (const note of document.querySelectorAll(`${TOASTS} > *`)) note.style.pointerEvents = 'none';
            globalThis.toastr?.clear();
            globalThis.toastr?.success(t('{count} characters deleted.', { count: gone }), '', { timeOut: 2500 });
        }
        stopSelecting();
    });
}

/** Every tag, with how many of the chosen have it: a tap gives it to all of them, or takes it off when all do. */
async function openTags() {
    const [tags, { characterGroupOverlay }] = await Promise.all([import('/scripts/tags.js'), import('/script.js')]);
    const avatars = chosen().map(character => character.avatar);
    const sheet = deps.menuSheet({
        title: 'Tags',
        subtitle: t('{count} selected', { count: avatars.length }),
        fill: body => {
            const context = deps.context();
            const having = (id: string) => avatars.filter(avatar => context.tagMap?.[avatar]?.includes(id)).length;
            const all = context.tags ?? [];
            if (all.length) {
                body.append(listGroup({ rows: all.map(tag => {
                    const count = having(tag.id);
                    return listRow({
                        rawTitle: tag.name,
                        icon: count === avatars.length ? 'check' : 'tag',
                        end: 'picker',
                        value: count === avatars.length ? t('All') : count ? `${count} / ${avatars.length}` : '',
                        onClick: () => {
                            if (count === avatars.length) tags.removeTagFromEntity(tag, avatars);
                            else tags.addTagsToEntity(tag, avatars);
                            sheet.refresh();
                        },
                    });
                }) }));
            }
            body.append(listGroup({ rows: [
                // SillyTavern's own window: it makes tags, and reads the ones written in the cards.
                listRow({ title: 'New tags and import', icon: 'plus', end: 'nav', onClick: () => {
                    deps.closeSheet(true);
                    characterGroupOverlay.bulkTagPopupHandler.show(avatars.map(chidOf));
                } }),
            ] }));
        },
    });
    deps.showSheet(sheet);
}

// -- SillyTavern's own select mode

/**
 * SillyTavern turns its own mode on after a card is held for 2.5 seconds, with nothing to show for it while its
 * buttons are hidden. It is turned off again at once, and this one starts, unless the hold opened the card's menu.
 */
export async function onNativeSelectMode() {
    if (!deps.active() || !deps.settings().touchSizing || !deps.settings().charPage) return;
    if (!document.querySelector(CHARACTER_LIST)?.classList.contains(BULK_MODE_CLASS)) return;
    (await import('/script.js')).characterGroupOverlay.browseState();
    if (!state.on && !document.querySelector('dialog[open]')) startSelecting();
}
