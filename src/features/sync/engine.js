// Pocket Sync Engine: automatic, end-to-end encrypted, offline-resilient sync across Phone & Desktop.
// - Watches SillyTavern events -> queues changes persistently in localStorage so offline work is never lost.
// - Auto-syncs when idle, on tab resume, and immediately when internet returns ('online' event).
// - Delta-only transfers using SHA-256 hashes (only changed items upload/download).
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

/** @type {{ active: () => boolean, ctx: () => any, generating: () => boolean, onDataChanged?: () => void } | null} */
let deps = null;

/** Live runtime state (observed by the Sync page UI). */
const runtime = {
    wired: false,
    syncing: false,
    progress: '',
    online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    debounceTimer: 0,
    pollTimer: 0,
    listeners: new Set(),
    stHandlers: [],
    winHandlers: [],
};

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

/** Current status snapshot for the UI (Settings row subtitle + Sync dashboard). */
export function getSyncSnapshot() {
    const vault = loadVaultConfig();
    const state = loadSyncState();
    const pending = pendingQueueCount();
    let status = 'disconnected';
    if (vault) {
        if (runtime.syncing) status = 'syncing';
        else if (!runtime.online) status = 'offline';
        else if (state.lastError) status = 'error';
        else if (pending > 0) status = 'pending';
        else status = 'synced';
    }
    return {
        connected: !!vault,
        vault: vault ? {
            type: vault.type,
            label: vault.type === 'github' ? `${vault.owner}/${vault.repo}` : vault.url.replace(/^https?:\/\//i, ''),
            branch: vault.branch || 'main',
        } : null,
        status,
        online: runtime.online,
        syncing: runtime.syncing,
        progress: runtime.progress,
        pending,
        autoSync: state.autoSync,
        categories: state.categories,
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
    // If an existing vault already has a manifest and we don't hold its key locally, guide the user to Pair second device!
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
    saveSyncState({ ...loadSyncState(), lastError: '' });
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
    saveSyncState({ ...loadSyncState(), lastError: '' });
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
    // Reset local baseline so the newly paired device merges cleanly with everything in the vault!
    saveSyncState({ ...loadSyncState(), baseline: {}, lastError: '' });
    emitStatus();
    schedulePoll();
    const result = await syncNow({ full: true });
    return { config, result };
}

/** Generates the 1-tap `PTSYNC1:...` Pairing Code for the currently connected vault. */
export function getPairingCode() {
    const vault = loadVaultConfig();
    if (!vault) throw new Error('No sync vault is connected.');
    return encodePairingCode(vault);
}

/** Disconnects this device from the vault locally (does NOT delete anything on the remote vault). */
export function disconnectVault() {
    saveVaultConfig(null);
    clearOfflineQueue();
    const state = loadSyncState();
    saveSyncState({ ...state, baseline: {}, lastError: '' });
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
 * Runs a full delta sync with the connected Encrypted Sync Vault.
 * Safe when offline: keeps queued items intact and exits gracefully with status='offline'.
 */
export async function syncNow({ full = false, silent = false } = {}) {
    const vault = loadVaultConfig();
    if (!vault) return { ok: false, reason: 'disconnected' };
    if (runtime.syncing) return { ok: false, reason: 'busy' };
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

    const state = loadSyncState();
    const deviceId = getDeviceId();
    const provider = createProvider(vault);
    const stats = { pushed: 0, pulled: 0, conflicts: 0, total: 0, needsReload: false };

    try {
        // 1. Read remote encrypted manifest (if vault already initialized).
        let remoteManifest = { version: 1, updatedAt: 0, items: {} };
        let manifestSha = '';
        const rawManifest = await provider.getFile(MANIFEST_PATH);
        if (rawManifest?.text) {
            manifestSha = rawManifest.sha || '';
            const plain = await decryptText(rawManifest.text, vault.key);
            const parsed = JSON.parse(plain);
            if (parsed?.items && typeof parsed.items === 'object') remoteManifest = parsed;
        }

        // 2. Scan local SillyTavern items via official APIs.
        const categories = { ...DEFAULT_CATEGORIES, ...(state.categories || {}) };
        const localItems = await scanLocalItems(ctx, categories, label => {
            runtime.progress = label;
            emitStatus();
        });

        const baseline = { ...(state.baseline || {}) };
        const nextManifestItems = { ...(remoteManifest.items || {}) };
        const allKeys = new Set([...localItems.keys(), ...Object.keys(nextManifestItems)]);
        stats.total = allKeys.size;

        // Apply characters first so imported chats link cleanly to newly pulled characters!
        const orderedKeys = [...allKeys].sort((a, b) => {
            const rank = k => (k.startsWith('char:') ? 0 : k.startsWith('group:') ? 1 : k.startsWith('wi:') ? 2 : 3);
            return rank(a) - rank(b);
        });

        let manifestChanged = !rawManifest;
        const processedQueueKeys = Object.keys(loadOfflineQueue());

        for (const key of orderedKeys) {
            const local = localItems.get(key) || null;
            const remote = nextManifestItems[key] || null;
            const base = baseline[key] || null;
            const categoryKind = local?.kind || remote?.kind || '';
            if (categoryKind && categories[categoryKind] === false) continue;

            const localChanged = !!local && (!base || base.hash !== local.hash);
            const remoteChanged = !!remote && (!base || base.hash !== remote.hash);

            // Already identical on both sides!
            if (local && remote && local.hash === remote.hash) {
                baseline[key] = { hash: local.hash, updatedAt: remote.updatedAt, path: remote.path, sha: remote.sha || '' };
                continue;
            }

            // Case A: Only local exists OR local changed while remote stayed at baseline -> PUSH.
            if (local && (!remote || (localChanged && !remoteChanged))) {
                runtime.progress = `Uploading ${stats.pushed + 1}…`;
                emitStatus();
                const payload = await local.loadPayload();
                const encrypted = await encryptData(payload, vault.key);
                const path = remote?.path || await vaultItemPath(local.folder, key);
                const saved = await provider.putFile(path, encrypted, remote?.sha || '', `sync: ${local.kind}`);
                const now = Date.now();
                nextManifestItems[key] = { kind: local.kind, folder: local.folder, path, hash: local.hash, updatedAt: now, deviceId, sha: saved.sha };
                baseline[key] = { hash: local.hash, updatedAt: now, path, sha: saved.sha };
                manifestChanged = true;
                stats.pushed++;
                continue;
            }

            // Case B: Only remote exists OR remote changed while local stayed unchanged -> PULL.
            if (remote && (!local || (!localChanged && remoteChanged))) {
                runtime.progress = `Downloading ${stats.pulled + 1}…`;
                emitStatus();
                const enc = await provider.getFile(remote.path);
                if (!enc?.text) continue;
                const payload = await decryptText(enc.text, vault.key);
                const applied = await applyRemoteItem(ctx, payload, { deviceId, allowConflictCopy: false });
                if (applied.applied) {
                    stats.pulled++;
                    if (applied.needsReload) stats.needsReload = true;
                }
                baseline[key] = { hash: remote.hash, updatedAt: remote.updatedAt, path: remote.path, sha: remote.sha || '' };
                continue;
            }

            // Case C: Both changed offline! Conflict-safe resolution:
            // - For chats/gchats: pull remote with conflict-copy protection, then re-hash if local won.
            // - For everything else: newest updatedAt wins (never deletes).
            if (local && remote && localChanged && remoteChanged) {
                if (local.kind === 'chats') {
                    runtime.progress = 'Merging offline chat changes…';
                    emitStatus();
                    const enc = await provider.getFile(remote.path);
                    if (enc?.text) {
                        const payload = await decryptText(enc.text, vault.key);
                        const applied = await applyRemoteItem(ctx, payload, { deviceId, allowConflictCopy: true });
                        if (applied.conflict) stats.conflicts++;
                        if (applied.applied) {
                            stats.pulled++;
                            baseline[key] = { hash: remote.hash, updatedAt: remote.updatedAt, path: remote.path, sha: remote.sha || '' };
                        } else {
                            // Local chat was a clean superset of remote -> push local!
                            const localPayload = await local.loadPayload();
                            const encrypted = await encryptData(localPayload, vault.key);
                            const saved = await provider.putFile(remote.path, encrypted, remote.sha || '', 'sync: merge chat');
                            const now = Date.now();
                            nextManifestItems[key] = { ...remote, hash: local.hash, updatedAt: now, deviceId, sha: saved.sha };
                            baseline[key] = { hash: local.hash, updatedAt: now, path: remote.path, sha: saved.sha };
                            manifestChanged = true;
                            stats.pushed++;
                        }
                    }
                } else if (local.updatedAt > (remote.updatedAt || 0)) {
                    const localPayload = await local.loadPayload();
                    const encrypted = await encryptData(localPayload, vault.key);
                    const saved = await provider.putFile(remote.path, encrypted, remote.sha || '', `sync: ${local.kind}`);
                    const now = Date.now();
                    nextManifestItems[key] = { ...remote, hash: local.hash, updatedAt: now, deviceId, sha: saved.sha };
                    baseline[key] = { hash: local.hash, updatedAt: now, path: remote.path, sha: saved.sha };
                    manifestChanged = true;
                    stats.pushed++;
                } else {
                    const enc = await provider.getFile(remote.path);
                    if (enc?.text) {
                        const payload = await decryptText(enc.text, vault.key);
                        const applied = await applyRemoteItem(ctx, payload, { deviceId, allowConflictCopy: false });
                        if (applied.applied) {
                            stats.pulled++;
                            if (applied.needsReload) stats.needsReload = true;
                        }
                        baseline[key] = { hash: remote.hash, updatedAt: remote.updatedAt, path: remote.path, sha: remote.sha || '' };
                    }
                }
            }
        }

        // 3. Write updated encrypted manifest back to the vault if anything was pushed.
        if (manifestChanged) {
            runtime.progress = 'Saving sync index…';
            emitStatus();
            const updatedManifest = {
                version: 1,
                updatedAt: Date.now(),
                lastDevice: deviceId,
                items: nextManifestItems,
            };
            const encManifest = await encryptData(JSON.stringify(updatedManifest), vault.key);
            await provider.putFile(MANIFEST_PATH, encManifest, manifestSha, 'sync: update manifest');
        }

        // 4. Clear processed offline queue entries & persist clean state.
        if (full) clearOfflineQueue();
        else clearOfflineQueue(processedQueueKeys);

        saveSyncState({
            ...state,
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
            saveSyncState({ ...state, lastError: '' });
            return { ok: false, reason: 'offline' };
        }
        const message = String(error?.message ?? error ?? 'Sync failed');
        saveSyncState({ ...state, lastError: message });
        if (!silent) console.warn('[Pocket Tavern] Sync failed:', error);
        return { ok: false, reason: 'error', error: message };
    } finally {
        runtime.syncing = false;
        runtime.progress = '';
        emitStatus();
    }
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
    if (!loadVaultConfig()) return;
    enqueueOfflineChange(kind, id);
    emitStatus();
    scheduleDebouncedSync();
}

function scheduleDebouncedSync() {
    const state = loadSyncState();
    if (!loadVaultConfig() || !state.autoSync) return;
    window.clearTimeout(runtime.debounceTimer);
    runtime.debounceTimer = window.setTimeout(safe(SOURCE, () => {
        runtime.debounceTimer = 0;
        if (deps?.active?.() && loadVaultConfig() && loadSyncState().autoSync) {
            syncNow({ silent: true });
        }
    }), DEBOUNCE_MS);
}

function schedulePoll() {
    window.clearInterval(runtime.pollTimer);
    runtime.pollTimer = 0;
    const state = loadSyncState();
    if (!deps?.active?.() || !loadVaultConfig() || !state.autoSync) return;
    const ms = Math.max(30, Number(state.intervalSec) || 120) * 1000;
    runtime.pollTimer = window.setInterval(safe(SOURCE, () => {
        if (document.visibilityState === 'visible' && runtime.online && !runtime.syncing && !deps?.generating?.()) {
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
        if (loadVaultConfig() && loadSyncState().autoSync) {
            syncNow({ silent: true });
        }
    });
    const onOffline = safe(SOURCE, () => {
        runtime.online = false;
        emitStatus();
    });
    const onVisible = safe(SOURCE, () => {
        if (document.visibilityState === 'visible' && runtime.online && loadVaultConfig() && loadSyncState().autoSync) {
            if (pendingQueueCount() > 0 || Date.now() - (loadSyncState().lastSyncAt || 0) > 45000) {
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
    // On start-up, if connected and online with pending offline changes (or stale), sync quietly after settling.
    if (loadVaultConfig() && loadSyncState().autoSync && runtime.online) {
        runtime.debounceTimer = window.setTimeout(safe(SOURCE, () => {
            runtime.debounceTimer = 0;
            if (deps?.active?.() && loadVaultConfig() && loadSyncState().autoSync) syncNow({ silent: true });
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
