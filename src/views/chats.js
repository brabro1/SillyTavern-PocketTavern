// The Chats place (DESIGN.md → Key screens → Chats (home)): Search everything at the top, quick picks, then
// pinned chats and recent chats under date headers. With search text, results are grouped by kind: Places, Characters,
// Chats, Lorebooks, Settings. On a phone it is the place's own screen; on desktop it fills the panel
// beside the chat. Every action comes from the shell, which runs SillyTavern's own functions.
import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { avatar } from '../ui/avatar.js';
import { chatRow, chatWhen, formatPreview, parseChatTime } from '../ui/chat-row.js';
import { button } from '../ui/button.js';
import { emptyState } from '../ui/feedback.js';
import { svgIcon } from '../ui/icons.js';
import { stLogo } from '../ui/st-logo.js';
import { pick, pickRow } from '../ui/picks.js';
import { searchBox } from '../ui/field.js';
import { listGroup, listRow } from '../ui/list.js';

/** Characters (or groups) shown before "Show all chats". */
const FIRST_GROUPS = 30;
/** People shown in the Most chatted strip. */
const QUICK_PICKS = 10;
/** Canonical date bucket order: newest day first, never Map insertion order. */
const DAY_ORDER = ['Today', 'Yesterday', 'Earlier this week', 'Older'];
const LIMITS = { place: 5, character: 12, chat: 12, lorebook: 8, setting: 12 };
const KIND_TITLES = { place: 'Places', character: 'Characters', chat: 'Chats', lorebook: 'Lorebooks', setting: 'Settings' };

const normalize = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const chatTime = chat => parseChatTime(chat?.last_mes) || 0;


/**
 * @typedef {object} RecentChat one entry of SillyTavern's /api/chats/recent
 * @property {string} file_name
 * @property {string} [avatar] the character's avatar file, for a character chat
 * @property {string} [group] the group's id, for a group chat
 * @property {string} [mes] the last message
 * @property {number} [chat_items] how many messages
 * @property {number} [last_mes] when it was last written to
 *
 * @typedef {object} SearchItem
 * @property {'place'|'character'|'lorebook'|'setting'} kind
 * @property {string} [title] Pocket Tavern's own words (translated)
 * @property {string} [rawTitle] a name (user data, or SillyTavern's own label)
 * @property {string} [subtitle] where it is (translated)
 * @property {string} [icon]
 * @property {string} [picture] an avatar's URL (characters)
 * @property {string} text what the search matches against
 * @property {() => void} run
 */

/**
 * @param {object} actions supplied by the shell
 * @param {() => Promise<RecentChat[]>} actions.recentChats pinned first, then newest first
 * @param {(chat: RecentChat) => { name: string, picture?: string }} actions.owner who the chat is with
 * @param {(chat: RecentChat) => boolean} actions.isOpen it is the chat open right now
 * @param {(chat: RecentChat) => boolean} actions.isPinned
 * @param {(chat: RecentChat) => void} actions.openChat
 * @param {(chat: RecentChat) => void} actions.showCharacter the character's page, without opening the chat
 * @param {(chat: RecentChat, button: HTMLElement) => void} actions.chatMenu
 * @param {() => Promise<SearchItem[]>} actions.searchIndex everything else Search everything finds
 * @param {() => void} actions.chooseCharacter
 * @param {{ picture: string, open: () => void } | null} actions.assistant SillyTavern's Assistant, when it has one
 * @param {{ newChat: (chat: RecentChat) => void, allChats: (chat: RecentChat) => void, character: ((chat: RecentChat) => void) | null }} actions.withOwner
 *        what to do with the character (or group) of a chat
 * @returns {import('../shell/page.js').PageSpec}
 */
export function chatsPage(actions) {
    // Kept while the page is drawn again (a chat opened beside it on desktop), so the search stays.
    let query = '';
    let showAll = false;
    /** Whose list of chats is open, by owner key; remembered while the app stays open. */
    const openGroups = new Set();
    // The last list, shown at once while a fresh one loads (no flash of "Loading" when it is drawn again).
    /** @type {RecentChat[] | null} */
    let cached = null;
    /** Cached search index (10 s TTL so typing or reopening search stays instant). */
    let cachedIndex = null;
    let cachedIndexAt = 0;

    return {
        title: 'Chats',
        long: 'Pinned and recent chats',
        icon: 'chats',
        render: body => {
            let chats = cached;
            /** @type {SearchItem[] | null} */
            let index = Date.now() - cachedIndexAt < 10000 ? cachedIndex : null;
            let indexLoading = false;
            let drawnSig = '';
            const results = h('div', { class: 'pt-chats-results' });
            const search = searchBox({
                placeholder: 'Search everything',
                onSearch: value => {
                    query = value;
                    draw();
                },
            });
            const input = search.querySelector('input');
            input.value = query;
            search.querySelector('.pt-search-box-clear').hidden = !query;
            // Enter opens the first result, so Ctrl+K, a few letters and Enter gets you there.
            input.addEventListener('keydown', event => {
                if (event.key !== 'Enter' || event.isComposing) return;
                event.preventDefault();
                const next = input.value.trim();
                if (!next) return;
                if (next !== query) {
                    query = next;
                    draw();
                }
                results.querySelector('.pt-list-row, .pt-chat-row-main')?.click();
            });
            const newBtn = actions.newChat ? h('button', {
                type: 'button',
                class: 'pt-chats-new pt-focus pt-press',
                'aria-label': 'New chat',
                title: 'New chat',
                onclick: event => actions.newChat(event.currentTarget),
            }, [svgIcon('plus')]) : null;
            body.append(h('div', { class: 'pt-chats-search' }, [search, newBtn]), results);

            const row = chat => {
                const who = actions.owner(chat);
                return chatRow({
                    who: who.name,
                    picture: avatar({ name: who.name, src: who.picture, size: 40 }),
                    fileName: chat.file_name,
                    preview: chat.mes ?? '',
                    count: Number(chat.chat_items),
                    time: parseChatTime(chat.last_mes),
                    open: actions.isOpen(chat),
                    pinned: actions.isPinned(chat),
                    onOpen: () => actions.openChat(chat),
                    onMenu: button => actions.chatMenu(chat, button),
                    // The picture opens their page; the rest of the row opens the chat.
                    onPicture: chat.group ? null : () => actions.showCharacter(chat),
                });
            };
            const section = (title, rows) => h('section', { class: 'pt-chats-section' }, [
                h('div', { class: 'pt-chats-section-head' }, [
                    h('div', { class: 'pt-list-header', text: title }),
                    h('span', { class: 'pt-chats-section-count', raw: String(rows.length), 'aria-hidden': 'true' }),
                ]),
                h('div', { class: 'pt-chats-rows' }, rows),
            ]);
            const ownerKey = chat => (chat.group ? `g:${chat.group}` : `c:${chat.avatar}`);

            /**
             * One character's (or group's) recent chats: the latest as a row, and when there are more, a
             * dropdown with New chat, All chats and the character, then every other recent chat with them.
             */
            const groupCard = chats => {
                const latest = chats[0];
                // Only one chat with them: just the row (its ⋯ has New chat and All chats).
                if (chats.length === 1) return row(latest);
                const key = ownerKey(latest);
                const card = h('div', { class: 'pt-chat-group-card' }, [row(latest)]);
                const action = (icon, label, run) => h('button', { type: 'button', class: 'pt-chat-group-action pt-focus pt-press', onclick: () => run(latest) }, [svgIcon(icon), h('span', { text: label })]);
                const panel = h('div', { class: 'pt-chat-group-panel' }, [
                    h('div', { class: 'pt-chat-group-actions' }, [
                        action('plus', 'New chat', actions.withOwner.newChat),
                        action('history', 'All chats', actions.withOwner.allChats),
                        actions.withOwner.character && !latest.group ? action('user', 'Character', actions.withOwner.character) : null,
                    ]),
                    ...chats.slice(1).map(row),
                ]);
                const name = actions.owner(latest).name;
                const toggle = h('button', { type: 'button', class: 'pt-chat-group-toggle pt-focus' }, [
                    h('span', { class: 'pt-chat-group-count', raw: chats.length === 2 ? t('1 more chat') : t('{count} more chats', { count: chats.length - 1 }) }),
                    svgIcon('chevron-down', 'pt-chat-group-chevron'),
                ]);
                toggle.setAttribute('aria-label', `${toggle.textContent} · ${name}`);
                const setOpen = open => {
                    card.classList.toggle('pt-chat-group-card--open', open);
                    toggle.setAttribute('aria-expanded', String(open));
                    if (open) openGroups.add(key);
                    else openGroups.delete(key);
                };
                toggle.addEventListener('click', () => setOpen(!card.classList.contains('pt-chat-group-card--open')));
                card.append(toggle, panel);
                setOpen(openGroups.has(key));
                return card;
            };

            /**
             * Most chatted strip (DESIGN.md → Chats (home)): characters and groups ranked by actual usage
             * (total messages and chat count across all chats, including pinned, with recency as tie-breaker),
             * followed by SillyTavern's Assistant when not already ranked among your active chats.
             */
            const quickPicks = allChats => {
                if (actions.showQuickPicks && !actions.showQuickPicks()) return null;
                const usage = new Map();
                for (const chat of allChats) {
                    const key = ownerKey(chat);
                    let entry = usage.get(key);
                    if (!entry) {
                        entry = { chats: [], messages: 0, latest: 0 };
                        usage.set(key, entry);
                    }
                    entry.chats.push(chat);
                    entry.messages += Math.max(0, Number(chat.chat_items) || 0);
                    entry.latest = Math.max(entry.latest, chatTime(chat));
                }
                for (const entry of usage.values()) {
                    entry.chats.sort((a, b) => chatTime(b) - chatTime(a));
                }
                const ranked = [...usage.values()].sort((a, b) => {
                    const scoreA = a.messages + Math.max(0, a.chats.length - 1) * 10;
                    const scoreB = b.messages + Math.max(0, b.chats.length - 1) * 10;
                    return scoreB - scoreA || b.chats.length - a.chats.length || b.latest - a.latest;
                });
                const picks = [];
                let assistantIncluded = false;
                for (const entry of ranked.slice(0, QUICK_PICKS)) {
                    const latest = entry.chats[0];
                    const who = actions.owner(latest);
                    const isAssistant = !!actions.assistant && who.picture === actions.assistant.picture;
                    if (isAssistant) assistantIncluded = true;
                    const meta = entry.chats.length > 1
                        ? t('{count} chats', { count: entry.chats.length })
                        : (entry.messages > 0 ? (entry.messages === 1 ? t('1 msg') : t('{count} msgs', { count: entry.messages })) : '');
                    const top = picks.length === 0 && (entry.messages > 0 || entry.chats.length > 0);
                    if (isAssistant) {
                        picks.push(pick({
                            name: t('Assistant'),
                            picture: actions.assistant.picture,
                            label: t('Ask the Assistant'),
                            meta: meta || t('Quick chat'),
                            onClick: actions.assistant.open,
                            open: entry.chats.some(actions.isOpen),
                            top,
                        }));
                    } else if (latest.group) {
                        picks.push(pick({
                            name: who.name,
                            picture: who.picture,
                            label: t('Open the latest chat with {name}', { name: who.name }),
                            meta,
                            onClick: () => actions.openChat(latest),
                            open: entry.chats.some(actions.isOpen),
                            top,
                        }));
                    } else {
                        picks.push(pick({
                            name: who.name,
                            picture: who.picture,
                            label: t('Open the page of {name}', { name: who.name }),
                            meta,
                            onClick: () => actions.showCharacter(latest),
                            open: entry.chats.some(actions.isOpen),
                            top,
                        }));
                    }
                }
                if (actions.assistant && !assistantIncluded) {
                    picks.push(pick({
                        name: t('Assistant'),
                        picture: actions.assistant.picture,
                        label: t('Ask the Assistant'),
                        meta: t('Quick chat'),
                        onClick: actions.assistant.open,
                    }));
                }
                if (!picks.length) return null;
                return h('section', { class: 'pt-chats-section pt-chats-picks-section' }, [
                    h('div', { class: 'pt-list-header', text: 'Most chatted' }),
                    pickRow(picks, t('Most chatted')),
                ]);
            };

            /** Today, Yesterday, Earlier this week or Older, from when a chat was last written to. */
            const dayBucket = time => {
                const at = parseChatTime(time);
                if (!at) return 'Older';
                const now = new Date();
                const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
                if (at >= today) return 'Today';
                if (at >= today - 86400000) return 'Yesterday';
                if (at >= today - 6 * 86400000) return 'Earlier this week';
                return 'Older';
            };

            const viewMode = () => (actions.chatsView?.() === 'character' ? 'character' : 'recent');

            const modeBar = () => {
                const current = viewMode();
                const tab = (id, label) => h('button', {
                    type: 'button',
                    role: 'tab',
                    class: `pt-chats-mode-btn pt-focus pt-press${current === id ? ' pt-chats-mode-btn--on' : ''}`,
                    'aria-selected': String(current === id),
                    'data-mode': id,
                    onclick: () => {
                        if (viewMode() === id) return;
                        actions.setChatsView?.(id);
                        draw();
                    },
                }, [h('span', { text: label })]);
                return h('div', { class: 'pt-chats-mode', role: 'tablist', 'aria-label': 'Chat list view' }, [
                    tab('recent', 'Recent'),
                    tab('character', 'By character'),
                ]);
            };

            const chatList = () => {
                if (chats === null) return [h('p', { class: 'pt-chats-note', text: 'Loading chats…' })];
                if (!chats.length) return [quickPicks([]), emptyState({ icon: 'chats', text: 'No chats yet', action: { label: 'Choose a character', onClick: actions.chooseCharacter } })].filter(Boolean);
                const mode = viewMode();
                const pinned = chats.filter(actions.isPinned).sort((a, b) => chatTime(b) - chatTime(a));
                // The rest grouped by character (or group chat), newest chat first inside each group.
                const groups = new Map();
                for (const chat of chats.filter(item => !actions.isPinned(item))) {
                    const key = ownerKey(chat);
                    if (!groups.has(key)) groups.set(key, []);
                    groups.get(key).push(chat);
                }
                for (const list of groups.values()) list.sort((a, b) => chatTime(b) - chatTime(a));
                const all = [...groups.values()];
                const out = [quickPicks(chats), modeBar()].filter(Boolean);
                if (pinned.length) out.push(section('Pinned', pinned.map(row)));
                if (mode === 'character') {
                    // Kahvana's view: every character and group sorted A-Z with all their chats tucked under one card.
                    all.sort((a, b) => actions.owner(a[0]).name.localeCompare(actions.owner(b[0]).name, undefined, { sensitivity: 'base' }));
                    const shown = showAll ? all : all.slice(0, FIRST_GROUPS);
                    if (shown.length) out.push(section('Characters', shown.map(groupCard)));
                    if (shown.length < all.length) {
                        out.push(h('button', {
                            type: 'button',
                            class: 'pt-button pt-button--quiet pt-focus pt-press pt-chats-more',
                            onclick: () => {
                                showAll = true;
                                draw();
                            },
                        }, [h('span', { class: 'pt-button-label', text: 'Show all chats' })]));
                    }
                    return out;
                }
                all.sort((a, b) => chatTime(b[0]) - chatTime(a[0]));
                const shown = showAll ? all : all.slice(0, FIRST_GROUPS);
                // Recent, under date headers in strict chronological order (Today always above Yesterday).
                const buckets = new Map();
                for (const group of shown) {
                    const bucket = dayBucket(group[0].last_mes);
                    if (!buckets.has(bucket)) buckets.set(bucket, []);
                    buckets.get(bucket).push(group);
                }
                for (const bucket of DAY_ORDER) {
                    const list = buckets.get(bucket);
                    if (list?.length) out.push(section(bucket, list.map(groupCard)));
                }
                if (shown.length < all.length) {
                    out.push(h('button', {
                        type: 'button',
                        class: 'pt-button pt-button--quiet pt-focus pt-press pt-chats-more',
                        onclick: () => {
                            showAll = true;
                            draw();
                        },
                    }, [h('span', { class: 'pt-button-label', text: 'Show all chats' })]));
                }
                return out;
            };

            const searchResults = () => {
                const words = normalize(query).split(/\s+/).filter(Boolean);
                const hit = text => {
                    const haystack = normalize(text);
                    return words.every(word => haystack.includes(word));
                };
                if (!index && !indexLoading) {
                    indexLoading = true;
                    actions.searchIndex().then(items => {
                        index = items;
                        cachedIndex = items;
                        cachedIndexAt = Date.now();
                        if (results.isConnected && query) draw();
                    });
                }
                const found = { place: [], character: [], lorebook: [], setting: [] };
                for (const item of index ?? []) {
                    if (found[item.kind].length < LIMITS[item.kind] && hit(item.text)) found[item.kind].push(item);
                }
                const chatHits = (chats ?? []).filter(chat => hit(`${actions.owner(chat).name} ${chat.file_name} ${chat.mes ?? ''}`)).slice(0, LIMITS.chat);
                const listRows = items => items.map(item => listRow({
                    title: item.title,
                    rawTitle: item.rawTitle,
                    subtitle: item.subtitle,
                    icon: item.picture === undefined ? item.icon : undefined,
                    start: item.picture !== undefined ? avatar({ name: item.rawTitle ?? item.title ?? '', src: item.picture, size: 32 }) : undefined,
                    end: 'nav',
                    onClick: item.run,
                }));
                const out = [];
                for (const kind of ['place', 'character']) if (found[kind].length) out.push(listGroup({ header: KIND_TITLES[kind], rows: listRows(found[kind]) }));
                if (chatHits.length) out.push(section(KIND_TITLES.chat, chatHits.map(row)));
                for (const kind of ['lorebook', 'setting']) if (found[kind].length) out.push(listGroup({ header: KIND_TITLES[kind], rows: listRows(found[kind]) }));
                if (out.length) return out;
                if (!index || chats === null) return [h('p', { class: 'pt-chats-note', text: 'Searching…' })];
                return [emptyState({ icon: 'search', text: 'Nothing matches that.' })];
            };

            const listSig = list => {
                if (!Array.isArray(list)) return 'null';
                return `${viewMode()}|${showAll ? 1 : 0}|${list.length}|${list.map(c => `${c.group ?? c.avatar ?? ''}:${c.file_name}:${c.last_mes ?? ''}:${c.chat_items ?? ''}:${actions.isOpen(c) ? 1 : 0}:${actions.isPinned(c) ? 1 : 0}:${String(c.mes ?? '').slice(0, 40)}`).join('\u0001')}`;
            };
            const draw = () => {
                if (!query) drawnSig = listSig(chats);
                results.replaceChildren(...(query ? searchResults() : chatList()));
            };
            actions.recentChats().then(list => {
                chats = list;
                cached = list;
                // Skip full DOM rebuild when the fresh server response matches what is already on screen (no avatar flash).
                if (results.isConnected && (query || listSig(list) !== drawnSig)) draw();
            });
            draw();
        },
    };
}

/**
 * Desktop's chat column while no chat is open: SillyTavern's logo in the theme's colours, the versions, the ways in, and
 * up to three recent chats to pick right back up.
 * @param {object} actions
 * @param {string} actions.version e.g. "Pocket Tavern 3.5.0 · SillyTavern 1.13.2" (shown as it is)
 * @param {(() => void) | null} actions.assistant
 * @param {(() => void) | null} actions.showChats when the list is not already in the panel
 * @param {() => void} actions.chooseCharacter
 * @param {{ name: string, picture?: string, preview: string, time: number | string, open: () => void }[]} [actions.recent]
 */
export function chatsWelcome({ version, assistant, showChats, chooseCharacter, recent = [] }) {
    const hero = h('div', { class: 'pt-welcome' }, [
        h('div', { class: 'pt-welcome-logo-wrap', 'aria-hidden': 'true' }, [
            stLogo('pt-welcome-logo'),
        ]),
        h('div', { class: 'pt-welcome-title', role: 'heading', 'aria-level': '2', text: 'Welcome back' }),
        h('div', { class: 'pt-welcome-version', raw: version }),
        h('p', { class: 'pt-welcome-text', text: assistant ? 'Pick up a chat, start one with a character, or ask the Assistant.' : 'Pick up a chat, or start one with a character.' }),
        h('div', { class: 'pt-welcome-actions' }, [
            assistant ? button({ label: 'Ask the Assistant', kind: 'primary', icon: 'bot', onClick: assistant }) : null,
            showChats ? button({ label: 'Show chats', icon: 'chats', onClick: showChats }) : null,
            button({ label: 'Choose a character', icon: 'users', onClick: chooseCharacter }),
        ]),
    ]);
    if (!recent.length) return h('div', { class: 'pt-welcome-stack' }, [hero]);
    const cards = recent.slice(0, 3).map(item => {
        const preview = h('span', { class: 'pt-welcome-recent-preview', dir: 'auto' });
        preview.append(formatPreview(item.preview));
        const when = chatWhen(item.time);
        return h('button', { type: 'button', class: 'pt-welcome-recent-card pt-focus pt-press', onclick: item.open }, [
            avatar({ name: item.name, src: item.picture, size: 40 }),
            h('span', { class: 'pt-welcome-recent-body' }, [
                h('span', { class: 'pt-welcome-recent-line' }, [
                    h('b', { class: 'pt-welcome-recent-name', raw: item.name, dir: 'auto' }),
                    when ? h('small', { class: 'pt-welcome-recent-when', raw: when }) : null,
                ]),
                preview,
            ]),
        ]);
    });
    return h('div', { class: 'pt-welcome-stack' }, [
        hero,
        h('div', { class: 'pt-welcome-recent' }, [
            h('div', { class: 'pt-welcome-recent-head', text: 'Pick up where you left off' }),
            h('div', { class: 'pt-welcome-recent-grid' }, cards),
        ]),
    ]);
}
