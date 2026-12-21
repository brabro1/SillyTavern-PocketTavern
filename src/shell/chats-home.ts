// The Chats home (DESIGN.md → Chats): the Chats page's recent and pinned chats, its search over everything
// (chats, characters, lorebooks, settings), SillyTavern's welcome screen kept in step, and opening a chat from there.
// The page itself is src/views/chats.ts; this file feeds it from SillyTavern.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { characterLibraryOpen } from '../compat/character-library.ts';
import { currentShell } from './app-shell.ts';
import { refreshOwnPage } from './page.ts';
import { enter } from './moves.ts';
import { activeTabs, closePages, currentPageId, drawerById, extensionDrawers, openPage, pageInfo } from './pages.ts';
import { openChatRowMenu } from '../st/chat-history.ts';
import { CHAT, LOREBOOK_PICKER, STOP_BUTTON, WELCOME_RECENT_CHATS } from '../st/selectors.ts';
import { isShown } from './history.ts';
import { syncCharAccent } from '../features/char-accent.ts';
import { syncChatCover } from '../features/chat-cover.ts';
import { fullPicture } from '../features/pictures.ts';
import { lookValue } from '../themes/customize.ts';
import { openLorebook } from '../st/lorebooks.ts';
import { revealSetting, SEARCH_PAGES, settingItems } from '../st/settings.ts';
import { chatsWelcome } from '../views/chats.ts';
import { parseChatTime } from '../ui/chat-row.ts';
import { safe } from '../core/lifecycle.ts';
import { VERSION } from '../../changelog.ts';

import type { AppDeps } from '../core/deps.ts';
import type { RecentChat } from '../ui/chat-row.ts';
const SOURCE = 'chats home';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context' | 'isWide' | 'settings' | 'renameCurrentChat'> = null!;

export function setupChatsHome(supplied: typeof deps) {
    deps = supplied;
}

export async function lorebookNames() {
    try {
        const module = await import('/scripts/world-info.js');
        return Array.isArray(module.world_names) ? module.world_names : [];
    } catch {
        return Array.from(document.querySelectorAll(`${LOREBOOK_PICKER} option`)).map(option => option.textContent.trim()).filter(Boolean);
    }
}

export function allSettingItems() {
    const items = [];
    for (const pageId of SEARCH_PAGES) {
        const root = document.querySelector(`#${pageId} > .drawer-content`);
        if (!root) continue;
        const page = t(pageInfo(drawerById(pageId)!).title);
        for (const item of settingItems(root)) items.push({ ...item, pageId, page });
    }
    return items;
}

/**
 * Opens a group, then one of its chats, the way SillyTavern's own start screen does. Its openGroupChat() only
 * switches chats inside the group that is already open: called from the welcome screen or from another chat it
 * loaded the messages without selecting the group, so the chat never opened (issue #43), and from a character's
 * chat the group's messages showed under that character.
 * @param [chatId] a chat of that group; without one, the group's current chat
 * @returns whether the group is open now
 */
export async function openGroup(groupId: string | number, chatId?: string): Promise<boolean> {
    const context = deps.context();
    const group = context.groups?.find(item => String(item.id) === String(groupId));
    if (!group) return false;
    const module = await import('/scripts/group-chats.js');
    if (String(context.groupId) !== String(group.id)) await module.openGroupById(group.id);
    if (String(deps.context().groupId) !== String(group.id)) return false; // SillyTavern is busy (a reply, or saving)
    try {
        const script = await import('/script.js');
        script.setActiveGroup?.(group.id);
        deps.context().saveSettingsDebounced?.();
    } catch {
        // Only remembers the group for the next start; opening worked already.
    }
    if (chatId && group.chats?.includes(chatId) && deps.context().getCurrentChatId?.() !== chatId) await module.openGroupChat(group.id, chatId);
    return true;
}

export async function openChatFile(chat: RecentChat) {
    const context = deps.context();
    const file = String(chat.file_name ?? '').replace(/\.jsonl$/, '');
    if (isOpenChat(chat)) {
        if (!deps.isWide() || !keepChatsPanel()) closePages();
        return true;
    }
    if (!keepChatsPanel()) closePages();
    if (chat.group) return openGroup(chat.group, file);
    const id = context.characters.findIndex(character => character.avatar === chat.avatar);
    if (id === -1) return false;
    // Skip selectCharacterById when this character is already open (avoids double-loading their default chat).
    const sameChar = !context.groupId && String(context.characterId) === String(id);
    if (sameChar) {
        await context.openCharacterChat?.(file);
        return true;
    }
    await context.selectCharacterById(id);
    if (deps.context().getCurrentChatId?.() !== file) await deps.context().openCharacterChat?.(file);
    return true;
}

export const chatsHome = {
    observer: null as MutationObserver | null,
    timer: 0,
    empty: null as HTMLElement | null,
    pinned: null as RecentChat[] | null,
    recent: [] as RecentChat[],
    recentLoaded: false,
    recentLoading: false,
    noChat: null as boolean | null,
    homeTimer: 0,
    leaving: false,
    leaveTimer: 0,
    startUntil: Date.now() + 20000,
    welcome: null as typeof import('/scripts/welcome-screen.js') | null,
    version: '',
};

/**
 * The first seconds after SillyTavern is ready: it may reopen its locked Characters panel, which Pocket
 * Tavern closes again. html.pt-starting keeps that panel invisible meanwhile (styles/st/chat.css), so it
 * never flashes. Ends after 4 s, or as soon as you pick a place yourself.
 */
export function endStartWindow() {
    chatsHome.startUntil = 0;
    document.documentElement.classList.remove('pt-starting');
}

/** SillyTavern's Assistant (its start screen's) and its version text, for the Chats page and the welcome. */
export function loadStartModules() {
    import('/scripts/welcome-screen.js').then(module => {
        chatsHome.welcome = module;
        if (deps?.active() && deps.context().getCurrentChatId?.() === undefined) syncChatsWelcome();
    }).catch(() => {});
    import('/script.js').then(module => {
        chatsHome.version = String(module.displayVersion ?? '');
        if (deps?.active() && deps.context().getCurrentChatId?.() === undefined) syncChatsWelcome();
    }).catch(() => {});
}

/** The Assistant row: SillyTavern's own permanent Assistant chat (it creates the Assistant if needed). */
export function assistantEntry() {
    const module = chatsHome.welcome;
    if (typeof module?.openPermanentAssistantChat !== 'function') return null;
    const avatarFile = module.getPermanentAssistantAvatar?.();
    const exists = avatarFile && deps.context().characters?.some(character => character.avatar === avatarFile);
    return {
        picture: exists ? `/thumbnail?type=avatar&file=${encodeURIComponent(avatarFile)}` : 'img/logo.png',
        open: () => {
            if (!keepChatsPanel()) closePages();
            module.openPermanentAssistantChat();
        },
    };
}

/** Opens this chat (unless it is open), then runs `run` once SillyTavern has switched to it. */
export async function afterOpening(chat: RecentChat, run: () => void) {
    if (isOpenChat(chat)) {
        run();
        return;
    }
    const opened = await openChatFile(chat);
    if (!opened) return;
    window.setTimeout(safe(SOURCE, run), 150);
}

/** SillyTavern's pinned chats (its start screen keeps them in account storage): read only. */
async function loadPinnedChats() {
    try {
        const { accountStorage } = await import('/scripts/util/AccountStorage.js');
        const state = JSON.parse(accountStorage.getItem('pinnedChats') || '{}');
        chatsHome.pinned = state && typeof state === 'object' ? Object.values(state) as RecentChat[] : [];
    } catch {
        chatsHome.pinned = [];
    }
    return chatsHome.pinned;
}

const sameChat = (a: RecentChat, b: RecentChat) => a.file_name === b.file_name && ((a.group && String(a.group) === String(b.group)) || (!a.group && a.avatar === b.avatar));

export function isPinnedChat(chat: RecentChat) {
    return (chatsHome.pinned ?? []).some(pin => sameChat(pin, chat));
}

/** Recent chats, pinned first (SillyTavern's own endpoint, as its start screen asks for them). */
export async function recentChatsForHome() {
    chatsHome.recentLoading = true;
    const pinned = await loadPinnedChats();
    try {
        const response = await fetch('/api/chats/recent', {
            method: 'POST',
            headers: deps.context().getRequestHeaders?.() ?? { 'Content-Type': 'application/json' },
            body: JSON.stringify({ max: 200, pinned }),
            cache: 'no-cache',
        });
        const list = response.ok ? await response.json() : [];
        const context = deps.context();
        const hasOwners = (context.characters?.length ?? 0) > 0 || (context.groups?.length ?? 0) > 0;
        // Like the start screen: only chats whose character or group still exists.
        const filtered = (Array.isArray(list) ? list : []).filter(chat => (chat.group
            ? context.groups?.some(group => String(group.id) === String(chat.group))
            : context.characters?.some(character => character.avatar === chat.avatar)));
        chatsHome.recent = filtered;
        // If characters have not finished loading yet on startup, keep recentLoaded false so we retry once they arrive.
        chatsHome.recentLoaded = response.ok && (hasOwners || !Array.isArray(list) || list.length === 0);
        if (context.getCurrentChatId?.() === undefined) syncChatsWelcome();
        return filtered;
    } catch {
        return [];
    } finally {
        chatsHome.recentLoading = false;
    }
}

export function chatOwner(chat: RecentChat) {
    const context = deps.context();
    if (chat.group) return { name: context.groups?.find(group => String(group.id) === String(chat.group))?.name ?? t('Group chat') };
    const character = context.characters?.find(item => item.avatar === chat.avatar);
    return { name: character?.name ?? '', picture: chat.avatar ? `/thumbnail?type=avatar&file=${encodeURIComponent(chat.avatar)}` : undefined };
}

function chatFileId(chat: RecentChat) {
    return String(chat.file_name ?? '').replace(/\.jsonl$/, '');
}

export function isOpenChat(chat: RecentChat) {
    const context = deps.context();
    if (context.getCurrentChatId?.() !== chatFileId(chat)) return false;
    if (chat.group) return String(context.groupId) === String(chat.group);
    return context.characters?.[context.characterId as number]?.avatar === chat.avatar;
}

/**
 * Opening a chat from the Chats page keeps the page: on desktop it stays in the panel beside the chat;
 * on a phone it makes way once the chat has opened (syncChatsHome), so nothing flashes in between.
 */
export function keepChatsPanel() {
    return currentPageId() === 'pt-chats';
}

/** SillyTavern's own start-screen row for a chat, when its start screen is drawn (no chat open). */
function startScreenRow(chat: RecentChat) {
    const file = chatFileId(chat);
    return [...document.querySelectorAll(WELCOME_RECENT_CHATS)].find(row => row.dataset.file === file
        && (chat.group ? row.dataset.group === String(chat.group) : row.dataset.avatar === chat.avatar)) ?? null;
}

/**
 * A chat row's ⋯: New chat and All chats with its character, then Pin and Rename, which run SillyTavern's own start-screen buttons (there while no chat is
 * open; Pin only for the chats SillyTavern lists there, as in SillyTavern). The open chat is renamed with SillyTavern's renameChat,
 * any other chat with its renameGroupOrCharacterChat, and a chat that is not open is deleted with SillyTavern's confirm and its own delete. The open chat is deleted from its own
 * ⋯ → Chat files, so the chat on screen never outlives its file.
 */
export function openHomeChatMenu(chat: RecentChat, anchor: HTMLElement) {
    const row = startScreenRow(chat);
    const open = isOpenChat(chat);
    const press = (selector: string) => () => row?.querySelector(selector)?.click();
    openChatRowMenu(chat.file_name, [
        { icon: 'plus', label: 'New chat', run: () => afterOpening(chat, () => document.getElementById('option_start_new_chat')?.click()) },
        { icon: 'history', label: 'All chats', run: () => afterOpening(chat, () => document.getElementById('option_select_chat')?.click()) },
        row ? { icon: 'bookmark', label: isPinnedChat(chat) ? 'Unpin' : 'Pin', run: press('.pinChat') } : null,
        { icon: 'pencil', label: 'Rename', run: open ? () => deps.renameCurrentChat() : (row ? press('.renameChat') : () => renameChatFile(chat)) },
        open ? null : { icon: 'trash', label: 'Delete', danger: true, run: () => (row ? press('.deleteChat')() : deleteChatFile(chat)) },
    ], anchor);
}

/**
 * Renames a chat that is not open and not on SillyTavern's start screen (it lists only its newest few):
 * SillyTavern's own rename, which also moves a pin along (its CHAT_RENAMED event).
 */
async function renameChatFile(chat: RecentChat) {
    const context = deps.context();
    const old = chatFileId(chat);
    const name = await context.callGenericPopup?.(t('Rename this chat'), context.POPUP_TYPE?.INPUT ?? 3, old);
    const next = typeof name === 'string' ? name.trim() : '';
    if (!next || next === old || isOpenChat(chat)) return;
    try {
        const script = await import('/script.js');
        if (chat.group) {
            await script.renameGroupOrCharacterChat({ groupId: String(chat.group), oldFileName: old, newFileName: next, loader: false });
        } else {
            const id = context.characters.findIndex(character => character.avatar === chat.avatar);
            if (id === -1) return;
            await script.renameGroupOrCharacterChat({ characterId: String(id), oldFileName: old, newFileName: next, loader: false });
            // The character's last chat follows its new name, as on SillyTavern's start screen.
            if (context.characters[id]?.chat === old) await script.updateRemoteChatName(id, next);
        }
    } finally {
        refreshChatsHome();
    }
}

/** Deletes a chat that is not open: SillyTavern's own question, then its own delete function. */
async function deleteChatFile(chat: RecentChat) {
    const context = deps.context();
    const ok = await context.callGenericPopup?.(t('Delete this chat? This cannot be undone.'), context.POPUP_TYPE?.CONFIRM ?? 2);
    if (!ok || isOpenChat(chat)) return;
    try {
        if (chat.group) {
            await (await import('/scripts/group-chats.js')).deleteGroupChatByName(String(chat.group), chatFileId(chat));
        } else {
            const id = context.characters.findIndex(character => character.avatar === chat.avatar);
            if (id === -1) return;
            await (await import('/script.js')).deleteCharacterChatByName(String(id), chatFileId(chat));
        }
    } finally {
        refreshChatsHome();
    }
}

/** Everything else Search everything finds: the places, characters and groups, lorebooks, settings. */
export async function searchIndexForHome() {
    const context = deps.context();
    const tabs = activeTabs();
    const seen = new Set(tabs.map(tab => tab.label));
    const placeKeywords: Record<string, () => string> = {
        'sys-settings-button': () => `API Connection ${t('API')} ${t('Connection settings')}`,
        'ai-config-button': () => `Presets Samplers Parameters ${t('Presets')} ${t('Presets & samplers')}`,
        'advanced-formatting-button': () => `Formatting ${t('Formatting')} ${t('Prompt formatting')}`,
        'backgrounds-button': () => `Backgrounds ${t('Backgrounds')} ${t('Chat backgrounds')}`,
        'extensions-settings-button': () => `Extensions ${t('Extensions')}`,
    };
    const extras = [
        ...(!deps.settings().extensionsTab ? [{ kind: 'place', title: 'Extensions', icon: 'puzzle', text: `Extensions ${t('Extensions')}`, run: () => openPage('extensions-settings-button') }] : []),
        { kind: 'place', title: 'API', icon: 'plug', text: `API Connection ${t('API')} ${t('Connection settings')}`, run: () => openPage('sys-settings-button') },
        { kind: 'place', title: 'Presets', icon: 'sliders', text: `Presets Samplers Parameters ${t('Presets')} ${t('Presets & samplers')}`, run: () => openPage('ai-config-button') },
        { kind: 'place', title: 'Appearance', icon: 'palette', text: `Appearance Themes Theme editor Colours Customize ${t('Appearance')} ${t('Themes')} ${t('Your themes')}`, run: () => openPage('pt-appearance') },
        { kind: 'place', title: 'Messages', icon: 'message-text', text: `Messages Chat look Avatars Names Text size ${t('Messages')} ${t('Chat look')}`, run: () => openPage('pt-display') },
        { kind: 'place', title: 'Interface', icon: 'layout', text: `Interface Layout Corners Depth Shadows Edges Font Animations ${t('Interface')}`, run: () => openPage('pt-interface') },
        { kind: 'place', title: 'Your CSS', icon: 'code', text: `CSS Custom CSS Code Style ${t('Your CSS')}`, run: () => openPage('pt-css') },
        { kind: 'place', title: 'Personas', icon: 'smile', text: `Personas ${t('Personas')}`, run: () => openPage('persona-management-button') },
        { kind: 'place', title: 'Formatting', icon: 'type', text: `Formatting ${t('Formatting')} ${t('Prompt formatting')}`, run: () => openPage('advanced-formatting-button') },
        { kind: 'place', title: 'Backgrounds', icon: 'image', text: `Backgrounds ${t('Backgrounds')} ${t('Chat backgrounds')}`, run: () => openPage('backgrounds-button') },
        { kind: 'place', title: 'Pocket Tavern', icon: 'pocket', text: 'Pocket Tavern', run: () => openPage('pt-pocket') },
        { kind: 'place', title: 'Voice input', icon: 'mic', text: `Voice input Mic Dictation Speech ${t('Voice input')}`, run: () => openPage('pt-voice') },
    ].filter(item => !seen.has(item.title));
    const places = [
        ...tabs.map(tab => ({
            kind: 'place',
            title: tab.label,
            icon: tab.icon,
            text: `${tab.label} ${t(tab.label)} ${placeKeywords[tab.id]?.() ?? ''}`.trim(),
            run: () => {
                if (tab.id === 'chat' && currentPageId() === 'pt-chats') {
                    document.querySelector('#pt-page .pt-search-box-clear')?.click();
                    return;
                }
                currentShell()?.onTab(tab.id);
            },
        })),
        ...extras,
        ...extensionDrawers().map(drawer => ({ kind: 'place', rawTitle: drawer.title, subtitle: 'Extensions', icon: 'puzzle', text: `${drawer.title} Extensions ${t('Extensions')}`, run: () => openPage(drawer.id) })),
    ];
    const characters = (context.characters ?? []).map((character, id) => ({
        kind: 'character',
        rawTitle: character.name,
        picture: character.avatar && character.avatar !== 'none' ? `/thumbnail?type=avatar&file=${encodeURIComponent(character.avatar)}` : '',
        text: `${character.name} ${character.tags?.join?.(' ') ?? ''}`,
        run: async () => {
            if (!keepChatsPanel()) closePages();
            await deps.context().selectCharacterById(id);
            if (!deps.isWide() && currentPageId() === 'pt-chats') closePages();
        },
    }));
    const groups = (context.groups ?? []).map(group => ({
        kind: 'character',
        rawTitle: group.name,
        subtitle: 'Group chat',
        icon: 'users',
        text: group.name,
        run: async () => {
            if (!keepChatsPanel()) closePages();
            await openGroup(group.id);
            if (!deps.isWide() && currentPageId() === 'pt-chats') closePages();
        },
    }));
    const lorebooks = (await lorebookNames()).map((name: string) => ({ kind: 'lorebook', rawTitle: name, icon: 'book', text: name, run: () => openLorebook(name) }));
    const found = allSettingItems().map(item => ({
        kind: 'setting',
        rawTitle: item.label,
        subtitle: [item.page, item.section].filter(Boolean).join(' › '),
        icon: 'settings',
        text: `${item.label} ${item.section} ${item.page}`,
        run: () => revealSetting(item.row, item.pageId, item.pageId === 'user-settings-button' ? 'pt-settings' : null),
    }));
    return [...places, ...characters, ...groups, ...lorebooks, ...found];
}

/** The Chats page drawn again (the open chat changed, a chat was renamed, pinned or deleted). */
export function refreshChatsHome() {
    window.clearTimeout(chatsHome.timer);
    chatsHome.timer = window.setTimeout(safe(SOURCE, () => {
        chatsHome.timer = 0;
        if (!deps.active() || currentPageId() !== 'pt-chats') return;
        // Never wipe active search results while the user is typing a query in Search everything.
        const activeInput = document.activeElement;
        if (activeInput?.matches?.('.pt-chats-search input') && (activeInput as HTMLInputElement).value.trim()) return;
        refreshOwnPage();
    }), 150);
}

/** Welcome home screen while no chat is open, on both phone and desktop (issue #21). */
export function syncChatsWelcome() {
    const want = deps.active() && deps.settings().appShell && (chatsHome.leaving || deps.context().getCurrentChatId?.() === undefined);
    if (!want) {
        chatsHome.empty?.remove();
        chatsHome.empty = null;
        return;
    }
    const context = deps.context();
    const hasOwners = (context.characters?.length ?? 0) > 0 || (context.groups?.length ?? 0) > 0;
    if (!chatsHome.recentLoaded && !chatsHome.recentLoading && hasOwners) {
        recentChatsForHome();
    }
    const assistant = assistantEntry();
    const listOpen = currentPageId() === 'pt-chats';
    const pictureFirst = lookValue(deps.settings(), 'uiStyle') === 'pictures';
    // Deduplicate recent chats by character/group so each quick-continue card is a distinct person.
    const seen = new Set();
    const picks = [];
    // Picture first opens on the last chat itself; Quiet keeps your pinned chats first.
    const chats = pictureFirst ? [...chatsHome.recent ?? []].sort((a, b) => (parseChatTime(b.last_mes) || 0) - (parseChatTime(a.last_mes) || 0)) : chatsHome.recent ?? [];
    for (const chat of chats) {
        const ownerKey = chat.group ? `g:${chat.group}` : `c:${chat.avatar}`;
        if (seen.has(ownerKey)) continue;
        seen.add(ownerKey);
        const who = chatOwner(chat);
        picks.push({
            id: `${ownerKey}:${chat.file_name}`,
            name: who.name,
            picture: who.picture,
            fullPicture: fullPicture(who.picture),
            preview: chat.mes ?? '',
            time: chat.last_mes ?? '',
            open: () => openChatFile(chat),
        });
        if (picks.length >= 3) break;
    }
    const key = `${pictureFirst}|${!!assistant}|${listOpen}|${chatsHome.version}|${picks.map(p => `${p.id}:${p.time}:${p.preview.slice(0, 40)}`).join(',')}`;
    if (chatsHome.empty?.isConnected && chatsHome.empty.dataset.key === key) return;
    const next = h('div', { id: 'pt-no-chat', class: 'pt-no-chat-empty', 'data-key': key }, [chatsWelcome({
        // Pocket Tavern's version first; SillyTavern's without its build tag ("1.16.1 'release' (82b64a4)").
        version: [`Pocket Tavern ${VERSION}`, chatsHome.version.match(/^SillyTavern\s+[\d.]+/)?.[0] ?? ''].filter(Boolean).join(' · '),
        assistant: assistant?.open ?? null,
        showChats: listOpen ? null : () => openPage('pt-chats'),
        chooseCharacter: () => currentShell()?.onTab('rightNavHolder'),
        recent: picks,
        pictureFirst,
    })]);
    if (chatsHome.empty?.isConnected) chatsHome.empty.replaceWith(next);
    else document.body.append(next);
    chatsHome.empty = next;
}

/**
 * Back (or Home) from a chat: the Chats home shows in this frame, and SillyTavern closes the chat just after
 * (src/shell/pages.ts → goHome), so its own work on closing (a few hundred ms on a phone) happens behind the
 * finished screen instead of on an empty chat. False when SillyTavern will refuse: a reply is still coming.
 */
export function showHomeNow() {
    if (!deps.active() || !deps.settings().appShell) return false;
    const stop = document.querySelector(STOP_BUTTON);
    if (stop && isShown(stop)) return false;
    chatsHome.leaving = true;
    window.clearTimeout(chatsHome.leaveTimer);
    // If SillyTavern did not close the chat after all, show it again.
    chatsHome.leaveTimer = window.setTimeout(safe(SOURCE, () => {
        if (!chatsHome.leaving) return;
        chatsHome.leaving = false;
        syncChatsHome();
        syncCharAccent();
        syncChatCover();
        currentShell()?.update();
    }), 5000);
    syncChatsHome();
    syncCharAccent();
    syncChatCover();
    currentShell()?.update();
    return true;
}

/** SillyTavern has closed the chat: the home shown early is now the real one. */
export function chatClosed() {
    chatsHome.leaving = false;
    window.clearTimeout(chatsHome.leaveTimer);
    chatsHome.leaveTimer = 0;
}

/** The chat that just opened comes in with the same move as a page: pushed on a phone, a fade beside the list on a computer. */
export function fadeInChat() {
    if (!deps.active() || deps.context().getCurrentChatId?.() === undefined) return;
    enter([document.querySelector(CHAT)], deps.isWide() ? 'tab' : 'push');
}

/**
 * On a phone with no chat open, closing the last page returns cleanly to the Welcome home screen
 * (issue #21), rather than forcing the Chats list back over it.
 */
export function ensurePhoneHome() {
    window.clearTimeout(chatsHome.homeTimer);
    chatsHome.homeTimer = 0;
    if (deps.active() && deps.settings().appShell && deps.context().getCurrentChatId?.() === undefined) syncChatsWelcome();
}

/** Ctrl/⌘ K: the Chats page with its search field focused. */
export function focusChatsSearch() {
    if (currentPageId() !== 'pt-chats') openPage('pt-chats');
    requestAnimationFrame(safe(SOURCE, () => document.querySelector('#pt-page .pt-chats-search input')?.focus()));
}

/**
 * With no chat open: the Chats page is what you see (a phone shows it as the place's screen, desktop
 * in the panel), SillyTavern's start screen and the message box step aside, and desktop's chat column
 * says where chats come from. SillyTavern still draws its start screen underneath; its buttons do the
 * pinning and renaming.
 */
export function syncChatsHome() {
    const root = document.documentElement;
    const on = deps.active() && deps.settings().appShell;
    const chat = document.querySelector(CHAT);
    root.classList.toggle('pt-starting', on && Date.now() < chatsHome.startUntil);
    if (!on) {
        chatsHome.noChat = null;
        chatClosed();
        window.clearTimeout(chatsHome.homeTimer);
        chatsHome.homeTimer = 0;
        root.classList.remove('pt-no-chat');
        chatsHome.observer?.disconnect();
        chatsHome.observer = null;
        chatsHome.empty?.remove();
        chatsHome.empty = null;
        window.clearTimeout(chatsHome.timer);
        chatsHome.timer = 0;
        return;
    }
    if (chat && !chatsHome.observer) {
        // SillyTavern draws its start screen again after a pin, rename or delete there.
        chatsHome.observer = new MutationObserver(safe(SOURCE, records => {
            if (records.some(record => [...record.addedNodes].some(node => (node as Element).classList?.contains('welcomePanel')))) refreshChatsHome();
        }));
        chatsHome.observer.observe(chat, { childList: true });
    }
    const noChat = chatsHome.leaving || deps.context().getCurrentChatId?.() === undefined;
    root.classList.toggle('pt-no-chat', noChat);
    syncChatsWelcome();
    // At start with no chat, close SillyTavern's auto-reopened locked Characters panel (panel locks mean
    // nothing in Pocket Tavern), leaving the clean Welcome home screen visible — and never covering
    // startup extension panels such as Character Library (issue #21).
    const starting = Date.now() < chatsHome.startUntil;
    chatsHome.noChat = noChat;
    if (noChat && !characterLibraryOpen()) {
        if (starting && currentPageId() === 'rightNavHolder') closePages();
        else refreshChatsHome();
    }
    // On a phone a chat that opens (from anywhere) takes the screen; desktop keeps the list beside it.
    else if (!noChat && !deps.isWide() && currentPageId() === 'pt-chats') closePages();
    else refreshChatsHome();
}
