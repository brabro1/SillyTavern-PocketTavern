// Pocket Tavern's own pages for a lorebook and its entries (DESIGN.md → Lorebooks): what they read, and what their buttons do
// through SillyTavern.
import { createOffered } from '../features/create-options.ts';
import { keepMaking, making } from '../features/create.ts';
import { profileNames } from '../features/draft/draft.ts';
import { openFullscreenEditor } from '../features/fullscreen-editor.ts';
import { addEntry, allEntries, changeEntries, changeEntry, copyEntry, entryOf, flushBook, folderNames, folderOf, forgetBook, loadBook, loreWorld, numberEntries, openBook, putInFolder, removeEntries, sendEntries, setupLoreBook } from '../features/lore/book.ts';
import { COLUMNS, fieldsFor, MANY_FIELDS } from '../features/lore/fields.ts';
import { loreOptions, lorePagesOn, newEntryValues, resetLoreOptions, setLoreOption, setupLoreOptions } from '../features/lore/options.ts';
import { listEntries } from '../features/lore/order.ts';
import { everyone, oneRule, setupLoreWho, whoField, whoOf } from '../features/lore/who.ts';
import { openChoiceSheet } from '../shell/choice-sheet.ts';
import { filtered, openCreate, openImprove } from '../shell/create-page.ts';
import { definePage, refreshOwnPage } from '../shell/page.ts';
import { currentPageId, openPage } from '../shell/pages.ts';
import { currentShell } from '../shell/app-shell.ts';
import { fullPanel, panelIsFull } from '../shell/panel-edge.ts';
import { closeSheet, MenuSheet, showSheet } from '../shell/sheet.ts';
import { isFloatingWindowOpen, openInWindowOf, pressedWindow, syncFloatingWindowHeaders } from '../shell/windows.ts';
import { bookUsers, pressForBook } from '../st/lorebook-files.ts';
import { editedLorebook, lorebookList, openLorebook, openNativeLorebook } from '../st/lorebooks.ts';
import { LOREBOOK_BUTTONS } from '../st/selectors.ts';
import { avatar } from '../ui/avatar.ts';
import { button } from '../ui/button.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { defaultsOf, settingGroups } from '../ui/setting-fields.ts';
import { entryBody, entryPage, entryPartPage, openUid, showEntry, showPart } from '../views/lore-entry.ts';
import { loreSettingsPage } from '../views/lore-settings.ts';
import { loreTryPage } from '../views/lore-try.ts';
import { lookAt, lorebookPage, view } from '../views/lorebook.ts';
import { SUB_PAGES } from '../views/settings.ts';
import { ASSISTANT, builtInAssistant, defineAssistant, talkMoved } from './lore-assistant.ts';
import { t } from './i18n.ts';
import { safe } from './lifecycle.ts';
import { ctx, isWide, saveSettings, settings, lorebookUiOn } from './state.ts';
import type { LoreEntry } from '../features/lore/book.ts';
import type { LoreValues } from '../features/lore/fields.ts';
import type { LoreOptions } from '../features/lore/options.ts';
import type { BookActions } from '../views/lorebook.ts';
import type { SettingField } from '../ui/setting-fields.ts';

const SOURCE = 'lore-pages';
const LIST = 'pt-lorebook';
const ENTRY = 'pt-lore-entry';
const PART = 'pt-lore-part';
const TRY = 'pt-lore-try';
const PAGES = [LIST, ENTRY, PART, TRY, ASSISTANT];
/** More to choose from than this gets a filter field. */
const FILTER_FROM = 8;
const picture = (type: string, file: string) => ctx().getThumbnailUrl(type, file);

const problem = (error: unknown) => {
    console.warn('[Pocket Tavern]', 'A lorebook could not be changed.', error);
    globalThis.toastr?.error?.(t('It could not be saved. Try again.'), t('Lorebooks'));
};
/** Runs something that saves, and says when it could not. */
const saving = (run: () => Promise<unknown>) => void run().catch(problem);

/** Draws the page again. What is written beside the list stays where it was scrolled to. */
function redraw() {
    const at = document.querySelector('.pt-lore-beside')?.scrollTop ?? 0;
    refreshOwnPage();
    const beside = document.querySelector('.pt-lore-beside');
    if (beside && at) beside.scrollTop = at;
}

/** The title in the header follows the name as it is written. */
const retitle = () => {
    currentShell()?.render(currentPageId());
    syncFloatingWindowHeaders();
};

/** Opens a page where the lorebook is: in the panel, or in its window. */
const go = (id: string) => {
    if (PAGES.includes(currentPageId() ?? '') || !openInWindowOf(PAGES, id)) openPage(id);
};

/** Opens a lorebook's page. */
export async function openLorePage(name: string) {
    const inWindow = pressedWindow();
    if (!await loadBook(name)) {
        globalThis.toastr?.warning?.(t('That lorebook was not found.'), t('Lorebooks'));
        return;
    }
    lookAt(name);
    showEntry(null);
    if (currentPageId() === LIST) {
        redraw();
        retitle();
    } else if (isFloatingWindowOpen(LIST)) {
        redraw();
        retitle();
        go(LIST);
    } else if (!inWindow(LIST)) openPage(LIST);
}

const showingEntry = () => currentPageId() === ENTRY || isFloatingWindowOpen(ENTRY);
const showing = () => PAGES.includes(currentPageId() ?? '') || PAGES.some(isFloatingWindowOpen);

/** The lorebooks changed: the open one may be gone, or have a new name. */
let renaming = '';
let tries = 0;
export const loreListChanged = safe(SOURCE, async () => {
    const book = view.book;
    const names = loreWorld()?.world_names;
    if (!book || !names || names.includes(book)) return;
    // SillyTavern saves the new name, deletes the old one, then picks the new one in its editor.
    if (renaming === book) {
        const next = editedLorebook();
        if (!next || next === book || !names.includes(next)) {
            // Not there yet: look again in a moment. Given up on, the lorebook counts as gone.
            if (tries++ > 20) renaming = '';
            window.setTimeout(loreListChanged, 150);
            return;
        }
        renaming = '';
        const { [book]: folder, ...rest } = loreOptions().books;
        if (folder) setLoreOption('books', { ...rest, [next]: folder });
        talkMoved(book, next);
        if (showing()) await openLorePage(next);
        return;
    }
    forgetBook();
    talkMoved(book, '');
    view.book = '';
    if (showing()) go('pt-lorebooks');
});

/** Every lorebook with who uses it, and its folder. */
export function allLorebooks() {
    const users = bookUsers(ctx(), loreWorld()?.world_info.charLore);
    const { advanced, books } = loreOptions();
    return lorebookList().map(book => ({ ...book, users: users.get(book.name) ?? [], folder: advanced ? books[book.name] ?? '' : '' }));
}

/** New lorebook: SillyTavern makes it, and it opens. */
export async function newLorebook() {
    const name = (await ctx().Popup.show.input(t('New lorebook'), t('Its name')))?.trim();
    if (!name) return;
    const { createNewWorldInfo, world_names: names } = await import('/scripts/world-info.js');
    if (names.includes(name) || await createNewWorldInfo(name, { interactive: true })) openLorebook(name);
}

/* -- Sheets --------------------------------------------------------------------------------------------- */

const ask = async (title: string, text = '') => !!(await ctx().Popup.show.confirm(t(title), text));
const uidsOf = (uids: number[]) => uids.map(entryOf).filter((entry): entry is LoreEntry => !!entry);

/** A sheet to pick one from a list of names, with a filter field when there are many. */
function pickName(title: string, names: { name: string; node: HTMLElement }[], before: Node[] = []) {
    showSheet(new MenuSheet({ title: t(title), fill: body => {
        body.append(...before);
        if (names.length > FILTER_FROM) filtered(body, names, 'Search');
        else body.append(listGroup({ rows: names.map(({ node }) => node) }));
    } }));
}

const row = (title: string, icon: string, run: () => void, subtitle?: string) => listRow({ title, subtitle, icon, end: 'none', onClick: () => {
    closeSheet(true);
    run();
} });

/** Folder: one there is, a new one, or none. */
function askFolder(names: string[], some: boolean, put: (folder: string) => void) {
    pickName('Folder', names.map(name => ({ name, node: listRow({ rawTitle: name, icon: 'folder', end: 'none', onClick: () => {
        closeSheet(true);
        put(name);
    } }) })), [listGroup({ rows: [
        row('New folder', 'folder-plus', async () => {
            const name = await ctx().Popup.show.input(t('New folder'), t('Its name'));
            if (name?.trim()) put(name.trim());
        }),
        some ? row('No folder', 'x', () => put('')) : null,
    ] })]);
}

const pickFolder = (uids: number[]) => askFolder(folderNames(), uidsOf(uids).some(entry => folderOf(entry)), folder => {
    putInFolder(uids, folder);
    redraw();
});

function pickBookFolder(name: string) {
    const { [name]: now, ...rest } = loreOptions().books;
    askFolder([...new Set(Object.values(loreOptions().books))].sort((a, b) => a.localeCompare(b)), !!now, folder => setLoreOption('books', folder ? { ...rest, [name]: folder } : rest));
}

/** Another lorebook for the entries: moved there, or copied. */
function sendTo(uids: number[]) {
    const names = (loreWorld()?.world_names ?? []).filter(name => name !== openBook());
    if (!names.length) {
        globalThis.toastr?.info?.(t('There is no other lorebook yet.'), t('Lorebooks'));
        return;
    }
    const send = (name: string, keep: boolean) => saving(async () => {
        await sendEntries(uids, name, keep);
        view.picked.clear();
        view.mode = 'look';
        if (!keep && showingEntry()) go(LIST);
        else redraw();
    });
    pickName('To which lorebook', names.map(name => ({ name, node: listRow({ rawTitle: name, icon: 'book', onClick: () => {
        closeSheet(true);
        showSheet(new MenuSheet({ rawTitle: name, fill: body => body.append(listGroup({ rows: [
            row('Move it there', 'arrow-right', () => send(name, false), 'It leaves this lorebook'),
            row('Copy it there', 'copy', () => send(name, true), 'It stays here too'),
        ] })) }));
    } }) })));
}

const remove = (uids: number[]) => saving(async () => {
    const [first] = uidsOf(uids);
    if (!first) return;
    const sure = await ask(uids.length > 1 ? t('Delete {count} entries?', { count: uids.length }) : t('Delete this entry?'), t('This cannot be undone.'));
    if (!sure) return;
    await removeEntries(uids);
    for (const uid of uids) view.picked.delete(uid);
    if (!view.picked.size) view.mode = 'look';
    if (uids.includes(openUid() ?? -1)) showEntry(null);
    if (showingEntry()) go(LIST);
    else redraw();
});

/** Change: one choice for every selected entry. */
function changeMany(uids: number[]) {
    const all = defaultsOf<LoreValues>([['', MANY_FIELDS]]) as LoreValues;
    const set = (field: SettingField<LoreValues>) => {
        const values = { ...all, [field.key]: field.def };
        // A choice inside another one ("How deep") shows with it.
        const alone = { ...field, showIf: undefined };
        showSheet(new MenuSheet({ title: t(field.label), rawSubtitle: t('{count} entries', { count: uids.length }), fill: body => body.append(
            ...settingGroups<LoreValues>([['', [alone]]], { settings: () => values, set: (key, value) => Object.assign(values, { [key]: value }), pick: pickOver }),
            button({ label: 'Change them', kind: 'primary', onClick: () => {
                changeEntries(uids, entry => fieldsFor(field.key, values[field.key], entry));
                closeSheet(true);
                redraw();
            } }),
        ) }));
        /** The choices open over this sheet and take its place: picking one is the change. */
        function pickOver(o: Parameters<typeof openChoiceSheet>[0]) {
            closeSheet(true);
            openChoiceSheet({ ...o, onPick: value => {
                changeEntries(uids, entry => fieldsFor(field.key, value, entry));
                redraw();
            } });
        }
    };
    pickName('Change', MANY_FIELDS.map(field => ({ name: t(field.label), node: listRow({ title: field.label, onClick: () => {
        closeSheet(true);
        if (field.type === 'select') openChoiceSheet({ title: t(field.label), current: '', options: field.options!.map(([value, label]) => ({ value, label: t(label) })), onPick: value => {
            changeEntries(uids, entry => fieldsFor(field.key, value, entry));
            redraw();
        } });
        else set(field);
    } }) })));
}

function addWho(entry: LoreEntry, state: 'oneOf' | 'required' | 'excluded') {
    const ICONS = { character: 'user', persona: 'id-card', tag: 'tag' };
    const already = whoOf(entry);
    const list = everyone().filter(one => !already.some(item => item.type === one.type && item.name === one.name));
    if (!list.length) {
        globalThis.toastr?.info?.(t('There is nobody left to add.'));
        return;
    }
    pickName(state === 'excluded' ? 'Never with' : 'Only with', list.map(({ type, name, label, avatar: file }) => ({ name: label, node: listRow({
        rawTitle: label, subtitle: { character: 'Character', persona: 'Persona', tag: 'Tag' }[type],
        ...(file ? { start: avatar({ name: label, src: picture(type === 'persona' ? 'persona' : 'avatar', file) }) } : { icon: ICONS[type] }),
        end: 'none',
        onClick: () => {
            closeSheet(true);
            changeEntry(entry.uid, whoField([...already, { type, name, state }]));
            redraw();
        },
    }) })));
}

function numberByList() {
    const entries = listEntries(allEntries(), { sort: view.sort || loreOptions().sort, filter: 'all', search: '' });
    const uids = entries.map(entry => entry.uid);
    const top = Math.max(100, uids.length);
    openChoiceSheet({ title: t('Number them by this list'), current: '', options: [
        { value: 'first', label: t('The top one counts most') },
        { value: 'last', label: t('The bottom one counts most') },
    ], onPick: value => {
        numberEntries(value === 'first' ? uids : [...uids].reverse(), 'order', top, -1);
        redraw();
    } });
}

const pickColumns = () => showSheet(new MenuSheet({ title: t('Columns'), fill: body => body.append(listGroup({ rows: COLUMNS.map(({ key, label }) => listRow({
    title: label, end: 'toggle', checked: loreOptions().columns.includes(key), onToggle: on => {
        const { columns } = loreOptions();
        setLoreOption('columns', on ? [...columns, key] : columns.filter(one => one !== key));
        redraw();
    },
})) })) }));

function fillNames() {
    const empty = allEntries().filter(entry => !entry.comment.trim() && entry.key.length);
    changeEntries(empty.map(entry => entry.uid), entry => ({ comment: entry.key.join(', ').slice(0, 100) }));
    globalThis.toastr?.success?.(t('{count} entries named', { count: empty.length }), t('Lorebooks'), { timeOut: 1500 });
    redraw();
}

function helpWithEntry() {
    const item = making('lore');
    if (!item.idea.trim() && !item.name.trim()) {
        item.book = openBook();
        keepMaking();
    }
    openCreate('lore');
}

/** Its settings, and back to the page they were opened from. */
function openSettings(from: string) {
    SUB_PAGES['pt-lore-settings'] = from;
    go('pt-lore-settings');
}

/** The assistant about these entries, or the whole lorebook; set when Pocket Tavern starts. */
let openAssistant: (uids: number[]) => void = () => {};

/** ⋯ on a lorebook. */
function bookMenu(anchor: HTMLElement) {
    const name = openBook();
    const { advanced, view: shown } = loreOptions();
    const some = allEntries().length > 0;
    const press = (id: (typeof LOREBOOK_BUTTONS)[keyof typeof LOREBOOK_BUTTONS]) => () => saving(async () => {
        await flushBook();
        await pressForBook(name, id);
    });
    const drop = row('Delete lorebook', 'trash', press(LOREBOOK_BUTTONS.remove));
    drop.classList.add('pt-lore-danger');
    showSheet(new MenuSheet({ rawTitle: name, anchor, fill: body => body.append(
        listGroup({ rows: [
            createOffered() ? row('Create an entry with help', 'sprout', helpWithEntry) : null,
            some ? row('Try it', 'flask', () => go(TRY), 'Which entries a text or the open chat brings in') : null,
            some ? row('Change the order', 'sort', () => {
                Object.assign(view, { mode: 'order', sort: 'custom' });
                redraw();
            }) : null,
            some && advanced ? row('Number them by this list', 'list-ordered', numberByList, "The list's order becomes each entry's Order") : null,
            some && advanced && shown === 'table' ? row('Columns', 'layout', pickColumns) : null,
            allEntries().some(entry => !entry.comment.trim() && entry.key.length) ? row('Name those without a name', 'type', fillNames, 'By their keywords') : null,
        ] }),
        listGroup({ rows: [
            listRow({ title: 'Advanced editing', subtitle: 'Every choice, a table, folders, many at once', icon: 'sliders', end: 'toggle', checked: advanced, onToggle: on => {
                setLoreOption('advanced', on);
                closeSheet();
                redraw();
            } }),
            row('Lorebook pages settings', 'settings', () => openSettings(LIST)),
        ] }),
        listGroup({ rows: [
            advanced ? listRow({ title: 'Folder of this lorebook', icon: 'folder', end: 'picker', value: loreOptions().books[name] ?? t('None'), onClick: () => {
                closeSheet(true);
                pickBookFolder(name);
            } }) : null,
            row('Rename lorebook', 'pencil', () => {
                renaming = name;
                tries = 0;
                press(LOREBOOK_BUTTONS.rename)();
            }),
            row('Duplicate lorebook', 'copy', press(LOREBOOK_BUTTONS.duplicate)),
            row('Export lorebook', 'file-export', press(LOREBOOK_BUTTONS.exportBook)),
            row("SillyTavern's editor", 'external', () => openNativeLorebook(name), 'With the buttons other extensions add'),
            drop,
        ] }),
    ) }));
}

/* -- The pages ------------------------------------------------------------------------------------------ */

/** On a wide screen with Advanced editing the entry opens beside the list. */
const sideBySide = () => isWide() && loreOptions().advanced && loreOptions().view === 'list' && view.mode !== 'order' && panelIsFull() && !isFloatingWindowOpen(LIST);

/** Opens an entry; Back returns to the page it was opened from. */
function openEntry(uid: number, from = LIST) {
    showEntry(uid);
    SUB_PAGES[ENTRY] = from;
    if (currentPageId() === LIST && sideBySide()) {
        refreshOwnPage();
        document.querySelector('.pt-lore-beside')?.scrollTo({ top: 0 });
    } else if (currentPageId() === ENTRY) {
        refreshOwnPage();
        document.querySelector('#pt-page > .pt-page-body')?.scrollTo({ top: 0 });
        retitle();
    } else if (isFloatingWindowOpen(ENTRY)) {
        refreshOwnPage();
        retitle();
    } else go(ENTRY);
}

const actions: BookActions = {
    book: () => view.book || t('Lorebook'),
    ready: () => {
        if (view.book && openBook() === view.book) return true;
        // Opened by its tab after a reload of the page: read it first, or go to the list when there is none.
        setTimeout(safe(SOURCE, () => (view.book ? void openLorePage(view.book) : go('pt-lorebooks'))));
        return false;
    },
    options: loreOptions,
    setOption: setLoreOption,
    all: allEntries,
    change: (entry, fields, typing = false) => {
        changeEntry(entry.uid, fields, typing);
        if ('comment' in fields && showingEntry()) retitle();
    },
    pick: openChoiceSheet,
    redraw,
    addEntry: () => saving(async () => {
        const fields = Object.assign({}, ...Object.entries(newEntryValues()).map(([key, value]) => fieldsFor(key, value, {} as LoreEntry)));
        const uid = await addEntry(fields);
        if (uid !== null) openEntry(uid);
    }),
    menu: bookMenu,
    turn: (uids, on) => {
        changeEntries(uids, { disable: !on });
        redraw();
    },
    changeMany,
    reorder: uids => numberEntries(uids, 'displayIndex'),
    beside: () => (sideBySide() ? { uid: openUid(), body: entry => entryBody(entry, actions, true) } : null),
    full: () => (isWide() && loreOptions().advanced && !isFloatingWindowOpen(LIST) ? { on: panelIsFull(), flip: () => {
        fullPanel(!panelIsFull());
        redraw();
    } } : null),
    writeLarge: (field, opener) => openFullscreenEditor(field, opener),
    improve: entry => (createOffered() ? () => saving(async () => {
        await flushBook();
        openImprove('lore', String(entry.uid), openBook());
    }) : null),
    openEntry: uid => openEntry(uid),
    openPart: part => {
        showPart(part);
        go(PART);
    },
    addWho,
    who: entry => {
        const names = new Map(everyone().map(one => [`${one.type} ${one.name}`, one.label]));
        return whoOf(entry).map(item => ({ ...item, label: names.get(`${item.type} ${item.name}`) ?? item.name }));
    },
    oneRule,
    pickFolder,
    assistant: () => (loreOptions().assistant ? uids => openAssistant(uids) : null),
    folderOf,
    copy: entry => saving(async () => {
        const uid = await copyEntry(entry.uid);
        if (uid !== null) openEntry(uid);
    }),
    send: sendTo,
    remove,
};

/** Something else changed the lorebook. Someone writing keeps their place; the rest is drawn again. */
function changed() {
    if (!showing() || document.activeElement?.matches('.pt-page input, .pt-page textarea')) return;
    redraw();
}

/** `flip` turns the pages on or off, as their switch on the Pocket Tavern page does. */
export function defineLorePages(flip: () => void) {
    setupLoreOptions({ settings: () => settings, save: saveSettings, lorebookUiOn });
    setupLoreWho({ context: ctx });
    setupLoreBook({ changed });
    const entry = (uid: number | null) => (uid === null || openBook() !== view.book ? null : entryOf(uid));
    const page = { ...actions, entry, advanced: () => loreOptions().advanced };
    definePage(LIST, lorebookPage(actions));
    definePage(ENTRY, entryPage(page));
    definePage(PART, entryPartPage(page));
    definePage(TRY, loreTryPage({
        all: allEntries,
        ready: actions.ready,
        messages: () => (ctx().chat ?? []).filter(message => !message.is_system).map(message => String(message.mes ?? '')).reverse(),
        openEntry,
    }));
    openAssistant = defineAssistant({ go, ready: actions.ready, book: actions.book, openEntry: uid => openEntry(uid, ASSISTANT), openSettings: () => openSettings(ASSISTANT), run: saving });
    definePage('pt-lore-settings', loreSettingsPage({
        profiles: profileNames,
        builtIn: builtInAssistant,
        settings: loreOptions,
        set: (key, value) => setLoreOption(key as keyof LoreOptions, value as never),
        pick: openChoiceSheet,
        enabled: lorePagesOn,
        setEnabled: flip,
        refresh: refreshOwnPage,
        reset: () => {
            resetLoreOptions();
            refreshOwnPage();
            globalThis.toastr?.success?.(t('Settings reset'), t('Lorebook pages'), { timeOut: 1500 });
        },
    }));
}

