// Settings → Pocket Tavern → Sync across devices (DESIGN.md → Settings inventory):
// Helps keep phone and desktop in sync via live host sharing, one-tap Pocket Tavern settings export/import,
// and the companion Termux full-data sync script (termux/sync.sh). Never touches SillyTavern's own files directly.
import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { safe } from '../core/lifecycle.js';
import { button } from '../ui/button.js';
import { listGroup, listRow } from '../ui/list.js';

const SYNC_GUIDE_URL = 'https://github.com/brabro1/SillyTavern-PocketTavern/blob/main/docs/sync.md';
const TERMUX_CMD = 'bash ~/SillyTavern/data/default-user/extensions/SillyTavern-PocketTavern/termux/sync.sh --setup';

/**
 * @param {object} actions
 * @param {() => string} actions.origin current SillyTavern URL (window.location.origin)
 * @param {() => boolean} actions.isLocalhost true when served only on 127.0.0.1 / localhost
 * @param {(text: string, label: string) => void} actions.copy copies a string and shows a toast
 * @param {() => string} actions.exportJson returns formatted Pocket Tavern settings JSON
 * @param {(raw: string) => boolean} actions.importJson validates & applies imported Pocket Tavern settings JSON
 * @param {(url: string) => void} actions.openLink
 * @returns {import('../shell/page.js').PageSpec}
 */
export function syncPage(actions) {
    return {
        title: 'Sync across devices',
        long: 'Keep phone and desktop in sync',
        icon: 'refresh',
        render: body => {
            const origin = actions.origin();
            const local = actions.isLocalhost();

            // 1. Live sync (recommended — single host over Wi-Fi / Tailscale)
            body.append(h('section', { class: 'pt-sync-card' }, [
                h('div', { class: 'pt-sync-card-head' }, [
                    h('div', { class: 'pt-sync-card-title', role: 'heading', 'aria-level': '2', text: 'Live sync (easiest)' }),
                    h('span', { class: 'pt-sync-badge', text: 'Recommended' }),
                ]),
                h('p', {
                    class: 'pt-sync-desc',
                    text: 'Run SillyTavern on one computer and open its address from your phone over Wi-Fi or Tailscale. Every character, chat, lorebook, preset, setting and extension stays identical in real time with nothing to copy.',
                }),
                h('div', { class: 'pt-sync-code-row' }, [
                    h('code', { class: 'pt-sync-code', raw: origin, dir: 'ltr' }),
                    button({ label: 'Copy', icon: 'copy', onClick: () => actions.copy(origin, 'Address copied') }),
                ]),
                local ? h('p', {
                    class: 'pt-sync-hint',
                    text: 'This address is local to this device. To reach it from your phone, set listen: true in SillyTavern’s config.yaml and use your computer’s Wi-Fi or Tailscale IP.',
                }) : null,
            ]));

            // 2. Pocket Tavern settings transfer (instant JSON export / import)
            const fileInput = h('input', {
                type: 'file',
                accept: 'application/json,.json',
                class: 'pt-sync-file',
                onchange: safe('sync: import file', async event => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    const text = await file.text();
                    actions.importJson(text);
                }),
            });
            body.append(fileInput);

            body.append(listGroup({
                header: 'Pocket Tavern settings',
                rows: [
                    listRow({
                        title: 'Export settings file',
                        subtitle: 'Saves your theme, accent, fonts, layout, Draft helper and switches as JSON.',
                        icon: 'download',
                        end: 'none',
                        onClick: () => {
                            const json = actions.exportJson();
                            const blob = new Blob([json], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const link = h('a', { href: url, download: 'pocket-tavern-settings.json' });
                            document.body.append(link);
                            link.click();
                            link.remove();
                            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                            globalThis.toastr?.success?.(t('Settings exported'), t('Sync across devices'), { timeOut: 1800 });
                        },
                    }),
                    listRow({
                        title: 'Copy settings JSON',
                        subtitle: 'Copy to paste into another browser or device.',
                        icon: 'copy',
                        end: 'none',
                        onClick: () => actions.copy(actions.exportJson(), 'Settings copied'),
                    }),
                    listRow({
                        title: 'Import settings file',
                        subtitle: 'Applies a saved pocket-tavern-settings.json immediately.',
                        icon: 'upload',
                        end: 'none',
                        onClick: () => fileInput.click(),
                    }),
                    listRow({
                        title: 'Paste settings JSON',
                        subtitle: 'Restore settings from your clipboard.',
                        icon: 'clipboard',
                        end: 'none',
                        onClick: async () => {
                            try {
                                const text = await navigator.clipboard?.readText?.();
                                if (text?.trim()) {
                                    actions.importJson(text);
                                    return;
                                }
                            } catch { /* fall through to prompt */ }
                            const pasted = window.prompt(t('Paste Pocket Tavern settings JSON:'));
                            if (pasted?.trim()) actions.importJson(pasted);
                        },
                    }),
                ],
            }));

            // 3. Full two-way sync between two installs (Desktop ↔ Android Termux)
            body.append(h('section', { class: 'pt-sync-card' }, [
                h('div', { class: 'pt-sync-card-head' }, [
                    h('div', { class: 'pt-sync-card-title', role: 'heading', 'aria-level': '2', text: 'Full data sync (Desktop & Termux)' }),
                ]),
                h('p', {
                    class: 'pt-sync-desc',
                    text: 'Running two separate SillyTavern installs (PC + Android Termux)? Run Pocket Tavern’s sync helper once in Termux to add a one-tap “Sync SillyTavern” shortcut that syncs all characters, chats, lorebooks, presets, settings and extensions via Wi-Fi/Tailscale or Syncthing.',
                }),
                h('div', { class: 'pt-sync-code-row' }, [
                    h('code', { class: 'pt-sync-code', raw: TERMUX_CMD, dir: 'ltr' }),
                    button({ label: 'Copy', icon: 'copy', onClick: () => actions.copy(TERMUX_CMD, 'Command copied') }),
                ]),
            ]));

            body.append(listGroup({
                header: 'Guides',
                rows: [
                    listRow({
                        title: 'Full sync setup guide',
                        subtitle: 'Step-by-step instructions for Tailscale, Termux rsync and Syncthing.',
                        icon: 'book',
                        end: 'none',
                        onClick: () => actions.openLink(SYNC_GUIDE_URL),
                    }),
                ],
            }));
        },
    };
}
