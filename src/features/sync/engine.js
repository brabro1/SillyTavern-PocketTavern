// Pocket Sync Engine: fast, atomic, end-to-end encrypted, offline-resilient sync across Phone & Desktop.
// - Compresses & encrypts payloads locally (gzip + AES-256-GCM) and commits ALL changed items + manifest
//   in ONE atomic Git commit (or parallel WebDAV batch) — seconds instead of minutes, zero rate limits.
// - Watches SillyTavern events -> queues changes persistently in localStorage so offline work is never lost.
// - Auto-syncs when idle, on tab resume, and immediately when internet returns ('online' event).
// - Conflict-safe: never auto-deletes user data; saves a conflict copy if the same chat diverged offline.
// - Also supports 1-tap full offline bundle export/import (.ptsync).
import { safe } from '../../core/lifecycle.js';
import { applyRemoteItem, scanLocalItems } from './adapters.js';
import {
    decodePairingCode,
    decryptText,
    deriveKeyFromPassphrase,
    encodePairingCode,
    encryptData,
    generateSyncKey,
    hasWebCrypto,
    vaultItemPath,
} from './crypto.js';
import { createProvider } from './providers.js';
import { loadDeviceSnapshot, saveDeviceSnapshot } from './snapshots.js';
import {
    clearOfflineQueue,
    DEFAULT_CATEGORIES,
    enqueueOfflineChange,
    getDeviceId,
    loadOfflineQueue,
    loadSyncState,
    loadVaultConfig,
    pendingQueueCount,
    saveSyncState,
    saveVaultConfig,
} from './store.js';

const SOURCE = 'sync';
const MANIFEST_PATH = 'manifest.enc';
const DEBOUNCE_MS = 6000;
const SNAPSHOT_CATEGORIES = Object.freeze({
    chats: true,
    characters: false,
    lorebooks: true,
    presets: true,
    personas: false,
    settings: true,
    backgrounds: false,
});

/** @type {{ active: () => boolean, ctx: () => any, generating: () => boolean, onDataChanged?: () => void, onSettingsRestored?: (ptSettings: any) => void } | null} */
let deps = null;

/** Live runtime state (observed by the Sync page UI). */
const runtime = {
    wired: false,
    syncing: false,
    switching: false,
    activeSyncPromise: null,
    progress: '',
    reloadNeeded: false,
    suppressUntil: 0,
    online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    debounceTimer: 0,
    pollTimer: 0,
    listeners: new Set(),
    stHandlers: [],
    winHandlers: [],
};

async function runPool(items, concurrency, fn) {
    const out = new Array(items.length);
    let next = 0;
    const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (next < items.length) {
            const idx = next++;
            out[idx] = await fn(items[idx], idx);
        }
    });
    await Promise.all(workers);
    return out;
}

export function setupSyncEngine(supplied) {
    deps = supplied;
}

/** Subscribe to live sync status updates (returns an unsubscribe function). */
export function onSyncStatus(fn) {
    runtime.listeners.add(fn);
    return () => runtime.listeners.delete(fn);
}

function emitStatus() {
    const snap = getSyncSnapshot();
    for (const fn of runtime.listeners) {
        try { fn(snap); } catch { /* ignore listener errors */ }
    }
}

function isSyncPaused(state = loadSyncState()) {
    return state.mode === 'local';
}

function maybeApplyPtSettings(payloadJson) {
    if (!deps?.onSettingsRestored) return;
    try {
        const parsed = typeof payloadJson === 'string' ? JSON.parse(payloadJson) : payloadJson;
        const pt = parsed?.kind === 'settings' ? parsed.data?.extension_settings?.mobileUI : null;
        if (pt && typeof pt === 'object') deps.onSettingsRestored(pt);
    } catch { /* ignore */ }
}

async function saveSnapshotFromScanned(localItems, slot) {
    const items = [];
    for (const [key, entry] of localItems.entries()) {
        if (!SNAPSHOT_CATEGORIES[entry.kind]) continue;
        const payload = await entry.loadPayload();
        items.push({ key, kind: entry.kind, hash: entry.hash, payload });
    }
    const saved = await saveDeviceSnapshot(slot, items);
    const cur = loadSyncState();
    saveSyncState({
        ...cur,
        ...(slot === 'local' ? { localSnapshotAt: saved.savedAt } : { syncSnapshotAt: saved.savedAt }),
    });
    return { ...saved, items };
}

async function captureDeviceSnapshot(ctx, slot, onProgress) {
    const localItems = await scanLocalItems(ctx, SNAPSHOT_CATEGORIES, onProgress);
    const saved = await saveSnapshotFromScanned(localItems, slot);
    const byKey = new Map();
    for (const [key, entry] of localItems.entries()) byKey.set(key, entry.hash);
    return { ...saved, byKey };
}

async function restoreDeviceSnapshot(ctx, slot, currentByKey, onProgress) {
    const snap = await loadDeviceSnapshot(slot);
    if (!snap?.items?.length) return { restored: 0, needsReload: false };
    const rank = k => (k.startsWith('wi:') ? 0 : k.startsWith('group:') ? 1 : k.startsWith('chat:') || k.startsWith('gchat:') ? 2 : k.startsWith('presets:') ? 3 : 4);
    const diff = snap.items
        .filter(item => !currentByKey || currentByKey.get(item.key) !== item.hash)
        .sort((a, b) => rank(a.key || '') - rank(b.key || ''));
    if (!diff.length) return { restored: 0, needsReload: false };

    const deviceId = getDeviceId();
    let restored = 0;
    let needsReload = false;
    runtime.suppressUntil = Date.now() + 5000;

    // Apply changed items (fast parallel pool for lorebooks/chats, then presets & settings).
    const parallelizable = diff.filter(item => item.key !== 'settings:main' && item.key !== 'presets:bundle');
    const sequential = diff.filter(item => item.key === 'presets:bundle' || item.key === 'settings:main');

    let done = 0;
    const total = diff.length;
    if (parallelizable.length) {
        await runPool(parallelizable, 6, async item => {
            const res = await applyRemoteItem(ctx, item.payload, { deviceId, allowConflictCopy: false });
            done++;
            onProgress?.(`Restoring ${done}/${total}…`);
            if (res.applied) {
                restored++;
                if (res.needsReload) needsReload = true;
            }
        });
    }
    for (const item of sequential) {
        const res = await applyRemoteItem(ctx, item.payload, { deviceId, allowConflictCopy: false });
        done++;
        onProgress?.(`Restoring ${done}/${total}…`);
        if (res.applied) {
            restored++;
            if (res.needsReload) needsReload = true;
            if (item.key === 'settings:main') maybeApplyPtSettings(item.payload);
        }
    }
    runtime.suppressUntil = Date.now() + 4000;
    deps?.onDataChanged?.();
    return { restored, needsReload };
}

/** Current status snapshot for the UI (Settings row subtitle + Sync dashboard). */
export function getSyncSnapshot() {
    const vault = loadVaultConfig();
    const state = loadSyncState();
    const pending = pendingQueueCount();
    const mode = state.mode === 'local' ? 'local' : 'sync';
    let status = 'disconnected';
    if (vault) {
        if (runtime.switching) status = 'switching';
        else if (mode === 'local') status = 'paused';
        else if (runtime.syncing) status = 'syncing';
        else if (!runtime.online) status = 'offline';
        else if (state.lastError) status = 'error';
        else if (pending > 0) status = 'pending';
        else status = 'synced';
    }
    return {
        connected: !!vault,
        mode,
        vault: vault ? {
            type: vault.type,
            label: vault.type === 'github' ? `${vault.owner}/${vault.repo}` : vault.url.replace(/^https?:\/\//i, ''),
            branch: vault.branch || 'main',
        } : null,
        status,
        online: runtime.online,
        syncing: runtime.syncing,
        switching: runtime.switching,
        progress: runtime.progress,
        reloadNeeded: runtime.reloadNeeded,
        pending,
        autoSync: state.autoSync,
        categories: state.categories,
        localSnapshotAt: state.localSnapshotAt || 0,
        syncSnapshotAt: state.syncSnapshotAt || 0,
        lastSyncAt: state.lastSyncAt,
        lastError: state.lastError,
        lastStats: state.lastStats,
        cryptoReady: hasWebCrypto(),
    };
}

export function setSyncPref(patch) {
    const state = loadSyncState();
    const next = {
        ...state,
        ...patch,
        categories: patch.categories ? { ...state.categories, ...patch.categories } : state.categories,
    };
    saveSyncState(next);
    schedulePoll();
    emitStatus();
    return next;
}

/** Connects and auto-creates a private GitHub Sync Vault with 1 button. */
export async function connectGitHubVault({ token, repo = 'pocket-tavern-sync' }) {
    if (!hasWebCrypto()) throw new Error('Encrypted sync requires 127.0.0.1, localhost, or HTTPS.');
    const provider = createProvider({ type: 'github', token, repo });
    const ready = await provider.ensureReady();
    const existingVault = loadVaultConfig();
    const sameVaultKey = existingVault?.type === 'github' && existingVault.owner === ready.owner && existingVault.repo === ready.repo && existingVault.key
        ? existingVault.key
        : '';
    if (!ready.created && !sameVaultKey) {
        const existingManifest = await provider.getFile(MANIFEST_PATH);
        if (existingManifest?.text) {
            throw new Error('This vault already exists from another device. Open "Pair second device" and paste the pairing code from your first device instead.');
        }
    }
    const key = sameVaultKey || generateSyncKey();
    const config = { type: 'github', token: token.trim(), owner: ready.owner, repo: ready.repo, branch: ready.branch, key };
    saveVaultConfig(config);
    saveSyncState({ ...loadSyncState(), mode: 'sync', lastError: '' });
    emitStatus();
    schedulePoll();
    const result = await syncNow({ full: true });
    return { config, created: ready.created, result };
}

/** Connects a WebDAV vault (Nextcloud, Koofr, Synology, self-hosted). */
export async function connectWebDavVault({ url, username = '', password = '', passphrase }) {
    if (!hasWebCrypto()) throw new Error('Encrypted sync requires 127.0.0.1, localhost, or HTTPS.');
    if (!passphrase || String(passphrase).trim().length < 6) throw new Error('Sync passphrase must be at least 6 characters.');
    const key = await deriveKeyFromPassphrase(passphrase.trim());
    const provider = createProvider({ type: 'webdav', url, username, password });
    const ready = await provider.ensureReady();
    const config = { type: 'webdav', url: ready.url, username, password, key };
    saveVaultConfig(config);
    saveSyncState({ ...loadSyncState(), mode: 'sync', lastError: '' });
    emitStatus();
    schedulePoll();
    const result = await syncNow({ full: true });
    return { config, result };
}

/** Pairs a second device in 1 tap using a `PTSYNC1:...` Pairing Code from the first device. */
export async function connectWithPairingCode(code) {
    if (!hasWebCrypto()) throw new Error('Encrypted sync requires 127.0.0.1, localhost, or HTTPS.');
    const config = decodePairingCode(code);
    const provider = createProvider(config);
    await provider.ensureReady();
    saveVaultConfig(config);
    // Reset local baseline and prefer vault data on initial pairing so Phone's settings/presets/cards pull cleanly!
    // (syncNow automatically saves this device's normal local copy snapshot before applying any remote data.)
    saveSyncState({ ...loadSyncState(), mode: 'sync', baseline: {}, lastError: '' });
    emitStatus();
    schedulePoll();
    const result = await syncNow({ full: true, preferRemote: true });
    return { config, result };
}

/** Generates the 1-tap `PTSYNC1:...` Pairing Code for the currently connected vault. */
export function getPairingCode() {
    const vault = loadVaultConfig();
    if (!vault) throw new Error('No sync vault is connected.');
    return encodePairingCode(vault);
}

/**
 * Switches this device back to its normal local copy fast, without losing your vault, uploads,
 * encryption key, baseline, or any unsynced edits from synced mode.
 * If an upload is currently running, waits for it to finish cleanly before switching.
 */
export async function switchToLocalCopy() {
    const vault = loadVaultConfig();
    if (!vault) return { ok: false, reason: 'disconnected' };
    if (runtime.switching) return { ok: false, reason: 'busy' };
    if (isSyncPaused()) return { ok: true, already: true, restored: 0, needsReload: false };

    const ctx = deps?.ctx?.();
    if (!ctx) return { ok: false, reason: 'no-context' };

    runtime.switching = true;
    window.clearTimeout(runtime.debounceTimer);
    window.clearInterval(runtime.pollTimer);
    runtime.debounceTimer = 0;
    runtime.pollTimer = 0;

    try {
        // Never interrupt or lose an active upload — wait for it to commit cleanly first.
        if (runtime.syncing && runtime.activeSyncPromise) {
            runtime.progress = 'Finishing current upload…';
            emitStatus();
            await runtime.activeSyncPromise.catch(() => {});
        }

        // 1. Preserve current synced state into 'synced' snapshot so offline/pending synced work is never lost.
        runtime.progress = 'Saving synced copy…';
        emitStatus();
        const syncedSnap = await captureDeviceSnapshot(ctx, 'synced', label => {
            runtime.progress = label;
            emitStatus();
        });

        // 2. If this device has never saved a 'local' snapshot yet (e.g. first device), capture it now so both slots stay valid.
        const existingLocal = await loadDeviceSnapshot('local');
        let restored = 0;
        let needsReload = false;
        if (!existingLocal) {
            await saveDeviceSnapshot('local', syncedSnap.items);
            const cur = loadSyncState();
            saveSyncState({ ...cur, localSnapshotAt: Date.now() });
        } else {
            runtime.progress = 'Restoring normal local copy…';
            emitStatus();
            const res = await restoreDeviceSnapshot(ctx, 'local', syncedSnap.byKey, label => {
                runtime.progress = label;
                emitStatus();
            });
            restored = res.restored;
            needsReload = res.needsReload;
        }

        // 3. Pause sync mode while keeping vault config, encryption key, baseline and queue untouched.
        const state = loadSyncState();
        saveSyncState({ ...state, mode: 'local', lastError: '' });
        if (restored > 0 && needsReload) runtime.reloadNeeded = true;
        if (restored > 0) runtime.suppressUntil = Date.now() + 1200;
        return { ok: true, restored, needsReload };
    } catch (error) {
        const message = String(error?.message ?? error ?? 'Could not switch to normal local copy');
        console.warn('[Pocket Tavern] Switch to local copy failed:', error);
        return { ok: false, reason: 'error', error: message };
    } finally {
        runtime.switching = false;
        runtime.progress = '';
        emitStatus();
    }
}

/**
 * Switches this device back to live Synced mode fast:
 * 1. Saves any edits made in Normal local copy back into the 'local' slot.
 * 2. Restores this device's preserved 'synced' copy (diff-only) so local-mode edits never overwrite the vault.
 * 3. Resumes auto-sync and runs a fast delta sync to pick up latest changes from other devices.
 */
export async function switchToSyncedCopy() {
    const vault = loadVaultConfig();
    if (!vault) return { ok: false, reason: 'disconnected' };
    if (runtime.switching || runtime.syncing) return { ok: false, reason: 'busy' };
    if (!isSyncPaused()) return { ok: true, already: true, restored: 0, syncResult: null };

    const ctx = deps?.ctx?.();
    if (!ctx) return { ok: false, reason: 'no-context' };

    runtime.switching = true;
    try {
        // 1. Save any edits made while using the normal local copy.
        runtime.progress = 'Saving normal local copy…';
        emitStatus();
        const localSnap = await captureDeviceSnapshot(ctx, 'local', label => {
            runtime.progress = label;
            emitStatus();
        });

        // 2. Restore the saved synced snapshot before contacting the vault so local copy never overwrites synced data.
        runtime.progress = 'Restoring synced copy…';
        emitStatus();
        const { restored, needsReload } = await restoreDeviceSnapshot(ctx, 'synced', localSnap.byKey, label => {
            runtime.progress = label;
            emitStatus();
        });

        // 3. Resume synced mode cleanly.
        const state = loadSyncState();
        saveSyncState({ ...state, mode: 'sync', lastError: '' });
        if (restored > 0 && needsReload) runtime.reloadNeeded = true;
        if (restored > 0) runtime.suppressUntil = Date.now() + 1200;
        schedulePoll();

        runtime.switching = false;
        runtime.progress = '';
        emitStatus();

        // 4. Fast delta sync to pull anything updated on other devices while paused.
        const syncResult = runtime.online ? await syncNow({ full: false, silent: false }) : { ok: false, reason: 'offline' };
        return { ok: true, restored, needsReload, syncResult };
    } catch (error) {
        const message = String(error?.message ?? error ?? 'Could not switch back to Sync');
        console.warn('[Pocket Tavern] Switch to synced copy failed:', error);
        return { ok: false, reason: 'error', error: message };
    } finally {
        runtime.switching = false;
        runtime.progress = '';
        emitStatus();
    }
}

/** Disconnects this device from the vault locally (does NOT delete anything on the remote vault). */
export function disconnectVault() {
    saveVaultConfig(null);
    clearOfflineQueue();
    runtime.reloadNeeded = false;
    const state = loadSyncState();
    saveSyncState({ ...state, mode: 'sync', baseline: {}, lastError: '' });
    window.clearTimeout(runtime.debounceTimer);
    window.clearInterval(runtime.pollTimer);
    runtime.debounceTimer = 0;
    runtime.pollTimer = 0;
    emitStatus();
}

function isNetworkError(error) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    const msg = String(error?.message ?? error ?? '');
    return /Failed to fetch|NetworkError|Load failed|ERR_INTERNET|fetch failed/i.test(msg);
}

/**
 * Runs a fast, atomic delta sync with the connected Encrypted Sync Vault.
 * - Parallel downloads (6 concurrent) + ordered apply.
 * - Parallel gzip+AES-GCM blob uploads + ONE single atomic commit (including manifest.enc!).
 * - Safe when offline: keeps queued items intact and exits gracefully with status='offline'.
 */
export async function syncNow({ full = false, silent = false, preferRemote = false } = {}) {
    const vault = loadVaultConfig();
    if (!vault) return { ok: false, reason: 'disconnected' };
    if (isSyncPaused()) return { ok: false, reason: 'paused' };
    if (runtime.syncing || runtime.switching) return { ok: false, reason: 'busy' };
    if (deps?.generating?.()) {
        scheduleDebouncedSync();
        return { ok: false, reason: 'generating' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        runtime.online = false;
        emitStatus();
        return { ok: false, reason: 'offline' };
    }

    const ctx = deps?.ctx?.();
    if (!ctx) return { ok: false, reason: 'no-context' };

    runtime.syncing = true;
    runtime.progress = 'Connecting to vault…';
    emitStatus();

    const run = (async () => {
    const state = loadSyncState();
    const deviceId = getDeviceId();
    const provider = createProvider(vault);
    const stats = { pushed: 0, pulled: 0, conflicts: 0, total: 0, needsReload: false };

    try {
        // 1. Load vault tree index (1 fast call on GitHub) + read remote encrypted manifest.
        await provider.loadTreeIndex?.();
        let remoteManifest = { version: 1, updatedAt: 0, items: {} };
        const rawManifest = await provider.getFile(MANIFEST_PATH);
        if (rawManifest?.text) {
            const plain = await decryptText(rawManifest.text, vault.key);
            const parsed = JSON.parse(plain);
            if (parsed?.items && typeof parsed.items === 'object') remoteManifest = parsed;
        }

        // 2. Scan local SillyTavern items via official APIs (in parallel batches).
        const categories = { ...DEFAULT_CATEGORIES, ...(state.categories || {}) };
        const localItems = await scanLocalItems(ctx, categories, label => {
            runtime.progress = label;
            emitStatus();
        });

        const baseline = { ...(state.baseline || {}) };
        const nextManifestItems = { ...(remoteManifest.items || {}) };
        const allKeys = new Set([...localItems.keys(), ...Object.keys(nextManifestItems)]);
        stats.total = allKeys.size;

        const orderRank = k => (k.startsWith('char:') ? 0 : k.startsWith('group:') ? 1 : k.startsWith('wi:') ? 2 : k.startsWith('chat:') || k.startsWith('gchat:') ? 3 : 4);
        const orderedKeys = [...allKeys].sort((a, b) => orderRank(a) - orderRank(b));

        const toPush = [];
        const toPull = [];
        const toMergeChat = [];
        const processedQueueKeys = Object.keys(loadOfflineQueue());

        for (const key of orderedKeys) {
            const local = localItems.get(key) || null;
            const remote = nextManifestItems[key] || null;
            const base = baseline[key] || null;
            const categoryKind = local?.kind || remote?.kind || '';
            if (categoryKind && categories[categoryKind] === false) continue;

            const localChanged = !!local && (!base || base.hash !== local.hash);
            const remoteChanged = !!remote && (!base || base.hash !== remote.hash);

            if (local && remote && local.hash === remote.hash) {
                baseline[key] = { hash: local.hash, updatedAt: remote.updatedAt, path: remote.path, sha: remote.sha || '' };
                continue;
            }
            if (local && (!remote || (localChanged && !remoteChanged))) {
                toPush.push({ key, local, remote });
                continue;
            }
            if (remote && (!local || (!localChanged && remoteChanged))) {
                toPull.push({ key, remote });
                continue;
            }
            if (local && remote && localChanged && remoteChanged) {
                if (local.kind === 'chats') {
                    toMergeChat.push({ key, local, remote });
                } else if (preferRemote || !base || (remote.updatedAt && (!local.updatedAt || remote.updatedAt >= local.updatedAt))) {
                    // When pairing or when there is no shared baseline yet, pull vault data instead of overwriting with local defaults!
                    toPull.push({ key, remote });
                } else {
                    toPush.push({ key, local, remote });
                }
            }
        }

        // 3. Download remote items in parallel (6 concurrent), then apply in dependency order!
        const allDownloads = [...toPull.map(x => ({ ...x, merge: false })), ...toMergeChat.map(x => ({ ...x, merge: true }))];
        if (allDownloads.length) {
            // Auto-preserve this device's normal local copy BEFORE any remote data overwrites it!
            if (!state.localSnapshotAt) {
                runtime.progress = 'Saving local backup snapshot…';
                emitStatus();
                await saveSnapshotFromScanned(localItems, 'local').catch(() => {});
            }

            let dlDone = 0;
            runtime.progress = `Downloading 0/${allDownloads.length}…`;
            emitStatus();
            const downloaded = await runPool(allDownloads, 6, async entry => {
                const enc = await provider.getFile(entry.remote.path, entry.remote.sha || '');
                const payload = enc?.text ? await decryptText(enc.text, vault.key) : null;
                dlDone++;
                runtime.progress = `Downloading ${dlDone}/${allDownloads.length}…`;
                emitStatus();
                return { ...entry, payload };
            });

            // Apply characters -> groups -> lorebooks -> chats -> presets -> settings cleanly.
            for (let i = 0; i < downloaded.length; i++) {
                const entry = downloaded[i];
                if (!entry.payload) continue;
                runtime.progress = `Applying ${i + 1}/${downloaded.length}…`;
                emitStatus();
                const applied = await applyRemoteItem(ctx, entry.payload, { deviceId, allowConflictCopy: entry.merge });
                if (applied.conflict) stats.conflicts++;
                if (applied.applied) {
                    stats.pulled++;
                    if (applied.needsReload) stats.needsReload = true;
                    if (entry.key === 'settings:main') maybeApplyPtSettings(entry.payload);
                    baseline[entry.key] = { hash: entry.remote.hash, updatedAt: entry.remote.updatedAt, path: entry.remote.path, sha: entry.remote.sha || '' };
                } else if (entry.merge && entry.local) {
                    // Local chat was a clean superset of remote -> queue for push!
                    toPush.push({ key: entry.key, local: entry.local, remote: entry.remote });
                }
            }
        }

        // 4. Prepare & encrypt items to push in parallel, then commit EVERYTHING + manifest.enc in ONE atomic batch!
        const needsManifestWrite = !rawManifest || toPush.length > 0;
        if (needsManifestWrite) {
            const now = Date.now();
            const uploadFiles = [];
            if (toPush.length) {
                let prepDone = 0;
                runtime.progress = `Encrypting 0/${toPush.length}…`;
                emitStatus();
                const prepared = await runPool(toPush, 4, async entry => {
                    const payload = await entry.local.loadPayload();
                    const encrypted = await encryptData(payload, vault.key);
                    const path = entry.remote?.path || await vaultItemPath(entry.local.folder, entry.key);
                    prepDone++;
                    runtime.progress = `Encrypting ${prepDone}/${toPush.length}…`;
                    emitStatus();
                    return { ...entry, path, encrypted };
                });

                for (const item of prepared) {
                    uploadFiles.push({ path: item.path, text: item.encrypted });
                    nextManifestItems[item.key] = {
                        kind: item.local.kind,
                        folder: item.local.folder,
                        path: item.path,
                        hash: item.local.hash,
                        updatedAt: now,
                        deviceId,
                        sha: item.remote?.sha || '',
                    };
                }
                stats.pushed = prepared.length;

                const updatedManifest = { version: 1, updatedAt: now, lastDevice: deviceId, items: nextManifestItems };
                const encManifest = await encryptData(JSON.stringify(updatedManifest), vault.key);
                uploadFiles.push({ path: MANIFEST_PATH, text: encManifest });

                runtime.progress = `Uploading ${stats.pushed} items…`;
                emitStatus();
                const shaMap = await provider.putBatch(uploadFiles, `Pocket Sync (${stats.pushed} items)`, (done, total) => {
                    runtime.progress = `Uploading ${done}/${total}…`;
                    emitStatus();
                });
                for (const item of prepared) {
                    const sha = shaMap.get(item.path) || item.remote?.sha || '';
                    nextManifestItems[item.key].sha = sha;
                    baseline[item.key] = { hash: item.local.hash, updatedAt: now, path: item.path, sha };
                }
            } else {
                // Vault had no manifest yet and nothing to push -> write empty initial manifest.
                runtime.progress = 'Initializing vault…';
                emitStatus();
                const updatedManifest = { version: 1, updatedAt: now, lastDevice: deviceId, items: nextManifestItems };
                const encManifest = await encryptData(JSON.stringify(updatedManifest), vault.key);
                await provider.putBatch([{ path: MANIFEST_PATH, text: encManifest }], 'Pocket Sync: initialize vault');
            }
        }

        // 5. Clear processed offline queue entries & persist clean state.
        if (full) clearOfflineQueue();
        else clearOfflineQueue(processedQueueKeys);

        if (stats.pulled > 0 && stats.needsReload) runtime.reloadNeeded = true;
        if (stats.pulled > 0) runtime.suppressUntil = Date.now() + 1200;

        saveSyncState({
            ...loadSyncState(),
            baseline,
            lastSyncAt: Date.now(),
            lastError: '',
            lastStats: stats,
        });
        runtime.online = true;

        if (stats.pulled > 0) {
            try { await ctx.getCharacters?.(); } catch { /* ignore */ }
            deps?.onDataChanged?.();
        }
        return { ok: true, stats };
    } catch (error) {
        if (isNetworkError(error)) {
            runtime.online = false;
            saveSyncState({ ...loadSyncState(), lastError: '' });
            return { ok: false, reason: 'offline' };
        }
        const message = String(error?.message ?? error ?? 'Sync failed');
        saveSyncState({ ...loadSyncState(), lastError: message });
        if (!silent) console.warn('[Pocket Tavern] Sync failed:', error);
        return { ok: false, reason: 'error', error: message };
    } finally {
        runtime.syncing = false;
        runtime.activeSyncPromise = null;
        runtime.progress = '';
        emitStatus();
    }
    })();
    runtime.activeSyncPromise = run;
    return run;
}

/**
 * Exports a single offline `.ptsync` full snapshot file containing ALL selected SillyTavern data
 * (characters, chats, groups, lorebooks, presets, themes, personas, settings) — zero account required.
 */
export async function exportFullBundle(onProgress) {
    const ctx = deps?.ctx?.();
    if (!ctx) throw new Error('SillyTavern context is not available.');
    const state = loadSyncState();
    const localItems = await scanLocalItems(ctx, state.categories, onProgress);
    const items = [];
    let count = 0;
    for (const [key, entry] of localItems.entries()) {
        count++;
        onProgress?.(`Packing ${count}/${localItems.size}…`);
        const payload = await entry.loadPayload();
        items.push({ key, kind: entry.kind, payload: JSON.parse(payload) });
    }
    return JSON.stringify({ format: 'ptsync-bundle', version: 1, exportedAt: Date.now(), deviceId: getDeviceId(), items });
}

/** Imports a `.ptsync` full snapshot file through SillyTavern's official REST APIs (conflict-safe, additive). */
export async function importFullBundle(rawText, onProgress) {
    const ctx = deps?.ctx?.();
    if (!ctx) throw new Error('SillyTavern context is not available.');
    const parsed = JSON.parse(rawText);
    if (parsed?.format !== 'ptsync-bundle' || !Array.isArray(parsed.items)) {
        throw new Error('Not a valid Pocket Tavern full backup (.ptsync) file.');
    }
    const ordered = [...parsed.items].sort((a, b) => {
        const rank = k => (k.startsWith('char:') ? 0 : k.startsWith('group:') ? 1 : k.startsWith('wi:') ? 2 : 3);
        return rank(a.key || '') - rank(b.key || '');
    });
    const deviceId = getDeviceId();
    const stats = { imported: 0, conflicts: 0, needsReload: false };
    runtime.suppressUntil = Date.now() + 5000;
    for (let i = 0; i < ordered.length; i++) {
        onProgress?.(`Restoring ${i + 1}/${ordered.length}…`);
        const res = await applyRemoteItem(ctx, ordered[i].payload, { deviceId, allowConflictCopy: true });
        if (res.applied) stats.imported++;
        if (res.conflict) stats.conflicts++;
        if (res.needsReload) stats.needsReload = true;
    }
    try { await ctx.getCharacters?.(); } catch { /* ignore */ }
    deps?.onDataChanged?.();
    return stats;
}

/** Queues a local change (persisted across reloads/offline periods) and schedules background auto-sync. */
export function markLocalChange(kind, id = 'all') {
    if (!loadVaultConfig() || isSyncPaused() || runtime.syncing || runtime.switching || Date.now() < runtime.suppressUntil) return;
    enqueueOfflineChange(kind, id);
    emitStatus();
    scheduleDebouncedSync();
}

function scheduleDebouncedSync() {
    const state = loadSyncState();
    if (!loadVaultConfig() || isSyncPaused(state) || !state.autoSync) return;
    window.clearTimeout(runtime.debounceTimer);
    runtime.debounceTimer = window.setTimeout(safe(SOURCE, () => {
        runtime.debounceTimer = 0;
        const cur = loadSyncState();
        if (deps?.active?.() && loadVaultConfig() && !isSyncPaused(cur) && cur.autoSync) {
            syncNow({ silent: true });
        }
    }), DEBOUNCE_MS);
}

function schedulePoll() {
    window.clearInterval(runtime.pollTimer);
    runtime.pollTimer = 0;
    const state = loadSyncState();
    if (!deps?.active?.() || !loadVaultConfig() || isSyncPaused(state) || !state.autoSync) return;
    const ms = Math.max(30, Number(state.intervalSec) || 120) * 1000;
    runtime.pollTimer = window.setInterval(safe(SOURCE, () => {
        if (document.visibilityState === 'visible' && runtime.online && !isSyncPaused() && !runtime.syncing && !runtime.switching && !deps?.generating?.()) {
            syncNow({ silent: true });
        }
    }), ms);
}

const WATCHED_EVENTS = [
    ['MESSAGE_SENT', 'chats'],
    ['MESSAGE_RECEIVED', 'chats'],
    ['MESSAGE_EDITED', 'chats'],
    ['MESSAGE_DELETED', 'chats'],
    ['MESSAGE_SWIPED', 'chats'],
    ['CHAT_CREATED', 'chats'],
    ['CHAT_RENAMED', 'chats'],
    ['CHARACTER_EDITED', 'characters'],
    ['CHARACTER_RENAMED', 'characters'],
    ['GROUP_UPDATED', 'chats'],
    ['WORLDINFO_UPDATED', 'lorebooks'],
    ['PRESET_CHANGED', 'presets'],
    ['OAI_PRESET_CHANGED_AFTER', 'presets'],
    ['SETTINGS_UPDATED', 'settings'],
    ['PERSONA_UPDATED', 'personas'],
];

/** Starts background change watching + offline/online auto-resume while Pocket Tavern is active. */
export function startSyncEngine() {
    if (!deps?.active?.()) {
        teardownSyncEngine();
        return;
    }
    if (runtime.wired) {
        schedulePoll();
        return;
    }
    runtime.wired = true;
    const context = deps.ctx?.();
    const { eventSource, event_types } = context || {};
    if (eventSource?.on && event_types) {
        for (const [eventName, kind] of WATCHED_EVENTS) {
            const ev = event_types[eventName];
            if (!ev) continue;
            const fn = safe(SOURCE, () => markLocalChange(kind));
            eventSource.on(ev, fn);
            runtime.stHandlers.push([ev, fn]);
        }
    }
    const onOnline = safe(SOURCE, () => {
        runtime.online = true;
        emitStatus();
        const cur = loadSyncState();
        if (loadVaultConfig() && !isSyncPaused(cur) && cur.autoSync) {
            syncNow({ silent: true });
        }
    });
    const onOffline = safe(SOURCE, () => {
        runtime.online = false;
        emitStatus();
    });
    const onVisible = safe(SOURCE, () => {
        const cur = loadSyncState();
        if (document.visibilityState === 'visible' && runtime.online && loadVaultConfig() && !isSyncPaused(cur) && cur.autoSync) {
            if (pendingQueueCount() > 0 || Date.now() - (cur.lastSyncAt || 0) > 60000) {
                syncNow({ silent: true });
            }
        }
    });
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    runtime.winHandlers.push(
        [window, 'online', onOnline],
        [window, 'offline', onOffline],
        [document, 'visibilitychange', onVisible],
    );
    schedulePoll();
    // On start-up, only sync quietly if not paused and there are pending offline changes or last sync was > 2 minutes ago.
    const state = loadSyncState();
    if (loadVaultConfig() && !isSyncPaused(state) && state.autoSync && runtime.online && (pendingQueueCount() > 0 || Date.now() - (state.lastSyncAt || 0) > 120000)) {
        runtime.debounceTimer = window.setTimeout(safe(SOURCE, () => {
            runtime.debounceTimer = 0;
            const cur = loadSyncState();
            if (deps?.active?.() && loadVaultConfig() && !isSyncPaused(cur) && cur.autoSync) syncNow({ silent: true });
        }), 4000);
    }
}

/** Cleanly removes every listener and timer when Pocket Tavern turns off (AGENTS.md → Rule 3). */
export function teardownSyncEngine() {
    window.clearTimeout(runtime.debounceTimer);
    window.clearInterval(runtime.pollTimer);
    runtime.debounceTimer = 0;
    runtime.pollTimer = 0;
    const context = deps?.ctx?.();
    for (const [ev, fn] of runtime.stHandlers) {
        context?.eventSource?.removeListener?.(ev, fn);
    }
    runtime.stHandlers = [];
    for (const [target, type, fn] of runtime.winHandlers) {
        target.removeEventListener(type, fn);
    }
    runtime.winHandlers = [];
    runtime.wired = false;
}
