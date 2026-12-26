// Hands each part of Pocket Tavern what it needs from the others (the setupX(deps) calls), once at start-up.
import { dismissDraftBar, isDrafting } from '../features/draft/draft.ts';
import { markSingleVersions, setupMessages } from '../views/messages.ts';
import { aiQuickRows, aiStatus, leavePromptEditor, promptEditorMode, promptEditorOpen, setupAiScreens, syncPresetTabs } from '../st/ai.ts';
import { setupToolbars, syncToolbars } from '../st/toolbars.ts';
import { openCharacterChatFor, clearCharacterChatsCache, editingCharacterName, endCardPeek, setupCharacters, syncCharacterPage } from '../st/characters.ts';
import { setupConnect } from '../st/connect.ts';
import { firstStartDialog, setupFirstStart } from '../shell/first-start.ts';
import { setupPersonas } from '../st/personas.ts';
import { setupKeys } from '../shell/keys.ts';
import { setupToolPanels } from '../shell/tool-panels.ts';
import { actionRow, buildPlusButton, faIcon, itemLabel, openChatMenu, openPromptsFromChat, renameCurrentChat, setupMenus } from '../shell/menus.ts';
import { chatsHome, endStartWindow, ensureHomeSoon, markChatsChanged, setupChatsHome, showHomeNow, syncChatsHome } from '../shell/chats-home.ts';
import { applyAppearance, applyChatLook, setAppearance, setupAppearance, syncThemeNotes } from '../themes/appearance.ts';
import { currentTheme, setupStThemes, stThemeColors } from '../themes/st-themes.ts';
import { currentShell, isFocusMode, setFocusMode, setupAppShell, syncTabsButton } from '../shell/app-shell.ts';
import { setupMoves } from '../shell/moves.ts';
import { backFromPage, characterCardShown, closePages, currentPageId, drawerById, extensionDrawers, goHome, openPage, pageInfo, placeOf, setupPages, showCharacterList } from '../shell/pages.ts';
import { closeOwnPage, onOwnPageRefresh, refreshOwnPage } from '../shell/page.ts';
import { refreshFloatingOwnWindows, setupFloatingWindows } from '../shell/windows.ts';
import { editorOpen, isShown, scheduleHistorySync, setupHistory, syncEditorState } from '../shell/history.ts';
import { MenuSheet, closeSheet, currentSheet, setupSheet, showSheet } from '../shell/sheet.ts';
import { currentPersona, inActiveSection, openChoiceSheet, openPersonaChooser, pickFromSelect, setupChoiceSheet } from '../shell/choice-sheet.ts';
import { fillRanges, setupSliderFill } from '../st/slider-fill.ts';
import { CHARACTER_LIST } from '../st/selectors.ts';
import { setupPanelEdge } from '../shell/panel-edge.ts';
import { setupToastSwipe } from '../shell/toast-swipe.ts';
import { markMissingAvatars, setupMissingAvatars } from '../features/missing-avatars.ts';
import { setupChatHistory } from '../st/chat-history.ts';
import { setupPagesRow } from '../st/pages-row.ts';
import { composer, loadPersonasModule, personaName, personaPicture, setupMessageBox, updatePersonaButton } from '../views/message-box.ts';
import { primeChatSizes, setupChatScroll } from '../features/chat-scroll.ts';
import { copyText, setupMessageMenu } from '../features/message-menu.ts';
import { setupContextRing } from '../features/context-ring.ts';
import { setupChatFinder } from '../features/chat-finder.ts';
import { setupCharAccent } from '../features/char-accent.ts';
import { setupChatCover } from '../features/chat-cover.ts';
import { setupFormatBar } from '../features/format-bar.ts';
import { refreshStory } from './own-pages.ts';
import { setupStory } from '../features/story.ts';
import { setupAsk } from '../features/ask.ts';
import { setupChatStore } from '../features/chat-store.ts';
import { sceneAside, setupScene } from '../features/scene.ts';
import { setupCreateOptions } from '../features/create-options.ts';
import { setupStoryOptions } from '../features/story-options.ts';
import { lorePagesOn } from '../features/lore/options.ts';
import { setupCreate } from '../features/create.ts';
import { setupCreateAi } from '../features/create-ai.ts';
import { setupCreatePrompts } from '../features/create-prompts.ts';
import { setupCreateSave } from '../features/create-save.ts';
import { askAboutChat, askAboutReplies, askAnything, openAssistant } from './assistant.ts';
import { openCreate, setupCreatePage } from '../shell/create-page.ts';
import { setupMessagePins } from '../features/message-pins.ts';
import { setupKeepAwake } from '../features/keep-awake.ts';
import { setupServerWatch } from '../features/server-watch.ts';
import { reloadWhenIdle, setupAutoReload, updateReload } from '../features/auto-reload.ts';
import { setupDrafts } from '../features/drafts.ts';
import { setupPictureViewer, viewerOpen } from '../features/picture-viewer.ts';
import { setupFullscreenEditor } from '../features/fullscreen-editor.ts';
import { setupPictures } from '../features/pictures.ts';
import { setupTranslate } from '../features/translate.ts';
import { buildMicButton, setupVoice, teardownVoice } from '../features/voice/voice.ts';
import { markLocalChange, setupSyncEngine } from '../features/sync/engine.ts';
import { setupFocusGuard } from '../shell/focus-guard.ts';
import { setupCharacterLibrary } from '../compat/character-library.ts';
import { setupGuidedGenerations } from '../compat/guided-generations.ts';
import { moonlitDraws, setupMoonlit } from '../compat/moonlit-echoes.ts';
import { setupInputHistory } from '../compat/input-history.ts';
import { setupWorldInfoDrawer } from '../compat/world-info-drawer.ts';
import { closeLoreEntry, editedLorebook, openLoreEntry, setupLorebookScreens, syncLorebookMode, wiPage } from '../st/lorebooks.ts';
import { addSliderSteppers, describeExtensions, describeSettings, pageSections, setupSettingsScreens, syncSettingsInputs } from '../st/settings.ts';
import { SEARCH_PAGES } from '../st/setting-items.ts';
import { ownSettingItems } from './setting-map.ts';
import { loreListChanged, openLorePage } from './lore-pages.ts';
import { migrateSettings } from './settings.ts';
import { safe } from './lifecycle.ts';
import { $j, active, buzz, COMPACT_BELOW, ctx, detectPhone, EASE, EXTENSION_ROOT, highlight, icon, isWide, LOG, lorebookUiOn, MOTION_LABELS, motionAllowed, normalizeText, paused, readMode, saveSettings, setOnSettingsSaved, setPaused, settings, ui, wireOnce, writeMode } from './state.ts';
import { hideBackPill } from '../shell/native.ts';
import { applyState, extras, isConnected, setFeatureClasses, syncExtras, syncFastChat } from './activation.ts';

export function setupFeatures() {
    setupKeys({ active: () => active, isWide });
    setupToolPanels({ active: () => active, settings: () => settings });
    setupMenus({ active: () => active, settings: () => settings, askAboutChat, context: ctx, buzz, ui });
    setupChatsHome({ active: () => active, settings: () => settings, context: ctx, isWide, openAssistant, ownSettingItems, renameCurrentChat });
    setupAppearance({ active: () => active, settings: () => settings, EASE: () => EASE, MOTION_LABELS: () => MOTION_LABELS, applyState, syncExtras, saveSettings, $j, isWide });
    setupStThemes({ active: () => active, settings: () => settings, context: ctx, applyAppearance, saveSettings });
    setupAppShell({ active: () => active, settings: () => settings, askAboutReplies, askAnything, context: ctx, chatsHome: () => chatsHome, EASE: () => EASE, buzz, endStartWindow, ensureHomeSoon, isConnected, isWide, lorebookUiOn, motionAllowed, openChatMenu, openPromptsFromChat, syncThemeNotes, ui });
    setupMoves({ active: () => active, settings: () => settings, EASE: () => EASE, motionAllowed });
    setupPages({ settings: () => settings, isWide, lorebookUiOn, showHomeNow, refreshShell: now => currentShell()?.update(now) });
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
        chatOpen: () => ctx().getCurrentChatId?.() !== undefined,
        goHome,
    });
    setupSheet({ isWide, scheduleHistorySync, compactBelow: COMPACT_BELOW });
    setupChoiceSheet({ settings: () => settings, context: ctx, sheet: currentSheet, buzz, closeSheet, normalizeText, openPage, showSheet, ui, loadPersonasModule, personaName, personaPicture, updatePersonaButton, MenuSheet });
    setupSliderFill({ $j });
    setupPanelEdge({ active: () => active, isWide, settings: () => settings });
    setupFloatingWindows({
        active: () => active,
        isWide,
        settings: () => settings,
        ui,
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
    setupMissingAvatars({ active: () => active, settings: () => settings });
    setupPagesRow({ active: () => active, settings: () => settings });
    setupChatHistory({ active: () => active, settings: () => settings, closeSheet, showSheet, wireOnce, MenuSheet });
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
    setupMessageMenu({ active: () => active, settings: () => settings, context: ctx, actionRow, buzz, closeSheet, showSheet, ui, MenuSheet });
    setupContextRing({ active: () => active, settings: () => settings, context: ctx, composer: () => composer, sheet: currentSheet, closeSheet, openPage, showSheet, MenuSheet });
    setupChatFinder({ active: () => active, context: ctx, motionAllowed, normalizeText, scheduleHistorySync, ui });
    setupCharAccent({ active: () => active, settings: () => settings, context: ctx, leaving: () => chatsHome.leaving, onAccentChanged: applyAppearance });
    setupChatCover({ active: () => active, context: ctx, leaving: () => chatsHome.leaving });
    setupFormatBar({ active: () => active, settings: () => settings, buzz });
    setupMessagePins({ active: () => active, settings: () => settings, saveSettings, context: ctx, motionAllowed });
    setupChatStore({ context: ctx });
    setupAsk({ context: ctx, isConnected });
    setupScene({
        active: () => active && settings.chatStyle,
        context: ctx,
        isWide,
        motionAllowed,
        writing: () => extras.generating && !isDrafting() && !['quiet', 'impersonate'].includes(extras.generatingType),
        onChange: () => currentShell()?.syncSceneControls(),
    });
    setupStory({ context: ctx, onChange: refreshStory });
    setupStoryOptions({ settings: () => settings, save: saveSettings });
    setupCreateOptions({ settings: () => settings, save: saveSettings });
    setupCreate({ context: ctx });
    setupCreatePrompts({ context: ctx });
    setupCreateAi({ context: ctx });
    setupCreateSave({ context: ctx });
    setupCreatePage({ context: ctx, normalizeText });
    setupKeepAwake({ active: () => active, settings: () => settings, generating: () => extras.generating });
    setupServerWatch({ active: () => active, settings: () => settings, context: ctx, isWide, buzz });
    setupDrafts({ active: () => active, settings: () => settings, context: ctx });
    setupPictureViewer({ active: () => active, settings: () => settings, buzz, ui, scheduleHistorySync, motionAllowed });
    setupFullscreenEditor({ active: () => active, settings: () => settings, $j, ui, buzz, scheduleHistorySync });
    setupPictures({ active: () => active, settings: () => settings, context: ctx, isShown, shell: currentShell });
    setupTranslate({ active: () => active, settings: () => settings, context: ctx, shell: currentShell, buzz, ui, normalizeText, saveSettings, primeChatSizes, showSheet, closeSheet, MenuSheet });
    setupFocusGuard({ active: () => active, isWide });
    setupAutoReload({ settings: () => settings, context: ctx, sheetOpen: () => !!currentSheet() || viewerOpen() || !!firstStartDialog(), generating: () => extras.generating, editorOpen });
    setOnSettingsSaved(() => markLocalChange('settings'));
    setupSyncEngine({
        active: () => active,
        ctx,
        generating: () => extras.generating,
        editorOpen,
        onDataChanged: () => {
            clearCharacterChatsCache();
            markChatsChanged(true);
            syncChatsHome();
        },
        onSettingsRestored: (incoming: unknown) => {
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

/** src/shell/first-start.ts and src/st/connect.ts: the first start. */
export function setupStart() {
    setupConnect({ context: ctx, isConnected });
    setupFirstStart({ active: () => active, context: ctx, settings: () => settings, saveSettings, scheduleHistorySync, openCreate, ai: aiStatus, aiRows: aiQuickRows, talkTo: openCharacterChatFor });
}

/** src/st/personas.ts: the Personas page, with the switches and helpers from here. */
export function setupPersonaScreens() {
    setupPersonas({ active: () => active, settings: () => settings, context: ctx, ui, showSheet, closeSheet, MenuSheet, openCreate, openAssistant, updatePersonaButton });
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
    setupMoonlit({ active: () => active, settings: () => settings, context: ctx, openPage, applyAppearance, refreshOwnPage, themeMode: () => currentTheme()?.mode, onDraws: () => {
        setFeatureClasses();
        syncFastChat();
        applyChatLook();
        applyAppearance();
        markSingleVersions();
        markMissingAvatars();
    } });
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

/** src/st/characters.ts: the Characters screens, with the switches and helpers from here. */
export function setupCharacterScreens() {
    setupCharacters({
        openCreate,
        openAssistant,
        context: ctx,
        active: () => active,
        settings: () => settings,
        currentSheet,
        shell: currentShell,
        isWide,
        ui,
        wireOnce,
        MenuSheet,
        showSheet,
        closeSheet,
        isShown,
        currentPageId,
        openPage,
        closePages,
        buzz,
        pickFromSelect,
    });
}

/** src/st/ai.ts: SillyTavern's AI screens, with the switches and helpers from here. */
export function setupAiScreenHelpers() {
    setupAiScreens({
        context: ctx,
        active: () => active,
        settings: () => settings,
        shell: currentShell,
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
    setupToolbars({ active: () => active, settings: () => settings, lorebookUiOn, ui, MenuSheet, showSheet, closeSheet, buzz, actionRow, describeSettings });
}

export function setupMessageView() {
    setupMessages({
        context: ctx,
        enabled: () => ({
            chat: active && settings.chatStyle,
            fold: active && settings.chatStyle && settings.foldLong,
            jump: active && settings.jumpButton,
            drag: active && settings.chatStyle && settings.dragSwipe,
            dayDividers: active && settings.chatStyle && !moonlitDraws() && settings.dayDividers,
            compactTimestamps: active && settings.chatStyle && !moonlitDraws() && settings.compactTimestamps !== false,
            codeCopy: active && settings.chatStyle && !moonlitDraws(),
            modelNames: active && settings.chatStyle && !moonlitDraws() && settings.modelNames !== false,
        }),
        generating: () => !!extras.generating,
        generatingType: () => extras.generatingType || '',
        drafting: () => isDrafting(),
        motion: motionAllowed,
        buzz,
        heightsChanged: () => primeChatSizes(),
        picking: sceneAside,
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
        lorePagesOn,
        openLorePage,
        loreListChanged,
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
