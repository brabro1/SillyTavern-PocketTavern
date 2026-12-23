// TauriTavern, the app around SillyTavern (src/compat/tauritavern.ts), with its parts that Pocket Tavern answers to played
// by this test: Back on Android, its page movement, and its option that takes closed pages out of the document. In a plain
// SillyTavern; it changes no data. To test in the app itself, run the other suites there.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/tauritavern.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/tauritavern';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
let failed = 0;
async function step(name, run) {
    try {
        await run();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        failed++;
        console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n')[0]}`);
    }
}
const is = (value, what) => { if (!value) throw new Error(what); };

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    await page.addInitScript(() => {
        window.__TAURITAVERN__ = {};
        // Its own answer to Back closes the chat, whatever is open.
        window.__TAURITAVERN_HANDLE_BACK__ = window.__theirBack = () => { window.__theirs = (window.__theirs ?? 0) + 1; return true; };
        // Its panel runtime: a page's inside leaves the document while the page is closed.
        const slots = new Map();
        window.__TAURITAVERN_PANEL_RUNTIME__ = {
            register(slot) { slots.set(slot.id, { ...slot, visible: !!slot.initialVisible }); },
            setVisible(id, visible) { if (!slots.has(id)) throw new Error(`${id}: slot not found`); slots.get(id).visible = visible; },
            reconcile() { for (const slot of slots.values()) (slot.visible ? slot.hydrate : slot.dehydrate)(); },
        };
        window.__theirRuntime = { ...window.__TAURITAVERN_PANEL_RUNTIME__ };
    });

    console.log(`\n${layout}:`);
    await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext().characters.length, null, { timeout: 90000 });
    await page.waitForTimeout(3500);
    await page.evaluate(() => {
        document.querySelectorAll('dialog.popup[open] .popup-button-cancel').forEach(button => button.click());
        document.querySelector('#pt-sheet .pt-overlay-close')?.click();
        // How it opens and closes SillyTavern's pages, and where it hides the message box.
        document.head.append(Object.assign(document.createElement('style'), { textContent: `
            .drawer-content:is(.openDrawer, .closedDrawer) { transition: translate 250ms, clip-path 250ms; }
            .drawer-content.closedDrawer { clip-path: inset(0 0 100%); }
            .drawer-content.openDrawer { clip-path: inset(0 0 1px); translate: 0 1px; }` }));
    });
    const mode = value => page.evaluate(to => {
        const select = document.getElementById('pt_mode');
        select.value = to;
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
    const started = await page.evaluate(() => document.getElementById('pt_mode').value);
    const back = async () => {
        const answer = await page.evaluate(() => window.__TAURITAVERN_HANDLE_BACK__());
        await page.waitForTimeout(700);
        return answer;
    };
    const tab = async id => { await page.evaluate(name => document.querySelector(`.pt-tab[data-tab="${name}"]`).click(), id); await page.waitForTimeout(700); };
    const where = () => page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', chat: !!SillyTavern.getContext().getCurrentChatId(), sheet: !!document.getElementById('pt-sheet'), theirs: window.__theirs ?? 0 }));

    try {
        await step('Back closes one thing at a time: a menu, a page, then the chat; from Chats it leaves the app', async () => {
            await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.selectCharacterById(c.characters.findIndex(character => character.name === 'Seraphina')); });
            await page.waitForTimeout(1500);
            is((await where()).chat, 'no chat is open');
            await page.evaluate(() => [...document.querySelectorAll('.pt-ab-menu')].find(button => button.checkVisibility()).click());
            await page.waitForFunction(() => !!document.getElementById('pt-sheet'));
            is(await back() === true, 'Back did nothing with the menu open');
            let now = await where();
            is(!now.sheet && now.chat, `after the menu: ${JSON.stringify(now)}`);
            if (!phone) {
                await tab('rightNavHolder');
                is(await back() === true, 'Back did nothing with a page open');
                now = await where();
                is(now.page !== 'rightNavHolder' && now.chat, `after the page: ${JSON.stringify(now)}`);
            }
            is(await back() === true, 'Back did nothing in the chat');
            now = await where();
            is(!now.chat || now.page === 'pt-chats', `after the chat: ${JSON.stringify(now)}`);
            is(await back() === false, 'Back on Chats did not leave the app');
            is(!(await where()).theirs, 'the app answered too');
        });

        await step("SillyTavern's pages open without the app's own movement", async () => {
            await tab('rightNavHolder');
            const look = await page.evaluate(() => { const style = getComputedStyle(document.getElementById('right-nav-panel')); return { clip: style.clipPath, translate: style.translate }; });
            is(look.clip === 'none' && look.translate === 'none', JSON.stringify(look));
            await page.screenshot({ path: `${OUT}/${layout}-characters.png` });
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-chats"], .pt-tab[data-tab="chat"]').click());
            await page.waitForTimeout(500);
        });

        const inside = () => page.evaluate(() => !!document.getElementById('themes'));
        await step('its Panel Runtime: closed pages keep their controls while Pocket Tavern is on, and are its own again when it is off', async () => {
            // Registered as the app does it, once SillyTavern has started.
            await page.evaluate(() => {
                const host = document.getElementById('user-settings-block');
                const inner = document.getElementById('user-settings-block-content');
                const place = document.createComment('');
                inner.after(place);
                const runtime = window.__TAURITAVERN_PANEL_RUNTIME__;
                runtime.register({ id: 'panel:user-settings-block', element: host, initialVisible: false, hydrate: () => { if (!inner.isConnected) place.before(inner); }, dehydrate: () => inner.remove() });
                runtime.reconcile();
            });
            is(await inside(), 'the page lost its controls as the app started');
            await page.evaluate(() => { const runtime = window.__TAURITAVERN_PANEL_RUNTIME__; runtime.setVisible('panel:user-settings-block', false); runtime.reconcile(); });
            is(await inside(), 'the page lost its controls when it closed');
            await mode('never');
            await page.waitForFunction(() => !document.documentElement.classList.contains('pt-on'));
            is(!await inside(), 'the app did not get its page back');
            const theirs = await page.evaluate(() => window.__TAURITAVERN_HANDLE_BACK__ === window.__theirBack && window.__TAURITAVERN_PANEL_RUNTIME__.setVisible === window.__theirRuntime.setVisible && window.__TAURITAVERN_PANEL_RUNTIME__.register === window.__theirRuntime.register && !document.querySelector('.pt-holder'));
            is(theirs, 'something of Pocket Tavern is left in the app');
            await mode('always');
            await page.waitForFunction(() => document.documentElement.classList.contains('pt-on'));
            is(await inside(), 'the controls did not come back with Pocket Tavern');
        });

        await step('no errors from Pocket Tavern', async () => is(!errors.length, errors.join(' | ')));
    } finally {
        await mode(started);
        await page.waitForTimeout(2000);
        await context.close();
    }
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
