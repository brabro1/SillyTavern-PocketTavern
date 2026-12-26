// Moonlit Echoes (another extension, by RivelleDays): five chat styles, presets and many options for the chat
// (DESIGN.md → SillyTavern's own screens → Moonlit Echoes). Its styles are choices of Chat look, its presets and settings
// are a row in Appearance, its colour an accent, and what it changes of the parts Pocket Tavern draws itself is set aside
// while Pocket Tavern is on. Looks for its own select options, ids and settings, so without it nothing here does
// anything. (Its code is AGPL: read for its markup and settings only.) Styles in styles/compat/moonlit-echoes.css.
import { h, mark, unmark } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { CHAT_STYLE } from '../st/selectors.ts';
import { inTauriTavern } from './tauritavern.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'moonlit echoes';
const KEY = 'SillyTavernMoonlitEchoesTheme';
const DRAWER = `${KEY}-drawer`;

/** The chat styles it adds to SillyTavern's Chat Style, and where its page has the options of each. */
const STYLES: Record<string, { section: string }> = {
    3: { section: 'chat-echo' },
    4: { section: 'chat-whisper' },
    5: { section: 'chat-style' },
    6: { section: 'chat-ripple' },
    7: { section: 'chat-style' },
};
/**
 * Its options for parts Pocket Tavern draws itself (the menus, the message box): each has a style element of its own,
 * which a `media` that matches nothing sets aside while Pocket Tavern is on.
 */
const SET_ASIDE = ['disableTopMenuAnimation', 'forceFixedMenuHeight', 'newMenuMaxHeight', 'enableMobile-send_form', 'increaseMobileInputSpacing', 'increaseDesktopInputSpacing', 'fixTabletMenuLayout', 'moveQRsBelowInputMobile', 'enableMobile-horizontal_hotswap'];
/**
 * What it sets for every chat even if you never touched it. While one of these is as it came, Pocket Tavern's own
 * looks use Pocket Tavern's; once you change it, yours shows there too (`data-pt-moonlit` on <html>).
 */
const AS_IT_CAME: Record<string, string[]> = {
    size: ['messageTextFontSize'],
    line: ['messageLineHeight'],
    space: ['mesParagraphSpacingTop', 'mesParagraphSpacingBottom'],
    names: ['charNameFontSize', 'userNameFontSize'],
    color: ['sheldBackgroundColor'],
    fade: ['customCSS-ChatGradientBlur'],
};

type Api = {
    getSettingsConfig(): { varId: string; default: unknown }[];
    presets: { getAll(): Record<string, unknown>; getActive(): { name: string }; load(name: string): void };
};
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context' | 'openPage' | 'settings'> & { applyAppearance: () => void; refreshOwnPage: () => void } = null!;
let timer = 0;
let watching = false;
/** Its colour changed while it is the accent. */
let recolor = false;

export function setupMoonlit(supplied: typeof deps) {
    deps = supplied;
}

const api = () => (window as unknown as { MoonlitEchoesTheme?: Api }).MoonlitEchoesTheme;
const saved = () => deps.context().extensionSettings?.[KEY] as Record<string, unknown> | undefined;
/** Installed, and its own "Enable" is on. */
export const moonlitOn = () => !!api() && !!saved()?.enabled;

// -- its chat styles --------------------------------------------------------------------------------------------------

/** One of its chat styles, by SillyTavern's Chat Style value. */
export const isMoonlitStyle = (value: string | undefined) => !!value && Object.hasOwn(STYLES, value);

/** Its styles as choices, named as it names them; none when it is not there. */
export function moonlitStyles() {
    if (!moonlitOn()) return [];
    const options = [...document.querySelector(CHAT_STYLE)?.options ?? []];
    return options.filter(option => isMoonlitStyle(option.value)).map(option => ({ value: option.value, rawLabel: option.text }));
}

// -- its presets and its colour ---------------------------------------------------------------------------------------

/** Its presets and the one in use, or null when it is not there. */
export function moonlitPresets() {
    if (!moonlitOn()) return null;
    return { names: Object.keys(api()!.presets.getAll()), current: api()!.presets.getActive().name };
}

/** Its own way: it says so in a note, and picks a SillyTavern theme of the same name too. */
export const pickMoonlitPreset = (name: string) => api()?.presets.load(name);

/** Its Primary Theme Color as "#rrggbb", or ''. */
export function moonlitColor() {
    const value = saved()?.enabled ? String(saved()?.customThemeColor ?? '') : '';
    if (/^#[\da-f]{6}/i.test(value)) return value.slice(0, 7);
    const parts = value.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
    return parts ? `#${parts.slice(1, 4).map(part => Math.min(255, Number(part)).toString(16).padStart(2, '0')).join('')}` : '';
}

/** A preset file of its own, given to Pocket Tavern's Import: handed to its own import. False when it is not one. */
export function importMoonlitPreset(text: string) {
    const input = document.getElementById<HTMLInputElement>('moonlit-preset-file-input');
    if (!moonlitOn() || !input) return false;
    try {
        if (JSON.parse(text)?.moonlitEchoesPreset !== true) return false;
    } catch {
        return false;
    }
    const files = new DataTransfer();
    files.items.add(new File([text], 'preset.json', { type: 'application/json' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}

// -- its settings, as a page ------------------------------------------------------------------------------------------

/** Runs `then` once `ready` is true: opening a page takes as long as the device needs. Given up after 3 seconds. */
function once(ready: () => boolean, then: () => void, tries = 30) {
    if (ready()) then();
    else if (tries) setTimeout(safe(SOURCE, () => once(ready, then, tries - 1)), 100);
}

/** Opens its settings in Extensions; with a chat style, at the options of that style. */
export function openMoonlitSettings(style = '') {
    deps.openPage('extensions-settings-button');
    const drawer = () => document.getElementById(DRAWER);
    const content = () => drawer()?.querySelector<HTMLElement>(':scope > .inline-drawer-content');
    // Extensions has read its list once each fold-out is one of its rows (without Pocket Tavern's touch sizes it makes none).
    const plain = !deps.settings().touchSizing;
    const open = () => once(() => !!content() && (plain || drawer()!.classList.contains('pt-ext-row')), () => {
        if (getComputedStyle(content()!).display === 'none') drawer()!.querySelector<HTMLElement>(':scope > .inline-drawer-toggle')?.click();
        const section = document.getElementById(`moonlit-section-${STYLES[style]?.section ?? ''}`);
        if (!section) return;
        const tab = section.closest('.moonlit-tab-content')?.id.replace('-content-', '-btn-');
        if (tab) document.getElementById(tab)?.click();
        if (!section.classList.contains('expanded')) section.querySelector<HTMLElement>('.moonlit-section-toggle')?.click();
        // Once Pocket Tavern has turned the fold-out into a page (it follows SillyTavern's own slide).
        once(() => (plain || drawer()!.classList.contains('pt-ext-open')) && !!content()!.offsetHeight, () => setTimeout(safe(SOURCE, () => section.scrollIntoView({ block: 'start' })), 100));
    });
    // After the page has opened: it starts on its list.
    setTimeout(safe(SOURCE, open), 250);
}

/**
 * TauriTavern reads from a fold-out's arrow whether it is open, and Moonlit Echoes turns its arrow itself just before:
 * its settings could never be opened there. The arrow is put back before TauriTavern looks (it listens higher up).
 */
function keepArrow(toggle: Element) {
    const arrow = toggle.querySelector('.inline-drawer-icon');
    const up = !!arrow?.classList.contains('up');
    toggle.parentElement?.addEventListener('click', safe(SOURCE, () => {
        arrow?.classList.toggle('up', up);
        arrow?.classList.toggle('down', !up);
    }), { once: true });
}

/**
 * A click on its settings, or on its row in the wand menu. That row floats its settings in a window over the page, by
 * moving them out of the list: the window is empty while Extensions shows them as a page. It opens the page instead.
 */
export function onMoonlitClick(event: Event) {
    if (!deps?.active() || !api()) return;
    const target = event.target as Element;
    const toggle = inTauriTavern() ? target.closest?.(`#${DRAWER} > .inline-drawer-toggle`) : null;
    if (toggle) keepArrow(toggle);
    const row = target.closest?.('#extensionsMenu .list-group-item');
    if (!row?.querySelector(':scope > .fa-moon')) return;
    event.preventDefault();
    event.stopPropagation();
    openMoonlitSettings();
}

/** Its on and off options, as the switches Pocket Tavern uses on every settings page. */
function syncSwitches(on: boolean) {
    for (const box of document.querySelectorAll(`#${DRAWER} .moonlit-section-content input[type="checkbox"]`)) (on ? mark : unmark)(box, 'pt-switch');
}

/** Says why some of its options are not on its page. */
function syncNote(on: boolean) {
    const tabs = on ? document.querySelector(`#${DRAWER} .moonlit-tabs`) : null;
    const note = document.getElementById('pt_moonlit_note');
    if (!tabs) {
        note?.remove();
        return;
    }
    if (note) return;
    tabs.before(h('div', { id: 'pt_moonlit_note', class: 'pt-inline-note', 'data-pt': '1' }, [
        h('p', { text: "Pocket Tavern draws the menus and the message box, so the options for those are not here. The chat styles are in Settings → Messages." }),
    ]));
}

// -- on and off -------------------------------------------------------------------------------------------------------

function setAside(on: boolean) {
    for (const id of SET_ASIDE) {
        const style = document.getElementById(`css-block-${id}`);
        if (on && style && !style.dataset.ptOff) {
            style.setAttribute('media', 'not all');
            style.dataset.ptOff = '1';
        } else if (!on && style?.dataset.ptOff) {
            style.removeAttribute('media');
            delete style.dataset.ptOff;
        }
    }
}

/** The groups of `AS_IT_CAME` you have not changed. */
function untouched() {
    const now = saved() ?? {};
    const came = new Map(api()!.getSettingsConfig().map(setting => [setting.varId, setting.default]));
    return Object.keys(AS_IT_CAME).filter(group => AS_IT_CAME[group].every(id => now[id] === undefined || now[id] === came.get(id)));
}

function sync() {
    const on = !!deps.active() && moonlitOn();
    const root = document.documentElement;
    const marks = on ? ['on', ...untouched(), ...(saved()?.justifyParagraphText === true ? ['justify'] : [])].join(' ') : '';
    if (!marks) delete root.dataset.ptMoonlit;
    else if (root.dataset.ptMoonlit !== marks) root.dataset.ptMoonlit = marks;
    setAside(on);
    syncNote(on);
    syncSwitches(on);
}

/** It says each value it changes, about 50 in a row for a preset: looked at once they are done. */
const onChanged = safe(SOURCE, (event: Event) => {
    const { detail, target } = event as CustomEvent<{ varId?: string }>;
    if (event.type === 'change' && (target as Element).id !== `${KEY}-enabled`) return;
    if (deps.settings().accentColor === 'moonlit' && (!detail?.varId || detail.varId === 'customThemeColor')) recolor = true;
    window.clearTimeout(timer);
    timer = window.setTimeout(safe(SOURCE, () => {
        if (!deps.active()) return;
        sync();
        if (recolor) deps.applyAppearance();
        recolor = false;
        deps.refreshOwnPage();
    }), 120);
});

/** Each time Pocket Tavern goes on, off or over its pages again. */
export function syncMoonlit() {
    if (!deps) return;
    const on = !!deps.active();
    if (on !== watching) {
        watching = on;
        const act = on ? 'addEventListener' : 'removeEventListener';
        document[act]('themeSettingChanged', onChanged);
        document[act]('change', onChanged);
        if (!on) window.clearTimeout(timer);
    }
    sync();
}
