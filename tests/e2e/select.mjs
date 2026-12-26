// Select several in Characters, on a phone and on desktop (DESIGN.md → Characters list): the ticks, the bar, a choice
// that stays through search and page turns, All, Tags, Favorite, Duplicate and Delete, and every way out of the mode.
// Also the page arrows under the list: tapped with the keyboard up, and above the tabs with a theme that fixes the
// page's height. It makes twelve characters of its own and deletes them again. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/select.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/select';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
let failed = 0;

/** Set for each layout: a picture of what a failed step left on the screen. */
let failedShot = async () => {};

async function step(name, fn) {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        failed++;
        await failedShot(failed).catch(() => {});
        console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n')[0]}`);
    }
}

const NAME = 'Pick Test';
const COUNT = 12;

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    failedShot = number => page.screenshot({ path: `${OUT}/${layout}-failed-${number}.png` });
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    console.log(`${layout}:`);
    const mine = () => page.evaluate(name => SillyTavern.getContext().characters.filter(character => character.name.startsWith(name)).map(character => ({ avatar: character.avatar, fav: String(character.fav) === 'true' })), NAME);
    const now = () => page.evaluate(() => ({
        bar: document.querySelector('#pt_char_select .pt-lore-bar-count')?.textContent ?? null,
        rings: document.querySelectorAll('#rm_print_characters_block .pt-char-tick').length,
        cards: document.querySelectorAll('#rm_print_characters_block > .character_select').length,
        picked: document.querySelectorAll('#rm_print_characters_block > [data-picked]').length,
        native: document.getElementById('rm_print_characters_block').classList.contains('group_overlay_mode_select'),
        page: document.documentElement.dataset.ptPage ?? '',
    }));
    const expect = async (label, want) => {
        const end = Date.now() + 10000;
        for (;;) {
            const is = await now();
            if (Object.entries(want).every(([key, value]) => is[key] === value)) return;
            if (Date.now() > end) throw new Error(`${label}: ${JSON.stringify(is)}`);
            await page.waitForTimeout(100);
        }
    };
    const card = index => page.locator('#rm_print_characters_block > .character_select').nth(index);
    const act = label => page.locator('#pt_char_select .pt-button', { hasText: label });
    const search = async words => {
        await page.locator('#character_search_bar').fill(words);
        await page.waitForTimeout(900);
    };
    const start = async () => {
        await page.locator('.pt-ctool-add').click();
        await page.locator('#pt-sheet .pt-menu-row', { hasText: 'Select several' }).click();
        await expect('the mode', { bar: 'Choose characters', picked: 0 });
    };
    const answer = async yes => {
        await page.locator('dialog.popup[open]').waitFor();
        await page.waitForTimeout(300);
        await page.locator(`dialog.popup[open] .popup-button-${yes ? 'ok' : 'cancel'}`).click();
    };
    let size = '';
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(5000);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        await page.evaluate(async ({ name, count }) => {
            const st = await import('/script.js');
            for (let i = 1; i <= count; i++) {
                const response = await fetch('/api/characters/create', { method: 'POST', headers: st.getRequestHeaders(), body: JSON.stringify({ ch_name: `${name} ${String(i).padStart(2, '0')}`, first_mes: 'Hello.' }) });
                if (!response.ok) throw new Error(`could not add a test character: ${response.status}`);
            }
            await st.getCharacters();
        }, { name: NAME, count: COUNT });
        await page.locator('.pt-tab[data-tab="rightNavHolder"]').click();
        await page.waitForTimeout(900);
        size = await page.evaluate(() => {
            const select = document.querySelector('#rm_print_characters_pagination select');
            const was = select.value;
            select.value = '10';
            select.dispatchEvent(new Event('change', { bubbles: true }));
            return was;
        });
        await page.waitForTimeout(900);

        await step('Select several shows the mode: a ring on every card and a bar; a tap chooses, and opens nothing', async () => {
            await search(NAME);
            await start();
            const { cards, rings } = await now();
            if (cards !== 10 || rings !== 10) throw new Error(`${rings} rings on ${cards} cards`);
            await card(0).click();
            await card(1).click();
            await card(1).click();
            await card(2).click();
            await expect('two chosen', { bar: '2 selected', picked: 2, page: 'rightNavHolder' });
            await page.screenshot({ path: `${OUT}/${layout}-chosen.png` });
        });

        await step('the choice stays through a page turn and a search, and All takes every page', async () => {
            const turn = way => page.locator(`#rm_print_characters_pagination .paginationjs-${way}`).click();
            await turn('next');
            await expect('page two', { bar: '2 selected', picked: 0, cards: 2, rings: 2 });
            await turn('prev');
            await expect('page one again', { bar: '2 selected', picked: 2 });
            await search('Seraphina');
            await expect('another search', { bar: '2 selected', picked: 0 });
            await search(NAME);
            await act('All').click();
            await expect('all', { bar: `${COUNT} selected`, picked: 10 });
            await act('All').click();
            await expect('none', { bar: 'Choose characters', picked: 0 });
        });

        if (!phone) await step('Shift takes a run of cards', async () => {
            await card(1).click();
            await card(4).click({ modifiers: ['Shift'] });
            await expect('a run', { bar: '4 selected', picked: 4 });
        });

        await step('Back, Done and going elsewhere leave the mode, and a tap opens a character again', async () => {
            await page.goBack();
            await expect('Back', { bar: null, rings: 0, picked: 0, page: 'rightNavHolder' });
            await start();
            await act('Done').click();
            await expect('Done', { bar: null, rings: 0 });
            await start();
            await page.locator('.pt-tab[data-tab="chat"]').click();
            await expect('elsewhere', { bar: null, rings: 0 });
            await page.locator('.pt-tab[data-tab="rightNavHolder"]').click();
            await page.waitForTimeout(700);
            if (!phone) {
                await start();
                await page.keyboard.press('Escape');
                await page.waitForTimeout(700);
                await expect('Escape', { bar: null, page: 'rightNavHolder' });
            }
            await card(0).click();
            await page.waitForFunction(() => document.getElementById('pt-page')?.dataset.page === 'pt-character', null, { timeout: 8000 });
            await page.goBack();
            await page.waitForTimeout(700);
        });

        await step("SillyTavern's own select mode never goes on unseen: it becomes this one", async () => {
            await page.evaluate(async () => (await import('/script.js')).characterGroupOverlay.selectState());
            await expect('turned into ours', { bar: 'Choose characters', native: false });
            await act('Done').click();
            await expect('left', { bar: null, native: false });
        });

        await step('Favorite gives all of them the star, and takes it off again', async () => {
            await start();
            await card(0).click();
            await card(1).click();
            const stars = async count => {
                const end = Date.now() + 10000;
                while ((await mine()).filter(character => character.fav).length !== count) {
                    if (Date.now() > end) throw new Error(`${(await mine()).filter(character => character.fav).length} stars, not ${count}`);
                    await page.waitForTimeout(100);
                }
                await page.waitForFunction(() => !document.querySelector('#pt_char_select .pt-button:disabled'), null, { timeout: 8000 });
            };
            await act('Favorite').click();
            await stars(2);
            await card(2).click();
            await act('Favorite').click();
            await stars(3);
            await act('Favorite').click();
            await stars(0);
            await expect('still chosen', { bar: '3 selected' });
        });

        await step('Tags gives a tag to all of them, and takes it off again', async () => {
            const tagged = () => page.evaluate(name => {
                const { characters, tagMap } = SillyTavern.getContext();
                return characters.filter(character => character.name.startsWith(name) && tagMap[character.avatar]?.length).length;
            }, NAME);
            await act('Tags').click();
            const rows = page.locator('#pt-sheet .pt-list-row');
            await rows.first().waitFor();
            await page.waitForTimeout(400);
            await page.screenshot({ path: `${OUT}/${layout}-tags.png` });
            // SillyTavern may have no tags at all: then there is only the row to its own window.
            if (await rows.count() > 1) {
                await rows.first().click();
                if (await tagged() !== 3) throw new Error(`${await tagged()} have the tag`);
                await rows.first().click();
                if (await tagged() !== 0) throw new Error(`${await tagged()} still have the tag`);
            }
            await rows.last().click();
            await page.locator('#bulk_tags_div').waitFor();
            await page.waitForTimeout(300);
            const past = await page.evaluate(() => [...document.getElementById('bulk_tags_div').parentElement.querySelectorAll('.menu_button')].filter(button => { const box = button.getBoundingClientRect(); return box.width && (box.left < 0 || box.right > innerWidth); }).length);
            await page.screenshot({ path: `${OUT}/${layout}-tag-window.png` });
            await page.goBack();
            await page.locator('#bulk_tags_div').waitFor({ state: 'detached' });
            if (past) throw new Error(`${past} buttons past the screen's edge`);
            await expect('still chosen', { bar: '3 selected' });
        });

        await step('Duplicate asks, then makes a copy of each', async () => {
            await act('Duplicate').click();
            await answer(false);
            await page.waitForTimeout(400);
            await expect('No keeps the choice', { bar: '3 selected' });
            await act('Duplicate').click();
            await answer(true);
            await expect('done', { bar: null });
            if ((await mine()).length !== COUNT + 3) throw new Error(`${(await mine()).length} characters`);
        });

        await step('Delete asks with their names; No deletes nothing, Yes deletes only the chosen', async () => {
            const others = await page.evaluate(() => SillyTavern.getContext().characters.length) - COUNT - 3;
            await search(NAME);
            await start();
            await act('All').click();
            await expect('all', { bar: `${COUNT + 3} selected` });
            await act('Delete').click();
            await page.locator('dialog.popup[open]').waitFor();
            await page.waitForTimeout(300);
            const asked = await page.locator('dialog.popup[open]').innerText();
            await page.screenshot({ path: `${OUT}/${layout}-delete.png` });
            if (!asked.includes(`${NAME} 01`) || !asked.includes(`and ${COUNT} more`)) throw new Error(asked);
            await answer(false);
            await page.waitForTimeout(400);
            if ((await mine()).length !== COUNT + 3) throw new Error('No deleted some');
            await act('Delete').click();
            await page.locator('dialog.popup[open] label').click();
            await answer(true);
            const end = Date.now() + 30000;
            // SillyTavern empties its list for a moment while it reads it again.
            const count = () => page.evaluate(() => SillyTavern.getContext().characters.length);
            while (((await mine()).length || await count() !== others) && Date.now() < end) await page.waitForTimeout(200);
            const left = await count();
            if ((await mine()).length || left !== others) throw new Error(`${(await mine()).length} left, ${left} of ${others} others`);
            await expect('the mode ended', { bar: null });
            await page.waitForTimeout(1300);
            await page.screenshot({ path: `${OUT}/${layout}-deleted.png` });
            const said = await page.evaluate(() => [...document.querySelectorAll('#toast-container .toast')].map(toast => `${toast.textContent} (${getComputedStyle(toast).opacity})`));
            if (said.length > 1) throw new Error(`more than one notice: ${said.join(', ')}`);
            await search('');
        });

        if (phone) await step('the page arrows work with the keyboard up, and stay above the tabs whatever height a theme gives the page', async () => {
            await page.evaluate(async ({ name }) => {
                const st = await import('/script.js');
                for (let i = 1; i <= 11; i++) await fetch('/api/characters/create', { method: 'POST', headers: st.getRequestHeaders(), body: JSON.stringify({ ch_name: `${name} ${i}`, first_mes: 'Hello.' }) });
                await st.getCharacters();
            }, { name: NAME });
            await page.evaluate(() => { if (document.documentElement.dataset.ptPage !== 'rightNavHolder') document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click(); });
            await page.waitForTimeout(1200);
            await page.evaluate(() => toastr.clear());
            await page.waitForTimeout(600);
            // Moonlit Echoes' "Lock AI Response & Character Menu Height" and its own place for the panel.
            const theme = await page.addStyleTag({ content: '#right-nav-panel, #left-nav-panel { min-height: calc(100dvh - var(--topBarBlockSize)) !important; } #right-nav-panel { position: absolute; }' });
            const arrow = () => page.evaluate(() => {
                const box = document.querySelector('#rm_print_characters_pagination .paginationjs-next').getBoundingClientRect();
                const x = box.left + box.width / 2;
                const y = box.top + box.height / 2;
                return { x, y, hit: !!document.elementFromPoint(x, y)?.closest('.paginationjs-next'), over: document.elementFromPoint(x, y)?.outerHTML.slice(0, 80), end: Math.round(document.getElementById('right-nav-panel').getBoundingClientRect().bottom), tabs: Math.round(document.getElementById('pt-tabbar').getBoundingClientRect().top) };
            });
            const resting = await arrow();
            if (!resting.hit || resting.end > resting.tabs) throw new Error(`under the tabs: ${JSON.stringify(resting)}`);
            await theme.evaluate(node => node.remove());
            const first = await card(0).locator('.ch_name').textContent();
            await page.locator('#character_search_bar').tap();
            await page.setViewportSize({ width: 390, height: 480 });
            await page.waitForTimeout(900);
            const up = await arrow();
            await page.touchscreen.tap(up.x, up.y);
            await page.setViewportSize({ width: 390, height: 844 });
            await page.waitForTimeout(1200);
            if (await card(0).locator('.ch_name').textContent() === first) throw new Error('the page did not turn');
        });

        await step('no Pocket Tavern errors', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        await page.evaluate(async ({ name, size }) => {
            const st = await import('/script.js');
            for (const { avatar } of SillyTavern.getContext().characters.filter(character => character.name.startsWith(name))) {
                await fetch('/api/characters/delete', { method: 'POST', headers: st.getRequestHeaders(), body: JSON.stringify({ avatar_url: avatar, delete_chats: true }) });
            }
            const select = document.querySelector('#rm_print_characters_pagination select');
            if (size && select) {
                select.value = size;
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
            await st.getCharacters();
        }, { name: NAME, size }).catch(() => {});
        await page.waitForTimeout(1500).catch(() => {});
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
