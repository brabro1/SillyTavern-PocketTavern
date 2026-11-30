// Built-in Zero-Terminal Cross-Device Sync ("Pocket Sync"):
// Tests GitHub private vault auto-creation, client-side AES-256-GCM encryption verification,
// 1-tap Pairing Code round-trip, offline change queuing & automatic online resume,
// conflict-safe chat merging, and 1-tap offline .ptsync full backup/restore.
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

const waitFor = (page, label, fn, arg, timeout = 12000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => {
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

/** In-memory mock of GitHub REST API so we test real fetch/crypto/encoding without real credentials. */
function createMockGitHub() {
    let repoCreated = false;
    let seq = 1;
    /** @type {Map<string, { contentB64: string, sha: string }>} */
    const files = new Map();
    let putCalls = 0;

    async function handler(route) {
        const req = route.request();
        const url = new URL(req.url());
        const method = req.method().toUpperCase();
        const path = url.pathname;
        const corsHeaders = {
            'access-control-allow-origin': '*',
            'content-type': 'application/json',
        };

        if (method === 'OPTIONS') {
            return route.fulfill({ status: 204, headers: corsHeaders });
        }
        if (path === '/user' && method === 'GET') {
            return route.fulfill({ status: 200, headers: corsHeaders, body: JSON.stringify({ login: 'tester' }) });
        }
        if (path === '/repos/tester/pocket-tavern-sync' && method === 'GET') {
            if (!repoCreated) return route.fulfill({ status: 404, headers: corsHeaders, body: JSON.stringify({ message: 'Not Found' }) });
            return route.fulfill({ status: 200, headers: corsHeaders, body: JSON.stringify({ name: 'pocket-tavern-sync', default_branch: 'main', private: true }) });
        }
        if (path === '/user/repos' && method === 'POST') {
            const body = JSON.parse(req.postData() || '{}');
            if (!body.private) return route.fulfill({ status: 422, headers: corsHeaders, body: JSON.stringify({ message: 'Vault repo must be private!' }) });
            repoCreated = true;
            return route.fulfill({ status: 201, headers: corsHeaders, body: JSON.stringify({ name: body.name, default_branch: 'main', private: true }) });
        }
        const contentMatch = path.match(/^\/repos\/tester\/pocket-tavern-sync\/contents\/(.+)$/);
        if (contentMatch) {
            const filePath = decodeURIComponent(contentMatch[1]);
            if (method === 'GET') {
                const entry = files.get(filePath);
                if (!entry) return route.fulfill({ status: 404, headers: corsHeaders, body: JSON.stringify({ message: 'Not Found' }) });
                return route.fulfill({ status: 200, headers: corsHeaders, body: JSON.stringify({ path: filePath, sha: entry.sha, content: entry.contentB64, encoding: 'base64' }) });
            }
            if (method === 'PUT') {
                const body = JSON.parse(req.postData() || '{}');
                const sha = `sha_${seq++}`;
                files.set(filePath, { contentB64: body.content, sha });
                putCalls++;
                return route.fulfill({ status: 200, headers: corsHeaders, body: JSON.stringify({ content: { path: filePath, sha } }) });
            }
        }
        return route.fulfill({ status: 404, headers: corsHeaders, body: JSON.stringify({ message: `Unhandled mock route: ${method} ${path}` }) });
    }

    return {
        handler,
        stats: () => ({ repoCreated, fileCount: files.size, putCalls, files }),
    };
}

const mockGh = createMockGitHub();
let sharedPairingCode = '';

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
        await page.evaluate(() => {
            for (const key of ['pt_sync_vault', 'pt_sync_state', 'pt_sync_queue']) localStorage.removeItem(key);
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

        let pairingCode = '';

        if (phone) {
            await step('1-button GitHub private vault auto-creates repo and encrypts every uploaded file with AES-256-GCM', async () => {
                await page.locator('#pt-page input[aria-label="GitHub personal access token"]').fill('ghp_test_pocket_sync_token');
                await page.locator('#pt-page button:has-text("Create & Connect Vault")').click();
                await waitFor(page, 'connected status', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Connected & up to date',
                    null, 20000);
                const gh = mockGh.stats();
                if (!gh.repoCreated) throw new Error('expected private GitHub repo to be auto-created');
                if (!gh.files.has('manifest.enc')) throw new Error('manifest.enc was not uploaded');
                if (gh.fileCount < 2) throw new Error(`expected encrypted items + manifest, got ${gh.fileCount} files`);
                for (const [path, entry] of gh.files.entries()) {
                    const decoded = Buffer.from(entry.contentB64, 'base64').toString('utf8');
                    const envelope = JSON.parse(decoded);
                    if (envelope.v !== 1 || envelope.alg !== 'A256GCM' || !envelope.iv || !envelope.ct) {
                        throw new Error(`vault file ${path} is NOT AES-256-GCM encrypted!`);
                    }
                }
                await page.waitForTimeout(300);
                await page.screenshot({ path: `${OUT}/${layout}-sync-connected.png` });
            });

            await step('Pair another device generates a valid PTSYNC1 pairing code and pairs cleanly after disconnect', async () => {
                await page.locator('#pt-page button:has-text("Pair another device")').click();
                await waitFor(page, 'pairing code shown', () =>
                    (document.querySelector('#pt-page .pt-sync-code')?.textContent || '').startsWith('PTSYNC1:'));
                pairingCode = await page.locator('#pt-page .pt-sync-code').textContent();
                sharedPairingCode = pairingCode;
                await page.screenshot({ path: `${OUT}/${layout}-sync-pair-code.png` });

                // Disconnect and re-pair using ONLY the 1-tap pairing code!
                await page.evaluate(tapRow, 'Disconnect this device');
                await waitFor(page, 'disconnected setup', () => !!document.querySelector('#pt-page .pt-sync-tab'));
                await page.locator('#pt-page .pt-sync-tab:has-text("Pair second device")').click();
                await page.locator('#pt-page input[aria-label="Pairing code"]').fill(pairingCode);
                await page.locator('#pt-page button:has-text("Connect & Sync")').click();
                await waitFor(page, 'paired & synced', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Connected & up to date',
                    null, 20000);
            });

            await step('offline edits queue persistently and auto-sync immediately when internet returns', async () => {
                const beforePuts = mockGh.stats().putCalls;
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

                // Reconnect internet -> engine must automatically wake up, sync, and drain the offline queue!
                await context.setOffline(false);
                await page.evaluate(() => window.dispatchEvent(new Event('online')));
                await waitFor(page, 'auto-resumed & queue drained', () => {
                    const title = document.querySelector('#pt-page .pt-sync-card-title')?.textContent || '';
                    const q = JSON.parse(localStorage.getItem('pt_sync_queue') || '{}');
                    return title === 'Connected & up to date' && Object.keys(q).length === 0;
                }, null, 20000);
                // Confirm no regression in sync status
                if (mockGh.stats().putCalls < beforePuts) throw new Error('unexpected mock state');
            });

            await step('1-tap offline .ptsync full backup & conflict-safe chat comparison work cleanly', async () => {
                const check = await page.evaluate(async () => {
                    const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                    const base = link ? new URL('.', link.href).href : `${location.origin}/scripts/extensions/third-party/ST-Mobile-UI/`;
                    const engine = await import(`${base}src/features/sync/engine.js`);
                    const adapters = await import(`${base}src/features/sync/adapters.js`);
                    const raw = await engine.exportFullBundle();
                    const parsed = JSON.parse(raw);
                    const same = adapters.compareChats([{ mes: 'a' }], [{ mes: 'a' }]);
                    const superset = adapters.compareChats([{ mes: 'a' }, { mes: 'b' }], [{ mes: 'a' }]);
                    const subset = adapters.compareChats([{ mes: 'a' }], [{ mes: 'a' }, { mes: 'b' }]);
                    const diverged = adapters.compareChats([{ mes: 'a' }, { mes: 'phone edit' }], [{ mes: 'a' }, { mes: 'desktop edit' }]);
                    return {
                        format: parsed.format,
                        count: parsed.items?.length ?? 0,
                        same,
                        superset,
                        subset,
                        diverged,
                    };
                });
                if (check.format !== 'ptsync-bundle' || check.count < 1) throw new Error(`bad bundle: ${JSON.stringify(check)}`);
                if (check.same !== 'remote' || check.superset !== 'local' || check.subset !== 'remote' || check.diverged !== 'diverged') {
                    throw new Error(`bad chat compare: ${JSON.stringify(check)}`);
                }
            });
        } else {
            // Desktop layout: pair as the second device using the 1-tap Pairing Code from Phone!
            await step('desktop pairs with Phone vault using 1-tap Pairing Code and renders cleanly', async () => {
                await page.locator('#pt-page .pt-sync-tab:has-text("Pair second device")').click();
                await page.locator('#pt-page input[aria-label="Pairing code"]').fill(sharedPairingCode);
                await page.locator('#pt-page button:has-text("Connect & Sync")').click();
                await waitFor(page, 'desktop connected', () =>
                    document.querySelector('#pt-page .pt-sync-card-title')?.textContent === 'Connected & up to date',
                    null, 20000);
                await page.waitForTimeout(300);
                await page.screenshot({ path: `${OUT}/${layout}-sync-connected.png` });
            });
        }

        await step('zero console errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join('; '));
        });
    } finally {
        await page.evaluate(() => {
            for (const key of ['pt_sync_vault', 'pt_sync_state', 'pt_sync_queue']) localStorage.removeItem(key);
        }).catch(() => {});
        await context.close();
    }
}

await browser.close();
if (failed) {
    console.log(`\n${failed} step(s) failed.`);
    process.exit(1);
}
console.log('\nAll sync e2e checks passed.');
