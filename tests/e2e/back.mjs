// Back (DESIGN.md → Layouts → Back) and the browser's history, on a phone and on desktop: one step per open page, a slow
// browser never closes a page by itself or leaves SillyTavern, Forward opens nothing, and a reload leaves nothing in the way.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/back.mjs   (ENGINE=webkit for Safari's engine)
import { chromium, devices, webkit } from 'playwright';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const browser = process.env.ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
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

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const { defaultBrowserType, ...pixel } = devices['Pixel 7'];
    const context = await browser.newContext(phone ? { ...pixel, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`) && !/access control checks/.test(error.message)) errors.push(error.message); });
    // How long the browser takes to answer when Pocket Tavern goes back in its history: a busy phone can take seconds.
    await page.addInitScript(() => {
        const go = history.go.bind(history);
        history.go = steps => { const slow = Number(sessionStorage.getItem('slow-back')); if (slow) setTimeout(() => go(steps), slow); else go(steps); };
    });
    const slow = ms => page.evaluate(ms => sessionStorage.setItem('slow-back', ms), ms);
    const ready = async () => {
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext?.().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(4000);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        await page.waitForTimeout(800);
    };
    const shown = () => page.evaluate(() => document.documentElement.dataset.ptPage ?? '');
    const at = want => page.waitForFunction(want => (document.documentElement.dataset.ptPage ?? '') === want, want, { timeout: 5000 })
        .catch(async () => { throw new Error(`on "${await shown()}" of ${page.url()}, not "${want}"`); });
    const depth = () => page.evaluate(() => history.state?.pt ?? 0);
    const press = tab => page.evaluate(tab => { document.querySelector('.pt-tabs-btn')?.click(); document.querySelector(`.pt-tab[data-tab="${tab}"]`).click(); }, tab);
    const open = async () => { if (await shown() !== 'pt-settings') await press('pt-settings'); await at('pt-settings'); };
    // Closed by its own button: the Back arrow on a phone, the lit tab on desktop.
    const close = async () => { if (phone) await page.evaluate(() => document.querySelector('#pt-appbar .pt-ab-back').click()); else await press('pt-settings'); await at(home); };
    const row = title => page.evaluate(title => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === title).click(), title);
    let home = '';
    console.log(`${layout}:`);
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await ready();
        home = await shown();

        await step('Back closes one page at a time', async () => {
            await open();
            await row('Appearance');
            await at('pt-appearance');
            await page.waitForTimeout(500);
            await page.goBack();
            await at('pt-settings');
            await page.waitForTimeout(600);
            await page.goBack();
            await at(home);
        });

        await step('Forward opens nothing, and the next Back still closes one page', async () => {
            await page.goForward();
            await page.waitForTimeout(700);
            await at(home);
            if (await depth()) throw new Error(`${await depth()} entries left`);
            await open();
            await page.waitForTimeout(500);
            await page.goBack();
            await at(home);
            await page.waitForTimeout(600);
        });

        await step('a slow browser closes no page by itself', async () => {
            await open();
            await page.waitForTimeout(400);
            await slow(1500);
            await close();
            await page.waitForTimeout(300);
            await open();
            await page.waitForTimeout(3000);
            await at('pt-settings');
        });

        await step('and never leaves SillyTavern, however often pages open and close', async () => {
            for (let i = 0; i < 4; i++) {
                await close();
                await page.waitForTimeout(350);
                await open();
                await page.waitForTimeout(700);
            }
            await close();
            await page.waitForTimeout(4500);
            await slow(0);
            await at(home);
            if (await depth()) throw new Error(`${await depth()} entries left`);
        });

        await step('after a reload with a page open, Back closes one page at a time', async () => {
            await open();
            await row('Appearance');
            await at('pt-appearance');
            await page.waitForTimeout(500);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await ready();
            await open();
            await row('Appearance');
            await at('pt-appearance');
            await page.waitForTimeout(500);
            await page.goBack();
            await at('pt-settings');
            await page.waitForTimeout(600);
            await page.goBack();
            await at(home);
        });

        await step('no errors from Pocket Tavern', async () => { if (errors.length) throw new Error(errors.join(' | ')); });
    } catch (error) {
        failed++;
        console.log(`  ✗ ${String(error?.message ?? error).split('\n')[0]}`);
    }
    await context.close();
}
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
