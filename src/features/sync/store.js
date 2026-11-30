// Persistent per-device state & offline change queue for Pocket Sync.
// Vault credentials live ONLY in this device's localStorage (never written to SillyTavern's settings.json).
// Queued offline edits persist across page reloads, offline sessions, and Termux restarts.

const VAULT_KEY = 'pt_sync_vault';
const STATE_KEY = 'pt_sync_state';
const QUEUE_KEY = 'pt_sync_queue';
const DEVICE_KEY = 'pt_sync_device';

export const DEFAULT_CATEGORIES = Object.freeze({
    chats: true,
    characters: true,
    lorebooks: true,
    presets: true,
    personas: true,
    settings: true,
    backgrounds: false,
});

export const DEFAULT_SYNC_STATE = Object.freeze({
    autoSync: true,
    /** 'sync' = live vault copy active; 'local' = this device's normal local copy active (sync paused, vault untouched). */
    mode: 'sync',
    localSnapshotAt: 0,
    syncSnapshotAt: 0,
    intervalSec: 120,
    categories: { ...DEFAULT_CATEGORIES },
    lastSyncAt: 0,
    lastError: '',
    lastStats: null,
    /** Map of itemKey -> { hash, updatedAt, path, sha } from the last completed sync. */
    baseline: {},
});

function readJson(key, fallback) {
    try {
        const raw = globalThis.localStorage?.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch {
        return fallback;
    }
}

function writeJson(key, value) {
    try {
        if (value === null || value === undefined) globalThis.localStorage?.removeItem(key);
        else globalThis.localStorage?.setItem(key, JSON.stringify(value));
    } catch {
        // Storage unavailable or full; keep operating in memory.
    }
}

/** Stable random ID for this device (used in manifest metadata and conflict copies). */
export function getDeviceId() {
    try {
        let id = globalThis.localStorage?.getItem(DEVICE_KEY);
        if (!id) {
            const bytes = new Uint8Array(6);
            globalThis.crypto?.getRandomValues?.(bytes);
            const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('') || String(Date.now());
            const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent || '');
            id = `${mobile ? 'phone' : 'desktop'}-${hex}`;
            globalThis.localStorage?.setItem(DEVICE_KEY, id);
        }
        return id;
    } catch {
        return 'device';
    }
}

/** Returns the saved vault config (`{ type, key, ... }`) or `null` when disconnected. */
export function loadVaultConfig() {
    const cfg = readJson(VAULT_KEY, null);
    return cfg?.type && cfg?.key ? cfg : null;
}

export function saveVaultConfig(config) {
    writeJson(VAULT_KEY, config || null);
}

/** Loads sync preferences, last sync info, and baseline hashes. */
export function loadSyncState() {
    const saved = readJson(STATE_KEY, {});
    return {
        ...DEFAULT_SYNC_STATE,
        ...saved,
        categories: { ...DEFAULT_CATEGORIES, ...(saved.categories || {}) },
        baseline: saved.baseline && typeof saved.baseline === 'object' ? saved.baseline : {},
    };
}

export function saveSyncState(state) {
    writeJson(STATE_KEY, state);
}

/** Loads the persistent offline change queue (`Record<string, { key, kind, queuedAt }>`). */
export function loadOfflineQueue() {
    const q = readJson(QUEUE_KEY, {});
    return q && typeof q === 'object' && !Array.isArray(q) ? q : {};
}

export function saveOfflineQueue(queue) {
    writeJson(QUEUE_KEY, queue);
}

export function enqueueOfflineChange(kind, id = 'all') {
    const key = `${kind}:${id}`;
    const queue = loadOfflineQueue();
    queue[key] = { key, kind, id, queuedAt: Date.now() };
    saveOfflineQueue(queue);
    return queue;
}

export function clearOfflineQueue(keys = null) {
    if (!keys) {
        saveOfflineQueue({});
        return {};
    }
    const queue = loadOfflineQueue();
    for (const key of keys) delete queue[key];
    saveOfflineQueue(queue);
    return queue;
}

export function pendingQueueCount() {
    return Object.keys(loadOfflineQueue()).length;
}
