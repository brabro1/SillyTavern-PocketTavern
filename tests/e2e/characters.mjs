// The Characters place (DESIGN.md → Cards → Character card; Key screens → Character page and editor), on a
// phone and on desktop: SillyTavern's list as a grid of picture cards, a character's page
// (nothing changes until you pick something), its ⋯, Edit without opening the chat, and Back. It changes
// no character. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/characters.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/characters';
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

/** A wait that says which one it was when it times out. */
const waitFor = (page, label, fn, arg, timeout = 8000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => {
    const state = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', real: document.getElementById('pt-page')?.dataset.page ?? '', sheet: !!document.getElementById('pt-sheet'), pole: document.getElementById('character_name_pole')?.value }));
    throw new Error(`${label}: ${JSON.stringify(state)}`);
});

const tapCharacter = name => [...document.querySelectorAll('#rm_print_characters_block .character_select')].find(entry => entry.querySelector('.ch_name')?.textContent.trim() === name)?.click();

for (const layout of ['phone', 'desktop']) {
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
        if (wasList) await page.evaluate(() => document.getElementById('charListGridToggle')?.click());
        // Start in a chat with someone other than Seraphina, so a chat switch would show.
        await page.evaluate(async () => {
            const context = SillyTavern.getContext();
            const other = context.characters.findIndex(character => character.name !== 'Seraphina');
            // A fresh SillyTavern has only Seraphina: then there is no other chat to start in.
            if (other !== -1) await context.selectCharacterById(String(other));
        });
        await page.waitForTimeout(1500);
        const before = await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() ?? null);
        await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); });
        await page.waitForTimeout(300);
        await page.evaluate(() => document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click());
        await waitFor(page, 'Characters open', () => document.documentElement.dataset.ptPage === 'rightNavHolder');
        // SillyTavern keeps filters between visits: start from none, so every card is there.
        await page.evaluate(() => document.querySelector('#rm_characters_block .rm_tag_filter .clearAllFilters')?.click());
        await waitFor(page, 'character cards shown', () => document.querySelectorAll('#rm_print_characters_block .character_select').length > 0);
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${OUT}/${layout}-list.png` });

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
                wanted: SillyTavern.getContext().characters.filter(character => character.fav === true || character.fav === 'true').length,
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
            const want = ['Open their page', 'Chat', 'New chat', 'Edit', 'Lorebook', 'Duplicate', 'Export', 'Select several', 'Delete'];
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

        await step("the page's ⋯ has Export, Duplicate, Lorebooks, External media, then Delete in red; Export offers PNG and JSON", async () => {
            await page.locator('#pt-page .pt-character-title .pt-icon-button').last().click();
            await waitFor(page, 'the menu', () => !!document.querySelector('#pt-sheet .pt-list-row'));
            const menu = await page.evaluate(() => ({
                rows: [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(node => node.textContent),
                red: [...document.querySelectorAll('#pt-sheet .pt-list-row')].at(-1)?.classList.contains('pt-list-row--danger'),
            }));
            if (menu.rows.join('|') !== 'Export|Duplicate|Lorebooks|External media|Delete' || !menu.red) throw new Error(JSON.stringify(menu));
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
                await page.waitForTimeout(600);
                const savedDisk = await page.evaluate(async () => {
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
                if (!savedDisk.onDisk.includes(marker) || !savedDisk.inMem.includes(marker)) {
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
            const none = await page.evaluate(() => document.querySelector('#pt-sheet .pt-list-row-title')?.textContent);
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
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click());
            await waitFor(page, 'Characters again', () => document.documentElement.dataset.ptPage === 'rightNavHolder' && !document.getElementById('pt-page'));
            await page.waitForTimeout(500);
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

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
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
