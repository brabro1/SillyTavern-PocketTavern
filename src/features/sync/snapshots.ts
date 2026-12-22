// Fast, gzip-compressed per-device snapshot store in IndexedDB for Pocket Sync.
// Keeps two independent slots per device:
// - 'local':  this device's normal local copy (auto-captured before first sync pull, updated when leaving local mode).
// - 'synced': this device's synced copy (saved whenever switching to local mode so offline/pending synced work is never lost).
// Never touches SillyTavern files directly and falls back cleanly to memory if IndexedDB is unavailable.

const DB_NAME = 'pt_sync_snapshots';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** In-memory fallback when IndexedDB is unavailable (e.g. restricted private contexts). */
/** One item of a snapshot: what a sync would upload for it. */
export type SnapshotItem = { key: string; kind: string; hash: string; payload: string; [key: string]: unknown };

/** A saved snapshot as IndexedDB keeps it. */
type SnapshotRecord = { slot: string; savedAt: number; count: number; compressed: boolean; data: Uint8Array<ArrayBuffer> };

const memoryFallback = new Map<string, SnapshotRecord>();

function hasGzip() {
    return typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
}

async function gzipBytes(bytes: Uint8Array<ArrayBuffer>) {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

async function gunzipBytes(bytes: Uint8Array<ArrayBuffer>) {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}

function openDb() {
    return new Promise<IDBDatabase>((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB unavailable'));
            return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
}

async function idbPut(record: SnapshotRecord) {
    try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            tx.objectStore(STORE_NAME).put(record);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
        });
        db.close();
    } catch {
        memoryFallback.set(record.slot, record);
    }
}

async function idbGet(slot: string) {
    try {
        const db = await openDb();
        const record = await new Promise<SnapshotRecord | null>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const req = tx.objectStore(STORE_NAME).get(slot);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
        });
        db.close();
        return record || memoryFallback.get(slot) || null;
    } catch {
        return memoryFallback.get(slot) || null;
    }
}

/**
 * Compresses and saves a snapshot `{ items: Array<{ key, kind, hash, payload }> }` under `'local'` or `'synced'`.
 * Returns `{ savedAt, count }`.
 */
export async function saveDeviceSnapshot(slot: string, items: SnapshotItem[]) {
    const savedAt = Date.now();
    const json = JSON.stringify({ version: 1, savedAt, items });
    const raw = encoder.encode(json);
    let data: Uint8Array<ArrayBuffer> = raw;
    let compressed = false;
    if (hasGzip() && raw.length > 512) {
        try {
            data = await gzipBytes(raw);
            compressed = true;
        } catch {
            data = raw;
            compressed = false;
        }
    }
    const record = { slot, savedAt, count: items.length, compressed, data };
    await idbPut(record);
    return { savedAt, count: items.length };
}

/**
 * Loads and decompresses a saved snapshot slot (`'local'` or `'synced'`), or returns `null` if none exists.
 */
export async function loadDeviceSnapshot(slot: string) {
    const record = await idbGet(slot);
    if (!record?.data) return null;
    try {
        const bytes = record.data instanceof Uint8Array ? record.data : new Uint8Array(record.data);
        const plainBytes = record.compressed ? await gunzipBytes(bytes) : bytes;
        const parsed = JSON.parse(decoder.decode(plainBytes));
        if (!Array.isArray(parsed?.items)) return null;
        return {
            slot,
            savedAt: Number(record.savedAt || parsed.savedAt || 0),
            count: parsed.items.length,
            items: parsed.items,
        };
    } catch {
        return null;
    }
}
