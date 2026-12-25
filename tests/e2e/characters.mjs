// The Characters place (DESIGN.md → Cards → Character card; Key screens → Character page and editor), on a
// phone and on desktop: SillyTavern's list as a grid of picture cards, a character's page
// (nothing changes until you pick something), its ⋯, Edit without opening the chat, and Back. It changes
// no character for good. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/characters.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/characters';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
let failed = 0;
/** A small GIF of three pictures, 90×60. */
const GIF = 'R0lGODlhWgA8AIEAAMg8PDx4yAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQACgAAACwAAAAAWgA8AAAIrgABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmzhz6tzpMYDPn0CDCuWZUKjRo0QRHl0KNOlBplCdGoTKVGpBqkutEsSKVKtArka9fgUbVCwAsmXFom2qdq1Ps27ftnULN25dunPX3tWbF+1ev33Jmh1MuLDhw4gTK17MuLHjx5AjS55MubLlyx4DAgAh+QQBCgACACwAABQAMwAVAIHIPDw8eMgAAAAAAAAIgAABCBxIsKBBAQgTJgzAsKHDhxANSpyosCLEixgnaiRYUSHGjw43iuy4ECRIkRtJIjR5EiVFlSw/unxJMmbGmQdh2oyIs6BKATt59hz4M+jDoRx1GmWIlKjSpU0FFl3KNOpUqlEBXIVq9anRrFu/dq1JNQBYr0HPksU6tmPZAAEBACH5BAEKAAIALB4AFAAzABUAgcg8PDx4yAAAAAAAAAiAAAEIHEiwoEEBCBMmDMCwocOHEA1KnKiwIsSLGCdqJFhRIcaPDjeK7LgQJEiRG0kiNHkSJUWVLD+6fEkyZsaZB2HajIizoEoBO3n2HPgz6MOhHHUaZYiUqNKlTQUWXco06lSqUQFchWr1qdGsW792rUk1AFivQc+SxTq2Y9kAAQEAOw==';

async function step(name, fn) {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        failed++;
        console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n')[0]}`);
    }
}

/** A wait that says which one it was when it times out. */
const waitFor = (page, label, fn, arg, timeout = 8000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => {
    const state = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', real: document.getElementById('pt-page')?.dataset.page ?? '', sheet: !!document.getElementById('pt-sheet'), pole: document.getElementById('character_name_pole')?.value }));
    throw new Error(`${label}: ${JSON.stringify(state)}`);
});

const tapCharacter = name => [...document.querySelectorAll('#rm_print_characters_block .character_select')].find(entry => entry.querySelector('.ch_name')?.textContent.trim() === name)?.click();

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/Mobile-UI|PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    console.log(`${layout}:`);
    // What this run sets up on a fresh SillyTavern (CI), put back in the finally below.
    let guest = null;
    let group = null;
    let wasList = false;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(5000);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        // A fresh SillyTavern has only Seraphina: a second character gives the chat to come back to after Edit.
        guest = await page.evaluate(async () => {
            if (SillyTavern.getContext().characters.some(character => character.name !== 'Seraphina')) return null;
            const st = await import('/script.js');
            const response = await fetch('/api/characters/create', { method: 'POST', headers: st.getRequestHeaders(), body: JSON.stringify({ ch_name: 'Pocket Test Guest', first_mes: 'Hello, I am a test guest.' }) });
            if (!response.ok) throw new Error(`could not add a test character: ${response.status}`);
            await st.getCharacters();
            return (await response.text()).trim();
        });
        // The grid is what these steps check; SillyTavern's own default is the list (put back afterwards).
        wasList = await page.evaluate(() => !document.body.classList.contains('charListGrid'));
        if (wasList) {
            // People switch with Characters open; here it is closed, so the list is drawn again as it would be at start-up.
            await page.evaluate(async () => {
                document.getElementById('charListGridToggle')?.click();
                await (await import('/script.js')).printCharacters(true);
            });
        }
        // Start in a chat with someone other than Seraphina, so a chat switch would show.
        await page.evaluate(async () => {
            const context = SillyTavern.getContext();
            const other = context.characters.findIndex(character => character.name !== 'Seraphina');
            // A fresh SillyTavern has only Seraphina: then there is no other chat to start in.
            if (other !== -1) await context.selectCharacterById(String(other));
        });
        await page.waitForTimeout(1500);
        const before = await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() ?? null);
        // Sharp pictures (on by default): the first cards get theirs while Characters is still closed, so it opens
        // sharp instead of turning sharp card by card. Pictures that SillyTavern's small thumbnail already covers
        // (a low-density screen on desktop) stay as they are.
        const prewarmed = await page.waitForFunction(() => {
            const list = document.getElementById('rm_print_characters_block');
            const img = list?.querySelector(':scope > .character_select img');
            return !!img && !list.getClientRects().length && img.getAttribute('src').startsWith('blob:');
        }, null, { timeout: 8000 }).then(() => true, () => false);
        await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); });
        await page.waitForTimeout(300);
        const firstFrame = await page.evaluate(() => new Promise(resolve => {
            document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click();
            // Read at the start of the second frame: what the first paint showed.
            requestAnimationFrame(() => requestAnimationFrame(() => resolve((document.querySelector('#rm_print_characters_block > .character_select img')?.getAttribute('src') ?? '').startsWith('blob:'))));
        }));
        await waitFor(page, 'Characters open', () => document.documentElement.dataset.ptPage === 'rightNavHolder');
        // SillyTavern keeps filters between visits: start from none, so every card is there.
        await page.evaluate(() => document.querySelector('#rm_characters_block .rm_tag_filter .clearAllFilters')?.click());
        await waitFor(page, 'character cards shown', () => document.querySelectorAll('#rm_print_characters_block .character_select').length > 0);
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${OUT}/${layout}-list.png` });

        await step('with Sharp pictures on, a phone opens Characters with its first cards already sharp', async () => {
            if (!phone) return;
            if (!prewarmed || !firstFrame) throw new Error(JSON.stringify({ prewarmed, firstFrame }));
        });

        await step('the list is a grid of full-bleed 2:3 picture cards (name at the bottom, zero shrink); 3 columns on a phone, columns at least 120px on desktop', async () => {
            const grid = await page.evaluate(() => {
                const cards = [...document.querySelectorAll('#rm_print_characters_block .character_select')].filter(card => card.getBoundingClientRect().height);
                const first = cards[0].getBoundingClientRect();
                const row = cards.filter(card => Math.abs(card.getBoundingClientRect().top - first.top) < 4);
                const picture = cards[0].querySelector('.avatar')?.getBoundingClientRect();
                const img = cards[0].querySelector('.avatar img')?.getBoundingClientRect();
                const fav = document.querySelector('#pt_char_top .pt-pick-card')?.getBoundingClientRect();
                const favImg = document.querySelector('#pt_char_top .pt-pick-card .pt-avatar')?.getBoundingClientRect();
                return {
                    grid: document.body.classList.contains('charListGrid'),
                    columns: row.length,
                    width: Math.round(first.width),
                    height: Math.round(first.height),
                    ratio: picture ? +(picture.height / picture.width).toFixed(2) : 0,
                    fillsFrame: !!img && Math.abs(img.width - first.width) <= 2 && Math.abs(img.height - first.height) <= 2,
                    favFills: !fav || (!!favImg && Math.abs(favImg.height - fav.height) <= 2),
                    name: !!cards[0].querySelector('.ch_name')?.getBoundingClientRect().height,
                };
            });
            if (!grid.grid || !grid.name || !grid.fillsFrame || !grid.favFills) throw new Error(JSON.stringify(grid));
            const many = await page.evaluate(() => document.querySelectorAll('#rm_print_characters_block .character_select').length >= 3);
            if (phone ? (many && grid.columns !== 3) : grid.width < 120) throw new Error(`columns: ${JSON.stringify(grid)}`);
            if (grid.ratio < 1.4 || grid.ratio > 1.6) throw new Error(`picture ratio ${grid.ratio}`);
        });

        await step('one toolbar (search, Filter, Sort and view, +); Favorites and "All characters" head the list; SillyTavern\'s pill row and favourites stay hidden', async () => {
            const top = await page.evaluate(() => ({
                tools: [...document.querySelectorAll('#pt_char_toolbar .pt-ctool')].map(node => node.getAttribute('aria-label')),
                pills: getComputedStyle(document.querySelector('#rm_characters_block .rm_tag_filter')).display,
                hotswap: getComputedStyle(document.getElementById('CharListButtonAndHotSwaps')).display,
                first: document.getElementById('rm_print_characters_block').firstElementChild?.id,
                headers: [...document.querySelectorAll('#pt_char_top .pt-list-header')].map(node => node.textContent),
                favorites: [...document.querySelectorAll('#pt_char_top .pt-pick-card-name')].map(node => node.textContent),
                count: document.querySelector('#pt_char_top .pt-char-count-n')?.textContent,
                // Characters and groups (DESIGN.md → Characters: Favorites).
                wanted: [...SillyTavern.getContext().characters, ...(SillyTavern.getContext().groups ?? [])].filter(item => item.fav === true || item.fav === 'true').length,
                total: SillyTavern.getContext().characters.length + (SillyTavern.getContext().groups?.length ?? 0),
            }));
            if (top.tools.join('|') !== 'Filter|Sort and view|Add and more') throw new Error(`tools: ${top.tools}`);
            if (top.pills !== 'none' || top.hotswap !== 'none' || top.first !== 'pt_char_top') throw new Error(JSON.stringify(top));
            if (top.favorites.length !== top.wanted || (top.wanted && top.headers[0] !== 'Favorites')) throw new Error(`favourites: ${JSON.stringify(top)}`);
            if (!top.headers.includes('All characters') || top.count !== String(top.total)) throw new Error(`header: ${JSON.stringify(top)}`);
        });

        await step('the list never scrolls sideways (the Favorites row stays inside it)', async () => {
            const sizes = await page.evaluate(() => {
                const list = document.getElementById('rm_print_characters_block');
                list.scrollLeft = 50;
                return { scroll: list.scrollWidth, client: list.clientWidth, left: list.scrollLeft };
            });
            if (sizes.scroll > sizes.client + 1 || sizes.left !== 0) throw new Error(`the list scrolls sideways: ${JSON.stringify(sizes)}`);
        });

        await step('the page arrows are Pocket Tavern\'s icons, and turning a page keeps Favorites and its words in place', async () => {
            const seen = await page.evaluate(async () => {
                const row = document.getElementById('rm_print_characters_pagination');
                const size = row.querySelector('select');
                const was = size.value;
                const pick = value => { size.value = value; size.dispatchEvent(new Event('change', { bubbles: true })); };
                const frame = () => new Promise(done => requestAnimationFrame(done));
                const words = () => row.querySelector('.paginationjs-nav')?.dataset.ptRange ?? '';
                const heads = () => [...document.querySelectorAll('#rm_print_characters_block [data-pt]')].filter(node => node.offsetHeight).length;
                const arrow = row.querySelector('.paginationjs-next > a');
                const look = arrow && { text: getComputedStyle(arrow).fontSize, icon: getComputedStyle(arrow, '::before').maskImage || getComputedStyle(arrow, '::before').webkitMaskImage };
                if (SillyTavern.getContext().characters.length <= 10) return { look };
                pick('10');
                await new Promise(done => setTimeout(done, 700));
                const before = { words: words(), heads: heads() };
                row.querySelector('.paginationjs-next').click();
                await frame();
                const after = { words: words(), heads: heads() };
                pick(was);
                await new Promise(done => setTimeout(done, 700));
                return { look, before, after };
            });
            if (seen.look && (seen.look.text !== '0px' || !seen.look.icon.includes('url('))) throw new Error(`the arrows are still letters: ${JSON.stringify(seen.look)}`);
            if (seen.before && (!seen.after.words.startsWith('11') || seen.after.heads !== seen.before.heads || !seen.before.heads)) throw new Error(JSON.stringify(seen));
        });

        await step('Filter: Favorites goes any → only through SillyTavern\'s own button, a chip shows it, and ✕ undoes it', async () => {
            await page.locator('#pt_char_toolbar .pt-ctool-filter').click();
            await waitFor(page, 'the Filter sheet', () => [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].some(node => node.textContent === 'Favorites'));
            const rows = await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-list-section')].map(section => section.querySelector('.pt-list-header')?.textContent ?? ''));
            if (!rows.includes('Show')) throw new Error(`sections: ${rows}`);
            await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Favorites').click());
            await waitFor(page, 'only favourites', () => document.querySelector('#rm_characters_block .rm_tag_filter .filterByFavorites')?.getAttribute('data-toggle-state') === 'SELECTED'
                && [...document.querySelectorAll('#pt-sheet .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Favorites')?.querySelector('.pt-list-row-value')?.textContent === 'Only');
            await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
            await waitFor(page, 'sheet closed', () => !document.getElementById('pt-sheet'));
            const bar = await page.evaluate(() => ({
                chips: [...document.querySelectorAll('#pt_char_filters .pt-filter-chip')].map(node => node.textContent.trim()),
                count: document.querySelector('#pt_char_toolbar .pt-ctool-filter')?.dataset.count,
                shown: [...document.querySelectorAll('#rm_print_characters_block > .character_select')].filter(card => getComputedStyle(card).display !== 'none').every(card => card.classList.contains('is_fav')),
            }));
            await page.screenshot({ path: `${OUT}/${layout}-filtered.png` });
            if (bar.chips.join() !== 'Favorites' || bar.count !== '1' || !bar.shown) throw new Error(JSON.stringify(bar));
            await page.locator('#pt_char_filters .pt-filter-chip').first().click();
            await waitFor(page, 'the filter undone', () => document.querySelector('#rm_characters_block .rm_tag_filter .filterByFavorites')?.getAttribute('data-toggle-state') === 'UNDEFINED' && !document.getElementById('pt_char_filters'));
        });

        await step('quick filter chips appear under the toolbar and filter with one tap', async () => {
            await waitFor(page, 'quick filter chips', () => document.querySelectorAll('#pt_char_quick_tags .pt-quick-tag').length > 0);
            await page.locator('#pt_char_quick_tags .pt-quick-tag', { hasText: 'Favorites' }).click();
            await waitFor(page, 'filtered via quick chip', () => document.querySelector('#rm_characters_block .rm_tag_filter .filterByFavorites')?.getAttribute('data-toggle-state') === 'SELECTED' && !!document.getElementById('pt_char_filters'));
            await page.locator('#pt_char_filters .pt-filter-chip').first().click();
            await waitFor(page, 'quick filter undone', () => document.querySelector('#rm_characters_block .rm_tag_filter .filterByFavorites')?.getAttribute('data-toggle-state') === 'UNDEFINED' && !document.getElementById('pt_char_filters'));
        });

        await step("a right click (desktop) or long press (phone) on a card opens that character's menu, and nothing else happens", async () => {
            // The list may still be drawing itself again after the last filter.
            await page.waitForTimeout(800);
            const card = page.locator('#rm_print_characters_block > .character_select').filter({ hasText: 'Seraphina' }).first();
            await card.scrollIntoViewIfNeeded();
            if (phone) {
                const box = await card.boundingBox();
                const cdp = await page.context().newCDPSession(page);
                const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
                await page.waitForTimeout(700);
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
                await cdp.detach();
            } else await card.click({ button: 'right' });
            await waitFor(page, 'the card menu', () => document.querySelector('#pt-sheet [role="heading"]')?.textContent === 'Seraphina');
            const menu = await page.evaluate(() => ({
                rows: [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(node => node.textContent),
                page: document.getElementById('pt-page')?.dataset.page ?? null,
            }));
            await page.screenshot({ path: `${OUT}/${layout}-card-menu.png` });
            await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
            await waitFor(page, 'menu closed', () => !document.getElementById('pt-sheet'));
            const want = ['Open their page', 'Chat', 'New chat', 'Edit', 'Ask the assistant', 'Lorebook', 'Duplicate', 'Export', 'Select several', 'Delete'];
            if (want.some(title => !menu.rows.includes(title)) || menu.page) throw new Error(JSON.stringify(menu));
            if (await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() ?? null) !== before) throw new Error('the menu opened a chat');
        });

        await step('tapping a character opens their page, not their chat: picture, name, ★ and ⋯, Chat · New chat · Edit, and their chats', async () => {
            await page.evaluate(tapCharacter, 'Seraphina');
            await waitFor(page, 'the character page', () => document.getElementById('pt-page')?.dataset.page === 'pt-character' && !!document.querySelector('#pt-page .pt-chat-row'));
            const shown = await page.evaluate(() => ({
                name: document.querySelector('#pt-page .pt-character-name')?.textContent,
                title: document.querySelector('.pt-ab-title')?.textContent,
                picture: Math.round(document.querySelector('#pt-page .pt-avatar')?.getBoundingClientRect().width ?? 0),
                buttons: [...document.querySelectorAll('#pt-page .pt-character-title .pt-icon-button')].map(button => button.getAttribute('aria-label')),
                actions: [...document.querySelectorAll('#pt-page .pt-character-actions .pt-button')].map(button => button.textContent.trim()),
                back: getComputedStyle(document.querySelector('#pt-appbar .pt-ab-back')).display !== 'none',
            }));
            // After the page's fade-in, so screenshots compare cleanly.
            await page.waitForTimeout(400);
            await page.screenshot({ path: `${OUT}/${layout}-page.png` });
            if (shown.name !== 'Seraphina' || shown.picture !== 96 || shown.actions.join('|') !== 'Chat|New chat|Edit' || shown.buttons.length !== 2 || !shown.back) throw new Error(JSON.stringify(shown));
            if (await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() ?? null) !== before) throw new Error('tapping a character switched chats');
            const links = await page.evaluate(() => ({
                lorebook: [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Lorebook')?.querySelector('.pt-list-row-value')?.textContent ?? null,
                world: SillyTavern.getContext().characters.find(character => character.name === 'Seraphina')?.data?.extensions?.world || '',
            }));
            if (links.lorebook !== (links.world || 'None')) throw new Error(`the Lorebook row: ${JSON.stringify(links)}`);
        });

        await step('the Lorebook row opens a menu: another lorebook, None, or the one they have', async () => {
            const world = () => page.evaluate(() => SillyTavern.getContext().characters.find(character => character.name === 'Seraphina')?.data?.extensions?.world || '');
            const value = () => page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Lorebook')?.querySelector('.pt-list-row-value')?.textContent);
            const menu = async () => {
                await page.locator('#pt-page .pt-list-row', { hasText: 'Lorebook' }).first().click();
                await page.locator('#pt-sheet .pt-list-row').first().waitFor();
                await page.waitForTimeout(350);
                return page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(el => el.textContent));
            };
            const choose = async name => {
                await page.locator('#pt-sheet .pt-list-row').filter({ has: page.locator('.pt-list-row-title', { hasText: new RegExp(`^${name}$`) }) }).click();
                await page.waitForTimeout(500);
            };
            const was = await world();
            try {
                const rows = await menu();
                await page.screenshot({ path: `${OUT}/${layout}-lorebook-menu.png` });
                if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-character') throw new Error('it left their page');
                if (!rows.includes('None') || !rows.includes('Eldoria') || rows.includes('Open the lorebook') !== !!was) throw new Error(rows.join('|'));
                await choose('None');
                if (await world() || await value() !== 'None') throw new Error(`None left ${await world()} / ${await value()}`);
                if ((await menu()).includes('Open the lorebook')) throw new Error('there is nothing to open');
                await choose('Eldoria');
                if (await world() !== 'Eldoria' || await value() !== 'Eldoria') throw new Error(`it has ${await world()} / ${await value()}`);
                await menu();
                await choose('Open the lorebook');
                await waitFor(page, 'the lorebook', () => document.documentElement.dataset.ptPage === 'pt-lorebook');
                await page.waitForTimeout(400);
                await page.evaluate(() => [...document.querySelectorAll('.pt-ab-back')].find(el => el.checkVisibility()).click());
                await waitFor(page, 'Lorebooks', () => document.documentElement.dataset.ptPage === 'pt-lorebooks');
            } finally {
                await page.evaluate(async name => {
                    const c = SillyTavern.getContext();
                    await c.writeExtensionField(c.characters.findIndex(character => character.name === 'Seraphina'), 'world', name);
                }, was);
            }
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click());
            await page.waitForTimeout(700);
            if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-character') {
                await page.evaluate(() => [...document.querySelectorAll('#rm_print_characters_block .character_select')].find(card => card.querySelector('.ch_name')?.textContent.trim() === 'Seraphina')?.click());
                await waitFor(page, 'their page', () => document.documentElement.dataset.ptPage === 'pt-character');
            }
        });

        await step('★ on their page changes at once, without asking the server for every character again', async () => {
            const fav = () => page.evaluate(() => String(SillyTavern.getContext().characters.find(character => character.name === 'Seraphina')?.fav) === 'true');
            const star = () => page.evaluate(() => document.querySelector('#pt-page .pt-character-title .pt-icon-button[aria-pressed]')?.getAttribute('aria-pressed') === 'true');
            const press = () => page.locator('#pt-page .pt-character-title .pt-icon-button[aria-pressed]').click();
            let everyone = 0;
            const count = request => { if (request.url().endsWith('/api/characters/all')) everyone++; };
            page.on('request', count);
            const was = await fav();
            try {
                for (const now of [!was, was]) {
                    await press();
                    await waitFor(page, `★ ${now}`, want => (document.querySelector('#pt-page .pt-character-title .pt-icon-button[aria-pressed]')?.getAttribute('aria-pressed') === 'true') === want, now);
                    if (await fav() !== now || await star() !== now) throw new Error(`the character has ${await fav()}, the page ${await star()}, wanted ${now}`);
                }
            } finally {
                page.off('request', count);
            }
            if (everyone) throw new Error(`asked for every character ${everyone} times`);
        });

        await step('a long description shows three lines, and More shows all of it with its line breaks', async () => {
            const about = await page.evaluate(async () => {
                const el = document.querySelector('#pt-page .pt-character-about');
                const more = document.querySelector('#pt-page .pt-character-more');
                if (!el || !more) return { missing: true };
                const closed = { height: el.clientHeight, cut: el.scrollHeight > el.clientHeight + 1 };
                if (more.hidden) return { closed, hidden: true, length: el.textContent.length };
                more.click();
                await new Promise(resolve => requestAnimationFrame(resolve));
                const open = { height: el.clientHeight, cut: el.scrollHeight > el.clientHeight + 1, length: el.textContent.length, breaks: el.querySelectorAll('br').length };
                more.click();
                return { closed, open };
            });
            if (about.missing) throw new Error('no description');
            if (about.hidden) {
                if (about.closed.cut) throw new Error(`cut without More: ${JSON.stringify(about)}`);
                return;
            }
            if (about.open.cut || about.open.height <= about.closed.height || about.open.length <= 300) throw new Error(JSON.stringify(about));
        });

        await step("the page's ⋯ has Ask the assistant, Export, Duplicate, Lorebooks, Pictures from the web, then Delete in red; Export offers PNG and JSON", async () => {
            await page.locator('#pt-page .pt-character-title .pt-icon-button').last().click();
            await waitFor(page, 'the menu', () => !!document.querySelector('#pt-sheet .pt-list-row'));
            const menu = await page.evaluate(() => ({
                rows: [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(node => node.textContent),
                red: [...document.querySelectorAll('#pt-sheet .pt-list-row')].at(-1)?.classList.contains('pt-list-row--danger'),
            }));
            if (menu.rows.join('|') !== 'Ask the assistant|Export|Duplicate|Lorebooks|Pictures from the web|Delete' || !menu.red) throw new Error(JSON.stringify(menu));
            await page.locator('#pt-sheet .pt-list-row', { hasText: 'Export' }).click();
            await waitFor(page, 'the export sheet', () => [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(node => node.textContent).join() === 'PNG,JSON');
            await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
            await waitFor(page, 'sheet closed', () => !document.getElementById('pt-sheet'));
        });

        await step('Edit shows their card without opening their chat; editing description and tapping Back immediately saves to disk without switching chats', async () => {
            await page.locator('#pt-page .pt-character-actions .pt-button', { hasText: 'Edit' }).click();
            await waitFor(page, 'their card', () => document.getElementById('character_name_pole')?.value === 'Seraphina' && document.documentElement.classList.contains('pt-card-peek') && document.documentElement.dataset.ptPage === 'rightNavHolder');
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${OUT}/${layout}-editor.png` });
            if (await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() ?? null) !== before) throw new Error("Edit opened the character's chat");
            if (!await page.evaluate(() => !!document.getElementById('pt_card_tabs')?.getBoundingClientRect().height)) throw new Error('the card has no tabs');

            // Edit description and tap Back immediately (before SillyTavern's 1000ms saveCharacterDebounced!) -> must flush & save to Seraphina!
            const origDesc = await page.evaluate(() => document.getElementById('description_textarea')?.value ?? '');
            const marker = ` [PT_PEEK_SAVE_${layout}]`;
            try {
                await page.locator('#description_textarea').fill(origDesc + marker);
                await page.locator('#pt-appbar .pt-ab-back').click();
                await waitFor(page, 'back on Seraphina page after immediate Back', () => document.getElementById('pt-page')?.dataset.page === 'pt-character' && !document.documentElement.classList.contains('pt-card-peek'));
                const readBack = () => page.evaluate(async () => {
                    const ctx = SillyTavern.getContext();
                    const ch = ctx.characters.find(c => c.name === 'Seraphina');
                    const res = await fetch('/api/characters/get', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...ctx.getRequestHeaders() },
                        body: JSON.stringify({ avatar_url: ch.avatar }),
                    });
                    const disk = await res.json();
                    return { onDisk: disk?.description ?? '', inMem: ch?.description ?? '', chatNow: ctx.getCurrentChatId?.() ?? null };
                });
                // Starts at once, but a busy server can take a while to write the card: what matters is that it lands.
                const landed = saved => saved.onDisk.includes(marker) && saved.inMem.includes(marker);
                let savedDisk = await readBack();
                for (const until = Date.now() + 15000; !landed(savedDisk) && Date.now() < until;) {
                    await page.waitForTimeout(200);
                    savedDisk = await readBack();
                }
                if (!landed(savedDisk)) {
                    throw new Error(`peeked edit was not saved on immediate Back: ${JSON.stringify(savedDisk)}`);
                }
                if (savedDisk.chatNow !== before) throw new Error('flushing peeked edit switched the open chat');
            } finally {
                // Restore Seraphina's original description cleanly.
                await page.locator('#pt-page .pt-character-actions .pt-button', { hasText: 'Edit' }).click();
                await waitFor(page, 'restore card', () => document.getElementById('character_name_pole')?.value === 'Seraphina' && document.documentElement.classList.contains('pt-card-peek'));
                await page.locator('#description_textarea').fill(origDesc);
                await page.evaluate(() => document.getElementById('rm_button_characters')?.click());
                await waitFor(page, 'back on the open chat', () => !document.documentElement.classList.contains('pt-card-peek') && document.getElementById('character_name_pole')?.value !== 'Seraphina');
                await page.waitForTimeout(500);
            }
        });

        await step("in the editor the favourites row steps aside, and ‹ goes back to the character's page", async () => {
            await page.evaluate(tapCharacter, 'Seraphina');
            await waitFor(page, 'the page', () => document.getElementById('pt-page')?.dataset.page === 'pt-character');
            await page.locator('#pt-page .pt-character-actions .pt-button', { hasText: 'Edit' }).click();
            await waitFor(page, 'their card', () => document.getElementById('character_name_pole')?.value === 'Seraphina' && document.documentElement.classList.contains('pt-card-peek'));
            await page.waitForTimeout(400);
            const card = await page.evaluate(() => ({
                favorites: getComputedStyle(document.getElementById('CharListButtonAndHotSwaps')).display,
                back: getComputedStyle(document.querySelector('#pt-appbar .pt-ab-back')).display !== 'none',
            }));
            if (card.favorites !== 'none' || !card.back) throw new Error(JSON.stringify(card));
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor(page, "back on Seraphina's page", () => document.getElementById('pt-page')?.dataset.page === 'pt-character' && document.querySelector('#pt-page .pt-character-name')?.textContent === 'Seraphina' && !document.documentElement.classList.contains('pt-card-peek'));
            if (await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() ?? null) !== before) throw new Error('going back changed the chat');
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor(page, 'the list', () => !document.getElementById('pt-page') && document.documentElement.dataset.ptPage === 'rightNavHolder');
        });

        await step('picking a new still picture for a character, with Sharp pictures on, keeps Pocket Tavern running', async () => {
            await page.evaluate(tapCharacter, 'Seraphina');
            await waitFor(page, 'the page', () => document.getElementById('pt-page')?.dataset.page === 'pt-character');
            await page.locator('#pt-page .pt-character-actions .pt-button', { hasText: 'Edit' }).click();
            await waitFor(page, 'their card', () => document.getElementById('character_name_pole')?.value === 'Seraphina' && document.documentElement.classList.contains('pt-card-peek'));
            const result = await page.evaluate(async () => {
                const settings = SillyTavern.getContext().extensionSettings.mobileUI;
                const was = settings.sharpPictures;
                settings.sharpPictures = true;
                try {
                    const testing = await import('/scripts/extensions/third-party/SillyTavern-PocketTavern/dist/testing.js');
                    const canvas = document.createElement('canvas');
                    canvas.width = canvas.height = 8;
                    const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
                    const file = new File([blob], 'still.png', { type: 'image/png' });
                    // SillyTavern's own picker input is not touched: a stand-in with its id and the picked file.
                    await testing.pictures.onAvatarPicked({ target: { id: 'add_avatar_button', files: [file] } });
                    // Pocket Tavern refreshes that character's pictures about a second later.
                    await new Promise(done => setTimeout(done, 1800));
                    return { on: document.documentElement.classList.contains('pt-on') };
                } finally {
                    settings.sharpPictures = was;
                }
            });
            if (!result.on) throw new Error('Pocket Tavern stopped after a picture was picked');
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor(page, "back on Seraphina's page", () => document.getElementById('pt-page')?.dataset.page === 'pt-character' && !document.documentElement.classList.contains('pt-card-peek'));
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor(page, 'the list', () => !document.getElementById('pt-page') && document.documentElement.dataset.ptPage === 'rightNavHolder');
        });

        await step('a wide picture keeps one crop, small or sharp, and is there straight away the next time', async () => {
            if (!phone) return;
            const avatar = await page.evaluate(async () => {
                const st = await import('/script.js');
                const canvas = Object.assign(document.createElement('canvas'), { width: 900, height: 500 });
                const draw = canvas.getContext('2d');
                draw.fillStyle = '#364';
                draw.fillRect(0, 0, 900, 500);
                draw.fillStyle = '#fc6';
                draw.fillRect(400, 200, 100, 100);
                const form = new FormData();
                form.append('ch_name', 'PT Wide');
                form.append('first_mes', 'Hello.');
                form.append('avatar', new File([await new Promise(done => canvas.toBlob(done, 'image/png'))], 'wide.png', { type: 'image/png' }));
                const headers = SillyTavern.getContext().getRequestHeaders({ omitContentType: true });
                delete headers['Content-Type'];
                const made = (await (await fetch('/api/characters/create', { method: 'POST', headers, body: form })).text()).trim();
                await st.getCharacters();
                return made;
            });
            try {
                const card = () => [...document.querySelectorAll('#rm_print_characters_block .character_select')].find(entry => entry.querySelector('.ch_name')?.textContent.trim() === 'PT Wide')?.querySelector('img');
                await page.evaluate(find => { eval(`(${find})`)()?.scrollIntoView({ block: 'center' }); }, card.toString());
                await waitFor(page, 'their sharp picture', find => { const img = eval(`(${find})`)(); return img?.getAttribute('src').startsWith('blob:') && img.complete && img.naturalWidth > 0; }, card.toString(), 12000);
                const shape = await page.evaluate(find => { const img = eval(`(${find})`)(); return img.naturalWidth / img.naturalHeight; }, card.toString());
                if (Math.abs(shape - 2 / 3) > 0.02) throw new Error(`the sharp picture is ${shape.toFixed(2)} wide for its height, SillyTavern's is 0.67`);
                // SillyTavern draws the list again with its small pictures: the sharp one is back before that is on the screen.
                const seen = await page.evaluate(async find => {
                    const picture = eval(`(${find})`);
                    await (await import('/script.js')).printCharacters(true);
                    const seen = [];
                    for (let i = 0; i < 12; i++) {
                        await new Promise(resolve => requestAnimationFrame(() => { const port = new MessageChannel(); port.port1.onmessage = resolve; port.port2.postMessage(0); }));
                        const src = picture()?.getAttribute('src');
                        if (src) seen.push(src.slice(0, 5));
                    }
                    return seen;
                }, card.toString());
                if (!seen.length || seen.some(src => src !== 'blob:')) throw new Error(`frames after the list was drawn again: ${seen.join(' ')}`);
            } finally {
                await page.evaluate(async avatar => {
                    const st = await import('/script.js');
                    await fetch('/api/characters/delete', { method: 'POST', headers: st.getRequestHeaders(), body: JSON.stringify({ avatar_url: avatar, delete_chats: true }) });
                    await st.getCharacters();
                }, avatar);
            }
        });

        await step('an animated picture is set once SillyTavern has saved the still one, and plays from a small copy', async () => {
            const kept = await page.evaluate(() => SillyTavern.getContext().characters.find(character => character.name === 'Seraphina').data?.extensions?.pt_animated_avatar ?? '');
            await page.evaluate(tapCharacter, 'Seraphina');
            await waitFor(page, 'the page', () => document.getElementById('pt-page')?.dataset.page === 'pt-character');
            await page.locator('#pt-page .pt-character-actions .pt-button', { hasText: 'Edit' }).click();
            await waitFor(page, 'their card', () => document.getElementById('character_name_pole')?.value === 'Seraphina' && document.documentElement.classList.contains('pt-card-peek'));
            let file = '';
            try {
                const early = await page.evaluate(async gif => {
                    const testing = await import('/scripts/extensions/third-party/SillyTavern-PocketTavern/dist/testing.js');
                    const bytes = Uint8Array.from(atob(gif), letter => letter.charCodeAt(0));
                    void testing.pictures.onAvatarPicked({ target: { id: 'add_avatar_button', files: [new File([bytes], 'pt-moving.gif', { type: 'image/gif' })] } });
                    await new Promise(done => setTimeout(done, 700));
                    const mine = () => SillyTavern.getContext().characters.find(character => character.name === 'Seraphina');
                    const early = mine().data?.extensions?.pt_animated_avatar ?? '';
                    // What SillyTavern says after it saved the picture you placed.
                    const { eventSource, eventTypes } = SillyTavern.getContext();
                    await eventSource.emit(eventTypes.CHARACTER_EDITED, { detail: { id: SillyTavern.getContext().characters.indexOf(mine()), character: mine() } });
                    return early;
                }, GIF);
                if (early !== kept) throw new Error('it was set before the still picture was saved');
                await waitFor(page, 'the animated picture is on the card', was => { const now = SillyTavern.getContext().characters.find(character => character.name === 'Seraphina').data?.extensions?.pt_animated_avatar; return now && now !== was; }, kept);
                file = await page.evaluate(() => SillyTavern.getContext().characters.find(character => character.name === 'Seraphina').data.extensions.pt_animated_avatar);
                await page.locator('#pt-appbar .pt-ab-back').click();
                await waitFor(page, "back on Seraphina's page", () => document.getElementById('pt-page')?.dataset.page === 'pt-character' && !document.documentElement.classList.contains('pt-card-peek'));
                await page.locator('#pt-appbar .pt-ab-back').click();
                await waitFor(page, 'the list', () => !document.getElementById('pt-page') && document.documentElement.dataset.ptPage === 'rightNavHolder');
                // The sharp still picture shows until the moving copy is ready.
                let copy = { frames: 0 };
                for (let i = 0; i < 24 && copy.frames !== 3; i++) {
                    await page.waitForTimeout(500);
                    copy = await page.evaluate(async () => {
                        const img = [...document.querySelectorAll('#rm_print_characters_block .character_select')].find(entry => entry.querySelector('.ch_name')?.textContent.trim() === 'Seraphina')?.querySelector('img');
                        if (!img?.getAttribute('src').startsWith('blob:')) return { frames: 0 };
                        const blob = await (await fetch(img.src)).blob();
                        const decoder = new ImageDecoder({ data: await blob.arrayBuffer(), type: 'image/webp' });
                        await decoder.tracks.ready;
                        await decoder.completed;
                        return { frames: decoder.tracks.selectedTrack.frameCount, shape: img.naturalWidth / img.naturalHeight };
                    });
                }
                if (copy.frames !== 3 || Math.abs(copy.shape - 2 / 3) > 0.02) throw new Error(`the copy: ${JSON.stringify(copy)}`);
            } finally {
                await page.evaluate(async ({ kept, file }) => {
                    const context = SillyTavern.getContext();
                    const id = context.characters.findIndex(character => character.name === 'Seraphina');
                    await context.writeExtensionField(id, 'pt_animated_avatar', kept);
                    context.characters[id].data.extensions.pt_animated_avatar = kept;
                    if (file) await fetch('/api/files/delete', { method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify({ path: file }) }).catch(() => {});
                    await (await import('/script.js')).printCharacters(true);
                }, { kept, file });
            }
        });

        await step(phone ? '‹ on the page goes back to the list' : 'Escape on the page goes back to the list', async () => {
            await page.evaluate(tapCharacter, 'Seraphina');
            await waitFor(page, 'the page again', () => document.getElementById('pt-page')?.dataset.page === 'pt-character');
            await page.waitForTimeout(300);
            if (phone) await page.locator('#pt-appbar .pt-ab-back').click();
            else await page.keyboard.press('Escape');
            await waitFor(page, 'the list', () => !document.getElementById('pt-page') && document.documentElement.dataset.ptPage === 'rightNavHolder');
        });

        await step("on their card, Lorebook, Duplicate and Delete work on them without opening their chat", async () => {
            const chatNow = () => page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() ?? null);
            const openCard = async () => {
                if (await page.evaluate(() => document.documentElement.classList.contains('pt-card-peek'))) return;
                await page.evaluate(tapCharacter, 'Seraphina');
                await waitFor(page, 'the page', () => document.getElementById('pt-page')?.dataset.page === 'pt-character');
                await page.locator('#pt-page .pt-character-actions .pt-button', { hasText: 'Edit' }).click();
                await waitFor(page, 'their card', () => document.getElementById('character_name_pole')?.value === 'Seraphina' && document.documentElement.classList.contains('pt-card-peek'));
                await page.waitForTimeout(400);
            };
            // SillyTavern's own question, answered No so nothing changes in the test data.
            const cancelPopup = async label => {
                await waitFor(page, label, () => !!document.querySelector('dialog.popup[open] .popup-button-cancel'));
                const text = await page.evaluate(() => document.querySelector('dialog.popup[open] .popup-content')?.textContent ?? '');
                await page.evaluate(() => document.querySelector('dialog.popup[open] .popup-button-cancel').click());
                await waitFor(page, `${label} closed`, () => !document.querySelector('dialog.popup[open]'));
                return text;
            };
            const start = await chatNow();
            await openCard();
            await page.evaluate(() => document.getElementById('world_button').click());
            await waitFor(page, 'the lorebook sheet', () => document.querySelector('#pt-sheet .pt-sheet-title, #pt-sheet [role="heading"]')?.textContent === 'Lorebook' && !!document.querySelector('#pt-sheet .pt-list-row'));
            const none = await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(el => el.textContent).filter(name => name !== 'Open the lorebook')[0]);
            await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
            await waitFor(page, 'sheet closed', () => !document.getElementById('pt-sheet'));
            if (none !== 'None') throw new Error(`the lorebook sheet starts with ${none}`);
            await page.evaluate(() => document.getElementById('dupe_button').click());
            await cancelPopup('the duplicate question');
            await page.evaluate(() => document.getElementById('delete_button').click());
            const question = await cancelPopup('the delete question');
            if (!/Delete Seraphina\?/.test(question)) throw new Error(`delete asked: ${question}`);
            if (await chatNow() !== start) throw new Error('a card button opened their chat');
            if (!await page.evaluate(() => document.documentElement.classList.contains('pt-card-peek'))) throw new Error('the card closed');
        });

        await step("the card shows Chat, New chat and Recent chats, and New chat starts a new one (SillyTavern asks first)", async () => {
            const labels = await page.evaluate(() => [...document.querySelectorAll('#pt_card_go .pt-card-go-btn')].map(b => b.textContent.trim()));
            if (labels.join('|') !== 'Chat|New chat|Recent chats') throw new Error(`unexpected card buttons: ${JSON.stringify(labels)}`);
            await page.locator('.pt-card-go-new').click();
            await waitFor(page, "SillyTavern's new chat question in Seraphina's chat", () => SillyTavern.getContext().name2 === 'Seraphina' && !!document.querySelector('dialog.popup[open] .popup-button-cancel'), null, 12000);
            await page.evaluate(() => document.querySelector('dialog.popup[open] .popup-button-cancel').click());
            await waitFor(page, 'question closed', () => !document.querySelector('dialog.popup[open]'));
            await page.waitForTimeout(800);
            if (phone) {
                await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); });
                await page.waitForTimeout(200);
            }
            // On a computer the panel is still there, and its tab would close it.
            await page.evaluate(() => { if (document.documentElement.dataset.ptPage !== 'rightNavHolder') document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click(); });
            await waitFor(page, 'Characters again', () => document.documentElement.dataset.ptPage === 'rightNavHolder' && !document.getElementById('pt-page'));
            await page.waitForTimeout(500);
        });

        await step("on their card, More actions, Personas and web pictures work on them and never open their chat; Rename keeps the card", async () => {
            const chatNow = () => page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() ?? null);
            const openCard = async name => {
                await page.evaluate(() => document.getElementById('rm_button_characters')?.click());
                await page.evaluate(tapCharacter, name);
                await waitFor(page, 'the page', () => document.getElementById('pt-page')?.dataset.page === 'pt-character');
                await page.locator('#pt-page .pt-character-actions .pt-button', { hasText: 'Edit' }).click();
                await waitFor(page, 'their card', n => document.getElementById('character_name_pole')?.value === n && document.documentElement.classList.contains('pt-card-peek'), name);
                await page.waitForTimeout(300);
            };
            const more = async () => {
                await page.locator('#pt_char_more').click();
                await waitFor(page, 'More actions', () => document.querySelectorAll('#pt-sheet .pt-menu-row').length > 0);
                return page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-menu-row')].map(row => row.textContent.trim()));
            };
            const rename = async to => {
                await page.locator('#pt-sheet .pt-menu-row', { hasText: /^Rename$/ }).click();
                await waitFor(page, 'the name prompt', () => !!document.querySelector('dialog.popup[open] .popup-input'));
                await page.locator('dialog.popup[open] .popup-input').fill(to);
                await page.locator('dialog.popup[open] .popup-button-ok').click();
                // Past chats keep the old name: No.
                // The name prompt has a Cancel too, and is still there while it closes.
                await waitFor(page, 'the past chats question', () => { const open = [...document.querySelectorAll('dialog.popup[open]')]; return open.length === 1 && !open[0].querySelector('.popup-input')?.checkVisibility() && !!open[0].querySelector('.popup-button-cancel'); }, null, 15000);
                await page.locator('dialog.popup[open] .popup-button-cancel').click();
                await waitFor(page, 'the renamed card', n => document.getElementById('character_name_pole')?.value === n && document.documentElement.classList.contains('pt-card-peek'), to, 15000);
            };
            // Seraphina's chat may be open from the steps before: open someone else's, so her card is only previewed.
            await page.evaluate(async () => {
                const context = SillyTavern.getContext();
                const other = context.characters.findIndex(character => !character.name.startsWith('Seraphina'));
                if (other !== -1) await context.selectCharacterById(String(other));
            });
            await page.waitForTimeout(1500);
            await page.evaluate(() => { if (document.documentElement.dataset.ptPage !== 'rightNavHolder') document.querySelector('.pt-tab[data-tab="rightNavHolder"]')?.click(); });
            await waitFor(page, 'Characters open', () => document.documentElement.dataset.ptPage === 'rightNavHolder');
            const start = await chatNow();
            await openCard('Seraphina');
            const hidden = await page.evaluate(() => getComputedStyle(document.querySelector('#rm_ch_create_block .chat_lorebook_button')).display);
            if (hidden !== 'none') throw new Error('Chat lore shows on a card without its chat');
            const rows = await more();
            for (const want of ['Rename', 'Convert to Persona', 'Import Tags']) if (!rows.includes(want)) throw new Error(`More actions lacks ${want}: ${rows}`);
            if (rows.some(row => /Overrides|Gallery/.test(row))) throw new Error(`More actions offers a chat's item on a previewed card: ${rows}`);
            const renamed = `Seraphina PT ${layout}`;
            // The character SillyTavern opens at start-up must follow the new file name, as with SillyTavern's own rename.
            const activeBefore = await page.evaluate(async () => {
                const st = await import('/script.js');
                const was = st.active_character;
                st.setActiveCharacter(SillyTavern.getContext().characters.find(character => character.name === 'Seraphina').avatar);
                return was;
            });
            try {
                await rename(renamed);
                if (await chatNow() !== start) throw new Error('Rename opened a chat');
                const names = await page.evaluate(() => SillyTavern.getContext().characters.map(character => character.name));
                if (!names.includes(renamed) || names.includes('Seraphina')) throw new Error(`rename did not happen: ${names}`);
                const active = await page.evaluate(async name => {
                    const st = await import('/script.js');
                    return { active: st.active_character, avatar: SillyTavern.getContext().characters.find(character => character.name === name)?.avatar };
                }, renamed);
                if (active.active !== active.avatar) throw new Error(`the start-up character kept the old file name: ${JSON.stringify(active)}`);
            } finally {
                await page.evaluate(async was => (await import('/script.js')).setActiveCharacter(was || null), activeBefore).catch(() => {});
                if (await page.evaluate(() => SillyTavern.getContext().characters.some(character => character.name !== 'Seraphina' && character.name.startsWith('Seraphina PT')))) {
                    // Only a sheet or a question left open by a failure: Escape on the card itself closes the page.
                    if (await page.evaluate(() => !!document.querySelector('dialog[open]'))) await page.keyboard.press('Escape');
                    await more();
                    await rename('Seraphina');
                }
            }
            if (await chatNow() !== start) throw new Error('renaming back opened a chat');

            // Personas: a sheet of personas to link, writing SillyTavern's persona connections for this card.
            await page.locator('#char_connections_button').click();
            await waitFor(page, 'the personas sheet', () => document.querySelectorAll('#pt-sheet .pt-list-row').length > 0);
            const avatar = await page.evaluate(() => SillyTavern.getContext().characters.find(character => character.name === 'Seraphina').avatar);
            const linked = () => page.evaluate(id => Object.values(SillyTavern.getContext().powerUserSettings.persona_descriptions).filter(entry => (entry.connections ?? []).some(link => link.id === id)).length, avatar);
            const was = await linked();
            await page.locator('#pt-sheet .pt-list-row').first().click();
            const changed = await linked();
            await page.locator('#pt-sheet .pt-list-row').first().click();
            if (changed === was || await linked() !== was) throw new Error(`persona link did not toggle: ${was} → ${changed}`);
            // Escape after a tap closes the sheet only (the redrawn rows once left focus on the page, and
            // SillyTavern's Escape then closed the card too).
            await page.keyboard.press('Escape');
            await page.waitForTimeout(400);
            if (!await page.evaluate(() => document.documentElement.classList.contains('pt-card-peek') && !document.querySelector('#pt-sheet[open]'))) throw new Error('Escape on the personas sheet left the card');

            // Pictures from the web: three choices, the global one marked.
            await page.locator('#character_open_media_overrides').click();
            await waitFor(page, 'the media sheet', () => document.querySelectorAll('#pt-sheet .pt-list-row').length === 3);
            await page.keyboard.press('Escape');
            await page.waitForTimeout(400);
            const toasts = await page.evaluate(() => [...document.querySelectorAll('#toast-container .toast')].map(toast => toast.textContent));
            if (toasts.some(text => /chat, so it is open/.test(text))) throw new Error(`a note says the chat opened: ${toasts}`);
            if (await chatNow() !== start) throw new Error('a card tool opened a chat');
            await page.evaluate(() => document.getElementById('rm_button_characters')?.click());
            await page.waitForTimeout(400);
        });

        await step('leaving Characters, its page never shows at SillyTavern\'s own spot while it closes', async () => {
            // SillyTavern's closing animation runs only with animations on (Reduced motion off).
            const reduced = await page.evaluate(() => document.getElementById('reduced_motion')?.checked ?? false);
            if (reduced) await page.evaluate(() => document.getElementById('reduced_motion').click());
            await page.evaluate(() => {
                if (document.documentElement.dataset.ptPage !== 'rightNavHolder') {
                    document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click();
                }
            });
            await waitFor(page, 'Characters open before leaving', () => document.documentElement.dataset.ptPage === 'rightNavHolder');
            await page.waitForTimeout(1200);
            // Every frame for a second after switching: SillyTavern's closing drawer must stay invisible.
            const seen = await page.evaluate(async () => {
                document.querySelector('.pt-tab[data-tab="pt-lorebooks"]').click();
                const out = [];
                const start = performance.now();
                while (performance.now() - start < 1000) {
                    await new Promise(resolve => requestAnimationFrame(resolve));
                    const panel = document.getElementById('right-nav-panel');
                    const box = panel?.getBoundingClientRect();
                    const style = panel && getComputedStyle(panel);
                    // Its own visibility is not enough: the card pictures inside turn visibility back on (they showed while
                    // the panel itself was hidden). Only the panel's opacity hides everything in it.
                    const cardShowing = [...(panel?.querySelectorAll('.avatar, img, .character_select, .group_select') ?? [])].some(node => { const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(node).visibility === 'visible'; });
                    if (panel?.classList.contains('closedDrawer') && box.width > 0 && box.height > 0 && style.display !== 'none' && Number(style.opacity) > 0.02 && (style.visibility !== 'hidden' || cardShowing)) {
                        out.push(`${Math.round(performance.now() - start)}ms at ${Math.round(box.left)}–${Math.round(box.right)}`);
                    }
                }
                return out;
            });
            if (reduced) await page.evaluate(() => document.getElementById('reduced_motion').click());
            if (seen.length) throw new Error(`the closing Characters page showed: ${seen.slice(0, 3).join(', ')}`);
        });

        await step("Characters → Lorebooks → Characters switches each time, even with SillyTavern's Characters lock on", async () => {
            // Lorebooks is Pocket Tavern's own page: SillyTavern's Characters panel must close for it.
            const lock = await page.evaluate(() => document.getElementById('rm_button_panel_pin')?.checked ?? null);
            const pin = on => page.evaluate(value => { const box = document.getElementById('rm_button_panel_pin'); if (box && box.checked !== value) { box.checked = value; jQuery(box).trigger('change'); } }, on);
            const tap = async id => {
                await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); });
                await page.waitForTimeout(200);
                await page.locator(`.pt-tab[data-tab="${id}"]`).click();
            };
            try {
                if (await page.evaluate(() => document.documentElement.dataset.ptPage !== 'rightNavHolder')) {
                    await tap('rightNavHolder');
                    await waitFor(page, 'Characters open before switching', () => document.documentElement.dataset.ptPage === 'rightNavHolder');
                }
                if (lock !== null) await pin(true);
                await page.waitForTimeout(300);
                for (const id of ['pt-lorebooks', 'rightNavHolder', 'pt-lorebooks', 'rightNavHolder']) {
                    await tap(id);
                    await waitFor(page, `${id} open alone`, want => {
                        const open = [...document.querySelectorAll('#top-settings-holder > .drawer > .drawer-content.openDrawer')].map(node => node.parentElement.id);
                        return document.documentElement.dataset.ptPage === want && (want.startsWith('pt-') ? open.length === 0 : open.length === 1 && open[0] === want);
                    }, id);
                    await page.waitForTimeout(300);
                }
            } finally {
                if (lock !== null) await pin(lock);
            }
        });

        await step("a group's tools are labelled tiles, never giant squares (issue #44), and a character's card still offers its chats while a group chat is open", async () => {
            group = await page.evaluate(async () => {
                const context = SillyTavern.getContext();
                const members = context.characters.slice(0, 2).map(character => character.avatar);
                const chat = `PT test crew ${Date.now()}`;
                const response = await fetch('/api/groups/create', {
                    method: 'POST',
                    headers: context.getRequestHeaders(),
                    body: JSON.stringify({ name: 'PT test crew', members, avatar_url: 'img/ai4.png', allow_self_responses: false, activation_strategy: 0, generation_mode: 0, disabled_members: [], fav: false, chat_id: chat, chats: [chat], auto_mode_delay: 5 }),
                });
                if (!response.ok) return null;
                const id = (await response.json()).id;
                await (await import('/script.js')).getCharacters();
                await (await import('/scripts/group-chats.js')).openGroupById(id);
                return id;
            });
            if (!group) throw new Error('could not make a test group');
            await waitFor(page, 'the group chat', id => String(SillyTavern.getContext().groupId) === String(id), group, 10000);
            await page.waitForTimeout(1200);
            // The group's page: its name in the header.
            await page.evaluate(() => [...document.querySelectorAll('.pt-ab-desk-who, .pt-ab-who')].find(button => button.checkVisibility() && !button.disabled)?.click());
            await waitFor(page, "the group's page", () => {
                const tools = document.getElementById('GroupFavDelOkBack');
                return !!tools && tools.getBoundingClientRect().height > 0;
            }, null, 10000);
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${OUT}/${layout}-group-tools.png` });
            const tools = await page.evaluate(() => [...document.querySelectorAll('#GroupFavDelOkBack > .menu_button')].filter(button => getComputedStyle(button).display !== 'none').map(button => {
                const box = button.getBoundingClientRect();
                return { id: button.id, w: Math.round(box.width), h: Math.round(box.height), label: button.querySelector('.pt-btn-label')?.textContent ?? '' };
            }));
            const labels = tools.map(tool => tool.label).join('|');
            if (labels !== 'Overrides|Favorite|Media|Delete') throw new Error(`group tools: ${JSON.stringify(tools)}`);
            const odd = tools.filter(tool => tool.h < 44 || tool.h > 72 || tool.w > 240);
            if (odd.length) throw new Error(`tiles out of size: ${JSON.stringify(odd)}`);
            // On desktop the card's Chat buttons were hidden whenever a group chat was open.
            if (phone) await page.locator('#pt-appbar .pt-ab-back').click().catch(() => {});
            else await page.keyboard.press('Escape');
            await page.waitForTimeout(600);
            if (phone) {
                await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); });
                await page.waitForTimeout(200);
            }
            // Escape may land on the list or close the panel; the tab toggles, so press it only while Characters is shut.
            for (let tries = 0; tries < 3; tries++) {
                await page.waitForTimeout(700);
                if (await page.evaluate(() => document.documentElement.dataset.ptPage === 'rightNavHolder')) break;
                await page.evaluate(() => document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click());
            }
            await waitFor(page, 'Characters', () => document.documentElement.dataset.ptPage === 'rightNavHolder' && !!document.querySelector('#rm_print_characters_block .character_select')?.getBoundingClientRect().height);
            await page.waitForTimeout(500);
            await page.evaluate(tapCharacter, 'Seraphina');
            await waitFor(page, 'her page', () => document.getElementById('pt-page')?.dataset.page === 'pt-character');
            await page.locator('#pt-page .pt-character-actions .pt-button', { hasText: 'Edit' }).click();
            await waitFor(page, 'her card', () => document.getElementById('character_name_pole')?.value === 'Seraphina' && document.documentElement.classList.contains('pt-card-peek'));
            await page.waitForTimeout(400);
            const go = await page.evaluate(() => [...document.querySelectorAll('#pt_card_go .pt-card-go-btn')].filter(button => button.getBoundingClientRect().height > 0).map(button => button.textContent.trim()));
            if (go.join('|') !== 'Chat|New chat|Recent chats') throw new Error(`card buttons with a group chat open: ${JSON.stringify(go)}`);
            if (String(await page.evaluate(() => SillyTavern.getContext().groupId)) !== String(group)) throw new Error('Edit left the group chat');
        });

        await step("a lorebook list opened from SillyTavern's own popup is on top and works: pick, ✕, Escape and Back", async () => {
            const world = () => page.evaluate(() => SillyTavern.getContext().characters.find(character => character.name === 'Seraphina')?.data?.extensions?.world || '');
            const was = await world();
            const list = async () => {
                await page.locator('dialog.popup[open] .pt-picker-single .pt-single').first().click();
                await waitFor(page, 'the list', () => document.getElementById('pt-sheet')?.open);
                await page.waitForTimeout(350);
            };
            const gone = label => waitFor(page, `${label} closes the list only`, () => !document.getElementById('pt-sheet') && !!document.querySelector('dialog.popup[open]'));
            try {
                await page.evaluate(async () => {
                    const c = SillyTavern.getContext();
                    await c.selectCharacterById(c.characters.findIndex(character => character.name === 'Seraphina'));
                });
                await page.waitForTimeout(1500);
                await page.evaluate(() => document.getElementById('world_button').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true })));
                await waitFor(page, "SillyTavern's popup", () => !!document.querySelector('dialog.popup[open] .pt-picker-single'));
                await page.waitForTimeout(400);
                await list();
                await page.screenshot({ path: `${OUT}/${layout}-popup-list.png` });
                await page.locator('#pt-sheet .pt-overlay-close, #pt-sheet .pt-close').first().click();
                await gone('✕');
                await list();
                await page.keyboard.press('Escape');
                await gone('Escape');
                if (phone) {
                    await list();
                    await page.goBack().catch(() => {});
                    await gone('Back');
                }
                await list();
                await page.locator('#pt-sheet').getByText('Eldoria', { exact: true }).click();
                await waitFor(page, 'the lorebook is picked', () => document.querySelector('dialog.popup[open] .pt-picker-single .pt-single-label')?.textContent === 'Eldoria');
            } finally {
                await page.evaluate(async name => {
                    document.querySelector('#pt-sheet .pt-overlay-close')?.click();
                    document.querySelector('dialog.popup[open] .popup-button-ok')?.click();
                    await new Promise(resolve => setTimeout(resolve, 800));
                    const c = SillyTavern.getContext();
                    await c.writeExtensionField(c.characters.findIndex(character => character.name === 'Seraphina'), 'world', name);
                    document.getElementById('option_close_chat')?.click();
                }, was);
                await page.waitForTimeout(1200);
            }
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        // The test group, through the same endpoint as SillyTavern's own Delete.
        if (group) {
            await page.evaluate(async id => {
                const context = SillyTavern.getContext();
                if (String(context.groupId) === String(id)) {
                    document.getElementById('option_close_chat')?.click();
                    await new Promise(resolve => setTimeout(resolve, 1500));
                }
                await fetch('/api/groups/delete', { method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify({ id }) });
                await (await import('/script.js')).getCharacters();
            }, group).catch(() => {});
        }
        await page.evaluate(async ({ avatar, list }) => {
            if (list && document.body.classList.contains('charListGrid')) document.getElementById('charListGridToggle')?.click();
            if (!avatar) return;
            const st = await import('/script.js');
            await fetch('/api/characters/delete', { method: 'POST', headers: st.getRequestHeaders(), body: JSON.stringify({ avatar_url: avatar, delete_chats: true }) });
            await st.getCharacters();
        }, { avatar: guest, list: wasList }).catch(() => {});
        // SillyTavern saves the view a second later.
        await page.waitForTimeout(1500).catch(() => {});
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
