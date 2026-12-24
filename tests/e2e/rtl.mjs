// Arabic (DESIGN.md → Right-to-left): Pocket Tavern's pages and SillyTavern's own run right to left, letters come from the
// Arabic font and join, English names inside keep their order, and English itself never moves. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/rtl.mjs
import { chromium, devices, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/rtl';
mkdirSync(OUT, { recursive: true });
const browser = process.env.ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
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

async function start(layout, language) {
    const context = await browser.newContext(layout === 'phone'
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    // SillyTavern keeps its language in this browser, so nothing is changed for anyone else.
    await page.addInitScript(lang => { try { localStorage.setItem('language', lang); } catch { /* a blank page */ } }, language);
    await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext().characters.length, null, { timeout: 90000 });
    await page.waitForTimeout(3000);
    await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
    const open = async id => {
        await page.evaluate(async to => {
            const url = [...document.querySelectorAll('script[src], link[href]')].map(el => el.src || el.href).find(src => /PocketTavern\/dist\//i.test(src)) ?? performance.getEntriesByType('resource').map(entry => entry.name).find(src => /PocketTavern\/dist\//i.test(src));
            (await import(url.replace(/dist\/.*/, 'dist/testing.js'))).pages.openPage(to);
        }, id);
        await page.waitForTimeout(700);
    };
    return { page, context, open };
}

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    console.log(`\n${layout}:`);
    const { page, context, open } = await start(layout, 'ar-sa');
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });

    await step('Arabic letters come from the Arabic font, with nothing between them', async () => {
        await open('pt-settings');
        const look = await page.evaluate(async () => {
            await document.fonts.ready;
            const title = document.querySelector('#pt-page .pt-list-row-title');
            const place = [...document.querySelectorAll('.pt-ab-title')].find(el => el.checkVisibility());
            return {
                loaded: [...document.fonts].some(face => face.family.includes('Pocket Tavern Arabic') && face.status === 'loaded'),
                family: getComputedStyle(title).fontFamily, spacing: [title, place].map(el => getComputedStyle(el).letterSpacing),
            };
        });
        is(look.loaded && look.family.includes('Pocket Tavern Arabic'), JSON.stringify(look));
        is(look.spacing.every(gap => gap === 'normal' || parseFloat(gap) === 0), `letters are spaced apart: ${look.spacing}`);
        await page.screenshot({ path: `${OUT}/${layout}-settings.png` });
    });

    for (const [id, box] of [['ai-config-button', '#left-nav-panel'], ['sys-settings-button', '#rm_api_block'], ['persona-management-button', '#PersonaManagement'], ['user-settings-button', '#user-settings-block']]) {
        await step(`${box} runs right to left, and stays where the page is`, async () => {
            await open(id);
            const look = await page.evaluate(sel => {
                const panel = document.querySelector(sel);
                const rail = document.getElementById('pt-tabbar').getBoundingClientRect();
                const { left, right } = panel.getBoundingClientRect();
                return { dir: getComputedStyle(panel).direction, align: getComputedStyle(panel).textAlign, left, right, rail: rail.right, wide: panel.scrollWidth - panel.clientWidth };
            }, box);
            is(look.dir === 'rtl' && ['start', 'right'].includes(look.align), JSON.stringify(look));
            is(look.wide <= 1, `it scrolls sideways by ${look.wide}px`);
            is(layout === 'phone' ? look.left >= -1 && look.right <= 391 : Math.abs(look.left - look.rail) < 3, `it is somewhere else: ${JSON.stringify(look)}`);
            await page.screenshot({ path: `${OUT}/${layout}-${id}.png` });
        });
    }

    await step('a list to choose from has its arrow on the left, clear of its words', async () => {
        await open('sys-settings-button');
        const look = await page.evaluate(() => { const style = getComputedStyle(document.getElementById('main_api')); return { at: style.backgroundPositionX, left: parseFloat(style.paddingLeft), right: parseFloat(style.paddingRight) }; });
        is(look.left >= 28 && look.left > look.right, JSON.stringify(look));
    });

    await step('a chat: Arabic from the right, English from the left, each in its own message', async () => {
        await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.selectCharacterById(Math.max(0, c.characters.findIndex(one => one.name === 'Seraphina'))); });
        await page.waitForSelector('#chat .mes .mes_text');
        await page.waitForTimeout(1200);
        const look = await page.evaluate(() => {
            const text = [...document.querySelectorAll('#chat .mes .mes_text')].at(-1);
            const before = text.innerHTML;
            text.innerHTML = '<p>هل تبعك أحد؟</p><p>Did anyone follow you?</p>';
            const box = text.getBoundingClientRect();
            const [ar, en] = [...text.children].map(p => { const range = document.createRange(); range.selectNodeContents(p); return range.getBoundingClientRect(); });
            const mes = text.closest('.mes');
            const picture = mes.querySelector('.mesAvatarWrapper .avatar').getBoundingClientRect();
            const name = mes.querySelector('.name_text').getBoundingClientRect();
            const out = { ar: box.right - ar.right, en: en.left - box.left, gap: picture.left - name.right };
            text.innerHTML = before;
            return out;
        });
        is(look.ar < 24 && look.en < 24, JSON.stringify(look));
        is(look.gap >= 4 && look.gap < 40, `the picture is ${look.gap}px from the name`);
        await page.screenshot({ path: `${OUT}/${layout}-chat.png` });
    });
    await step('no errors from Pocket Tavern', async () => is(!errors.length, errors.join(' | ')));
    await context.close();

    const english = await start(layout, 'en');
    await step('in English nothing is turned round and the Arabic font is not downloaded', async () => {
        await english.open('sys-settings-button');
        const look = await english.page.evaluate(() => ({
            dir: getComputedStyle(document.getElementById('rm_api_block')).direction,
            loaded: [...document.fonts].some(face => face.family.includes('Pocket Tavern Arabic') && face.status !== 'unloaded'),
        }));
        is(look.dir === 'ltr' && !look.loaded, JSON.stringify(look));
    });
    await english.context.close();
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
