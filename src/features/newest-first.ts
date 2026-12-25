// The newest messages first (DESIGN.md → The chat → Opening a chat; "Faster long chats"). SillyTavern draws the last 100
// messages before it shows any, each through every regex script; with a heavy preset that takes seconds on a phone,
// for messages far above the screen. A chat opens with the last few screens instead, and the ones above follow, a few
// at a time, before you reach them. SillyTavern's own "# Messages to Load" still says how many there are in all: past
// it, its "Show more messages" waits as always.
import { safe } from '../core/lifecycle.ts';
import { CHAT, SHOW_MORE } from '../st/selectors.ts';
import { chatIsWindowed, inTauriTavern } from '../compat/tauritavern.ts';
import { foldLongMessages } from '../views/messages.ts';

import type { AppDeps } from '../core/deps.ts';

const SOURCE = 'newest messages first';
const SETTING = 'chat_truncation';
/** Screens of messages a chat opens with, and never fewer messages than this. */
const FIRST_SCREENS = 2.5;
const FIRST_LEAST = 4;
/** Older messages come when less than this many screens are left above, about one screen of them at a time. */
const NEAR_SCREENS = 2;
const MORE_SCREENS = 1.2;
const MORE_MOST = 12;

/** Watches #chat while Pocket Tavern is on. `stop` leaves everything to SillyTavern again. */
export function watchNewestFirst(deps: Pick<AppDeps, 'context' | 'settings'> & { generating: () => boolean }) {
    const chat = document.querySelector(CHAT);
    if (!chat) return { stop: () => {}, chatChanged: () => {} };

    /** What the setting really is, while a chat loads. */
    let real: number | null = null;
    let reads = 0;
    /** The oldest message to bring by itself (SillyTavern's own number of messages), or null when there is nothing to do. */
    let until: number | null = null;
    let busy = false;
    let timer = 0;
    let frame = 0;

    const firstShown = () => Number(chat.querySelector(':scope > .mes')?.getAttribute('mesid') ?? 0);

    /** How many messages before `end` fill this many screens, from the length of their text. */
    const messagesFor = (screens: number, end: number, least: number) => {
        const messages = deps.context().chat ?? [];
        const height = chat.clientHeight || window.innerHeight;
        const perLine = Math.max(20, (chat.clientWidth || window.innerWidth) / 8);
        let left = screens * height;
        let count = 0;
        while (end - count > 0 && (left > 0 || count < least)) {
            const text = messages[end - count - 1]?.mes ?? '';
            // Long ones fold, and scripts may hide part of one.
            left -= Math.min(height * 0.6, 70 + Math.ceil(text.length / perLine) * 24);
            count += 1;
        }
        return Math.max(1, count);
    };

    /**
     * SillyTavern has no other way to be told: while a chat loads, its setting answers with the few messages a chat opens
     * with. Only while the messages are there and not drawn yet, a few milliseconds; the setting itself never changes.
     */
    const arm = () => {
        const power = deps.context().powerUserSettings as Record<string, unknown> | undefined;
        if (real !== null || !power || !deps.settings().fastChat) return;
        const own = Object.getOwnPropertyDescriptor(power, SETTING);
        if (!own || !('value' in own) || !own.configurable) return;
        real = Number(own.value) || 0;
        reads = 0;
        Object.defineProperty(power, SETTING, {
            configurable: true,
            enumerable: true,
            get: () => {
                const all = real ?? 0;
                const length = deps.context().chat?.length ?? 0;
                if (!length || chat.querySelector(':scope > .mes')) return all;
                reads += 1;
                const few = messagesFor(FIRST_SCREENS, length, FIRST_LEAST);
                return all ? Math.min(all, few) : few;
            },
            set: value => { real = Number(value) || 0; },
        });
    };

    const disarm = () => {
        if (real === null) return;
        const value = real;
        real = null;
        Object.defineProperty(deps.context().powerUserSettings, SETTING, { value, configurable: true, enumerable: true, writable: true });
        // Read more than once: the settings may have been saved in that moment, so they are saved again as they are.
        if (reads > 1) deps.context().saveSettingsDebounced?.();
        return value;
    };

    const settle = (oldest: number | null) => {
        until = oldest;
        chat.toggleAttribute('data-pt-older', until !== null);
    };

    /**
     * New messages are drawn for real until the browser has seen their height, and keep it written down for when they are
     * far off screen: none of them grows later under your finger (Safari forgets some, and does not hold the chat in place).
     */
    const learnHeights = (fresh: HTMLElement[]) => {
        for (const mes of fresh) mes.dataset.ptFresh = '';
        requestAnimationFrame(safe(SOURCE, () => requestAnimationFrame(safe(SOURCE, () => {
            const sizes = fresh.map(mes => {
                const style = getComputedStyle(mes);
                return mes.offsetHeight - ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((sum, side) => sum + (parseFloat(style[side as 'paddingTop']) || 0), 0);
            });
            fresh.forEach((mes, i) => {
                if (sizes[i] > 0) mes.style.setProperty('--pt-mes-h', `${Math.round(sizes[i])}px`);
                delete mes.dataset.ptFresh;
            });
        }))));
    };

    /** The messages above, a few at a time. The message being read stays where it is. */
    const bringOlder = async () => {
        if (busy || until === null) return;
        const first = firstShown();
        if (first <= until || !document.querySelector(SHOW_MORE)) {
            settle(null);
            return;
        }
        busy = true;
        try {
            const { showMoreMessages } = await import('/script.js');
            if (until === null || firstShown() !== first) return;
            const top = chat.getBoundingClientRect().top;
            const anchor = [...chat.querySelectorAll(':scope > .mes')].find(mes => mes.getBoundingClientRect().bottom > top);
            const before = anchor?.getBoundingClientRect().top ?? 0;
            const count = Math.min(first - until, MORE_MOST, messagesFor(MORE_SCREENS, first, 2));
            const done = showMoreMessages(count);
            foldLongMessages();
            learnHeights([...chat.querySelectorAll(':scope > .mes')].slice(0, count));
            if (anchor) {
                const moved = anchor.getBoundingClientRect().top - before;
                if (Math.abs(moved) > 0.5) chat.scrollTop += moved;
            }
            await done;
        } finally {
            busy = false;
        }
        if (until !== null && firstShown() <= until) settle(null);
        later(150);
    };

    const near = () => until !== null && chat.clientHeight > 0 && chat.scrollTop < chat.clientHeight * NEAR_SCREENS;
    /** Before they are needed, when nothing else is going on. */
    const later = (delay: number) => {
        window.clearTimeout(timer);
        timer = window.setTimeout(safe(SOURCE, () => {
            timer = 0;
            if (!near()) return;
            if (deps.generating()) later(1500);
            else void bringOlder().catch(() => settle(null));
        }), delay);
    };

    const onScroll = safe(SOURCE, () => {
        if (until === null || busy || frame) return;
        frame = requestAnimationFrame(safe(SOURCE, () => {
            frame = 0;
            if (near()) void bringOlder().catch(() => settle(null));
        }));
    });

    const observer = new MutationObserver(safe(SOURCE, () => {
        if (!chat.querySelector(':scope > .mes')) {
            // Just emptied: a chat is loading (or closing, which chatChanged ends). TauriTavern lets go of the old messages a moment later.
            if (!deps.context().chat?.length || inTauriTavern()) {
                settle(null);
                arm();
            }
            return;
        }
        if (real === null) return;
        const all = disarm() ?? 0;
        const oldest = all ? Math.max(0, (deps.context().chat?.length ?? 0) - all) : 0;
        if (chatIsWindowed(chat) || !document.querySelector(SHOW_MORE) || firstShown() <= oldest) return;
        settle(oldest);
        learnHeights([...chat.querySelectorAll(':scope > .mes')]);
        later(500);
    }));
    observer.observe(chat, { childList: true });
    chat.addEventListener('scroll', onScroll, { passive: true });

    return {
        /** SillyTavern says which chat is open now, even an empty one or none. */
        chatChanged: () => { disarm(); },
        stop: () => {
            observer.disconnect();
            chat.removeEventListener('scroll', onScroll);
            window.clearTimeout(timer);
            cancelAnimationFrame(frame);
            disarm();
            settle(null);
            for (const mes of chat.querySelectorAll(':scope > .mes')) {
                mes.style.removeProperty('--pt-mes-h');
                delete mes.dataset.ptFresh;
            }
        },
    };
}
