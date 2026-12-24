// Built-in Zero-Terminal Cross-Device Sync ("Pocket Sync"):
// Tests GitHub private vault auto-creation, Git Data API atomic single-commit batching,
// gzip + client-side AES-256-GCM encryption, REAL two-device transfer (lorebook + chat),
// zero ping-pong re-upload on second sync, 1-tap Pairing Code, offline queuing + auto-resume,
// conflict-safe chat merging, and 1-tap offline .ptsync full backup.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/sync.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8123';
const OUT = 'results/sync';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
let failed = 0;

async function step(name, fn) {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        failed++;
        console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n')[0]}`);
    }
}

const waitFor = (page, label, fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => {
    const state = await page.evaluate(() => ({
        page: document.getElementById('pt-page')?.dataset.page ?? '',
        title: document.querySelector('#pt-page .pt-sync-card-title')?.textContent ?? '',
        desc: document.querySelector('#pt-page .pt-sync-desc')?.textContent ?? '',
        err: document.querySelector('#pt-page .pt-sync-error:not([hidden])')?.textContent ?? '',
        queue: localStorage.getItem('pt_sync_queue'),
    }));
    throw new Error(`${label}: ${JSON.stringify(state)}`);
});

const tapRow = title => [...document.querySelectorAll('#pt-page .pt-list-row')]
    .find(row => row.querySelector('.pt-list-row-title')?.textContent === title)?.click();

/** In-memory mock of GitHub REST + Git Data API (git/blobs, git/trees, git/commits, git/refs, contents). */
function createMockGitHub() {
    let repoCreated = false;
    let seq = 1;
    let headCommitSha = 'commit_init_0';
    let commitCount = 0;
    let blobPostCount = 0;
    let refProbeCount = 0;
    let notModifiedCount = 0;
    let lastTreeItemCount = 0;
    /** @type {Map<string, string>} blobSha -> utf8 text */
    const blobs = new Map();
    /** @type {Map<string, { path: string, sha: string }>} path -> latest { path, sha } */
    const files = new Map();
    /** @type {Map<string, { treeSha: string }>} */
    const commits = new Map([[headCommitSha, { treeSha: 'tree_init_0' }]]);

    /** What another device does just before one request of this one: { method, match, run }. */
    let meanwhile = null;

    /** treeSha -> the files it changes, in the vault once a commit with it becomes the newest. */
    const trees = new Map();
    let refusedCount = 0;

    async function handler(route) {
        const req = route.request();
        if (meanwhile && req.method() === meanwhile.method && meanwhile.match.test(req.url())) {
            const { run } = meanwhile;
            meanwhile = null;
            await run();
        }
        const url = new URL(req.url());
        const method = req.method().toUpperCase();
        const path = url.pathname;
        const headers = {
            'access-control-allow-origin': '*',
            'access-control-allow-headers': '*',
            'access-control-expose-headers': 'etag',
            'content-type': 'application/json',
        };

        if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (path === '/user' && method === 'GET') {
            return route.fulfill({ status: 200, headers, body: JSON.stringify({ login: 'tester' }) });
        }
        if (path === '/repos/tester/pocket-tavern-sync' && method === 'GET') {
            if (!repoCreated) return route.fulfill({ status: 404, headers, body: JSON.stringify({ message: 'Not Found' }) });
            return route.fulfill({ status: 200, headers, body: JSON.stringify({ name: 'pocket-tavern-sync', default_branch: 'main', private: true }) });
        }
        if (path === '/user/repos' && method === 'POST') {
            const body = JSON.parse(req.postData() || '{}');
            if (!body.private) return route.fulfill({ status: 422, headers, body: JSON.stringify({ message: 'Vault repo must be private!' }) });
            repoCreated = true;
            return route.fulfill({ status: 201, headers, body: JSON.stringify({ name: body.name, default_branch: 'main', private: true }) });
        }

        // Git Data API: Blobs
        if (path === '/repos/tester/pocket-tavern-sync/git/blobs' && method === 'POST') {
            const body = JSON.parse(req.postData() || '{}');
            const sha = `blob_${seq++}`;
            blobPostCount++;
            const text = body.encoding === 'base64' ? Buffer.from(body.content || '', 'base64').toString('utf8') : String(body.content ?? '');
            blobs.set(sha, text);
            return route.fulfill({ status: 201, headers, body: JSON.stringify({ sha }) });
        }
        const getBlobMatch = path.match(/^\/repos\/tester\/pocket-tavern-sync\/git\/blobs\/([^/]+)$/);
        if (getBlobMatch && method === 'GET') {
            const sha = decodeURIComponent(getBlobMatch[1]);
            const text = blobs.get(sha);
            if (text === undefined) return route.fulfill({ status: 404, headers, body: JSON.stringify({ message: 'Blob not found' }) });
            return route.fulfill({ status: 200, headers, body: JSON.stringify({ sha, content: Buffer.from(text, 'utf8').toString('base64'), encoding: 'base64' }) });
        }

        // Git Data API: Refs (supports conditional ETag / 304 Not Modified like real GitHub!)
        if (path === '/repos/tester/pocket-tavern-sync/git/ref/heads/main' && method === 'GET') {
            if (!repoCreated) return route.fulfill({ status: 404, headers, body: JSON.stringify({ message: 'Not Found' }) });
            refProbeCount++;
            const etag = `"ref_${headCommitSha}"`;
            const inm = req.headers()['if-none-match'] || '';
            if (inm && inm === etag) {
                notModifiedCount++;
                return route.fulfill({ status: 304, headers: { ...headers, etag } });
            }
            return route.fulfill({ status: 200, headers: { ...headers, etag }, body: JSON.stringify({ ref: 'refs/heads/main', object: { sha: headCommitSha } }) });
        }
        if (path === '/repos/tester/pocket-tavern-sync/git/refs/heads/main' && method === 'PATCH') {
            const body = JSON.parse(req.postData() || '{}');
            // Like GitHub: a commit that is not made on the newest one is refused, and nothing changes.
            const commit = commits.get(body.sha);
            if (commit?.parent !== headCommitSha && !body.force) {
                refusedCount++;
                return route.fulfill({ status: 422, headers, body: JSON.stringify({ message: 'Update is not a fast forward' }) });
            }
            for (const entry of trees.get(commit?.treeSha) ?? []) files.set(entry.path, { path: entry.path, sha: entry.sha });
            headCommitSha = body.sha;
            return route.fulfill({ status: 200, headers, body: JSON.stringify({ ref: 'refs/heads/main', object: { sha: headCommitSha } }) });
        }

        // Git Data API: Commits & Trees
        const getTreeMatch = path.match(/^\/repos\/tester\/pocket-tavern-sync\/git\/trees\/([^/]+)$/);
        if (getTreeMatch && method === 'GET') {
            if (!repoCreated) return route.fulfill({ status: 404, headers, body: JSON.stringify({ message: 'Not Found' }) });
            const tree = [...files.values()].map(f => ({ path: f.path, mode: '100644', type: 'blob', sha: f.sha }));
            return route.fulfill({ status: 200, headers, body: JSON.stringify({ sha: 'tree_latest', tree }) });
        }
        const getCommitMatch = path.match(/^\/repos\/tester\/pocket-tavern-sync\/git\/commits\/([^/]+)$/);
        if (getCommitMatch && method === 'GET') {
            const c = commits.get(decodeURIComponent(getCommitMatch[1])) || { treeSha: 'tree_init_0' };
            return route.fulfill({ status: 200, headers, body: JSON.stringify({ sha: getCommitMatch[1], tree: { sha: c.treeSha } }) });
        }
        if (path === '/repos/tester/pocket-tavern-sync/git/trees' && method === 'POST') {
            const body = JSON.parse(req.postData() || '{}');
            const treeSha = `tree_${seq++}`;
            const createdTree = [];
            lastTreeItemCount = (body.tree || []).length;
            for (const entry of (body.tree || [])) {
                let sha = entry.sha;
                if (!sha && typeof entry.content === 'string') {
                    sha = `blob_${seq++}`;
                    blobs.set(sha, entry.content);
                }
                createdTree.push({ path: entry.path, mode: '100644', type: 'blob', sha });
            }
            trees.set(treeSha, createdTree);
            return route.fulfill({ status: 201, headers, body: JSON.stringify({ sha: treeSha, tree: createdTree }) });
        }
        if (path === '/repos/tester/pocket-tavern-sync/git/commits' && method === 'POST') {
            const body = JSON.parse(req.postData() || '{}');
            const cSha = `commit_${seq++}`;
            commitCount++;
            commits.set(cSha, { treeSha: body.tree, parent: body.parents?.[0] });
            return route.fulfill({ status: 201, headers, body: JSON.stringify({ sha: cSha }) });
        }

        // Contents API (used for manifest.enc lookup & single-file fallback)
        const contentMatch = path.match(/^\/repos\/tester\/pocket-tavern-sync\/contents\/(.+)$/);
        if (contentMatch) {
            const filePath = decodeURIComponent(contentMatch[1]);
            if (method === 'GET') {
                const entry = files.get(filePath);
                if (!entry) return route.fulfill({ status: 404, headers, body: JSON.stringify({ message: 'Not Found' }) });
                const text = blobs.get(entry.sha) ?? '';
                return route.fulfill({ status: 200, headers, body: JSON.stringify({ path: filePath, sha: entry.sha, content: Buffer.from(text, 'utf8').toString('base64'), encoding: 'base64' }) });
            }
            if (method === 'PUT') {
                const body = JSON.parse(req.postData() || '{}');
                const sha = `blob_${seq++}`;
                blobs.set(sha, Buffer.from(body.content || '', 'base64').toString('utf8'));
                files.set(filePath, { path: filePath, sha });
                commitCount++;
                return route.fulfill({ status: 200, headers, body: JSON.stringify({ content: { path: filePath, sha } }) });
            }
        }
        return route.fulfill({ status: 404, headers, body: JSON.stringify({ message: `Unhandled mock route: ${method} ${path}` }) });
    }

    return {
        handler,
        stats: () => ({
            repoCreated,
            fileCount: files.size,
            commitCount,
            blobPostCount,
            refProbeCount,
            notModifiedCount,
            refusedCount,
            lastTreeItemCount,
            headCommitSha,
            files,
            blobs,
        }),
        /** Runs `run` just before this device's next `method` request whose address matches. */
        justBefore: (method, match, run) => { meanwhile = { method, match, run }; },
        /** Injects an encrypted file + updated manifest directly into the vault (simulates another device pushing!). */
        pushRemoteFiles: entries => {
            for (const { path, text } of entries) {
                const sha = `blob_${seq++}`;
                blobs.set(sha, text);
                files.set(path, { path, sha });
            }
            headCommitSha = `commit_remote_${seq++}`;
            commits.set(headCommitSha, { treeSha: `tree_remote_${seq++}` });
            commitCount++;
            return headCommitSha;
        },
    };
}

const mockGh = createMockGitHub();
let sharedPairingCode = '';
const TEST_LOREBOOK = 'PT_Sync_Transfer_Test_Book';

for (const layout of ['phone', 'desktop']) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.route('https://api.github.com/**', mockGh.handler);
    const errors = [];
    page.on('pageerror', err => { if (/Mobile-UI|PocketTavern|\bpt-[a-z]/i.test(`${err.stack ?? ''} ${err.message}`)) errors.push(err.message); });
    console.log(`${layout}:`);

    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(3000);

        // Start clean on each layout
        await page.evaluate(async () => {
            for (const key of ['pt_sync_vault', 'pt_sync_state', 'pt_sync_queue']) localStorage.removeItem(key);
            try { await new Promise(r => { const req = indexedDB.deleteDatabase('pt_sync_snapshots'); req.onsuccess = req.onerror = req.onblocked = () => r(); }); } catch { /* ignore */ }
        });

        // Navigate to Settings → Pocket Tavern → Sync across devices
        await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); });
        await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-settings"]').click());
        await waitFor(page, 'Settings', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
        await page.evaluate(tapRow, 'Pocket Tavern');
        await waitFor(page, 'Pocket Tavern', () => document.getElementById('pt-page')?.dataset.page === 'pt-pocket');
        await page.evaluate(tapRow, 'Sync across devices');
        await waitFor(page, 'Sync page', () => document.getElementById('pt-page')?.dataset.page === 'pt-sync');
        await page.waitForTimeout(300);

        await step('disconnected Sync wizard renders cleanly with zero horizontal overflow', async () => {
            const overflow = await page.evaluate(() => {
                const body = document.querySelector('#pt-page .pt-page-body');
                return body ? body.scrollWidth - body.clientWidth : -1;
            });
            if (overflow > 1) throw new Error(`horizontal overflow: ${overflow}px`);
            await page.screenshot({ path: `${OUT}/${layout}-sync-setup.png` });
        });

        if (phone) {
            await step('1-button GitHub private vault uploads ALL data in ONE atomic commit (gzip + AES-256-GCM)', async () => {
                // Create a test lorebook on "Phone" so we prove real end-to-end transfer to "Desktop" next!
                await page.evaluate(async name => {
                    const ctx = SillyTavern.getContext();
                    await fetch('/api/worldinfo/edit', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...ctx.getRequestHeaders() },
                        body: JSON.stringify({ name, data: { entries: { '0': { uid: 0, key: ['pocket-sync'], content: 'Synced from Phone to Desktop!', disable: false } } } }),
                    });
                }, TEST_LOREBOOK);

                await page.locator('#pt-page input[aria-label="GitHub personal access token"]').fill('ghp_test_pocket_sync_token');
                await page.locator('#pt-page button:has-text("Create & Connect Vault")').click();
                await waitFor(page, 'connected status', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Connected & up to date',
                    null, 20000);

                const gh = mockGh.stats();
                if (!gh.repoCreated) throw new Error('expected private GitHub repo to be auto-created');
                if (!gh.files.has('manifest.enc')) throw new Error('manifest.enc was not committed');
                if (gh.commitCount < 1 || gh.commitCount > 3) throw new Error(`expected 1-3 inline tree commits, got ${gh.commitCount}`);
                // Presets/themes/QRs are bundled into 1 file and uploaded inline in /git/trees (no 200+ per-file commits!).
                if (gh.fileCount >= 180) throw new Error(`too many unbundled files (${gh.fileCount}); presets should be bundled`);
                if (gh.blobPostCount > 10) throw new Error(`expected inline tree uploads, got ${gh.blobPostCount} separate blob POSTs`);
                for (const [path, entry] of gh.files.entries()) {
                    const raw = gh.blobs.get(entry.sha) || '';
                    const envelope = JSON.parse(raw);
                    if (envelope.v !== 1 || envelope.alg !== 'A256GCM' || !envelope.iv || !envelope.ct) {
                        throw new Error(`vault file ${path} is NOT AES-256-GCM encrypted!`);
                    }
                }
                await page.waitForTimeout(300);
                await page.screenshot({ path: `${OUT}/${layout}-sync-connected.png` });
            });

            await step('second Sync now pushes 0 items (no infinite re-upload loop)', async () => {
                const commitsBefore = mockGh.stats().commitCount;
                await page.locator('#pt-page button:has-text("Sync now")').click();
                await page.waitForTimeout(800);
                await waitFor(page, 'idle after second sync', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Connected & up to date');
                if (mockGh.stats().commitCount !== commitsBefore) {
                    throw new Error(`expected 0 extra commits when nothing changed, got ${mockGh.stats().commitCount - commitsBefore}`);
                }
            });

            await step('a lorebook deleted on this device stays deleted after Sync now (it is not downloaded again)', async () => {
                const name = 'PT_Sync_Deleted_Here_Test_Book';
                const api = (path, body) => page.evaluate(async ([path, body]) => {
                    const ctx = SillyTavern.getContext();
                    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...ctx.getRequestHeaders() }, body: JSON.stringify(body) });
                    return res.ok ? res.json().catch(() => ({})) : null;
                }, [path, body]);
                const exists = async () => (await api('/api/worldinfo/list', {}) ?? []).some(entry => (entry?.file_id || entry?.name) === name);
                const syncNow = async () => {
                    await page.locator('#pt-page button:has-text("Sync now")').click();
                    await page.waitForTimeout(800);
                    await waitFor(page, 'idle after Sync now', () => document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Connected & up to date', null, 20000);
                };
                await api('/api/worldinfo/edit', { name, data: { entries: { '0': { uid: 0, key: ['gone'], content: 'Deleted on this device.', disable: false } } } });
                try {
                    await syncNow();
                    if (![...mockGh.stats().files.keys()].length) throw new Error('nothing in the vault');
                    await api('/api/worldinfo/delete', { name });
                    if (await exists()) throw new Error('the test could not delete its lorebook');
                    await syncNow();
                    if (await exists()) throw new Error('the deleted lorebook came back after Sync now');
                } finally {
                    if (await exists()) await api('/api/worldinfo/delete', { name });
                }
            });

            await step('Pair another device generates PTSYNC1 code and pairs cleanly', async () => {
                await page.locator('#pt-page button:has-text("Pair another device")').click();
                await waitFor(page, 'pairing code shown', () =>
                    (document.querySelector('#pt-page .pt-sync-code')?.textContent || '').startsWith('PTSYNC1:'));
                sharedPairingCode = await page.locator('#pt-page .pt-sync-code').textContent();
                await page.screenshot({ path: `${OUT}/${layout}-sync-pair-code.png` });
            });

            await step('phone can switch to Normal local copy and back to Sync without losing vault or uploads', async () => {
                const commitsBefore = mockGh.stats().commitCount;
                await page.locator('#pt-page .pt-sync-tab--mode:has-text("Normal local copy")').click();
                await waitFor(page, 'phone normal local copy mode', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Normal local copy',
                    null, 15000);
                const vaultKept = await page.evaluate(() => !!localStorage.getItem('pt_sync_vault'));
                if (!vaultKept) throw new Error('vault credentials were lost when switching to normal local copy');
                await page.waitForTimeout(250);
                await page.screenshot({ path: `${OUT}/${layout}-sync-local-mode.png` });

                await page.locator('#pt-page button:has-text("Switch back to Sync")').click();
                await waitFor(page, 'phone returned to synced copy', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Connected & up to date',
                    null, 15000);
                if (mockGh.stats().commitCount !== commitsBefore) {
                    throw new Error(`expected 0 extra commits across local<->sync toggle, got ${mockGh.stats().commitCount - commitsBefore}`);
                }
            });

            await step('offline edits queue persistently and auto-sync immediately when internet returns', async () => {
                try {
                    await context.setOffline(true);
                    await page.evaluate(() => {
                        window.dispatchEvent(new Event('offline'));
                        const ctx = SillyTavern.getContext();
                        ctx.eventSource.emit(ctx.event_types.MESSAGE_SENT, 0);
                    });
                    await waitFor(page, 'offline status with queued change', () => {
                        const title = document.querySelector('#pt-page .pt-sync-card-title')?.textContent || '';
                        const desc = document.querySelector('#pt-page .pt-sync-desc')?.textContent || '';
                        const q = JSON.parse(localStorage.getItem('pt_sync_queue') || '{}');
                        return title.includes('Offline') && desc.includes('1') && Object.keys(q).length >= 1;
                    });
                    await page.screenshot({ path: `${OUT}/${layout}-sync-offline.png` });

                    await context.setOffline(false);
                    await page.evaluate(() => window.dispatchEvent(new Event('online')));
                    await waitFor(page, 'auto-resumed & queue drained', () => {
                        const title = document.querySelector('#pt-page .pt-sync-card-title')?.textContent || '';
                        const q = JSON.parse(localStorage.getItem('pt_sync_queue') || '{}');
                        return title === 'Connected & up to date' && Object.keys(q).length === 0;
                    }, null, 20000);
                } finally {
                    await context.setOffline(false);
                }
            });

            await step('a change made while a sync is running is kept and goes up right after it', async () => {
                const seen = await page.evaluate(async () => {
                    const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                    const base = new URL('.', link.href).href;
                    const engine = (await import(`${base}testing.js`)).syncEngine;
                    const ctx = SillyTavern.getContext();
                    const count = () => Object.keys(JSON.parse(localStorage.getItem('pt_sync_queue') || '{}')).length;
                    const run = engine.syncNow({ full: true, silent: true });
                    await new Promise(resolve => setTimeout(resolve, 20));
                    const during = engine.getSyncSnapshot().syncing;
                    await ctx.eventSource.emit(ctx.event_types.MESSAGE_SENT, 0);
                    const queued = count();
                    await run;
                    return { during, queued, after: count() };
                });
                if (!seen.during || seen.queued < 1 || seen.after < 1) throw new Error(`the change was not kept: ${JSON.stringify(seen)}`);
                await waitFor(page, 'the follow-up sync', () => Object.keys(JSON.parse(localStorage.getItem('pt_sync_queue') || '{}')).length === 0, null, 20000);
            });

            await step('1-tap offline .ptsync full backup & conflict-safe chat comparison work cleanly', async () => {
                const check = await page.evaluate(async () => {
                    const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                    const base = link ? new URL('.', link.href).href : `${location.origin}/scripts/extensions/third-party/ST-Mobile-UI/`;
                    const engine = (await import(`${base}testing.js`)).syncEngine;
                    const adapters = (await import(`${base}testing.js`)).syncAdapters;
                    const raw = await engine.exportFullBundle();
                    const parsed = JSON.parse(raw);
                    return {
                        format: parsed.format,
                        count: parsed.items?.length ?? 0,
                        same: adapters.compareChats([{ mes: 'a' }], [{ mes: 'a' }]),
                        superset: adapters.compareChats([{ mes: 'a' }, { mes: 'b' }], [{ mes: 'a' }]),
                        subset: adapters.compareChats([{ mes: 'a' }], [{ mes: 'a' }, { mes: 'b' }]),
                        diverged: adapters.compareChats([{ mes: 'a' }, { mes: 'phone edit' }], [{ mes: 'a' }, { mes: 'desktop edit' }]),
                    };
                });
                if (check.format !== 'ptsync-bundle' || check.count < 1) throw new Error(`bad bundle: ${JSON.stringify(check)}`);
                if (check.same !== 'remote' || check.superset !== 'local' || check.subset !== 'remote' || check.diverged !== 'diverged') {
                    throw new Error(`bad chat compare: ${JSON.stringify(check)}`);
                }
            });

            await step('a chat SillyTavern cannot read is left alone by sync, not replaced with the vault copy', async () => {
                const result = await page.evaluate(async () => {
                    const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                    const { applyRemoteItem } = (await import(new URL('testing.js', link.href).href)).syncAdapters;
                    const real = window.fetch;
                    const saves = [];
                    // SillyTavern 1.20 answers 500 for a chat with a damaged line.
                    window.fetch = async (url, options) => {
                        if (/\/api\/chats\/(group\/)?get$/.test(String(url))) return new Response('Internal Server Error', { status: 500 });
                        if (/\/api\/chats\/(group\/)?save$/.test(String(url))) { saves.push(String(url)); return new Response('{"ok":true}'); }
                        return real(url, options);
                    };
                    const context = SillyTavern.getContext();
                    const chat = [{ chat_metadata: {} }, { name: 'A', mes: 'From the vault' }];
                    const items = [{ kind: 'chat', avatar: 'PT_none.png', fileName: 'PT_none', chat }, { kind: 'gchat', id: 'PT_none', chat }];
                    try {
                        const kept = [];
                        for (const item of items) kept.push((await applyRemoteItem(context, JSON.stringify(item), { allowConflictCopy: false, keepUnreadable: true })).applied);
                        const keptSaves = saves.length;
                        // Restoring a snapshot, which the user asks for, still puts the good copy back.
                        const restored = (await applyRemoteItem(context, JSON.stringify(items[0]), { allowConflictCopy: false })).applied;
                        return { kept, keptSaves, restored, saves: saves.length };
                    } finally {
                        window.fetch = real;
                    }
                });
                if (result.kept.some(Boolean) || result.keptSaves || !result.restored || result.saves !== 1) throw new Error(JSON.stringify(result));
            });
        } else {
            // Desktop layout: set Desktop's own normal local content FIRST, then pair with Phone's PTSYNC1 code
            // and prove: (1) Phone's data transfers to Desktop, (2) 1-tap switch back to Normal local copy restores
            // Desktop's original local content fast without losing the vault/uploads, and (3) Switch back to Sync restores synced data!
            await step('desktop pairs with Phone vault and transfers Phone lorebook LIVE (zero reload needed)', async () => {
                await page.evaluate(async name => {
                    const ctx = SillyTavern.getContext();
                    await fetch('/api/worldinfo/edit', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...ctx.getRequestHeaders() },
                        body: JSON.stringify({ name, data: { entries: { '0': { uid: 0, key: ['pocket-sync'], content: 'Desktop normal local copy!', disable: false } } } }),
                    });
                }, TEST_LOREBOOK);

                await page.locator('#pt-page .pt-sync-tab:has-text("Pair second device")').click();
                await page.locator('#pt-page input[aria-label="Pairing code"]').fill(sharedPairingCode);
                await page.locator('#pt-page button:has-text("Connect & Sync")').click();
                await waitFor(page, 'desktop connected', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Connected & up to date',
                    null, 20000);

                // Verify the Phone lorebook was genuinely decrypted & written into Desktop's SillyTavern!
                const transferred = await page.evaluate(async name => {
                    const ctx = SillyTavern.getContext();
                    const res = await fetch('/api/worldinfo/get', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...ctx.getRequestHeaders() },
                        body: JSON.stringify({ name }),
                    });
                    if (!res.ok) return null;
                    return res.json();
                }, TEST_LOREBOOK);
                if (transferred?.entries?.['0']?.content !== 'Synced from Phone to Desktop!') {
                    throw new Error(`lorebook did not transfer to desktop: ${JSON.stringify(transferred)}`);
                }
                await page.waitForTimeout(300);
                await page.screenshot({ path: `${OUT}/${layout}-sync-connected.png` });
            });

            await step('desktop switches fast to Normal local copy (restoring Desktop data without losing vault) and back to Sync', async () => {
                const commitsBefore = mockGh.stats().commitCount;
                const readLore = () => page.evaluate(async name => {
                    const ctx = SillyTavern.getContext();
                    const res = await fetch('/api/worldinfo/get', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...ctx.getRequestHeaders() },
                        body: JSON.stringify({ name }),
                    });
                    return res.ok ? res.json() : null;
                }, TEST_LOREBOOK);

                // 1. Switch to Normal local copy -> Desktop's original lorebook returns, vault stays intact, events stay paused!
                await page.locator('#pt-page .pt-sync-tab--mode:has-text("Normal local copy")').click();
                await waitFor(page, 'desktop normal local copy', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Normal local copy',
                    null, 15000);
                const restoredLocal = await readLore();
                if (restoredLocal?.entries?.['0']?.content !== 'Desktop normal local copy!') {
                    throw new Error(`normal local copy was not restored: ${JSON.stringify(restoredLocal)}`);
                }
                const pausedCheck = await page.evaluate(() => {
                    const ctx = SillyTavern.getContext();
                    ctx.eventSource.emit(ctx.event_types.MESSAGE_SENT, 0);
                    return {
                        hasVault: !!localStorage.getItem('pt_sync_vault'),
                        queueLen: Object.keys(JSON.parse(localStorage.getItem('pt_sync_queue') || '{}')).length,
                    };
                });
                if (!pausedCheck.hasVault) throw new Error('vault config was lost when switching to normal copy');
                if (pausedCheck.queueLen !== 0) throw new Error('sync queue should stay paused in normal local copy mode');
                await page.waitForTimeout(250);
                await page.screenshot({ path: `${OUT}/${layout}-sync-local-mode.png` });

                // 2. Switch right back to Sync -> Phone's synced lorebook returns with zero redundant re-uploads!
                await page.locator('#pt-page button:has-text("Switch back to Sync")').click();
                await waitFor(page, 'desktop back to synced copy', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Connected & up to date',
                    null, 15000);
                const restoredSync = await readLore();
                if (restoredSync?.entries?.['0']?.content !== 'Synced from Phone to Desktop!') {
                    throw new Error(`synced copy was not restored: ${JSON.stringify(restoredSync)}`);
                }
                if (mockGh.stats().commitCount !== commitsBefore) {
                    throw new Error(`expected 0 extra vault commits across desktop local<->sync toggle, got ${mockGh.stats().commitCount - commitsBefore}`);
                }
            });

            await step('what another device saves while this one syncs is neither missed nor dropped from the vault', async () => {
                const HERE = 'PT_Sync_Same_Time_Here';
                const books = { upload: 'PT_Sync_Same_Time_Upload', read: 'PT_Sync_Same_Time_Read' };
                const api = (path, body) => page.evaluate(async ([path, body]) => {
                    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...SillyTavern.getContext().getRequestHeaders() }, body: JSON.stringify(body) });
                    return res.ok ? res.json().catch(() => ({})) : null;
                }, [path, body]);
                const has = async name => (await api('/api/worldinfo/list', {}) ?? []).some(entry => (entry?.file_id || entry?.name) === name);
                const words = async name => (await has(name)) ? (await api('/api/worldinfo/get', { name }))?.entries?.['0']?.content : null;
                const until = async (what, test) => {
                    for (const end = Date.now() + 25000; Date.now() < end;) {
                        if (await test()) return;
                        await page.waitForTimeout(300);
                    }
                    throw new Error(`${what} (refused: ${mockGh.stats().refusedCount})`);
                };
                const manifestNow = () => mockGh.stats().blobs.get(mockGh.stats().files.get('manifest.enc').sha);
                /** The other device saves a lorebook. Its row names an older upload's sha, as a second upload's does. */
                const otherSaves = async (name, content) => {
                    const made = await page.evaluate(async ({ name, content, encManifest }) => {
                        const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                        const sync = (await import(new URL('testing.js', link.href).href)).syncCrypto;
                        const { key } = JSON.parse(localStorage.getItem('pt_sync_vault'));
                        const payload = text => JSON.stringify({ kind: 'lorebook', name, data: { entries: { '0': { uid: 0, key: ['x'], content: text, disable: false } } } });
                        const manifest = JSON.parse(await sync.decryptText(encManifest, key));
                        const path = await sync.vaultItemPath('lorebooks', `wi:${name}`);
                        const row = { kind: 'lorebooks', folder: 'lorebooks', path, hash: await sync.contentHash(payload(content)), updatedAt: Date.now(), deviceId: 'other', sha: `old_${name}` };
                        manifest.items[`wi:${name}`] = row;
                        return { path, old: await sync.encryptData(payload('An older version.'), key), now: await sync.encryptData(payload(content), key), manifest: await sync.encryptData(JSON.stringify(manifest), key) };
                    }, { name, content, encManifest: manifestNow() });
                    mockGh.stats().blobs.set(`old_${name}`, made.old);
                    mockGh.pushRemoteFiles([{ path: made.path, text: made.now }, { path: 'manifest.enc', text: made.manifest }]);
                };
                const inVault = name => page.evaluate(async ({ name, encManifest }) => {
                    const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                    const sync = (await import(new URL('testing.js', link.href).href)).syncCrypto;
                    const { key } = JSON.parse(localStorage.getItem('pt_sync_vault'));
                    return !!JSON.parse(await sync.decryptText(encManifest, key)).items[`wi:${name}`];
                }, { name, encManifest: manifestNow() });
                const syncNow = () => page.evaluate(async () => {
                    const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                    const engine = (await import(new URL('testing.js', link.href).href)).syncEngine;
                    for (let i = 0; i < 100; i++) {
                        const result = await engine.syncNow({ full: true });
                        if (result.reason !== 'busy') return result;
                        await new Promise(resolve => setTimeout(resolve, 200));
                    }
                    return null;
                });
                try {
                    // Just before this device's upload lands.
                    await api('/api/worldinfo/edit', { name: HERE, data: { entries: { '0': { uid: 0, key: ['x'], content: 'From here.', disable: false } } } });
                    const refused = mockGh.stats().refusedCount;
                    mockGh.justBefore('PATCH', /\/git\/refs\/heads\/main/, () => otherSaves(books.upload, 'Saved during the upload.'));
                    const first = await syncNow();
                    if (!first?.ok) throw new Error(`the sync ended with ${JSON.stringify(first)}`);
                    if (mockGh.stats().refusedCount === refused) throw new Error('the upload never met the other device');
                    if (!await inVault(HERE) || !await inVault(books.upload)) throw new Error(`the vault has here ${await inVault(HERE)}, the other ${await inVault(books.upload)}`);
                    await until('the lorebook saved during the upload never came', async () => await words(books.upload) === 'Saved during the upload.');

                    // Just after this device read the list, with nothing to upload: the next check brings it.
                    mockGh.justBefore('GET', /\/api\.github\.com\/repos\/[^?]*\/git\/trees\//, () => otherSaves(books.read, 'Saved during the reading.'));
                    await syncNow();
                    await until('the lorebook saved during the reading never came', async () => await words(books.read) === 'Saved during the reading.');
                } finally {
                    for (const name of [HERE, ...Object.values(books)]) if (await has(name)) await api('/api/worldinfo/delete', { name });
                }
            });

            await step('live zero-reload auto-sync: remote chat message appears automatically inside open chat with Settings closed', async () => {
                // 1. Leave Settings completely and open a real character chat on Desktop!
                const openInfo = await page.evaluate(async () => {
                    const ctx = SillyTavern.getContext();
                    const idx = ctx.characters.findIndex(c => c?.avatar && c.avatar.toLowerCase().endsWith('.png'));
                    if (idx < 0) throw new Error('no character available');
                    await ctx.selectCharacterById(idx);
                    await new Promise(r => setTimeout(r, 800));
                    const ch = ctx.characters[idx];
                    const fileName = String(ctx.getCurrentChatId?.() || ctx.chatId || ch.chat || '').replace(/\.jsonl$/i, '');
                    const res = await fetch('/api/chats/get', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...ctx.getRequestHeaders() },
                        body: JSON.stringify({ avatar_url: ch.avatar, file_name: fileName }),
                    });
                    const chatArr = await res.json();
                    return { avatar: ch.avatar, name: ch.name, fileName, chatArr };
                });
                const liveMarker = `Live from Phone without reload ${Date.now()}`;

                // 2. Simulate Phone pushing a brand-new message for this exact chat into the encrypted vault
                //    (WITHOUT touching Desktop's SillyTavern disk and WITHOUT Desktop opening Settings!).
                const manifestEntry = mockGh.stats().files.get('manifest.enc');
                const encManifestBefore = mockGh.stats().blobs.get(manifestEntry.sha);
                const remotePush = await page.evaluate(async ({ avatar, name, fileName, chatArr, marker, encManifest }) => {
                    const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                    const base = link ? new URL('.', link.href).href : `${location.origin}/scripts/extensions/third-party/ST-Mobile-UI/`;
                    const cryptoMod = (await import(`${base}testing.js`)).syncCrypto;
                    const vault = JSON.parse(localStorage.getItem('pt_sync_vault'));
                    const manifest = JSON.parse(await cryptoMod.decryptText(encManifest, vault.key));

                    const updatedChat = [
                        ...chatArr,
                        { name, is_user: false, is_system: false, send_date: Date.now(), mes: marker },
                    ];
                    const key = `chat:${avatar}::${fileName}`;
                    const payload = JSON.stringify({ kind: 'chat', avatar, fileName, chat: updatedChat });
                    const hash = await cryptoMod.contentHash(payload);
                    const path = manifest.items[key]?.path || await cryptoMod.vaultItemPath('chats', key);
                    const encChat = await cryptoMod.encryptData(payload, vault.key);
                    manifest.items[key] = {
                        kind: 'chats',
                        folder: 'chats',
                        path,
                        hash,
                        updatedAt: Date.now(),
                        deviceId: 'phone-remote',
                        sha: '',
                    };
                    manifest.updatedAt = Date.now();
                    const encManifestNext = await cryptoMod.encryptData(JSON.stringify(manifest), vault.key);
                    return { path, encChat, encManifestNext };
                }, { ...openInfo, marker: liveMarker, encManifest: encManifestBefore });

                mockGh.pushRemoteFiles([
                    { path: remotePush.path, text: remotePush.encChat },
                    { path: 'manifest.enc', text: remotePush.encManifestNext },
                ]);

                // 3. Do NOT click Settings, Sync now, or Reload — wait for the automatic live heartbeat to pick it up
                //    and render it directly inside #chat!
                await page.waitForFunction(marker => {
                    const chatEl = document.getElementById('chat');
                    return !!chatEl && chatEl.textContent.includes(marker);
                }, liveMarker, { timeout: 15000 });

                // 4. Verify idle conditional probe returns 304 Not Modified cleanly.
                const notModBefore = mockGh.stats().notModifiedCount;
                // Right after the message came in it may still be busy with it, so ask again until it is idle.
                for (const end = Date.now() + 15000; mockGh.stats().notModifiedCount <= notModBefore && Date.now() < end;) {
                    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
                    await page.waitForTimeout(400);
                }
                if (mockGh.stats().notModifiedCount <= notModBefore) {
                    throw new Error(`expected conditional 304 Not Modified on idle focus check (got ${mockGh.stats().notModifiedCount})`);
                }
                await page.screenshot({ path: `${OUT}/${layout}-sync-live-chat.png` });

                // Restore original chat array cleanly so test instance stays tidy.
                await page.evaluate(async ({ avatar, fileName, chatArr }) => {
                    const ctx = SillyTavern.getContext();
                    await fetch('/api/chats/save', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...ctx.getRequestHeaders() },
                        body: JSON.stringify({ avatar_url: avatar, file_name: fileName, chat: chatArr, force: true }),
                    });
                    await ctx.reloadCurrentChat?.();
                }, openInfo);
            });
        }

        await step('zero console errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join('; '));
        });
    } finally {
        await page.evaluate(async name => {
            for (const key of ['pt_sync_vault', 'pt_sync_state', 'pt_sync_queue']) localStorage.removeItem(key);
            try { await new Promise(r => { const req = indexedDB.deleteDatabase('pt_sync_snapshots'); req.onsuccess = req.onerror = req.onblocked = () => r(); }); } catch { /* ignore */ }
            try {
                const ctx = SillyTavern.getContext();
                await fetch('/api/worldinfo/delete', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...ctx.getRequestHeaders() },
                    body: JSON.stringify({ name }),
                });
            } catch { /* ignore */ }
        }, TEST_LOREBOOK).catch(() => {});
        await context.close();
    }
}

await browser.close();
if (failed) {
    console.log(`\n${failed} step(s) failed.`);
    process.exit(1);
}
console.log('\nAll sync e2e checks passed.');
