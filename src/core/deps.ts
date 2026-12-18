// The helpers src/core/ hands to each part when it starts (`setupX({ ... })`). Parts take them this way
// instead of importing them, so no two modules import each other. A part's own `deps` is a Pick of this,
// plus anything only it gets. Types only: this file adds nothing to the build.
import type { $j, buzz, ctx, detectPhone, highlight, icon, isWide, lorebookUiOn, motionAllowed, normalizeText, readMode, saveSettings, setPaused, Settings, ui, wireOnce, writeMode } from './state.ts';
import type { applyState, isConnected } from './activation.ts';
import type { closeSheet, currentSheet, MenuSheet, showSheet } from '../shell/sheet.ts';
import type { backFromPage, characterCardShown, closePages, currentPageId, drawerById, extensionDrawers, openPage, pageInfo, placeOf } from '../shell/pages.ts';
import type { closeOwnPage } from '../shell/page.ts';
import type { editorOpen, isShown, scheduleHistorySync, syncEditorState } from '../shell/history.ts';
import type { inActiveSection, openChoiceSheet, pickFromSelect } from '../shell/choice-sheet.ts';
import type { actionRow, faIcon, itemLabel } from '../shell/menus.ts';
import type { currentShell, isFocusMode } from '../shell/app-shell.ts';
import type { hideBackPill } from '../shell/native.ts';
import type { applyAppearance, setAppearance } from '../themes/appearance.ts';
import type { stThemeColors } from '../themes/st-themes.ts';
import type { copyText } from '../features/message-menu.ts';
import type { reloadWhenIdle, updateReload } from '../features/auto-reload.ts';
import type { dismissDraftBar, isDrafting } from '../features/draft/draft.ts';
import type { closeLoreEntry, editedLorebook, openLoreEntry } from '../st/lorebooks.ts';
import type { leavePromptEditor, promptEditorMode, promptEditorOpen } from '../st/ai.ts';
import type { editingCharacterName } from '../st/characters.ts';
import type { pageSections } from '../st/settings.ts';
import type { listGroup, listRow } from '../ui/list.ts';

export interface AppDeps {
    /** Whether Pocket Tavern is on. */
    active: () => boolean;
    settings: () => Settings;
    ctx: typeof ctx;
    /** The same as ctx: SillyTavern's context. */
    context: typeof ctx;
    $j: typeof $j;
    buzz: typeof buzz;
    ui: typeof ui;
    icon: typeof icon;
    isWide: typeof isWide;
    motionAllowed: typeof motionAllowed;
    /** The same as motionAllowed. */
    motion: typeof motionAllowed;
    normalizeText: typeof normalizeText;
    highlight: typeof highlight;
    lorebookUiOn: typeof lorebookUiOn;
    saveSettings: typeof saveSettings;
    wireOnce: typeof wireOnce;
    detectPhone: typeof detectPhone;
    readMode: typeof readMode;
    writeMode: typeof writeMode;
    setPaused: typeof setPaused;
    paused: () => boolean;
    LOG: () => string;
    EASE: () => string;
    EXTENSION_ROOT: () => URL;
    MOTION_LABELS: () => Record<string, string>;
    compactBelow: number;
    applyState: typeof applyState;
    isConnected: typeof isConnected;
    showSheet: typeof showSheet;
    closeSheet: typeof closeSheet;
    currentSheet: typeof currentSheet;
    /** The same as currentSheet. */
    sheet: typeof currentSheet;
    MenuSheet: typeof MenuSheet;
    shell: typeof currentShell;
    isFocusMode: typeof isFocusMode;
    openPage: typeof openPage;
    closePages: typeof closePages;
    backFromPage: typeof backFromPage;
    currentPageId: typeof currentPageId;
    drawerById: typeof drawerById;
    extensionDrawers: typeof extensionDrawers;
    pageInfo: typeof pageInfo;
    placeOf: typeof placeOf;
    characterCardShown: typeof characterCardShown;
    closeOwnPage: typeof closeOwnPage;
    editorOpen: typeof editorOpen;
    isShown: typeof isShown;
    scheduleHistorySync: typeof scheduleHistorySync;
    syncEditorState: typeof syncEditorState;
    inActiveSection: typeof inActiveSection;
    openChoiceSheet: typeof openChoiceSheet;
    pickFromSelect: typeof pickFromSelect;
    actionRow: typeof actionRow;
    faIcon: typeof faIcon;
    itemLabel: typeof itemLabel;
    hideBackPill: typeof hideBackPill;
    applyAppearance: typeof applyAppearance;
    setAppearance: typeof setAppearance;
    stThemeColors: typeof stThemeColors;
    copyText: typeof copyText;
    reloadWhenIdle: typeof reloadWhenIdle;
    updateReload: () => typeof updateReload;
    isDrafting: typeof isDrafting;
    dismissDraftBar: typeof dismissDraftBar;
    closeLoreEntry: typeof closeLoreEntry;
    openLoreEntry: typeof openLoreEntry;
    editedLorebook: typeof editedLorebook;
    leavePromptEditor: typeof leavePromptEditor;
    promptEditorMode: typeof promptEditorMode;
    promptEditorOpen: typeof promptEditorOpen;
    editingCharacterName: typeof editingCharacterName;
    pageSections: typeof pageSections;
    listRow: typeof listRow;
    listGroup: typeof listGroup;
    /** Whether a reply is being written. */
    generating: () => boolean;
}
