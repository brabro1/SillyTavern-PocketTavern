// Hands each part of Pocket Tavern what it needs from the others (the setupX(deps) calls), once at start-up.
import { dismissDraftBar, isDrafting } from '../features/draft/draft.js';
import { setupMessages } from '../views/messages.js';
import { leavePromptEditor, promptEditorMode, promptEditorOpen, setupAiScreens, syncPresetTabs } from '../st/ai.js';
import { setupToolbars, syncToolbars } from '../st/toolbars.js';
import { clearCharacterChatsCache, editingCharacterName, endCardPeek, setupCharacters, syncCharacterPage } from '../st/characters.js';
import { setupPersonas } from '../st/personas.js';
import { setupKeys } from '../shell/keys.js';
import { setupToolPanels } from '../shell/tool-panels.js';
import { actionRow, buildPlusButton, faIcon, itemLabel, openChatMenu, renameCurrentChat, setupMenus } from '../shell/menus.js';
import { chatsHome, endStartWindow, ensurePhoneHome, recentChatsForHome, setupChatsHome, showHomeNow, syncChatsHome } from '../shell/chats-home.js';
import { applyAppearance, setAppearance, setupAppearance, syncThemeNotes } from '../themes/appearance.js';
import { setupStThemes, stThemeColors } from '../themes/st-themes.js';
import { currentShell, isFocusMode, setFocusMode, setupAppShell, syncTabsButton } from '../shell/app-shell.js';
import { backFromPage, characterCardShown, closePages, currentPageId, drawerById, extensionDrawers, openPage, pageInfo, placeOf, setupPages, showCharacterList } from '../shell/pages.js';
import { closeOwnPage, onOwnPageRefresh } from '../shell/page.js';
import { refreshFloatingOwnWindows, setupFloatingWindows } from '../shell/windows.js';
import { editorOpen, isShown, scheduleHistorySync, setupHistory, syncEditorState } from '../shell/history.js';
import { MenuSheet, closeSheet, currentSheet, setupSheet, showSheet } from '../shell/sheet.js';
import { currentPersona, inActiveSection, openChoiceSheet, openPersonaChooser, pickFromSelect, setupChoiceSheet } from '../shell/choice-sheet.js';
import { fillRanges, setupSliderFill } from '../st/slider-fill.js';
import { CHARACTER_LIST } from '../st/selectors.js';
import { setupPanelEdge } from '../shell/panel-edge.js';
import { setupToastSwipe } from '../shell/toast-swipe.js';
import { setupMissingAvatars } from '../features/missing-avatars.js';
import { setupChatHistory } from '../st/chat-history.js';
import { composer, loadPersonasModule, personaName, personaPicture, setupMessageBox, updatePersonaButton } from '../views/message-box.js';
import { primeChatSizes, setupChatScroll } from '../features/chat-scroll.js';
import { copyText, setupMessageMenu } from '../features/message-menu.js';
import { setupContextRing } from '../features/context-ring.js';
import { setupChatFinder } from '../features/chat-finder.js';
import { setupCharAccent } from '../features/char-accent.js';
import { setupChatInsights } from '../features/chat-insights.js';
import { setupFormatBar } from '../features/format-bar.js';
import { setupMessagePins } from '../features/message-pins.js';
import { setupKeepAwake } from '../features/keep-awake.js';
import { setupServerWatch } from '../features/server-watch.js';
import { reloadWhenIdle, setupAutoReload, updateReload } from '../features/auto-reload.js';
import { setupDrafts } from '../features/drafts.js';
import { setupPictureViewer, viewerOpen } from '../features/picture-viewer.js';
import { setupFullscreenEditor } from '../features/fullscreen-editor.js';
import { setupPictures } from '../features/pictures.js';
import { setupTranslate } from '../features/translate.js';
import { buildMicButton, setupVoice, teardownVoice } from '../features/voice/voice.js';
import { markLocalChange, setupSyncEngine } from '../features/sync/engine.js';
import { setupFocusGuard } from '../shell/focus-guard.js';
import { setupCharacterLibrary } from '../compat/character-library.js';
import { setupGuidedGenerations } from '../compat/guided-generations.js';
import { setupInputHistory } from '../compat/input-history.js';
import { setupWorldInfoDrawer } from '../compat/world-info-drawer.js';
import { closeLoreEntry, editedLorebook, openLoreEntry, setupLorebookScreens, syncLorebookMode, wiPage } from '../st/lorebooks.js';
import { addSliderSteppers, describeExtensions, describeSettings, pageSections, SEARCH_PAGES, setupSettingsScreens, syncSettingsInputs } from '../st/settings.js';
import { migrateSettings } from './settings.js';
import { safe } from './lifecycle.js';
import { $j, active, buzz, COMPACT_BELOW, ctx, detectPhone, EASE, EXTENSION_ROOT, highlight, icon, isWide, LOG, lorebookUiOn, MOTION_LABELS, motionAllowed, normalizeText, paused, readMode, saveSettings, setOnSettingsSaved, setPaused, settings, ui, wireOnce, writeMode } from './state.js';
import { hideBackPill } from '../shell/native.js';
import { applyState, connection, extras, isConnected, syncExtras } from './activation.js';
import { characterFromChats } from './own-pages.js';

export function setupFeatures() {
    setupKeys({ active: () => active, isWide });
    setupToolPanels({ active: () => active, settings: () => settings });
    setupMenus({ active: () => active, settings: () => settings, context: ctx, buzz, icon, ui });
    setupChatsHome({ active: () => active, settings: () => settings, context: ctx, icon, isWide, motionAllowed, renameCurrentChat });
    setupAppearance({ active: () => active, settings: () => settings, EASE: () => EASE, MOTION_LABELS: () => MOTION_LABELS, applyState, syncExtras, saveSettings, $j, isWide });
    setupStThemes({ active: () => active, settings: () => settings, context: ctx, applyAppearance, saveSettings });
    setupAppShell({ active: () => active, settings: () => settings, context: ctx, chatsHome: () => chatsHome, connection: () => connection, EASE: () => EASE, buzz, endStartWindow, ensurePhoneHome, icon, isConnected, isWide, lorebookUiOn, motionAllowed, openChatMenu, syncChatsHome, syncThemeNotes, ui });
    setupPages({ settings: () => settings, icon, isWide, lorebookUiOn, characterFromChats: () => characterFromChats, showHomeNow, refreshShell: () => currentShell()?.update() });
    setupHistory({
        active: () => active,
        settings: () => settings,
        $j,
        backFromPage,
        currentPageId,
        placeOf,
        characterCardShown,
        isFocusMode,
        exitFocusMode: () => setFocusMode(false),
    });
    setupSheet({ isWide, scheduleHistorySync, compactBelow: COMPACT_BELOW });
    setupChoiceSheet({ settings: () => settings, context: ctx, sheet: currentSheet, $j, buzz, closeSheet, icon, normalizeText, openPage, showSheet, ui, loadPersonasModule, personaName, personaPicture, updatePersonaButton, MenuSheet });
    setupSliderFill({ $j });
    setupPanelEdge({ active: () => active, settings: () => settings });
    setupFloatingWindows({
        active: () => active,
        isWide,
        settings: () => settings,
        ui,
        $j,
        lorebookUiOn,
        openPage,
        closePages,
        closeOwnPage,
        currentPageId,
        drawerById,
        extensionDrawers,
        pageInfo,
        placeOf,
        pageSections,
        openLoreEntry,
        closeLoreEntry,
        editedLorebook,
        wiMode: () => wiPage.mode,
        promptEditorOpen,
        promptEditorMode,
        leavePromptEditor,
        characterCardShown,
        editingCharacterName,
        exitCharacterEditor: () => {
            endCardPeek();
            showCharacterList();
        },
        refreshShell: () => currentShell()?.render(currentPageId()),
        syncRailBadges: () => currentShell()?.syncFloatedTabBadges(),
        decorateDrawer: (pageId, drawer) => {
            if (settings.touchSizing) {
                pageSections(pageId)?.sync();
                requestAnimationFrame(safe('decorating a page', () => {
                    fillRanges(drawer);
                    addSliderSteppers(drawer);
                    if (SEARCH_PAGES.includes(pageId) || pageId === 'persona-management-button') {
                        describeSettings(drawer);
                    }
                    if (pageId === 'extensions-settings-button') describeExtensions();
                }));
                if (pageId === 'ai-config-button') syncPresetTabs();
                syncToolbars();
            }
            if (pageId === 'backgrounds-button' || pageId === 'user-settings-button') syncThemeNotes();
            syncLorebookMode(pageId);
            if (pageId === 'rightNavHolder') {
                if (!characterCardShown()) showCharacterList();
                syncCharacterPage();
                $j()(CHARACTER_LIST).trigger('scroll');
            }
        },
    });
    onOwnPageRefresh(refreshFloatingOwnWindows);
    setupToastSwipe({ active: () => active, settings: () => settings, $j });
    setupMissingAvatars({ active: () => active, settings: () => settings, icon });
    setupChatHistory({ active: () => active, settings: () => settings, closeSheet, highlight, icon, showSheet, ui, wireOnce, MenuSheet });
    setupMessageBox({ active: () => active, settings: () => settings, context: ctx, shell: currentShell, buildPlusButton, buildMicButton, teardownVoice, buzz, currentPersona, openPersonaChooser, syncTabsButton, ui });
    setupVoice({
        active: () => active,
        settings: () => settings,
        context: ctx,
        buzz,
        ui,
        openVoiceSettings: () => openPage('pt-voice'),
        isDrafting,
        dismissDraftBar,
    });
    setupChatScroll({ active: () => active, settings: () => settings, context: ctx });
    setupMessageMenu({ active: () => active, settings: () => settings, context: ctx, sheet: currentSheet, actionRow, buzz, closeSheet, icon, showSheet, ui, MenuSheet });
    setupContextRing({ active: () => active, settings: () => settings, context: ctx, composer: () => composer, sheet: currentSheet, closeSheet, icon, openPage, showSheet, MenuSheet });
    setupChatFinder({ active: () => active, context: ctx, motionAllowed, normalizeText, scheduleHistorySync, ui });
    setupCharAccent({ active: () => active, settings: () => settings, context: ctx, leaving: () => chatsHome.leaving, onAccentChanged: applyAppearance });
    setupFormatBar({ active: () => active, settings: () => settings, buzz });
    setupMessagePins({ active: () => active, settings: () => settings, saveSettings, context: ctx, buzz, showSheet, closeSheet, MenuSheet, motionAllowed });
    setupChatInsights({ context: ctx, showSheet, MenuSheet });
    setupKeepAwake({ active: () => active, settings: () => settings, generating: () => extras.generating });
    setupServerWatch({ active: () => active, settings: () => settings, context: ctx, isWide, buzz });
    setupDrafts({ active: () => active, settings: () => settings, context: ctx });
    setupPictureViewer({ active: () => active, settings: () => settings, buzz, ui, icon, scheduleHistorySync, motionAllowed });
    setupFullscreenEditor({ active: () => active, settings: () => settings, $j, ui, buzz, scheduleHistorySync });
    setupPictures({ active: () => active, settings: () => settings, context: ctx, icon, isShown, shell: currentShell });
    setupTranslate({ active: () => active, settings: () => settings, context: ctx, shell: currentShell, buzz, icon, ui, normalizeText, saveSettings, primeChatSizes, showSheet, closeSheet, MenuSheet });
    setupFocusGuard({ active: () => active, isWide });
    setupAutoReload({ settings: () => settings, context: ctx, sheetOpen: () => !!currentSheet() || viewerOpen(), generating: () => extras.generating, editorOpen });
    setOnSettingsSaved(() => markLocalChange('settings'));
    setupSyncEngine({
        active: () => active,
        ctx,
        generating: () => extras.generating,
        editorOpen,
        onDataChanged: () => {
            clearCharacterChatsCache();
            recentChatsForHome().catch(() => {});
            syncChatsHome();
        },
        onSettingsRestored: incoming => {
            if (!incoming || typeof incoming !== 'object') return;
            const merged = migrateSettings(incoming);
            Object.assign(settings, merged);
            const ext = ctx()?.extensionSettings;
            if (ext && typeof ext === 'object') {
                if (ext.mobileUI && typeof ext.mobileUI === 'object') Object.assign(ext.mobileUI, merged);
                else ext.mobileUI = { ...merged };
            }
            applyState();
            syncSettingsInputs();
        },
    });
}

/** src/st/personas.js: the Personas page, with the switches and helpers from here. */
export function setupPersonaScreens() {
    setupPersonas({ active: () => active, settings: () => settings, context: ctx, ui, showSheet, closeSheet, MenuSheet, updatePersonaButton });
}

/** src/compat/: other extensions' patches, with the helpers from here. */
export function setupCompat() {
    setupGuidedGenerations({
        active: () => active,
        settings: () => settings,
        saveSettings,
        ui,
        buzz,
        showSheet,
        closeSheet,
        MenuSheet,
        actionRow,
        faIcon,
        itemLabel,
        openPage,
    });
    setupInputHistory({ active: () => active, settings: () => settings });
    setupWorldInfoDrawer({ active: () => active, lorebookUiOn });
    setupCharacterLibrary({
        active: () => active && settings.appShell,
        onOpen: () => {
            closePages();
            currentShell()?.update();
            scheduleHistorySync();
        },
        onClose: () => {
            syncChatsHome();
            currentShell()?.update();
            scheduleHistorySync();
        },
    });
}

/** src/st/characters.js: the Characters screens, with the switches and helpers from here. */
export function setupCharacterScreens() {
    setupCharacters({
        context: ctx,
        active: () => active,
        settings: () => settings,
        currentSheet,
        shell: currentShell,
        isWide,
        icon,
        ui,
        normalizeText,
        wireOnce,
        MenuSheet,
        showSheet,
        closeSheet,
        isShown,
        currentPageId,
        openPage,
        closePages,
        buzz,
        openChoiceSheet,
        pickFromSelect,
        isConnected,
    });
}

/** src/st/ai.js: SillyTavern's AI screens, with the switches and helpers from here. */
export function setupAiScreenHelpers() {
    setupAiScreens({
        context: ctx,
        active: () => active,
        settings: () => settings,
        shell: currentShell,
        icon,
        ui,
        MenuSheet,
        showSheet,
        closeSheet,
        currentPageId,
        openPage,
        buzz,
        openChoiceSheet,
        inActiveSection,
        pickFromSelect,
        actionRow,
        isConnected,
    });
    setupToolbars({ active: () => active, settings: () => settings, lorebookUiOn, ui, MenuSheet, showSheet, closeSheet, buzz, actionRow });
}

export function setupMessageView() {
    setupMessages({
        context: ctx,
        enabled: () => ({
            chat: active && settings.chatStyle,
            fold: active && settings.chatStyle && settings.foldLong,
            jump: active && settings.jumpButton,
            drag: active && settings.chatStyle && settings.dragSwipe,
            dayDividers: active && settings.chatStyle && settings.dayDividers,
            compactTimestamps: active && settings.chatStyle && settings.compactTimestamps !== false,
            modelNames: active && settings.chatStyle && settings.modelNames !== false,
        }),
        generating: () => !!extras.generating,
        generatingType: () => extras.generatingType || '',
        drafting: () => isDrafting(),
        motion: motionAllowed,
        buzz,
        heightsChanged: () => primeChatSizes(),
    });
}

export function setupLorebookHelpers() {
    setupLorebookScreens({
        $j,
        active: () => active,
        closeSheet,
        ctx,
        currentPageId,
        highlight,
        icon,
        lorebookUiOn,
        normalizeText,
        openPage,
        scheduleHistorySync,
        settings: () => settings,
        sheet: currentSheet,
        shell: currentShell,
        showSheet,
        syncEditorState,
        wireOnce,
    });
}

export function setupSettingsHelpers() {
    setupSettingsScreens({
        $j,
        EXTENSION_ROOT: () => EXTENSION_ROOT,
        LOG: () => LOG,
        MOTION_LABELS: () => MOTION_LABELS,
        MenuSheet,
        active: () => active,
        applyAppearance,
        applyState,
        buzz,
        closeSheet,
        copyText,
        ctx,
        currentPageId,
        detectPhone,
        drawerById,
        icon,
        inActiveSection,
        isWide,
        motionAllowed,
        normalizeText,
        openPage,
        pageInfo,
        paused: () => paused,
        readMode,
        reloadWhenIdle,
        saveSettings,
        scheduleHistorySync,
        setAppearance,
        setPaused,
        hideBackPill,
        settings: () => settings,
        sheet: currentSheet,
        shell: currentShell,
        showSheet,
        stThemeColors,
        ui,
        updateReload: () => updateReload,
        writeMode,
    });
}
