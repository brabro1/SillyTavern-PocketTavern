// Retakes the README's pictures in docs/screenshots. The banner shows two of them: run node brand.mjs after.
//   ST_URL=http://127.0.0.1:8131 CHROME_CHANNEL=chrome node screenshots.mjs [name ...]
// Point it at an EMPTY test SillyTavern: showcase.mjs fills it with made-up people first. Nothing it does is saved, and a
// stand-in answers for the AI. Each picture has its own page, so one that fails leaves the others alone.
import { chromium, devices } from 'playwright';
import { fileURLToPath } from 'node:url';
import { seed, skipFirstSteps } from './showcase.mjs';

const ST_URL = process.env.ST_URL ?? 'http://127.0.0.1:8131';
const OUT = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
const only = process.argv.slice(2);
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });

/** What the stand-in AI says to the assistant about Maren. */
const ANSWER = `Maren is easy to like, but **nothing in her card pushes back**. Two changes would help most:

<op type="change" part="personality"><content>Dry and watchful. Gives you a meal before she asks your name, and changes the subject when you thank her. Lies badly, and only about how tired she is.</content></op>
<op type="new" part="opening"><content>*The inn is dark except for one lamp upstairs.* "Don't touch the key," someone says from behind the bar. "Not until you tell me which room you think it opens."</content></op>`;

// It is always evening in the pictures, whenever they are taken.
const behind = (new Date().getUTCHours() - 21 + 24) % 24;
const timezoneId = `Etc/GMT${behind > 12 ? `-${24 - behind}` : `+${behind}`}`;
const PHONE = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId };
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, timezoneId };

/** Opens SillyTavern with these Pocket Tavern settings, for this page only. */
async function open(size, look = {}) {
    const context = await browser.newContext(size);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.route('**/api/settings/get', async route => {
        const response = await route.fetch();
        const body = await response.json();
        const all = JSON.parse(body.settings);
        all.firstRun = false;
        all.main_api = 'openai';
        all.oai_settings = { ...all.oai_settings, chat_completion_source: 'mistralai', mistralai_model: 'mistral-large-latest' };
        Object.assign(all, { username: 'Sam', user_avatar: 'sam.png', tags: [], tag_map: {} });
        all.power_user = { ...all.power_user, charListGrid: true };
        all.extension_settings.mobileUI = { ...all.extension_settings.mobileUI, theme: 'pocket', whatsNewSeen: true, ...look };
        body.settings = JSON.stringify(all);
        await route.fulfill({ response, json: body });
    });
    // SillyTavern's own example character stays out of the pictures.
    await page.route('**/api/characters/all', async route => {
        const response = await route.fetch();
        await route.fulfill({ response, json: (await response.json()).filter(one => one.name !== 'Seraphina') });
    });
    await page.route('**/api/settings/save', route => route.fulfill({ json: { result: 'ok' } }));
    await page.route(/\/api\/chats\/(group\/)?save/, route => route.fulfill({ json: { ok: true } }));
    await page.route('**/api/backends/chat-completions/generate', route => route.fulfill({ json: { choices: [{ message: { content: ANSWER } }] } }));
    await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(off => (off || document.documentElement.classList.contains('pt-on')) && globalThis.SillyTavern?.getContext?.().characters.length, look.enabled === false, { timeout: 90000 });
    await page.waitForTimeout(3500);
    await page.evaluate(async () => {
        document.querySelector('#pt-sheet .pt-overlay-close')?.click();
        (await import('/script.js')).setOnlineStatus('Connected');
    });
    await page.waitForTimeout(400);
    return page;
}
const settle = async (page, ms = 900) => {
    await page.waitForTimeout(ms);
    await page.evaluate(() => document.getAnimations().forEach(animation => { try { animation.finish(); } catch { /* it repeats */ } }));
    await page.waitForTimeout(150);
};
const go = (page, id) => page.evaluate(async id => {
    const index = performance.getEntriesByType('resource').map(entry => entry.name).find(name => /\/dist\/index\.js/.test(name));
    (await import(index.replace(/index\.js.*/, 'testing.js'))).pages.openPage(id);
}, id).then(() => settle(page));
const chatWith = async (page, name) => {
    await page.evaluate(async name => {
        const context = SillyTavern.getContext();
        await context.selectCharacterById(String(context.characters.findIndex(one => one.name === name)));
    }, name);
    await page.waitForFunction(() => document.querySelectorAll('#chat .mes').length > 1);
    await settle(page, 1300);
    await page.evaluate(() => document.getElementById('chat').scrollTo(0, 1e9));
};
const chatMenu = async (page, row) => {
    await page.evaluate(() => [...document.querySelectorAll('.pt-ab-desk-menu, .pt-ab-menu')].find(one => one.checkVisibility()).click());
    await page.locator('#pt-sheet .pt-list-row', { hasText: row }).first().click();
    await settle(page);
};
const row = async (page, name) => { await page.locator('#pt-page .pt-list-row', { hasText: name }).first().click(); await settle(page); };
const room = page => page.evaluate(() => {
    document.querySelector('#bg_menu_content .bg_example[bgfile="The Last Lantern.jpg"]')?.click();
});

const maren = async (size, look) => { const page = await open(size, look); await chatWith(page, 'Maren Holt'); return page; };
const PICTURES = {
    recent: () => open(PHONE),
    chat: () => maren(PHONE),
    characters: async () => { const page = await open(PHONE); await page.locator('.pt-tab[data-tab="rightNavHolder"]').click(); return page; },
    assistant: async () => {
        const page = await open(PHONE);
        await page.locator('.pt-tab[data-tab="rightNavHolder"]').click();
        await settle(page);
        await page.evaluate(() => [...document.querySelectorAll('#rm_print_characters_block .character_select')].find(one => one.textContent.includes('Maren Holt')).click());
        await settle(page);
        await page.locator('#pt-page .pt-icon-button[aria-label="More actions"]').first().click();
        await page.locator('#pt-sheet .pt-list-row', { hasText: 'Ask the assistant' }).click();
        await settle(page);
        await page.locator('.pt-assist-starts .pt-button').first().click();
        await page.locator('.pt-assist-card').first().waitFor();
        await settle(page);
        return page;
    },
    'character-page': async () => {
        const page = await open(PHONE);
        await page.locator('.pt-tab[data-tab="rightNavHolder"]').click();
        await settle(page);
        await page.evaluate(() => [...document.querySelectorAll('#rm_print_characters_block .character_select')].find(one => one.textContent.includes('Maren Holt')).click());
        return page;
    },
    scene: async () => { const page = await maren(PHONE); await chatMenu(page, 'Scene view'); return page; },
    story: async () => { const page = await maren(PHONE); await go(page, 'pt-story'); return page; },
    texts: async () => { const page = await maren(PHONE); await chatMenu(page, 'Text'); return page; },
    'lorebook-entries': async () => { const page = await open(PHONE); await page.locator('.pt-tab[data-tab="pt-lorebooks"]').click(); await settle(page); await row(page, 'The north road'); return page; },
    'picture-first': async () => open(PHONE, { uiStyle: 'pictures', adaptiveAccent: true }),
    'bar-themes': async () => { const page = await open(PHONE, { bars: 'mountains' }); await go(page, 'pt-bars'); return page; },
    light: () => maren(PHONE, { theme: 'paper' }),
    before: async () => { const page = await maren(PHONE, { enabled: false }); return page; },
    desktop: async () => { const page = await maren(DESK); await page.locator('.pt-tab[data-tab="rightNavHolder"]').click(); return page; },
    'desktop-bars': async () => { const page = await maren(DESK, { bars: 'aurora' }); await room(page); return page; },
};

const first = await browser.newPage();
await skipFirstSteps(first);
await first.goto(ST_URL);
await first.waitForFunction(() => globalThis.SillyTavern?.getContext?.().characters.length, null, { timeout: 90000 });
if (!await first.evaluate(() => SillyTavern.getContext().characters.some(one => one.name === 'Maren Holt'))) await seed(first);
await first.close();

const jobs = Object.entries(PICTURES).map(([name, take]) => [name, take, `${OUT}${name}.jpg`]).filter(([name]) => !only.length || only.includes(name));
let failed = 0;
const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
        const [name, take, path] = job;
        let page;
        try {
            page = await take();
            await page.evaluate(() => { document.activeElement?.blur(); document.querySelectorAll('#toast-container').forEach(one => one.remove()); });
            await settle(page, 1300);
            await page.screenshot({ path, type: 'jpeg', quality: 86 });
            console.log(`  ✓ ${name}`);
        } catch (error) {
            failed++;
            await page?.screenshot({ path: fileURLToPath(new URL(`results/failed-${name}.png`, import.meta.url)) }).catch(() => {});
            console.log(`  ✗ ${name}: ${String(error.message).split('\n')[0]}`);
        } finally {
            await page?.context().close();
        }
    }
};
await Promise.all([work(), work(), work()]);
await browser.close();
console.log('\nLook at every picture, then run node brand.mjs to redraw the banner.');
process.exit(failed ? 1 : 0);
