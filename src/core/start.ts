// Start-up (AGENTS.md → Rules, 10): waits for SillyTavern, loads the settings, wires every part, listens to
// SillyTavern's events, and starts, pauses, stops and resumes Pocket Tavern for src/main.ts and src/core/lifecycle.ts.
import { assistantShows } from './assistant.ts';
import { talkMoved, topicNow } from '../features/assistant/talk.ts';
import { setLocale, applyLanguage } from './i18n.ts';
import type { Topic } from '../features/assistant/topic.ts';
import { IS_IOS, isTypingField, resolveLayout } from '../shell/layout.ts';
import { flushBook, loreSaved } from '../features/lore/book.ts';
import { refreshOwnPage } from '../shell/page.ts';
import { showBackPill } from '../shell/native.ts';
import { restartAll } from './lifecycle.ts';
import { foldLongMessages, markSingleVersions, onStreamToken, syncTypingIndicator, updateJump } from '../views/messages.ts';
import { syncCharAccent } from '../features/char-accent.ts';
import { syncChatCover } from '../features/chat-cover.ts';
import { reconcilePinsOnDelete, syncPinnedMarks } from '../features/message-pins.ts';
import { refreshAiPage, syncPresetTabs } from '../st/ai.ts';
import { onNativeSelectMode } from '../st/character-select.ts';
import { clearCharacterChatsCache, onCardPeekPress, onCharacterTap, onExportClick } from '../st/characters.ts';
import { chatClosed, chatsHome, endStartWindow, fadeInChat, forgetChat, markChatsChanged, refreshChatsHome, syncChatsHome } from '../shell/chats-home.ts';
import { currentShell } from '../shell/app-shell.ts';
import { closePages, currentPageId } from '../shell/pages.ts';
import { onPopState } from '../shell/history.ts';
import { currentSheet, noteSheetOrigin } from '../shell/sheet.ts';
import { markMissingAvatars, onAvatarError } from '../features/missing-avatars.ts';
import { updatePersonaButton } from '../views/message-box.ts';
import { holdAtNewest, primeChatSizes } from '../features/chat-scroll.ts';
import { loadMeterFromHistory, meter, onPromptReady, renderMeter } from '../features/context-ring.ts';
import { sceneSwiped, syncScene } from '../features/scene.ts';
import { closeChatFinder } from '../features/chat-finder.ts';
import { clearDraft, restoreDraft } from '../features/drafts.ts';
import { applyPendingAnimated } from '../features/pictures.ts';
import { onEditorMaximizeClick } from '../features/fullscreen-editor.ts';
import { dropTranslation, onWandTranslateClick, queueAutoTranslate } from '../features/translate.ts';
import { onVoiceChatReset } from '../features/voice/voice.ts';
import { guardKeyboard } from '../shell/focus-guard.ts';
import { onComposerInput, onInputHistoryClick } from '../compat/input-history.ts';
import { onMoonlitClick } from '../compat/moonlit-echoes.ts';
import { syncWandShortcut } from '../st/lorebooks.ts';
import { buildSettings, extnav, maybeShowDesktopNotice, maybeShowWhatsNew } from '../st/settings.ts';
import { offerFirstStart, refreshFirstStart } from '../shell/first-start.ts';
import { active, ctx, EXTENSION_ROOT, isWide, loadSettings, LOG, setPaused, settings, shouldBeActive } from './state.ts';
import { HOTSWAP_ENABLED } from '../st/selectors.ts';
import { applyState, chatLoading, newestFirst, onGenerating, onScreenChange, onStrayScroll, scheduleIosViewport, setFeatureClasses, syncConnectionBanner, syncIosViewport } from './activation.ts';
import { setupAiScreenHelpers, setupCharacterScreens, setupCompat, setupFeatures, setupLorebookHelpers, setupMessageView, setupPersonaScreens, setupSettingsHelpers, setupStart } from './wiring.ts';
import { refreshStory, registerOwnPages } from './own-pages.ts';
import { preloadExtensions } from './preload.ts';
import { olderVersion, stepAside, takeBackSettings } from '../features/older-versions.ts';
import { EXTENSION_NAME } from './root.ts';
import { endEarly, startEarly } from '../shell/early.ts';
import { safe } from './lifecycle.ts';

const SOURCE = 'start';

/**
 * Finds Pocket Tavern's own stylesheet, and with it guards against hook-only module imports while Pocket Tavern is
 * disabled in SillyTavern (issue #35): when SillyTavern updates a disabled extension, it calls
 * `import(index.js)` to invoke `hooks.update` without ever loading the stylesheet. Booting then would inject unstyled
 * DOM into vanilla SillyTavern.
 */
function ownStylesheetLink() {
    const want = new URL('dist/style.css', EXTENSION_ROOT).pathname;
    return [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].find(link => {
        try { return new URL(link.href, location.href).pathname === want; } catch { return false; }
    }) ?? null;
}

function init() {
    if (!globalThis.SillyTavern?.getContext || !(globalThis as { jQuery?: unknown }).jQuery) {
        console.warn(LOG, 'SillyTavern context is not available; extension not started.');
        return;
    }
    const listed: unknown = ctx().extensionSettings?.disabledExtensions;
    const disabled: string[] = Array.isArray(listed) ? listed : [];
    if (EXTENSION_NAME && disabled.includes(EXTENSION_NAME)) {
        console.info(LOG, 'Extension is disabled in SillyTavern; skipping activation.');
        return;
    }
    const styleLink = ownStylesheetLink();
    if (!styleLink) {
        console.info(LOG, 'Stylesheet is not loaded (hook-only import); skipping activation.');
        return;
    }
    if (olderVersion) {
        console.info(LOG, `Version ${olderVersion} runs instead; this one waits.`);
        setLocale(ctx().getCurrentLocale?.() ?? navigator.language);
        stepAside(styleLink);
        return;
    }
    takeBackSettings();
    preloadExtensions(disabled).catch(() => {});
    loadSettings();
    setupSettingsHelpers();
    setupLorebookHelpers();
    setupMessageView();
    setupCharacterScreens();
    setupCompat();
    setupPersonaScreens();
    setupStart();
    setupFeatures();
    setupAiScreenHelpers();
    registerOwnPages({ useSillyTavernForNow });
    // Pick the language before anything is drawn.
    setLocale(ctx().getCurrentLocale?.() ?? navigator.language);
    buildSettings();
    // On fresh mid-session install, wait until the stylesheet finishes loading before activating the UI (issue #35).
    if (styleLink.sheet) {
        applyState();
        if (active && settings.appShell && !ctx().powerUserSettings?.auto_load_chat) startEarly();
    } else {
        let applied = false;
        const activate = safe(SOURCE, () => {
            if (applied) return;
            applied = true;
            applyState();
        });
        styleLink.addEventListener('load', activate, { once: true });
        styleLink.addEventListener('error', activate, { once: true });
        window.setTimeout(activate, 3000);
    }

    let resizeTimer = 0;
    let lastWidth = window.innerWidth;
    const reevaluate = () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(safe(SOURCE, () => {
            // Only the height changed (the keyboard on Android opens and closes like this) and nothing
            // it decides would change: the classes are enough, not the whole pass over pages and the chat.
            const sameWidth = window.innerWidth === lastWidth;
            lastWidth = window.innerWidth;
            const nextActive = shouldBeActive();
            if (!active && !nextActive) return;
            const wideNow = active && settings.appShell && resolveLayout(settings.layout) === 'desktop';
            if (sameWidth && nextActive === active && wideNow === isWide()) {
                setFeatureClasses();
                syncIosViewport();
                return;
            }
            applyState();
        }), 150);
    };
    window.addEventListener('resize', safe(SOURCE, reevaluate));
    window.addEventListener('orientationchange', safe(SOURCE, reevaluate));
    window.addEventListener('popstate', safe(SOURCE, onPopState));
    window.addEventListener('scroll', safe(SOURCE, onStrayScroll), { passive: true });
    window.addEventListener('resize', safe(SOURCE, onScreenChange));
    if (IS_IOS && window.visualViewport) {
        window.visualViewport.addEventListener('resize', safe(SOURCE, scheduleIosViewport));
        window.visualViewport.addEventListener('scroll', safe(SOURCE, scheduleIosViewport));
        document.addEventListener('focusin', safe(SOURCE, scheduleIosViewport));
        document.addEventListener('focusout', safe(SOURCE, () => setTimeout(safe(SOURCE, scheduleIosViewport), 50)));
    }
    document.addEventListener('click', safe(SOURCE, noteSheetOrigin), true);
    document.addEventListener('click', safe(SOURCE, onInputHistoryClick), true);
    document.addEventListener('click', safe(SOURCE, onMoonlitClick), true);
    document.addEventListener('input', safe(SOURCE, onComposerInput), true);
    document.addEventListener('error', safe(SOURCE, onAvatarError), true);
    document.addEventListener('click', safe(SOURCE, event => extnav.onClick(event)), true);
    document.addEventListener('click', safe(SOURCE, onExportClick), true);
    document.addEventListener('click', safe(SOURCE, onEditorMaximizeClick), true);
    document.addEventListener('click', safe(SOURCE, onCharacterTap), true);
    document.addEventListener('click', safe(SOURCE, onCardPeekPress), true);
    document.addEventListener('pointerdown', safe(SOURCE, onCardPeekPress), true);
    // A tap on a button takes the focus from the field before the tap lands. The tabs come back after it, or they would
    // stand under the finger and take it (the page arrows in Characters, with the keyboard up).
    const checkSoon = safe(SOURCE, () => setTimeout(safe(SOURCE, () => currentShell()?.checkKeyboard()), 50));
    document.addEventListener('focusin', safe(SOURCE, event => {
        if (isTypingField(event.target as Element)) currentShell()?.checkKeyboard();
        else checkSoon();
    }));
    document.addEventListener('focusout', checkSoon);

    // Leaving the page or the app: what is being written in a lorebook is saved first.
    document.addEventListener('visibilitychange', safe(SOURCE, () => {
        if (document.visibilityState === 'hidden') void flushBook();
    }));

    const { eventSource, event_types } = ctx();
    if (event_types.WORLDINFO_UPDATED) eventSource?.on?.(event_types.WORLDINFO_UPDATED, loreSaved);
    const refreshShell = () => currentShell()?.update();
    eventSource?.on?.(event_types.APP_READY, safe(SOURCE, () => {
        buildSettings();
        applyState();
        // SillyTavern puts back the last message box text on load; sort it into the right chat.
        restoreDraft();
        applyLanguage(active, ctx().getCurrentLocale?.() ?? navigator.language);
        void offerFirstStart().then(shown => { if (!shown && !maybeShowDesktopNotice()) maybeShowWhatsNew(); });
        // SillyTavern reopens a locked panel shortly after it is ready; look again while it does.
        chatsHome.startUntil = Date.now() + 4000;
        for (const delay of [400, 1000, 2000, 3500]) setTimeout(safe(SOURCE, () => syncChatsHome(false)), delay);
        setTimeout(safe(SOURCE, endStartWindow), 4000);
        endEarly();
    }));
    if (event_types.CHARACTER_GROUP_OVERLAY_STATE_CHANGE_AFTER) eventSource?.on?.(event_types.CHARACTER_GROUP_OVERLAY_STATE_CHANGE_AFTER, safe(SOURCE, onNativeSelectMode));
    for (const name of ['CHARACTER_EDITED', 'CHARACTER_PAGE_LOADED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, () => applyPendingAnimated()));
    }
    for (const name of ['ONLINE_STATUS_CHANGED', 'CHAT_CHANGED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, syncConnectionBanner));
    }
    for (const name of ['ONLINE_STATUS_CHANGED', 'MAIN_API_CHANGED', 'CHATCOMPLETION_SOURCE_CHANGED', 'CHATCOMPLETION_MODEL_CHANGED', 'PRESET_CHANGED', 'OAI_PRESET_CHANGED_AFTER', 'CONNECTION_PROFILE_LOADED', 'SETTINGS_UPDATED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, refreshAiPage));
    }
    for (const name of ['ONLINE_STATUS_CHANGED', 'CHATCOMPLETION_MODEL_CHANGED', 'CHARACTER_PAGE_LOADED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, refreshFirstStart));
    }
    if (event_types.MAIN_API_CHANGED) {
        eventSource?.on?.(event_types.MAIN_API_CHANGED, safe(SOURCE, () => setTimeout(safe(SOURCE, () => {
            syncPresetTabs();
            currentShell()?.syncPromptsControls();
        }), 0)));
    }
    // After SillyTavern has finished switching (or closing) the chat.
    // CHAT_CHANGED can fire more than once for the same chat (AGENTS.md → Known traps): only fade on a real switch.
    let lastChatKey: string | null = null;
    if (event_types.CHAT_CHANGED) eventSource?.on?.(event_types.CHAT_CHANGED, safe(SOURCE, () => {
        if (ctx().getCurrentChatId?.() === undefined) {
            chatClosed();
        }
        newestFirst?.chatChanged();
        setTimeout(safe(SOURCE, () => syncChatsHome()), 0);
        const context = ctx();
        // A group chat has no CHAT_LOADED: SillyTavern says it changed once its messages are in, even when there are none.
        if (context.groupId) chatLoading?.loaded();
        else chatLoading?.done();
        const key = `${context.groupId ?? ''}|${context.characterId ?? ''}|${context.getCurrentChatId?.() ?? ''}`;
        if (key !== lastChatKey) {
            lastChatKey = key;
            fadeInChat();
        }
    }));
    if (event_types.CHAT_LOADED) eventSource?.on?.(event_types.CHAT_LOADED, safe(SOURCE, () => chatLoading?.loaded()));
    for (const name of ['CHARACTER_EDITED', 'CHARACTER_DELETED', 'CHARACTER_RENAMED', 'CHAT_CHANGED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, () => {
            if (active && currentPageId() === 'pt-character') setTimeout(safe(SOURCE, refreshOwnPage), 200);
        }));
    }
    // What was said with the assistant about a character follows its file, and goes with it.
    if (event_types.CHARACTER_RENAMED) eventSource?.on?.(event_types.CHARACTER_RENAMED, safe(SOURCE, (from: string, to: string) => talkMoved({ kind: 'character', id: from }, to)));
    if (event_types.CHARACTER_DELETED) eventSource?.on?.(event_types.CHARACTER_DELETED, safe(SOURCE, (gone?: { character?: { avatar?: string } }) => {
        if (gone?.character?.avatar) talkMoved({ kind: 'character', id: gone.character.avatar }, '');
    }));
    // The same for a chat; and a talk about the open chat follows to the next one.
    const chatOf = (file: unknown): Topic => ({ kind: 'chat', id: String(file ?? '').replace(/\.jsonl$/, '') });
    const redrawTalk = () => { if (active && topicNow().kind === 'chat' && assistantShows()) refreshOwnPage(); };
    if (event_types.CHAT_RENAMED) eventSource?.on?.(event_types.CHAT_RENAMED, safe(SOURCE, (names?: { oldFileName?: string; newFileName?: string }) => {
        if (!names?.oldFileName || !names.newFileName) return;
        talkMoved(chatOf(names.oldFileName), chatOf(names.newFileName).id);
        redrawTalk();
    }));
    for (const name of ['CHAT_DELETED', 'GROUP_CHAT_DELETED']) if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, (file?: string) => { if (file) talkMoved(chatOf(file), ''); }));
    eventSource?.on?.(event_types.CHAT_CHANGED, safe(SOURCE, (id?: string) => { if (topicNow().id !== id) redrawTalk(); }));
    for (const name of ['CHAT_DELETED', 'GROUP_CHAT_DELETED', 'CHAT_RENAMED', 'CHAT_CREATED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, (what?: string | { oldFileName?: string }) => {
            clearCharacterChatsCache();
            if (name === 'CHAT_CREATED') markChatsChanged();
            else forgetChat(typeof what === 'string' ? what : what?.oldFileName);
            refreshChatsHome();
        }));
    }
    // What a chat's row shows changed; Chats asks the server again when it is next drawn.
    for (const name of ['MESSAGE_SENT', 'MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'CHARACTER_DELETED', 'CHARACTER_RENAMED', 'GROUP_UPDATED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, () => markChatsChanged(name === 'CHARACTER_RENAMED')));
    }
    // Voice input belongs to the message box, which stays when SillyTavern reloads the same chat: only a switch ends it.
    let voiceChatKey: string | null = null;
    eventSource?.on?.(event_types.CHAT_CHANGED, safe(SOURCE, () => {
        clearCharacterChatsCache();
        applyPendingAnimated();
        currentSheet()?.refresh();
        currentShell()?.onChatChanged();
        syncCharAccent();
        syncChatCover();
        syncScene();
        if (document.body.dataset.generating !== 'true') onGenerating(false);
        else syncTypingIndicator();
        guardKeyboard();
        restoreDraft();
        const chatKey = `${ctx().groupId ?? ''}|${ctx().characterId ?? ''}|${ctx().getCurrentChatId?.() ?? ''}`;
        if (chatKey !== voiceChatKey) {
            voiceChatKey = chatKey;
            onVoiceChatReset();
        }
        // A new chat starts at the bottom; hide the jump button until you scroll up.
        setTimeout(safe(SOURCE, updateJump), 300);
        // After the messages (and folding, 200 ms) are in.
        primeChatSizes(400);
        holdAtNewest();
    }));
    if (event_types.MORE_MESSAGES_LOADED) eventSource?.on?.(event_types.MORE_MESSAGES_LOADED, safe(SOURCE, () => primeChatSizes(400)));
    if (event_types.MESSAGE_SENT) eventSource?.on?.(event_types.MESSAGE_SENT, safe(SOURCE, () => {
        clearDraft();
        onVoiceChatReset();
    }));
    // Folded messages follow whatever changes in the chat (skip GENERATION_STARTED: nothing in #chat changed yet).
    let chatTimer = 0;
    const chatChanged = () => {
        if (!active) return;
        markSingleVersions();
        window.clearTimeout(chatTimer);
        chatTimer = window.setTimeout(safe(SOURCE, () => {
            foldLongMessages();
            markMissingAvatars();
            syncPinnedMarks();
            refreshStory();
        }), 220);
    };
    if (event_types.MESSAGE_DELETED) {
        eventSource?.on?.(event_types.MESSAGE_DELETED, safe(SOURCE, () => {
            // The last message deleted leaves an empty chat, not one that is loading.
            if (!ctx().chat?.length) chatLoading?.loaded();
            if (active) reconcilePinsOnDelete();
        }));
    }
    for (const name of ['MESSAGE_RECEIVED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_EDITED', 'CHARACTER_MESSAGE_RENDERED', 'USER_MESSAGE_RENDERED', 'MORE_MESSAGES_LOADED', 'GENERATION_ENDED', 'GENERATION_STOPPED', 'CHAT_CHANGED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, chatChanged));
    }
    for (const name of ['CHAT_COMPLETION_PROMPT_READY', 'GENERATE_AFTER_COMBINE_PROMPTS']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, onPromptReady));
    }
    if (event_types.GENERATION_STARTED) {
        eventSource?.on?.(event_types.GENERATION_STARTED, safe(SOURCE, (type, _params, dryRun) => {
            meter.live = !dryRun && type !== 'quiet';
        }));
    }
    // When a reply is done (or a message goes away), read the ring again from SillyTavern's own
    // record of the last prompt: the same numbers as its Prompt popup, with the breakdown.
    for (const name of ['GENERATION_ENDED', 'GENERATION_STOPPED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED']) {
        if (!event_types[name]) continue;
        eventSource?.on?.(event_types[name], safe(SOURCE, () => {
            meter.live = false;
            if (!active || !settings.contextMeter) return;
            clearTimeout(meter.timer);
            meter.timer = window.setTimeout(safe(SOURCE, loadMeterFromHistory), 400);
        }));
    }
    if (event_types.CHAT_CHANGED) {
        eventSource?.on?.(event_types.CHAT_CHANGED, safe(SOURCE, () => {
            meter.used = 0;
            meter.breakdown = null;
            renderMeter();
            closeChatFinder();
            // SillyTavern loads the chat's prompt records a moment after the chat.
            setTimeout(safe(SOURCE, loadMeterFromHistory), 900);
            updatePersonaButton();
        }));
    }
    // The persona button follows persona changes, renames and new pictures.
    for (const name of ['PERSONA_CHANGED', 'PERSONA_RENAMED', 'PERSONA_UPDATED', 'SETTINGS_UPDATED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, () => setTimeout(safe(SOURCE, updatePersonaButton), 50)));
    }
    // A new reply has its own record; the ring's details follow it.
    if (event_types.GENERATION_ENDED) {
        eventSource?.on?.(event_types.GENERATION_ENDED, safe(SOURCE, () => {
            meter.breakdown = null;
        }));
    }
    // Keep new, edited and swiped messages in the chat's translated language.
    for (const name of ['CHARACTER_MESSAGE_RENDERED', 'USER_MESSAGE_RENDERED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, id => queueAutoTranslate(id)));
    }
    if (event_types.MESSAGE_SWIPED) eventSource?.on?.(event_types.MESSAGE_SWIPED, safe(SOURCE, sceneSwiped));
    for (const name of ['MESSAGE_EDITED', 'MESSAGE_SWIPED']) {
        if (event_types[name]) {
            eventSource?.on?.(event_types[name], safe(SOURCE, id => {
                dropTranslation(id);
                queueAutoTranslate(id);
            }));
        }
    }
    // GENERATION_STARTED fires even when a slash command (e.g. /cleanallswipes, issue #40) aborts
    // generation before it begins and never emits GENERATION_ENDED. GENERATION_AFTER_COMMANDS fires
    // only for real generations that proceed past slash commands.
    const genStartEvent = event_types.GENERATION_AFTER_COMMANDS || event_types.GENERATION_STARTED;
    if (genStartEvent) eventSource?.on?.(genStartEvent, safe(SOURCE, (type, _options, dryRun) => {
        // Dry runs (prompt token counts) start but never end; they aren't replies.
        if (!dryRun) onGenerating(true, type);
    }));
    if (event_types.STREAM_TOKEN_RECEIVED) eventSource?.on?.(event_types.STREAM_TOKEN_RECEIVED, safe(SOURCE, onStreamToken));
    for (const name of ['GENERATION_ENDED', 'GENERATION_STOPPED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, () => onGenerating(false)));
    }
    for (const name of ['ONLINE_STATUS_CHANGED', 'CHARACTER_EDITED', 'CHARACTER_RENAMED', 'GROUP_UPDATED', 'SETTINGS_UPDATED']) {
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, refreshShell));
    }
    document.addEventListener('click', safe(SOURCE, onWandTranslateClick), true);
    document.querySelector(HOTSWAP_ENABLED)?.addEventListener('change', safe(SOURCE, refreshChatsHome));
    // The wand menu can be (re)built after extensions load.
    setTimeout(safe(SOURCE, syncWandShortcut), 1500);
    setTimeout(safe(SOURCE, syncWandShortcut), 5000);
}

/** Steps aside for this visit: every class, node and layer goes, like turning Pocket Tavern off. */
function pause() {
    setPaused(true);
    if (settings) applyState();
}

/** The lifecycle's stop (after an error): steps aside, with the Back pill to try again. */
function stopApp() {
    pause();
    showBackPill(() => restartAll());
}

/**
 * Starts Pocket Tavern (called by src/main.ts through the lifecycle) and returns its stop.
 * If starting throws halfway, it steps aside before passing the error on.
 */
export function startApp() {
    try {
        init();
    } catch (error) {
        stopApp();
        throw error;
    }
    return stopApp;
}

/** After a restart: it already started once, so it only comes back. */
export function resumeApp() {
    setPaused(false);
    if (settings) applyState();
    return stopApp;
}

/** Settings → Use SillyTavern for now: SillyTavern's own screens for this visit, and the Back pill. */
export function useSillyTavernForNow() {
    closePages();
    pause();
    showBackPill(() => {
        setPaused(false);
        applyState();
    });
}
