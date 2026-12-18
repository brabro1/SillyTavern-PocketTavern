// Story Moments (lightweight message pins): saves bookmarked message ids per chat under
// extension_settings.mobileUI.pinnedMessages without touching SillyTavern's chat files (AGENTS.md Rule 1).
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { CHAT } from '../st/selectors.ts';
import { svgIcon } from '../ui/icons.ts';
import { unfold } from '../views/messages.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'message-pins';
const MAX_PINS_PER_CHAT = 50;
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'MenuSheet' | 'active' | 'buzz' | 'closeSheet' | 'context' | 'motionAllowed' | 'saveSettings' | 'settings' | 'showSheet'> = null!;

export function setupMessagePins(supplied: typeof deps) {
    deps = supplied;
}

function currentChatKey() {
    const context = deps?.context?.();
    const chatId = context?.getCurrentChatId?.();
    if (!chatId) return '';
    const owner = context.groupId ? `g:${context.groupId}` : `c:${context.characterId ?? ''}`;
    return `${owner}|${chatId}`;
}

/** A pinned message: its index, who wrote it, a preview, and when it was sent and pinned. */
export type Pin = { mesId: number; name: string; preview: string; sendDate: string | number; at: number };

function storeMap(): Record<string, Pin[]> {
    const s = deps?.settings?.();
    if (!s) return {};
    if (!s.pinnedMessages || typeof s.pinnedMessages !== 'object' || Array.isArray(s.pinnedMessages)) {
        s.pinnedMessages = {};
    }
    return s.pinnedMessages as Record<string, Pin[]>;
}

/** Pins for the open chat, sorted by message order. */
export function currentPins() {
    const key = currentChatKey();
    if (!key) return [];
    const list = storeMap()[key];
    return Array.isArray(list) ? list : [];
}

export function isMessagePinned(mesId: number) {
    const id = Number(mesId);
    if (!Number.isFinite(id)) return false;
    return currentPins().some(pin => pin.mesId === id);
}

export function toggleMessagePin(mes: HTMLElement) {
    const key = currentChatKey();
    if (!key || !mes) return false;
    const mesId = Number(mes.getAttribute('mesid'));
    if (!Number.isFinite(mesId)) return false;
    const map = storeMap();
    const list = Array.isArray(map[key]) ? [...map[key]] : [];
    const existing = list.findIndex(pin => pin.mesId === mesId);
    let pinned: boolean;
    if (existing >= 0) {
        list.splice(existing, 1);
        pinned = false;
    } else {
        const message = deps.context().chat?.[mesId];
        const rawText = (message?.extra?.display_text ?? message?.mes ?? mes.querySelector('.mes_text')?.textContent ?? '').replace(/\s+/g, ' ').trim();
        const name = (message?.name ?? mes.querySelector('.name_text')?.textContent ?? '').trim();
        list.push({ mesId, name, preview: rawText.slice(0, 140), sendDate: message?.send_date ?? '', at: Date.now() });
        list.sort((a, b) => a.mesId - b.mesId);
        if (list.length > MAX_PINS_PER_CHAT) list.splice(0, list.length - MAX_PINS_PER_CHAT);
        pinned = true;
    }
    if (list.length) map[key] = list;
    else delete map[key];
    deps.saveSettings();
    syncPinnedMarks();
    return pinned;
}

/** Reconciles stored pin indices after messages are deleted (indices shift down when earlier messages go). */
export function reconcilePinsOnDelete() {
    const key = currentChatKey();
    if (!key) return;
    const map = storeMap();
    const list = map[key];
    if (!Array.isArray(list) || !list.length) return;
    const chat = deps.context().chat ?? [];
    const snippet = (msg: StMessage | undefined) => ((msg?.extra?.display_text ?? msg?.mes ?? '') || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    const matches = (pin: Pin, msg: StMessage | undefined) => {
        if (!msg) return false;
        if (pin.sendDate && msg.send_date && pin.sendDate === msg.send_date) return true;
        return !!pin.preview && snippet(msg) === pin.preview;
    };
    let changed = false;
    const next: Pin[] = [];
    for (const pin of list) {
        if (matches(pin, chat[pin.mesId])) {
            next.push(pin);
            continue;
        }
        // Search downward from pin.mesId (deleting earlier messages can only shift indices down).
        let found = -1;
        for (let i = Math.min(pin.mesId - 1, chat.length - 1); i >= 0; i--) {
            if (matches(pin, chat[i])) {
                found = i;
                break;
            }
        }
        if (found >= 0) {
            next.push({ ...pin, mesId: found });
            changed = true;
        } else {
            changed = true;
        }
    }
    if (!changed) return;
    if (next.length) map[key] = next;
    else delete map[key];
    deps.saveSettings();
    syncPinnedMarks();
}

export function removePin(mesId: number) {
    const key = currentChatKey();
    if (!key) return;
    const map = storeMap();
    const list = Array.isArray(map[key]) ? map[key].filter(pin => pin.mesId !== mesId) : [];
    if (list.length) map[key] = list;
    else delete map[key];
    deps.saveSettings();
    syncPinnedMarks();
}

/** Adds or removes the subtle pinned mark on messages in #chat (completely cleared on teardown). */
export function syncPinnedMarks() {
    if (!deps?.active() || !deps.settings().chatStyle) {
        document.querySelectorAll(`${CHAT} > .mes.pt-mes-pinned, ${CHAT} > .mes.pt-mes-flash`).forEach(el => {
            el.classList.remove('pt-mes-pinned', 'pt-mes-flash');
        });
        return;
    }
    const pinnedIds = new Set(currentPins().map(pin => pin.mesId));
    for (const mes of document.querySelectorAll(`${CHAT} > .mes`)) {
        const id = Number(mes.getAttribute('mesid'));
        mes.classList.toggle('pt-mes-pinned', pinnedIds.has(id));
    }
}

function jumpToMessage(mesId: number) {
    deps.closeSheet(true);
    const chatLen = deps.context().chat?.length ?? 0;
    if (mesId < 0 || mesId >= chatLen) {
        removePin(mesId);
        globalThis.toastr?.info(t('That message is no longer in this chat.'));
        return;
    }
    const mes = document.querySelector(`${CHAT} > .mes[mesid="${mesId}"]`);
    if (!mes) {
        globalThis.toastr?.info(t('That message is further up in the chat. Scroll up to load earlier messages.'));
        return;
    }
    unfold(mes);
    mes.scrollIntoView({ behavior: deps.motionAllowed() ? 'smooth' : 'auto', block: 'center' });
    mes.classList.remove('pt-mes-flash');
    void mes.offsetWidth;
    mes.classList.add('pt-mes-flash');
    window.setTimeout(safe(SOURCE, () => mes.classList.remove('pt-mes-flash')), 1400);
}

/** Opens the Pinned messages sheet from Chat ⋯. */
export function openPinnedSheet() {
    const sheet = new deps.MenuSheet({
        title: t('Pinned messages'),
        subtitle: t('Story moments saved from this chat'),
        fill: body => {
            const pins = currentPins();
            if (!pins.length) {
                body.append(h('div', { class: 'pt-pins-empty' }, [
                    svgIcon('bookmark', 'pt-pins-empty-icon'),
                    h('p', { class: 'pt-pins-empty-title', text: 'No pinned messages yet' }),
                    h('p', { class: 'pt-pins-empty-note', text: 'Open any message menu and choose Pin message to bookmark key story moments.' }),
                ]));
                return;
            }
            const list = h('div', { class: 'pt-list-group' }, pins.map(pin => {
                const liveMsg = deps.context().chat?.[pin.mesId];
                const preview = ((liveMsg?.extra?.display_text ?? liveMsg?.mes ?? pin.preview) || '').replace(/\s+/g, ' ').trim().slice(0, 140);
                const speaker = (liveMsg?.name ?? pin.name) || t('Message');
                return h('div', { class: 'pt-list-row pt-list-row--object pt-pin-row' }, [
                    h('button', {
                        type: 'button',
                        class: 'pt-list-row-main pt-focus',
                        onclick: () => {
                            deps.buzz(6);
                            jumpToMessage(pin.mesId);
                        },
                    }, [
                        svgIcon('bookmark', 'pt-list-row-icon pt-pin-icon'),
                        h('span', { class: 'pt-list-row-text' }, [
                            h('span', { class: 'pt-list-row-title', raw: `${speaker} · #${pin.mesId + 1}` }),
                            h('span', { class: 'pt-list-row-subtitle', raw: preview || '…' }),
                        ]),
                    ]),
                    h('button', {
                        type: 'button',
                        class: 'pt-icon-btn pt-focus pt-press',
                        'aria-label': 'Unpin message',
                        title: 'Unpin message',
                        onclick: event => {
                            event.stopPropagation();
                            deps.buzz(6);
                            removePin(pin.mesId);
                            sheet.refresh();
                        },
                    }, [svgIcon('x')]),
                ]);
            }));
            body.append(list);
        },
    });
    deps.showSheet(sheet);
}
