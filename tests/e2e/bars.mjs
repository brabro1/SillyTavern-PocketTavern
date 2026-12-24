// Bar themes (DESIGN.md → Bar themes), on a phone and on desktop: a ready-made one runs through the menu and the top bar and
// leaves the pages alone, the switches, words that read, Find themes and a Firefox theme put on (Mozilla is a stand-in here:
// nothing goes out), its movement, a picture and a shared file opened, the editor live, the whole look's file, deleting with
// its pictures, and nothing left behind when Pocket Tavern turns off.
// Test SillyTavern only; everything it makes is removed and the settings are put back in a `finally`.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/bars.mjs   (ENGINE=webkit for Safari's engine, LAYOUT=phone for one)
import * as playwright from 'playwright';
import { mkdirSync } from 'node:fs';
import { deflateRawSync, deflateSync, crc32 } from 'node:zlib';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8123';
const ENGINE = process.env.ENGINE || 'chromium';
const OUT = 'results/bars';
mkdirSync(OUT, { recursive: true });
const browser = await playwright[ENGINE].launch({ channel: ENGINE === 'chromium' ? process.env.CHROME_CHANNEL || undefined : undefined });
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
const want = (ok, label, got) => { if (!ok) throw new Error(`${label}: ${JSON.stringify(got)}`); };

// -- A made-up Firefox theme: two pictures (one moves) and colours, in a zip ----------------------------------------------

const u32 = value => { const out = Buffer.alloc(4); out.writeUInt32BE(value >>> 0); return out; };
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); return Buffer.concat([u32(data.length), body, u32(crc32(body))]); };
function png(w, h, paint, moving = false) {
    const frame = turn => deflateSync(Buffer.concat(Array.from({ length: h }, (_, y) => Buffer.concat([Buffer.from([0]), ...Array.from({ length: w }, (__, x) => Buffer.from(paint(x, y, turn)))]))));
    const control = at => Buffer.concat([u32(at), u32(w), u32(h), u32(0), u32(0), Buffer.from([0, 10, 0, 100, 0, 0])]);
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.concat([u32(w), u32(h), Buffer.from([8, 2, 0, 0, 0])])),
        ...(moving ? [chunk('acTL', Buffer.concat([u32(2), u32(0)])), chunk('fcTL', control(0))] : []), chunk('IDAT', frame(0)),
        ...(moving ? [chunk('fcTL', control(1)), chunk('fdAT', Buffer.concat([u32(2), frame(1)]))] : []), chunk('IEND', Buffer.alloc(0)),
    ]);
}
function zip(files) {
    const [parts, index] = [[], []];
    let at = 0;
    for (const [name, data] of Object.entries(files)) {
        const packed = deflateRawSync(data);
        const head = Buffer.alloc(26);
        head.writeUInt16LE(20, 0); head.writeUInt16LE(8, 4); head.writeUInt32LE(crc32(data), 10); head.writeUInt32LE(packed.length, 14); head.writeUInt32LE(data.length, 18); head.writeUInt16LE(name.length, 22);
        const local = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), head, Buffer.from(name), packed]);
        const place = Buffer.alloc(14);
        place.writeUInt32LE(at, 10);
        index.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), head, place, Buffer.from(name)]));
        parts.push(local);
        at += local.length;
    }
    const list = Buffer.concat(index);
    const end = Buffer.alloc(18);
    end.writeUInt16LE(index.length, 4); end.writeUInt16LE(index.length, 6); end.writeUInt32LE(list.length, 8); end.writeUInt32LE(at, 12);
    return Buffer.concat([...parts, list, Buffer.from([0x50, 0x4b, 5, 6]), end]);
}
// Bright and dark side by side, with grain so it is saved as a file: hard to read on.
const grain = (x, y) => (Math.imul(x * 374761 + y * 668265 + 7, 1274126177) >>> 13) % 30;
const theme = zip({
    'manifest.json': Buffer.from(JSON.stringify({ manifest_version: 2, name: 'Test sky', version: '1', theme: {
        colors: { frame: [20, 24, 60], tab_background_text: '#8890a8', toolbar_text: 'rgb(150,150,170)', tab_line: 'orange', toolbar: 'rgba(0,0,0,.2)' },
        images: { theme_frame: 'corner.png', additional_backgrounds: ['wide.png'] },
        properties: { additional_backgrounds_alignment: ['left top'], additional_backgrounds_tiling: ['repeat'] },
    } })),
    'corner.png': png(40, 40, () => [200, 40, 40]),
    'wide.png': png(160, 120, (x, y, turn) => { const g = grain(x + turn * 9, y); return x % 40 < 20 ? [225 + g, 220 + g, 160 + g] : [12 + g, 12 + g, 40 + g]; }, true),
});
const shelf = { count: 1, next: null, results: [{
    id: 4242, name: { 'en-US': '<b>Test sky</b>' }, authors: [{ name: 'Somebody' }], url: 'https://addons.mozilla.org/en-US/firefox/addon/test-sky/', average_daily_users: 12,
    previews: [], current_version: { license: { name: { 'en-US': 'Test licence' } }, file: { url: 'https://addons.mozilla.org/firefox/downloads/file/4242/test-sky.xpi', size: theme.length } },
}, { id: 5, name: 'From elsewhere', authors: [], url: 'https://example.com/', previews: [], current_version: { file: { url: 'https://example.com/x.xpi' } } }] };

// -- On the page -----------------------------------------------------------------------------------------------------------

const KEYS = ['bars', 'customBars', 'barsMenu', 'barsTop', 'barsMove', 'motion', 'theme', 'themeBackdrop'];
const ui = page => page.evaluate(() => JSON.parse(JSON.stringify(SillyTavern.getContext().extensionSettings.mobileUI)));
const waitFor = (page, label, fn, arg, timeout = 10000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => { throw new Error(`${label}: ${JSON.stringify(await page.evaluate(() => ({ page: document.getElementById('pt-page')?.dataset.page, toasts: document.getElementById('toast-container')?.textContent, html: document.documentElement.className.match(/pt-bars\S*/g) })))}`); });
const open = async (page, id) => {
    await page.evaluate(async want => { const link = [...document.querySelectorAll('link[href*="dist/style.css"]')].at(-1); (await import(new URL('testing.js', link.href).href)).pages.openPage(want); }, id);
    await waitFor(page, id, want => document.getElementById('pt-page')?.dataset.page === want, id);
    await page.waitForTimeout(350);
};
const row = (page, title) => page.locator('#pt-page .pt-list-row').filter({ has: page.locator('.pt-list-row-title', { hasText: new RegExp(`^${title}$`) }) });
const tap = async (page, title) => { const found = row(page, title); await (await found.locator('.pt-list-row-main').count() ? found.locator('.pt-list-row-main') : found).first().click(); };
const toggle = async (page, title) => { await row(page, title).first().locator('input[type="checkbox"], [role="switch"], button').first().evaluate(one => one.click()); await page.waitForTimeout(150); };
const menu = (page, label) => page.locator('#pt-sheet .pt-menu-row', { hasText: label }).first().click();
/** What the bars show: the picture and the colour of each that can be seen. */
const bars = page => page.evaluate(() => {
    const shown = [...document.querySelectorAll('.pt-tabbar, .pt-appbar, .pt-ab-main, .pt-ab-panel-slot, .pt-ab-desk-chat, .pt-home-title')].filter(one => one.getClientRects().length);
    const look = one => { const style = getComputedStyle(one); return { is: one.className.split(' ')[0], image: style.backgroundImage, color: style.backgroundColor, at: style.backgroundPosition }; };
    const all = shown.map(look);
    const desk = document.documentElement.classList.contains('pt-desktop');
    return { menu: all.find(one => one.is === 'pt-tabbar'), top: all.filter(one => one.is !== 'pt-tabbar' && (desk ? one.is !== 'pt-appbar' : one.is === 'pt-appbar')), css: !!document.getElementById('pt-bars-css'), page: getComputedStyle(document.getElementById('pt-page')).backgroundColor };
});
const pictures = theme => theme.layers.flatMap(layer => [layer.src, layer.still ?? '']).filter(src => src.includes('user/images/'));
/** What a file that is saved holds. TauriTavern saves files itself, so it is read where it is made. */
const saves = async (page, press) => {
    await page.evaluate(() => {
        const make = URL.createObjectURL;
        globalThis.ptSaved = null;
        URL.createObjectURL = blob => { if (blob.type === 'application/json') { globalThis.ptSaved = blob.text(); URL.createObjectURL = make; } return make.call(URL, blob); };
    });
    await press();
    await waitFor(page, 'a file', () => !!globalThis.ptSaved);
    return page.evaluate(() => globalThis.ptSaved);
};
const status = (page, src) => page.evaluate(async src => { const answer = await fetch(src, { cache: 'no-store' }); return answer.ok && /^image/.test(answer.headers.get('content-type') ?? ''); }, src);
const pickFile = async (page, file, press) => { const [chooser] = await Promise.all([page.waitForEvent('filechooser'), press()]); await chooser.setFiles(file); };

for (const layout of ['phone', 'desktop'].filter(one => !process.env.LAYOUT || process.env.LAYOUT === one)) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone ? { ...playwright.devices[ENGINE === 'webkit' ? 'iPhone 13' : 'Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const asked = [];
    await context.route('https://addons.mozilla.org/**', route => {
        asked.push(route.request().url());
        const headers = { 'access-control-allow-origin': '*' };
        return /search/.test(route.request().url()) ? route.fulfill({ json: shelf, headers }) : route.fulfill({ body: theme, contentType: 'application/x-xpinstall', headers });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    page.on('console', message => { if (message.type() === 'error' && message.text().includes('[Pocket Tavern]')) errors.push(message.text()); });
    console.log(`${layout}:`);
    let saved = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext?.().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(4000);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        const all = await ui(page);
        saved = Object.fromEntries(KEYS.map(key => [key, all[key]]));
        await page.evaluate(() => Object.assign(SillyTavern.getContext().extensionSettings.mobileUI, { bars: '', customBars: [], barsMenu: true, barsTop: true, barsMove: true, motion: 'smooth' }));

        await step('Appearance has Bar themes; a ready-made one runs through the menu and the top bar, and the page keeps its colour', async () => {
            await open(page, 'pt-appearance');
            await tap(page, 'Bar themes');
            await waitFor(page, 'the page', () => document.getElementById('pt-page')?.dataset.page === 'pt-bars');
            const before = await bars(page);
            want(!before.css, 'nothing before', before);
            await page.locator('[data-bars="starfield"]').click();
            await waitFor(page, 'on', () => document.documentElement.classList.contains('pt-bars-menu') && document.documentElement.classList.contains('pt-bars-top'));
            const now = await bars(page);
            want(/data:image/.test(now.menu.image) && now.top.length && now.top.every(one => /data:image/.test(one.image) && one.color === now.menu.color), 'every bar', now);
            want(now.page === before.page, 'the page', [before.page, now.page]);
            // One picture: each bar shows the part of it that is behind it.
            want(new Set([now.menu, ...now.top].map(one => one.at)).size > 1, 'places', now);
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${OUT}/${layout}-ready.png` });
        });

        await step('Words on every ready-made one read on its own colour', async () => {
            const low = [];
            for (const id of await page.evaluate(() => [...document.querySelectorAll('[data-bars]')].map(one => one.dataset.bars).filter(Boolean))) {
                await page.locator(`[data-bars="${id}"]`).click();
                await waitFor(page, id, want => SillyTavern.getContext().extensionSettings.mobileUI.bars === want, id);
                const ratio = await page.evaluate(() => {
                    const light = color => { const [r, g, b] = color.match(/[\d.]+/g).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
                    const bar = document.querySelector('.pt-tabbar');
                    const under = light(getComputedStyle(bar).backgroundColor);
                    return Math.min(...[...bar.querySelectorAll('.pt-tab-label')].map(one => { const over = light(getComputedStyle(one).color); return (Math.max(over, under) + 0.05) / (Math.min(over, under) + 0.05); }));
                });
                if (ratio < 4.4) low.push(`${id} ${ratio.toFixed(1)}`);
            }
            want(!low.length, 'too low', low);
        });

        await step('On the menu, On the top bar and Moving pictures each do their part', async () => {
            await page.locator('[data-bars="starfield"]').click();
            await toggle(page, 'On the menu');
            let now = await bars(page);
            want(!/data:image/.test(now.menu.image) && now.top.every(one => /data:image/.test(one.image)), 'only the top bar', now);
            await toggle(page, 'On the menu');
            await toggle(page, 'On the top bar');
            now = await bars(page);
            want(/data:image/.test(now.menu.image) && now.top.every(one => !/data:image/.test(one.image)), 'only the menu', now);
            await toggle(page, 'On the top bar');
            const glow = () => page.evaluate(() => getComputedStyle(document.querySelector('.pt-tabbar'), '::before').animationName);
            want(await glow() === 'pt-bar-glow', 'twinkles', await glow());
            await toggle(page, 'Moving pictures');
            want(await glow() === 'none', 'stands still', await glow());
            await toggle(page, 'Moving pictures');
        });

        await step('Find themes asks Mozilla only once it is open; one tap puts a theme on, with its pictures saved here', async () => {
            want(!asked.length, 'before it opens', asked);
            await tap(page, 'Find themes');
            const card = page.locator('.pt-bar-card');
            await card.first().waitFor();
            want(await card.count() === 1, 'only those from Mozilla', await card.count());
            want(await page.locator('.pt-bar-card-name').textContent() === '<b>Test sky</b>', 'a name is text', await page.locator('.pt-bar-card-name').innerHTML());
            await page.locator('#pt-page input[type="search"]').fill('sky');
            await waitFor(page, 'searched', () => document.querySelectorAll('.pt-bar-card').length === 1);
            for (let i = 0; i < 40 && !asked.some(url => /[?&]q=sky/.test(url)); i++) await page.waitForTimeout(100);
            want(asked.some(url => /[?&]q=sky/.test(url)), 'the words', asked);
            await page.waitForTimeout(400);
            await card.first().click();
            await waitFor(page, 'on', () => SillyTavern.getContext().extensionSettings.mobileUI.bars.startsWith('bars:'));
            const mine = (await ui(page)).customBars[0];
            want(mine.name === '<b>Test sky</b>' && mine.author === 'Somebody' && mine.license === 'Test licence' && mine.layers.length === 2, 'kept', mine);
            want(mine.layers[0].align === 'right' && mine.layers[0].tile === 'none' && mine.layers[1].tile === 'both' && mine.layers[1].still, 'laid as in Firefox', mine.layers);
            want(mine.veil > 0.1, 'more of the colour where words would not read', mine.veil);
            const files = pictures(mine);
            want(files.length && files.every(src => src.replace(/^\//, '').startsWith('user/images/pocket-tavern/')), 'files', files);
            for (const src of files) want(await status(page, src), 'saved', src);
            const now = await bars(page);
            want(now.menu.image.includes(mine.layers[1].src.split('/').at(-1).slice(0, 40)), 'in the menu', now.menu.image.slice(0, 200));
            await waitFor(page, 'marked', () => document.querySelector('.pt-bar-card')?.getAttribute('aria-pressed') === 'true');
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${OUT}/${layout}-find.png` });
        });

        await step('A moving picture stands still when Moving pictures is off', async () => {
            const { layers } = (await ui(page)).customBars[0];
            const shows = src => page.evaluate(name => document.getElementById('pt-bars-css').textContent.includes(name), src);
            want(await shows(layers[1].src), 'moving', layers[1].src.slice(0, 80));
            await open(page, 'pt-bars');
            await toggle(page, 'Moving pictures');
            want(await shows(layers[1].still) && !await shows(layers[1].src), 'still', layers[1]);
            await toggle(page, 'Moving pictures');
            want(await shows(layers[1].src), 'moving again', layers[1]);
        });

        await step('The editor changes it live: strength, colour, name; several pictures keep their places', async () => {
            await tap(page, 'Edit <b>Test sky</b>');
            await waitFor(page, 'editor', () => document.getElementById('pt-page')?.dataset.page === 'pt-bars-edit');
            want(!await page.locator('#pt-page .pt-segment').count(), 'no way to lay several', await page.locator('#pt-page .pt-segment').count());
            await page.locator('#pt-page [data-role="color"] input').evaluate(one => { one.value = '#203050'; one.dispatchEvent(new Event('input', { bubbles: true })); one.dispatchEvent(new Event('change', { bubbles: true })); });
            await waitFor(page, 'colour', () => getComputedStyle(document.querySelector('.pt-tabbar')).backgroundColor === 'rgb(32, 48, 80)');
            await page.locator('#pt-page input[aria-label="Theme name"]').fill('My sky');
            await page.locator('#pt-page input[aria-label="Theme name"]').press('Tab');
            await page.locator('#pt-page input[type="range"]').evaluate(one => { one.value = '80'; one.dispatchEvent(new Event('input', { bubbles: true })); one.dispatchEvent(new Event('change', { bubbles: true })); });
            const [mine] = (await ui(page)).customBars;
            want(mine.name === 'My sky' && mine.veil === 0.8 && mine.color === '#203050', 'saved', mine);
            await waitFor(page, 'how well it reads', () => /^\d/.test(document.querySelector('#pt-page .pt-contrast')?.textContent ?? ''));
            await page.screenshot({ path: `${OUT}/${layout}-editor.png` });
        });

        await step('A picture becomes a theme, and the editor lays it another way', async () => {
            await open(page, 'pt-bars');
            const wide = png(900, 500, (x, y) => [40 + grain(x, y), 90 + Math.floor(y / 5), 120 + Math.floor(x / 9)]);
            await tap(page, 'Make your own');
            await pickFile(page, { name: 'Lake.png', mimeType: 'image/png', buffer: wide }, () => menu(page, 'From a picture'));
            await waitFor(page, 'made', () => SillyTavern.getContext().extensionSettings.mobileUI.customBars.length === 2);
            await waitFor(page, 'opens to edit', () => document.getElementById('pt-page')?.dataset.page === 'pt-bars-edit');
            let mine = (await ui(page)).customBars[1];
            want(mine.name === 'Lake' && mine.layers.length === 1 && mine.layers[0].fill, 'fills the window', mine);
            await page.locator('#pt-page .pt-segment[data-value="repeat"]').click();
            await page.waitForTimeout(300);
            mine = (await ui(page)).customBars[1];
            want(!mine.layers[0].fill && mine.layers[0].tile === 'both', 'repeats', mine.layers);
        });

        await step('A theme shared as a file comes back the same; a file that is none says so', async () => {
            await page.locator('#pt-page [aria-label="More actions"]').click();
            const text = await saves(page, () => menu(page, 'Export as a file'));
            want(JSON.parse(text).theme.layers[0].src.startsWith('data:image/'), 'its picture inside', text.slice(0, 200));
            await open(page, 'pt-bars');
            await pickFile(page, { name: 'lake.json', mimeType: 'application/json', buffer: Buffer.from(text) }, () => tap(page, 'Open a file'));
            await waitFor(page, 'added', () => SillyTavern.getContext().extensionSettings.mobileUI.customBars.length === 3);
            const list = (await ui(page)).customBars;
            const plain = ({ id, layers, ...rest }) => JSON.stringify([rest, layers.map(({ src, still, ...layer }) => layer)]);
            want(pictures(list[1]).length && pictures(list[2]).length, 'saved as files', list[2].layers);
            want(plain(list[1]) === plain(list[2]) && list[1].layers[0].src !== list[2].layers[0].src, 'the same', [list[1], list[2]]);
            const hostile = { pocketTavern: 'bars', version: 1, theme: { name: '<img src=x onerror=alert(1)>', color: 'red; } body { display: none', shade: 'linear-gradient(red, url(https://example.com/x))', layers: [{ src: 'https://example.com/x.png' }, { src: 'user/images/a.png' }], link: 'javascript:alert(1)' } };
            await pickFile(page, { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(hostile)) }, () => tap(page, 'Open a file'));
            await waitFor(page, 'added', () => SillyTavern.getContext().extensionSettings.mobileUI.customBars.length === 4);
            const bad = (await ui(page)).customBars[3];
            want(!bad.layers.length && !bad.shade && !bad.link && /^#[0-9a-f]{6}$/.test(bad.color), 'nothing from elsewhere', bad);
            await pickFile(page, { name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('hello') }, () => tap(page, 'Open a file'));
            await waitFor(page, 'says so', () => /can't be opened/.test(document.getElementById('toast-container')?.textContent ?? ''));
            want((await ui(page)).customBars.length === 4, 'nothing added', 0);
        });

        await step('Export everything holds them, and Import brings them back', async () => {
            await open(page, 'pt-appearance');
            const look = JSON.parse(await saves(page, () => tap(page, 'Export everything')));
            want(look.bars.length === 4 && look.bars[1].theme.layers[0].src.startsWith('data:image/'), 'in the file', look.bars?.length);
            await tap(page, 'Import');
            await pickFile(page, { name: 'look.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ pocketTavern: 'customize', version: 1, bars: [look.bars[1]] })) }, () => menu(page, 'From a file'));
            await waitFor(page, 'back', () => SillyTavern.getContext().extensionSettings.mobileUI.customBars.length === 5);
        });

        await step('Deleting one takes its pictures with it, and leaves those of the others', async () => {
            await open(page, 'pt-bars');
            const list = (await ui(page)).customBars;
            await page.locator(`[data-bars="${list[2].id}"]`).click();
            await tap(page, 'Edit Lake');
            await page.waitForTimeout(400);
            await page.locator('#pt-page [aria-label="More actions"]').click();
            await menu(page, 'Delete');
            await page.locator('dialog[open] .popup-button-ok').click();
            await waitFor(page, 'gone', () => SillyTavern.getContext().extensionSettings.mobileUI.customBars.length === 4);
            await waitFor(page, 'off', () => !document.getElementById('pt-bars-css'));
            for (let i = 0; i < 30 && await status(page, pictures(list[2])[0]); i++) await page.waitForTimeout(100);
            want(!await status(page, pictures(list[2])[0]), 'its picture', pictures(list[2]));
            want(await status(page, pictures(list[1])[0]), "the other's", pictures(list[1]));
        });

        await step('Off, nothing is left on the page', async () => {
            await open(page, 'pt-bars');
            await page.locator('[data-bars="aurora"]').click();
            await waitFor(page, 'on', () => !!document.getElementById('pt-bars-css'));
            const color = await page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.content);
            await open(page, 'pt-pocket');
            await tap(page, 'Use SillyTavern for now');
            await waitFor(page, 'off', () => !document.documentElement.classList.contains('pt-on'));
            const left = await page.evaluate(() => ({ html: document.documentElement.className.match(/pt-bars\S*/g), css: !!document.getElementById('pt-bars-css'), color: document.querySelector('meta[name="theme-color"]')?.content }));
            want(!left.html && !left.css && left.color !== color, 'left', { left, color });
        });

        want(!errors.length, 'errors', errors);
    } catch (error) {
        failed++;
        console.log(`  ✗ ${error.message}`);
    } finally {
        if (saved) await page.evaluate(async saved => {
            const context = SillyTavern.getContext();
            const mine = context.extensionSettings.mobileUI;
            const { deleteMediaFromServer } = await import('/scripts/chats.js');
            for (const layer of mine.customBars.flatMap(one => one.layers)) for (const src of [layer.src, layer.still]) if (src && !src.startsWith('data:')) await deleteMediaFromServer(src, true).catch(() => {});
            Object.assign(mine, saved);
            context.saveSettingsDebounced();
        }, saved).catch(() => {});
        await page.waitForTimeout(2200);
        await context.close();
    }
}
await browser.close();
process.exit(failed ? 1 : 0);
