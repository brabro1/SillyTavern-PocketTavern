// Settings → Interface, the theme editor, Your CSS and the code editor (DESIGN.md → Settings inventory), and what
// Appearance does with your themes and your whole look. Everything is saved under extension_settings.mobileUI (customThemes,
// userCss and the look's keys) and put on the page by src/themes/customize.ts through applyAppearance().
import { h } from './dom.ts';
import { t } from './i18n.ts';
import { safe } from './lifecycle.ts';
import { ctx, isWide, saveSettings, settings, ui } from './state.ts';
import { addBarsOfLook, barsInLook } from './bar-store.ts';
import { definePage, refreshOwnPage } from '../shell/page.ts';
import { openPage } from '../shell/pages.ts';
import { closeSheet, MenuSheet, showSheet } from '../shell/sheet.ts';
import { openChoiceSheet } from '../shell/choice-sheet.ts';
import { actionRow } from '../shell/menus.ts';
import { importMoonlitPreset } from '../compat/moonlit-echoes.ts';
import { applyAppearance, moonlitStyleInUse, refreshUserCss, setAppearance, useFlatChatStyle } from '../themes/appearance.ts';
import { currentTheme } from '../themes/st-themes.ts';
import { ACCENT_PRESETS, findTheme, isBuiltInTheme, THEMES } from '../themes/themes.ts';
import type { Theme } from '../themes/themes.ts';
import { completeTheme, contrastOf, joinTint, newThemeId, splitTint, themeForFile, themeFromColor } from '../themes/custom-themes.ts';
import { cleanFontName, exportBundle, exportTheme, LOOK_DEFAULTS, lookValue, parseImport, snippetsOf, themesOf } from '../themes/customize.ts';
import { openSillyTavernSection, yourThemeColors } from '../st/settings.ts';
import { copyText } from '../features/message-menu.ts';
import { interfacePage, UI_FONTS } from '../views/interface.ts';
import { themeEditorPage } from '../views/theme-editor.ts';
import { codePage, fillTokens, userCssPage } from '../views/user-css.ts';
import { SUB_PAGES } from '../views/settings.ts';

const SOURCE = 'customize';

/** What the code editor edits: one of your CSS pieces, a theme's CSS, or a theme as JSON. */
let codeTarget: { kind: 'snippet' | 'theme-css' | 'theme-json'; id: string } | null = null;
let liveFrame = 0;
let inputTimer = 0;

const toast = () => globalThis.toastr;
const menuIcon = (name: string) => ui(name, 'pt-menu-row-icon');

function save() {
    saveSettings();
}

/** Downloads text as a file. */
export function download(text: string, filename: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = h('a', { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(safe(SOURCE, () => URL.revokeObjectURL(url)), 1000);
}

/** A file name from a theme's name: letters, digits and dashes. */
export const fileName = (name: string) => `${String(name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'theme'}.json`;

/** SillyTavern's confirm question, with user data written as text (its popup reads a string as HTML). */
export async function ask(text: string) {
    const context = ctx();
    const answer = await context.callGenericPopup(h('div', { raw: text }), context.POPUP_TYPE.CONFIRM);
    return answer === context.POPUP_RESULT.AFFIRMATIVE || answer === true;
}

// -- Your themes ---------------------------------------------------------------------------------------------------

function yourThemes() {
    return themesOf(settings);
}

function themeById(id: string) {
    return yourThemes().find(theme => theme.id === id) ?? null;
}

/** Saves the list (a new array, never the default one) and puts the look on the page again. */
function storeThemes(list: Theme[]) {
    settings.customThemes = list.map(theme => ({ ...theme }));
    save();
    applyAppearance();
}

/** Adds a theme, uses it and opens the editor. */
function addTheme(raw: Record<string, unknown> | Theme) {
    const theme = completeTheme(raw as Record<string, unknown>, { id: newThemeId() });
    if (!theme) return;
    settings.customThemes = [...yourThemes(), theme];
    settings.theme = theme.id;
    save();
    applyAppearance();
    openPage('pt-theme-edit');
}

/** Puts a theme in use (without the reveal animation: it is opened to edit). */
function useTheme(id: string) {
    if (settings.theme === id) return;
    settings.theme = id;
    save();
    applyAppearance();
}

/** A copy's name: "Pocket copy", without stacking "copy copy". */
export const copyName = (name: string) => t('{name} copy', { name: String(name).replace(/ copy$/i, '') });

/** The colours of the theme in use (or SillyTavern's, for "Your theme"), to start a new one from. */
function themeInUseColors() {
    const theme = currentTheme();
    if (theme) return { ...theme, id: undefined, css: theme.css ?? '', name: copyName(isBuiltInTheme(theme.id) ? t(theme.name) : theme.name) };
    return { ...yourThemeColors(), name: t('My theme') };
}

/** A sheet of colours to make a theme from: the accent swatches, then any colour. */
function pickColor(anchor: HTMLElement | undefined, title: string, onPick: (color: string) => void) {
    showSheet(new MenuSheet({
        title,
        anchor,
        fill: body => {
            const rows: HTMLElement[] = ACCENT_PRESETS.map(preset => {
                const dot = h('span', { class: 'pt-token-swatch', 'aria-hidden': 'true' });
                dot.style.setProperty('--p-swatch', preset.color);
                return actionRow(dot, preset.name, '', () => { closeSheet(true); onPick(preset.color); });
            });
            const any = h('input', { type: 'color', class: 'pt-color-input pt-focus', 'aria-label': 'Any colour' });
            any.value = '#5b8def';
            any.addEventListener('change', () => { closeSheet(true); onPick(any.value); });
            rows.push(h('label', { class: 'pt-menu-row pt-color-any' }, [h('span', { class: 'pt-color-swatch' }, [any]), h('span', { class: 'pt-row-text' }, [h('span', { text: 'Any colour' }), h('small', { text: 'Pick it on the colour wheel' })])]));
            body.append(h('div', { class: 'pt-menu-list' }, rows));
        },
    }));
}

function newTheme(anchor?: HTMLElement) {
    showSheet(new MenuSheet({
        title: t('New theme'),
        anchor,
        fill: body => {
            body.append(h('div', { class: 'pt-menu-list' }, [
                actionRow(menuIcon('copy'), 'From the theme in use', 'Its colours, to change', () => { closeSheet(true); addTheme(themeInUseColors()); }),
                actionRow(menuIcon('layers'), 'From a built-in theme', 'Pocket, Midnight, Paper and the rest', () => {
                    closeSheet(true);
                    openChoiceSheet({
                        title: t('From a built-in theme'),
                        options: THEMES.map(theme => ({ value: theme.id, label: t(theme.name), note: t(theme.note) })),
                        onPick: id => { const base = findTheme(id); if (base) addTheme({ ...base, id: undefined, name: copyName(t(base.name)) }); },
                    });
                }),
                actionRow(menuIcon('droplet'), 'From one colour', 'Pick a colour; every other is made from it', () => {
                    closeSheet(true);
                    pickColor(anchor, t('From one colour'), (color: string) => addTheme(themeFromColor(color, currentTheme()?.mode === 'light' ? 'light' : 'dark', t('My theme'))));
                }),
            ]));
        },
    }));
}

async function deleteTheme(id: string) {
    const theme = themeById(id);
    if (!theme || !await ask(t('Delete the theme {name}? This cannot be undone.', { name: theme.name }))) return;
    settings.customThemes = yourThemes().filter(item => item.id !== id);
    if (settings.theme === id) settings.theme = 'pocket';
    save();
    applyAppearance();
    openPage('pt-appearance');
    refreshOwnPage();
}

function duplicateTheme(id: string) {
    const theme = themeById(id);
    if (theme) addTheme({ ...theme, id: undefined, name: copyName(theme.name) });
}

function themeMenu(id: string, anchor: HTMLElement) {
    const theme = themeById(id);
    if (!theme) return;
    showSheet(new MenuSheet({
        title: t('Theme'),
        anchor,
        fill: body => {
            body.append(
                h('div', { class: 'pt-menu-list' }, [
                    actionRow(menuIcon('pencil'), 'Edit', '', () => { closeSheet(true); useTheme(id); openPage('pt-theme-edit'); }),
                    actionRow(menuIcon('copy'), 'Duplicate', '', () => { closeSheet(true); duplicateTheme(id); }),
                    actionRow(menuIcon('file-export'), 'Export as a file', '', () => { closeSheet(true); download(exportTheme(theme), fileName(theme.name)); }),
                    actionRow(menuIcon('copy'), 'Copy as text', 'To paste in a message or a note', async () => {
                        closeSheet(true);
                        if (await copyText(exportTheme(theme))) toast()?.success(t('Copied'));
                    }),
                ]),
                h('div', { class: 'pt-menu-list' }, [
                    actionRow(menuIcon('trash'), 'Delete', '', () => { closeSheet(true); deleteTheme(id); }, true),
                ]),
            );
        },
    }));
}

/** Adds what a file or pasted text holds: themes, bar themes, CSS pieces and the look's choices. */
async function importText(text: string) {
    if (importMoonlitPreset(text)) return;
    const found = parseImport(text);
    if (!found) {
        toast()?.warning(t("That isn't a Pocket Tavern theme or look file."));
        return;
    }
    const bars = await addBarsOfLook(found.bars).catch(() => 0);
    if (found.themes.length) settings.customThemes = [...yourThemes(), ...found.themes];
    if (found.css.length) settings.userCss = [...snippetsOf(settings), ...found.css];
    Object.assign(settings, found.look);
    if (found.themes.length === 1 && !found.css.length) settings.theme = found.themes[0].id;
    save();
    applyAppearance();
    refreshOwnPage();
    toast()?.success(t('Added {themes} themes and {css} CSS pieces.', { themes: found.themes.length + bars, css: found.css.length }));
}

function importAny(anchor?: HTMLElement) {
    const input: HTMLInputElement = h('input', {
        type: 'file',
        class: 'pt-import-file',
        accept: 'application/json,.json',
        hidden: true,
        oncancel: () => input.remove(),
        onchange: async event => {
            const file = (event.target as HTMLInputElement).files?.[0];
            input.remove();
            if (file) await importText(await file.text());
        },
    });
    showSheet(new MenuSheet({
        title: t('Import'),
        anchor,
        fill: body => {
            body.append(h('div', { class: 'pt-menu-list' }, [
                actionRow(menuIcon('file-import'), 'From a file', 'A .json theme or look file', () => {
                    closeSheet(true);
                    document.querySelector('.pt-import-file')?.remove();
                    document.body.append(input);
                    input.click();
                }),
                actionRow(menuIcon('clipboard'), 'Paste text', 'A theme someone copied for you', async () => {
                    closeSheet(true);
                    const context = ctx();
                    const text = await context.callGenericPopup(t('Paste the theme here'), context.POPUP_TYPE.INPUT, '', { rows: 8 });
                    if (text) await importText(text as string);
                }),
            ]));
        },
    }));
}

// -- The look's choices ----------------------------------------------------------------------------------------------

async function resetLook() {
    if (!await ask(t('Put Edges, Corners, Depth, the font and the chat choices back to their defaults? Your themes and CSS stay.'))) return;
    Object.assign(settings, LOOK_DEFAULTS);
    if (moonlitStyleInUse()) useFlatChatStyle();
    save();
    applyAppearance();
    refreshOwnPage();
}

function showTokens(anchor?: HTMLElement, onPick?: (text: string) => void) {
    const style = getComputedStyle(document.documentElement);
    showSheet(new MenuSheet({
        title: t('Design tokens'),
        anchor,
        fill: body => fillTokens(body, name => style.getPropertyValue(name).trim(), onPick ?? (async (text: string) => {
            if (await copyText(text)) toast()?.success(t('Copied {text}', { text }));
        })),
    }));
}

// -- Your CSS --------------------------------------------------------------------------------------------------------

function storeSnippets(list: unknown) {
    settings.userCss = list;
    save();
    refreshUserCss();
}

function editCode(target: NonNullable<typeof codeTarget>) {
    codeTarget = target;
    SUB_PAGES['pt-code'] = target.kind === 'snippet' ? 'pt-css' : 'pt-theme-edit';
    openPage('pt-code');
}

function addSnippet(name: string, css: string) {
    const item = { id: `css-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name, on: true, css };
    storeSnippets([...snippetsOf(settings), item]);
    editCode({ kind: 'snippet', id: item.id });
}

function snippetMenu(id: string, anchor: HTMLElement) {
    const item = snippetsOf(settings).find(entry => entry.id === id);
    if (!item) return;
    showSheet(new MenuSheet({
        title: t('Your CSS'),
        anchor,
        fill: body => {
            body.append(
                h('div', { class: 'pt-menu-list' }, [
                    actionRow(menuIcon('pencil'), 'Rename', '', async () => {
                        closeSheet(true);
                        const context = ctx();
                        const name = String(await context.callGenericPopup(t('Name'), context.POPUP_TYPE.INPUT, item.name) || '').trim();
                        if (!name) return;
                        storeSnippets(snippetsOf(settings).map(entry => (entry.id === id ? { ...entry, name: name.slice(0, 60) } : entry)));
                        refreshOwnPage();
                    }),
                    actionRow(menuIcon('copy'), 'Duplicate', '', () => {
                        closeSheet(true);
                        storeSnippets([...snippetsOf(settings), { ...item, id: `css-${Date.now().toString(36)}`, name: copyName(item.name) }]);
                        refreshOwnPage();
                    }),
                ]),
                h('div', { class: 'pt-menu-list' }, [
                    actionRow(menuIcon('trash'), 'Delete', '', async () => {
                        closeSheet(true);
                        if (!await ask(t('Delete {name}? This cannot be undone.', { name: item.name || t('Untitled') }))) return;
                        storeSnippets(snippetsOf(settings).filter(entry => entry.id !== id));
                        refreshOwnPage();
                    }, true),
                ]),
            );
        },
    }));
}

/** What the code editor shows for its target. */
function codeTargetView() {
    if (!codeTarget) return null;
    if (codeTarget.kind === 'snippet') {
        const item = snippetsOf(settings).find(entry => entry.id === codeTarget!.id);
        return item ? { kind: 'css' as const, rawTitle: item.name || t('Untitled'), text: item.css } : null;
    }
    const theme = themeById(codeTarget.id);
    if (!theme) return null;
    if (codeTarget.kind === 'theme-css') return { kind: 'css' as const, title: "This theme's CSS", text: theme.css };
    const { css, ...colours } = themeForFile(theme);
    return { kind: 'json' as const, title: 'Edit as code', text: JSON.stringify({ ...colours, css }, null, 2) };
}

/** As you type: your CSS goes on the page a moment later, and is saved. */
function codeInput(text: string) {
    const target = codeTarget;
    window.clearTimeout(inputTimer);
    inputTimer = window.setTimeout(safe(SOURCE, () => {
        if (!target) return;
        if (target.kind === 'snippet') {
            storeSnippets(snippetsOf(settings).map(entry => (entry.id === target.id ? { ...entry, css: text } : entry)));
            return;
        }
        settings.customThemes = yourThemes().map(theme => (theme.id === target.id ? { ...theme, css: text } : theme));
        save();
        refreshUserCss();
    }), 250);
}

/** Applies a theme written as JSON; returns what is wrong, or ''. */
function applyJson(text: string) {
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        return t("That isn't valid JSON. Check the commas and quotes.");
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return t('It should be one theme: { "name": …, "bg": … }.');
    const theme = completeTheme({ ...data }, { id: codeTarget!.id })!;
    storeThemes(yourThemes().map(item => (item.id === theme.id ? theme : item)));
    return '';
}

// -- The theme editor ------------------------------------------------------------------------------------------------

/** The theme being edited: yours, and in use. */
function editedTheme() {
    const id = settings.theme;
    return String(id).startsWith('custom:') ? themeById(id) : null;
}

/** A change from the editor. While dragging (`done` false) it shows once a frame and is saved when you let go. */
function updateEdited(patch: Partial<Theme>, done: boolean) {
    const theme = editedTheme();
    if (!theme) return;
    const next = completeTheme({ ...theme, ...patch }, { id: theme.id });
    settings.customThemes = yourThemes().map(item => (item.id === theme.id ? next! : item));
    if (done) {
        cancelAnimationFrame(liveFrame);
        liveFrame = 0;
        save();
        applyAppearance();
        return;
    }
    if (liveFrame) return;
    liveFrame = requestAnimationFrame(safe(SOURCE, () => {
        liveFrame = 0;
        applyAppearance();
    }));
}

/** Makes every colour again from the accent, in Dark or Light, keeping the name and the CSS. */
function remake(color: string, mode: 'dark' | 'light') {
    const theme = editedTheme();
    if (!theme) return;
    const made = themeFromColor(color, mode, theme.name);
    storeThemes(yourThemes().map(item => (item.id === theme.id ? { ...made, id: theme.id, css: theme.css } : item)));
    refreshOwnPage();
}

/** What Settings → Appearance does with your themes and your whole look. */
export const lookActions = {
    yourThemes,
    editableTheme: () => editedTheme()?.name ?? '',
    editTheme: () => openPage('pt-theme-edit'),
    newTheme,
    importLook: importAny,
    exportLook: async () => download(exportBundle(settings, await barsInLook()), 'pocket-tavern-look.json'),
    resetLook,
};

/** Defines Interface, the theme editor, Your CSS and the code editor. Called once, with Pocket Tavern's other pages. */
export function defineCustomizePages() {
    definePage('pt-interface', interfacePage({
        get: key => (key in LOOK_DEFAULTS ? lookValue(settings, key) : settings[key]),
        set: (key, value) => setAppearance(key, value),
        pick: openChoiceSheet,
        fonts: () => ({
            title: t('Interface font'),
            options: UI_FONTS.map(font => ({ value: font.value, label: t(font.label), note: t(font.note) })),
            current: lookValue(settings, 'uiFont') as string,
            onPick: value => setAppearance('uiFont', value),
        }),
        setFontName: name => setAppearance('uiFontName', cleanFontName(name)),
        desktop: isWide,
        openSillyTavernLook: () => openSillyTavernSection('look', 'pt-interface'),
    }));
    definePage('pt-theme-edit', themeEditorPage({
        theme: editedTheme,
        update: updateEdited,
        setMode: mode => { const theme = editedTheme(); if (theme && theme.mode !== mode) remake(theme.accent, mode as 'dark' | 'light'); },
        fromColor: anchor => pickColor(anchor, t('Make from one colour'), (color: string) => remake(color, editedTheme()?.mode ?? 'dark')),
        contrast: contrastOf,
        splitTint,
        joinTint,
        editCss: () => { const theme = editedTheme(); if (theme) editCode({ kind: 'theme-css', id: theme.id }); },
        editJson: () => { const theme = editedTheme(); if (theme) editCode({ kind: 'theme-json', id: theme.id }); },
        menu: anchor => { const theme = editedTheme(); if (theme) themeMenu(theme.id, anchor); },
        back: () => openPage('pt-appearance'),
    }));
    definePage('pt-css', userCssPage({
        snippets: () => snippetsOf(settings),
        setOn: (id, on) => storeSnippets(snippetsOf(settings).map(entry => (entry.id === id ? { ...entry, on } : entry))),
        edit: id => editCode({ kind: 'snippet', id }),
        menu: snippetMenu,
        add: () => addSnippet(t('My CSS'), ''),
        addExample: example => addSnippet(t(example.name), example.css),
        showTokens: () => showTokens(),
        stCssWithThemes: () => !!settings.stCustomCss,
        setStCssWithThemes: on => setAppearance('stCustomCss', on),
        openStCss: () => openSillyTavernSection('css', 'pt-css'),
    }));
    definePage('pt-code', codePage({
        target: codeTargetView,
        input: codeInput,
        apply: applyJson,
        tokens: (anchor, insert) => showTokens(anchor, (text: string) => { closeSheet(true); insert(text); }),
    }));
}

/** Leaves the editors' timers when Pocket Tavern turns off. */
export function teardownCustomizePages() {
    window.clearTimeout(inputTimer);
    cancelAnimationFrame(liveFrame);
    liveFrame = 0;
    codeTarget = null;
    document.querySelector('.pt-import-file')?.remove();
}

