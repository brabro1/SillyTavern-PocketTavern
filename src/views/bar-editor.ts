// The bar theme editor (DESIGN.md → Bar themes → The editor): the one in use, live: its name, its picture and how it lies in the
// bars, and its colours, with how well words read on it.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { barPreview } from '../ui/bar-preview.ts';
import { emptyState } from '../ui/feedback.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import type { PageSpec } from '../shell/page.ts';
import type { Align, BarLayer, BarTheme } from '../themes/bars.ts';

type Role = 'color' | 'text' | 'icons' | 'accent';
const ROLES: [Role, string, string][] = [
    ['color', 'Bar', 'Under the picture, and over it as strongly as you like'],
    ['text', 'Text', 'Titles and the names of places'],
    ['icons', 'Icons', 'Icons and quiet words'],
    ['accent', 'Highlight', 'The place you are on'],
];
const LIES = [{ value: 'fill', label: 'Fill' }, { value: 'repeat', label: 'Repeat' }, { value: 'once', label: 'Once' }];
const LIE_NOTES: Record<string, string> = {
    fill: 'As large as the window, so one picture runs through every bar.',
    repeat: 'Small, side by side, like tiles.',
    once: 'One time, at its own size.',
};
const SIDES = [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Middle' }, { value: 'right', label: 'Right' }];
const lieOf = (layer: BarLayer) => (layer.fill ? 'fill' : layer.tile === 'none' ? 'once' : 'repeat');

/** A slider with its value, live while it is dragged. */
function slider({ title, note, value, min, max, onChange }: { title: string; note?: string; value: number; min: number; max: number; onChange: (value: number, done: boolean) => void }) {
    const input = h('input', { type: 'range', class: 'pt-width-range pt-focus', min, max, step: 1, 'aria-label': title });
    input.value = String(value);
    const shown = h('span', { class: 'pt-width-value', 'aria-hidden': 'true' });
    const show = () => {
        input.style.setProperty('--pt-share', String((Number(input.value) - min) / (max - min)));
        shown.textContent = `${input.value}%`;
    };
    show();
    input.addEventListener('input', () => { show(); onChange(Number(input.value), false); });
    input.addEventListener('change', () => onChange(Number(input.value), true));
    return h('section', { class: 'pt-list-section pt-choice-setting' }, [
        h('div', { class: 'pt-list-header', text: title }),
        h('div', { class: 'pt-width-row' }, [input, shown]),
        note ? h('p', { class: 'pt-choice-note', text: note }) : null,
    ]);
}

export function barEditorPage(actions: {
    theme: () => BarTheme | null;
    /** `done` false while dragging: show it, save later. */
    update: (patch: Partial<BarTheme>, done: boolean) => void;
    choosePicture: () => void;
    removePictures: () => void;
    /** The colours made again from the picture. */
    fromPicture: () => void;
    /** How well the text reads on the worst of the picture, once its pictures are read. */
    contrast: () => Promise<number>;
    /** Draws the page again (another way to lie has other sliders). */
    redraw: () => void;
    menu: (anchor: HTMLElement) => void;
    back: () => void;
}): PageSpec {
    return {
        title: 'Edit bar theme',
        long: 'Bar themes',
        icon: 'panel-left',
        render: body => {
            const theme = actions.theme();
            if (!theme) {
                body.append(emptyState({ icon: 'panel-left', text: 'None of your bar themes is in use. Pick one, or make one.', action: { label: 'Bar themes', onClick: actions.back } }));
                return;
            }
            const name = h('input', { type: 'text', class: 'pt-text-field', 'aria-label': 'Theme name', maxlength: '60', spellcheck: 'false' });
            name.value = theme.name;
            name.addEventListener('change', () => actions.update({ name: name.value }, true));
            body.append(h('section', { class: 'pt-list-section' }, [
                h('div', { class: 'pt-list-header', text: 'Name' }),
                h('div', { class: 'pt-theme-name-row' }, [name, h('button', { type: 'button', class: 'pt-icon-button pt-focus pt-press', 'aria-label': 'More actions', title: 'More actions', onclick: event => actions.menu(event.currentTarget as HTMLElement) }, [svgIcon('ellipsis', 'pt-icon-button-icon')])]),
                theme.author ? h('p', { class: 'pt-choice-note' }, [
                    h('span', { raw: [t('by {name}', { name: theme.author }), theme.license].filter(Boolean).join(' · ') }),
                    ...(theme.link ? [h('span', { raw: ' · ' }), h('a', { href: theme.link, target: '_blank', rel: 'noopener noreferrer', text: "Its page on Mozilla's site" })] : []),
                ]) : null,
            ]));

            // The picture.
            const [layer] = theme.layers;
            const several = theme.layers.length > 1;
            const preview = h('div', { class: 'pt-bar-now' });
            const drawPreview = () => preview.replaceChildren(barPreview(actions.theme()));
            drawPreview();
            body.append(h('section', { class: 'pt-list-section' }, [
                h('div', { class: 'pt-list-header', text: 'Picture' }),
                preview,
                listGroup({ rows: [
                    listRow({ title: layer ? 'Another picture' : 'Choose a picture', subtitle: 'From your device; moving ones work too', icon: 'image', onClick: actions.choosePicture }),
                    layer ? listRow({ title: 'Colours from the picture', subtitle: 'Made again to go with it, so words read', icon: 'droplet', onClick: actions.fromPicture }) : null,
                    layer ? listRow({ title: several ? 'Remove the pictures' : 'Remove the picture', subtitle: 'Only the colours stay', icon: 'x', onClick: actions.removePictures }) : null,
                ] }),
                several ? h('p', { class: 'pt-choice-note', text: 'This theme is made of several pictures, each in its own place.' }) : null,
            ]));
            const change = (patch: Partial<BarTheme>, done: boolean) => {
                actions.update(patch, done);
                drawPreview();
                if (done) check();
            };
            const lay = (patch: Partial<BarLayer>, done = true) => { const now = actions.theme()?.layers[0]; if (now) change({ layers: [{ ...now, ...patch }] }, done); };
            if (layer && !several) {
                body.append(h('section', { class: 'pt-list-section pt-choice-setting' }, [
                    h('div', { class: 'pt-list-header', text: 'How it lies' }),
                    segments({ label: 'How it lies', options: LIES, value: lieOf(layer), onChange: value => { lay({ fill: value === 'fill', tile: value === 'repeat' ? 'both' : 'none' }); actions.redraw(); } }),
                    h('p', { class: 'pt-choice-note', text: LIE_NOTES[lieOf(layer)] }),
                ]));
                body.append(h('section', { class: 'pt-list-section pt-choice-setting' }, [
                    h('div', { class: 'pt-list-header', text: 'Side' }),
                    segments({ label: 'Side', options: SIDES, value: layer.align, onChange: value => lay({ align: value as Align }) }),
                ]));
                if (!layer.fill) body.append(slider({ title: 'Size', value: Math.round(layer.scale * 100), min: 10, max: 300, onChange: (value, done) => lay({ scale: value / 100 }, done) }));
                body.append(slider({ title: 'Up and down', note: 'Which part of the picture the top bar shows.', value: layer.y, min: 0, max: 100, onChange: (value, done) => lay({ y: value }, done) }));
            }
            if (layer || theme.shade) body.append(slider({ title: 'Colour over the picture', note: 'More of it makes words easier to read, less shows more of the picture.', value: Math.round(theme.veil * 100), min: 0, max: 90, onChange: (value, done) => change({ veil: value / 100 }, done) }));

            // Colours.
            const pill = h('span', { class: 'pt-contrast', hidden: true });
            const check = () => void actions.contrast().then(ratio => {
                if (!pill.isConnected) return;
                pill.hidden = false;
                pill.textContent = `${ratio.toFixed(1)}:1`;
                pill.classList.toggle('pt-contrast--low', ratio < 4.5);
                pill.title = ratio < 4.5 ? t('Hard to read: {ratio}:1. Aim for {min}:1 or more.', { ratio: ratio.toFixed(1), min: 4.5 }) : t('Reads well: {ratio}:1', { ratio: ratio.toFixed(1) });
            });
            body.append(listGroup({ header: 'Colours', rows: ROLES.map(([key, title, note]) => {
                const picker = h('input', { type: 'color', class: 'pt-color-input pt-focus', 'aria-label': title });
                picker.value = theme[key];
                picker.addEventListener('input', () => change({ [key]: picker.value }, false));
                picker.addEventListener('change', () => change({ [key]: picker.value }, true));
                return h('div', { class: 'pt-list-row pt-color-row', 'data-role': key }, [
                    h('span', { class: 'pt-list-row-text' }, [h('span', { class: 'pt-list-row-title', text: title }), h('span', { class: 'pt-list-row-subtitle', text: note })]),
                    key === 'text' ? pill : null,
                    h('span', { class: 'pt-color-swatch' }, [picker]),
                ]);
            }) }));
            check();
        },
    };
}
