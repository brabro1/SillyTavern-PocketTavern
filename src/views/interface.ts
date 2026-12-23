// Settings → Interface (DESIGN.md → Settings inventory → Interface): everything around the chat. The layout and
// density, the shape and depth of surfaces, the interface font and icons, the tab bar and the animations. Every value
// is read and saved through the shell's actions (src/core/own-pages.ts).
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { filterField } from '../ui/filter.ts';
import { listGroup, listRow, offers } from '../ui/list.ts';
import { choiceSetting, rangeSetting } from '../ui/segments.ts';
import type { Choices } from '../ui/list.ts';
import type { PageSpec } from '../shell/page.ts';

const LAYOUTS = [{ value: 'auto', label: 'Automatic' }, { value: 'phone', label: 'Phone' }, { value: 'desktop', label: 'Desktop' }];
const LAYOUT_NOTES: Record<string, string> = {
    auto: 'Phones get the phone layout; computers and tablets held sideways get the desktop layout.',
    phone: 'Always the phone layout, on any screen.',
    desktop: 'The desktop layout whenever the window is at least 768 pixels wide.',
};
const DENSITIES = [{ value: 'auto', label: 'Automatic' }, { value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }];
const DENSITY_NOTES: Record<string, string> = {
    auto: 'Compact on computers and small phones, comfortable on the rest.',
    comfortable: 'Roomy cards and bars.',
    compact: 'Slimmer bars and tighter cards, so more of the chat fits.',
};
const EDGES = [{ value: 'shadows', label: 'None' }, { value: 'lines', label: 'Lines' }];
const EDGE_NOTES: Record<string, string> = {
    shadows: 'Bars, fields and buttons stand apart by their colour, with no outlines.',
    lines: 'A thin line around bars, groups and fields.',
};
const DEPTHS = [{ value: 'flat', label: 'Flat' }, { value: 'soft', label: 'Soft' }, { value: 'deep', label: 'Deep' }];
const DEPTH_NOTES: Record<string, string> = {
    flat: 'No shadows: surfaces differ by colour only.',
    soft: 'A light shadow under buttons and what floats above the page.',
    deep: 'Stronger shadows under buttons, bars and fields.',
};
export const UI_FONTS = [
    { value: 'system', label: 'System', note: "Your device's own font." },
    { value: 'rounded', label: 'Rounded', note: 'Soft, rounded letters where the device has them.' },
    { value: 'serif', label: 'Serif', note: 'A book-like font for menus and buttons too.' },
    { value: 'mono', label: 'Mono', note: 'Every letter the same width.' },
    { value: 'custom', label: 'A font on this device', note: 'Type the name of a font installed here.' },
];
const TAB_LABELS = [{ value: 'always', label: 'Always' }, { value: 'selected', label: 'Selected' }, { value: 'never', label: 'Never' }];
const TAB_LABEL_NOTES: Record<string, string> = {
    always: 'Every tab shows its name under its icon.',
    selected: 'Only the open tab shows its name.',
    never: 'Icons only, for a slimmer bar.',
};
const MOTIONS = [{ value: 'full', label: 'Smooth' }, { value: 'light', label: 'Light' }, { value: 'off', label: 'Off' }];
const MOTION_NOTES: Record<string, string> = {
    full: 'Smooth: all animations',
    light: 'Light: quick fades only (faster)',
    off: 'Off: no animations (fastest)',
};

/**
 * @param actions supplied by the shell
 * @param actions.get a setting, with its default
 * @param actions.set saves and applies it
 * @param actions.desktop the desktop layout is on
 */
export function interfacePage(actions: { get: (key: string) => unknown; set: (key: string, value: unknown) => void; fonts: () => Choices; pick: (choices: Choices) => void; setFontName: (name: string) => void; desktop: () => boolean; openSillyTavernLook: () => void; }): PageSpec {
    return {
        title: 'Interface',
        long: 'Layout, shape, font and motion',
        icon: 'layout',
        render: (body: HTMLElement) => {
            body.append(filterField(body));

            body.append(choiceSetting({ title: 'Layout', options: LAYOUTS, value: (actions.get('layout') as string) || 'auto', note: value => LAYOUT_NOTES[value], onChange: value => actions.set('layout', value) }));
            body.append(choiceSetting({ title: 'Density', options: DENSITIES, value: (actions.get('uiSize') as string) || 'auto', note: value => DENSITY_NOTES[value], onChange: value => actions.set('uiSize', value) }));

            // Shape and depth.
            body.append(choiceSetting({ title: 'Edges', options: EDGES, value: actions.get('edges') as string, note: value => EDGE_NOTES[value], onChange: value => actions.set('edges', value) }));
            body.append(rangeSetting({ title: 'Corners', min: 4, max: 24, value: actions.get('corners') as number, unit: 'px', note: 'How round buttons, fields, pictures and sheets are.', onChange: value => actions.set('corners', value) }));
            body.append(choiceSetting({ title: 'Depth', options: DEPTHS, value: actions.get('depth') as string, note: value => DEPTH_NOTES[value], onChange: value => actions.set('depth', value) }));

            // Letters and icons.
            const font = UI_FONTS.find(item => item.value === actions.get('uiFont')) ?? UI_FONTS[0];
            const rows: HTMLElement[] = [offers(listRow({ title: 'Interface font', subtitle: font.note, icon: 'font', end: 'picker', value: t(font.label), onClick: () => actions.pick(actions.fonts()) }), actions.fonts)];
            if (font.value === 'custom') {
                const name = h('input', { type: 'text', class: 'pt-text-field pt-font-name', placeholder: 'e.g. Atkinson Hyperlegible', 'aria-label': 'Font name', spellcheck: 'false', autocomplete: 'off' });
                name.value = actions.get('uiFontName') as string;
                name.addEventListener('change', () => actions.setFontName(name.value));
                rows.push(h('div', { class: 'pt-list-row pt-list-row--field' }, [name]));
            }
            rows.push(listRow({ title: 'New icons', subtitle: 'Rounded line icons everywhere.', end: 'toggle', checked: !!actions.get('customIcons'), onToggle: on => actions.set('customIcons', on) }));
            body.append(listGroup({ rows }));

            // The tab bar (phones only) and motion.
            if (!actions.desktop()) body.append(choiceSetting({ title: 'Tab labels', options: TAB_LABELS, value: actions.get('tabLabels') as string, note: value => TAB_LABEL_NOTES[value], onChange: value => actions.set('tabLabels', value) }));
            body.append(choiceSetting({ title: 'Animations', options: MOTIONS, value: actions.get('motion') as string, note: value => MOTION_NOTES[value], onChange: value => actions.set('motion', value) }));

            body.append(listGroup({ rows: [
                listRow({ title: "SillyTavern's look", subtitle: 'Font scale and the rest of its Look settings', icon: 'monitor', onClick: actions.openSillyTavernLook }),
            ] }));
        },
    };
}
