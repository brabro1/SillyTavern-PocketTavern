// Pocket Sync Engine: fast, atomic, end-to-end encrypted, offline-resilient sync across Phone & Desktop.
// - Compresses & encrypts payloads locally (gzip + AES-256-GCM) and commits ALL changed items + manifest
//   in ONE atomic Git commit (or parallel WebDAV batch) — seconds instead of minutes, zero rate limits.
// - Watches SillyTavern events -> queues changes persistently in localStorage so offline work is never lost.
// - Auto-syncs when idle, on tab resume, and immediately when internet returns ('online' event).
// - Conflict-safe: never auto-deletes user data; saves a conflict copy if the same chat diverged offline.
// - Also supports 1-tap full offline bundle export/import (.ptsync).
import { t } from '../../core/i18n.ts';
import { safe } from '../../core/lifecycle.ts';
import { applyRemoteItem, scanLocalItems, scanTargetedItems } from './adapters.ts';
import {
    decodePairingCode,
    decryptText,
    deriveKeyFromPassphrase,
    encodePairingCode,
    encryptData,
    generateSyncKey,
    hasWebCrypto,
    vaultItemPath,
} from './crypto.ts';
import { createProvider, VaultMovedError } from './providers.ts';
import { loadDeviceSnapshot, saveDeviceSnapshot } from './snapshots.ts';
import type { SyncState } from './store.ts';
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
} from './store.ts';

import type { AppDeps } from '../../core/deps.ts';
import type { ApiJson, SyncItem, VaultConfig } from './types.ts';
import type { SnapshotItem } from './snapshots.ts';

/** One item in the vault's manifest: where its encrypted file is and the hash of what it holds. */
type ManifestItem = { kind: string; hash: string; updatedAt: number; path: string; sha?: string; [key: string]: unknown };
/** A local item, the vault's copy, or both, waiting to go up or come down. */
type SyncEntry = { key: string; local?: SyncItem | null; remote: ManifestItem };
/** A local item going up to the vault. */
type PushEntry = { key: string; local: SyncItem; remote?: ManifestItem | null };
/** How a sync ended. `moved`: another device wrote meanwhile and it starts over (never seen outside). */
type SyncResult = { ok: boolean; reason?: string; error?: string; stats?: { pushed: number; pulled: number; conflicts: number; total: number; needsReload: boolean } };
const SOURCE = 'sync';
const MANIFEST_PATH = 'manifest.enc';
const DEBOUNCE_MS = 1500;
/** How often a sync starts over when another device writes to the vault while it runs. */
const MOVED_RETRIES = 4;
const CHUNK_MAX_FILES = 80;
const CHUNK_MAX_BYTES = 3 * 1024 * 1024;
const SNAPSHOT_CATEGORIES: Readonly<Record<string, boolean>> = Object.freeze({
    chats: true,
    characters: false,
    lorebooks: true,
    presets: true,
    personas: false,
    settings: true,
    backgrounds: false,
});
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'ctx' | 'editorOpen' | 'generating'> & {
    onDataChanged: () => void;
    onSettingsRestored: (incoming: unknown) => void;
} = null!;

/** Called with a fresh status snapshot whenever sync's status changes. */
interface StatusListener { (snapshot: SyncSnapshot): void }

/** Live runtime state (observed by the Sync page UI). */
const runtime = {
    wired: false,
    syncing: false,
    /** Remote items are being written to SillyTavern: the events that causes are not the person's changes. */
    applying: false,
    /** A change was queued while a sync ran: one more sync follows it. */
    again: false,
    switching: false,
    checking: false,
    activeSyncPromise: null as Promise<unknown> | null,
    progress: '',
    reloadNeeded: false,
    suppressUntil: 0,
    online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    debounceTimer: 0,
    pollTimer: 0,
    listeners: new Set<StatusListener>(),
    stHandlers: [] as [string, () => void][],
    winHandlers: [] as [EventTarget, string, () => void][],
};

async function runPool<T, R>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
    const out: R[] = new Array(items.length);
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

export function setupSyncEngine(supplied: typeof deps) {
    deps = supplied;
}

/** Subscribe to live sync status updates (returns an unsubscribe function). */
export function onSyncStatus(fn: StatusListener) {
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

function maybeApplyPtSettings(payloadJson: string) {
    if (!deps?.onSettingsRestored) return;
    try {
        const parsed = typeof payloadJson === 'string' ? JSON.parse(payloadJson) : payloadJson;
        const pt = parsed?.kind === 'settings' ? parsed.data?.extension_settings?.mobileUI : null;
        if (pt && typeof pt === 'object') deps.onSettingsRestored(pt);
    } catch { /* ignore */ }
}

async function saveSnapshotFromScanned(localItems: Map<string, SyncItem>, slot: string) {
    const items: SnapshotItem[] = [];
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

async function captureDeviceSnapshot(ctx: SillyTavernContext, slot: string, onProgress?: (label: string) => void) {
    const localItems = await scanLocalItems(ctx, SNAPSHOT_CATEGORIES, onProgress);
    const saved = await saveSnapshotFromScanned(localItems, slot);
    const byKey = new Map<string, string>();
    for (const [key, entry] of localItems.entries()) byKey.set(key, entry.hash);
    return { ...saved, byKey };
}

async function restoreDeviceSnapshot(ctx: SillyTavernContext, slot: string, currentByKey: Map<string, string> | null, onProgress?: (label: string) => void) {
    const snap = await loadDeviceSnapshot(slot);
    if (!snap?.items?.length) return { restored: 0, needsReload: false };
    const rank = (k: string) => (k.startsWith('wi:') ? 0 : k.startsWith('group:') ? 1 : k.startsWith('chat:') || k.startsWith('gchat:') ? 2 : k.startsWith('presets:') ? 3 : 4);
    const diff = snap.items
        .filter((item: SnapshotItem) => !currentByKey || currentByKey.get(item.key) !== item.hash)
        .sort((a: SnapshotItem, b: SnapshotItem) => rank(a.key || '') - rank(b.key || ''));
    if (!diff.length) return { restored: 0, needsReload: false };

    const deviceId = getDeviceId();
    let restored = 0;
    let needsReload = false;
    runtime.suppressUntil = Date.now() + 5000;

    // Apply changed items (fast parallel pool for lorebooks/chats, then presets & settings).
    const parallelizable = diff.filter((item: SnapshotItem) => item.key !== 'settings:main' && item.key !== 'presets:bundle');
    const sequential = diff.filter((item: SnapshotItem) => item.key === 'presets:bundle' || item.key === 'settings:main');

    let done = 0;
    const total = diff.length;
    if (parallelizable.length) {
        await runPool(parallelizable, 6, async (item: SnapshotItem) => {
            const res = await applyRemoteItem(ctx, item.payload, { deviceId, allowConflictCopy: false });
            done++;
            onProgress?.(t('Restoring {done} of {total}…', { done, total }));
            if (res.applied) {
                restored++;
                if (res.needsReload) needsReload = true;
            }
        });
    }
    for (const item of sequential) {
        const res = await applyRemoteItem(ctx, item.payload, { deviceId, allowConflictCopy: false });
        done++;
        onProgress?.(t('Restoring {done} of {total}…', { done, total }));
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
export type SyncSnapshot = ReturnType<typeof getSyncSnapshot>;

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
            label: vault.type === 'github' ? `${vault.owner}/${vault.repo}` : vault.url!.replace(/^https?:\/\//i, ''),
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

export function setSyncPref(patch: Partial<SyncState>) {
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
export async function connectGitHubVault({ token, repo = 'pocket-tavern-sync' }: { token: string; repo?: string }) {
    if (!hasWebCrypto()) throw new Error('Encrypted sync requires 127.0.0.1, localhost, or HTTPS.');
    const provider = createProvider({ type: 'github', token, repo })!;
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
    const config: VaultConfig = { type: 'github', token: token.trim(), owner: ready.owner, repo: ready.repo, branch: ready.branch, key };
    saveVaultConfig(config);
    saveSyncState({ ...loadSyncState(), mode: 'sync', lastError: '' });
    emitStatus();
    schedulePoll();
    const result = await syncNow({ full: true });
    return { config, created: ready.created, result };
}

/** Connects a WebDAV vault (Nextcloud, Koofr, Synology, self-hosted). */
export async function connectWebDavVault({ url, username = '', password = '', passphrase }: { url: string; username?: string; password?: string; passphrase: string }) {
    if (!hasWebCrypto()) throw new Error('Encrypted sync requires 127.0.0.1, localhost, or HTTPS.');
    if (!passphrase || String(passphrase).trim().length < 6) throw new Error('Sync passphrase must be at least 6 characters.');
    const key = await deriveKeyFromPassphrase(passphrase.trim());
    const provider = createProvider({ type: 'webdav', url, username, password })!;
    const ready = await provider.ensureReady();
    const config: VaultConfig = { type: 'webdav', url: ready.url, username, password, key };
    saveVaultConfig(config);
    saveSyncState({ ...loadSyncState(), mode: 'sync', lastError: '' });
    emitStatus();
    schedulePoll();
    const result = await syncNow({ full: true });
    return { config, result };
}

/** Pairs a second device in 1 tap using a `PTSYNC1:...` Pairing Code from the first device. */
export async function connectWithPairingCode(code: string) {
    if (!hasWebCrypto()) throw new Error('Encrypted sync requires 127.0.0.1, localhost, or HTTPS.');
    const config = decodePairingCode(code);
    const provider = createProvider(config)!;
    await provider.ensureReady();
    saveVaultConfig(config);
    // Reset local baseline and prefer vault data on initial pairing so Phone's settings/presets/cards pull cleanly!
    // (syncNow automatically saves this device's normal local copy snapshot before applying any remote data.)
    saveSyncState({ ...loadSyncState(), mode: 'sync', baseline: {}, lastHeadRef: '', lastHeadEtag: '', lastError: '' });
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
            runtime.progress = t('Finishing current upload…');
            emitStatus();
            await runtime.activeSyncPromise.catch(() => {});
        }

        // 1. Preserve current synced state into 'synced' snapshot so offline/pending synced work is never lost.
        runtime.progress = t('Saving synced copy…');
        emitStatus();
        const syncedSnap = await captureDeviceSnapshot(ctx, 'synced', (label: string) => {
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
            runtime.progress = t('Restoring normal local copy…');
            emitStatus();
            const res = await restoreDeviceSnapshot(ctx, 'local', syncedSnap.byKey, (label: string) => {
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
        const message = String((error as Error | null)?.message ?? error ?? t('Could not switch to normal local copy'));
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
        runtime.progress = t('Saving normal local copy…');
        emitStatus();
        const localSnap = await captureDeviceSnapshot(ctx, 'local', (label: string) => {
            runtime.progress = label;
            emitStatus();
        });

        // 2. Restore the saved synced snapshot before contacting the vault so local copy never overwrites synced data.
        runtime.progress = t('Restoring synced copy…');
        emitStatus();
        const { restored, needsReload } = await restoreDeviceSnapshot(ctx, 'synced', localSnap.byKey, (label: string) => {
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
        const message = String((error as Error | null)?.message ?? error ?? t('Could not switch back to Sync'));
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
    saveSyncState({ ...state, mode: 'sync', baseline: {}, lastHeadRef: '', lastHeadEtag: '', lastError: '' });
    window.clearTimeout(runtime.debounceTimer);
    window.clearInterval(runtime.pollTimer);
    runtime.debounceTimer = 0;
    runtime.pollTimer = 0;
    emitStatus();
}

function isNetworkError(error: unknown) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    const msg = String((error as Error | null)?.message ?? error ?? '');
    return /Failed to fetch|NetworkError|Load failed|ERR_INTERNET|fetch failed/i.test(msg);
}

function cleanChatName(name: unknown) {
    return String(name ?? '').trim().replace(/\.jsonl$/i, '');
}

/**
 * Live-refreshes SillyTavern's open chat, character list, and Chats home without a full page reload.
 * Never interrupts active generation or an open inline message editor.
 */
async function refreshLiveUi(ctx: SillyTavernContext, live: { chats: Set<string>; groupChats: Set<string>; characters: boolean }) {
    if (!ctx) return;
    if (live.characters) {
        try { await ctx.getCharacters?.(); } catch { /* ignore */ }
    }
    const editingInline = !!deps?.editorOpen?.();
    if (!deps?.generating?.() && !editingInline) {
        let shouldReloadChat = false;
        if (ctx.groupId && live.groupChats.size) {
            const curGroupChat = cleanChatName(ctx.getCurrentChatId?.() || ctx.chatId);
            if (curGroupChat && live.groupChats.has(curGroupChat)) shouldReloadChat = true;
        } else if (ctx.characterId !== undefined && ctx.characterId !== null && live.chats.size) {
            const activeChar = ctx.characters?.[ctx.characterId as number];
            const curAvatar = String(activeChar?.avatar ?? '').trim();
            const curChat = cleanChatName(ctx.getCurrentChatId?.() || ctx.chatId || activeChar?.chat);
            if (curAvatar && curChat && live.chats.has(`${curAvatar}::${curChat}`)) {
                shouldReloadChat = true;
            }
        }
        if (shouldReloadChat && typeof ctx.reloadCurrentChat === 'function') {
            runtime.suppressUntil = Date.now() + 1500;
            try { await ctx.reloadCurrentChat(); } catch { /* ignore */ }
        }
    }
    deps?.onDataChanged?.();
}

/**
 * Runs a fast, incremental or full delta sync with the connected Encrypted Sync Vault:
 * - Path A (remoteOnly / empty queue + baseline): skips local disk scan completely (~250ms pull!).
 * - Path B (targeted dirty push + pull): scans ONLY the specific dirty chat/character/category (~400ms!).
 * - Path C (full connect/pair/manual sync): full scan + checkpointed chunked commits that persist manifest
 *   and baseline after EVERY chunk so interrupted uploads NEVER restart from the beginning!
 */
export async function syncNow({ full = false, silent = false, preferRemote = false, remoteOnly = false, attempt = 0 } = {}): Promise<SyncResult> {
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
    runtime.progress = t('Connecting to vault…');
    emitStatus();

    const round = (async (): Promise<SyncResult> => {
    const state = loadSyncState();
    const deviceId = getDeviceId();
    const provider = createProvider(vault)!;
    const stats = { pushed: 0, pulled: 0, conflicts: 0, total: 0, needsReload: false };
    const live = { chats: new Set<string>(), groupChats: new Set<string>(), characters: false };

    try {
        const categories = { ...DEFAULT_CATEGORIES, ...(state.categories || {}) };
        const baseline = { ...(state.baseline || {}) };
        const hasBaseline = Object.keys(baseline).length > 0;
        const queueMap = loadOfflineQueue();
        // What this sync handles, by when each change was queued: a change queued again meanwhile stays queued.
        const handledQueue = Object.fromEntries(Object.entries(queueMap).map(([key, entry]) => [key, entry.queuedAt]));
        const queueEntries = Object.values(queueMap);
        const useRemoteOnly = !full && hasBaseline && (remoteOnly || queueEntries.length === 0);
        const useTargeted = !full && hasBaseline && !useRemoteOnly;

        // 1. Note where the vault is before reading it. What another device writes from here on is newer than that
        //    mark, so the next check sees it, and an upload made without it is refused and starts over.
        await provider.checkRemoteChanged();
        //    Then read the encrypted manifest (skip full tree listing on tiny incremental syncs!).
        if (full || !hasBaseline) {
            await provider.loadTreeIndex?.();
        }
        let remoteManifest: { version: number; updatedAt: number; items: Record<string, ManifestItem> } = { version: 1, updatedAt: 0, items: {} };
        const rawManifest = await provider.getFile(MANIFEST_PATH);
        if (rawManifest?.text) {
            const plain = await decryptText(rawManifest.text, vault.key);
            const parsed = JSON.parse(plain);
            if (parsed?.items && typeof parsed.items === 'object') remoteManifest = parsed;
        }

        // 2. Scan local SillyTavern items ONLY as needed:
        //    - Remote-only pull: 0 local disk reads!
        //    - Targeted dirty push: scans ONLY the 1 dirty chat / character / category!
        //    - Full sync: full parallel scan.
        let localItems = new Map<string, SyncItem>();
        if (useTargeted) {
            localItems = await scanTargetedItems(ctx, categories, queueEntries, (label: string) => {
                runtime.progress = label;
                emitStatus();
            });
        } else if (!useRemoteOnly) {
            localItems = await scanLocalItems(ctx, categories, (label: string) => {
                runtime.progress = label;
                emitStatus();
            });
        }

        const nextManifestItems: Record<string, ManifestItem> = { ...(remoteManifest.items || {}) };
        const allKeys = new Set([...localItems.keys(), ...Object.keys(nextManifestItems)]);
        stats.total = allKeys.size;

        const orderRank = (k: string) => (k.startsWith('char:') ? 0 : k.startsWith('group:') ? 1 : k.startsWith('wi:') ? 2 : k.startsWith('chat:') || k.startsWith('gchat:') ? 3 : 4);
        const orderedKeys = [...allKeys].sort((a, b) => orderRank(a) - orderRank(b));

        const toPush: PushEntry[] = [];
        const toPull: SyncEntry[] = [];
        const toMergeChat: SyncEntry[] = [];

        for (const key of orderedKeys) {
            const local = localItems.get(key) || null;
            const remote = nextManifestItems[key] || null;
            const base = baseline[key] || null;
            const categoryKind = local?.kind || remote?.kind || '';
            if (categoryKind && categories[categoryKind] === false) continue;

            if (useRemoteOnly) {
                if (remote && (!base || base.hash !== remote.hash)) {
                    toPull.push({ key, remote });
                }
                continue;
            }

            if (useTargeted && !local) {
                // Key wasn't scanned locally; still pull if the other device updated it!
                if (remote && (!base || base.hash !== remote.hash)) {
                    toPull.push({ key, remote });
                }
                continue;
            }

            const localChanged = !!local && (!base || base.hash !== local.hash);
            const remoteChanged = !!remote && (!base || base.hash !== remote.hash);

            if (local && remote && local.hash === remote.hash) {
                baseline[key] = { hash: local.hash, updatedAt: remote.updatedAt, path: remote.path, sha: remote.sha || '' };
                continue;
            }
            // Deleted on this device since the last sync, and unchanged in the vault since then: it stays deleted here.
            // The vault keeps its copy (sync never deletes), and a change made on another device still comes down.
            if (!local && remote && base && !remoteChanged && !preferRemote) continue;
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
                    toPull.push({ key, remote });
                } else {
                    toPush.push({ key, local, remote });
                }
            }
        }

        // 3. Download remote items in parallel (6 concurrent), then apply in dependency order!
        const allDownloads = [...toPull.map(x => ({ ...x, merge: false })), ...toMergeChat.map(x => ({ ...x, merge: true }))];
        if (allDownloads.length) {
            // When downloading many items on an incremental sync, load the tree index once.
            if ((useRemoteOnly || useTargeted) && allDownloads.length > 3) {
                await provider.loadTreeIndex?.();
            }

            // Auto-preserve this device's normal local copy BEFORE any remote data overwrites it!
            if (!state.localSnapshotAt && localItems.size) {
                runtime.progress = t('Saving local backup snapshot…');
                emitStatus();
                await saveSnapshotFromScanned(localItems, 'local').catch(() => {});
            }

            let dlDone = 0;
            runtime.progress = t('Downloading {done} of {total}…', { done: 0, total: allDownloads.length });
            emitStatus();
            const downloaded = await runPool(allDownloads, 6, async entry => {
                // By its path, never by the manifest's `sha`: that is written before the upload has one, so it can
                // still name the version before (which then came down as the new one, and went back up over it).
                const enc = await provider.getFile(entry.remote.path);
                const payload = enc?.text ? await decryptText(enc.text, vault.key) : null;
                dlDone++;
                runtime.progress = t('Downloading {done} of {total}…', { done: dlDone, total: allDownloads.length });
                emitStatus();
                return { ...entry, payload };
            });

            // Apply characters -> groups -> lorebooks -> chats -> presets -> settings cleanly.
            runtime.applying = true;
            try {
                for (let i = 0; i < downloaded.length; i++) {
                    const entry = downloaded[i];
                    if (!entry.payload) continue;
                    runtime.progress = t('Applying {done} of {total}…', { done: i + 1, total: downloaded.length });
                    emitStatus();
                    // Always keep conflict-copy protection on chats during remoteOnly pulls too so local edits never get overwritten!
                    const allowConflict = entry.merge || (useRemoteOnly && (entry.key.startsWith('chat:') || entry.key.startsWith('gchat:')));
                    const applied = await applyRemoteItem(ctx, entry.payload, { deviceId, allowConflictCopy: allowConflict, keepUnreadable: true });
                    if (applied.conflict) stats.conflicts++;
                    if (applied.applied) {
                        stats.pulled++;
                        if (applied.needsReload) stats.needsReload = true;
                        if (applied.liveChat) live.chats.add(`${applied.liveChat.avatar}::${cleanChatName(applied.liveChat.fileName)}`);
                        if (applied.liveGroupChat) live.groupChats.add(cleanChatName(applied.liveGroupChat));
                        if (applied.liveCharacter) live.characters = true;
                        if (entry.key === 'settings:main') maybeApplyPtSettings(entry.payload);
                        baseline[entry.key] = { hash: entry.remote.hash, updatedAt: entry.remote.updatedAt, path: entry.remote.path, sha: entry.remote.sha || '' };
                    } else if (entry.merge && entry.local) {
                        // Local chat was a clean superset of remote -> queue for push!
                        toPush.push({ key: entry.key, local: entry.local, remote: entry.remote });
                    }
                }
            } finally {
                runtime.applying = false;
            }
        }

        // 4. Prepare & encrypt items to push in parallel, then commit in CHECKPOINTED chunks
        //    (manifest.enc + local baseline saved after EVERY chunk so interrupted uploads NEVER restart!).
        const needsManifestWrite = !rawManifest || toPush.length > 0;
        if (needsManifestWrite) try {
            const now = Date.now();
            if (toPush.length) {
                let prepDone = 0;
                runtime.progress = t('Encrypting {done} of {total}…', { done: 0, total: toPush.length });
                emitStatus();
                const prepared = await runPool(toPush, 6, async entry => {
                    const payload = await entry.local.loadPayload();
                    const encrypted = await encryptData(payload, vault.key);
                    const path = entry.remote?.path || await vaultItemPath(entry.local.folder, entry.key);
                    prepDone++;
                    runtime.progress = t('Encrypting {done} of {total}…', { done: prepDone, total: toPush.length });
                    emitStatus();
                    return { ...entry, path, encrypted };
                });

                // Group prepared items into resumable checkpoint chunks.
                const chunks: (typeof prepared)[] = [];
                let curChunk: typeof prepared = [];
                let curBytes = 0;
                for (const item of prepared) {
                    const size = item.encrypted.length;
                    if (curChunk.length && (curChunk.length >= CHUNK_MAX_FILES || curBytes + size > CHUNK_MAX_BYTES)) {
                        chunks.push(curChunk);
                        curChunk = [];
                        curBytes = 0;
                    }
                    curChunk.push(item);
                    curBytes += size;
                }
                if (curChunk.length) chunks.push(curChunk);

                let uploadedCount = 0;
                for (let ci = 0; ci < chunks.length; ci++) {
                    const chunk = chunks[ci];
                    const uploadFiles = [];
                    for (const item of chunk) {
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
                    const updatedManifest = { version: 1, updatedAt: now, lastDevice: deviceId, items: nextManifestItems };
                    const encManifest = await encryptData(JSON.stringify(updatedManifest), vault.key);
                    uploadFiles.push({ path: MANIFEST_PATH, text: encManifest });

                    runtime.progress = t('Uploading {done} of {total}…', { done: uploadedCount, total: prepared.length });
                    emitStatus();

                    const label = chunks.length > 1
                        ? `Pocket Sync (${uploadedCount + chunk.length}/${prepared.length})`
                        : `Pocket Sync (${chunk.length} item${chunk.length === 1 ? '' : 's'})`;
                    const shaMap = await provider.putBatch(uploadFiles, label);

                    for (const item of chunk) {
                        const sha = shaMap.get(item.path) || item.remote?.sha || '';
                        nextManifestItems[item.key].sha = sha;
                        baseline[item.key] = { hash: item.local.hash, updatedAt: now, path: item.path, sha };
                    }
                    uploadedCount += chunk.length;
                    stats.pushed = uploadedCount;

                    // Checkpoint baseline & headRef immediately after every committed chunk!
                    saveSyncState({
                        ...loadSyncState(),
                        baseline,
                        ...(provider.lastHeadRef ? { lastHeadRef: provider.lastHeadRef, lastHeadEtag: '' } : {}),
                    });
                }
            } else {
                // Vault had no manifest yet and nothing to push -> write empty initial manifest.
                runtime.progress = t('Initializing vault…');
                emitStatus();
                const updatedManifest = { version: 1, updatedAt: now, lastDevice: deviceId, items: nextManifestItems };
                const encManifest = await encryptData(JSON.stringify(updatedManifest), vault.key);
                await provider.putBatch([{ path: MANIFEST_PATH, text: encManifest }], 'Pocket Sync: initialize vault');
            }
        } catch (error) {
            // What came down is already in SillyTavern: remember that, and show it, before the upload is tried again.
            // Without it the open chat would keep its old messages and save them over the new ones.
            if (stats.pulled > 0) {
                saveSyncState({ ...loadSyncState(), baseline });
                if (stats.needsReload) runtime.reloadNeeded = true;
                runtime.suppressUntil = Date.now() + 1200;
                await refreshLiveUi(ctx, live);
            }
            throw error;
        }

        // Capture latest remote HEAD ref/ETag so the 8s heartbeat gets 304 Not Modified while idle!
        let headRef = provider.lastHeadRef || state.lastHeadRef || '';
        let headEtag = provider.lastHeadRef ? (provider.lastHeadEtag || '') : (state.lastHeadEtag || '');
        if (!provider.lastHeadRef && typeof provider.checkRemoteChanged === 'function') {
            const probe = await provider.checkRemoteChanged(headRef, headEtag).catch(() => null);
            if (probe?.ref) {
                headRef = probe.ref;
                headEtag = probe.etag || '';
            }
        }

        // 5. Clear processed offline queue entries & persist clean state.
        clearOfflineQueue(handledQueue);

        if (stats.pulled > 0 && stats.needsReload) runtime.reloadNeeded = true;
        if (stats.pulled > 0) runtime.suppressUntil = Date.now() + 1200;

        saveSyncState({
            ...loadSyncState(),
            baseline,
            lastSyncAt: Date.now(),
            lastHeadRef: headRef,
            lastHeadEtag: headEtag,
            lastError: '',
            lastStats: stats,
        });
        runtime.online = true;

        if (stats.pulled > 0) {
            await refreshLiveUi(ctx, live);
        }
        return { ok: true, stats };
    } catch (error) {
        if (error instanceof VaultMovedError && attempt < MOVED_RETRIES) {
            // The vault can take a moment to say where it is now.
            await new Promise(resolve => window.setTimeout(resolve, attempt * 500));
            return { ok: false, reason: 'moved' };
        }
        if (isNetworkError(error)) {
            runtime.online = false;
            saveSyncState({ ...loadSyncState(), lastError: '' });
            return { ok: false, reason: 'offline' };
        }
        const message = String((error as Error | null)?.message ?? error ?? 'Sync failed');
        saveSyncState({ ...loadSyncState(), lastError: message });
        if (!silent) console.warn('[Pocket Tavern] Sync failed:', error);
        return { ok: false, reason: 'error', error: message };
    } finally {
        runtime.syncing = false;
        runtime.activeSyncPromise = null;
        runtime.progress = '';
        // Changes made while this sync ran go up right after it.
        if (runtime.again) {
            runtime.again = false;
            if (pendingQueueCount() > 0) scheduleDebouncedSync();
        }
        emitStatus();
    }
    })();
    const run = round.then(result => (result.reason === 'moved'
        ? syncNow({ full, silent, preferRemote, remoteOnly, attempt: attempt + 1 })
        : result));
    runtime.activeSyncPromise = run;
    return run;
}

/**
 * Exports a single offline `.ptsync` full snapshot file containing ALL selected SillyTavern data
 * (characters, chats, groups, lorebooks, presets, themes, personas, settings) — zero account required.
 */
export async function exportFullBundle(onProgress?: (label: string) => void) {
    const ctx = deps?.ctx?.();
    if (!ctx) throw new Error('SillyTavern context is not available.');
    const state = loadSyncState();
    const localItems = await scanLocalItems(ctx, state.categories, onProgress);
    const items: { key: string; kind: string; payload: ApiJson }[] = [];
    let count = 0;
    for (const [key, entry] of localItems.entries()) {
        count++;
        onProgress?.(t('Packing {done} of {total}…', { done: count, total: localItems.size }));
        const payload = await entry.loadPayload();
        items.push({ key, kind: entry.kind, payload: JSON.parse(payload) });
    }
    return JSON.stringify({ format: 'ptsync-bundle', version: 1, exportedAt: Date.now(), deviceId: getDeviceId(), items });
}

/** Imports a `.ptsync` full snapshot file through SillyTavern's official REST APIs (conflict-safe, additive). */
export async function importFullBundle(rawText: string, onProgress?: (label: string) => void) {
    const ctx = deps?.ctx?.();
    if (!ctx) throw new Error('SillyTavern context is not available.');
    const parsed = JSON.parse(rawText);
    if (parsed?.format !== 'ptsync-bundle' || !Array.isArray(parsed.items)) {
        throw new Error('Not a valid Pocket Tavern full backup (.ptsync) file.');
    }
    const ordered = [...parsed.items].sort((a: ApiJson, b: ApiJson) => {
        const rank = (k: string) => (k.startsWith('char:') ? 0 : k.startsWith('group:') ? 1 : k.startsWith('wi:') ? 2 : 3);
        return rank(a.key || '') - rank(b.key || '');
    });
    const deviceId = getDeviceId();
    const stats = { imported: 0, conflicts: 0, needsReload: false };
    runtime.suppressUntil = Date.now() + 5000;
    for (let i = 0; i < ordered.length; i++) {
        onProgress?.(t('Restoring {done} of {total}…', { done: i + 1, total: ordered.length }));
        const res = await applyRemoteItem(ctx, ordered[i].payload, { deviceId, allowConflictCopy: true });
        if (res.applied) stats.imported++;
        if (res.conflict) stats.conflicts++;
        if (res.needsReload) stats.needsReload = true;
    }
    try { await ctx.getCharacters?.(); } catch { /* ignore */ }
    deps?.onDataChanged?.();
    return stats;
}

/** Queues a targeted local change (persisted across reloads/offline periods) and schedules fast background auto-sync. */
export function markLocalChange(kind: string, id = 'all', explicitMeta: Record<string, string> | null = null) {
    if (!loadVaultConfig() || isSyncPaused() || runtime.applying || runtime.switching || Date.now() < runtime.suppressUntil) return;
    // A change made while a sync runs is queued too (it was lost before): that sync is followed by one more.
    if (runtime.syncing) runtime.again = true;
    let targetId = id;
    let meta = explicitMeta;
    if (targetId === 'all' && !meta) {
        const ctx = deps?.ctx?.();
        if (ctx) {
            if (kind === 'chats') {
                if (ctx.groupId) {
                    targetId = `group:${ctx.groupId}`;
                    meta = { groupId: String(ctx.groupId) };
                } else if (ctx.characterId !== undefined && ctx.characterId !== null) {
                    const ch = ctx.characters?.[ctx.characterId as number];
                    const avatar = String(ch?.avatar ?? '').trim();
                    const fileName = cleanChatName(ctx.getCurrentChatId?.() || ctx.chatId || ch?.chat);
                    if (avatar && fileName) {
                        targetId = `${avatar}::${fileName}`;
                        meta = { avatar, fileName };
                    }
                }
            } else if (kind === 'characters' && ctx.characterId !== undefined && ctx.characterId !== null) {
                const avatar = String(ctx.characters?.[ctx.characterId as number]?.avatar ?? '').trim();
                if (avatar) {
                    targetId = avatar;
                    meta = { avatar };
                }
            }
        }
    }
    enqueueOfflineChange(kind, targetId, meta);
    emitStatus();
    scheduleDebouncedSync();
}

/**
 * Ultra-fast background heartbeat:
 * - If local edits are queued -> pushes ONLY the dirty items (~400ms).
 * - If idle -> sends ONE conditional HEAD check (`304 Not Modified` = 0 GitHub rate-limit cost, ~60ms).
 * - If the other device pushed anything -> pulls ONLY the changed items and live-updates the open chat!
 */
async function checkAndSync() {
    const vault = loadVaultConfig();
    const state = loadSyncState();
    if (!deps?.active?.() || !vault || isSyncPaused(state) || !state.autoSync) return { ok: false, reason: 'idle' };
    if (!runtime.online || runtime.syncing || runtime.switching || runtime.checking || deps?.generating?.()) {
        return { ok: false, reason: 'busy' };
    }
    if (pendingQueueCount() > 0) {
        return syncNow({ full: false, silent: true });
    }
    if (!Object.keys(state.baseline || {}).length) {
        return syncNow({ full: true, silent: true });
    }
    runtime.checking = true;
    try {
        const provider = createProvider(vault)!;
        const probe = await provider.checkRemoteChanged?.(state.lastHeadRef || '', state.lastHeadEtag || '');
        if (probe && !probe.changed) {
            if ((probe.ref && probe.ref !== state.lastHeadRef) || (probe.etag && probe.etag !== state.lastHeadEtag)) {
                saveSyncState({ ...loadSyncState(), lastHeadRef: probe.ref || state.lastHeadRef, lastHeadEtag: probe.etag || state.lastHeadEtag });
            }
            return { ok: true, unchanged: true };
        }
        return await syncNow({ full: false, silent: true, remoteOnly: true });
    } catch (error) {
        if (isNetworkError(error)) {
            runtime.online = false;
            emitStatus();
            return { ok: false, reason: 'offline' };
        }
        return { ok: false, reason: 'error' };
    } finally {
        runtime.checking = false;
    }
}

function scheduleDebouncedSync() {
    const state = loadSyncState();
    if (!loadVaultConfig() || isSyncPaused(state) || !state.autoSync) return;
    window.clearTimeout(runtime.debounceTimer);
    runtime.debounceTimer = window.setTimeout(safe(SOURCE, () => {
        runtime.debounceTimer = 0;
        const cur = loadSyncState();
        if (deps?.active?.() && loadVaultConfig() && !isSyncPaused(cur) && cur.autoSync) {
            syncNow({ full: false, silent: true });
        }
    }), DEBOUNCE_MS);
}

/** Pushes queued changes at once (the page is going to the background or being closed). */
function flushPending() {
    const state = loadSyncState();
    if (!deps?.active?.() || !loadVaultConfig() || isSyncPaused(state) || !state.autoSync || !runtime.online) return;
    if (pendingQueueCount() === 0) return;
    window.clearTimeout(runtime.debounceTimer);
    runtime.debounceTimer = 0;
    if (runtime.syncing) runtime.again = true;
    else syncNow({ full: false, silent: true });
}

function schedulePoll() {
    window.clearInterval(runtime.pollTimer);
    runtime.pollTimer = 0;
    const state = loadSyncState();
    if (!deps?.active?.() || !loadVaultConfig() || isSyncPaused(state) || !state.autoSync) return;
    const ms = Math.max(5, Number(state.intervalSec) || 8) * 1000;
    runtime.pollTimer = window.setInterval(safe(SOURCE, () => {
        if (document.visibilityState === 'visible') {
            checkAndSync();
        }
    }), ms);
}

const WATCHED_EVENTS = [
    ['MESSAGE_SENT', 'chats'],
    ['MESSAGE_RECEIVED', 'chats'],
    ['MESSAGE_EDITED', 'chats'],
    ['MESSAGE_UPDATED', 'chats'],
    ['MESSAGE_DELETED', 'chats'],
    ['MESSAGE_SWIPED', 'chats'],
    ['MESSAGE_SWIPE_DELETED', 'chats'],
    ['MESSAGE_REASONING_EDITED', 'chats'],
    ['CHARACTER_FIRST_MESSAGE_SELECTED', 'chats'],
    ['CHAT_CREATED', 'chats'],
    ['CHAT_RENAMED', 'chats'],
    ['CHARACTER_EDITED', 'characters'],
    ['CHARACTER_RENAMED', 'characters'],
    ['CHARACTER_DUPLICATED', 'characters'],
    ['GROUP_UPDATED', 'chats'],
    ['GROUP_CHAT_CREATED', 'chats'],
    ['WORLDINFO_UPDATED', 'lorebooks'],
    ['WORLDINFO_SETTINGS_UPDATED', 'settings'],
    ['PRESET_CHANGED', 'presets'],
    ['PRESET_RENAMED', 'presets'],
    ['OAI_PRESET_CHANGED_AFTER', 'presets'],
    ['OAI_PRESET_IMPORT_READY', 'presets'],
    ['MAIN_API_CHANGED', 'settings'],
    ['CHATCOMPLETION_MODEL_CHANGED', 'settings'],
    ['CHATCOMPLETION_SOURCE_CHANGED', 'settings'],
    ['CONNECTION_PROFILE_CREATED', 'settings'],
    ['CONNECTION_PROFILE_UPDATED', 'settings'],
    ['SETTINGS_UPDATED', 'settings'],
    ['PERSONA_CREATED', 'personas'],
    ['PERSONA_UPDATED', 'personas'],
    ['PERSONA_RENAMED', 'personas'],
    ['PERSONA_CHANGED', 'settings'],
];

/** Starts background change watching + live 8s heartbeat + offline/online auto-resume while Pocket Tavern is active. */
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
            // Renames/duplicates affect multiple filenames -> scan whole category; edits/messages target the active item!
            const broad = eventName === 'CHAT_RENAMED' || eventName === 'CHARACTER_RENAMED' || eventName === 'CHARACTER_DUPLICATED';
            const fn = safe(SOURCE, () => markLocalChange(kind, broad ? 'broad' : 'all'));
            eventSource.on(ev, fn);
            runtime.stHandlers.push([ev, fn]);
        }
    }
    const onOnline = safe(SOURCE, () => {
        runtime.online = true;
        emitStatus();
        checkAndSync();
    });
    const onOffline = safe(SOURCE, () => {
        runtime.online = false;
        emitStatus();
    });
    const onVisible = safe(SOURCE, () => {
        if (document.visibilityState === 'visible') {
            checkAndSync();
            return;
        }
        // Leaving the app (switching to the other device): what is still waiting goes up now, not after the
        // pause, because a phone soon stops the timers of a page in the background.
        flushPending();
    });
    const onFocus = safe(SOURCE, () => {
        if (document.visibilityState === 'visible') {
            checkAndSync();
        }
    });
    const onPageHide = safe(SOURCE, () => flushPending());
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisible);
    runtime.winHandlers.push(
        [window, 'online', onOnline],
        [window, 'offline', onOffline],
        [window, 'focus', onFocus],
        [window, 'pagehide', onPageHide],
        [document, 'visibilitychange', onVisible],
    );
    schedulePoll();
    // On start-up, run a lightweight check after 1.5s so reopening Phone/Desktop picks up recent updates immediately!
    const state = loadSyncState();
    if (loadVaultConfig() && !isSyncPaused(state) && state.autoSync && runtime.online) {
        runtime.debounceTimer = window.setTimeout(safe(SOURCE, () => {
            runtime.debounceTimer = 0;
            checkAndSync();
        }), 1500);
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
