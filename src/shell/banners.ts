// Status banners under the header (DESIGN.md → Components → Feedback → Banner): problems that block work
// (not connected, server not answering) and the progress of a whole-chat translation. One place for all of
// them, newest first; each has a key, so showing it again updates it in place. Styles in
// styles/components/feedback.css.
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';
import { shieldFromDrawerAutoClose } from '../st/drawers.ts';
import { CHAT } from '../st/selectors.ts';
import { statusBanner } from '../ui/feedback.ts';

let host: HTMLElement | null = null;
const shown: Map<string, { node: HTMLElement; timer: number; }> = new Map();

function ensureHost() {
    if (host?.isConnected) return host;
    host = h('div', { id: 'pt-banners', class: 'pt-banners', 'aria-live': 'polite' });
    // A tap on a banner is not a tap outside SillyTavern's open drawer.
    shieldFromDrawerAutoClose(host);
    document.body.append(host);
    return host;
}

/** The top of the chat leaves room for the "not connected" banner, which stays until it is solved. */
function syncRoot() {
    const root = document.documentElement;
    const on = !!document.querySelector('[data-pt-banner="connection"]');
    if (root.classList.contains('pt-banner-connection') === on) return;
    const chat = document.querySelector(CHAT);
    const before = chat?.scrollHeight ?? 0;
    const read = chat?.scrollTop ?? 0;
    root.classList.toggle('pt-banner-connection', on);
    // The room comes and goes above the messages: what you are reading stays where it was.
    if (chat && read > 0) chat.scrollTop = read + chat.scrollHeight - before;
}

/**
 * Shows the banner for `key`, or updates it.
 * @param key e.g. 'server', 'connection', 'translate'
 * @param options as for statusBanner (src/ui/feedback.ts)
 * @param options.text one sentence (Pocket Tavern's own words)
 * @param [options.hideAfter] ms; for a banner that only says a problem is gone ("Back online")
 */
export function showBanner(key: string, { hideAfter, ...options }: { status?: 'info' | 'ok' | 'warn' | 'danger'; text: string; action?: { label: string; onClick: () => void; }; hideAfter?: number; }) {
    const node = statusBanner(options);
    node.dataset.ptBanner = key;
    const old = shown.get(key);
    window.clearTimeout(old?.timer);
    if (old?.node.isConnected) old.node.replaceWith(node);
    else ensureHost().prepend(node);
    syncRoot();
    const timer = hideAfter ? window.setTimeout(safe('hiding a banner', () => hideBanner(key)), hideAfter) : 0;
    shown.set(key, { node, timer });
}

export function hideBanner(key: string) {
    const entry = shown.get(key);
    if (!entry) return;
    window.clearTimeout(entry.timer);
    entry.node.remove();
    shown.delete(key);
    syncRoot();
    if (!shown.size) {
        host?.remove();
        host = null;
    }
}

export function isBannerShown(key: string) {
    return shown.has(key);
}

/** Every banner goes, with its timer (Pocket Tavern turning off). */
export function clearBanners() {
    for (const key of [...shown.keys()]) hideBanner(key);
    host?.remove();
    host = null;
}
