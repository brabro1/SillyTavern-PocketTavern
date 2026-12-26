// Pocket Tavern's own pages (DESIGN.md → Information architecture): Chats, Characters, AI, Lorebooks and Settings,
// each defined once with what it reads from SillyTavern and what its buttons do.
import { findTheme, isBuiltInTheme, themeFromSillyTavern } from '../themes/themes.ts';
import type { Theme } from '../themes/themes.ts';
import { t } from './i18n.ts';
import { h } from './dom.ts';
import { VERSION } from '../../changelog.ts';
import { definePage, homeScreenOpen, onPageChange, refreshOwnPage } from '../shell/page.ts';
import { aiPage } from '../views/ai.ts';
import { extensionsPage, settingsPage, SUB_PAGES } from '../views/settings.ts';
import { appearancePage, messagesPage } from '../views/appearance.ts';
import { DEVICE_MODES, LOREBOOK_UI_MODES, pocketTavernPage, SWITCH_GROUPS, SWITCHES } from '../views/pocket-tavern.ts';
import { aboutPage } from '../views/about.ts';
import { lorebooksPage } from '../views/lorebooks.ts';
import { syncTypingIndicator } from '../views/messages.ts';
import { draftSettingsPage } from '../views/draft-settings.ts';
import { voiceSettingsPage } from '../views/voice-settings.ts';
import { syncPage } from '../views/sync.ts';
import { allLorebooks, defineLorePages, newLorebook } from './lore-pages.ts';
import { defineOptionPages, openToolSettings } from './option-pages.ts';
import { drawMemoryTab, setupPlaying } from './play.ts';
import { editingMemory } from '../views/memory.ts';
import { playOffered } from '../features/play-options.ts';
import { defineBarPages } from './bar-pages.ts';
import { barsName } from './bar-store.ts';
import { defineCustomizePages, lookActions } from './customize-pages.ts';
import { LOOK_DEFAULTS, lookValue } from '../themes/customize.ts';
import { fullPicture } from '../features/pictures.ts';
import { goToVersion } from '../features/older-versions.ts';
import { versionsPage } from '../views/versions.ts';
import { VERSIONS } from './versions.ts';
import {
    connectGitHubVault,
    connectWebDavVault,
    connectWithPairingCode,
    disconnectVault,
    exportFullBundle,
    getPairingCode,
    getSyncSnapshot,
    importFullBundle,
    onSyncStatus,
    setSyncPref,
    switchToLocalCopy,
    switchToSyncedCopy,
    syncNow,
} from '../features/sync/engine.ts';
import { migrateSettings } from './settings.ts';
import { copyText } from '../features/message-menu.ts';
import { SECTIONS as DRAFT_SECTIONS } from '../features/draft/engine.ts';
import { builtInInstruction, draftSettings, profileNames, resetDraftSettings, saveDraftSettings, setupDraft, standaloneInstalled } from '../features/draft/draft.ts';
import { onVoiceChatReset } from '../features/voice/voice.ts';
import { chatsPage } from '../views/chats.ts';
import { editingRecap, storyPage } from '../views/story.ts';
import { currentRecap, recapRun, saveRecap, stopRecap, storyMap, storyNumbers, writeRecap } from '../features/story.ts';
import { inBooks, knowsApp } from '../features/create-options.ts';
import { HOME } from '../features/assistant/topic.ts';
import { askAboutReplies, openAssistant } from './assistant.ts';
import { ownSettingItems } from './setting-map.ts';
import { storyOptions } from '../features/story-options.ts';
import { createPage } from '../views/create.ts';
import { openCreate, openCreateSettings } from '../shell/create-page.ts';
import { currentPins, jumpToMessage, removePin } from '../features/message-pins.ts';
import { characterPage } from '../views/character.ts';
import { aiStatus, aiQuickRows, aiQuickSliders, openPresetsOn } from '../st/ai.ts';
import { filterByTag } from '../st/character-list.ts';
import { aboutCharacter, characterTarget, pickCharacterLorebook, favoriteCharacter, openCharacterPage, editCharacter, fetchCharacterChats, isCurrentCharacter, openCharacterChatFor, openCharacterMenu, targetCharacter } from '../st/characters.ts';
import { openDraftPreview, openDraftRefine } from '../shell/menus.ts';
import { afterOpening, assistantEntry, chatOwner, ensureHome, isOpenChat, isPinnedChat, loadStartModules, noChatOpen, openChatFile, openHomeChatMenu, recentChatsForHome, searchIndexForHome } from '../shell/chats-home.ts';
import { pickChatLook, pickMoonlitStyle, setAppearance, stChatStyleName } from '../themes/appearance.ts';
import { currentTheme, importSillyTavernTheme, loadSillyTavernThemes, stThemes } from '../themes/st-themes.ts';
import type { StTheme } from '../themes/st-themes.ts';
import { currentShell } from '../shell/app-shell.ts';
import { closePages, currentPageId, extensionDrawers, openPage, showCharacterList } from '../shell/pages.ts';
import { isFloatingWindowOpen } from '../shell/windows.ts';
import type { RecentChat } from '../ui/chat-row.ts';
import { reloadPage, scheduleHistorySync } from '../shell/history.ts';
import { openChoiceSheet } from '../shell/choice-sheet.ts';
import { openFirstStart } from '../shell/first-start.ts';
import { CHAT_STYLE, LAST_MESSAGE_BRANCH } from '../st/selectors.ts';
import { moonlitColor, moonlitDraws, moonlitInstalled, moonlitPresets, moonlitStyles, openMoonlitSettings, pickMoonlitPreset, switchMoonlit } from '../compat/moonlit-echoes.ts';
import { ggPresent } from '../compat/guided-generations.ts';
import { openLorebook, openLorebookSettings, pickActiveLorebooks } from '../st/lorebooks.ts';
import { installApp, isStandalone, openSillyTavernSection, openSillyTavernUpdates, openWhatsNew, pickTheme, SETTINGS_SECTIONS, setSwitch, settingSearchField, statusText, syncSettingsInputs, updatePocketTavern, updateStatusLine, yourThemeColors } from '../st/settings.ts';
import { SEARCH_PAGES } from '../st/setting-items.ts';
import { $j, ctx, isWide, lorebookUiOn, readMode, saveSettings, settings, ui, writeMode } from './state.ts';
import { applyState } from './activation.ts';
import { createActions } from './create-actions.ts';
import { safe } from './lifecycle.ts';
import { FA_MAP, svgIcon } from '../ui/icons.ts';
import { hasTauriTavernAgent, inTauriTavern, tauriTavernSettings, TT_AGENT } from '../compat/tauritavern.ts';

const SOURCE = 'own-pages';

/** A character's page opened from Chats (a quick pick, a chat's picture): Back returns to Chats. */
const characterFromChats: { chid: string | null } = { chid: null };

/** Draws the Story page again, in the panel or in its own window, unless someone is writing in it. */
export function refreshStory() {
    if (!(currentPageId() === 'pt-story' || isFloatingWindowOpen('pt-story')) || editingRecap(ctx().getCurrentChatId() ?? '') || editingMemory(ctx().getCurrentChatId() ?? '')) return;
    refreshOwnPage();
}

/** Opens a chat's character's page, without opening the chat. */
function showCharacterFromChats(chat: { avatar?: string }) {
    const chid = (ctx().characters ?? []).findIndex(character => character.avatar === chat.avatar);
    if (chid < 0) return;
    characterFromChats.chid = String(chid);
    openCharacterPage(chid, { from: 'chats' });
}

/** Asks, then puts an older version in the place of this one. */
async function pickVersion(version: string, row: HTMLElement) {
    const context = ctx();
    const answer = await context.callGenericPopup(h('div', {}, [
        h('p', { raw: t('Use Pocket Tavern {version}?', { version }) }),
        h('p', { text: 'It is downloaded from GitHub and the page reloads. Older versions get no fixes, and some may not work well with your SillyTavern.' }),
        h('p', { text: 'To come back: Extensions → Pocket Tavern version.' }),
    ]), context.POPUP_TYPE.CONFIRM);
    if (answer !== context.POPUP_RESULT.AFFIRMATIVE && answer !== true) return;
    const value = row.querySelector('.pt-list-row-value');
    const before = value?.textContent ?? '';
    if (value) value.textContent = t('Downloading…');
    try {
        await goToVersion(version, reloadPage);
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Could not install an older version', error);
        globalThis.toastr?.error(String((error as Error | null)?.message ?? error).slice(0, 200), t('That did not work'));
        if (value) value.textContent = before;
    }
}

/** Defines every page. `useSillyTavernForNow` comes from start.js (Settings → Pocket Tavern offers it). */
export function registerOwnPages({ useSillyTavernForNow }: { useSillyTavernForNow: () => void }) {
    definePage('pt-chats', chatsPage({
        recentChats: recentChatsForHome,
        owner: chatOwner,
        // The main screen shows while the chat you leave is still closing: nothing in it is open.
        isOpen: chat => !homeScreenOpen() && !noChatOpen() && isOpenChat(chat),
        isPinned: isPinnedChat,
        openChat: chat => openChatFile(chat),
        showCharacter: chat => showCharacterFromChats(chat),
        chatMenu: (chat, button) => openHomeChatMenu(chat, button),
        searchIndex: searchIndexForHome,
        chooseCharacter: () => currentShell()?.onTab('rightNavHolder'),
        showQuickPicks: () => settings.quickPicks !== false && ctx().powerUserSettings?.hotswap_enabled !== false,
        pictureFirst: () => lookValue(settings, 'uiStyle') === 'pictures',
        fullPicture,
        chatsView: () => settings.chatsView || 'recent',
        setChatsView: (mode: string) => {
            settings.chatsView = mode;
            saveSettings();
        },
        get assistant() {
            return assistantEntry();
        },
        withOwner: {
            newChat: chat => afterOpening(chat, () => document.getElementById('option_start_new_chat')?.click()),
            allChats: chat => afterOpening(chat, () => document.getElementById('option_select_chat')?.click()),
            character: chat => showCharacterFromChats(chat),
        },
    }));
    loadStartModules();
    const openPath = (file: string) => {
        const context = ctx();
        if (file === context.getCurrentChatId()) return void (isWide() || closePages());
        void openChatFile({ file_name: file, ...(context.groupId ? { group: context.groupId } : { avatar: context.characters[context.characterId as number]?.avatar }) } as RecentChat);
    };
    definePage('pt-story', storyPage({
        chat: () => ctx().getCurrentChatId() ?? '',
        count: () => ctx().chat?.length ?? 0,
        recap: currentRecap,
        run: recapRun,
        write: writeRecap,
        stop: stopRecap,
        save: saveRecap,
        moments: currentPins,
        goTo: mesId => {
            // On a phone the page covers the chat.
            if (!isWide()) closePages();
            void jumpToMessage(mesId);
        },
        forget: mesId => {
            removePin(mesId);
            refreshOwnPage();
        },
        map: storyMap,
        openPath,
        newPath: () => {
            if (!isWide()) closePages();
            document.querySelector(LAST_MESSAGE_BRANCH)?.click();
        },
        numbers: storyNumbers,
        options: () => ({ ...storyOptions(), memory: playOffered('memory') }),
        memoryTab: drawMemoryTab,
    }));
    setupPlaying({ refreshStory, openToolSettings });
    definePage('pt-create', createPage(createActions()));
    definePage('pt-character', characterPage({
        character: () => {
            const character = targetCharacter();
            if (!character) return null;
            return {
                name: character.name,
                picture: ctx().getThumbnailUrl?.('avatar', character.avatar) ?? `/thumbnail?type=avatar&file=${encodeURIComponent(character.avatar)}`,
                about: aboutCharacter(character),
                favorite: character.fav === true || character.fav === 'true',
                latest: character.chat,
                creator: String(character.data?.creator ?? '').trim(),
                lorebook: String(character.data?.extensions?.world ?? ''),
                tags: (ctx().tagMap?.[character.avatar] ?? [])
                    .map(id => ctx().tags?.find(item => item.id === id))
                    .filter(Boolean)
                    .map(item => ({ id: String(item.id), name: item.name })),
            };
        },
        chats: () => fetchCharacterChats(targetCharacter()?.avatar ?? ''),
        isOpen: fileId => isCurrentCharacter(characterTarget.chid) && ctx().getCurrentChatId?.() === fileId,
        chat: fileId => openCharacterChatFor(characterTarget.chid, { fileId }),
        newChat: () => openCharacterChatFor(characterTarget.chid, { then: () => document.getElementById('option_start_new_chat')?.click() }),
        // SillyTavern's form is filled for this character first, then its Characters page opens straight on
        // it (before the card-only view is checked), so the list never shows for a moment before the editor.
        edit: () => editCharacter(characterTarget.chid, { fromPage: true, open: () => openPage('rightNavHolder') }),
        favorite: () => favoriteCharacter(characterTarget.chid),
        menu: anchor => openCharacterMenu(anchor),
        pickLorebook: () => pickCharacterLorebook(characterTarget.chid),
        // Characters, showing only this tag.
        showTag: id => {
            openPage('rightNavHolder');
            showCharacterList();
            setTimeout(safe(SOURCE, () => filterByTag(id)), 300);
        },
    }));
    definePage('pt-ai', aiPage({
        openPage,
        status: aiStatus,
        quick: aiQuickRows,
        sliders: aiQuickSliders,
        chatCompletion: () => ctx().mainApi === 'openai',
        help: openFirstStart,
        openSamplers: () => openPresetsOn('params'),
        openPrompts: () => openPresetsOn('prompts'),
        assistant: askAboutReplies,
        agent: () => (hasTauriTavernAgent() ? () => openPage(TT_AGENT) : null),
    }));
    const drawerIcon = (name: string) => {
        if (!name) return undefined;
        const mapped = name.startsWith('fa-') ? FA_MAP[name] : name;
        return mapped ? svgIcon(mapped, 'pt-list-row-icon') : ui(name, 'pt-list-row-icon pt-fa-icon');
    };
    definePage('pt-settings', settingsPage({
        openPage,
        openSection: section => openSillyTavernSection(section, 'pt-settings'),
        searchField: () => settingSearchField(SEARCH_PAGES, ownSettingItems, () => (knowsApp() ? words => void openAssistant(HOME, { words }) : null)),
        sillyTavernSections: SETTINGS_SECTIONS,
        tauriTavern: tauriTavernSettings,
        desktop: isWide,
        extensionPages: extensionDrawers,
        iconFor: drawerIcon,
        separateExtensions: () => !!settings.extensionsTab,
        themeName: () => { const theme = currentTheme(); return theme ? (isBuiltInTheme(theme.id) ? t(theme.name) : theme.name) : t('Your theme'); },
        version: VERSION,
    }));
    definePage('pt-extensions', extensionsPage({
        openPage,
        extensionPages: extensionDrawers,
        iconFor: drawerIcon,
    }));
    definePage('pt-lorebooks', lorebooksPage({
        books: allLorebooks,
        pickActive: pickActiveLorebooks,
        openSettings: openLorebookSettings,
        create: () => void newLorebook(),
        createWithHelp: () => (inBooks() ? () => openCreate('lore') : null),
        importBook: () => document.getElementById('world_import_button')?.click(),
        openBook: openLorebook,
    }));
    const appearanceActions = {
        get: (key: string) => (key in LOOK_DEFAULTS ? lookValue(settings, key) : settings[key]),
        set: (key: string, value: unknown, origin?: Element | null) => setAppearance(key, value, origin),
        theme: () => (findTheme(settings.theme) || String(settings.theme).startsWith('st:')) ? String(settings.theme) : 'st',
        yourColors: yourThemeColors,
        stThemes: () => stThemes.list ? stThemes.list.map(raw => ({ raw, theme: themeFromSillyTavern(raw) })).filter((item): item is { raw: StTheme; theme: Theme } => !!item.theme).map(item => ({ ...item, id: `st:${item.raw.name}` })) : null,
        loadStThemes: () => loadSillyTavernThemes(),
        pickTheme,
        importTheme: document.getElementById('ui_preset_import_button') ? (done: () => void) => importSillyTavernTheme(done) : null,
        chatLook: () => { const stStyle = stChatStyleName(); return { look: stStyle ? '' : (settings.chatLook || 'quiet'), stStyle }; },
        pickChatLook,
        moonlit: () => (moonlitInstalled() ? { on: moonlitDraws(), style: moonlitStyles().find(style => style.value === document.querySelector(CHAT_STYLE)?.value)?.label ?? '', color: moonlitColor(), preset: moonlitPresets()?.current ?? '' } : null),
        switchMoonlit,
        pickMoonlitStyle: () => openChoiceSheet({ title: t('Chat style'), options: moonlitStyles(), current: document.querySelector(CHAT_STYLE)?.value ?? '', onPick: pickMoonlitStyle }),
        pickMoonlitPreset: () => {
            const { names, current } = moonlitPresets()!;
            openChoiceSheet({ title: t('Moonlit Echoes preset'), options: names.map(name => ({ value: name, label: name })), current, onPick: pickMoonlitPreset });
        },
        openMoonlit: () => openMoonlitSettings(document.querySelector(CHAT_STYLE)?.value),
        desktop: isWide,
        chatWidth: () => {
            const source = document.getElementById<HTMLInputElement>('chat_width_slider');
            return source ? { min: Number(source.min || 25), max: Number(source.max || 100), value: Number(source.value) } : null;
        },
        setChatWidth: (value: number) => { const source = document.getElementById('chat_width_slider'); if (source) $j()(source).val(value).trigger('input', { forced: true }); },
        avatarShape: () => document.getElementById<HTMLSelectElement>('avatar_style')?.value ?? '',
        setAvatarShape: (value: string) => { const select = document.getElementById<HTMLSelectElement>('avatar_style'); if (select && select.value !== value) $j()(select).val(value).trigger('change'); },
        openBackgrounds: () => openPage('backgrounds-button'),
        barsName,
        openBars: () => openPage('pt-bars'),
        ...lookActions,
        messageSwitches: () => SWITCH_GROUPS.find(group => group.page === 'messages')?.switches ?? [],
        setSwitch,
    };
    definePage('pt-appearance', appearancePage(appearanceActions));
    definePage('pt-display', messagesPage(appearanceActions));
    defineCustomizePages();
    defineBarPages();
    definePage('pt-pocket', pocketTavernPage({
        get: key => !!settings[key],
        set: setSwitch,
        applies: only => only === 'phone' ? !isWide()
            : only === 'vibrate' ? !isWide() && typeof navigator.vibrate === 'function'
                : only === 'gg' ? ggPresent()
                    : only === 'charPage' ? !!settings.charPage
                        : only === 'loreUi' ? lorebookUiOn() : true,
        mode: readMode,
        pickMode: () => openChoiceSheet({
            title: t('Use it on this device'),
            options: Object.entries(DEVICE_MODES).map(([value, label]) => ({ value, label: t(label) })),
            current: readMode(),
            onPick: value => {
                writeMode(value);
                applyState();
                updateStatusLine();
                syncSettingsInputs();
                refreshOwnPage();
            },
        }),
        lorebookUi: () => settings.lorebookUi ?? 'both',
        pick: openChoiceSheet,
        lorebookUis: () => ({
            title: t('Lorebook interface'),
            options: Object.entries(LOREBOOK_UI_MODES).map(([value, label]) => ({ value, label: t(label) })),
            current: settings.lorebookUi ?? 'both',
            onPick: value => {
                settings.lorebookUi = value;
                saveSettings();
                applyState();
                syncSettingsInputs();
                refreshOwnPage();
            },
        }),
        status: statusText,
        useSillyTavernForNow,
        openDraft: () => openPage('pt-draft'),
        openCreateSettings,
        openStorySettings: () => openPage('pt-story-settings'),
        openLoreSettings: () => {
            SUB_PAGES['pt-lore-settings'] = 'pt-pocket';
            openPage('pt-lore-settings');
        },
        openVoice: () => openPage('pt-voice'),
        openSync: () => openPage('pt-sync'),
        syncStatus: () => {
            const snap = getSyncSnapshot();
            if (!snap.connected) return '';
            if (snap.status === 'switching') return t('Switching copy…');
            if (snap.status === 'paused') return t('Normal local copy');
            if (snap.status === 'syncing') return t('Syncing…');
            if (snap.status === 'offline') return snap.pending ? t('Offline ({count})', { count: snap.pending }) : t('Offline');
            if (snap.status === 'error') return t('Sync error');
            if (snap.status === 'pending') return t('{count} pending', { count: snap.pending });
            return t('Synced');
        },
    }));
    definePage('pt-sync', syncPage({
        origin: () => window.location.origin,
        isLocalhost: () => /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname),
        snapshot: getSyncSnapshot,
        onStatus: onSyncStatus,
        connectGitHub: connectGitHubVault,
        connectWebDav: connectWebDavVault,
        connectCode: connectWithPairingCode,
        pairingCode: getPairingCode,
        disconnect: disconnectVault,
        switchToLocal: switchToLocalCopy,
        switchToSynced: switchToSyncedCopy,
        syncNow: () => syncNow({ full: true, silent: false }),
        setPref: setSyncPref,
        exportFullBundle,
        importFullBundle,
        copy: (text: string, label: string) => {
            copyText(text);
            globalThis.toastr?.success?.(t(label), t('Sync across devices'), { timeOut: 1600 });
        },
        notify: (kind, message) => {
            const fn = globalThis.toastr?.[kind];
            fn?.(message, t('Sync across devices'), { timeOut: kind === 'error' ? 4000 : 2200 });
        },
        exportJson: () => JSON.stringify({ pocketTavern: VERSION, settings: structuredClone(settings) }, null, 2),
        importJson: raw => {
            try {
                const parsed = JSON.parse(String(raw || ''));
                const incoming = parsed?.settings && typeof parsed.settings === 'object' ? parsed.settings : parsed;
                if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new Error('Invalid settings');
                const merged = migrateSettings(incoming);
                Object.assign(settings, merged);
                saveSettings();
                applyState();
                syncSettingsInputs();
                refreshOwnPage();
                globalThis.toastr?.success?.(t('Settings imported'), t('Sync across devices'), { timeOut: 1800 });
                return true;
            } catch {
                globalThis.toastr?.error?.(t('Could not read those settings. Check that the JSON is valid.'), t('Sync across devices'));
                return false;
            }
        },
        openLink: (url: string | URL | undefined) => window.open(url, '_blank', 'noopener'),
        confirm: async text => {
            const context = ctx();
            const answer = await context.callGenericPopup(h('div', { raw: text }), context.POPUP_TYPE.CONFIRM);
            return answer === context.POPUP_RESULT.AFFIRMATIVE || answer === true;
        },
    }));
    setupDraft({ context: ctx, settings: () => settings, save: saveSettings, openRefine: openDraftRefine, onBusyChange: () => syncTypingIndicator(), onVoiceCancel: onVoiceChatReset });
    definePage('pt-draft', draftSettingsPage({
        sections: DRAFT_SECTIONS,
        settings: draftSettings,
        set: (key, value) => {
            (draftSettings() as Record<string, unknown>)[key] = value;
            saveDraftSettings();
        },
        pick: openChoiceSheet,
        profiles: profileNames,
        builtIn: builtInInstruction,
        preview: () => openDraftPreview().catch(error => console.warn('[Pocket Tavern]', 'Draft helper: could not build the preview.', error)),
        reset: () => {
            resetDraftSettings();
            refreshOwnPage();
            globalThis.toastr?.success?.(t('Settings reset'), t('Draft helper'), { timeOut: 1500 });
        },
        standalone: standaloneInstalled,
        enabled: () => !!settings.draftHelper,
        setEnabled: on => setAppearance('draftHelper', on),
    }));
    defineLorePages(() => setSwitch(SWITCHES.find(item => item.key === 'lorePages')!, !settings.lorePages));
    defineOptionPages(key => setSwitch(SWITCHES.find(item => item.key === key)!, !settings[key]));
    definePage('pt-voice', voiceSettingsPage({
        enabled: () => !!settings.voiceInput,
        setEnabled: on => {
            settings.voiceInput = on;
            saveSettings();
            applyState();
            syncSettingsInputs();
        },
        get: () => settings.voice || {},
        set: (key, value) => {
            settings.voice = { ...(settings.voice || {}), [key]: value };
            saveSettings();
            if (key === 'engine' || key === 'language') onVoiceChatReset();
        },
        setMany: patch => {
            settings.voice = { ...(settings.voice || {}), ...patch };
            saveSettings();
        },
        reset: () => {
            settings.voice = {};
            saveSettings();
            globalThis.toastr?.success?.(t('Settings reset'), t('Voice input'), { timeOut: 1500 });
        },
        pick: openChoiceSheet,
        refresh: refreshOwnPage,
    }));
    definePage('pt-about', aboutPage({
        version: VERSION,
        openFirstStart,
        openWhatsNew: () => openWhatsNew(),
        updatePocketTavern: row => updatePocketTavern(row as HTMLButtonElement),
        olderVersions: () => openPage('pt-versions'),
        sillyTavernUpdates: () => inTauriTavern() ? null : () => openSillyTavernUpdates(),
        installApp: () => isStandalone() || inTauriTavern() ? null : () => installApp(),
        openLink: url => window.open(url, '_blank', 'noopener'),
    }));
    definePage('pt-versions', versionsPage({
        version: VERSION,
        versions: VERSIONS,
        pick: (version, row) => void pickVersion(version, row),
    }));
    onPageChange(() => {
        currentShell()?.update();
        scheduleHistorySync();
        ensureHome();
    });
}
