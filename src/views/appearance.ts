// Settings → Appearance and Settings → Messages (DESIGN.md → Settings inventory). Appearance: the background, the
// accent, every theme (yours too) and your whole look as a file. Messages: how the chat looks. Every value is read and
// saved through the shell's actions; SillyTavern's own controls (chat width, backgrounds, avatar shape) through them too.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { ACCENT_PRESETS, THEMES } from '../themes/themes.ts';
import { filterField } from '../ui/filter.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { choiceSetting } from '../ui/segments.ts';
import type { PageSpec } from '../shell/page.ts';
import type { StTheme } from '../themes/st-themes.ts';
import type { Theme } from '../themes/themes.ts';
import type { Switch } from './pocket-tavern.ts';

const STYLES = [{ value: 'quiet', label: 'Quiet' }, { value: 'pictures', label: 'Picture first' }];
const STYLE_NOTES: Record<string, string> = {
    quiet: 'Plain and calm: words and rows, small pictures.',
    pictures: "Your characters' pictures come first: your last chat as a large card, bigger portraits, and their picture at the top of the chat.",
};
const LOOKS = [{ value: 'quiet', label: 'Quiet' }, { value: 'cards', label: 'Cards' }, { value: 'bubbles', label: 'Bubbles' }, { value: 'flat', label: 'Flat' }, { value: 'editorial', label: 'Editorial' }];
const LOOK_NOTES: Record<string, string> = {
    quiet: 'Replies are plain text on the page; your own messages sit in a bubble.',
    cards: 'Messages sit in separate rounded cards.',
    bubbles: 'Chat bubbles aligned left and right like a messaging app.',
    flat: 'Full-width messages separated by subtle dividers.',
    editorial: 'Book-style reading column with a quiet side accent.',
};
/** Moonlit Echoes' chat styles, by SillyTavern's Chat Style value. */
const MOONLIT_NOTES: Record<string, string> = {
    3: 'Their picture fades into the side of each message.',
    4: 'A wide picture behind the top of each message.',
    5: 'Calm cards with a small line of colour for who speaks.',
    6: 'A tall portrait beside every message.',
    7: 'Every paragraph is a bubble of its own.',
};
const TEXT_SIZES = [
    { value: 'xs', rawLabel: 'XS', ariaLabel: 'Extra small', title: 'Extra small' },
    { value: 'small', rawLabel: 'S', ariaLabel: 'Small', title: 'Small' },
    { value: 'normal', rawLabel: 'M', ariaLabel: 'Normal', title: 'Normal' },
    { value: 'large', rawLabel: 'L', ariaLabel: 'Large', title: 'Large' },
    { value: 'xl', rawLabel: 'XL', ariaLabel: 'Extra large', title: 'Extra large' },
];
const TEXT_SIZE_NOTES: Record<string, string> = {
    xs: 'Extra small message text.',
    small: 'Small message text.',
    normal: 'Default message text size.',
    large: 'Larger message text for easier reading.',
    xl: 'Largest message text size.',
};
const FONTS = [
    { value: 'system', label: 'System' },
    { value: 'serif', label: 'Serif' },
    { value: 'mono', label: 'Mono' },
    { value: 'st', label: "SillyTavern's" },
];
const FONT_NOTES: Record<string, string> = {
    system: "Your device's own system font, crisp at every size.",
    serif: 'Book-style serif for long-form roleplay and reading.',
    mono: 'Clean monospace for technical or terminal-style chats.',
    st: "SillyTavern's font, as set in its settings.",
};
/** SillyTavern's own avatar styles, by their value in its setting. */
const SHAPES = [{ value: '0', label: 'Circle' }, { value: '2', label: 'Square' }, { value: '3', label: 'Rounded' }, { value: '1', label: 'Rectangle' }];
const BOXES = [{ value: 'floating', label: 'Floating' }, { value: 'docked', label: 'Docked' }];
const BOX_NOTES: Record<string, string> = {
    floating: 'The message box floats over the chat.',
    docked: 'The message box sits flat along the bottom edge, like a messaging app.',
};
const SHOW = [{ value: 'show', label: 'Show' }, { value: 'hide', label: 'Hide' }];
const SIZES = [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }];
const SPACINGS = [{ value: 'tight', label: 'Tight' }, { value: 'normal', label: 'Normal' }, { value: 'roomy', label: 'Roomy' }];

/** The colours a theme card previews. */
type ThemeColors = { bg: string; raised: string; text: string; accent: string; user: string; backdrop: string };

function previewColors(theme: ThemeColors): ThemeColors {
    return { bg: theme.bg, raised: theme.raised, text: theme.text, accent: theme.accent, user: theme.user, backdrop: theme.backdrop };
}

/**
 * One theme as a small preview of the app in its colours.
 * @param options.name Pocket Tavern's own name, or a SillyTavern theme's
 */
function themeCard({ id, colors, name, note, selected, onPick }: { id: string; colors: ThemeColors; name: { text?: string; raw?: string; }; note: string; selected: boolean; onPick: (button: HTMLElement) => void; }) {
    const preview = h('span', { class: 'pt-theme-preview', 'aria-hidden': 'true' }, [
        h('span', { class: 'pt-tp-bar' }, [h('span', { class: 'pt-tp-dot' }), h('span', { class: 'pt-tp-line' })]),
        h('span', { class: 'pt-tp-msg pt-tp-bot' }),
        h('span', { class: 'pt-tp-msg pt-tp-user' }),
        h('span', { class: 'pt-tp-tabs' }, [h('span', { class: 'pt-tp-pill' })]),
    ]);
    for (const [key, value] of Object.entries(colors)) preview.style.setProperty(`--p-${key}`, value);
    return h('button', {
        type: 'button',
        class: `pt-theme-card pt-focus ${selected ? 'pt-theme-on' : ''}`,
        'aria-pressed': String(selected),
        'data-theme': id,
        onclick: event => onPick(event.currentTarget as HTMLElement),
    }, [
        preview,
        h('span', { class: 'pt-theme-name' }, [
            h('span', name.raw !== undefined ? { raw: name.raw } : { text: name.text }),
            selected ? svgIcon('check', 'pt-theme-check') : null,
        ]),
        h('span', { class: 'pt-theme-note', text: note }),
    ]);
}

/** What the Appearance and Messages pages read and do; supplied by the shell. */
type AppearanceActions = {
    /** A Pocket Tavern setting. */
    get: (key: string) => unknown;
    /** Saves and applies it. */
    set: (key: string, value: unknown, origin?: Element | null) => void;
    /** The theme in use ('st' for "Your theme", 'st:<name>' for a SillyTavern theme). */
    theme: () => string;
    /** SillyTavern's own colours, for "Your theme". */
    yourColors: () => ThemeColors;
    /** SillyTavern's themes made to fit; null while loading. */
    stThemes: () => { id: string; theme: Theme; raw: StTheme }[] | null;
    loadStThemes: () => Promise<unknown>;
    pickTheme: (id: string, raw: StTheme | null, origin: HTMLElement) => void;
    /** Null when SillyTavern has no import. */
    importTheme: ((done: () => void) => void) | null;
    /** `look` is '' while SillyTavern's own Chat Style draws the messages. */
    chatLook: () => { look: string; stStyle: string };
    pickChatLook: (look: string) => void;
    /** Moonlit Echoes, when it is installed and on: its chat styles, the one in use (or ''), its colour and its preset. */
    moonlit: () => { styles: { value: string; rawLabel: string }[]; style: string; color: string; preset: string } | null;
    pickMoonlitStyle: (value: string) => void;
    pickMoonlitPreset: () => void;
    /** Its settings; with a chat style, at the options of that style. */
    openMoonlit: (style?: string) => void;
    /** The desktop layout is on. */
    desktop: () => boolean;
    /** SillyTavern's Chat width. */
    chatWidth: () => { min: number; max: number; value: number } | null;
    setChatWidth: (value: number) => void;
    /** SillyTavern's avatar style ('0'–'3'), or '' when it has none. */
    avatarShape: () => string;
    /** Sets SillyTavern's own avatar style. */
    setAvatarShape: (value: string) => void;
    openBackgrounds: () => void;
    /** The name of the bar theme in use, or ''. */
    barsName: () => string;
    openBars: () => void;
    /** Your themes. */
    yourThemes: () => Theme[];
    /** The name of your theme in use, or '' when the theme in use is not yours. */
    editableTheme: () => string;
    /** Opens the theme editor on the theme in use. */
    editTheme: () => void;
    newTheme: (anchor: HTMLElement) => void;
    /** A theme or a look file, from a file or pasted text. */
    importLook: (anchor: HTMLElement) => void;
    exportLook: () => void;
    resetLook: () => void;
    /** The switches about how messages look. */
    messageSwitches: () => Switch[];
    setSwitch: (item: Switch, on: boolean) => void;
};

/** Settings → Appearance. */
export function appearancePage(actions: AppearanceActions): PageSpec {
    return {
        title: 'Appearance',
        long: 'Themes and chat background',
        icon: 'palette',
        render: body => {
            const current = actions.theme();

            // The style first: it changes every page.
            body.append(choiceSetting({ title: 'Style', options: STYLES, value: actions.get('uiStyle') as string, note: value => STYLE_NOTES[value], onChange: value => actions.set('uiStyle', value) }));

            // The chat background: the thing people change most here.
            body.append(listGroup({ rows: [
                listRow({ title: 'Chat background', subtitle: 'Pictures behind the chat', icon: 'image', onClick: actions.openBackgrounds }),
                listRow({ title: 'Theme background', subtitle: "Use the theme's backdrop instead of your chat background.", end: 'toggle', checked: !!actions.get('themeBackdrop'), onToggle: on => actions.set('themeBackdrop', on) }),
                listRow({ title: 'Show on the main screen', subtitle: 'Your chat background behind Chats too, while no chat is open.', end: 'toggle', checked: !!actions.get('bgOnHome'), onToggle: on => actions.set('bgOnHome', on) }),
            ] }));
            body.append(bgDimSetting(Number(actions.get('bgDim')) || 0, value => actions.set('bgDim', value)));
            body.append(listGroup({ rows: [
                listRow({ title: 'Bar themes', subtitle: 'A picture or colours for the menu and the top bar', icon: 'panel-left', end: 'picker', value: actions.barsName() || t('None'), onClick: actions.openBars }),
            ] }));

            // Accent colour override + adaptive character accent.
            const chosenAccent = (actions.get('accentColor') as string) || '';
            const moonlit = actions.moonlit();
            const accents = [...ACCENT_PRESETS, ...(moonlit?.color ? [{ id: 'moonlit', name: 'Moonlit Echoes', color: moonlit.color }] : [])];
            const swatches = h('div', { class: 'pt-accent-swatches', role: 'radiogroup', 'aria-label': t('Accent colour') }, [
                h('button', {
                    type: 'button',
                    class: `pt-swatch pt-swatch--default pt-focus pt-press ${!chosenAccent ? 'pt-swatch--on' : ''}`,
                    role: 'radio',
                    'aria-checked': String(!chosenAccent),
                    'aria-label': 'Theme default',
                    title: 'Theme default',
                    onclick: () => actions.set('accentColor', ''),
                }, [!chosenAccent ? svgIcon('check', 'pt-swatch-check') : null]),
                ...accents.map(preset => {
                    const on = chosenAccent === preset.id;
                    const btn = h('button', {
                        type: 'button',
                        class: `pt-swatch pt-focus pt-press ${on ? 'pt-swatch--on' : ''}`,
                        role: 'radio',
                        'aria-checked': String(on),
                        'aria-label': preset.name,
                        title: preset.name,
                        'data-accent': preset.id,
                        onclick: () => actions.set('accentColor', preset.id),
                    }, [on ? svgIcon('check', 'pt-swatch-check') : null]);
                    btn.style.setProperty('--pt-swatch', preset.color);
                    return btn;
                }),
            ]);
            body.append(h('section', { class: 'pt-list-section' }, [
                h('div', { class: 'pt-list-header', text: 'Accent colour' }),
                swatches,
                h('p', { class: 'pt-choice-note', text: 'Pick a highlight colour for buttons, links and active controls.' }),
                listGroup({ rows: [
                    listRow({ title: 'Match character colour', subtitle: "Tint the chat accent from the active character's portrait.", end: 'toggle', checked: !!actions.get('adaptiveAccent'), onToggle: on => actions.set('adaptiveAccent', on) }),
                ] }),
            ]));

            // Themes: Pocket Tavern's own, then SillyTavern's made to fit.
            const own = h('div', { class: 'pt-themes' }, THEMES.map(theme => themeCard({
                id: theme.id, colors: previewColors(theme), name: { text: theme.name }, note: theme.note,
                selected: current === theme.id, onPick: button => actions.pickTheme(theme.id, null, button),
            })));
            const fromSt = h('div', { class: 'pt-themes pt-themes-st' });
            const stNote = h('p', { class: 'pt-choice-note' });
            const drawSt = () => {
                const list = actions.stThemes();
                fromSt.replaceChildren(
                    themeCard({ id: 'st', colors: actions.yourColors(), name: { text: 'Your theme' }, note: 'Your SillyTavern colors', selected: current === 'st', onPick: button => actions.pickTheme('st', null, button) }),
                    ...(list ?? []).map(item => themeCard({
                        id: item.id, colors: previewColors(item.theme), name: { raw: item.theme.name }, note: item.theme.note ?? '',
                        selected: current === item.id, onPick: button => actions.pickTheme(item.id, item.raw, button),
                    })),
                );
                stNote.textContent = t(list ? "Your SillyTavern themes with Pocket Tavern's look. \"Your theme\" keeps SillyTavern's colors exactly as they are." : 'Loading your SillyTavern themes…');
            };
            drawSt();
            if (!actions.stThemes()) actions.loadStThemes().then(() => { if (fromSt.isConnected) drawSt(); });
            // Your themes first: picked like the others, and made, edited and brought in here.
            const yours = actions.yourThemes();
            const editable = actions.editableTheme();
            const yourRows: (HTMLButtonElement | HTMLDivElement)[] = [];
            if (editable) yourRows.push(listRow({ rawTitle: t('Edit {name}', { name: editable }), subtitle: 'Every colour, live, and its own CSS', icon: 'pencil', onClick: actions.editTheme }));
            yourRows.push(
                listRow({ title: 'New theme', subtitle: 'From the theme in use, a built-in one, or one colour', icon: 'plus', onClick: event => actions.newTheme(event.currentTarget) }),
                listRow({ title: 'Import', subtitle: 'A theme or a look file, or pasted text', icon: 'file-import', onClick: event => actions.importLook(event.currentTarget) }),
            );
            body.append(h('section', { class: 'pt-list-section' }, [
                h('div', { class: 'pt-list-header', text: 'Your themes' }),
                yours.length ? h('div', { class: 'pt-themes' }, yours.map(theme => themeCard({
                    id: theme.id, colors: previewColors(theme), name: { raw: theme.name }, note: theme.mode === 'light' ? 'Light' : 'Dark',
                    selected: current === theme.id, onPick: button => actions.pickTheme(theme.id, null, button),
                }))) : h('p', { class: 'pt-choice-note', text: 'Make a theme of your own: start from the one you like and change any colour.' }),
                listGroup({ rows: yourRows }),
            ]));
            body.append(h('section', { class: 'pt-list-section' }, [h('div', { class: 'pt-list-header', text: 'Pocket Tavern themes' }), own]));
            body.append(h('section', { class: 'pt-list-section' }, [h('div', { class: 'pt-list-header', text: 'From SillyTavern' }), fromSt, stNote]));
            if (actions.importTheme) body.append(listGroup({ rows: [listRow({ title: 'Import a SillyTavern theme', subtitle: 'A theme file (.json) from SillyTavern', icon: 'file-up', onClick: () => actions.importTheme!(() => { if (fromSt.isConnected) drawSt(); }) })] }));

            if (moonlit) {
                body.append(listGroup({
                    rawHeader: 'Moonlit Echoes',
                    rows: [
                        listRow({ title: 'Preset', subtitle: 'Its colours, sizes and effects together', icon: 'palette', end: 'picker', value: moonlit.preset, onClick: actions.pickMoonlitPreset }),
                        listRow({ title: 'Its settings', subtitle: 'Colours, text, pictures and effects in the chat', icon: 'sliders', onClick: () => actions.openMoonlit() }),
                    ],
                }));
            }

            // Your whole look, as one file.
            body.append(listGroup({
                header: 'Your whole look',
                rows: [
                    listRow({ title: 'Export everything', subtitle: 'Your themes, bar themes and CSS, and the Messages and Interface choices, as one file', icon: 'file-export', onClick: actions.exportLook }),
                    listRow({ title: 'Reset look', subtitle: 'The Messages and Interface choices back to their defaults. Your themes and CSS stay.', icon: 'reset', onClick: actions.resetLook }),
                ],
            }));
        },
    };
}

/**
 * Messages (Settings → Messages): how the chat looks, so none of it is set in two places (DESIGN.md → Settings).
 * Takes the same actions as appearancePage.
 */
export function messagesPage(actions: AppearanceActions): PageSpec {
    return {
        title: 'Messages',
        long: 'How the chat looks',
        icon: 'message-text',
        render: (body: HTMLElement) => {
            body.append(filterField(body));

            const look = actions.chatLook();
            const moonlit = actions.moonlit();
            const theirs = moonlit?.style ?? '';
            body.append(choiceSetting({
                title: 'Chat look',
                options: LOOKS,
                value: look.look,
                note: value => LOOK_NOTES[value] ?? (theirs ? "Moonlit Echoes draws the messages. Pick a look here to use Pocket Tavern's instead." : "SillyTavern's own chat style is on, so it draws the messages. Pick a look here to use Pocket Tavern's instead."),
                onChange: actions.pickChatLook,
            }));
            if (moonlit?.styles.length) {
                body.append(choiceSetting({ title: 'Chat looks from Moonlit Echoes', options: moonlit.styles, value: theirs, note: value => MOONLIT_NOTES[value] ?? 'More ways to show the chat, from your Moonlit Echoes extension.', onChange: actions.pickMoonlitStyle }));
                const name = moonlit.styles.find(style => style.value === theirs)?.rawLabel;
                if (name) body.append(listGroup({ rows: [listRow({ rawTitle: t('Options for {style}', { style: name }), subtitle: 'Pictures, text and spacing, in Moonlit Echoes', icon: 'sliders', onClick: () => actions.openMoonlit(theirs) })] }));
            }
            body.append(choiceSetting({ title: 'Text size', options: TEXT_SIZES, value: actions.get('textSize') as string, note: value => TEXT_SIZE_NOTES[value] ?? TEXT_SIZE_NOTES.normal, onChange: value => actions.set('textSize', value) }));
            const currentFont = (actions.get('readingFont') as string) || (actions.get('modernFont') === false ? 'st' : 'system');
            body.append(choiceSetting({ title: 'Reading font', options: FONTS, value: currentFont, note: value => FONT_NOTES[value] ?? FONT_NOTES.system, onChange: value => actions.set('readingFont', value) }));
            const width = actions.desktop() ? actions.chatWidth() : null;
            if (width) body.append(chatWidthSetting(width, actions.setChatWidth));

            // Pictures and names. Only Pocket Tavern's own looks can leave pictures out, size them and space the messages.
            const own = !!look.look;
            if (own) body.append(choiceSetting({ title: 'Avatars', options: SHOW, value: actions.get('chatAvatars') as string, note: 'The picture beside each message.', onChange: value => actions.set('chatAvatars', value) }));
            if (!own || actions.get('chatAvatars') === 'show') {
                const shape = actions.avatarShape();
                if (shape) body.append(choiceSetting({ title: 'Avatar shape', options: SHAPES, value: shape, note: 'Pictures in the chat, Chats and character pages.', onChange: actions.setAvatarShape }));
                if (own) body.append(choiceSetting({ title: 'Avatar size', options: SIZES, value: actions.get('avatarSize') as string, note: 'Medium follows the chat look and density.', onChange: value => actions.set('avatarSize', value) }));
            }
            const switchRow = (item: Switch) => listRow({ title: item.label, subtitle: item.hint, end: 'toggle', checked: !!actions.get(item.key), onToggle: on => actions.setSwitch(item, on) });
            const switches = actions.messageSwitches();
            body.append(listGroup({ header: 'Names and details', rows: [
                listRow({ title: 'Names on messages', subtitle: 'Who wrote each message, beside the picture. The time stays.', end: 'toggle', checked: !!actions.get('chatNames'), onToggle: on => actions.set('chatNames', on) }),
                ...switches.map(switchRow),
            ] }));
            if (own) body.append(choiceSetting({ title: 'Message spacing', options: SPACINGS, value: actions.get('msgSpacing') as string, note: 'The room between messages.', onChange: value => actions.set('msgSpacing', value) }));
            body.append(choiceSetting({ title: 'Message box', options: BOXES, value: actions.get('composerStyle') as string, note: value => BOX_NOTES[value], onChange: value => actions.set('composerStyle', value) }));
        },
    };
}

/** SillyTavern's Chat width slider as a setting; it applies and saves as you drag. */
function chatWidthSetting({ min, max, value }: { min: number; max: number; value: number }, onChange: (value: number) => void) {
    const shown = h('span', { class: 'pt-width-value', 'aria-hidden': 'true' });
    const input = h('input', { type: 'range', class: 'pt-width-range pt-focus', min: String(min), max: String(max), step: '1', 'aria-label': 'Chat width' });
    input.value = String(value);
    const show = () => {
        input.style.setProperty('--pt-share', String(max > min ? (Number(input.value) - min) / (max - min) : 0));
        shown.textContent = `${input.value}%`;
    };
    show();
    input.addEventListener('input', () => {
        show();
        onChange(Number(input.value));
    });
    return h('section', { class: 'pt-list-section pt-choice-setting' }, [
        h('div', { class: 'pt-list-header', text: 'Chat width' }),
        h('div', { class: 'pt-width-row' }, [input, shown]),
        h('p', { class: 'pt-choice-note', text: "How much of a wide screen the chat uses. The same as Chat width in SillyTavern's settings." }),
    ]);
}

/** Dimmer slider over chat background images (0-80%), applied live when a chat background shows. */
function bgDimSetting(value: number, onChange: (value: number) => void) {
    const shown = h('span', { class: 'pt-width-value', 'aria-hidden': 'true' });
    const input = h('input', { type: 'range', class: 'pt-width-range pt-focus', min: '0', max: '80', step: '5', 'aria-label': 'Background dim' });
    input.value = String(value);
    const show = () => {
        input.style.setProperty('--pt-share', String(Number(input.value) / 80));
        shown.textContent = `${input.value}%`;
    };
    show();
    input.addEventListener('input', () => {
        show();
        onChange(Number(input.value));
    });
    return h('section', { class: 'pt-list-section pt-dim-setting' }, [
        h('div', { class: 'pt-list-header', text: 'Background dim' }),
        h('div', { class: 'pt-width-row' }, [input, shown]),
        h('p', { class: 'pt-choice-note', text: 'Darken a chat background image so messages stay easy to read.' }),
    ]);
}
