// End-to-end encryption, gzip compression & hashing for Pocket Sync (Web Crypto API — zero dependencies).
// Every synced payload (chats, characters, lorebooks, presets, personas, settings) is gzip-compressed
// and encrypted locally with AES-256-GCM before leaving the device, so cloud hosts only ever see ciphertext.
import type { VaultConfig } from './types.ts';

const PAIRING_PREFIX = 'PTSYNC1:';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** True when Web Crypto SubtleCrypto is available (localhost, 127.0.0.1, or HTTPS). */
export function hasWebCrypto() {
    return typeof globalThis.crypto?.subtle?.encrypt === 'function';
}

/** Converts a Uint8Array to base64 safely in chunks (handles multi-MB PNGs without call-stack overflow). */
export function bytesToBase64(bytes: Uint8Array | ArrayBuffer | number[]) {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < view.length; i += chunk) {
        binary += String.fromCharCode.apply(null, view.subarray(i, i + chunk) as unknown as number[]);
    }
    return btoa(binary);
}

/** Converts base64 (standard or base64url) to Uint8Array. */
export function base64ToBytes(b64: string) {
    const normalized = String(b64 ?? '').replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
}

export function bytesToBase64Url(bytes: Uint8Array) {
    return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function gzipCompress(bytes: Uint8Array<ArrayBuffer>) {
    if (typeof CompressionStream !== 'function') return null;
    try {
        const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
        const buf = await new Response(stream).arrayBuffer();
        return new Uint8Array(buf);
    } catch {
        return null;
    }
}

async function gzipDecompress(bytes: Uint8Array<ArrayBuffer>) {
    if (typeof DecompressionStream !== 'function') {
        throw new Error('This browser cannot decompress gzip sync payloads.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
}

/** Generates a random 256-bit AES sync key as base64url (43 chars). */
export function generateSyncKey() {
    const raw = new Uint8Array(32);
    globalThis.crypto.getRandomValues(raw);
    return bytesToBase64Url(raw);
}

/** Derives a deterministic 256-bit AES key from a user passphrase (for WebDAV / custom vaults). */
export async function deriveKeyFromPassphrase(passphrase: string, salt = 'pocket-tavern-sync-v1') {
    if (!hasWebCrypto()) throw new Error('Encryption requires localhost, 127.0.0.1, or HTTPS.');
    const base = await globalThis.crypto.subtle.importKey('raw', encoder.encode(String(passphrase)), 'PBKDF2', false, ['deriveBits']);
    const bits = await globalThis.crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: encoder.encode(salt), iterations: 120000, hash: 'SHA-256' },
        base,
        256,
    );
    return bytesToBase64Url(new Uint8Array(bits));
}

async function importAesKey(keyB64: string) {
    if (!hasWebCrypto()) throw new Error('Encryption requires localhost, 127.0.0.1, or HTTPS.');
    const raw = base64ToBytes(keyB64);
    if (raw.length !== 32) throw new Error('Invalid sync key length.');
    return globalThis.crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

/**
 * Compresses (gzip when worthwhile) and encrypts a UTF-8 string or Uint8Array with AES-256-GCM.
 * Returns a JSON string envelope `{ v: 1, alg: 'A256GCM', z?: 'gzip', iv, ct }` ready for upload.
 */
export async function encryptData(input: string | Uint8Array<ArrayBuffer>, keyB64: string) {
    const key = await importAesKey(keyB64);
    let plain: Uint8Array<ArrayBuffer> = typeof input === 'string' ? encoder.encode(input) : (input instanceof Uint8Array ? input : new Uint8Array(input));
    let compressed = false;
    if (plain.length > 512) {
        const gz = await gzipCompress(plain);
        if (gz && gz.length < plain.length) {
            plain = gz;
            compressed = true;
        }
    }
    const iv = new Uint8Array(12);
    globalThis.crypto.getRandomValues(iv);
    const cipher = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
    const envelope: { v: number; alg: string; z?: string; iv: string; ct: string } = {
        v: 1,
        alg: 'A256GCM',
        iv: bytesToBase64Url(iv),
        ct: bytesToBase64(new Uint8Array(cipher)),
    };
    if (compressed) envelope.z = 'gzip';
    return JSON.stringify(envelope);
}

/** Decrypts (and gunzips if compressed) an envelope JSON string back to Uint8Array. */
export async function decryptBytes(envelopeJson: string, keyB64: string) {
    const key = await importAesKey(keyB64);
    const env = typeof envelopeJson === 'string' ? JSON.parse(envelopeJson) : envelopeJson;
    if (!env || env.v !== 1 || !env.iv || !env.ct) throw new Error('Invalid encrypted vault payload.');
    const iv = base64ToBytes(env.iv);
    const ct = base64ToBytes(env.ct);
    const plain = new Uint8Array(await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
    return env.z === 'gzip' ? gzipDecompress(plain) : plain;
}

/** Decrypts an envelope JSON string back to a UTF-8 string. */
export async function decryptText(envelopeJson: string, keyB64: string) {
    return decoder.decode(await decryptBytes(envelopeJson, keyB64));
}

/**
 * Computes a short hex content hash (SHA-256 via SubtleCrypto, or FNV-1a 64-bit fallback on non-secure origins).
 */
export async function contentHash(input: string | Uint8Array<ArrayBuffer> | ArrayBuffer) {
    const bytes = typeof input === 'string' ? encoder.encode(input) : (input instanceof Uint8Array ? input : new Uint8Array(input));
    if (hasWebCrypto()) {
        const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
        return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < bytes.length; i++) {
        h1 = Math.imul(h1 ^ bytes[i], 0x01000193);
        h2 = Math.imul(h2 ^ bytes[i], 0x85ebca6b);
    }
    return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/** Stable safe filename hash for vault paths (avoids unicode/slash issues across GitHub & WebDAV). */
export async function vaultItemPath(folder: string, key: string) {
    const hash = await contentHash(key);
    return `items/${folder}/${hash.slice(0, 24)}.enc`;
}

/** Encodes vault connection details + AES key into a single copy-paste Pairing Code (`PTSYNC1:...`). */
export function encodePairingCode(vault: VaultConfig) {
    const payload = vault.type === 'webdav'
        ? { t: 'webdav', u: vault.url, n: vault.username || '', p: vault.password || '', k: vault.key }
        : { t: 'github', tok: vault.token, o: vault.owner, r: vault.repo, b: vault.branch || 'main', k: vault.key };
    return PAIRING_PREFIX + bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
}

/** Decodes a `PTSYNC1:...` Pairing Code back into a validated vault config object. */
export function decodePairingCode(raw: string): VaultConfig {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed.startsWith(PAIRING_PREFIX)) throw new Error('Pairing code must start with PTSYNC1:');
    const parsed = JSON.parse(decoder.decode(base64ToBytes(trimmed.slice(PAIRING_PREFIX.length))));
    if (!parsed?.k || base64ToBytes(parsed.k).length !== 32) throw new Error('Pairing code has an invalid encryption key.');
    if (parsed.t === 'github') {
        if (!parsed.tok || !parsed.o || !parsed.r) throw new Error('Incomplete GitHub pairing code.');
        return { type: 'github', token: parsed.tok, owner: parsed.o, repo: parsed.r, branch: parsed.b || 'main', key: parsed.k };
    }
    if (parsed.t === 'webdav') {
        if (!parsed.u) throw new Error('Incomplete WebDAV pairing code.');
        return { type: 'webdav', url: parsed.u, username: parsed.n || '', password: parsed.p || '', key: parsed.k };
    }
    throw new Error('Unsupported sync vault type in pairing code.');
}
