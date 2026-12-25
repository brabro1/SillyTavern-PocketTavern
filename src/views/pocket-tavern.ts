// Settings → Pocket Tavern (DESIGN.md → Settings inventory): where Pocket Tavern runs, "Use SillyTavern
// for now", and every behaviour switch, grouped. Switches are never removed (DESIGN.md → Decisions); each
// says in one line what it does. Values are read and saved through the shell's actions.
import { t } from '../core/i18n.ts';
import { filterField } from '../ui/filter.ts';
import { byHand, listGroup, listRow, offers } from '../ui/list.ts';
import type { Choices } from '../ui/list.ts';
import type { PageSpec } from '../shell/page.ts';

/**
 * Every behaviour switch, in the order shown. `only` limits a switch to where it means something:
 * `phone` (the phone layout), `vibrate` (a phone that can vibrate), `gg` (Guided Generations is
 * installed), `charPage` (while New character pages is on). `core` switches change how Pocket Tavern
 * is put together, so the whole state is applied again. `id` is its checkbox in the Extensions panel.
 */
/** One behaviour switch (see SWITCH_GROUPS). */
export type Switch = { key: string; id: string; label: string; hint: string; core?: boolean; only?: string };

export const SWITCH_GROUPS: { title: string; page?: string; switches: Switch[] }[] = [
    { title: 'Chat tools', switches: [
        { key: 'messageMenu', id: 'pt_msgmenu', label: 'Message menu', hint: 'Tap ⋯ on a message for a full list of actions with names.' },
        { key: 'longPress', id: 'pt_longpress', label: 'Long-press for message menu', hint: 'Hold a message for its menu. Turn off if you prefer long-press to select text.' },
        { key: 'dragSwipe', id: 'pt_dragswipe', label: 'Drag to swipe', hint: 'Drag the last reply left for another version, right for the previous one.' },
        { key: 'jumpButton', id: 'pt_jump', label: 'Jump to latest', hint: 'A button that takes you back to the newest message.' },
        { key: 'fastChat', id: 'pt_fastchat', label: 'Faster long chats', hint: 'Opens a chat with its newest messages first and draws the others as you scroll.' },
        { key: 'contextMeter', id: 'pt_meter', label: 'Context ring', hint: 'A ring in the message box shows how full the context is. Tap it for the details.' },
        { key: 'personaButton', id: 'pt_personabtn', label: 'Persona button in message box', hint: 'Shows your active persona in the message box for one-tap switching.' },
        { key: 'promptsButton', id: 'pt_promptsbtn', label: 'Prompts button in a chat', hint: "At the top of a chat: your preset's prompts, to turn on and off. They are also in +." },
        { key: 'saveDrafts', id: 'pt_drafts', label: 'Keep unsent messages', hint: 'What you type is kept for each chat, even if the browser reloads.' },
        { key: 'draftHelper', id: 'pt_draft', label: 'Draft helper', hint: 'Enhance my draft, Write for me and Continue my draft in +.' },
        { key: 'voiceInput', id: 'pt_voice', label: 'Voice input', hint: 'A microphone button in the message box for context-aware speech-to-text.' },
        { key: 'formatBar', id: 'pt_fmtbar', label: 'Formatting bar', hint: 'One-tap italic, quote, bold and OOC pills above the message box while typing.' },
        { key: 'sendEffect', id: 'pt_sendfx', label: 'Send animation', hint: 'The send button gives a short press when you send.' },
        { key: 'ggButton', id: 'pt_ggbutton', label: 'Guided Generations button', hint: 'Its row of buttons becomes one button next to Send, with every action named and explained. Off shows its own row again.', only: 'gg' },
        { key: 'storyPage', id: 'pt_story', label: 'Story', hint: "In a chat's ⋯: a recap, saved moments and a map of its paths." },
        { key: 'sceneView', id: 'pt_sceneview', label: 'Scene view', hint: "In a chat's ⋯: the story a few lines at a time, with the character on screen." },
        { key: 'memory', id: 'pt_memory', label: 'Memory', hint: 'In Story: what the AI must not forget, however long the chat gets.' },
        { key: 'rightNow', id: 'pt_rightnow', label: 'Right now', hint: 'Where everyone is and how they are, at the top of the chat.' },
        { key: 'nextHelp', id: 'pt_next', label: 'What happens next', hint: 'In +: ideas for what you do, or what the story does.' },
        { key: 'textThem', id: 'pt_texts', label: 'Texts', hint: "In a chat's ⋯: messages with the character on the phone, outside the scene." },
    ] },
    // Shown on Settings → Messages, with the other choices about how messages look.
    { title: 'Messages', page: 'messages', switches: [
        { key: 'foldLong', id: 'pt_foldlong', label: 'Fold long messages', hint: 'Very long older messages get a Show more button.' },
        { key: 'dayDividers', id: 'pt_daydiv', label: 'Day dividers', hint: 'Quiet date labels between messages from different days.' },
        { key: 'modelNames', id: 'pt_modelnames', label: 'Model on replies', hint: "Shows which model wrote each reply, beside the character's name." },
        { key: 'compactTimestamps', id: 'pt_shortts', label: 'Short timestamps', hint: "Shorten message dates (off shows SillyTavern's full timestamps)." },
    ] },
    { title: 'Characters and lorebooks', switches: [
        { key: 'charPage', id: 'pt_charpage', label: 'New character pages', hint: 'Big avatar, labeled tools and tabs on character cards and personas; a Filter sheet, favourites and a card menu on the list.' },
        { key: 'charPreview', id: 'pt_charpreview', label: 'Character preview', hint: 'Choosing a character shows its sheet first: Chat, New chat, Edit and its recent chats. Off opens the chat at once.', only: 'charPage' },
        { key: 'createHelp', id: 'pt_createhelp', label: 'Assistant', hint: 'Makes and improves characters, personas and lorebooks with you, and helps with your chats and the app.' },
        { key: 'quickPicks', id: 'pt_quickpicks', label: 'Quick picks in Chats', hint: "Most chatted cards at the top of Chats. Also follows SillyTavern's Characters Hotswap setting." },
        { key: 'recentTools', id: 'pt_recenttools', label: 'Chat list helpers', hint: 'Chat history grouped by date.' },
        { key: 'lorePages', id: 'pt_lorepages', label: 'Lorebook pages', hint: "A lorebook and its entries as pages of their own. Off opens SillyTavern's editor.", only: 'loreUi' },
        { key: 'loreCards', id: 'pt_lorecards', label: 'Lorebook entry cards', hint: "In SillyTavern's editor: entries as cards with keyword chips; an opened entry fills the page.", only: 'loreUi' },
        { key: 'lorebookPicker', id: 'pt_lorebook', label: 'Easy lorebook picker', hint: 'Searchable list for global, character, chat and persona lorebooks.', core: true },
        { key: 'wandShortcut', id: 'pt_wand', label: 'Lorebooks shortcut', hint: 'A Lorebooks item among the tools under +.', core: true },
    ] },
    { title: 'Pictures', switches: [
        { key: 'sharpPictures', id: 'pt_sharp', label: 'Sharp character pictures', hint: 'Shows the full-quality picture instead of the small thumbnail, sized for your screen.' },
        { key: 'animatedPictures', id: 'pt_gifs', label: 'Animated pictures', hint: 'Pick a GIF or animated WebP as a character picture and it moves everywhere.' },
        { key: 'imageViewer', id: 'pt_viewer', label: 'Picture viewer', hint: 'Tap an avatar in the chat to see it full screen. Pinch or double-tap to zoom.' },
    ] },
    { title: 'Navigation', switches: [
        { key: 'appShell', id: 'pt_shell', label: 'App navigation', hint: 'Top bar with the current character, and tabs at the bottom.', core: true },
        { key: 'extensionsTab', id: 'pt_exttab', label: 'Extensions button', hint: 'A dedicated Extensions button in the navigation bar for extension menus and settings.', core: true, only: 'phone' },
        { key: 'hideTabsInChat', id: 'pt_tucktabs', label: 'Hide tabs in a chat', hint: 'More room for the chat, and no tabs right under the message box. Tap the arrow in the message box to show them.', only: 'phone' },
        { key: 'backGesture', id: 'pt_back', label: 'Back gesture closes panels', hint: 'Android back closes the open page, popup or sheet first.', core: true },
        { key: 'touchSizing', id: 'pt_touch', label: 'Touch-friendly panels', hint: 'Bigger buttons and sliders, roomier settings, bottom-sheet menus.', core: true },
        { key: 'chatStyle', id: 'pt_chat', label: 'Modern chat look', hint: 'Message cards, bigger text and a rounded message box.', core: true },
        { key: 'sliderSteppers', id: 'pt_steppers', label: '− and + beside sliders', hint: "Buttons that move a slider's number one step. Typing the number is often quicker." },
        { key: 'longSelects', id: 'pt_long', label: 'Searchable long dropdowns (experimental)', hint: 'Use the same list for any dropdown with 14 or more choices.', core: true },
    ] },
    { title: 'Notifications and device', switches: [
        { key: 'niceToasts', id: 'pt_toasts', label: 'Nicer notifications', hint: 'Calm cards with a small coloured icon; swipe one sideways to dismiss it.' },
        { key: 'serverWatch', id: 'pt_server', label: 'Connection check', hint: 'Shows a banner when SillyTavern stops answering, for example when Termux was closed.' },
        { key: 'keepAwake', id: 'pt_awake', label: 'Keep screen on while replying', hint: 'The screen stays on until the reply is finished.' },
        { key: 'haptics', id: 'pt_haptics', label: 'Vibration', hint: 'A short buzz on send and tab taps (Android).', only: 'vibrate' },
    ] },
    { title: 'Updates', switches: [
        { key: 'autoReload', id: 'pt_autoreload', label: 'Reload after updates', hint: 'After Pocket Tavern updates, the page reloads by itself once nothing is in progress.' },
    ] },
];

/** What the assistant only shows: the page it is on would go with them. */
const BY_HAND = ['appShell', 'createHelp'];

/** Every switch, in order. */
export const SWITCHES = SWITCH_GROUPS.flatMap(group => group.switches);

const MODES = { auto: 'Automatic: phones and computers', phone: 'Phones only', never: 'Off on this device' };
/** The short name shown in the row. */
const MODE_NAMES: Record<string, string> = { auto: 'Automatic', phone: 'Phones only', never: 'Off' };

/** Where Pocket Tavern's Lorebook interface is used (issue #16). */
export const LOREBOOK_UI_MODES = {
    both: 'Phone and desktop',
    phone: 'Phone only',
    desktop: 'Desktop only',
    off: "Off (SillyTavern's own)",
};
const LOREBOOK_UI_NAMES: Record<string, string> = {
    both: 'Phone and desktop',
    phone: 'Phone only',
    desktop: 'Desktop only',
    off: 'Off',
};

/** Settings → Pocket Tavern; every action is supplied by the shell. */
export function pocketTavernPage(actions: {
    /** A switch's value. */
    get: (key: string) => boolean;
    /** Saves and applies a switch. */
    set: (item: Switch, on: boolean) => void;
    /** Whether an `only` condition holds here. */
    applies: (only: string) => boolean;
    /** 'auto' | 'phone' | 'never'. */
    mode: () => string;
    /** Opens the choices for "Use it on this device". */
    pickMode: () => void;
    /** 'both' | 'phone' | 'desktop' | 'off'. */
    lorebookUi: () => string;
    /** The choices for "Lorebook interface", and what opens them. */
    lorebookUis: () => Choices;
    pick: (choices: Choices) => void;
    /** One line: is Pocket Tavern on here, and with which layout. */
    status: () => string;
    useSillyTavernForNow: () => void;
    /** The Draft helper's own settings page. */
    openDraft: () => void;
    /** The assistant's own settings page. */
    openCreateSettings: () => void;
    /** The Story tools'. */
    openStorySettings: () => void;
    openLoreSettings: () => void;
    /** Voice input's own settings page. */
    openVoice: () => void;
    /** Sync's own page. */
    openSync: () => void;
    /** One line on sync, or ''. */
    syncStatus?: () => string;
}): PageSpec {
    return {
        title: 'Pocket Tavern',
        long: 'Where it runs and how it behaves',
        icon: 'pocket',
        render: (body: HTMLElement) => {
            body.append(filterField(body));
            body.append(listGroup({ rows: [
                listRow({ title: 'Use it on this device', subtitle: actions.status(), icon: 'phone', end: 'picker', value: t(MODE_NAMES[actions.mode()] ?? MODE_NAMES.auto), onClick: actions.pickMode }),
                listRow({ title: 'Use SillyTavern for now', subtitle: "SillyTavern's own screens until you come back or reload.", icon: 'log-out', onClick: actions.useSillyTavernForNow }),
            ] }));
            const syncStateText = actions.syncStatus?.() || '';
            body.append(listGroup({ rows: [
                listRow({ title: 'Draft helper', subtitle: 'Enhance, write or continue your message', icon: 'wand', onClick: actions.openDraft }),
                listRow({ title: 'Assistant', subtitle: 'Where it is, what it reads, how it writes', icon: 'bot', onClick: actions.openCreateSettings }),
                listRow({ title: 'Lorebook pages', subtitle: 'Advanced editing, the list, new entries', icon: 'book', onClick: actions.openLoreSettings }),
                listRow({ title: 'Story tools', subtitle: 'Recap, memory, right now, ideas, texts, scenes', icon: 'book-open', onClick: actions.openStorySettings }),
                listRow({ title: 'Voice input', subtitle: 'Speak to type with chat context', icon: 'mic', onClick: actions.openVoice }),
                listRow({
                    title: 'Sync across devices',
                    subtitle: 'Automatic encrypted sync & full backups',
                    icon: 'cloud-sync',
                    end: syncStateText ? 'picker' : 'nav',
                    value: syncStateText,
                    onClick: actions.openSync,
                }),
            ] }));
            for (const group of SWITCH_GROUPS) {
                if (group.page) continue;
                const rows = group.switches
                    .filter(item => !item.only || actions.applies(item.only))
                    .map(item => {
                        const row = listRow({ title: item.label, subtitle: item.hint, end: 'toggle', checked: actions.get(item.key), onToggle: on => actions.set(item, on) });
                        return BY_HAND.includes(item.key) ? byHand(row) : row;
                    });
                if (group.title === 'Characters and lorebooks') {
                    rows.unshift(offers(listRow({
                        title: 'Lorebook interface',
                        subtitle: "Pocket Tavern's lorebooks page and entry cards. Off uses SillyTavern's own.",
                        icon: 'book-open',
                        end: 'picker',
                        value: t(LOREBOOK_UI_NAMES[actions.lorebookUi()] ?? LOREBOOK_UI_NAMES.both),
                        onClick: () => actions.pick(actions.lorebookUis()),
                    }), actions.lorebookUis));
                }
                if (rows.length) body.append(listGroup({ header: group.title, rows }));
            }
        },
    };
}

export { MODES as DEVICE_MODES };
