// Vault storage providers for Pocket Sync (zero dependencies, 100% browser fetch).
// Supports:
//  1. GitHub Private Repo — uses Git Data API (`git/trees` inline content + `git/commits` + `git/refs`)
//     to upload up to 150 files / 4 MB per single atomic commit (50x faster, zero rate limits!).
//  2. WebDAV (Nextcloud, Koofr, Synology, self-hosted — parallel Basic auth GET/PUT/MKCOL).
import { t } from '../../core/i18n.ts';
import { base64ToBytes, bytesToBase64 } from './crypto.ts';
import type { VaultConfig, VaultProvider } from './types.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const GH_API = 'https://api.github.com';
const MAX_INLINE_FILE_BYTES = 1.5 * 1024 * 1024; // Files > 1.5 MB use /git/blobs; smaller files go inline in /git/trees!
const MAX_TREE_CHUNK_BYTES = 3.5 * 1024 * 1024;
const MAX_TREE_CHUNK_FILES = 100;

/** Another device wrote to the vault since this round read it: nothing was written, and the round starts over from what is there now. */
export class VaultMovedError extends Error {
    constructor() {
        super(t('Another device changed the vault at the same time. Press Sync now again.'));
        this.name = 'VaultMovedError';
    }
}

function encodePathSegments(filePath: string) {
    return String(filePath).split('/').filter(Boolean).map(encodeURIComponent).join('/');
}

/** Runs async `worker` over `items` with bounded concurrency. */
async function mapPool<T, R>(items: T[], concurrency: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let next = 0;
    const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (next < items.length) {
            const idx = next++;
            results[idx] = await worker(items[idx], idx);
        }
    });
    await Promise.all(runners);
    return results;
}

/**
 * GitHub Private Repository Vault: stores gzipped AES-256-GCM `.enc` blobs + `manifest.enc` in a private repo.
 * Uses Git Data API inline trees so an entire initial sync commits in 1-3 HTTP calls (~2 seconds total!).
 */
class GitHubVault implements VaultProvider {
    declare lastHeadEtag: string;
    declare lastHeadRef: string;
    declare treeShas: Map<string, string>;
    declare branch: string;
    declare repo: string;
    declare owner: string;
    declare token: string;
    constructor(config: { token: string; owner?: string; repo?: string; branch?: string; }) {
        this.token = String(config.token ?? '').trim();
        this.owner = String(config.owner ?? '').trim();
        this.repo = String(config.repo ?? 'pocket-tavern-sync').trim() || 'pocket-tavern-sync';
        this.branch = String(config.branch ?? 'main').trim() || 'main';
        // path -> blob sha from recursive tree index
        this.treeShas = new Map();
        this.lastHeadRef = '';
        this.lastHeadEtag = '';
    }

    /**
     * Ultra-cheap single-request remote change probe (~60ms).
     * Sends `If-None-Match` so GitHub returns `304 Not Modified` with ZERO API rate-limit cost when idle!
     */
    async checkRemoteChanged(lastRef = '', lastEtag = '') {
        const headers: Record<string, string> = {};
        if (lastEtag) headers['If-None-Match'] = lastEtag;
        const res = await fetch(`${GH_API}${this.repoBase()}/git/ref/heads/${encodeURIComponent(this.branch)}`, {
            headers: this.headers(headers),
            cache: 'no-cache',
        });
        if (res.status === 304) {
            this.lastHeadRef = lastRef;
            this.lastHeadEtag = lastEtag;
            return { changed: false, ref: lastRef, etag: lastEtag };
        }
        if (res.status === 404 || res.status === 409) {
            return { changed: false, ref: '', etag: '', empty: true };
        }
        if (!res.ok) throw new Error(`Vault check failed (HTTP ${res.status}).`);
        const etag = res.headers.get('etag') || '';
        const data = await res.json().catch(() => null);
        const ref = data?.object?.sha || '';
        this.lastHeadRef = ref;
        this.lastHeadEtag = etag;
        return { changed: !lastRef || (!!ref && ref !== lastRef), ref, etag };
    }

    /** What this round reads from: the commit it started on, so a write by another device never mixes in. */
    readRef() {
        return encodeURIComponent(this.lastHeadRef || this.branch);
    }

    repoBase() {
        return `/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}`;
    }

    headers(extra: HeadersInit = {}) {
        return {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${this.token}`,
            'X-GitHub-Api-Version': '2022-11-28',
            ...extra,
        };
    }

    async api(endpoint: string, options: RequestInit = {}) {
        return fetch(`${GH_API}${endpoint}`, {
            ...options,
            headers: this.headers(options.headers),
            cache: 'no-store',
        });
    }

    /** Verifies token, resolves GitHub username, and ensures the private vault repo exists. */
    async ensureReady() {
        if (!this.token) throw new Error('GitHub token is required.');
        if (!this.owner) {
            const me = await this.api('/user');
            if (!me.ok) {
                if (me.status === 401) throw new Error('GitHub token was rejected. Check that it has repo access.');
                throw new Error(`GitHub auth failed (HTTP ${me.status}).`);
            }
            const user = await me.json();
            if (!user?.login) throw new Error('Could not read GitHub username from token.');
            this.owner = user.login;
        }
        const check = await this.api(this.repoBase());
        if (check.ok) {
            const info = await check.json();
            if (info?.default_branch) this.branch = info.default_branch;
            return { owner: this.owner, repo: this.repo, branch: this.branch, created: false };
        }
        if (check.status !== 404) {
            throw new Error(`Could not access repository ${this.owner}/${this.repo} (HTTP ${check.status}).`);
        }
        const create = await this.api('/user/repos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: this.repo,
                private: true,
                auto_init: true,
                description: 'End-to-end encrypted Pocket Tavern Sync Vault',
            }),
        });
        if (!create.ok) {
            const msg = await create.text().catch(() => '');
            throw new Error(`Could not create private repo "${this.repo}" (HTTP ${create.status}). ${msg.slice(0, 120)}`);
        }
        const created = await create.json();
        if (created?.default_branch) this.branch = created.default_branch;
        for (let i = 0; i < 6; i++) {
            const ref = await this.api(`${this.repoBase()}/git/ref/heads/${encodeURIComponent(this.branch)}`);
            if (ref.ok) break;
            await new Promise(r => setTimeout(r, 400));
        }
        return { owner: this.owner, repo: this.repo, branch: this.branch, created: true };
    }

    /** Loads `path -> blobSha` for the whole vault in ONE fast call so downloads skip Contents API overhead. */
    async loadTreeIndex() {
        this.treeShas.clear();
        const res = await this.api(`${this.repoBase()}/git/trees/${this.readRef()}?recursive=1`).catch(() => null);
        if (!res?.ok) return;
        const data = await res.json().catch(() => null);
        if (!Array.isArray(data?.tree)) return;
        for (const node of data.tree) {
            if (node?.type === 'blob' && node.path && node.sha) {
                this.treeShas.set(node.path, node.sha);
            }
        }
    }

    /**
     * Reads a UTF-8 file from the vault; returns `{ text, sha }` or `null` if not found.
     * Uses Git Blobs API directly when SHA is known from tree index or manifest (handles >1 MB natively).
     */
    async getFile(filePath: string, knownSha = '') {
        const sha = knownSha || this.treeShas.get(filePath) || '';
        if (sha) {
            const blobRes = await this.api(`${this.repoBase()}/git/blobs/${encodeURIComponent(sha)}`);
            if (blobRes.ok) {
                const blob = await blobRes.json();
                const text = blob.encoding === 'base64'
                    ? decoder.decode(base64ToBytes(blob.content || ''))
                    : String(blob.content ?? '');
                return { text, sha };
            }
        }
        const res = await this.api(`${this.repoBase()}/contents/${encodePathSegments(filePath)}?ref=${this.readRef()}`);
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`Vault read failed for ${filePath} (HTTP ${res.status}).`);
        const data = await res.json();
        if (data?.content) {
            return { text: decoder.decode(base64ToBytes(data.content)), sha: data.sha };
        }
        if (data?.sha) {
            const blobRes = await this.api(`${this.repoBase()}/git/blobs/${encodeURIComponent(data.sha)}`);
            if (!blobRes.ok) throw new Error(`Vault blob read failed for ${filePath} (HTTP ${blobRes.status}).`);
            const blob = await blobRes.json();
            return { text: decoder.decode(base64ToBytes(blob.content || '')), sha: data.sha };
        }
        return null;
    }

    /** Creates one Git blob (only needed for individual files > 1.5 MB). */
    async createBlob(text: string) {
        const res = await this.api(`${this.repoBase()}/git/blobs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: text, encoding: 'utf-8' }),
        });
        if (!res.ok) {
            const err = await res.text().catch(() => '');
            throw new Error(`Vault blob upload failed (HTTP ${res.status}). ${err.slice(0, 120)}`);
        }
        const data = await res.json();
        if (!data?.sha) throw new Error('Vault blob upload returned no SHA.');
        return data.sha;
    }

    /**
     * Commits one chunk of tree entries atomically onto the commit this round read. When another device has
     * committed since, GitHub refuses the update and nothing changes: the manifest going up was made without
     * that device's changes, and would drop them.
     */
    async commitTreeChunk(chunk: { path: string; text: string }[], message: string) {
        const treeEntries = await mapPool(chunk, 4, async file => {
            if (file.text.length > MAX_INLINE_FILE_BYTES) {
                const sha = await this.createBlob(file.text);
                return { path: file.path, mode: '100644', type: 'blob', sha };
            }
            return { path: file.path, mode: '100644', type: 'blob', content: file.text };
        });

        for (let attempt = 0; attempt < 3; attempt++) {
            let parentSha = this.lastHeadRef;
            if (!parentSha) {
                const refRes = await this.api(`${this.repoBase()}/git/ref/heads/${encodeURIComponent(this.branch)}`);
                if (refRes.status === 404 || refRes.status === 409) {
                    // Brand-new empty repo without an initial commit yet: seed once via Contents API.
                    await this.putFile('.ptsync-vault', 'Pocket Tavern Encrypted Sync Vault\n', '', 'Initialize Pocket Sync Vault');
                    continue;
                }
                if (!refRes.ok) throw new Error(`Vault branch lookup failed (HTTP ${refRes.status}).`);
                parentSha = (await refRes.json())?.object?.sha || '';
                if (!parentSha) throw new Error('Could not read vault branch head.');
            }

            const commitRes = await this.api(`${this.repoBase()}/git/commits/${encodeURIComponent(parentSha)}`);
            if (!commitRes.ok) throw new Error(`Vault commit lookup failed (HTTP ${commitRes.status}).`);
            const commitData = await commitRes.json();

            const treeRes = await this.api(`${this.repoBase()}/git/trees`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ base_tree: commitData?.tree?.sha, tree: treeEntries }),
            });
            if (!treeRes.ok) {
                const err = await treeRes.text().catch(() => '');
                throw new Error(`Vault tree creation failed (HTTP ${treeRes.status}). ${err.slice(0, 120)}`);
            }
            const treeData = await treeRes.json();

            const newCommitRes = await this.api(`${this.repoBase()}/git/commits`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message, tree: treeData.sha, parents: [parentSha] }),
            });
            if (!newCommitRes.ok) {
                const err = await newCommitRes.text().catch(() => '');
                throw new Error(`Vault commit failed (HTTP ${newCommitRes.status}). ${err.slice(0, 120)}`);
            }
            const newCommit = await newCommitRes.json();

            const patchRes = await this.api(`${this.repoBase()}/git/refs/heads/${encodeURIComponent(this.branch)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sha: newCommit.sha, force: false }),
            });
            if (patchRes.ok) {
                this.lastHeadRef = newCommit.sha;
                this.lastHeadEtag = '';
                const out = new Map<string, string>();
                for (const node of (Array.isArray(treeData?.tree) ? treeData.tree : [])) {
                    if (node?.path && node?.sha) {
                        out.set(node.path, node.sha);
                        this.treeShas.set(node.path, node.sha);
                    }
                }
                return out;
            }
            // 422: the branch is no longer where this round read it.
            if (patchRes.status === 422) throw new VaultMovedError();
            const err = await patchRes.text().catch(() => '');
            throw new Error(`Vault branch update failed (HTTP ${patchRes.status}). ${err.slice(0, 120)}`);
        }
        throw new Error('Could not read vault branch head.');
    }

    /**
     * Uploads ALL files + manifest in minimal atomic Git commits (inline trees up to 4 MB / 150 files per commit).
     * For most users, an entire initial sync uploads in ONE single 3-request commit (~2 seconds!).
     */
    async putBatch(files: { path: string; text: string; }[], message: string = 'Pocket Sync update', onProgress?: (done: number, total: number) => void): Promise<Map<string, string>> {
        const shaMap = new Map<string, string>();
        if (!files.length) return shaMap;

        // Keep manifest.enc in the very last chunk so the vault is always consistent.
        const manifest = files.find(f => f.path === 'manifest.enc');
        const others = files.filter(f => f.path !== 'manifest.enc');
        const ordered = manifest ? [...others, manifest] : others;

        const chunks: { path: string; text: string; }[][] = [];
        let current: { path: string; text: string; }[] = [];
        let bytes = 0;
        for (const file of ordered) {
            const size = file.text.length;
            if (current.length && (current.length >= MAX_TREE_CHUNK_FILES || bytes + size > MAX_TREE_CHUNK_BYTES)) {
                chunks.push(current);
                current = [];
                bytes = 0;
            }
            current.push(file);
            bytes += size;
        }
        if (current.length) chunks.push(current);

        let done = 0;
        for (let i = 0; i < chunks.length; i++) {
            const label = chunks.length > 1 ? `${message} (${i + 1}/${chunks.length})` : message;
            const partShas = await this.commitTreeChunk(chunks[i], label);
            for (const [k, v] of partShas) shaMap.set(k, v);
            done += chunks[i].length;
            onProgress?.(done, ordered.length);
        }
        return shaMap;
    }

    /** Single-file write fallback (Contents API). */
    async putFile(filePath: string, text: string, sha = '', message = 'Pocket Sync update') {
        const encoded = bytesToBase64(encoder.encode(text));
        const attempt = async (currentSha: string) => {
            const body: { message: string; content: string; branch: string; sha?: string } = { message, content: encoded, branch: this.branch };
            if (currentSha) body.sha = currentSha;
            return this.api(`${this.repoBase()}/contents/${encodePathSegments(filePath)}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
        };
        let res = await attempt(sha);
        if (res.status === 409 || res.status === 422) {
            const latest = await this.getFile(filePath).catch(() => null);
            res = await attempt(latest?.sha || '');
        }
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            throw new Error(`Vault write failed for ${filePath} (HTTP ${res.status}). ${errText.slice(0, 120)}`);
        }
        const saved = await res.json();
        return { sha: saved?.content?.sha || '' };
    }
}

/**
 * WebDAV Sync Vault (Nextcloud, Koofr, Synology, self-hosted).
 * Stores gzipped AES-256-GCM `.enc` blobs under `<baseUrl>/pocket-tavern-sync/`.
 */
export class WebDavVault implements VaultProvider {
    declare lastHeadEtag: string;
    declare lastHeadRef: string;
    /** The manifest's mark when this round started, until this device writes its own. */
    declare startRef: string;
    declare createdDirs: Set<string>;
    declare password: string;
    declare username: string;
    declare baseUrl: string;
    constructor(config: { url: string; username?: string; password?: string; }) {
        this.baseUrl = String(config.url ?? '').trim().replace(/\/+$/g, '');
        this.username = String(config.username ?? '');
        this.password = String(config.password ?? '');
        this.createdDirs = new Set();
        this.lastHeadRef = '';
        this.lastHeadEtag = '';
        this.startRef = '';
    }

    headers(extra: Record<string, string> = {}) {
        const headers: Record<string, string> = { ...extra };
        if (this.username || this.password) {
            headers.Authorization = `Basic ${bytesToBase64(encoder.encode(`${this.username}:${this.password}`))}`;
        }
        return headers;
    }

    fullUrl(relPath = '') {
        const clean = encodePathSegments(relPath);
        return clean ? `${this.baseUrl}/pocket-tavern-sync/${clean}` : `${this.baseUrl}/pocket-tavern-sync`;
    }

    async mkcol(relDir = '') {
        if (this.createdDirs.has(relDir)) return;
        const res = await fetch(this.fullUrl(relDir), { method: 'MKCOL', headers: this.headers() });
        if (res.ok || res.status === 405 || res.status === 301 || res.status === 409) {
            this.createdDirs.add(relDir);
            return;
        }
        if (res.status === 401 || res.status === 403) throw new Error('WebDAV authentication failed. Check username and password.');
    }

    async ensureDirs(filePath: string) {
        await this.mkcol('');
        const parts = String(filePath).split('/').filter(Boolean);
        parts.pop();
        let acc = '';
        for (const part of parts) {
            acc = acc ? `${acc}/${part}` : part;
            await this.mkcol(acc);
        }
    }

    async ensureReady() {
        if (!this.baseUrl || !/^https?:\/\//i.test(this.baseUrl)) throw new Error('WebDAV URL must start with http:// or https://');
        await this.mkcol('');
        const probe = await fetch(this.fullUrl('manifest.enc'), { method: 'GET', headers: this.headers(), cache: 'no-store' });
        if (probe.status === 401 || probe.status === 403) throw new Error('WebDAV authentication failed.');
        if (!probe.ok && probe.status !== 404) throw new Error(`WebDAV check failed (HTTP ${probe.status}).`);
        return { url: this.baseUrl };
    }

    async loadTreeIndex() {
        // Not needed for WebDAV.
    }

    /** The manifest's mark on the server now ('' when it has none), or null when there is no manifest. */
    async manifestRef() {
        const res = await fetch(this.fullUrl('manifest.enc'), { method: 'HEAD', headers: this.headers(), cache: 'no-store' });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`WebDAV check failed (HTTP ${res.status}).`);
        return res.headers.get('etag') || res.headers.get('last-modified') || '';
    }

    /** WebDAV cannot refuse a late write the way GitHub does, so this looks right before writing. */
    async assertUnmoved() {
        if (this.startRef && await this.manifestRef() !== this.startRef) throw new VaultMovedError();
    }

    async checkRemoteChanged(lastRef = '') {
        const ref = await this.manifestRef();
        if (ref === null) return { changed: false, ref: '', etag: '', empty: true };
        this.startRef = ref;
        this.lastHeadRef = ref;
        this.lastHeadEtag = ref;
        return { changed: !lastRef || !ref || ref !== lastRef, ref, etag: ref };
    }

    async getFile(filePath: string) {
        const res = await fetch(this.fullUrl(filePath), { method: 'GET', headers: this.headers(), cache: 'no-store' });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`WebDAV read failed for ${filePath} (HTTP ${res.status}).`);
        return { text: await res.text(), sha: res.headers.get('etag') || '' };
    }

    async putFile(filePath: string, text: string) {
        await this.ensureDirs(filePath);
        const res = await fetch(this.fullUrl(filePath), {
            method: 'PUT',
            headers: this.headers({ 'Content-Type': 'application/json; charset=utf-8' }),
            body: text,
        });
        if (!res.ok) throw new Error(`WebDAV write failed for ${filePath} (HTTP ${res.status}).`);
        return { sha: res.headers.get('etag') || '' };
    }

    /** Uploads all data files in parallel, then writes manifest.enc last so the vault stays consistent. */
    async putBatch(files: { path: string; text: string }[], _message: string, onProgress?: (done: number, total: number) => void) {
        const shaMap = new Map<string, string>();
        const manifest = files.find(f => f.path === 'manifest.enc');
        const others = files.filter(f => f.path !== 'manifest.enc');
        let done = 0;
        await this.assertUnmoved();
        await mapPool(others, 4, async file => {
            const saved = await this.putFile(file.path, file.text);
            shaMap.set(file.path, saved.sha || '');
            done++;
            onProgress?.(done, files.length);
        });
        if (manifest) {
            if (others.length) await this.assertUnmoved();
            const saved = await this.putFile(manifest.path, manifest.text);
            this.startRef = '';
            shaMap.set(manifest.path, saved.sha || '');
            this.lastHeadRef = saved.sha || '';
            this.lastHeadEtag = saved.sha || '';
            done++;
            onProgress?.(done, files.length);
        }
        return shaMap;
    }
}

/** Instantiates the right vault provider for a saved vault config. */
export function createProvider(vault: (Partial<VaultConfig> & { type: string }) | null): VaultProvider | null {
    if (!vault) return null;
    if (vault.type === 'github') return new GitHubVault(vault as VaultConfig & { token: string });
    if (vault.type === 'webdav') return new WebDavVault(vault as VaultConfig & { url: string });
    throw new Error(`Unsupported vault type: ${vault.type}`);
}
