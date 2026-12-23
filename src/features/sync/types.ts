// Pocket Sync's shared types. Only types: nothing here is in the build.

// reason: JSON parsed from SillyTavern's REST endpoints, from the vault, and from files and pairing codes made by
// older Pocket Tavern versions. Its shape belongs to them; the code checks each field at run time (Array.isArray,
// typeof) before it uses it.
export type ApiJson = any;

/** Which kinds of data sync (chats, characters, lorebooks, presets, personas, settings, backgrounds). */
export type SyncCategories = Record<string, boolean>;

/** One local item a sync compares: its key, kind, vault folder, content hash and how to read it. */
export type SyncItem = {
    key: string;
    kind: string;
    folder: string;
    hash: string;
    updatedAt: number;
    loadPayload: () => Promise<string>;
};

/** What the last completed sync saw of one item. */
export type BaselineEntry = { hash: string; updatedAt: number; path: string; sha: string };

/** A change made while offline or while a sync ran, kept until a sync handles it. */
export type QueueEntry = { key: string; kind: string; id: string; meta?: unknown; queuedAt: number };

/** Where the vault is and its key. Kept only in this device's localStorage. */
export type VaultConfig = {
    type: string;
    key: string;
    token?: string;
    owner?: string;
    repo?: string;
    branch?: string;
    url?: string;
    username?: string;
    password?: string;
};

/** What a vault (GitHub or WebDAV) can do. */
export interface VaultProvider {
    /** Where the vault was when this round started, then after each of its own uploads ('' when not known). */
    lastHeadRef?: string;
    /** The mark that lets the next check be answered with "nothing changed", when there is one. */
    lastHeadEtag?: string;
    ensureReady(): Promise<{ owner?: string; repo?: string; branch?: string; created?: boolean; url?: string }>;
    loadTreeIndex(): Promise<unknown>;
    checkRemoteChanged(lastRef?: string, lastEtag?: string): Promise<{ changed: boolean; ref?: string; etag?: string; empty?: boolean }>;
    getFile(filePath: string, knownSha?: string): Promise<{ text: string; sha?: string } | null>;
    putFile(filePath: string, text: string, sha?: string, message?: string): Promise<unknown>;
    putBatch(files: { path: string; text: string }[], message: string, onProgress?: (done: number, total: number) => void): Promise<Map<string, string>>;
}
