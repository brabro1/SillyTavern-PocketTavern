// Settings → Appearance → Edit a theme (DESIGN.md → Themes → Your themes): its name, Dark or Light, every colour role with
// a swatch, its hex value and how well it reads, the message colours with their strength, and the theme's code.
// The theme is the one in use, so every change shows at once on the page behind.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import { emptyState } from '../ui/feedback.ts';
import { svgIcon } from '../ui/icons.ts';
import type { PageSpec } from '../shell/page.ts';
import type { Theme } from '../themes/themes.ts';

/** The colour roles, in the order shown: [key, name, what it colours]. */
const ROLES: [string, string, string][] = [
    ['bg', 'Background', 'Bars, pages and sheets'],
    ['raised', 'Cards', 'Cards, groups and menus'],
    ['elevated', 'Raised', 'Buttons, selected rows and hover'],
    ['text', 'Text', 'Messages, titles and labels'],
    ['muted', 'Secondary text', 'Narration, notes and icons'],
    ['quote', 'Dialogue', 'Spoken lines in messages'],
    ['accent', 'Accent', 'Main buttons, links and selection'],
    ['backdrop', 'Chat backdrop', 'Behind the chat when no picture is set'],
];
/** What each colour is checked against, and the least it should reach (DESIGN.md → Colour roles → Contrast). */
const CHECKS: Record<string, [string, string, number]> = {
    raised: ['text', 'raised', 4.5],
    elevated: ['text', 'elevated', 4.5],
    text: ['text', 'bg', 4.5],
    muted: ['muted', 'bg', 4.5],
    quote: ['quote', 'bg', 4.5],
    accent: ['accent', 'bg', 3],
};
const TINTS: [string, string][] = [
    ['user', 'Your messages'],
    ['bot', "The character's messages"],
];
const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** A #rgb or #rrggbb you typed as #rrggbb, or null. */
function typedHex(value: string) {
    const match = String(value).trim().match(HEX);
    if (!match) return null;
    const digits = match[1].length === 3 ? [...match[1]].map(ch => ch + ch).join('') : match[1];
    return `#${digits.toLowerCase()}`;
}

/** The theme editor; every action is supplied by src/core/customize-pages.ts. */
export function themeEditorPage(actions: {
    /** The theme being edited (the one in use), or null. */
    theme: () => Theme | null;
    /** `done` false while dragging: show it, save later. */
    update: (patch: Partial<Theme>, done: boolean) => void;
    /** Dark or Light, the colours made again around the accent. */
    setMode: (mode: string) => void;
    /** Make every colour from one. */
    fromColor: (anchor: HTMLElement) => void;
    contrast: (fg: string, bg: string) => number;
    splitTint: (value: string) => { color: string; strength: number };
    joinTint: (color: string, strength: number) => string;
    /** This theme's CSS. */
    editCss: () => void;
    /** The whole theme as JSON. */
    editJson: () => void;
    /** Duplicate, Export, Delete. */
    menu: (anchor: HTMLElement) => void;
    /** To Appearance. */
    back: () => void;
}): PageSpec {
    return {
        title: 'Edit theme',
        long: 'Appearance',
        icon: 'palette',
        render: body => {
            const theme = actions.theme();
            if (!theme) {
                body.append(emptyState({ icon: 'palette', text: 'None of your themes is in use. Pick one in Appearance, or make one.', action: { label: 'Appearance', onClick: actions.back } }));
                return;
            }

            // Name and mode.
            const name = h('input', { type: 'text', class: 'pt-text-field', 'aria-label': 'Theme name', maxlength: '40', spellcheck: 'false' });
            name.value = theme.name;
            name.addEventListener('change', () => actions.update({ name: name.value }, true));
            body.append(h('section', { class: 'pt-list-section' }, [
                h('div', { class: 'pt-list-header', text: 'Name' }),
                h('div', { class: 'pt-theme-name-row' }, [
                    name,
                    h('button', { type: 'button', class: 'pt-icon-button pt-focus pt-press', 'aria-label': 'More actions', title: 'More actions', onclick: event => actions.menu(event.currentTarget as HTMLElement) }, [svgIcon('ellipsis', 'pt-icon-button-icon')]),
                ]),
            ]));
            body.append(h('section', { class: 'pt-list-section pt-choice-setting' }, [
                h('div', { class: 'pt-list-header', text: 'Mode' }),
                segments({ label: 'Mode', options: [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }], value: theme.mode, onChange: actions.setMode }),
                h('p', { class: 'pt-choice-note', text: 'Switching makes the colours again around your accent.' }),
            ]));
            body.append(listGroup({ rows: [
                listRow({ title: 'Make from one colour', subtitle: 'Every colour made from one, checked so text reads', icon: 'droplet', onClick: event => actions.fromColor(event.currentTarget) }),
            ] }));

            // Colours.
            const checks = new Map<string, HTMLSpanElement>();
            const refreshChecks = () => {
                const now = actions.theme();
                if (!now) return;
                for (const [key, pill] of checks) {
                    const [fg, bg, min] = CHECKS[key];
                    const ratio = actions.contrast(now[fg] as string, now[bg] as string);
                    pill.textContent = `${ratio.toFixed(1)}:1`;
                    pill.classList.toggle('pt-contrast--low', ratio < min);
                    pill.title = ratio < min ? t('Hard to read: {ratio}:1. Aim for {min}:1 or more.', { ratio: ratio.toFixed(1), min }) : t('Reads well: {ratio}:1', { ratio: ratio.toFixed(1) });
                }
            };
            const colorRows = ROLES.map(([key, title, note]) => {
                const picker = h('input', { type: 'color', class: 'pt-color-input pt-focus', 'aria-label': title });
                const typed = h('input', { type: 'text', class: 'pt-text-field pt-hex-field', 'aria-label': t('{name} as hex', { name: t(title) }), maxlength: '7', spellcheck: 'false', autocomplete: 'off', dir: 'ltr' });
                picker.value = theme[key] as string;
                typed.value = theme[key] as string;
                picker.addEventListener('input', () => {
                    typed.value = picker.value;
                    actions.update({ [key]: picker.value }, false);
                });
                picker.addEventListener('change', () => {
                    actions.update({ [key]: picker.value }, true);
                    refreshChecks();
                });
                typed.addEventListener('change', () => {
                    const value = typedHex(typed.value);
                    typed.classList.toggle('pt-hex-field--bad', !value);
                    if (!value) return;
                    typed.value = value;
                    picker.value = value;
                    actions.update({ [key]: value }, true);
                    refreshChecks();
                });
                let pill: HTMLSpanElement | null = null;
                if (CHECKS[key]) {
                    pill = h('span', { class: 'pt-contrast' });
                    checks.set(key, pill);
                }
                return h('div', { class: 'pt-list-row pt-color-row', 'data-role': key }, [
                    h('span', { class: 'pt-list-row-text' }, [
                        h('span', { class: 'pt-list-row-title', text: title }),
                        h('span', { class: 'pt-list-row-subtitle', text: note }),
                    ]),
                    pill,
                    typed,
                    h('span', { class: 'pt-color-swatch' }, [picker]),
                ]);
            });
            body.append(listGroup({ header: 'Colours', rows: colorRows }));
            refreshChecks();

            // Message colours: a colour and how strongly it shows.
            const tintRows = TINTS.map(([key, title]) => {
                const { color, strength } = actions.splitTint(theme[key] as string);
                const picker = h('input', { type: 'color', class: 'pt-color-input pt-focus', 'aria-label': title });
                picker.value = color;
                const range = h('input', { type: 'range', class: 'pt-width-range pt-focus', min: '0', max: '60', step: '1', 'aria-label': t('{name}: strength', { name: t(title) }) });
                range.value = String(Math.min(60, strength));
                const shown = h('span', { class: 'pt-width-value', 'aria-hidden': 'true' });
                const show = () => {
                    range.style.setProperty('--pt-share', String(Number(range.value) / 60));
                    shown.textContent = `${range.value}%`;
                };
                show();
                const push = (done: boolean) => actions.update({ [key]: actions.joinTint(picker.value, Number(range.value)) }, done);
                picker.addEventListener('input', () => push(false));
                picker.addEventListener('change', () => push(true));
                range.addEventListener('input', () => { show(); push(false); });
                range.addEventListener('change', () => push(true));
                return h('div', { class: 'pt-list-row pt-color-row pt-tint-row', 'data-role': key }, [
                    h('span', { class: 'pt-list-row-text' }, [h('span', { class: 'pt-list-row-title', text: title })]),
                    h('span', { class: 'pt-color-swatch' }, [picker]),
                    h('div', { class: 'pt-width-row pt-tint-strength' }, [range, shown]),
                ]);
            });
            body.append(listGroup({ header: 'Messages', rows: tintRows }));

            // Code.
            const lines = theme.css ? theme.css.split('\n').length : 0;
            body.append(listGroup({
                header: 'For code',
                rows: [
                    listRow({ title: "This theme's CSS", subtitle: 'Style rules that travel with this theme and apply only while it is on', icon: 'brush', end: 'picker', value: lines ? t('{count} lines', { count: lines }) : t('None'), onClick: actions.editCss }),
                    listRow({ title: 'Edit as code', subtitle: 'The whole theme as JSON, to edit or paste', icon: 'braces', onClick: actions.editJson }),
                ],
            }));
        },
    };
}
