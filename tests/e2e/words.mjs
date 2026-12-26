// Pocket Tavern's own words are never cut (DESIGN.md → List rows and groups): its pages in all seven languages, on a
// narrow and a usual phone and on two sizes of desktop. It fails on any title, value, choice, tab, step or button whose
// words end in "…", are clipped, or run past the button they are on. What people wrote themselves may be cut.
// LANGS=ru-ru,ar-sa runs only those. It changes nothing. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/words.mjs
import { chromium, devices } from 'playwright';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const LANGS = (process.env.LANGS || 'en,es-es,pt-pt,ru-ru,zh-cn,ja-jp,ar-sa').split(',');
const SIZES = [['phone', 320, 700], ['phone', 390, 844], ['desktop', 1024, 700], ['desktop', 1440, 900]];
const PAGES = ['pt-settings', 'pt-appearance', 'pt-display', 'pt-interface', 'pt-css', 'pt-pocket', 'pt-about', 'pt-draft', 'pt-create-settings', 'pt-story-settings', 'pt-lore-settings', 'pt-voice', 'pt-sync', 'pt-bars', 'pt-ai', 'pt-lorebooks', 'pt-create'];
/** Pages whose rows open more pages and sheets, looked at too. */
const DEEPER = ['pt-create-settings', 'pt-story-settings'];
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
let failed = 0;

/** Runs in the page: every element of ours whose own words do not fit. */
function cutWords() {
    const out = [];
    for (const element of document.querySelectorAll('#pt-page *, #pt-appbar *, #pt-tabbar *, #pt-sheet *')) {
        if (![...element.childNodes].some(node => node.nodeType === 3 && node.textContent.trim())) continue;
        // People's own words, and help texts that fold to two lines with More.
        if (element.tagName === 'TEXTAREA' || element.closest('[dir="auto"], svg, .pt-chat-row, .pt-pick-card, .pt-help-text') || !element.checkVisibility()) continue;
        const style = getComputedStyle(element);
        const clipped = (style.overflowX !== 'visible' && element.clientWidth && element.scrollWidth > element.clientWidth + 1)
            || (style.overflowY !== 'visible' && element.clientHeight && element.scrollHeight > element.clientHeight + 3);
        const button = element.closest('.pt-button, .pt-segment, .pt-tab, .pt-create-goto');
        let past = false;
        if (button) {
            const range = document.createRange();
            range.selectNodeContents(element);
            const words = range.getBoundingClientRect();
            const box = button.getBoundingClientRect();
            past = words.left < box.left - 1 || words.right > box.right + 1;
        }
        const tab = element.closest('.pt-tab');
        if (tab) past ||= tab.getBoundingClientRect().right > innerWidth + 1 || tab.getBoundingClientRect().left < -1;
        if (clipped || past) out.push(`${element.className || element.tagName} "${element.textContent.trim().slice(0, 60)}"`);
    }
    return out;
}

async function look(lang, [layout, width, height]) {
    const context = await browser.newContext(layout === 'phone'
        ? { ...devices['Pixel 7'], viewport: { width, height }, deviceScaleFactor: 1 }
        : { viewport: { width, height } });
    const page = await context.newPage();
    const found = new Set();
    try {
        await page.addInitScript(value => { try { localStorage.setItem('language', value); } catch { /* not on a page yet */ } }, lang);
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext().characters.length, null, { timeout: 90000 });
        await page.waitForTimeout(3500);
        const close = () => page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        await close();
        const scan = async where => { for (const line of await page.evaluate(cutWords)) found.add(`${where}: ${line}`); };
        const open = async id => {
            await page.evaluate(async to => {
                const url = [...document.querySelectorAll('script[src], link[href]')].map(element => element.src || element.href).find(src => /PocketTavern\/dist\//i.test(src));
                (await import(url.replace(/dist\/.*/, 'dist/testing.js'))).pages.openPage(to);
            }, id);
            await page.waitForTimeout(350);
        };
        const rows = '#pt-page :is(.pt-list-row--picker, .pt-list-row--nav)';
        for (const id of PAGES) {
            await open(id);
            await scan(id);
            if (!DEEPER.includes(id)) continue;
            const count = await page.locator(rows).count();
            for (let index = 0; index < count; index++) {
                await open(id);
                await page.evaluate(([selector, at]) => document.querySelectorAll(selector)[at]?.click(), [rows, index]);
                await page.waitForTimeout(250);
                await scan(`${id}, row ${index + 1}`);
                await close();
                await page.waitForTimeout(150);
            }
        }
    } catch (error) {
        found.add(String(error?.message ?? error).split('\n')[0]);
    } finally {
        await context.close();
    }
    if (found.size) failed++;
    console.log(`  ${found.size ? '✗' : '✓'} ${lang}, ${width} wide: nothing of ours is cut${[...found].map(line => `\n      ${line}`).join('')}`);
}

const jobs = LANGS.flatMap(lang => SIZES.map(size => [lang, size]));
await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await look(...job);
}));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
