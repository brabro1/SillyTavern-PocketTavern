// Settings → Customize → Your CSS (DESIGN.md → Settings inventory → Customize → Advanced): your style rules in named
// pieces, each with a switch; examples to start from; the code editor (a full-height monospace box that applies as
// you type); and the design tokens, Pocket Tavern's CSS variables with their values.
import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { listGroup, listRow } from '../ui/list.js';
import { svgIcon } from '../ui/icons.js';
import { toggle } from '../ui/toggle.js';
import { filterField } from '../ui/filter.js';

/** Ready-made pieces to learn from: each is added (on) and opened, to change or delete. */
export const CSS_EXAMPLES = [
    {
        name: 'Names in the accent colour',
        note: "Each message's name in your accent",
        css: 'html.pt-chat #chat .mes .name_text {\n    color: var(--pt-accent);\n}\n',
    },
    {
        name: 'A side stripe on your messages',
        note: 'Your messages get an accent edge',
        css: 'html.pt-chat #chat .mes[is_user="true"] {\n    border-inline-start: 3px solid var(--pt-accent);\n}\n',
    },
    {
        name: 'Larger chat text',
        note: 'Message text 15% larger, everything else as it is',
        css: 'html.pt-chat #chat .mes_text {\n    font-size: calc(var(--pt-text-chat) * 1.15);\n}\n',
    },
    {
        name: 'Narration in the secondary colour',
        note: '*Actions* in a quieter colour than dialogue',
        css: 'html.pt-chat #chat .mes_text em {\n    color: var(--pt-text-secondary);\n}\n',
    },
    {
        name: 'Rounder message cards',
        note: 'Softer corners on messages only',
        css: 'html.pt-chat #chat .mes {\n    border-radius: 24px;\n}\n',
    },
];

/** The design tokens, by group, in the order of styles/tokens.css. */
export const TOKEN_GROUPS = [
    ['Colours', ['--pt-bg', '--pt-surface', '--pt-surface-elevated', '--pt-field', '--pt-text-primary', '--pt-text-secondary', '--pt-text-muted', '--pt-accent', '--pt-accent-soft', '--pt-on-accent', '--pt-danger', '--pt-warn', '--pt-ok', '--pt-info', '--pt-card-user', '--pt-card-bot', '--pt-backdrop', '--pt-line', '--pt-border', '--pt-divider']],
    ['Type', ['--pt-font-ui', '--pt-text-xs', '--pt-text-sm', '--pt-text-body', '--pt-text-md', '--pt-text-lg', '--pt-text-xl', '--pt-text-chat']],
    ['Shape and space', ['--pt-radius-sm', '--pt-radius', '--pt-radius-full', '--pt-space-1', '--pt-space-2', '--pt-space-3', '--pt-space-4', '--pt-space-6', '--pt-space-8']],
    ['Depth', ['--pt-shadow-card', '--pt-shadow-raise', '--pt-shadow-bar', '--pt-shadow-float', '--pt-shadow-field', '--pt-highlight']],
];

/**
 * Fills a sheet with the design tokens: each a row with its name and current value; tapping it hands
 * `var(--name)` to `onPick` (copy it, or put it in the editor).
 * @param {HTMLElement} body
 * @param {(name: string) => string} valueOf
 * @param {(text: string) => void} onPick
 */
export function fillTokens(body, valueOf, onPick) {
    for (const [title, names] of TOKEN_GROUPS) {
        const rows = names.map(name => {
            const value = valueOf(name);
            return h('button', { type: 'button', class: 'pt-menu-row pt-token-row', onclick: () => onPick(`var(${name})`) }, [
                /^(#|rgb|color|hsl)/.test(value) ? h('span', { class: 'pt-token-swatch', style: `--p-swatch: ${value}` }) : svgIcon('code', 'pt-menu-row-icon'),
                h('span', { class: 'pt-row-text' }, [h('code', { class: 'pt-token-name', raw: name, dir: 'ltr' }), h('small', { class: 'pt-token-value' }, [h('span', { raw: value || '—', dir: 'ltr' })])]),
            ]);
        });
        body.append(h('p', { class: 'pt-menu-heading', text: title }), h('div', { class: 'pt-menu-list' }, rows));
    }
}

/**
 * @param {object} actions supplied by src/core/customize-pages.js
 * @param {() => { id: string, name: string, on: boolean, css: string }[]} actions.snippets
 * @param {(id: string, on: boolean) => void} actions.setOn
 * @param {(id: string) => void} actions.edit
 * @param {(id: string, anchor: HTMLElement) => void} actions.menu Rename, Duplicate, Delete
 * @param {() => void} actions.add a new, empty piece
 * @param {(example: { name: string, css: string }) => void} actions.addExample
 * @param {() => void} actions.showTokens
 * @param {() => boolean} actions.stCssWithThemes SillyTavern's Custom CSS also applies with Pocket Tavern's themes
 * @param {(on: boolean) => void} actions.setStCssWithThemes
 * @param {() => void} actions.openStCss opens SillyTavern's Custom CSS section
 * @returns {import('../shell/page.js').PageSpec}
 */
export function userCssPage(actions) {
    return {
        title: 'Your CSS',
        long: 'Style rules for people who write code',
        icon: 'code',
        render: body => {
            const rows = actions.snippets().map(item => {
                const titleId = `pt-css-${item.id}`;
                const lines = item.css.trim() ? item.css.trim().split('\n').length : 0;
                return h('div', { class: 'pt-list-row pt-snippet-row' }, [
                    h('button', { type: 'button', class: 'pt-list-row-main pt-focus', onclick: () => actions.edit(item.id) }, [
                        svgIcon('code', 'pt-list-row-icon'),
                        h('span', { class: 'pt-list-row-text' }, [
                            h('span', { class: 'pt-list-row-title', id: titleId, raw: item.name || t('Untitled') }),
                            h('span', { class: 'pt-list-row-subtitle', text: lines ? t('{count} lines', { count: lines }) : t('Empty') }),
                        ]),
                    ]),
                    toggle({ checked: item.on, labelledBy: titleId, onChange: on => actions.setOn(item.id, on) }),
                    h('button', { type: 'button', class: 'pt-icon-button pt-focus pt-press', 'aria-label': 'More actions', title: 'More actions', onclick: event => actions.menu(item.id, event.currentTarget) }, [svgIcon('ellipsis', 'pt-icon-button-icon')]),
                ]);
            });
            body.append(filterField(body));
            body.append(listGroup({
                header: "Pocket Tavern's",
                rows: [...rows, listRow({ title: 'New CSS', subtitle: 'An empty piece to write in', icon: 'plus', onClick: actions.add })],
            }));
            body.append(h('p', { class: 'pt-choice-note', text: "Your rules load after Pocket Tavern's, only while it is on, so they can change anything. Use the design tokens to follow every theme." }));
            body.append(listGroup({
                header: 'Start from an example',
                rows: CSS_EXAMPLES.map(example => listRow({ title: example.name, subtitle: example.note, icon: 'learn', onClick: () => actions.addExample(example) })),
            }));
            body.append(listGroup({ rows: [
                listRow({ title: 'Design tokens', subtitle: "Pocket Tavern's colours, sizes and shadows as CSS variables. Tap one to copy it.", icon: 'variable', onClick: actions.showTokens }),
            ] }));

            // SillyTavern's own box: still there and still useful, so it is explained, not repeated.
            body.append(listGroup({
                header: "SillyTavern's Custom CSS",
                rows: [
                    listRow({ title: "Use it with Pocket Tavern's themes", subtitle: "Off: it is set aside while a Pocket Tavern theme is on, because SillyTavern themes write their own CSS there.", end: 'toggle', checked: actions.stCssWithThemes(), onToggle: on => actions.setStCssWithThemes(on) }),
                    listRow({ title: "Open SillyTavern's Custom CSS", subtitle: 'Its own box in its settings. It also works when Pocket Tavern is off.', icon: 'file-code', onClick: actions.openStCss }),
                ],
            }));
            body.append(h('p', { class: 'pt-choice-note', text: 'If your CSS ever hides the page, open SillyTavern with ?pt-safe at the end of its address: Pocket Tavern starts without your CSS.' }));
        },
    };
}

/**
 * The code editor: one big monospace box. CSS applies as you type; JSON (a theme) applies with Apply.
 * @param {object} actions
 * @param {() => ({ title: string, rawTitle?: string, kind: 'css' | 'json', text: string } | null)} actions.target what is being edited
 * @param {(text: string) => void} actions.input every change (CSS: applied and saved shortly after)
 * @param {(text: string) => string} actions.apply JSON: returns '' when applied, else what is wrong
 * @param {(anchor: HTMLElement, insert: (text: string) => void) => void} actions.tokens
 * @returns {import('../shell/page.js').PageSpec}
 */
export function codePage(actions) {
    return {
        title: 'Code',
        long: 'Your CSS',
        icon: 'code',
        render: body => {
            const target = actions.target();
            if (!target) return;
            const json = target.kind === 'json';
            const box = h('textarea', {
                class: 'pt-code-box pt-focus',
                spellcheck: 'false',
                autocapitalize: 'off',
                autocomplete: 'off',
                wrap: 'off',
                dir: 'ltr',
            });
            // Set directly: a name is user data and code is never translated (h() translates these attributes).
            box.setAttribute('aria-label', target.rawTitle ?? t(target.title));
            box.placeholder = json ? '{ "name": "…", "bg": "#101114" }' : 'html.pt-chat #chat .mes {\n    border-radius: 20px;\n}';
            box.value = target.text;
            const status = h('p', { class: 'pt-choice-note pt-code-status', 'aria-live': 'polite', text: json ? 'Change the JSON, then Apply.' : 'Applies as you type.' });
            const insert = text => {
                const start = box.selectionStart ?? box.value.length;
                const end = box.selectionEnd ?? start;
                box.setRangeText(text, start, end, 'end');
                box.focus();
                box.dispatchEvent(new Event('input'));
            };
            box.addEventListener('input', () => {
                if (!json) actions.input(box.value);
            });
            // Tab writes four spaces on a computer; Escape still leaves.
            box.addEventListener('keydown', event => {
                if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
                event.preventDefault();
                insert('    ');
            });
            const bar = h('div', { class: 'pt-code-bar' }, [
                h('button', { type: 'button', class: 'pt-button pt-button--secondary pt-focus pt-press', onclick: event => actions.tokens(event.currentTarget, insert) }, [svgIcon('variable', 'pt-button-icon'), h('span', { class: 'pt-button-label', text: 'Insert a token' })]),
                json ? h('button', {
                    type: 'button',
                    class: 'pt-button pt-button--primary pt-focus pt-press',
                    onclick: () => {
                        const problem = actions.apply(box.value);
                        status.textContent = problem || t('Applied.');
                        status.classList.toggle('pt-code-status--bad', !!problem);
                    },
                }, [svgIcon('check', 'pt-button-icon'), h('span', { class: 'pt-button-label', text: 'Apply' })]) : null,
            ]);
            body.append(h('section', { class: 'pt-list-section pt-code-section' }, [
                target.rawTitle !== undefined ? h('div', { class: 'pt-list-header', raw: target.rawTitle }) : h('div', { class: 'pt-list-header', text: target.title }),
                bar, box, status,
            ]));
        },
    };
}
