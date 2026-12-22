// Settings → Pocket Tavern → Sync across devices (DESIGN.md → Settings inventory):
// Zero-terminal, automatic, end-to-end encrypted cross-device sync (Encrypted Sync Vault over
// GitHub Private Repo or WebDAV + 1-tap Pairing Code), plus 1-tap offline full backup (.ptsync)
// and lightweight Pocket Tavern settings JSON export/import.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { button, setBusy } from '../ui/button.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import type { PageSpec } from '../shell/page.ts';
import type * as SyncEngine from '../features/sync/engine.ts';

type SyncSnapshot = SyncEngine.SyncSnapshot;
type NotifyKind = 'success' | 'info' | 'warning' | 'error';

/** What the Sync page needs from the app: the sync engine, plus copying, toasts and settings import/export. */
/** The parts of the connected view that change with sync's status. */
type LiveRefs = {
    dot: HTMLElement; titleEl: HTMLElement; detailEl: HTMLElement; progressWrap: HTMLElement; badgeEl: HTMLElement;
    syncBtn: HTMLButtonElement; resumeSyncBtn: HTMLButtonElement; syncedModeTab: HTMLButtonElement; localModeTab: HTMLButtonElement;
    reloadBox: HTMLElement; reloadDescEl: HTMLElement;
};

export type SyncActions = {
    origin: () => string;
    isLocalhost: () => boolean;
    snapshot: typeof SyncEngine.getSyncSnapshot;
    onStatus: typeof SyncEngine.onSyncStatus;
    connectGitHub: typeof SyncEngine.connectGitHubVault;
    connectWebDav: typeof SyncEngine.connectWebDavVault;
    connectCode: typeof SyncEngine.connectWithPairingCode;
    pairingCode: typeof SyncEngine.getPairingCode;
    disconnect: typeof SyncEngine.disconnectVault;
    switchToLocal: typeof SyncEngine.switchToLocalCopy;
    switchToSynced: typeof SyncEngine.switchToSyncedCopy;
    syncNow: () => ReturnType<typeof SyncEngine.syncNow>;
    setPref: typeof SyncEngine.setSyncPref;
    exportFullBundle: typeof SyncEngine.exportFullBundle;
    importFullBundle: typeof SyncEngine.importFullBundle;
    copy: (text: string, label: string) => void;
    notify: (kind: NotifyKind, message: string) => void;
    exportJson: () => string;
    importJson: (raw: unknown) => boolean;
    openLink: (url: string) => void;
    confirm: (text: string) => Promise<boolean>;
};

const GITHUB_TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=repo&description=Pocket+Tavern+Sync';
const DEFAULT_REPO_NAME = 'pocket-tavern-sync';
const DAV_URL_EXAMPLE = 'https://cloud.example.com/remote.php/dav/files/you/';
const PAIR_CODE_EXAMPLE = 'PTSYNC1:…';

const SYNC_CATEGORIES = [
    { key: 'chats', title: 'Chats and group chats', subtitle: 'Every conversation, swipe and branch (conflict-safe).' },
    { key: 'characters', title: 'Characters and avatars', subtitle: 'Character cards, portraits and tags.' },
    { key: 'lorebooks', title: 'Lorebooks', subtitle: 'All World Info books and entries.' },
    { key: 'presets', title: 'Presets, themes and quick replies', subtitle: 'All API presets, instruct/context templates, themes and quick replies.' },
    { key: 'personas', title: 'Personas and avatars', subtitle: 'User personas and profile pictures.' },
    { key: 'settings', title: 'Settings and preferences', subtitle: 'SillyTavern and Pocket Tavern settings (API keys stay private on each device).' },
    { key: 'backgrounds', title: 'Backgrounds', subtitle: 'Chat wallpaper images (off by default to keep sync fast).' },
];

function formatRelativeTime(ts: string | number | Date) {
    if (!ts) return t('Not synced yet');
    const diffSec = Math.max(0, Math.round((Date.now() - (ts as number)) / 1000));
    if (diffSec < 15) return t('Just now');
    if (diffSec < 60) return t('{count}s ago', { count: diffSec });
    const diffMin = Math.round(diffSec / 60);
    if (diffMin < 60) return t('{count}m ago', { count: diffMin });
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 24) return t('{count}h ago', { count: diffHr });
    return new Date(ts).toLocaleDateString();
}

function statusMeta(snap: SyncSnapshot) {
    switch (snap.status) {
        case 'switching':
            return {
                dot: 'syncing',
                title: t('Switching copy…'),
                detail: snap.progress || t('Updating this device cleanly…'),
            };
        case 'paused':
            return {
                dot: 'paused',
                title: t('Normal local copy'),
                detail: t("Sync is paused on this device and your normal local copy is active. Your encrypted vault and uploads are untouched."),
            };
        case 'syncing':
            return {
                dot: 'syncing',
                title: t('Syncing…'),
                detail: snap.progress || t('Updating your encrypted vault…'),
            };
        case 'offline':
            return {
                dot: 'offline',
                title: t('Offline — waiting to reconnect'),
                detail: snap.pending > 0
                    ? t('{count} changes queued offline. Will sync automatically when internet returns.', { count: snap.pending })
                    : t('Changes you make offline are queued and sync automatically when internet returns.'),
            };
        case 'error':
            return {
                dot: 'error',
                title: t('Sync needs attention'),
                detail: snap.lastError || t('Could not reach your sync vault.'),
            };
        case 'pending':
            return {
                dot: 'pending',
                title: t('Waiting to sync'),
                detail: t('{count} local changes queued for background sync.', { count: snap.pending }),
            };
        case 'synced': {
            const when = formatRelativeTime(snap.lastSyncAt);
            const parts = [t('Last synced: {when}', { when })];
            if (snap.lastStats && (snap.lastStats.pushed || snap.lastStats.pulled)) {
                parts.push(`↑ ${snap.lastStats.pushed} · ↓ ${snap.lastStats.pulled}`);
            }
            return {
                dot: 'synced',
                title: t('Connected & up to date'),
                detail: parts.join('  ·  '),
            };
        }
        default:
            return {
                dot: 'idle',
                title: t('Not connected'),
                detail: t('Connect a free private vault to sync automatically across phone and desktop.'),
            };
    }
}

function downloadBlob(text: string, filename: string, mime = 'application/json') {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = h('a', { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function syncPage(actions: SyncActions): PageSpec {
    return {
        title: 'Sync across devices',
        long: 'Automatic encrypted sync & full backups',
        icon: 'cloud-sync',
        render: body => {
            const vaultSlot = h('div', { class: 'pt-sync-slot' });
            body.append(vaultSlot);

            let renderedConnected: boolean | null = null;
            let liveRefs: LiveRefs | null = null;
            let setupMode = 'first'; // 'first' | 'pair'
            let webdavOpen = false;
            let pairingOpen = false;

            function buildConnectedView(snap: SyncSnapshot) {
                const dot = h('span', { class: 'pt-sync-dot', 'aria-hidden': 'true' });
                const titleEl = h('div', { class: 'pt-sync-card-title', role: 'heading', 'aria-level': '2' });
                const badgeEl = h('span', { class: 'pt-sync-badge pt-sync-badge--lock' }, [
                    svgIcon('lock', 'pt-sync-badge-icon'),
                    h('span', { raw: snap.vault?.label || '' }),
                ]);
                const detailEl = h('p', { class: 'pt-sync-desc' });
                const progressWrap = h('div', { class: 'pt-sync-progress', hidden: true }, [
                    h('div', { class: 'pt-sync-progress-bar' }),
                ]);

                const runSwitchToLocal = safe('sync: switch to local', async () => {
                    if (actions.snapshot().mode === 'local') return;
                    const res = await actions.switchToLocal();
                    if (res?.ok && !res.already) {
                        actions.notify('success', t('Switched to your normal local copy. Sync is paused and your vault is untouched.'));
                    } else if (res?.reason === 'error') {
                        actions.notify('error', res.error || t('Could not switch to normal local copy.'));
                    }
                });

                const runSwitchToSynced = safe('sync: switch to synced', async () => {
                    if (actions.snapshot().mode !== 'local') return;
                    const res = await actions.switchToSynced();
                    if (res?.ok && !res.already) {
                        const s = res.syncResult?.stats;
                        const msg = s && (s.pushed || s.pulled)
                            ? t('Switched back to Sync (↑ {pushed}, ↓ {pulled})', { pushed: s.pushed, pulled: s.pulled })
                            : t('Switched back to Sync.');
                        actions.notify('success', msg);
                    } else if (res?.reason === 'error') {
                        actions.notify('error', res.error || t('Could not switch back to Sync.'));
                    }
                });

                const syncedModeTab = h('button', {
                    type: 'button',
                    class: 'pt-sync-tab pt-sync-tab--mode pt-focus',
                    onclick: runSwitchToSynced,
                }, [
                    svgIcon('refresh', 'pt-sync-tab-icon'),
                    h('span', { text: 'Synced copy' }),
                ]);
                const localModeTab = h('button', {
                    type: 'button',
                    class: 'pt-sync-tab pt-sync-tab--mode pt-focus',
                    onclick: runSwitchToLocal,
                }, [
                    svgIcon('home', 'pt-sync-tab-icon'),
                    h('span', { text: 'Normal local copy' }),
                ]);
                const modeBox = h('div', { class: 'pt-sync-mode-box' }, [
                    h('span', { class: 'pt-sync-label', text: 'Active copy on this device' }),
                    h('div', { class: 'pt-sync-tabs', role: 'group', 'aria-label': 'Active copy on this device' }, [syncedModeTab, localModeTab]),
                ]);

                const syncBtn = button({
                    label: 'Sync now',
                    kind: 'primary',
                    icon: 'refresh',
                    onClick: safe('sync: manual sync', async () => {
                        setBusy(syncBtn, true);
                        try {
                            const res = await actions.syncNow();
                            if (res?.ok) {
                                const msg = res.stats!.pushed || res.stats!.pulled
                                    ? t('Synced (↑ {pushed}, ↓ {pulled})', { pushed: res.stats!.pushed, pulled: res.stats!.pulled })
                                    : t('Everything is up to date');
                                actions.notify('success', msg);
                            } else if (res?.reason === 'offline') {
                                actions.notify('info', t('You are offline. Changes stay queued and will sync automatically when back online.'));
                            } else if (res?.reason === 'error') {
                                actions.notify('error', res.error || t('Sync failed'));
                            }
                        } finally {
                            setBusy(syncBtn, false);
                        }
                    }),
                });

                const resumeSyncBtn = button({
                    label: 'Switch back to Sync',
                    kind: 'primary',
                    icon: 'refresh',
                    onClick: runSwitchToSynced,
                });

                const pairingPanel = h('div', { class: 'pt-sync-pair-box', hidden: !pairingOpen });
                const fillPairingPanel = () => {
                    pairingPanel.replaceChildren();
                    let code = '';
                    try { code = actions.pairingCode(); } catch { return; }
                    pairingPanel.append(
                        h('p', {
                            class: 'pt-sync-hint',
                            text: 'Copy this private code and paste it on your other device under Sync across devices → Pair second device. Keep it private — it contains your vault access and encryption key.',
                        }),
                        h('div', { class: 'pt-sync-code-row' }, [
                            h('code', { class: 'pt-sync-code', raw: code, dir: 'ltr' }),
                            button({ label: 'Copy', icon: 'copy', onClick: () => actions.copy(code, 'Pairing code copied') }),
                        ]),
                    );
                };
                if (pairingOpen) fillPairingPanel();

                const pairBtn = button({
                    label: 'Pair another device',
                    kind: 'secondary',
                    icon: 'key',
                    onClick: safe('sync: toggle pairing code', () => {
                        pairingOpen = !pairingOpen;
                        pairingPanel.hidden = !pairingOpen;
                        if (pairingOpen) fillPairingPanel();
                    }),
                });

                const reloadDescEl = h('p', { class: 'pt-sync-desc' });
                const reloadBox = h('div', { class: 'pt-sync-reload-box', hidden: !snap.reloadNeeded }, [
                    reloadDescEl,
                    button({
                        label: 'Reload now',
                        kind: 'primary',
                        icon: 'refresh',
                        onClick: () => location.reload(),
                    }),
                ]);

                const card = h('section', { class: 'pt-sync-card pt-sync-card--status' }, [
                    h('div', { class: 'pt-sync-card-head' }, [
                        h('div', { class: 'pt-sync-status-lead' }, [dot, titleEl]),
                        badgeEl,
                    ]),
                    detailEl,
                    modeBox,
                    progressWrap,
                    reloadBox,
                    h('div', { class: 'pt-sync-actions' }, [syncBtn, resumeSyncBtn, pairBtn]),
                    pairingPanel,
                ]);

                const behaviorGroup = listGroup({
                    header: 'Automatic sync',
                    rows: [
                        listRow({
                            title: 'Auto-sync in background',
                            subtitle: 'Syncs after edits, queues changes while offline, and resumes automatically when internet returns.',
                            end: 'toggle',
                            checked: snap.autoSync !== false,
                            onToggle: on => actions.setPref({ autoSync: on }),
                        }),
                    ],
                });

                // Destructive, so last, on its own and in red, after a question (DESIGN.md → Menus, Feedback).
                const disconnectRow = listRow({
                    title: 'Disconnect this device',
                    subtitle: 'Stops syncing on this device. Your encrypted vault and other devices are untouched.',
                    icon: 'unlink',
                    end: 'none',
                    onClick: safe('sync: disconnect', async () => {
                        if (!await actions.confirm(t('Disconnect this device from sync? Your vault and your other devices stay as they are. To sync again, pair this device again.'))) return;
                        actions.disconnect();
                        pairingOpen = false;
                        actions.notify('info', t('Sync vault disconnected on this device.'));
                    }),
                });
                disconnectRow.classList.add('pt-list-row--danger');
                const disconnectGroup = listGroup({ rows: [disconnectRow] });

                const categoryGroup = listGroup({
                    header: 'What to sync',
                    rows: SYNC_CATEGORIES.map(cat => listRow({
                        title: cat.title,
                        subtitle: cat.subtitle,
                        end: 'toggle',
                        checked: !!snap.categories?.[cat.key],
                        onToggle: on => actions.setPref({ categories: { [cat.key]: on } }),
                    })),
                });

                liveRefs = { dot, titleEl, detailEl, progressWrap, syncBtn, resumeSyncBtn, syncedModeTab, localModeTab, badgeEl, reloadBox, reloadDescEl };
                updateLiveConnected(snap);
                return [card, behaviorGroup, categoryGroup, disconnectGroup];
            }

            function updateLiveConnected(snap: SyncSnapshot) {
                if (!liveRefs) return;
                const meta = statusMeta(snap);
                const isLocal = snap.mode === 'local';
                const busy = !!snap.syncing || !!snap.switching;
                liveRefs.dot.className = `pt-sync-dot pt-sync-dot--${meta.dot}`;
                liveRefs.titleEl.textContent = meta.title;
                liveRefs.detailEl.textContent = meta.detail;
                liveRefs.progressWrap.hidden = !busy;
                if (liveRefs.reloadBox) {
                    liveRefs.reloadBox.hidden = !snap.reloadNeeded;
                    liveRefs.reloadDescEl.textContent = isLocal
                        ? t('Your normal local copy was restored. Reload to refresh all characters, chats, lorebooks, presets and settings.')
                        : t('New data was downloaded from your other device. Reload to see all synced characters, chats, lorebooks, presets and settings.');
                }

                liveRefs.syncedModeTab.classList.toggle('pt-sync-tab--on', !isLocal);
                liveRefs.localModeTab.classList.toggle('pt-sync-tab--on', isLocal);
                liveRefs.syncedModeTab.setAttribute('aria-pressed', String(!isLocal));
                liveRefs.localModeTab.setAttribute('aria-pressed', String(isLocal));
                liveRefs.syncedModeTab.disabled = !!snap.switching;
                liveRefs.localModeTab.disabled = !!snap.switching;

                liveRefs.syncBtn.hidden = isLocal;
                liveRefs.resumeSyncBtn.hidden = !isLocal;

                if (snap.syncing || snap.switching) setBusy(liveRefs.syncBtn, true);
                else if (liveRefs.syncBtn.classList.contains('pt-button--busy')) setBusy(liveRefs.syncBtn, false);
                if (snap.switching) setBusy(liveRefs.resumeSyncBtn, true);
                else if (liveRefs.resumeSyncBtn.classList.contains('pt-button--busy')) setBusy(liveRefs.resumeSyncBtn, false);
            }

            function buildDisconnectedView(snap: SyncSnapshot) {
                liveRefs = null;
                const errorBanner = h('p', { class: 'pt-sync-error', hidden: true });
                const showError = (msg: string | null) => {
                    errorBanner.textContent = msg;
                    errorBanner.hidden = !msg;
                };

                // Segmented mode toggle: First device vs Pair second device
                const firstTab = h('button', {
                    type: 'button',
                    class: 'pt-sync-tab pt-focus',
                    text: 'Set up first device',
                    onclick: safe('sync: first tab', () => {
                        setupMode = 'first';
                        syncSetupTabs();
                    }),
                });
                const pairTab = h('button', {
                    type: 'button',
                    class: 'pt-sync-tab pt-focus',
                    text: 'Pair second device',
                    onclick: safe('sync: pair tab', () => {
                        setupMode = 'pair';
                        syncSetupTabs();
                    }),
                });

                // --- Panel A: First device setup (GitHub Private Vault + optional WebDAV) ---
                const tokenInput = h('input', {
                    type: 'password',
                    class: 'pt-sync-input pt-focus',
                    placeholder: 'Paste GitHub token (ghp_…)',
                    autocomplete: 'off',
                    spellcheck: 'false',
                    'aria-label': 'GitHub personal access token',
                });
                const repoInput = h('input', {
                    type: 'text',
                    class: 'pt-sync-input pt-focus',
                    value: 'pocket-tavern-sync',
                    autocomplete: 'off',
                    spellcheck: 'false',
                    'aria-label': 'Private repository name',
                });
                repoInput.setAttribute('placeholder', DEFAULT_REPO_NAME);
                const ghConnectBtn = button({
                    label: 'Create & Connect Vault',
                    kind: 'primary',
                    icon: 'lock',
                    onClick: safe('sync: connect github', async () => {
                        showError('');
                        const token = tokenInput.value.trim();
                        const repo = repoInput.value.trim() || 'pocket-tavern-sync';
                        if (!token) {
                            showError(t('Paste a GitHub personal access token first.'));
                            tokenInput.focus();
                            return;
                        }
                        setBusy(ghConnectBtn, true);
                        try {
                            const res = await actions.connectGitHub({ token, repo });
                            actions.notify('success', res.created
                                ? t('Private sync vault created and synced.')
                                : t('Connected to your encrypted sync vault.'));
                        } catch (err) {
                            showError(String((err as Error | null)?.message ?? err ?? t('Could not connect to GitHub.')));
                        } finally {
                            setBusy(ghConnectBtn, false);
                        }
                    }),
                });

                // Collapsible WebDAV setup
                const davUrl = h('input', { type: 'url', class: 'pt-sync-input pt-focus', autocomplete: 'off', 'aria-label': 'WebDAV URL' });
                davUrl.setAttribute('placeholder', DAV_URL_EXAMPLE);
                const davUser = h('input', { type: 'text', class: 'pt-sync-input pt-focus', placeholder: 'Username', autocomplete: 'username', 'aria-label': 'WebDAV username' });
                const davPass = h('input', { type: 'password', class: 'pt-sync-input pt-focus', placeholder: 'Password or app password', autocomplete: 'current-password', 'aria-label': 'WebDAV password' });
                const davKey = h('input', { type: 'password', class: 'pt-sync-input pt-focus', placeholder: 'Encryption passphrase (6+ chars)', autocomplete: 'off', 'aria-label': 'Sync encryption passphrase' });
                const davConnectBtn = button({
                    label: 'Connect WebDAV Vault',
                    kind: 'secondary',
                    icon: 'globe',
                    onClick: safe('sync: connect webdav', async () => {
                        showError('');
                        setBusy(davConnectBtn, true);
                        try {
                            await actions.connectWebDav({
                                url: davUrl.value.trim(),
                                username: davUser.value.trim(),
                                password: davPass.value,
                                passphrase: davKey.value,
                            });
                            actions.notify('success', t('Connected to your WebDAV sync vault.'));
                        } catch (err) {
                            showError(String((err as Error | null)?.message ?? err ?? t('Could not connect to WebDAV.')));
                        } finally {
                            setBusy(davConnectBtn, false);
                        }
                    }),
                });
                const davFields = h('div', { class: 'pt-sync-form', hidden: !webdavOpen }, [
                    h('label', { class: 'pt-sync-field' }, [h('span', { class: 'pt-sync-label', text: 'WebDAV folder URL' }), davUrl]),
                    h('label', { class: 'pt-sync-field' }, [h('span', { class: 'pt-sync-label', text: 'Username' }), davUser]),
                    h('label', { class: 'pt-sync-field' }, [h('span', { class: 'pt-sync-label', text: 'Password' }), davPass]),
                    h('label', { class: 'pt-sync-field' }, [h('span', { class: 'pt-sync-label', text: 'Encryption passphrase' }), davKey]),
                    h('div', { class: 'pt-sync-actions' }, [davConnectBtn]),
                ]);
                const davToggle = h('button', {
                    type: 'button',
                    class: 'pt-sync-disclosure pt-focus',
                    'aria-expanded': String(webdavOpen),
                    onclick: safe('sync: toggle webdav', () => {
                        webdavOpen = !webdavOpen;
                        davFields.hidden = !webdavOpen;
                        davToggle.setAttribute('aria-expanded', String(webdavOpen));
                    }),
                }, [
                    svgIcon('globe', 'pt-sync-disclosure-icon'),
                    h('span', { text: 'Or use WebDAV (Nextcloud / self-hosted)' }),
                    svgIcon('chevron-down', 'pt-sync-disclosure-chevron'),
                ]);

                const firstPanel = h('div', { class: 'pt-sync-form' }, [
                    h('p', {
                        class: 'pt-sync-desc',
                        text: 'Pocket Tavern creates one private, encrypted GitHub repository for you automatically. Everything is encrypted with AES-256 on your device before it ever leaves.',
                    }),
                    h('div', { class: 'pt-sync-actions' }, [
                        button({
                            label: 'Get a free GitHub token',
                            kind: 'secondary',
                            icon: 'external',
                            onClick: () => actions.openLink(GITHUB_TOKEN_URL),
                        }),
                    ]),
                    h('label', { class: 'pt-sync-field' }, [
                        h('span', { class: 'pt-sync-label', text: 'GitHub token (with repo permission)' }),
                        tokenInput,
                    ]),
                    h('label', { class: 'pt-sync-field' }, [
                        h('span', { class: 'pt-sync-label', text: 'Private vault repository name' }),
                        repoInput,
                    ]),
                    h('div', { class: 'pt-sync-actions' }, [ghConnectBtn]),
                    h('div', { class: 'pt-sync-divider' }),
                    davToggle,
                    davFields,
                ]);

                // --- Panel B: Second device 1-tap Pairing Code ---
                const pairInput = h('input', {
                    type: 'password',
                    class: 'pt-sync-input pt-focus',
                    autocomplete: 'off',
                    spellcheck: 'false',
                    'aria-label': 'Pairing code',
                });
                pairInput.setAttribute('placeholder', PAIR_CODE_EXAMPLE);
                const pairConnectBtn = button({
                    label: 'Connect & Sync',
                    kind: 'primary',
                    icon: 'link',
                    onClick: safe('sync: connect pair code', async () => {
                        showError('');
                        const code = pairInput.value.trim();
                        if (!code) {
                            showError(t('Paste the pairing code from your first device.'));
                            pairInput.focus();
                            return;
                        }
                        setBusy(pairConnectBtn, true);
                        try {
                            const res = await actions.connectCode(code);
                            const s = res?.result?.stats;
                            actions.notify('success', s && (s.pulled || s.pushed)
                                ? t('Device paired and synced (↓ {pulled}, ↑ {pushed})', { pulled: s.pulled, pushed: s.pushed })
                                : t('Device paired and synced.'));
                        } catch (err) {
                            showError(String((err as Error | null)?.message ?? err ?? t('Could not pair with that code.')));
                        } finally {
                            setBusy(pairConnectBtn, false);
                        }
                    }),
                });
                const pastePairBtn = button({
                    label: 'Paste code',
                    kind: 'secondary',
                    icon: 'clipboard',
                    onClick: safe('sync: paste pair code', async () => {
                        showError('');
                        try {
                            const text = await navigator.clipboard?.readText?.();
                            if (text?.trim()) {
                                pairInput.value = text.trim();
                                return;
                            }
                        } catch { /* fall through */ }
                        pairInput.focus();
                    }),
                });
                const pairPanel = h('div', { class: 'pt-sync-form' }, [
                    h('p', {
                        class: 'pt-sync-desc',
                        text: 'Already connected your first device? Tap Pair another device there, copy the code, and paste it below. Your characters, chats, lorebooks, presets, personas and settings will sync right away.',
                    }),
                    h('label', { class: 'pt-sync-field' }, [
                        h('span', { class: 'pt-sync-label', text: 'Pairing code' }),
                        pairInput,
                    ]),
                    h('div', { class: 'pt-sync-actions' }, [pairConnectBtn, pastePairBtn]),
                ]);

                function syncSetupTabs() {
                    firstTab.classList.toggle('pt-sync-tab--on', setupMode === 'first');
                    pairTab.classList.toggle('pt-sync-tab--on', setupMode === 'pair');
                    firstTab.setAttribute('aria-pressed', String(setupMode === 'first'));
                    pairTab.setAttribute('aria-pressed', String(setupMode === 'pair'));
                    firstPanel.hidden = setupMode !== 'first';
                    pairPanel.hidden = setupMode !== 'pair';
                }
                syncSetupTabs();

                const card = h('section', { class: 'pt-sync-card' }, [
                    h('div', { class: 'pt-sync-card-head' }, [
                        h('div', { class: 'pt-sync-card-title', role: 'heading', 'aria-level': '2', text: 'Automatic encrypted sync' }),
                        h('span', { class: 'pt-sync-badge', raw: 'AES-256' }),
                    ]),
                    h('p', {
                        class: 'pt-sync-desc',
                        text: 'Keep phone and desktop automatically in sync with zero terminal commands. Works offline and catches up as soon as internet returns.',
                    }),
                    !snap.cryptoReady ? h('p', {
                        class: 'pt-sync-error',
                        text: 'Encrypted sync needs localhost, 127.0.0.1, or HTTPS. You can still use Full offline backup below.',
                    }) : null,
                    h('div', { class: 'pt-sync-tabs', role: 'group', 'aria-label': 'Setup mode' }, [firstTab, pairTab]),
                    errorBanner,
                    firstPanel,
                    pairPanel,
                ]);
                return [card];
            }

            function renderVault(snap: SyncSnapshot) {
                if (renderedConnected === snap.connected) {
                    if (snap.connected) updateLiveConnected(snap);
                    return;
                }
                renderedConnected = snap.connected;
                vaultSlot.replaceChildren(...(snap.connected ? buildConnectedView(snap) : buildDisconnectedView(snap)));
            }

            renderVault(actions.snapshot());
            const unsub = actions.onStatus((snap: SyncSnapshot) => {
                if (!body.isConnected) {
                    unsub();
                    return;
                }
                renderVault(snap);
            });

            // --- Offline Full Backup (.ptsync) — zero account required ---
            const bundleStatus = h('p', { class: 'pt-sync-hint pt-sync-bundle-status', hidden: true });
            const bundleInput = h('input', {
                type: 'file',
                accept: '.ptsync,application/json,.json',
                class: 'pt-sync-file',
                onchange: safe('sync: import full bundle', async event => {
                    const file = (event.target as HTMLInputElement).files?.[0];
                    (event.target as HTMLInputElement).value = '';
                    if (!file) return;
                    bundleStatus.hidden = false;
                    bundleStatus.textContent = t('Reading backup file…');
                    try {
                        const text = await file.text();
                        const res = await actions.importFullBundle(text, (label: string | null) => {
                            bundleStatus.textContent = label;
                        });
                        bundleStatus.textContent = t('Restored {count} items safely.', { count: res.imported });
                        actions.notify('success', t('Backup restored ({count} items)', { count: res.imported }));
                    } catch (err) {
                        bundleStatus.textContent = String((err as Error | null)?.message ?? err ?? t('Could not restore backup.'));
                        actions.notify('error', bundleStatus.textContent);
                    }
                }),
            });
            body.append(bundleInput);

            body.append(listGroup({
                header: 'Offline full backup',
                rows: [
                    listRow({
                        title: 'Export full backup (.ptsync)',
                        subtitle: 'Packs all characters, chats, lorebooks, presets, personas and settings into one file.',
                        icon: 'file-export',
                        end: 'none',
                        onClick: safe('sync: export full bundle', async () => {
                            bundleStatus.hidden = false;
                            bundleStatus.textContent = t('Preparing full backup…');
                            try {
                                const json = await actions.exportFullBundle((label: string | null) => {
                                    bundleStatus.textContent = label;
                                });
                                const stamp = new Date().toISOString().slice(0, 10);
                                downloadBlob(json, `pocket-tavern-backup-${stamp}.ptsync`);
                                bundleStatus.textContent = t('Full backup saved.');
                                actions.notify('success', t('Full backup exported'));
                            } catch (err) {
                                bundleStatus.textContent = String((err as Error | null)?.message ?? err ?? t('Backup failed.'));
                                actions.notify('error', bundleStatus.textContent);
                            }
                        }),
                    }),
                    listRow({
                        title: 'Import full backup (.ptsync)',
                        subtitle: 'Restores and merges a .ptsync backup safely without deleting existing chats.',
                        icon: 'upload',
                        end: 'none',
                        onClick: () => bundleInput.click(),
                    }),
                ],
            }));
            body.append(bundleStatus);

            // --- Lightweight Pocket Tavern Settings JSON transfer ---
            const fileInput = h('input', {
                type: 'file',
                accept: 'application/json,.json',
                class: 'pt-sync-file',
                onchange: safe('sync: import file', async event => {
                    const file = (event.target as HTMLInputElement).files?.[0];
                    (event.target as HTMLInputElement).value = '';
                    if (!file) return;
                    const text = await file.text();
                    actions.importJson(text);
                }),
            });
            body.append(fileInput);

            body.append(listGroup({
                header: 'Pocket Tavern settings only',
                rows: [
                    listRow({
                        title: 'Export settings file',
                        subtitle: 'Saves your theme, accent, fonts, layout, Draft helper and switches as JSON.',
                        icon: 'file-export',
                        end: 'none',
                        onClick: () => {
                            downloadBlob(actions.exportJson(), 'pocket-tavern-settings.json');
                            actions.notify('success', t('Settings exported'));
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
        },
    };
}
