// Pocket Tavern's own pages for a lorebook and its entries (DESIGN.md → Key screens → Lorebooks), on a phone and on desktop:
// the list, an entry, Advanced editing, Try it, SillyTavern's editor, and that everything really reaches the lorebook's file.
// It makes its own lorebooks and deletes them. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/lorebook-pages.mjs   (ENGINE=webkit for Safari)
import * as playwright from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/lorebook-pages';
const BOOK = 'PT pages test';
const OTHER = 'PT pages other';
const BIG = 'PT pages big';
mkdirSync(OUT, { recursive: true });
const { devices } = playwright;
const ENGINE = process.env.ENGINE || 'chromium';
const browser = await playwright[ENGINE].launch({ channel: ENGINE === 'chromium' ? process.env.CHROME_CHANNEL || undefined : undefined });
let failed = 0;

async function step(name, fn) {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        failed++;
        console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n').slice(0, 4).join(' ').slice(0, 400)}`);
    }
}

for (const layout of ['phone', 'desktop'].filter(one => !process.env.LAYOUT || process.env.LAYOUT === one)) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    console.log(`${layout}:`);

    const waitFor = (label, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 }).catch(async () => {
        throw new Error(`${label}: ${await page.evaluate(() => JSON.stringify([document.documentElement.dataset.ptPage, document.querySelector('.pt-ab-title')?.textContent, document.querySelector('#pt-sheet')?.textContent.slice(0, 80)]))}`);
    });
    const at = (id, title) => waitFor(`${id} ${title ?? ''}`, ([id, title]) => document.documentElement.dataset.ptPage === id && (!title || document.querySelector('.pt-ab-title')?.textContent === title), [id, title]);
    const back = () => page.locator('#pt-appbar .pt-ab-back').click();
    /** The entries as the server has them, by name. */
    const file = (name = BOOK) => page.evaluate(async name => {
        const data = await (await fetch('/api/worldinfo/get', { method: 'POST', headers: SillyTavern.getContext().getRequestHeaders(), body: JSON.stringify({ name }) })).json();
        return Object.fromEntries(Object.values(data.entries ?? {}).map(entry => [entry.comment || entry.key[0] || String(entry.uid), entry]));
    }, name);
    const filed = async (label, test, name = BOOK) => {
        let last;
        for (let i = 0; i < 30; i++) {
            last = await file(name);
            if (test(last)) return last;
            await page.waitForTimeout(150);
        }
        throw new Error(`${label}, in the file: ${JSON.stringify(last).slice(0, 400)}`);
    };
    const names = () => page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-lore-row-name')].map(node => node.textContent));
    const row = name => page.locator('#pt-page .pt-lore-row').filter({ has: page.locator('.pt-lore-row-name', { hasText: new RegExp(`^${name}$`) }) }).first();
    const openRow = async name => {
        await row(name).locator('.pt-lore-row-main').click();
        await at('pt-lore-entry', name);
    };
    const sheetRow = text => page.locator('#pt-sheet .pt-list-row, #pt-sheet .pt-menu-row', { hasText: text }).first().click();
    const sheetGone = () => waitFor('the sheet to close', () => !document.getElementById('pt-sheet'));
    const menu = async text => {
        await page.locator('#pt-page [aria-label="Lorebook options"]').click();
        await sheetRow(text);
    };
    const tab = name => page.evaluate(name => document.querySelector(`.pt-tab[data-tab="${name}"]`).click(), name);
    /** The Lorebooks page: its tab goes back to the lorebook that was open, a second press to the list. */
    const openBooks = async () => {
        await tab('pt-settings');
        await at('pt-settings');
        await tab('pt-lorebooks');
        await page.waitForTimeout(300);
        if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-lorebooks') await tab('pt-lorebooks');
        await at('pt-lorebooks');
    };
    const openBook = async (name = BOOK) => {
        if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-lorebooks') await openBooks();
        await page.locator('#pt-page .pt-list-row', { hasText: name }).first().click();
        await at('pt-lorebook', name);
    };
    const okPopup = () => page.locator('dialog[open] .popup-button-ok').click();
    const wide = () => page.evaluate(() => { const body = document.querySelector('#pt-page .pt-page-body'); return body.scrollWidth - body.clientWidth; });

    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(3500);
        await page.evaluate(async ([book, other, big]) => {
            const wi = await import('/scripts/world-info.js');
            SillyTavern.getContext().extensionSettings.mobileUI.lore = {};
            const make = async (name, list) => {
                await wi.deleteWorldInfo(name).catch(() => {});
                await wi.createNewWorldInfo(name);
                const data = { entries: {} };
                list.forEach((fields, index) => Object.assign(wi.createWorldInfoEntry(name, data), { displayIndex: index, addMemo: true }, fields));
                await wi.saveWorldInfo(name, data, true);
            };
            await make(book, [
                { comment: 'Tide Bell', content: 'The bell rings when someone who drowned comes home. The keeper is Ansel.', key: ['bell', 'tide'] },
                { comment: 'Ansel', content: 'Keeps the bell.', key: ['ansel'] },
                { comment: 'House style', content: 'Past tense.', constant: true },
                { comment: 'Old fire', content: 'It burned.', key: ['fire'], disable: true },
                { comment: 'Forgotten', content: 'Nothing brings it in.', key: [] },
                { comment: '', content: 'It sleeps.', key: ['serpent', 'dream'] },
            ]);
            await make(other, []);
            await make(big, Array.from({ length: 600 }, (_, i) => ({ comment: `Place ${i}`, content: `Place ${i} is a quiet spot in the story, with a name people forget.`, key: [`place ${i}`] })));
            await wi.updateWorldInfoList();
        }, [BOOK, OTHER, BIG]);
        await page.evaluate(() => { document.querySelector('#pt-sheet .pt-overlay-close')?.click(); document.querySelector('.pt-tabs-btn')?.click(); });

        await step('a lorebook opens as rows: names, what brings each in, a switch, and filters that count', async () => {
            await openBook();
            const shown = await names();
            if (shown.join('|') !== 'Tide Bell|Ansel|House style|Old fire|Forgotten|serpent, dream') throw new Error(shown.join('|'));
            const chips = await page.locator('.pt-lore-filters .pt-tag').allTextContents();
            if (!['All 6', 'On 5', 'Off 1', 'Always 1', 'Never used 1'].every(want => chips.some(chip => chip.trim() === want))) throw new Error(chips.join('|'));
            if (!await row('Forgotten').locator('.pt-lore-warn').count()) throw new Error('an entry nothing brings in is not marked');
            await page.locator('.pt-lore-filters .pt-tag', { hasText: 'Never used' }).click();
            if ((await names()).join() !== 'Forgotten') throw new Error('the filter');
            await page.locator('.pt-lore-filters .pt-tag', { hasText: 'All' }).click();
            await page.locator('#pt-page .pt-lore-search input').fill('drowned');
            await waitFor('the search', () => document.querySelectorAll('#pt-page .pt-lore-row').length === 1);
            await page.locator('#pt-page .pt-lore-search input').fill('');
            await waitFor('all again', () => document.querySelectorAll('#pt-page .pt-lore-row').length === 6);
            await page.screenshot({ path: `${OUT}/${layout}-list.png` });
            if (await wide() > 0) throw new Error('the page is wider than its place');
        });

        await step('the switch on a row turns the entry off, in the file too', async () => {
            await row('Ansel').locator('.pt-toggle, [role="switch"], input').first().click();
            await filed('off', all => all.Ansel.disable === true);
            await row('Ansel').locator('.pt-toggle, [role="switch"], input').first().click();
            await filed('on', all => all.Ansel.disable === false);
        });

        await step('an entry saves as it is written: name, text, keywords, when it is used, its order; the header follows the name', async () => {
            await openRow('Tide Bell');
            await page.locator('#pt-page .pt-lore-top input').first().fill('The Tide Bell');
            await at('pt-lore-entry', 'The Tide Bell');
            await page.locator('#pt-page .pt-lore-text').fill('It rings for the drowned. Ansel keeps it.');
            const add = page.locator('#pt-page input[aria-label="Keywords"]');
            await add.fill('drowned, bell tower');
            await add.press('Enter');
            const now = await filed('the entry', all => all['The Tide Bell']?.key.length === 4 && all['The Tide Bell'].content.startsWith('It rings'));
            if (now['The Tide Bell'].key.join() !== 'bell,tide,drowned,bell tower') throw new Error(now['The Tide Bell'].key.join());
            await page.screenshot({ path: `${OUT}/${layout}-entry.png` });
            await page.locator('#pt-page .pt-segment', { hasText: 'Always' }).click();
            await filed('always', all => all['The Tide Bell'].constant === true);
            await page.locator('#pt-page .pt-segment', { hasText: 'Keywords' }).click();
            await filed('keywords', all => all['The Tide Bell'].constant === false && all['The Tide Bell'].key.length === 4);
            await page.locator('#pt-page .pt-list-row', { hasText: 'Place' }).first().click();
            await sheetRow('Inside the chat');
            await filed('its place', all => all['The Tide Bell'].position === 4);
            if (await wide() > 0) throw new Error('the page is wider than its place');
        });

        await step('leaving at once after typing loses nothing', async () => {
            await page.locator('#pt-page .pt-lore-text').fill('Written just before leaving.');
            await back();
            await at('pt-lorebook', BOOK);
            await filed('the last words', all => all['The Tide Bell'].content === 'Written just before leaving.');
        });

        await step('the rest is in rows that open pages, and Back goes one page at a time', async () => {
            await openRow('Ansel');
            await page.locator('#pt-page [data-part="keys"]').click();
            await at('pt-lore-part', 'Keyword rules');
            const second = page.locator('#pt-page input[aria-label="Second keywords"]');
            await second.fill('tower');
            await second.press('Enter');
            await filed('second keywords', all => all.Ansel.keysecondary.join() === 'tower' && all.Ansel.selective === true);
            await page.locator('#pt-page').focus().catch(() => {});
            await page.evaluate(() => document.activeElement?.blur());
            await back();
            await at('pt-lore-entry', 'Ansel');
            if (!/tower/.test(await page.locator('#pt-page [data-part="keys"]').innerText())) throw new Error('the row does not say what was changed');
            await page.locator('#pt-page [data-part="who"]').click();
            await at('pt-lore-part', 'Who and when');
            await page.locator('#pt-page .pt-button', { hasText: 'Add' }).first().click();
            await page.locator('#pt-sheet .pt-list-row', { hasText: 'Seraphina' }).first().click();
            await filed('who it is for', all => JSON.stringify(all.Ansel.characterFilter ?? {}).includes('Seraphina') || JSON.stringify(all.Ansel.characterFilter ?? {}).includes('default_Seraphina'));
            await sheetGone();
            await back();
            await at('pt-lore-entry', 'Ansel');
            // Escape does the same on a computer.
            const leave = () => (phone ? back() : page.keyboard.press('Escape'));
            await leave();
            await at('pt-lorebook', BOOK);
            await leave();
            await at('pt-lorebooks');
        });

        await step('a change another extension saves meanwhile is kept and shown', async () => {
            await openBook();
            await openRow('Ansel');
            await page.locator('#pt-page .pt-lore-text').fill('Keeps the bell, and a secret.');
            await page.evaluate(async name => {
                const wi = await import('/scripts/world-info.js');
                const data = await wi.loadWorldInfo(name);
                Object.values(data.entries).find(entry => entry.comment === 'Old fire').content = 'Written by another extension.';
                Object.values(data.entries).find(entry => entry.comment === 'Ansel').order = 77;
                await wi.saveWorldInfo(name, data, true);
            }, BOOK);
            await filed('both changes', all => all.Ansel.content.includes('a secret') && all.Ansel.order === 77 && all['Old fire'].content.includes('another extension'));
            await back();
            await at('pt-lorebook', BOOK);
            await waitFor('the new words', () => document.querySelector('#pt-page').textContent.includes('Written by another extension.'));
        });

        await step('New entry, Duplicate, then Delete, which asks first', async () => {
            await page.locator('#pt-page .pt-button', { hasText: 'New entry' }).click();
            await at('pt-lore-entry', 'New entry');
            await page.locator('#pt-page .pt-lore-top input').first().fill('Ice market');
            await filed('the new entry', all => !!all['Ice market']);
            await page.locator('#pt-page .pt-list-row', { hasText: 'Duplicate' }).click();
            await waitFor('its copy', async () => true);
            await page.waitForTimeout(500);
            const twice = await page.evaluate(async name => Object.values((await SillyTavern.getContext().loadWorldInfo(name)).entries).filter(entry => entry.comment.startsWith('Ice market')).length, BOOK);
            if (twice !== 2) throw new Error(`${twice} of it`);
            for (let i = 0; i < 2; i++) {
                await page.locator('#pt-page .pt-list-row', { hasText: 'Delete entry' }).click();
                await okPopup();
                await at('pt-lorebook', BOOK);
                if (!i) await openRow('Ice market');
            }
            await filed('both gone', all => !Object.keys(all).some(name => name.startsWith('Ice market')) && Object.keys(all).length === 6);
        });

        await step('several at once: select, turn off, and copy to another lorebook', async () => {
            await page.locator('#pt-page [aria-label="Select entries"]').click();
            await row('Ansel').locator('.pt-lore-row-main').click();
            await row('House style').locator('.pt-lore-row-main').click();
            await page.locator('.pt-lore-bar .pt-button', { hasText: 'Turn off' }).click();
            await filed('both off', all => all.Ansel.disable && all['House style'].disable && !all['The Tide Bell'].disable);
            await page.locator('.pt-lore-bar .pt-button', { hasText: 'Turn on' }).click();
            await filed('both on', all => !all.Ansel.disable && !all['House style'].disable);
            await page.screenshot({ path: `${OUT}/${layout}-select.png` });
            await page.locator('.pt-lore-bar .pt-button', { hasText: 'Move' }).click();
            if (await page.locator('#pt-sheet input').count()) await page.locator('#pt-sheet input').fill(OTHER);
            await page.waitForTimeout(300);
            await sheetRow(OTHER);
            await sheetRow('Copy it there');
            await filed('the copies', all => !!all.Ansel && !!all['House style'], OTHER);
            await filed('still here', all => !!all.Ansel && !!all['House style']);
            await waitFor('selecting ends', () => !document.querySelector('.pt-lore-check'));
        });

        await step('Change the order moves an entry with the keyboard and by dragging, and keeps it', async () => {
            await sheetGone();
            await menu('Change the order');
            await sheetGone();
            await page.locator('.pt-lore-grip').first().focus();
            await page.keyboard.press('ArrowDown');
            await filed('one down', all => all.Ansel.displayIndex === 0 && all['The Tide Bell'].displayIndex === 1);
            const from = await page.locator('.pt-lore-grip').nth(0).boundingBox();
            const to = await page.locator('.pt-lore-grip').nth(2).boundingBox();
            await page.mouse.move(from.x + 10, from.y + 10);
            await page.mouse.down();
            await page.mouse.move(from.x + 10, to.y + 12, { steps: 12 });
            await page.waitForTimeout(120);
            await page.mouse.up();
            await filed('dragged', all => all.Ansel.displayIndex === 2);
            await page.locator('.pt-lore-bar .pt-button', { hasText: 'Done' }).click();
            if ((await names())[2] !== 'Ansel') throw new Error((await names()).join('|'));
        });

        await step('Advanced editing: tabs, links, the table and folders', async () => {
            await menu('Advanced editing');
            await sheetGone();
            await openRow('Ansel');
            for (const [name, want] of [['When', 'Second keywords'], ['Where', 'Order'], ['Links', 'It is brought in by'], ['Text', 'What the AI reads']]) {
                await page.locator('#pt-page .pt-segment', { hasText: name }).click();
                if (!(await page.locator('#pt-page .pt-lore-tab').innerText()).includes(want)) throw new Error(`${name} lacks ${want}`);
                await page.screenshot({ path: `${OUT}/${layout}-advanced-${name.toLowerCase()}.png` });
            }
            await page.locator('#pt-page .pt-list-row', { hasText: 'Folder' }).click();
            await sheetRow('New folder');
            await page.locator('dialog[open] .popup-input').fill('People');
            await okPopup();
            await filed('its folder', all => all.Ansel.extensions?.pocket_tavern?.folder === 'People');
            await back();
            await at('pt-lorebook', BOOK);
            await page.locator('.pt-lore-folder', { hasText: 'People' }).click();
            await waitFor('it folds', () => ![...document.querySelectorAll('#pt-page .pt-lore-row-name')].some(node => node.textContent === 'Ansel'));
            await page.locator('.pt-lore-folder', { hasText: 'People' }).click();
            await page.locator('.pt-lore-tools .pt-segment', { hasText: 'Table' }).click();
            const cell = page.locator('.pt-lore-table input[aria-label^="Order"]').first();
            await cell.fill('140');
            await cell.press('Tab');
            await filed('a cell', all => Object.values(all).some(entry => entry.order === 140));
            await page.screenshot({ path: `${OUT}/${layout}-table.png` });
            if (await wide() > 0) throw new Error('the table makes the page wider');
            await page.locator('.pt-lore-tools .pt-segment', { hasText: 'List' }).click();
            await menu('Advanced editing');
            await sheetGone();
        });

        await step('Try it names what a text brings in, and why', async () => {
            await menu('Try it');
            await at('pt-lore-try');
            await page.locator('#pt-page textarea').fill('They heard the bell from the shore.');
            await waitFor('the result', () => /The Tide Bell/.test(document.querySelector('#pt-page').textContent) && /House style/.test(document.querySelector('#pt-page').textContent));
            await page.screenshot({ path: `${OUT}/${layout}-try.png` });
            await page.evaluate(() => document.activeElement?.blur());
            await back();
            await at('pt-lorebook', BOOK);
        });

        await step("SillyTavern's editor is one press away with what was just saved, and Back returns here", async () => {
            await openRow('Ansel');
            await page.locator('#pt-page .pt-lore-text').fill('Fresh for the other editor.');
            await page.evaluate(() => document.activeElement?.blur());
            await back();
            await at('pt-lorebook', BOOK);
            await menu("SillyTavern's editor");
            await at('WI-SP-button', BOOK);
            await waitFor('the fresh words', () => [...document.querySelectorAll('#world_popup_entries_list .world_entry')].length > 0 && document.getElementById('world_popup').getClientRects().length > 0);
            await page.waitForTimeout(500);
            const shown = await page.evaluate(() => {
                const entry = [...document.querySelectorAll('#world_popup_entries_list .world_entry')].find(node => node.querySelector('[name="comment"]')?.value === 'Ansel');
                entry.querySelector('.inline-drawer-toggle').click();
                return entry.querySelector('textarea[name="content"]')?.value;
            });
            if (shown !== 'Fresh for the other editor.') throw new Error(`it shows ${shown}`);
            await page.waitForTimeout(400);
            await page.locator('#pt-appbar .pt-ab-back').click();
            await page.waitForTimeout(400);
            await page.locator('#pt-appbar .pt-ab-back').click();
            await at('pt-lorebook', BOOK);
        });

        await step('SillyTavern opening its own editor lands on the page of that lorebook', async () => {
            await tab('pt-settings');
            await at('pt-settings');
            await page.evaluate(async name => {
                const { openWorldInfoEditor } = await import('/scripts/world-info.js');
                openWorldInfoEditor(name);
            }, OTHER);
            await at('pt-lorebook', OTHER);
        });

        await step('Rename follows the lorebook, and Delete goes back to all lorebooks', async () => {
            await menu('Rename lorebook');
            await page.locator('dialog[open] .popup-input').fill(`${OTHER} renamed`);
            await okPopup();
            await at('pt-lorebook', `${OTHER} renamed`);
            await filed('the renamed file', all => !!all.Ansel, `${OTHER} renamed`);
            await page.waitForTimeout(500);
            while (await page.locator('dialog[open]').count()) {
                await page.keyboard.press('Escape');
                await page.waitForTimeout(400);
            }
            await menu('Delete lorebook');
            await okPopup();
            await at('pt-lorebooks');
            if ((await page.locator('#pt-page').innerText()).includes(OTHER)) throw new Error('its row is still there');
        });

        await step('600 entries open at once, in the table too, and scrolling brings the rest', async () => {
            await openBook(BIG);
            const spent = await page.evaluate(async () => {
                const longest = async run => {
                    let most = 0;
                    const watch = new PerformanceObserver(list => { for (const task of list.getEntries()) most = Math.max(most, task.duration); });
                    watch.observe({ type: 'longtask' });
                    run();
                    await new Promise(done => setTimeout(done, 900));
                    watch.disconnect();
                    return Math.round(most);
                };
                const type = value => {
                    const input = document.querySelector('#pt-page .pt-lore-search input');
                    input.value = value;
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                };
                const settings = SillyTavern.getContext().extensionSettings.mobileUI;
                const show = lore => {
                    settings.lore = lore;
                    document.querySelector('#pt-page .pt-lore-filters .pt-tag-main').click();
                };
                const rows = document.querySelectorAll('#pt-page .pt-lore-row').length;
                const search = await longest(() => type('forget'));
                const found = document.querySelectorAll('#pt-page .pt-lore-row').length;
                await longest(() => type(''));
                const table = await longest(() => show({ advanced: true, view: 'table' }));
                const lines = document.querySelectorAll('#pt-page .pt-lore-table tbody tr').length;
                await longest(() => show({}));
                return { rows, search, found, table, lines };
            });
            console.log(`      ${JSON.stringify(spent)}`);
            if (spent.rows > 200 || spent.lines > 200 || !spent.found || !spent.lines || spent.search > 300 || spent.table > 500) throw new Error(JSON.stringify(spent));
            await waitFor('the list again', () => document.querySelectorAll('#pt-page .pt-lore-row').length > 0);
            for (let i = 0; i < 25; i++) {
                await page.evaluate(() => document.querySelector('#pt-page .pt-page-body').scrollBy(0, 20000));
                await page.waitForTimeout(60);
            }
            if (await page.locator('#pt-page .pt-lore-row').count() !== 600) throw new Error(`${await page.locator('#pt-page .pt-lore-row').count()} rows after scrolling`);
        });

        await step('Lorebook pages off: a lorebook opens in SillyTavern\'s editor again', async () => {
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.lorePages = false; });
            await openBooks();
            await page.locator('#pt-page .pt-list-row', { hasText: BOOK }).first().click();
            await at('WI-SP-button', BOOK);
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.lorePages = true; });
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        await page.evaluate(async list => {
            const wi = await import('/scripts/world-info.js');
            for (const name of wi.world_names.filter(name => list.some(one => name.startsWith(one)))) await wi.deleteWorldInfo(name);
            const settings = SillyTavern.getContext().extensionSettings.mobileUI;
            settings.lorePages = true;
            settings.lore = {};
            SillyTavern.getContext().saveSettingsDebounced();
        }, [BOOK, OTHER, BIG]).catch(() => {});
        await page.waitForTimeout(1500);
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
