// Messages in the chat (DESIGN.md → Key screens → The chat → Messages): versions (the counter, and dragging
// the last reply sideways), long older messages that fold with Show more, and Jump to latest. The messages
// themselves are SillyTavern's (#chat .mes); this marks them, adds a few controls, and presses SillyTavern's
// own buttons. Styles in styles/views/messages.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { chatIsWindowed } from '../compat/tauritavern.ts';
import { shieldFromDrawerAutoClose } from '../st/drawers.ts';
import { CHAT, DELETE_MES_BAR, MESSAGE_EDITOR } from '../st/selectors.ts';
import { chatWhen } from '../ui/chat-row.ts';
import { svgIcon } from '../ui/icons.ts';

import type { AppDeps } from '../core/deps.ts';
/** Longer than this (characters), an older message folds. */
const LONG_MESSAGE = 2500;

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'buzz' | 'context' | 'generating' | 'motion'> & {
    drafting: () => boolean;
    enabled: () => { chat: boolean; fold: boolean; jump: boolean; drag: boolean; dayDividers: boolean; compactTimestamps: boolean; codeCopy: boolean; modelNames: boolean };
    generatingType: () => string;
    heightsChanged: () => void;
    /** Messages are being picked to delete: they have to be seen. */
    picking: () => void;
} = null!;

export function setupMessages(supplied: typeof deps) {
    deps = supplied;
}

// ---- versions: "2/3" only when there is more than one --------------------------------------------

/** SillyTavern writes the full date into the same place again after a swipe or Continue: shorten it before it is seen. */
let datesWatch: MutationObserver | null = null;

/** One date, shortened. Safe to call again: a date already short stays as it is. */
function shortenDate(el: HTMLElement) {
    const full = el.textContent?.trim();
    if (!full || full === el.dataset.ptShortTime) return;
    const short = chatWhen(full);
    if (!short || short === full) {
        delete el.dataset.ptFullTime;
        delete el.dataset.ptShortTime;
        return;
    }
    el.dataset.ptFullTime = full;
    el.dataset.ptShortTime = short;
    if (!el.getAttribute('title')) el.setAttribute('title', full);
    el.textContent = short;
}

/**
 * Shortens verbose message timestamps ("November 28, 2026 11:28 AM" → "11:28 AM" or "Nov 28") while keeping
 * the full date in the title attribute. Restores SillyTavern's exact text when Pocket Tavern turns off.
 */
function syncTimestamps(on: boolean, chatEl?: HTMLElement) {
    if (!on) {
        datesWatch?.disconnect();
        datesWatch = null;
        for (const el of document.querySelectorAll(`${CHAT} .timestamp[data-pt-ts]`)) {
            if (el.dataset.ptFullTime) {
                el.textContent = el.dataset.ptFullTime;
                if (el.getAttribute('title') === el.dataset.ptFullTime) el.removeAttribute('title');
                delete el.dataset.ptFullTime;
                delete el.dataset.ptShortTime;
            }
            delete el.dataset.ptTs;
        }
        for (const mes of document.querySelectorAll(`${CHAT} > .mes[data-pt-ts-done]`)) {
            delete mes.dataset.ptTsDone;
        }
        return;
    }
    if (!chatEl) return;
    // Only the dates themselves are watched, never the text of a reply as it is written.
    datesWatch ??= new MutationObserver(safe('messages: dates', records => {
        for (const el of new Set(records.map(record => record.target as HTMLElement))) shortenDate(el);
    }));
    for (const mes of chatEl.querySelectorAll(':scope > .mes:not([data-pt-ts-done])')) {
        mes.dataset.ptTsDone = '1';
        const el = mes.querySelector('.ch_name .timestamp');
        if (!el) continue;
        el.dataset.ptTs = '1';
        shortenDate(el);
        datesWatch.observe(el, { childList: true });
    }
}

/**
 * "openrouter/anthropic/claude-sonnet-4-5-20250929" → "claude-sonnet-4-5": the model's own name, without the
 * provider's path, a date stamp or a file ending. The full name stays in the label's title.
 */
function shortModelName(model: string) {
    let name = String(model ?? '').trim();
    if (!name) return '';
    name = name.split(/[\\/]/).filter(Boolean).pop() ?? name;
    name = name.replace(/\.(gguf|bin|safetensors|exl2)$/i, '').replace(/:latest$/i, '');
    name = name.replace(/[-_@](\d{4}-?\d{2}-?\d{2}|\d{8})$/, '');
    return name;
}

/**
 * The model that wrote each reply (SillyTavern keeps it per version, in `extra.model`), as a quiet label right
 * after the character's name. Only the last reply and messages not yet seen are looked at, so a long chat
 * costs nothing after it has loaded; a new version of the last reply updates its label.
 */
function syncModelNames(on: boolean, chatEl?: HTMLElement) {
    if (!on) {
        document.querySelectorAll(`${CHAT} .pt-model`).forEach(label => label.remove());
        document.querySelectorAll(`${CHAT} > .mes[data-pt-model]`).forEach(mes => delete mes.dataset.ptModel);
        return;
    }
    if (!chatEl) return;
    const chat = deps.context().chat ?? [];
    for (const mes of chatEl.querySelectorAll(':scope > .mes:not([data-pt-model]), :scope > .mes.last_mes')) {
        const message = chat[Number(mes.getAttribute('mesid'))];
        const model = message && !message.is_user && !message.is_system ? String(message.extra?.model ?? '').trim() : '';
        const api = message?.extra?.api ? String(message.extra.api) : '';
        const key = model ? `${api}|${model}` : '-';
        if (mes.dataset.ptModel === key) continue;
        mes.dataset.ptModel = key;
        const name = mes.querySelector('.ch_name .name_text');
        let label = mes.querySelector('.ch_name .pt-model');
        const short = shortModelName(model);
        if (!short || !name) {
            label?.remove();
            continue;
        }
        if (!label) {
            label = h('span', { class: 'pt-model' });
            name.after(label);
        }
        label.textContent = short;
        label.setAttribute('title', api ? `${api}: ${model}` : model);
    }
}

/**
 * Adds a quiet Copy button to fenced code blocks in messages; removes them cleanly on teardown.
 */
function syncCodeCopy(on: boolean, chatEl?: HTMLElement) {
    if (!on) {
        document.querySelectorAll(`${CHAT} .pt-code-copy`).forEach(btn => btn.remove());
        document.querySelectorAll(`${CHAT} pre[data-pt-copy]`).forEach(pre => delete pre.dataset.ptCopy);
        document.querySelectorAll(`${CHAT} > .mes[data-pt-ts-done]`).forEach(mes => delete mes.dataset.ptTsDone);
        return;
    }
    if (!chatEl) return;
    for (const pre of chatEl.querySelectorAll(':scope > .mes .mes_text pre:not([data-pt-copy])')) {
        pre.dataset.ptCopy = '1';
        if (pre.querySelector(':scope > .pt-code-copy')) continue;
        const btn = h('button', {
            type: 'button',
            class: 'pt-code-copy pt-focus pt-press',
            'aria-label': 'Copy code',
            title: 'Copy code',
            onclick: event => {
                event.preventDefault();
                event.stopPropagation();
                const code = pre.querySelector('code')?.textContent ?? pre.textContent ?? '';
                navigator.clipboard?.writeText?.(code).catch(() => {});
                deps.buzz(6);
                btn.classList.add('pt-code-copy--done');
                btn.replaceChildren(svgIcon('check'));
                window.setTimeout(safe('messages: copy code', () => {
                    if (!btn.isConnected) return;
                    btn.classList.remove('pt-code-copy--done');
                    btn.replaceChildren(svgIcon('copy'));
                }), 1400);
            },
        }, [svgIcon('copy')]);
        pre.append(btn);
    }
}

/**
 * Parses a SillyTavern message date into a valid Date (or null).
 */
function parseMessageDate(raw: string | number | Date | undefined) {
    if (!raw) return null;
    if (typeof raw === 'number') {
        const d = new Date(raw);
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const text = String(raw).trim();
    if (!text) return null;
    // SillyTavern formats like "2026-11-28@11h28m" or "November 28, 2026 11:28 AM"
    const normalized = text.replace(/@(\d+)h(\d+)m.*$/i, ' $1:$2');
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
}

let dayFmtSameYear: Intl.DateTimeFormat | null = null;
let dayFmtOtherYear: Intl.DateTimeFormat | null = null;

function dayDividerLabel(date: Date, nowYear: number, todayStart: number) {
    const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const diffDays = Math.round((todayStart - dateStart) / 86400000);
    if (diffDays === 0) return t('Today');
    if (diffDays === 1) return t('Yesterday');
    const sameYear = date.getFullYear() === nowYear;
    try {
        if (sameYear) {
            dayFmtSameYear ??= new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
            return dayFmtSameYear.format(date);
        }
        dayFmtOtherYear ??= new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        return dayFmtOtherYear.format(date);
    } catch {
        return date.toDateString();
    }
}

let lastDividerSig = '';

/**
 * Sets a quiet data-pt-day attribute on messages that start a new calendar day (rendered via CSS ::before,
 * zero extra DOM children inside #chat). Cleans up completely on teardown.
 */
function syncDayDividers(on: boolean, chatEl?: HTMLElement) {
    if (!on) {
        lastDividerSig = '';
        for (const mes of document.querySelectorAll(`${CHAT} > .mes[data-pt-day]`)) delete mes.dataset.ptDay;
        return;
    }
    if (!chatEl) return;
    const chat = deps.context().chat ?? [];
    const chatId = deps.context().getCurrentChatId?.() ?? '';
    const nodes = chatEl.children;
    const len = nodes.length;
    const firstId = len ? nodes[0].getAttribute?.('mesid') ?? '' : '';
    const lastId = len ? nodes[len - 1].getAttribute?.('mesid') ?? '' : '';
    const windowed = chatIsWindowed(chatEl);
    const sig = `${chatId}|${len}|${firstId}|${lastId}${windowed ? [...nodes].map(node => node.getAttribute('mesid')).join() : ''}`;
    if (sig === lastDividerSig) return;
    lastDividerSig = sig;
    const now = new Date();
    const nowYear = now.getFullYear();
    const todayStart = new Date(nowYear, now.getMonth(), now.getDate()).getTime();
    const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    let prevKey = '';
    let prevIdx = -1;
    for (let i = 0; i < len; i++) {
        const mes = nodes[i];
        if (!mes.classList?.contains('mes')) continue;
        const idx = Number(mes.getAttribute('mesid'));
        const message = chat[idx];
        // The message before it is not on the page: its day comes from the chat.
        if (windowed && idx !== prevIdx + 1) {
            const before = parseMessageDate(chat[idx - 1]?.send_date);
            prevKey = before ? dayKey(before) : '';
        }
        prevIdx = idx;
        let date = parseMessageDate(message?.send_date);
        if (!date) {
            const tsEl = mes.querySelector('.ch_name .timestamp');
            date = parseMessageDate(tsEl?.dataset.ptFullTime ?? tsEl?.textContent);
        }
        if (!date) {
            if (mes.dataset.ptDay !== undefined) delete mes.dataset.ptDay;
            continue;
        }
        const key = dayKey(date);
        if (key !== prevKey) {
            prevKey = key;
            const label = dayDividerLabel(date, nowYear, todayStart);
            if (mes.dataset.ptDay !== label) mes.dataset.ptDay = label;
        } else if (mes.dataset.ptDay !== undefined) {
            delete mes.dataset.ptDay;
        }
    }
}

let versionsFrame = 0;

/**
 * The version pill shows "1/3" only when there is more than one version. With one, it is just the round
 * "new version" button (styles/views/messages.css → .pt-one-swipe). Coalesced to one rAF so loading a
 * 50-message chat runs once instead of 50 times.
 */
export function markSingleVersions() {
    // Turning off (or falling back after an error) clears the marks at once: callbacks stop running then.
    if (!deps.enabled().chat) {
        cancelAnimationFrame(versionsFrame);
        versionsFrame = 0;
        document.querySelectorAll(`${CHAT} > .mes.pt-one-swipe`).forEach(mes => mes.classList.remove('pt-one-swipe'));
        syncTimestamps(false);
        syncCodeCopy(false);
        syncDayDividers(false);
        syncModelNames(false);
        document.documentElement.classList.remove('pt-model-names');
        return;
    }
    if (versionsFrame) return;
    versionsFrame = requestAnimationFrame(safe('messages: versions', () => {
        versionsFrame = 0;
        const chatEl = document.querySelector(CHAT);
        if (!chatEl) return;
        const chat = deps.context().chat ?? [];
        const flags = deps.enabled();
        const on = flags.chat;
        const all = document.body.classList.contains('swipeAllMessages');
        for (const mes of chatEl.querySelectorAll(all ? ':scope > .mes' : ':scope > .mes.last_mes, :scope > .mes.pt-one-swipe')) {
            const message = chat[Number(mes.getAttribute('mesid'))];
            const one = on && !((message?.swipes?.length ?? 0) > 1);
            if (mes.classList.contains('pt-one-swipe') !== one) mes.classList.toggle('pt-one-swipe', one);
        }
        syncTimestamps(on && flags.compactTimestamps, chatEl);
        syncCodeCopy(on && flags.codeCopy, chatEl);
        syncDayDividers(on && flags.dayDividers, chatEl);
        syncModelNames(on && flags.modelNames, chatEl);
        document.documentElement.classList.toggle('pt-model-names', !!(on && flags.modelNames));
    }));
}

// ---- versions: drag the last reply sideways ------------------------------------------------------

const drag: { mes: HTMLElement | null; x: number; y: number; dx: number; active: boolean; hint: HTMLElement | null; started: number; canPrevious: boolean; canNext?: boolean; top: number; frame: number } = { mes: null, x: 0, y: 0, dx: 0, active: false, hint: null, started: 0, canPrevious: false, top: 120, frame: 0 };

export function onSwipeStart(event: TouchEvent) {
    const on = deps?.enabled();
    if (!on?.chat || !on.drag || event.touches.length !== 1) return;
    if (document.documentElement.classList.contains('pt-del-mode')) return;
    const mes = (event.target as Element).closest?.(`${CHAT} .mes.last_mes`);
    if (!mes || mes.getAttribute('is_user') === 'true' || mes.querySelector(MESSAGE_EDITOR)) return;
    if ((event.target as Element).closest('textarea, input, button, a, .mes_buttons, .swipe_left, .swipe_right, pre, .mes_reasoning_details')) return;
    drag.mes = mes;
    drag.x = event.touches[0].clientX;
    drag.y = event.touches[0].clientY;
    drag.dx = 0;
    drag.active = false;
    drag.started = Date.now();
}

const paintSwipe = safe('messages: drag', () => {
    drag.frame = 0;
    if (!drag.mes || !drag.active) return;
    drag.mes.style.transition = 'none';
    drag.mes.style.transform = `translate3d(${drag.dx}px, 0, 0) rotate(${drag.dx / 60}deg)`;
    const kind = drag.dx < 0 ? (drag.canNext ? 'next' : 'none') : (drag.canPrevious ? 'previous' : 'none');
    if (!drag.hint || drag.hint.dataset.kind !== kind) {
        drag.hint?.remove();
        drag.hint = kind === 'none' ? null : h('div', { class: `pt-drag-hint pt-drag-${kind}`, 'data-kind': kind }, [
            svgIcon(kind === 'next' ? 'chevron-left' : 'chevron-right'),
            h('span', { text: kind === 'next' ? 'Another version' : 'Previous version' }),
        ]);
        if (drag.hint) {
            drag.hint.style.top = `${drag.top}px`;
            document.body.append(drag.hint);
        }
    }
    if (drag.hint) drag.hint.classList.toggle('pt-drag-ready', Math.abs(drag.dx) > 80);
});

export function onSwipeMove(event: TouchEvent) {
    if (!drag.mes) return;
    if (document.querySelector('dialog#pt-sheet[open]')) {
        cancelSwipe();
        return;
    }
    const x = event.touches[0].clientX - drag.x;
    const y = event.touches[0].clientY - drag.y;
    if (!drag.active) {
        if (Math.abs(y) > 14 && Math.abs(y) > Math.abs(x)) {
            drag.mes = null;
            return;
        }
        if (Math.abs(x) < 16) return;
        drag.active = true;
        const left = drag.mes.querySelector('.swipe_left');
        const right = drag.mes.querySelector('.swipe_right');
        drag.canPrevious = !!(left && getComputedStyle(left).display !== 'none');
        drag.canNext = !deps.generating() && !!(right && getComputedStyle(right).display !== 'none');
        const rect = drag.mes.getBoundingClientRect();
        drag.top = Math.max(rect.top, 70) + Math.min(rect.height, 300) / 2;
    }
    if (x > 0 && !drag.canPrevious) drag.dx = Math.min(24, x * 0.15);
    else if (x < 0 && !drag.canNext) drag.dx = Math.max(-24, x * 0.15);
    else drag.dx = Math.max(-150, Math.min(150, x));
    if (!drag.frame) drag.frame = requestAnimationFrame(paintSwipe);
}

export function onSwipeEnd() {
    cancelAnimationFrame(drag.frame);
    drag.frame = 0;
    const mes = drag.mes;
    drag.mes = null;
    if (!mes || !drag.active) return;
    const canGo = (drag.dx < 0 && drag.canNext) || (drag.dx > 0 && drag.canPrevious);
    const fast = Math.abs(drag.dx) > 40 && Date.now() - drag.started < 250;
    const go = canGo && (Math.abs(drag.dx) > 80 || fast);
    mes.style.transition = 'transform 0.25s var(--pt-ease)';
    mes.style.transform = '';
    setTimeout(safe('messages: drag settle', () => { mes.style.transition = ''; }), 260);
    drag.hint?.remove();
    drag.hint = null;
    if (!go) return;
    deps.buzz(12);
    // SillyTavern's own version buttons do the work.
    const button = mes.querySelector(drag.dx < 0 ? '.swipe_right' : '.swipe_left');
    if (button && getComputedStyle(button).display !== 'none') button.click();
}

/** SillyTavern's own quick-flick swipe would fire as well; the drag handles it. */
export function onSwipedEvent(event: Event) {
    const on = deps?.enabled();
    if (on?.chat && on.drag) event.stopImmediatePropagation();
}

/** A drag in progress is dropped (Pocket Tavern turning off). */
export function cancelSwipe() {
    cancelAnimationFrame(drag.frame);
    drag.frame = 0;
    drag.hint?.remove();
    drag.hint = null;
    if (drag.mes) {
        drag.mes.style.removeProperty('transform');
        drag.mes.style.removeProperty('transition');
    }
    drag.mes = null;
}

// ---- long older messages fold with Show more -----------------------------------------------------

export function foldLongMessages() {
    const on = deps.enabled();
    if (!on.chat || !on.fold) {
        document.querySelectorAll(`${CHAT} .mes.pt-long, ${CHAT} .mes.pt-long-open`).forEach(mes => mes.classList.remove('pt-long', 'pt-long-open'));
        document.querySelectorAll(`${CHAT} > .mes[data-pt-fold-sig]`).forEach(mes => delete mes.dataset.ptFoldSig);
        document.querySelectorAll('.pt-more-btn').forEach(node => node.remove());
        return;
    }
    const chatEl = document.querySelector(CHAT);
    if (!chatEl) return;
    const chat = deps.context().chat ?? [];
    const anyEditing = document.documentElement.classList.contains('pt-editing');
    let changed = false;
    const children = chatEl.children;
    for (let i = 0; i < children.length; i++) {
        const mes = children[i];
        if (!mes.classList?.contains('mes')) continue;
        const message = chat[Number(mes.getAttribute('mesid'))];
        const text = message?.extra?.display_text ?? message?.mes ?? '';
        const isLast = mes.classList.contains('last_mes');
        const editing = anyEditing && (mes.hasAttribute('data-pt-editing') || !!mes.querySelector(MESSAGE_EDITOR));
        const long = text.length > LONG_MESSAGE && !isLast && !editing;
        const sig = long ? '1' : '0';
        if (mes.dataset.ptFoldSig === sig) continue;
        mes.dataset.ptFoldSig = sig;
        if (mes.classList.contains('pt-long') !== long) changed = true;
        mes.classList.toggle('pt-long', long);
        let button = mes.querySelector('.pt-more-btn');
        if (long && !button) {
            button = h('button', {
                type: 'button',
                class: 'pt-more-btn',
                onclick: () => {
                    const open = mes.classList.toggle('pt-long-open');
                    button!.textContent = open ? t('Show less') : t('Show more');
                    if (!open) mes.scrollIntoView({ block: 'nearest' });
                },
            }, [t('Show more')]);
            mes.querySelector('.mes_text')?.after(button);
        } else if (!long && button) {
            button.remove();
            mes.classList.remove('pt-long-open');
        }
    }
    // Folding changes heights.
    if (changed) deps.heightsChanged();
}

/** Opens a folded message (when the chat search lands in it). */
export function unfold(mes: HTMLElement) {
    if (mes.classList.contains('pt-long') && !mes.classList.contains('pt-long-open')) {
        mes.classList.add('pt-long-open');
        const button = mes.querySelector('.pt-more-btn');
        if (button) button.textContent = t('Show less');
    }
}

// ---- Jump to latest ------------------------------------------------------------------------------

const jump = { button: null as HTMLButtonElement | null, frame: 0, atBottom: true, chat: null as HTMLElement | null, shown: false, isNew: false };

/** Whether the chat is scrolled to its end (new text then keeps it there). */
export function atBottom() {
    return jump.button ? jump.atBottom : true;
}

/** Shows Jump to latest when you have scrolled up; called on scroll and when a reply starts or ends. */
export function updateJump() {
    if (jump.frame) return;
    jump.frame = requestAnimationFrame(safe('messages: jump', () => {
        jump.frame = 0;
        const chat = jump.chat;
        if (!chat || !jump.button) return;
        const clientH = chat.clientHeight;
        const distance = chat.scrollHeight - chat.scrollTop - clientH;
        jump.atBottom = distance < 40;
        // Avoid calling getContext() on every scroll frame: pt-no-chat tracks whether a chat is open.
        const noChat = document.documentElement.classList.contains('pt-no-chat');
        const genType = deps.generatingType?.() || '';
        const replyGenerating = deps.generating() && !deps.drafting?.() && genType !== 'impersonate' && genType !== 'quiet';
        const show = !noChat && (distance > Math.max(320, clientH * 0.7) || (replyGenerating && distance > 150));
        const showNew = replyGenerating && distance > 150;
        if (show !== jump.shown) {
            jump.shown = show;
            jump.button.classList.toggle('pt-jump-on', show);
        }
        if (showNew !== jump.isNew) {
            jump.isNew = showNew;
            jump.button.classList.toggle('pt-jump-new', showNew);
        }
    }));
}

export function syncJumpButton() {
    const chat = document.querySelector(CHAT);
    const sheld = document.getElementById('sheld');
    const want = deps.enabled().jump && chat && sheld;
    if (!want) {
        jump.button?.remove();
        jump.button = null;
        jump.shown = false;
        jump.isNew = false;
        jump.chat?.removeEventListener('scroll', updateJump);
        jump.chat = null;
        cancelAnimationFrame(jump.frame);
        jump.frame = 0;
        return;
    }
    if (jump.button) return;
    jump.chat = chat;
    jump.button = h('button', {
        type: 'button',
        class: 'pt-jump',
        'aria-label': 'Jump to the latest message',
        title: 'Latest message',
        onclick: () => {
            deps.buzz(8);
            chat.scrollTo({ top: chat.scrollHeight, behavior: deps.motion() ? 'smooth' : 'auto' });
        },
    }, [svgIcon('arrow-down'), h('span', { class: 'pt-jump-label', text: 'New text' })]);
    shieldFromDrawerAutoClose(jump.button);
    sheld.append(jump.button);
    chat.addEventListener('scroll', updateJump, { passive: true });
    updateJump();
}

// ---- Live typing indicator ("{name} is writing…") ------------------------------------------------

const typing = { pill: null as HTMLDivElement | null, label: null as HTMLSpanElement | null, streamed: false };

/** Once tokens visibly stream into the reply, hide the typing pill so its dots never tick during streaming. */
export function onStreamToken() {
    if (typing.streamed) return;
    typing.streamed = true;
    typing.pill?.remove();
    typing.pill = null;
    typing.label = null;
}

export function syncTypingIndicator() {
    const flags = deps?.enabled();
    const context = deps?.context?.();
    const inChat = context?.getCurrentChatId?.() !== undefined;
    const generating = !!deps?.generating();
    const genType = deps?.generatingType?.() || '';
    const drafting = !!deps?.drafting?.();
    if (!generating) typing.streamed = false;
    // Never show the character typing pill during Impersonate, quiet background calls, or Draft helper:
    // those write into the user's message box (not as an AI character reply in #chat).
    const suppressed = drafting || genType === 'impersonate' || genType === 'quiet';
    const want = !!flags?.chat && inChat && generating && !typing.streamed && !suppressed;
    if (!want) {
        typing.pill?.remove();
        typing.pill = null;
        typing.label = null;
        return;
    }
    const sheld = document.getElementById('sheld');
    if (!sheld) return;
    const charName = !context.groupId ? (context.characters?.[context.characterId as number]?.name?.trim() ?? '') : '';
    const text = charName ? t('{name} is writing…', { name: charName }) : t('Writing…');
    if (!typing.pill) {
        typing.label = h('span', { class: 'pt-typing-text', raw: text });
        typing.pill = h('div', { id: 'pt-typing-pill', class: 'pt-typing-pill', role: 'status', 'aria-live': 'polite' }, [
            h('span', { class: 'pt-typing-dots', 'aria-hidden': 'true' }, [h('span'), h('span'), h('span')]),
            typing.label,
        ]);
        sheld.append(typing.pill);
    } else if (typing.label) {
        typing.label.textContent = text;
    }
}

// ---- Delete messages mode (clean selection checkboxes + floating action bar) ---------------------

const delMode = { observer: null as MutationObserver | null, countEl: null as HTMLSpanElement | null, onChatClick: null as (() => void) | null, chat: null as HTMLElement | null };

function updateDeleteCount() {
    if (!delMode.countEl) return;
    const count = document.querySelectorAll(`${CHAT} > .mes.selected`).length
        || document.querySelectorAll(`${CHAT} > .mes .del_checkbox:checked`).length;
    delMode.countEl.textContent = count === 0
        ? t('Select messages')
        : (count === 1 ? t('1 selected') : t('{count} selected', { count }));
    delMode.countEl.classList.toggle('pt-del-count--active', count > 0);
}

function refreshDeleteMode() {
    const bar = document.querySelector(DELETE_MES_BAR);
    const on = !!deps?.enabled()?.chat && !!bar && bar.style.display !== 'none' && getComputedStyle(bar).display !== 'none';
    document.documentElement.classList.toggle('pt-del-mode', on);
    if (on) deps.picking();
    if (!on) {
        delMode.countEl?.remove();
        delMode.countEl = null;
        return;
    }
    if (!delMode.countEl || !delMode.countEl.isConnected) {
        delMode.countEl = h('span', { class: 'pt-del-count', role: 'status', 'aria-live': 'polite' });
        bar.prepend(delMode.countEl);
    }
    updateDeleteCount();
}

export function syncDeleteMode() {
    const want = !!deps?.enabled()?.chat;
    const bar = document.querySelector(DELETE_MES_BAR);
    if (!want || !bar) {
        delMode.observer?.disconnect();
        delMode.observer = null;
        if (delMode.chat && delMode.onChatClick) {
            delMode.chat.removeEventListener('click', delMode.onChatClick);
            delMode.chat.removeEventListener('change', delMode.onChatClick);
        }
        delMode.chat = null;
        delMode.onChatClick = null;
        delMode.countEl?.remove();
        delMode.countEl = null;
        document.documentElement.classList.remove('pt-del-mode');
        return;
    }
    if (!delMode.observer) {
        delMode.observer = new MutationObserver(safe('messages: delete mode', refreshDeleteMode));
        delMode.observer.observe(bar, { attributes: true, attributeFilter: ['style', 'class'] });
    }
    const chat = document.querySelector(CHAT);
    if (chat && delMode.chat !== chat) {
        if (delMode.chat && delMode.onChatClick) {
            delMode.chat.removeEventListener('click', delMode.onChatClick);
            delMode.chat.removeEventListener('change', delMode.onChatClick);
        }
        delMode.chat = chat;
        delMode.onChatClick = safe('messages: delete count', () => {
            if (!document.documentElement.classList.contains('pt-del-mode')) return;
            window.setTimeout(safe('messages: delete count update', updateDeleteCount), 0);
        });
        chat.addEventListener('click', delMode.onChatClick);
        chat.addEventListener('change', delMode.onChatClick);
    }
    // Its style says it once SillyTavern has shown or hidden it; before that it is hidden.
    if (bar.style.display || document.documentElement.classList.contains('pt-del-mode')) refreshDeleteMode();
}
