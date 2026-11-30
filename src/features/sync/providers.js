// Vault storage providers for Pocket Sync (zero dependencies, 100% browser fetch).
// Supports:
//  1. GitHub Private Repo (free, works anywhere over HTTPS with full CORS, auto-creates private repo)
//  2. WebDAV (Nextcloud, Koofr, Synology, self-hosted — Basic auth GET/PUT/MKCOL)
import { base64ToBytes, bytesToBase64 } from './crypto.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const GH_API = 'https://api.github.com';

function encodePathSegments(filePath) {
    return String(filePath).split('/').filter(Boolean).map(encodeURIComponent).join('/');
}

/**
 * GitHub Private Repository Vault: stores encrypted `.enc` blobs + `manifest.enc` in a private repo.
 * Automatically resolves the GitHub username from the token and creates the private repo if missing.
 */
export class GitHubVault {
    /** @param {{ token: string, owner?: string, repo?: string, branch?: string }} config */
    constructor(config) {
        this.token = String(config.token ?? '').trim();
        this.owner = String(config.owner ?? '').trim();
        this.repo = String(config.repo ?? 'pocket-tavern-sync').trim() || 'pocket-tavern-sync';
        this.branch = String(config.branch ?? 'main').trim() || 'main';
    }

    headers(extra = {}) {
        return {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${this.token}`,
            'X-GitHub-Api-Version': '2022-11-28',
            ...extra,
        };
    }

    async api(endpoint, options = {}) {
        const res = await fetch(`${GH_API}${endpoint}`, {
            ...options,
            headers: this.headers(options.headers),
        });
        return res;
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
        const check = await this.api(`/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}`);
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
        return { owner: this.owner, repo: this.repo, branch: this.branch, created: true };
    }

    /** Reads a UTF-8 file from the vault; returns `{ text, sha }` or `null` if not found. */
    async getFile(filePath) {
        const res = await this.api(`/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}/contents/${encodePathSegments(filePath)}?ref=${encodeURIComponent(this.branch)}`);
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`Vault read failed for ${filePath} (HTTP ${res.status}).`);
        const data = await res.json();
        if (data?.content) {
            return { text: decoder.decode(base64ToBytes(data.content)), sha: data.sha };
        }
        // Files > 1 MB return empty `content` from Contents API: fetch via Git Blobs API cleanly.
        if (data?.sha) {
            const blobRes = await this.api(`/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}/git/blobs/${encodeURIComponent(data.sha)}`);
            if (!blobRes.ok) throw new Error(`Vault blob read failed for ${filePath} (HTTP ${blobRes.status}).`);
            const blob = await blobRes.json();
            return { text: decoder.decode(base64ToBytes(blob.content || '')), sha: data.sha };
        }
        return null;
    }

    /** Writes a UTF-8 file to the vault; handles 409 SHA conflicts automatically. Returns `{ sha }`. */
    async putFile(filePath, text, sha = '', message = 'Pocket Sync update') {
        const encoded = bytesToBase64(encoder.encode(text));
        const attempt = async currentSha => {
            const body = { message, content: encoded, branch: this.branch };
            if (currentSha) body.sha = currentSha;
            return this.api(`/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}/contents/${encodePathSegments(filePath)}`, {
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
 * Stores encrypted `.enc` blobs under `<baseUrl>/pocket-tavern-sync/`.
 */
export class WebDavVault {
    /** @param {{ url: string, username?: string, password?: string }} config */
    constructor(config) {
        this.baseUrl = String(config.url ?? '').trim().replace(/\/+$/g, '');
        this.username = String(config.username ?? '');
        this.password = String(config.password ?? '');
        this.createdDirs = new Set();
    }

    headers(extra = {}) {
        const headers = { ...extra };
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
        // 201 Created or 405 Method Not Allowed (already exists) are both healthy.
        if (res.ok || res.status === 405 || res.status === 301 || res.status === 409) {
            this.createdDirs.add(relDir);
            return;
        }
        if (res.status === 401 || res.status === 403) throw new Error('WebDAV authentication failed. Check username and password.');
    }

    async ensureDirs(filePath) {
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
        // Probe read access to verify CORS & credentials.
        const probe = await fetch(this.fullUrl('manifest.enc'), { method: 'GET', headers: this.headers() });
        if (probe.status === 401 || probe.status === 403) throw new Error('WebDAV authentication failed.');
        if (!probe.ok && probe.status !== 404) throw new Error(`WebDAV check failed (HTTP ${probe.status}).`);
        return { url: this.baseUrl };
    }

    async getFile(filePath) {
        const res = await fetch(this.fullUrl(filePath), { method: 'GET', headers: this.headers() });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`WebDAV read failed for ${filePath} (HTTP ${res.status}).`);
        return { text: await res.text(), sha: res.headers.get('etag') || '' };
    }

    async putFile(filePath, text) {
        await this.ensureDirs(filePath);
        const res = await fetch(this.fullUrl(filePath), {
            method: 'PUT',
            headers: this.headers({ 'Content-Type': 'application/json; charset=utf-8' }),
            body: text,
        });
        if (!res.ok) throw new Error(`WebDAV write failed for ${filePath} (HTTP ${res.status}).`);
        return { sha: res.headers.get('etag') || '' };
    }
}

/** Instantiates the right vault provider for a saved vault config. */
export function createProvider(vault) {
    if (!vault) return null;
    if (vault.type === 'github') return new GitHubVault(vault);
    if (vault.type === 'webdav') return new WebDavVault(vault);
    throw new Error(`Unsupported vault type: ${vault.type}`);
}
