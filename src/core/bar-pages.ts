// Bar themes (DESIGN.md → Bar themes): what their three pages do. Yours are kept by src/core/bar-store.ts.
import { h } from './dom.ts';
import { t } from './i18n.ts';
import { safe } from './lifecycle.ts';
import { add, barsName, dropPictures, edited, inUse, savePicture, store, yours } from './bar-store.ts';
import { saveSettings, settings, ui } from './state.ts';
import { ask, copyName, download, fileName } from './customize-pages.ts';
import { downloadTheme, findThemes } from '../features/firefox-themes.ts';
import { openChoiceSheet } from '../shell/choice-sheet.ts';
import { actionRow } from '../shell/menus.ts';
import { definePage, refreshOwnPage } from '../shell/page.ts';
import { currentPageId, openPage } from '../shell/pages.ts';
import { closeSheet, MenuSheet, showSheet } from '../shell/sheet.ts';
import { applyAppearance, setAppearance } from '../themes/appearance.ts';
import { findBars } from '../themes/bar-apply.ts';
import { readyBars } from '../themes/bar-art.ts';
import { BarFileError, barsForFile, barsFromFile, barsFromFirefox, coloursFrom, layerFrom, readPicture, themeColors } from '../themes/bar-files.ts';
import { completeBars, worstContrast } from '../themes/bars.ts';
import { currentTheme } from '../themes/st-themes.ts';
import { barEditorPage } from '../views/bar-editor.ts';
import { barsPage, findBarsPage } from '../views/bars.ts';
import type { Found } from '../features/firefox-themes.ts';
import type { FindState } from '../views/bars.ts';
import type { Rgba } from '../themes/themes.ts';
import type { BarTheme } from '../themes/bars.ts';

const SOURCE = 'bar themes';
/** Longer than typing takes: each search is a question to Mozilla. */
const TYPING = 350;

const toast = () => globalThis.toastr;
const icon = (name: string) => ui(name, 'pt-menu-row-icon');
/** Says what went wrong in words; anything unexpected goes to the console too. */
function failed(error: unknown) {
    if (!(error instanceof BarFileError)) console.warn('[Pocket Tavern]', 'Bar theme', error);
    toast()?.warning(t(error instanceof BarFileError ? error.message : "That did not work. Try again in a moment."));
}

function pickFile(accept: string, use: (file: File) => Promise<void>) {
    document.querySelector('.pt-import-file')?.remove();
    const input: HTMLInputElement = h('input', {
        type: 'file', class: 'pt-import-file', accept, hidden: true,
        oncancel: () => input.remove(),
        onchange: () => {
            const file = input.files?.[0];
            input.remove();
            if (file) use(file).catch(failed);
        },
    });
    document.body.append(input);
    input.click();
}

/** The editor's changes: shown once a frame while dragging, saved when you let go. */
let frame = 0;
function update(patch: Partial<BarTheme>, done: boolean) {
    const theme = edited();
    if (!theme) return;
    const next = completeBars({ ...theme, ...patch }, theme.id)!;
    settings.customBars = yours().map(one => (one.id === theme.id ? next : one));
    if (done) saveSettings();
    if (frame) return;
    frame = requestAnimationFrame(safe(SOURCE, () => {
        frame = 0;
        applyAppearance();
    }));
}

/** The colours of the pictures shown in the editor, read once for each set of pictures. */
let seen: { key: string; colors: Promise<Rgba[]> } | null = null;
function colorsOf(theme: BarTheme) {
    const key = JSON.stringify(theme.layers);
    if (seen?.key !== key) seen = { key, colors: themeColors(theme) };
    return seen.colors;
}

function choosePicture() {
    pickFile('image/*', async file => {
        const theme = edited();
        if (!theme) return;
        const picture = await readPicture(file, file.name);
        const layer = await layerFrom(picture, picture.w <= 512 && picture.h <= 512 ? { tile: 'both' } : { fill: true }, savePicture);
        const next = coloursFrom({ ...theme, layers: [layer], shade: undefined, glow: undefined }, picture.colors);
        store(yours().map(one => (one.id === theme.id ? next : one)));
        refreshOwnPage();
        await dropPictures(theme);
    });
}

function openFile() {
    pickFile('.xpi,.zip,.json,application/x-xpinstall,application/zip,application/json,image/*', async file => {
        add(await barsFromFile(file, savePicture));
        refreshOwnPage();
        toast()?.success(t('{name} is on', { name: barsName() }));
    });
}

function make(anchor: HTMLElement) {
    const edit = () => openPage('pt-bars-edit');
    const now = inUse();
    showSheet(new MenuSheet({
        title: t('Make your own'),
        anchor,
        fill: body => {
            body.append(h('div', { class: 'pt-menu-list' }, [
                actionRow(icon('image'), 'From a picture', 'The colours are made to go with it', () => {
                    closeSheet(true);
                    pickFile('image/*', async file => { add(await barsFromFile(file, savePicture)); edit(); });
                }),
                actionRow(icon('palette'), 'From colours', "Starts with your theme's", () => {
                    closeSheet(true);
                    const theme = currentTheme();
                    add(completeBars({ name: t('My bars'), color: theme?.raised, text: theme?.text, icons: theme?.muted, accent: theme?.accent })!);
                    edit();
                }),
                now ? actionRow(icon('copy'), 'From the one in use', '', () => { closeSheet(true); add({ ...now, name: copyName(barsName()) }); edit(); }) : null,
                actionRow(icon('layers'), 'From a ready-made one', '', () => {
                    closeSheet(true);
                    openChoiceSheet({ title: t('From a ready-made one'), options: readyBars().map(one => ({ value: one.id, label: t(one.name) })), onPick: id => { const one = findBars(id, []); if (one) add({ ...one, name: copyName(t(one.name)) }); edit(); } });
                }),
            ].filter(Boolean)));
        },
    }));
}

function menu(anchor: HTMLElement) {
    const theme = edited();
    if (!theme) return;
    showSheet(new MenuSheet({
        title: t('Bar theme'),
        anchor,
        fill: body => {
            body.append(
                h('div', { class: 'pt-menu-list' }, [
                    actionRow(icon('copy'), 'Duplicate', '', () => { closeSheet(true); add({ ...theme, name: copyName(theme.name) }); refreshOwnPage(); }),
                    actionRow(icon('file-export'), 'Export as a file', 'With its pictures, to keep or share', async () => {
                        closeSheet(true);
                        try {
                            download(JSON.stringify(await barsForFile(theme)), fileName(theme.name));
                        } catch (error) { failed(error); }
                    }),
                ]),
                h('div', { class: 'pt-menu-list' }, [actionRow(icon('trash'), 'Delete', '', async () => {
                    closeSheet(true);
                    if (!await ask(t('Delete the theme {name}? This cannot be undone.', { name: theme.name }))) return;
                    store(yours().filter(one => one.id !== theme.id), settings.bars === theme.id ? '' : settings.bars);
                    openPage('pt-bars');
                    await dropPictures(theme);
                }, true)]),
            );
        },
    }));
}

// -- Find themes -------------------------------------------------------------------------------------------------------

const find: FindState = { query: '', shelf: 'recommended', themes: [], more: false, status: 'idle', getting: 0 };
let page = 0;
let asking: AbortController | null = null;
let typing = 0;
let drawn: () => void = () => {};
const redraw = () => { if (currentPageId() === 'pt-bars-find') drawn(); };

async function load(next: number) {
    asking?.abort();
    const mine = asking = new AbortController();
    if (next === 1) find.themes = [];
    find.status = 'loading';
    redraw();
    try {
        const { themes, more } = await findThemes({ query: find.query, shelf: find.shelf, page: next }, mine.signal);
        if (mine !== asking) return;
        const known = new Set(find.themes.map(one => one.id));
        find.themes.push(...themes.filter(one => !known.has(one.id)));
        Object.assign(find, { more, status: 'idle' });
        page = next;
    } catch {
        if (mine !== asking) return;
        find.status = 'failed';
    }
    redraw();
}

async function get(found: Found) {
    if (find.getting) return;
    const have = yours().find(one => one.link && one.link === found.link);
    if (have) {
        store(yours(), have.id);
        redraw();
        return;
    }
    find.getting = found.id;
    redraw();
    try {
        add(await barsFromFirefox(await downloadTheme(found), savePicture, { name: found.name, author: found.author, link: found.link, license: found.license }));
        toast()?.success(t('{name} is on', { name: barsName() }));
    } catch (error) {
        failed(error);
    } finally {
        find.getting = 0;
        redraw();
    }
}

export function defineBarPages() {
    definePage('pt-bars', barsPage({
        current: () => inUse()?.id ?? '',
        ready: readyBars,
        yours,
        pick: id => setAppearance('bars', id),
        edit: () => openPage('pt-bars-edit'),
        find: () => {
            openPage('pt-bars-find');
            if (!find.themes.length && find.status !== 'loading') void load(1);
        },
        make,
        openFile,
        get: key => settings[key],
        set: (key, on) => setAppearance(key, on),
    }));
    definePage('pt-bars-edit', barEditorPage({
        theme: edited,
        update,
        choosePicture,
        removePictures: () => {
            const theme = edited();
            if (!theme) return;
            store(yours().map(one => (one.id === theme.id ? completeBars({ ...theme, layers: [], glow: undefined, veil: 0 }, theme.id)! : one)));
            refreshOwnPage();
            void dropPictures(theme);
        },
        fromPicture: () => void (async () => {
            const theme = edited();
            if (!theme) return;
            const next = coloursFrom(theme, await colorsOf(theme));
            store(yours().map(one => (one.id === theme.id ? next : one)));
            refreshOwnPage();
        })(),
        contrast: async () => { const theme = edited(); return theme ? worstContrast(theme, await colorsOf(theme)) : 21; },
        redraw: refreshOwnPage,
        menu,
        back: () => openPage('pt-bars'),
    }));
    definePage('pt-bars-find', findBarsPage({
        state: () => find,
        onChange: again => { drawn = again; },
        search: query => {
            window.clearTimeout(typing);
            if (query === find.query) return;
            typing = window.setTimeout(safe(SOURCE, () => { find.query = query; void load(1); }), TYPING);
        },
        shelf: shelf => {
            window.clearTimeout(typing);
            Object.assign(find, { query: '', shelf });
            void load(1);
        },
        more: () => void load(page + 1),
        again: () => void load(find.themes.length ? page + 1 : 1),
        get: found => void get(found),
        inUse: () => inUse()?.link ?? '',
    }));
}

export function teardownBarPages() {
    window.clearTimeout(typing);
    cancelAnimationFrame(frame);
    frame = 0;
    asking?.abort();
    asking = null;
    seen = null;
    if (find.status === 'loading') find.status = 'idle';
}
