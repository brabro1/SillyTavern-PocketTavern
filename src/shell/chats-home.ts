// The Chats home (DESIGN.md → Chats): the Chats page's recent and pinned chats, its search over everything
// (chats, characters, lorebooks, settings), Chats as the home while no chat is open, and opening a chat from there.
// The page itself is src/views/chats.ts; this file feeds it from SillyTavern.
import { t } from '../core/i18n.ts';
import { hasTauriTavernAgent, TT_AGENT } from '../compat/tauritavern.ts';
import { characterLibraryOpen } from '../compat/character-library.ts';
import { currentShell } from './app-shell.ts';
import { homeScreenOpen, refreshHomeScreen, refreshOwnPage, syncHomeScreen } from './page.ts';
import { enter } from './moves.ts';
import { activeTabs, closePages, currentPageId, drawerById, extensionDrawers, openPage, pageInfo } from './pages.ts';
import { openChatRowMenu } from '../st/chat-history.ts';
import { CHAT, LOREBOOK_PICKER, STOP_BUTTON, WELCOME_RECENT_CHATS } from '../st/selectors.ts';
import { isShown } from './history.ts';
import { syncCharAccent } from '../features/char-accent.ts';
import { syncChatCover } from '../features/chat-cover.ts';
import { openLorebook } from '../st/lorebooks.ts';
import { SEARCH_PAGES, settingItemsInTurns } from '../st/setting-items.ts';
import { revealSetting } from '../st/settings.ts';
import { safe } from '../core/lifecycle.ts';

import { createOffered } from '../features/create-options.ts';
import { HOME } from '../features/assistant/topic.ts';
import type { AppDeps } from '../core/deps.ts';
import type { RecentChat } from '../ui/chat-row.ts';
const SOURCE = 'chats home';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context' | 'isWide' | 'openAssistant' | 'ownSettingItems' | 'settings' | 'renameCurrentChat'> = null!;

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

/** Every setting of every page. */
async function allSettingItems() {
    const items = [];
    for (const pageId of SEARCH_PAGES) {
        const root = document.querySelector(`#${pageId} > .drawer-content`);
        if (!root) continue;
        const page = t(pageInfo(drawerById(pageId)!).title);
        for (const item of await settingItemsInTurns(root)) items.push({ ...item, pageId, page });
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
async function openGroup(groupId: string | number, chatId?: string): Promise<boolean> {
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
    const file = String(chat.file_name ?? '').replace(/\.jsonl$/, '');
    if (isOpenChat(chat)) {
        if (!panelStays()) closePages();
        return true;
    }
    return makingWay(() => openRecentChat(chat, file));
}

/** On a computer what is open beside the chat stays there, whichever chat opens; dragged over the whole window it would hide the chat. */
const panelStays = () => deps.isWide() && (currentPageId() === 'pt-chats' || !document.documentElement.classList.contains('pt-panel-full'));

/**
 * Opens a chat and, on a phone, lets the page make way for it: before, when a chat is open behind it; after, when there
 * is none, so the home never flashes in between. The Chats page itself stays until the chat is there (syncChatsHome).
 */
async function makingWay<T>(open: () => Promise<T>): Promise<T> {
    const page = currentPageId();
    const wait = noChatOpen();
    const stays = panelStays();
    if (page !== 'pt-chats' && !wait && !stays) closePages();
    chatsHome.opening += 1;
    let result: T;
    try {
        result = await open();
    } finally {
        chatsHome.opening -= 1;
    }
    if (page && page !== 'pt-chats' && wait && !stays && currentPageId() === page && !noChatOpen()) closePages();
    if (!deps.isWide() && currentPageId() === 'pt-chats' && !noChatOpen()) closePages();
    return result;
}

async function openRecentChat(chat: RecentChat, file: string) {
    const context = deps.context();
    if (chat.group) return openGroup(chat.group, file);
    const id = context.characters.findIndex(character => character.avatar === chat.avatar);
    if (id === -1) return false;
    // Skip selectCharacterById when this character is already open (avoids double-loading their default chat).
    const sameChar = !context.groupId && String(context.characterId) === String(id);
    if (!(await stillThere(chat, file))) return false;
    if (sameChar) {
        await context.openCharacterChat?.(file);
        return true;
    }
    // Selecting a character loads its last chat. When another one is wanted it becomes the last one first, as opening it
    // would make it, so SillyTavern does not load, draw and throw away a whole chat on the way.
    if (context.characters[id].chat !== file) {
        const script = await import('/script.js');
        await script.unshallowCharacter(id);
        void script.updateRemoteChatName(id, file).catch(() => {});
    }
    await deps.context().selectCharacterById(id);
    // SillyTavern is busy (saving, or a reply is coming) and said so.
    if (deps.context().groupId || String(deps.context().characterId) !== String(id)) return false;
    if (deps.context().getCurrentChatId?.() !== file) await deps.context().openCharacterChat?.(file);
    return true;
}

/**
 * Whether the chat's file is still there: the list is kept from before, and opening a chat that was deleted on another
 * device would make a new one with its name. Asks for the names only, which reads no chat.
 */
async function stillThere(chat: RecentChat, file: string) {
    let gone = false;
    try {
        const response = await fetch('/api/characters/chats', {
            method: 'POST',
            headers: deps.context().getRequestHeaders?.() ?? { 'Content-Type': 'application/json' },
            body: JSON.stringify({ avatar_url: chat.avatar, simple: true }),
        });
        const list: unknown = response.ok ? await response.json() : null;
        gone = Array.isArray(list) && list.length > 0 && !list.some(item => chatFileId(item as RecentChat) === file);
    } catch {
        // Not an answer: SillyTavern opens it and says what is wrong.
    }
    if (!gone) return true;
    forgetChat(file);
    globalThis.toastr?.info(t('That chat is no longer here.'));
    refreshChatsHome();
    return false;
}

export const chatsHome = {
    /** How many chats are being opened from Chats right now (src/shell/app-shell.ts → keepList). */
    opening: 0,
    observer: null as MutationObserver | null,
    timer: 0,
    pinned: null as RecentChat[] | null,
    recent: [] as RecentChat[],
    /** Everything the server answered, also chats whose character is not loaded yet. */
    all: null as RecentChat[] | null,
    /** When it was asked for, and which pins it was asked with. */
    allAt: 0,
    allPins: '',
    /** The list may miss something only the whole list shows (a rename, a sync): the next question asks for all of it. */
    askAll: false,
    /** When the whole list was last asked for. */
    wholeAt: 0,
    /** The last time a chat changed (markChatsChanged). */
    changedAt: 0,
    request: null as Promise<void> | null,
    homeTimer: 0,
    leaving: false,
    leaveTimer: 0,
    startUntil: Date.now() + 20000,
    welcome: null as typeof import('/scripts/welcome-screen.js') | null,
    /** Chats was drawn before the Assistant was known, so it is drawn once more with it. */
    withoutAssistant: false,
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

/** SillyTavern's Assistant (its start screen's), for the Chats page. */
export function loadStartModules() {
    import('/scripts/welcome-screen.js').then(module => {
        chatsHome.welcome = module;
        if (chatsHome.withoutAssistant) refreshChatsHome();
    }).catch(() => {});
}

/** The Assistant row: SillyTavern's own permanent Assistant chat (it creates the Assistant if needed). */
export function assistantEntry() {
    const module = chatsHome.welcome;
    if (!module) chatsHome.withoutAssistant = true;
    if (typeof module?.openPermanentAssistantChat !== 'function') return null;
    const avatarFile = module.getPermanentAssistantAvatar?.();
    const exists = avatarFile && deps.context().characters?.some(character => character.avatar === avatarFile);
    return {
        picture: exists ? `/thumbnail?type=avatar&file=${encodeURIComponent(avatarFile)}` : 'img/logo.png',
        open: () => {
            makingWay(async () => module.openPermanentAssistantChat());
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

const chatKey = (chat: RecentChat) => `${ownerKey(chat)}\n${chat.file_name}`;

/** What every row of the list asks, read from SillyTavern once per draw: a long list would ask it thousands of times. */
let drawing: { characters: Map<string, string>; groups: Map<string, string>; pins: Set<string>; openOwner: string; openFile: string | undefined } | null = null;

function rowFacts() {
    if (drawing) return drawing;
    const context = deps.context();
    const open = context.characters?.[context.characterId as number]?.avatar;
    drawing = {
        characters: new Map((context.characters ?? []).map(character => [character.avatar, character.name])),
        groups: new Map((context.groups ?? []).map(group => [String(group.id), group.name])),
        pins: new Set((chatsHome.pinned ?? []).map(chatKey)),
        openOwner: context.groupId ? `g:${context.groupId}` : `c:${open}`,
        openFile: context.getCurrentChatId?.(),
    };
    // Only for the list being drawn right now.
    queueMicrotask(() => {
        drawing = null;
    });
    return drawing;
}

export function isPinnedChat(chat: RecentChat) {
    return rowFacts().pins.has(chatKey(chat));
}

/** How many chats Chats knows, and how many it asks for when it only wants to hear what changed. */
const ALL = 200;
const NEWEST = 10;
/** The whole list is asked for again after this long: chat files may have been put there by hand. */
const WHOLE = 24 * 60 * 60 * 1000;
/** The server reads every chat it answers with from start to end, so an answer is kept this long while no chat changes here. */
const FRESH = 15000;
/** SillyTavern saves a chat a moment after it changed: an answer from right after may still be the old one. */
const SAVING = 3000;

/** A chat was written to or made: the next Chats asks the server what is new. `all`: anything may have changed. */
export function markChatsChanged(all = false) {
    chatsHome.changedAt = Date.now();
    if (all) chatsHome.askAll = true;
}

/** A chat was deleted or got another name: it leaves the list that is kept. */
export function forgetChat(file: string | undefined) {
    markChatsChanged();
    const same = (chatsHome.all ?? []).filter(chat => chatFileId(chat) === String(file ?? '').replace(/\.jsonl$/, ''));
    // Two characters may have a chat of the same name.
    if (same.length === 1) chatsHome.all = chatsHome.all!.filter(chat => chat !== same[0]);
    else chatsHome.askAll = true;
}

const isFresh = (pins: string) => !!chatsHome.all && Date.now() - chatsHome.allAt < FRESH && chatsHome.allAt - chatsHome.changedAt > SAVING && chatsHome.allPins === pins;

async function askForChats(pinned: RecentChat[], pins: string) {
    const at = Date.now();
    const ask = async (max: number): Promise<RecentChat[] | null> => {
        const response = await fetch('/api/chats/recent', {
            method: 'POST',
            headers: deps.context().getRequestHeaders?.() ?? { 'Content-Type': 'application/json' },
            body: JSON.stringify({ max, pinned }),
            cache: 'no-cache',
        });
        if (!response.ok) return null;
        const list: unknown = await response.json();
        return Array.isArray(list) ? list as RecentChat[] : [];
    };
    // With hundreds of long chats the whole list takes a phone many seconds, and everything else waits meanwhile. The
    // chats come newest first, so the newest few tell what changed: as soon as one of them is as it was, all older ones are.
    const kept = chatsHome.all ?? keptChats();
    if (kept?.length && !chatsHome.askAll && at - chatsHome.wholeAt < WHOLE) {
        const list = await ask(NEWEST);
        if (!list) return;
        const before = new Map(kept.map(chat => [chatKey(chat), chat]));
        const pinnedKeys = new Set(pinned.map(chatKey));
        const oldest = list.filter(chat => !pinnedKeys.has(chatKey(chat))).at(-1);
        if (oldest && String(before.get(chatKey(oldest))?.last_mes) === String(oldest.last_mes)) {
            for (const chat of list) before.delete(chatKey(chat));
            keepChats([...list, ...before.values()], at, pins);
            return;
        }
    }
    chatsHome.askAll = false;
    const list = await ask(ALL);
    if (!list) {
        chatsHome.askAll = true;
        return;
    }
    chatsHome.wholeAt = at;
    keepChats(list, at, pins);
}

const CHATS_KEY = 'pt_chats';
/** The letters of the last message a row can show. */
const PREVIEW = 240;

/** The list for this visit, and on this device for the next one: only what a row shows. */
function keepChats(list: RecentChat[], at: number, pins: string) {
    chatsHome.all = list;
    chatsHome.allAt = at;
    chatsHome.allPins = pins;
    const chats = list.slice(0, ALL * 2).map(({ file_name, avatar, group, mes, chat_items, last_mes }) => ({ file_name, avatar, group, mes: mes?.slice(0, PREVIEW), chat_items, last_mes }));
    try {
        localStorage.setItem(CHATS_KEY, JSON.stringify({ whole: chatsHome.wholeAt, chats }));
    } catch {
        // Full or blocked storage: the next visit asks for the whole list.
        localStorage.removeItem(CHATS_KEY);
    }
}

/** The list from the last visit. It shows only once the server's newest chats match it (another account may use this device). */
function keptChats(): RecentChat[] | null {
    try {
        const saved = JSON.parse(localStorage.getItem(CHATS_KEY) ?? 'null') as { whole?: number; chats?: RecentChat[] } | null;
        if (!Array.isArray(saved?.chats)) return null;
        chatsHome.wholeAt = Number(saved.whole) || 0;
        return saved.chats;
    } catch {
        return null;
    }
}

/** Recent chats, pinned first (SillyTavern's own endpoint, as its start screen asks for them). */
export async function recentChatsForHome() {
    const pinned = await loadPinnedChats();
    const pins = JSON.stringify(pinned);
    if (!isFresh(pins)) {
        // Drawn several times in a row (at start, when a chat closes), it is still one question.
        chatsHome.request ??= askForChats(pinned, pins).catch(() => {}).finally(() => {
            chatsHome.request = null;
        });
        await chatsHome.request;
    }
    const { characters, groups } = rowFacts();
    // Like the start screen: only chats whose character or group still exists. While SillyTavern still starts
    // it has not read them yet, and every chat shows.
    const ready = characters.size + groups.size > 0;
    chatsHome.recent = (chatsHome.all ?? []).filter(chat => !ready || (chat.group ? groups.has(String(chat.group)) : characters.has(chat.avatar!)));
    if (ready) rememberNames(chatsHome.recent);
    return chatsHome.recent;
}

const NAMES_KEY = 'pt_chat_names';
let names: Record<string, string> | null = null;
const ownerKey = (chat: RecentChat) => (chat.group ? `g:${chat.group}` : `c:${chat.avatar}`);

/** Names a chat's file does not tell (a group, a renamed character), for Chats while SillyTavern still starts. */
function rememberNames(chats: RecentChat[]) {
    const { characters, groups } = rowFacts();
    const found: Record<string, string> = {};
    for (const chat of chats) {
        const key = ownerKey(chat);
        if (key in found) continue;
        const name = chat.group ? groups.get(String(chat.group)) : characters.get(chat.avatar!);
        if (name && name !== fileOwner(chat)) found[key] = name;
    }
    if (JSON.stringify(found) === JSON.stringify(rememberedNames())) return;
    names = found;
    try {
        localStorage.setItem(NAMES_KEY, JSON.stringify(found));
    } catch {
        // Full or blocked storage: the file's name shows for the first moment instead.
    }
}

function rememberedNames() {
    if (names) return names;
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(NAMES_KEY) ?? '{}');
        names = saved && typeof saved === 'object' ? saved as Record<string, string> : {};
    } catch {
        names = {};
    }
    return names;
}

/** The character's name as its file has it. */
const fileOwner = (chat: RecentChat) => String(chat.avatar ?? '').replace(/\.png$/i, '');

export function chatOwner(chat: RecentChat) {
    const { characters, groups } = rowFacts();
    const remembered = () => rememberedNames()[ownerKey(chat)];
    if (chat.group) return { name: groups.get(String(chat.group)) ?? remembered() ?? t('Group chat') };
    return { name: characters.get(chat.avatar!) ?? remembered() ?? fileOwner(chat), picture: chat.avatar ? `/thumbnail?type=avatar&file=${encodeURIComponent(chat.avatar)}` : undefined };
}

function chatFileId(chat: RecentChat) {
    return String(chat.file_name ?? '').replace(/\.jsonl$/, '');
}

export function isOpenChat(chat: RecentChat) {
    const { openOwner, openFile } = rowFacts();
    return openFile === chatFileId(chat) && openOwner === ownerKey(chat);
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
        ...(hasTauriTavernAgent() ? [{ kind: 'place', title: 'Agent', icon: 'pointer-click', text: `Agent TauriTavern assistant ${t('Agent')}`, run: () => openPage(TT_AGENT) }] : []),
        { kind: 'place', title: 'Backgrounds', icon: 'image', text: `Backgrounds ${t('Backgrounds')} ${t('Chat backgrounds')}`, run: () => openPage('backgrounds-button') },
        { kind: 'place', title: 'Pocket Tavern', icon: 'pocket', text: 'Pocket Tavern', run: () => openPage('pt-pocket') },
        ...(createOffered() ? [{ kind: 'place', title: 'Assistant', icon: 'bot', text: `Assistant AI help how guide settings create improve new character persona lorebook ${t('Assistant')} ${t('New character')}`, run: () => void deps.openAssistant(HOME) }] : []),
        { kind: 'place', title: 'Assistant', subtitle: 'Settings', icon: 'bot', text: `Assistant create settings length instruction words second look ${t('Assistant')} ${t('Settings')}`, run: () => openPage('pt-create-settings') },
        { kind: 'place', title: 'Story tools', icon: 'book-open', text: `Story tools Scene view recap moments map Memory Right now What happens next Texts ${t('Story tools')} ${t('Memory')} ${t('Right now')} ${t('What happens next')} ${t('Texts')} ${t('Scene view')}`, run: () => openPage('pt-story-settings') },
        { kind: 'place', title: 'Voice input', icon: 'mic', text: `Voice input Mic Dictation Speech ${t('Voice input')}`, run: () => openPage('pt-voice') },
    ].filter(item => !seen.has(item.title));
    const places = [
        ...tabs.map(tab => ({
            kind: 'place',
            title: tab.label,
            icon: tab.icon,
            text: `${tab.label} ${t(tab.label)} ${placeKeywords[tab.id]?.() ?? ''}`.trim(),
            run: () => {
                if (tab.id === 'chat' && (homeScreenOpen() || currentPageId() === 'pt-chats')) {
                    document.querySelector(`${chatsRoot()} .pt-search-box-clear`)?.click();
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
        run: () => makingWay(async () => deps.context().selectCharacterById(id)),
    }));
    const groups = (context.groups ?? []).map(group => ({
        kind: 'character',
        rawTitle: group.name,
        subtitle: 'Group chat',
        icon: 'users',
        text: group.name,
        run: () => makingWay(() => openGroup(group.id)),
    }));
    const lorebooks = (await lorebookNames()).map((name: string) => ({ kind: 'lorebook', rawTitle: name, icon: 'book', text: name, run: () => openLorebook(name) }));
    const found = (await allSettingItems()).map(item => ({
        kind: 'setting',
        rawTitle: item.label,
        subtitle: [item.page, item.section].filter(Boolean).join(' › '),
        icon: 'settings',
        text: `${item.label} ${item.section} ${item.page}`,
        run: () => revealSetting(item.row, item.pageId, item.pageId === 'user-settings-button' ? 'pt-settings' : null),
    }));
    const own = (await deps.ownSettingItems()).map(item => ({ kind: 'setting', rawTitle: item.label, subtitle: item.section, icon: 'settings', text: `${item.label} ${item.section}`, run: () => item.show?.() }));
    return [...places, ...characters, ...groups, ...lorebooks, ...own, ...found];
}

/** The Chats page drawn again (the open chat changed, a chat was renamed, pinned or deleted). */
export function refreshChatsHome() {
    window.clearTimeout(chatsHome.timer);
    chatsHome.timer = window.setTimeout(safe(SOURCE, () => {
        chatsHome.timer = 0;
        if (!deps.active() || (currentPageId() !== 'pt-chats' && !homeScreenOpen())) return;
        // Never wipe active search results while the user is typing a query in Search everything.
        const activeInput = document.activeElement;
        if (activeInput?.matches?.('.pt-chats-search input') && (activeInput as HTMLInputElement).value.trim()) return;
        if (homeScreenOpen()) refreshHomeScreen();
        else refreshOwnPage();
    }), 150);
}

/** Where Chats is drawn: the main screen on desktop with no chat open, a page otherwise. */
const chatsRoot = () => (homeScreenOpen() ? '#pt-home' : '#pt-page');

/**
 * With no chat open Chats is the home. On desktop it is the main screen, in the chat's place, and pages open beside
 * it as they do beside a chat. On a phone it is the page you see whenever nothing else is on screen.
 */
export function ensureHome() {
    window.clearTimeout(chatsHome.homeTimer);
    chatsHome.homeTimer = 0;
    const want = deps.active() && deps.settings().appShell && noChatOpen();
    const wide = deps.isWide();
    if (want && wide && currentPageId() === 'pt-chats') closePages();
    syncHomeScreen(want && wide ? 'pt-chats' : null);
    if (!want || wide || currentPageId() || characterLibraryOpen()) return;
    openPage('pt-chats');
}

/** The same once SillyTavern has settled: between two of its own pages none is open for a moment. */
export function ensureHomeSoon() {
    window.clearTimeout(chatsHome.homeTimer);
    chatsHome.homeTimer = window.setTimeout(safe(SOURCE, ensureHome), 170);
}

/** No chat is open, or the open one is closing right now. */
export function noChatOpen() {
    return chatsHome.leaving || deps.context().getCurrentChatId?.() === undefined;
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

/** Ctrl/⌘ K: the Chats page with its search field focused. */
export function focusChatsSearch() {
    if (!homeScreenOpen() && currentPageId() !== 'pt-chats') openPage('pt-chats');
    requestAnimationFrame(safe(SOURCE, () => document.querySelector(`${chatsRoot()} .pt-chats-search input`)?.focus()));
}

/**
 * With no chat open: the Chats page is what you see, and SillyTavern's start screen and the message box
 * step aside. SillyTavern still draws its start screen underneath; its buttons do the pinning and renaming.
 * `draw` false: only what is on screen is put right, the list itself has not changed.
 */
export function syncChatsHome(draw = true) {
    const root = document.documentElement;
    const on = deps.active() && deps.settings().appShell;
    const chat = document.querySelector(CHAT);
    root.classList.toggle('pt-starting', on && Date.now() < chatsHome.startUntil);
    if (!on) {
        chatClosed();
        window.clearTimeout(chatsHome.homeTimer);
        chatsHome.homeTimer = 0;
        root.classList.remove('pt-no-chat');
        syncHomeScreen(null);
        chatsHome.observer?.disconnect();
        chatsHome.observer = null;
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
    const noChat = noChatOpen();
    root.classList.toggle('pt-no-chat', noChat);
    // At start with no chat, close SillyTavern's auto-reopened locked Characters panel (panel locks mean
    // nothing in Pocket Tavern), so Chats shows — and never covering startup extension panels such as
    // Character Library (issue #21).
    const starting = Date.now() < chatsHome.startUntil;
    if (noChat) {
        if (starting && currentPageId() === 'rightNavHolder' && !characterLibraryOpen()) closePages();
        const shown = homeScreenOpen() || currentPageId() === 'pt-chats';
        ensureHome();
        if (shown && draw) refreshChatsHome();
        return;
    }
    syncHomeScreen(null);
    // On a phone a chat that opens (from anywhere) takes the screen; desktop keeps the list beside it.
    if (!deps.isWide() && currentPageId() === 'pt-chats') closePages();
    else if (draw) refreshChatsHome();
}
