// Every SillyTavern id, class and attribute Pocket Tavern looks for, grouped by screen
// (AGENTS.md → Engineering standards). Other files import these names; when a SillyTavern update
// renames something, the fix is here. Each lane adds its screen's group; keep groups in this order.

// ---- Popups ----------------------------------------------------------------------------------

/** SillyTavern's popups: a <dialog class="popup"> while it is open or opening. */
export const POPUP_DIALOG_OPEN = 'dialog.popup[open]:not(.pt-early-splash), dialog.popup[opening]:not(.pt-early-splash)' as Selector<HTMLDialogElement>;
/** What SillyTavern shows while it starts, in a popup of its own (and #preloader, the plain cover behind it). */
export const SPLASH = '#loader';
/** Older popups that SillyTavern shows and hides with a style instead of a <dialog>. */
export const POPUP_LEGACY_IDS = ['shadow_popup', 'shadow_select_chat_popup'];

// ---- Pages and notifications ----------------------------------------------------------------

/** SillyTavern's toasts (toastr's container). */
export const TOASTS = '#toast-container';
/** SillyTavern's top bar drawer holder (extensions append their own drawers here, often after start-up). */
export const TOP_SETTINGS_HOLDER = '#top-settings-holder';
/** The chat with its message box. */
export const CHAT_SHELL = '#sheld';
/** The top bar's drawers themselves (extensions add their own). */
export const TOP_DRAWERS = '#top-settings-holder > .drawer';
/** Every top-bar drawer's content (each is a page while open). */
export const PAGE_DRAWERS = '#top-settings-holder > .drawer > .drawer-content';
/** The top-bar drawer that is open as a page. */
export const OPEN_PAGE = '#top-settings-holder > .drawer > .drawer-content.openDrawer';
/** The same page, found without searching the rest of SillyTavern's page: this is asked for all the time. */
export function openPageContent(): HTMLElement | null {
    for (const drawer of document.getElementById('top-settings-holder')?.children ?? []) {
        if (!drawer.classList.contains('drawer')) continue;
        for (const content of drawer.children) if (content.classList.contains('drawer-content') && content.classList.contains('openDrawer')) return content as HTMLElement;
    }
    return null;
}

// ---- Popups SillyTavern draws as plain boxes (Back closes them) ---------------------------------

export const PROMPT_MANAGER_POPUP = '#completion_prompt_manager_popup';
export const CHAT_HISTORY_POPUP = '#shadow_select_chat_popup';
export const CHAT_HISTORY_CLOSE = '#select_chat_cross';
export const CHARACTER_POPUP = '#character_popup';
export const CHARACTER_POPUP_CLOSE = '#character_cross';

// ---- Chat ----------------------------------------------------------------------------------------

/** The chat's scroll container; SillyTavern empties it when a chat loads. */
export const CHAT = '#chat';
/** The left half of the Extensions page, where extensions put their settings. */
export const EXTENSIONS_BLOCKS = '#extensions_settings';
/** SillyTavern's "Show more messages", at the top of a chat with older messages it has not drawn. */
export const SHOW_MORE = '#chat #show_more_messages';
/** A message of the story: not one of SillyTavern's own notes. */
export const STORY_MESSAGE = '.mes[mesid]:not([is_system="true"])';
/** The last reply's next version; past the last one SillyTavern writes a new one. */
export const VERSION_NEXT = '#chat > .last_mes .swipe_right';
/** SillyTavern's background pictures, the chat's own first. */
export const CHAT_BACKGROUNDS = ['#bg_custom', '#bg1'];
/** What its Expressions extension draws (one character, or a group), and the pictures there: they carry the mood. */
export const EXPRESSION_LAYERS = '#expression-wrapper, #visual-novel-wrapper';
export const EXPRESSION_PICTURES = '.expression-holder img[data-expression]';
/** The last message's Create branch button. */
export const LAST_MESSAGE_BRANCH = '#chat > .last_mes .mes_create_branch';
/** The text box SillyTavern puts in a message while you edit it. */
export const MESSAGE_EDITOR = '#curEditTextarea' as Selector<HTMLTextAreaElement>;
/** A message's buttons, SillyTavern's and other extensions', without the ⋯ that shows the rest. */
export const MESSAGE_ACTIONS = '.mes_buttons .mes_button:not(.extraMesButtonsHint), .mes .extraMesButtons > *' as Selector<HTMLElement>;
/** SillyTavern's Delete messages confirmation bar and its buttons inside #form_sheld. */
export const DELETE_MES_BAR = '#dialogue_del_mes';
/** SillyTavern's Characters Hotswap toggle in User Settings (issue #27). */
export const HOTSWAP_ENABLED = '#hotswapEnabled' as Selector<HTMLInputElement>;

/** SillyTavern's expand-textarea button (⛶) on descriptions, prompts, lorebooks and Custom CSS. */
export const EDITOR_MAXIMIZE = '.editor_maximize';

/** Where SillyTavern (and Pocket Tavern) put text you edit: a box there that takes focus right after a tap
 *  elsewhere keeps the keyboard down (src/shell/focus-guard.ts). */
export const EDIT_AREAS = '#chat, #WorldInfo, #world_popup, #completion_prompt_manager_popup, #persona-management-block, #rm_ch_create_block, #pt-sheet, #pt-fs-editor';

/** Search fields SillyTavern focuses by itself when their screen opens (Chat files): on a phone that pops the
 *  keyboard up over the list, so they take focus only when tapped (src/shell/focus-guard.ts). */
export const SELF_FOCUSING_SEARCHES = '#select_chat_search' as Selector<HTMLInputElement>;

/** The wand menu's Translate chat (SillyTavern's translation extension). */
export const TRANSLATE_CHAT = '#translate_chat';

// ---- Message box ---------------------------------------------------------------------------

/** SillyTavern's whole message area at the bottom of the chat (quick replies, the box, its buttons). */
export const MESSAGE_FORM = '#form_sheld';
/** The row holding the text field (extensions such as Input History add their buttons to it). */
export const MESSAGE_ROW = '#nonQRFormItems';
/** The message box's text field. */
export const MESSAGE_BOX = '#send_textarea' as Selector<HTMLTextAreaElement>;
/** The row with the text field and its buttons (the Draft helper's result bar sits right above it). */
export const SEND_FORM = '#send_form';
/** The buttons at the end of the message box (Send, and what extensions add beside it). */
export const SEND_FORM_RIGHT = '#rightSendForm';
/** Send, and Stop while a reply is written. */
export const SEND_BUTTON = '#send_but';
export const STOP_BUTTON = '#mes_stop';

// ---- AI --------------------------------------------------------------------------------------

/** The API picker (Connection settings); "openai" is Chat Completion. */
export const MAIN_API = '#main_api' as Selector<HTMLSelectElement>;

/** Chat Completion's provider, its key field and address field, and the buttons that connect. */
export const CHAT_SOURCE = '#chat_completion_source' as Selector<HTMLSelectElement>;
export const keyField = (source: string) => `#api_key_${source}` as Selector<HTMLInputElement>;
/** "Auto-connect to Last Server". */
export const AUTO_CONNECT = '#auto-connect-checkbox' as Selector<HTMLInputElement>;
export const CUSTOM_ADDRESS = '#custom_api_url_text' as Selector<HTMLInputElement>;
export const CONNECT_CHAT = '#api_button_openai';
/** SillyTavern greys its Connect buttons out while it checks a connection. */
export const CONNECT_BUSY = '.api_button.disabled';
export const OPENROUTER_MODEL = '#model_openrouter_select' as Selector<HTMLSelectElement>;
export const CUSTOM_MODEL = '#model_custom_select' as Selector<HTMLSelectElement>;
export const HORDE_MODELS = '#horde_model' as Selector<HTMLSelectElement>;
export const HORDE_REFRESH = '#horde_refresh';

/** The Chat Completion preset picker; its chosen option names the preset a connection profile saves. */
export const CHAT_COMPLETION_PRESET = '#settings_preset_openai' as Selector<HTMLSelectElement>;
/** Response length (tokens) for the APIs other than Chat Completion (that one is in chatCompletionSettings). */
export const RESPONSE_LENGTH_TEXT = '#amount_gen' as Selector<HTMLInputElement>;

// ---- Chat options (SillyTavern's ☰ menu) ------------------------------------------------------

/** "Start new chat" for the open character (SillyTavern asks first). */
export const START_NEW_CHAT = '#option_start_new_chat';

// ---- Characters ------------------------------------------------------------------------------

/** SillyTavern's New character button: it shows its empty form. */
export const CREATE_CHARACTER_BUTTON = '#rm_button_create';
/** Bringing a character in, from a file or a link. */
export const IMPORT_FILE_BUTTON = '#character_import_button';
export const IMPORT_LINK_BUTTON = '#external_import_button';
/** That form's fields, by the name SillyTavern keeps a half-written character's text under. */
export const CREATE_FIELDS = {
    name: '#character_name_pole',
    description: '#description_textarea',
    personality: '#personality_textarea',
    first_message: '#firstmessage_textarea',
    mes_example: '#mes_example_textarea',
    scenario: '#scenario_pole',
    creator_notes: '#creator_notes_textarea',
    tags: '#tags_textarea',
} as const;
/** The character list's row of filter buttons (favourites, groups, folders, tags, clear). */
export const CHARACTER_FILTERS = '#rm_characters_block .rm_tag_filter';
/** SillyTavern's Characters panel: the list, a card or a group. */
export const CHARACTER_PANEL = '#right-nav-panel';
/** The list itself (a grid of cards, or rows); SillyTavern empties and fills it on every search, sort or page. */
export const CHARACTER_LIST = '#rm_print_characters_block';
/** The page around the list: toolbar, page arrows, cards. */
export const CHARACTER_LIST_BLOCK = '#rm_characters_block';
/** SillyTavern's window for the tags of several characters, and its Close (a plain box here, a dialog in TauriTavern). */
export const BULK_TAGS_POPUP = '#bulk_tag_shadow_popup';
export const BULK_TAGS_CLOSE = '#bulk_tag_popup_cancel';
/** The pictures on its character and group cards (not Pocket Tavern's Favorites row above them). */
export const CHARACTER_CARD_PICTURES = `${CHARACTER_LIST} > :is(.character_select, .group_select) img` as Selector<HTMLImageElement>;
/** The box above the list (toolbar, search, filters). */
export const CHARACTER_LIST_TOP = '#charListFixedTop';
/** SillyTavern's favourites row above the list (hidden while the Characters pages are on). */
export const FAVORITES_ROW = '#HotSwapWrapper';
/** The search field SillyTavern filters the list with. */
export const CHARACTER_SEARCH = '#character_search_bar' as Selector<HTMLInputElement>;
/** The class SillyTavern puts on the list while its own bulk edit is on (Pocket Tavern has its own: src/st/character-select.ts). */
export const BULK_MODE_CLASS = 'group_overlay_mode_select';
/** SillyTavern's button that returns the Characters drawer to the active character/group card, and the group card block. */
export const SELECTED_CHAR_BUTTON = '#rm_button_selected_ch';
export const GROUP_CHATS_BLOCK = '#rm_group_chats_block';

// ---- Personas ---------------------------------------------------------------------------------

/** SillyTavern's list of personas (each an .avatar-container; the one in use is .selected). */
export const PERSONA_LIST = '#user_avatar_block';
/** Every list SillyTavern shows a page at a time, with its row of page arrows. */
export const PAGED_LISTS = [
    { pager: '#rm_print_characters_pagination', list: CHARACTER_LIST },
    { pager: '#world_info_pagination', list: '#world_popup_entries_list' },
    { pager: '#persona_pagination_container', list: PERSONA_LIST },
    { pager: '#rm_group_members_pagination', list: '#rm_group_members' },
    { pager: '#rm_group_add_members_pagination', list: '#rm_group_add_members' },
] as const;
/** The words in a row of page arrows: "1-50 .. 161". */
export const PAGER_WORDS = '.paginationjs > .paginationjs-nav';

// ---- Formatting (Advanced Formatting) ----------------------------------------------------------

/** Each one's own on switch (a hidden checkbox behind a ⏻ button in the heading). */
export const INSTRUCT_ENABLED = '#instruct_enabled' as Selector<HTMLInputElement>;
export const SYSPROMPT_ENABLED = '#sysprompt_enabled' as Selector<HTMLInputElement>;
/** The three sections' boxes: Pocket Tavern's own rows go first in each. */
export const CONTEXT_SETTINGS = '#ContextSettings';
export const INSTRUCT_COLUMN = '#InstructSettingsColumn';
export const SYSPROMPT_BLOCK = '#SystemPromptBlock';

// ---- Looks (User Settings → UI Theme, Backgrounds) --------------------------------------------

/** The UI theme picker and the avatar shape picker. */
export const UI_THEME_PICKER = '#themes' as Selector<HTMLSelectElement>;
export const AVATAR_STYLE = '#avatar_style' as Selector<HTMLSelectElement>;
/** Chat Style: how messages are laid out (Flat, Bubbles, Document, and the ones an extension adds). */
export const CHAT_STYLE = '#chat_display' as Selector<HTMLSelectElement>;
/** A background's thumbnail in the Backgrounds drawer. */
export const BACKGROUND_THUMB = '#bg_menu_content .bg_example';

// ---- Start screen and menus --------------------------------------------------------------------

/** The World Info / Lorebooks drawer content. */
export const WORLD_INFO_DRAWER = '#WorldInfo';
/** The lorebook picker in World Info (its options name every lorebook). */
export const LOREBOOK_PICKER = '#world_editor_select' as Selector<HTMLSelectElement>;
/** SillyTavern's buttons that open Character, Chat and Persona lorebook dialogs. */
/** Only before SillyTavern 1.20: an entry's one Exclude switch for all its characters. Newer ones say it for each. */
export const OLD_LORE_FILTER = '#entry_edit_template [name="character_exclusion"]';
export const CHARACTER_LORE_BUTTON = '#world_button';
export const CHAT_LORE_BUTTON = '.chat_lorebook_button';
export const PERSONA_LORE_BUTTON = '#persona_lore_button';
/** The recent chats on SillyTavern's welcome screen. */
export const WELCOME_RECENT_CHATS = '#chat .welcomePanel .recentChat';
/** Image Generation's menu items (when that extension is on). */
export const PICTURE_MENU_ITEMS = '#sd_dropdown [id]';

// ---- Tool panels (desktop) ---------------------------------------------------------------------

/** SillyTavern's floating panels (Author's Note, CFG, token probabilities, extensions' pop-outs) and their holder. */
export const TOOL_PANEL_HOLDER = '#movingDivs';
export const TOOL_PANELS = '#movingDivs > div';
/** The Author's Note of the open chat, and how often it is sent. */
export const AUTHORS_NOTE = '#extension_floating_prompt';
export const AUTHORS_NOTE_EVERY = '#extension_floating_interval';
/** A floating panel's own close button. */
export const TOOL_PANEL_CLOSE = '.floating_panel_close, #logprobsViewerClose, .dragClose, [id$="Close"]';

// ---- Keyboard and tab bar followers ------------------------------------------------------------

/** SillyTavern's elements that size themselves to the visible screen while Safari's keyboard is up
    (src/core/activation.ts → the iPhone keyboard variables; styles/shell/ios.css). */
export const KEYBOARD_FOLLOWERS = [
    '#sheld', '#top-settings-holder .drawer-content', '#character_popup', '#completion_prompt_manager_popup',
    '#toast-container', '#world_popup_entries_list .pt-entry-open', '#options', '#options .options-content', '#extensionsMenu',
];

// ---- Connection profiles (the Connection Manager extension that ships with SillyTavern, on the API page) ----

/** The profile picker; its icon buttons sit beside it in the same row. */
export const CONNECTION_PROFILES = 'connection_profiles';
/** The profile row's buttons, by what they do. */
export const CONNECTION_PROFILE_BUTTONS = {
    update: 'update_connection_profile',
    create: 'create_connection_profile',
    view: 'view_connection_profile',
    edit: 'edit_connection_profile',
    reload: 'reload_connection_profile',
    remove: 'delete_connection_profile',
};

/** The lorebook editor's buttons (World Info), by what they do. The first four sit in the picker's row. */
export const LOREBOOK_BUTTONS = {
    rename: 'world_popup_name_button',
    duplicate: 'world_duplicate',
    exportBook: 'world_popup_export',
    remove: 'world_popup_delete',
    newEntry: 'world_popup_new',
    openAll: 'OpenAllWIEntries',
    closeAll: 'CloseAllWIEntries',
    fillTitles: 'world_backfill_memos',
    applySort: 'world_apply_current_sorting',
    refresh: 'world_refresh',
};

/** The character editor's More... picker: each option's id names the action SillyTavern runs when it is chosen. */
export const CHARACTER_MORE = 'char-management-dropdown';

/** Quick Reply (ships with SillyTavern): the set editor's picker and its buttons, by what they do. */
export const QUICK_REPLY_SET = 'qr--set';
/** Its page in Extensions, which it empties and draws again whenever the chat changes. */
export const QUICK_REPLY_PAGE = '#qr--settings .inline-drawer-content';
/** The prompt list's own buttons (Presets → Prompts); most have no id, so their untranslated title finds them. */
/** The prompt manager, which SillyTavern empties and draws again whenever the prompts or their token counts change. */
export const PROMPT_LIST = 'completion_prompt_manager';
export const PROMPT_LIST_FOOTER = '.completion_prompt_manager_footer';
export const PROMPT_LIST_BUTTONS = {
    create: '[data-i18n="[title]New prompt"]',
    insert: '[data-i18n="[title]Insert prompt"]',
    remove: '[data-i18n="[title]Delete prompt"]',
    importList: 'prompt-manager-import',
    exportList: 'prompt-manager-export',
    reset: 'prompt-manager-reset-character',
};
export const QUICK_REPLY_BUTTONS = {
    rename: 'qr--set-rename',
    create: 'qr--set-new',
    importSet: 'qr--set-import',
    exportSet: 'qr--set-export',
    duplicate: 'qr--set-duplicate',
    remove: 'qr--set-delete',
};
