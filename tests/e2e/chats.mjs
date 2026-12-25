// The Chats place (DESIGN.md → Key screens → Chats (home)), on a phone and on desktop: the Assistant,
// pinned and recent chats grouped by character, a row's ⋯, Search everything, opening a chat and coming
// back, desktop's panel, welcome and home button, and start-up. Test SillyTavern only; the two chats it
// makes for this are deleted afterwards.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/chats.mjs   (LAYOUT=phone or desktop runs one; ENGINE=webkit runs in Safari's engine)
import { chromium, devices, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/chats';
mkdirSync(OUT, { recursive: true });
const safari = process.env.ENGINE === 'webkit';
const browser = await (safari ? webkit.launch() : chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined }));
let failed = 0;
const TESTING = '/scripts/extensions/third-party/SillyTavern-PocketTavern/dist/testing.js';

async function step(name, fn) {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        failed++;
        console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n').slice(0, 12).join('\n      ')}`);
    }
}

/** A wait that says which one it was when it times out. */
const waitFor = (page, label, fn, arg, timeout = 8000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => {
    const state = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', chat: SillyTavern.getContext().getCurrentChatId?.() ?? null, sheet: !!document.getElementById('pt-sheet'), headers: [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-list-header')].map(el => el.textContent), query: document.querySelector(':is(#pt-home, #pt-page) .pt-chats-search input')?.value }));
    throw new Error(`${label}: ${JSON.stringify(state)}`);
});
/**
 * Two throwaway chats with Seraphina (each with a message), so she has a card with a dropdown even on a
 * fresh SillyTavern; then no chat is open. Deleted afterwards through SillyTavern's own function.
 */
async function makeChats() {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    const made = await page.evaluate(async () => {
        const context = SillyTavern.getContext();
        const id = context.characters.findIndex(character => character.name === 'Seraphina');
        await context.selectCharacterById(String(id));
        await new Promise(resolve => setTimeout(resolve, 1000));
        const script = await import('/script.js');
        const files = [];
        for (const text of ['Shall we follow the river north?', 'Tell me about the old oak.']) {
            await script.doNewChat();
            await new Promise(resolve => setTimeout(resolve, 800));
            const message = { name: context.name1, is_user: true, is_system: false, send_date: new Date().toISOString(), mes: text, extra: {} };
            context.chat.push(message);
            context.addOneMessage(message);
            await context.saveChat();
            files.push(context.getCurrentChatId());
        }
        // A group with one chat (issue #43): made the way SillyTavern's own Create button makes one.
        const groupChat = `PT test group chat ${Date.now()}`;
        const response = await fetch('/api/groups/create', {
            method: 'POST',
            headers: context.getRequestHeaders(),
            body: JSON.stringify({ name: 'PT test group', members: [context.characters[id].avatar], avatar_url: 'img/ai4.png', allow_self_responses: false, activation_strategy: 0, generation_mode: 0, disabled_members: [], fav: false, chat_id: groupChat, chats: [groupChat], auto_mode_delay: 5 }),
        });
        const group = response.ok ? (await response.json()).id : null;
        if (group) {
            await script.getCharacters();
            const { openGroupById } = await import('/scripts/group-chats.js');
            await openGroupById(group);
            await new Promise(resolve => setTimeout(resolve, 800));
            for (const text of ['We gather by the fire.', 'The night is long.']) {
                const message = { name: context.name1, is_user: true, is_system: false, send_date: new Date().toISOString(), mes: text, extra: {} };
                context.chat.push(message);
                context.addOneMessage(message);
            }
            await context.saveChat();
        }
        document.getElementById('option_close_chat')?.click();
        await new Promise(resolve => setTimeout(resolve, 1500));
        return { id, files, group };
    });
    await context.close();
    return made;
}

async function removeChats(made) {
    if (!made?.files?.length && !made?.group) return;
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await page.evaluate(async ({ id, files }) => {
        const context = SillyTavern.getContext();
        if (files.includes(context.getCurrentChatId?.())) {
            document.getElementById('option_close_chat')?.click();
            await new Promise(resolve => setTimeout(resolve, 1500));
        }
        const script = await import('/script.js');
        for (const file of files) await script.deleteCharacterChatByName(String(id), file);
    }, made);
    // The test group and its chat, through the same endpoint as SillyTavern's own Delete.
    if (made.group) {
        await page.evaluate(async group => {
            const context = SillyTavern.getContext();
            if (String(context.groupId) === String(group)) {
                document.getElementById('option_close_chat')?.click();
                await new Promise(resolve => setTimeout(resolve, 1500));
            }
            await fetch('/api/groups/delete', { method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify({ id: group }) });
        }, made.group);
    }
    await context.close();
}

const openRow = name => [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-chat-row-main')].find(row => row.querySelector('.pt-rc-title')?.textContent === name)?.click();

const made = await makeChats();

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices[safari ? 'iPhone 14' : 'Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    // Every frame of the first seconds: is SillyTavern's Characters panel visible?
    await context.addInitScript(() => {
        window.__ptFlash = 0;
        const sample = () => {
            const panel = document.getElementById('right-nav-panel');
            if (panel && document.documentElement.classList.contains('pt-on')) {
                const box = panel.getBoundingClientRect();
                const style = getComputedStyle(panel);
                if (box.width > 50 && box.height > 50 && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0.05) window.__ptFlash += 1;
            }
            if (performance.now() < 15000) requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/Mobile-UI|PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    console.log(`${layout}:`);
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await waitFor(page, 'wait 1', () => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, 60000);
        await page.waitForTimeout(5000);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());

        await step('the first seconds: Chats shows while SillyTavern still starts, a chat tapped then opens when it is ready, and off leaves nothing behind', async () => {
            // TauriTavern reads the characters and takes its splash screen away before any extension runs.
            if (await page.evaluate(() => '__TAURITAVERN__' in window)) return;
            const early = await context.newPage();
            let recent = 0;
            early.on('request', request => { if (request.url().endsWith('/api/chats/recent')) recent++; });
            // SillyTavern is kept waiting for its characters, and nothing this page changes is saved.
            await early.route('**/api/characters/all', async route => {
                await new Promise(resolve => setTimeout(resolve, 2500));
                await route.continue().catch(() => {});
            });
            await early.route('**/api/settings/save', route => route.fulfill({ json: { result: 'ok' } }));
            const isEarly = () => document.documentElement.classList.contains('pt-early') && document.querySelectorAll('.pt-chat-row-main').length > 0;
            const seen = () => early.evaluate(() => {
                const splash = document.querySelector('#loader');
                return {
                    line: document.querySelectorAll('.pt-early-line').length,
                    marks: document.querySelectorAll('.pt-early, .pt-early-splash, .pt-early-wanted').length,
                    splash: splash ? getComputedStyle(splash).opacity : '',
                };
            });
            try {
                await early.goto(ST_URL, { waitUntil: 'domcontentloaded' });
                await waitFor(early, 'Chats while starting', isEarly, null, 60000);
                await early.screenshot({ path: `${OUT}/${layout}-starting.png` });
                // It fades away.
                await waitFor(early, "SillyTavern's splash screen is away", () => getComputedStyle(document.querySelector('#loader')).opacity === '0');
                const start = await seen();
                if (start.line !== 1 || start.splash !== '0') throw new Error(`starting: ${JSON.stringify(start)}`);
                const asked = await early.evaluate(() => {
                    const row = document.querySelector('.pt-chat-row-main');
                    const box = row.getBoundingClientRect();
                    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
                });
                await (phone ? early.touchscreen.tap(asked.x, asked.y) : early.mouse.click(asked.x, asked.y));
                await waitFor(early, 'the tapped chat is marked', () => !!document.querySelector('.pt-early-wanted'));
                await waitFor(early, 'the tapped chat opened', () => SillyTavern.getContext().getCurrentChatId?.() !== undefined, null, 30000);
                const ready = await seen();
                if (ready.line || ready.marks) throw new Error(`left behind: ${JSON.stringify(ready)}`);
                if (recent > 3) throw new Error(`asked for the recent chats ${recent} times`);

                await early.goto('about:blank');
                await early.goto(ST_URL, { waitUntil: 'domcontentloaded' });
                await waitFor(early, 'Chats while starting again', isEarly, null, 60000);
                await early.evaluate(() => document.getElementById('pt_enabled').click());
                await waitFor(early, "SillyTavern's splash screen is back", () => getComputedStyle(document.querySelector('#loader')).opacity === '1');
                const off = await seen();
                if (off.line || off.marks) throw new Error(`off while starting: ${JSON.stringify(off)}`);
            } finally {
                await early.close();
            }
        });

        await step("start-up with no chat open: Chats itself, filling the window, and SillyTavern's Characters panel never flashes (issue #21)", async () => {
            const start = await page.evaluate(() => ({
                page: document.documentElement.dataset.ptPage ?? '',
                flash: window.__ptFlash,
                noChat: SillyTavern.getContext().getCurrentChatId?.() === undefined,
                rows: document.querySelectorAll(':is(#pt-home, #pt-page) .pt-chat-row').length,
                home: !!document.getElementById('pt-home'),
                width: Math.round((document.getElementById('pt-home') ?? document.getElementById('pt-page'))?.getBoundingClientRect().width ?? 0),
                room: innerWidth - (document.documentElement.classList.contains('pt-desktop') ? Math.round(document.getElementById('pt-tabbar').getBoundingClientRect().width) : 0),
                chat: document.getElementById('sheld').checkVisibility({ visibilityProperty: true }),
                edge: document.getElementById('pt-panel-edge')?.checkVisibility() ?? false,
                popout: [...document.querySelectorAll('.pt-ab-popout')].some(el => el.checkVisibility()),
            }));
            if (!start.noChat) return;
            await page.screenshot({ path: `${OUT}/${layout}-home-only.png` });
            if (start.page !== (phone ? 'pt-chats' : '') || start.home === phone || start.flash || start.rows < 1) throw new Error(JSON.stringify(start));
            if (Math.abs(start.width - start.room) > 1 || start.chat || start.edge || start.popout) throw new Error(`Chats does not have the window to itself: ${JSON.stringify(start)}`);
        });
        await step('once SillyTavern is ready the list stays as it is: nothing is drawn again under a finger', async () => {
            const fresh = await page.context().newPage();
            try {
                await fresh.goto(ST_URL, { waitUntil: 'domcontentloaded' });
                await waitFor(fresh, 'ready', () => !document.querySelector('.splash-screen') && !!document.querySelector(':is(#pt-home, #pt-page) .pt-chat-row') && !document.documentElement.classList.contains('pt-early'), null, 60000);
                await fresh.waitForTimeout(700);
                const row = await fresh.evaluateHandle(() => document.querySelector(':is(#pt-home, #pt-page) .pt-chat-row'));
                await fresh.waitForTimeout(3500);
                if (!await row.evaluate(el => el.isConnected)) throw new Error('Chats was drawn again after the start');
            } finally {
                await fresh.close();
            }
        });
        await waitFor(page, 'Chats list loaded', () => !!document.querySelector(':is(#pt-home, #pt-page) .pt-quick-picks') && !!document.querySelector(':is(#pt-home, #pt-page) .pt-chat-row'));
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${OUT}/${layout}-home.png` });

        await step('Most chatted cards first (ranked by usage), then pinned and recent chats in strict chronological order (Today before Yesterday); no message box', async () => {
            const home = await page.evaluate(() => ({
                first: document.querySelector(':is(#pt-home, #pt-page) .pt-chats-results > *')?.querySelector('.pt-quick-picks') ? 'pt-quick-picks' : '',
                firstHeader: document.querySelector(':is(#pt-home, #pt-page) .pt-chats-picks-section .pt-list-header')?.textContent ?? '',
                picks: [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-quick-pick-name')].map(el => el.textContent),
                metas: [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-quick-pick-meta')].map(el => el.textContent),
                size: Math.round(document.querySelector(':is(#pt-home, #pt-page) .pt-quick-pick .pt-avatar')?.getBoundingClientRect().width ?? 0),
                headers: [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-list-header')].map(el => el.textContent),
                rows: document.querySelectorAll(':is(#pt-home, #pt-page) .pt-chat-row').length,
                box: getComputedStyle(document.getElementById('form_sheld')).display,
                root: !!document.getElementById('pt-home') || document.getElementById('pt-appbar').classList.contains('pt-ab-root'),
            }));
            const dayOrder = ['Today', 'Yesterday', 'Earlier this week', 'Older'];
            const dateHeaders = home.headers.filter(header => dayOrder.includes(header));
            const sortedDates = [...dateHeaders].sort((a, b) => dayOrder.indexOf(a) - dayOrder.indexOf(b));
            if (home.first !== 'pt-quick-picks' || home.firstHeader !== 'Most chatted' || home.picks.length < 2 || home.size !== (phone ? 56 : 72) || !home.metas.length) throw new Error(`picks: ${JSON.stringify(home)}`);
            if (!dateHeaders.length || dateHeaders.join('|') !== sortedDates.join('|')) throw new Error(`date headers out of order: ${JSON.stringify(dateHeaders)}`);
            if (!home.rows || home.box !== 'none' || !home.root) throw new Error(JSON.stringify(home));
            if (new Set(home.picks).size !== home.picks.length) throw new Error(`a pick shows twice: ${home.picks}`);
        });

        await step('Recent | By character toggle switches cleanly, and search stands alone', async () => {
            await page.locator(':is(#pt-home, #pt-page) .pt-chats-mode-btn[data-mode="character"]').click();
            await waitFor(page, 'By character view active', () => document.querySelector(':is(#pt-home, #pt-page) .pt-chats-mode-btn[data-mode="character"]')?.getAttribute('aria-selected') === 'true'
                && [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-list-header')].some(el => el.textContent === 'Characters'));
            await page.screenshot({ path: `${OUT}/${layout}-by-character.png` });
            await page.locator(':is(#pt-home, #pt-page) .pt-chats-mode-btn[data-mode="recent"]').click();
            await waitFor(page, 'Recent view restored', () => document.querySelector(':is(#pt-home, #pt-page) .pt-chats-mode-btn[data-mode="recent"]')?.getAttribute('aria-selected') === 'true');
            // A chat starts from a character: no + beside search.
            if (await page.evaluate(() => document.querySelectorAll('.pt-chats-search button:not(.pt-search-box *)').length)) throw new Error('a button beside Search everything');
        });

        await step("a Most chatted character card opens that person's page, not a chat, and Back returns to Chats", async () => {
            const target = await page.evaluate(() => {
                const picks = [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-quick-pick')];
                const idx = picks.findIndex(el => el.querySelector('.pt-quick-pick-name')?.textContent !== 'Assistant');
                return { idx, name: picks[idx]?.querySelector('.pt-quick-pick-name')?.textContent ?? '' };
            });
            if (target.idx < 0 || !target.name) throw new Error('no non-Assistant pick found');
            await page.evaluate(idx => document.querySelectorAll(':is(#pt-home, #pt-page) .pt-quick-pick')[idx].click(), target.idx);
            await waitFor(page, `${target.name}'s page`, who => document.getElementById('pt-page')?.dataset.page === 'pt-character' && document.querySelector('#pt-page .pt-character-name, #pt-page [role="heading"]')?.textContent.includes(who), target.name, 10000);
            const chat = await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.());
            if (chat !== undefined) throw new Error(`a chat opened: ${chat}`);
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor(page, 'back on Chats', () => (document.documentElement.dataset.ptPage === 'pt-chats' || (!document.documentElement.dataset.ptPage && !!document.getElementById('pt-home'))));
        });

        await step("a recent chat's picture opens the character page; the rest of the row opens the chat", async () => {
            const name = await page.evaluate(() => {
                const row = document.querySelector(':is(#pt-home, #pt-page) .pt-chat-row-picture--link')?.closest('.pt-chat-row');
                return row?.querySelector('.pt-rc-title')?.textContent;
            });
            if (!name) throw new Error('no row with a picture link');
            await page.evaluate(() => document.querySelector(':is(#pt-home, #pt-page) .pt-chat-row-picture--link').click());
            await waitFor(page, `${name}'s page`, () => document.getElementById('pt-page')?.dataset.page === 'pt-character', null, 10000);
            if (await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.()) !== undefined) throw new Error('the picture opened the chat');
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor(page, 'back on Chats', () => (document.documentElement.dataset.ptPage === 'pt-chats' || (!document.documentElement.dataset.ptPage && !!document.getElementById('pt-home'))));
            await page.evaluate(openRow, name);
            await waitFor(page, `${name}'s chat`, who => SillyTavern.getContext().name2 === who && document.querySelectorAll('#chat .mes').length > 0, name, 10000);
            if (phone) {
                await page.locator('#pt-appbar .pt-ab-back').click();
                await waitFor(page, 'back on Chats', () => SillyTavern.getContext().getCurrentChatId?.() === undefined && (document.documentElement.dataset.ptPage === 'pt-chats' || (!document.documentElement.dataset.ptPage && !!document.getElementById('pt-home'))));
            } else {
                // The next steps start with no chat open, as before. The chat settles first (closing one that is
                // still loading makes SillyTavern throw), and SillyTavern's start screen then needs a moment.
                await page.waitForTimeout(1500);
                await page.evaluate(() => document.getElementById('option_close_chat')?.click());
                await waitFor(page, 'no chat open', () => SillyTavern.getContext().getCurrentChatId?.() === undefined, null, 10000);
                await page.waitForTimeout(2500);
            }
        });

        await step('a group chat opens as the group, from Chats and from another chat (issue #43)', async () => {
            if (!made.group) throw new Error('the test group was not made');
            const inGroup = () => page.waitForFunction(group => {
                const context = SillyTavern.getContext();
                return String(context.groupId) === String(group) && document.querySelectorAll('#chat .mes').length >= 2
                    && document.getElementById('pt-appbar')?.textContent.includes('PT test group');
            }, made.group, { timeout: 10000 }).catch(async () => {
                throw new Error(`group not open: ${JSON.stringify(await page.evaluate(() => ({ group: SillyTavern.getContext().groupId ?? null, chat: SillyTavern.getContext().getCurrentChatId?.() ?? null, title: document.getElementById('pt-appbar')?.textContent ?? '' })))}`);
            });
            await page.evaluate(openRow, 'PT test group');
            await inGroup();
            if (phone) {
                await page.locator('#pt-appbar .pt-ab-back').click();
                await waitFor(page, 'back on Chats', () => SillyTavern.getContext().getCurrentChatId?.() === undefined && (document.documentElement.dataset.ptPage === 'pt-chats' || (!document.documentElement.dataset.ptPage && !!document.getElementById('pt-home'))));
            } else {
                // From a character's chat straight to the group: it once loaded the group's messages under the character.
                await page.locator('.pt-tab[data-tab="chat"]').click();
                await waitFor(page, 'the list beside the group', () => !!document.querySelector('#pt-page .pt-chat-row'));
                await page.evaluate(openRow, 'Seraphina');
                await waitFor(page, "Seraphina's chat", () => SillyTavern.getContext().name2 === 'Seraphina' && !SillyTavern.getContext().groupId, null, 10000);
                await page.waitForTimeout(800);
                await page.evaluate(openRow, 'PT test group');
                await inGroup();
                await page.waitForTimeout(1500);
                await page.evaluate(() => document.getElementById('option_close_chat')?.click());
                await waitFor(page, 'no chat open', () => SillyTavern.getContext().getCurrentChatId?.() === undefined, null, 10000);
                await page.waitForTimeout(2500);
            }
        });

        if (!phone) await step('on a computer the quick picks scroll with the wheel and a drag, and a drag opens nothing', async () => {
            await page.evaluate(() => document.querySelector(':is(#pt-home, #pt-page) .pt-quick-picks').scrollLeft = 0);
            // A fresh SillyTavern (CI) has only a pick or two: the row is narrowed until there is something to scroll.
            const room = await page.evaluate(async () => {
                const r = document.querySelector(':is(#pt-home, #pt-page) .pt-quick-picks');
                if (r.scrollWidth - r.clientWidth < 120) {
                    // Wide enough that the scroll arrows at either end leave the middle free to drag.
                    r.style.maxWidth = '160px';
                    r.dispatchEvent(new Event('scroll'));
                    await new Promise(resolve => setTimeout(resolve, 200));
                }
                return r.scrollWidth - r.clientWidth;
            });
            if (room < 40) throw new Error(`the test data has too few picks to scroll (${room}px)`);
            const row = await page.locator(':is(#pt-home, #pt-page) .pt-quick-picks').boundingBox();
            const arrows = () => page.evaluate(() => { const w = document.querySelector(':is(#pt-home, #pt-page) .pt-scroll-row'); return { start: w.classList.contains('pt-scroll-row--start'), end: w.classList.contains('pt-scroll-row--end') }; });
            const atStart = await arrows();
            if (atStart.start || !atStart.end) throw new Error(`arrows at the start: ${JSON.stringify(atStart)}`);
            await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2);
            await page.mouse.wheel(0, 200);
            await page.waitForTimeout(300);
            const wheeled = await page.evaluate(() => document.querySelector(':is(#pt-home, #pt-page) .pt-quick-picks').scrollLeft);
            if (wheeled < 40) throw new Error(`the wheel moved the picks ${wheeled}px`);
            const before = wheeled;
            await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2);
            await page.mouse.down();
            await page.mouse.move(row.x + row.width / 2 + 40, row.y + row.height / 2, { steps: 4 });
            await page.mouse.move(row.x + row.width / 2 + 90, row.y + row.height / 2, { steps: 4 });
            await page.mouse.up();
            await page.waitForTimeout(400);
            const dragged = await page.evaluate(() => ({ left: document.querySelector(':is(#pt-home, #pt-page) .pt-quick-picks').scrollLeft, page: document.documentElement.dataset.ptPage }));
            if (before - dragged.left < 40 || dragged.page) throw new Error(`drag: ${before} → ${JSON.stringify(dragged)}`);
            await page.evaluate(() => { const r = document.querySelector(':is(#pt-home, #pt-page) .pt-quick-picks'); r.scrollLeft = 0; r.style.removeProperty('max-width'); });
        });

        await step('a character with several chats gets one card: their latest, and a dropdown with New chat, All chats, Character and the rest', async () => {
            const toggle = page.locator(':is(#pt-home, #pt-page) .pt-chat-group-toggle').first();
            if (!await toggle.count()) throw new Error('no character with more than one chat in the test data');
            await toggle.click();
            const open = await page.evaluate(() => {
                const card = document.querySelector(':is(#pt-home, #pt-page) .pt-chat-group-card--open');
                return { actions: [...card.querySelectorAll('.pt-chat-group-action')].map(el => el.textContent), rows: card.querySelectorAll('.pt-chat-row').length, others: [...card.querySelectorAll('.pt-chat-group-panel .pt-rc-title')].map(el => el.textContent), who: card.querySelector('.pt-rc-title').textContent, expanded: card.querySelector('.pt-chat-group-toggle').getAttribute('aria-expanded') };
            });
            await page.screenshot({ path: `${OUT}/${layout}-group.png` });
            await toggle.click();
            if (open.actions.join() !== 'New chat,All chats,Character' || open.rows < 2 || open.expanded !== 'true' || open.others.includes(open.who)) throw new Error(JSON.stringify(open));
        });

        await step("a row's ⋯ offers New chat, All chats, Pin, Rename and Delete, and does not open the chat", async () => {
            const menuOf = async row => {
                // Rows get their real height as they come on screen, and Safari moves the ones after them then.
                await row.locator('.pt-rc-more').evaluate(button => button.scrollIntoView({ block: 'center' }));
                await page.waitForTimeout(200);
                await row.locator('.pt-rc-more').click();
                await waitFor(page, 'wait 2', () => !!document.querySelector('#pt-sheet .pt-list-row'));
                const items = await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(el => el.textContent));
                await page.screenshot({ path: `${OUT}/${layout}-row-menu.png` });
                await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
                await waitFor(page, 'wait 3', () => !document.getElementById('pt-sheet'));
                return items;
            };
            // One of this test's own chats: new, so it is also on SillyTavern's start screen, whose buttons Pin uses.
            const items = await menuOf(page.locator(':is(#pt-home, #pt-page) .pt-chat-row:visible', { has: page.locator('.pt-rc-title', { hasText: /^Seraphina$/ }) }).first());
            for (const want of ['New chat', 'All chats', 'Rename', 'Delete']) if (!items.includes(want)) throw new Error(`no "${want}": ${items.join(', ')}`);
            if (!items.some(item => /^(Pin|Unpin)$/.test(item))) throw new Error(`no Pin: ${items.join(', ')}`);
            if (items.at(-1) !== 'Delete') throw new Error('Delete is not last');
            // Every row can be renamed, also an old chat SillyTavern's start screen does not list.
            const rows = page.locator(':is(#pt-home, #pt-page) .pt-chat-row:visible');
            for (const index of [0, (await rows.count()) - 1]) {
                const others = await menuOf(rows.nth(index));
                if (!others.includes('Rename')) throw new Error(`row ${index} has no Rename: ${others.join(', ')}`);
            }
            if (await page.evaluate(() => SillyTavern.getContext().getCurrentChatId?.() !== undefined)) throw new Error('⋯ opened the chat');
        });

        await step('Search everything groups what it finds (Places, Characters, Chats, Settings); Enter opens the first', async () => {
            await page.locator(':is(#pt-home, #pt-page) .pt-chats-search input').fill('seraphina');
            await waitFor(page, 'wait 4', () => {
                const headers = [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-list-header')].map(el => el.textContent);
                return headers.includes('Characters') && headers.includes('Chats');
            }, null, 8000);
            await page.locator(':is(#pt-home, #pt-page) .pt-chats-search input').fill('chats');
            await waitFor(page, 'wait 5', () => [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-list-header')].some(el => el.textContent === 'Places'), null, 8000);
            await page.screenshot({ path: `${OUT}/${layout}-search.png` });
            await page.locator(':is(#pt-home, #pt-page) .pt-chats-search input').fill('chat width');
            await waitFor(page, 'wait 6', () => /chat width/i.test(document.querySelector(':is(#pt-home, #pt-page) .pt-chats-results .pt-list-row-title')?.textContent ?? ''), null, 8000);
            await page.locator(':is(#pt-home, #pt-page) .pt-chats-search input').press('Enter');
            // On a computer Messages has it too, and comes first.
            await waitFor(page, 'wait 7', want => document.documentElement.dataset.ptPage === want, phone ? 'user-settings-button' : 'pt-display', 8000);
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="chat"]').click());
            await waitFor(page, 'wait 8', () => (document.documentElement.dataset.ptPage === 'pt-chats' || (!document.documentElement.dataset.ptPage && !!document.getElementById('pt-home'))));
            await page.locator(':is(#pt-home, #pt-page) .pt-search-box-clear').click();
            await waitFor(page, 'list back after Clear', () => [...document.querySelectorAll(':is(#pt-home, #pt-page) .pt-list-header')].some(el => ['Today', 'Yesterday', 'Earlier this week', 'Older'].includes(el.textContent)));
        });

        await step(phone
            ? 'a row opens its chat over the Chats page; ‹ shows Chats at once and closes the chat (issue #21)'
            : 'a row opens its chat in place of the main screen, Chats lists them beside it with Open now; home shows the main screen at once and closes the chat (issue #21)', async () => {
            await page.evaluate(openRow, 'Seraphina');
            await waitFor(page, 'wait 9', () => document.querySelectorAll('#chat .mes').length > 0 && document.querySelector('.pt-ab-title')?.textContent === 'Seraphina', null, 10000);
            await page.waitForTimeout(600);
            if (!phone) {
                const alone = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', home: !!document.getElementById('pt-home'), lit: document.querySelectorAll('.pt-tab-on').length }));
                if (alone.page || alone.home || alone.lit) throw new Error(`the chat does not have the room to itself: ${JSON.stringify(alone)}`);
                await page.locator('.pt-tab[data-tab="chat"]').click();
                await waitFor(page, 'the list beside the chat', () => document.documentElement.dataset.ptPage === 'pt-chats' && !!document.querySelector('#pt-page .pt-chat-row--open'));
            }
            const opened = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', now: document.querySelector(':is(#pt-home, #pt-page) .pt-chat-row--open .pt-rc-title')?.textContent }));
            if (phone ? opened.page !== '' : (opened.page !== 'pt-chats' || opened.now !== 'Seraphina')) throw new Error(JSON.stringify(opened));
            await page.screenshot({ path: `${OUT}/${layout}-opened.png` });
            // The Chats home shows in the same frame as the tap, before SillyTavern has closed the chat.
            const first = await page.evaluate(sel => {
                document.querySelector(sel).click();
                return { home: document.documentElement.dataset.ptPage ?? (document.getElementById('pt-home') ? 'main' : ''), chat: document.getElementById('sheld').checkVisibility({ visibilityProperty: true }), open: SillyTavern.getContext().getCurrentChatId?.() !== undefined };
            }, phone ? '#pt-appbar .pt-ab-back' : '#pt-appbar .pt-ab-home');
            if (first.home !== (phone ? 'pt-chats' : 'main') || (!phone && first.chat) || !first.open) throw new Error(`Back did not show the Chats home at once: ${JSON.stringify(first)}`);
            await waitFor(page, 'wait 10', () => SillyTavern.getContext().getCurrentChatId?.() === undefined, null, 8000);
            // Wait past timers to confirm Chats stays.
            await page.waitForTimeout(700);
            const closed = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', title: [...document.querySelectorAll('.pt-ab-title, .pt-ab-panel-title, .pt-home-title')].find(el => el.checkVisibility())?.textContent, open: document.querySelectorAll(':is(#pt-home, #pt-page) .pt-chat-row--open').length }));
            if (closed.page !== (phone ? 'pt-chats' : '') || closed.title !== 'Chats' || closed.open) throw new Error(JSON.stringify(closed));
        });

        await step('with no chat open, leaving any other place comes back to Chats', async () => {
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-lorebooks"]').click());
            await waitFor(page, 'Lorebooks', () => document.documentElement.dataset.ptPage === 'pt-lorebooks');
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="chat"]').click());
            await waitFor(page, 'Chats again', () => (document.documentElement.dataset.ptPage === 'pt-chats' || (!document.documentElement.dataset.ptPage && !!document.getElementById('pt-home'))));
        });

        if (!phone) await step('with no chat open, a place opens in the panel beside Chats; its tab, or Chats, closes it', async () => {
            const look = () => page.evaluate(() => {
                const box = id => { const el = document.getElementById(id); if (!el?.checkVisibility()) return null; const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; };
                return { page: document.documentElement.dataset.ptPage ?? '', home: box('pt-home'), bar: box('pt-appbar'), rail: box('pt-tabbar'), width: innerWidth };
            });
            for (const [id, closer] of [['pt-settings', 'pt-settings'], ['rightNavHolder', 'chat'], ['ai-config-button', 'chat']]) {
                await page.locator(`.pt-tab[data-tab="${id}"]`).click();
                await waitFor(page, `${id} beside Chats`, want => document.documentElement.dataset.ptPage === want, id);
                await page.waitForTimeout(300);
                const beside = await look();
                if (!beside.home || beside.home[0] <= beside.rail[1] + 300 || beside.home[1] !== beside.width || beside.bar?.[1] !== beside.home[0]) throw new Error(`${id} is not beside Chats: ${JSON.stringify(beside)}`);
                await page.locator(`.pt-tab[data-tab="${closer}"]`).click();
                await waitFor(page, `${id} closed`, () => !document.documentElement.dataset.ptPage);
                // Chats takes the room back in one slide.
                await page.waitForTimeout(400);
                const alone = await look();
                if (alone.home?.[0] !== alone.rail[1] || alone.bar) throw new Error(`Chats is not alone again: ${JSON.stringify(alone)}`);
            }
        });

        if (!phone) await step('Chats fills the window: one header line, one list with columns that line up, and it makes room for a panel with no empty wait', async () => {
            const look = () => page.evaluate(() => {
                const at = sel => { const b = document.querySelector(`#pt-home ${sel}`).getBoundingClientRect(); return { left: b.left, right: b.right, mid: Math.round(b.top + b.height / 2) }; };
                const rows = [...document.querySelectorAll('#pt-home .pt-chats-rows > *')].map(row => row.querySelector('.pt-chat-row-main'));
                const edges = sel => [...new Set(rows.map(row => row.querySelector(sel)).filter(Boolean).map(el => Math.round(el.getBoundingClientRect().left)))];
                return { title: at('.pt-home-title').mid, search: at('.pt-search-box').mid, end: at('.pt-search-box').right, names: edges('.pt-rc-title'), words: edges('.pt-bubble'), tall: Math.max(...rows.map(row => row.offsetHeight)), width: innerWidth, over: document.querySelector('#pt-home > .pt-page-body').scrollWidth - document.querySelector('#pt-home > .pt-page-body').clientWidth };
            });
            const wide = await look();
            if (Math.abs(wide.title - wide.search) > 2) throw new Error(`the header is not one line: ${JSON.stringify(wide)}`);
            if (wide.names.length !== 1 || wide.words.length !== 1 || wide.tall > 64 || wide.end < wide.width - 120 || wide.over > 1) throw new Error(`Chats does not fill the window: ${JSON.stringify(wide)}`);
            await page.locator('.pt-tab[data-tab="rightNavHolder"]').click();
            await waitFor(page, 'Characters beside Chats', () => document.documentElement.dataset.ptPage === 'rightNavHolder');
            await page.waitForTimeout(400);
            // Closing one of SillyTavern's pages gives its room back in the same moment, and what is beside it slides.
            const closed = await page.evaluate(async () => {
                document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click();
                await new Promise(done => requestAnimationFrame(() => done()));
const home = document.getElementById('pt-home');
                const moves = home.getAnimations().some(move => move.id === 'pt-move');
                // Its right edge, where search and the times are, never moves.
                const right = [];
                for (let i = 0; i < 20; i++) {
                    right.push(Math.round(home.querySelector('.pt-search-box').getBoundingClientRect().right));
                    await new Promise(done => requestAnimationFrame(() => done()));
                }
                return { page: document.documentElement.dataset.ptPage ?? '', moves, right: [...new Set(right)], left: home.offsetLeft, rail: document.getElementById('pt-tabbar').offsetWidth };
            });
            if (closed.page || !closed.moves || closed.right.length !== 1 || closed.left !== closed.rail) throw new Error(`the panel's room was not given back smoothly: ${JSON.stringify(closed)}`);
            // The tab you are on is the filled one.
            await page.waitForTimeout(400);
            const filled = await page.evaluate(() => [...document.querySelectorAll('.pt-tab[data-tab]')].filter(tab => Number(getComputedStyle(tab.querySelector('.pt-svg-filled') ?? tab.querySelector('.pt-svg')).opacity) === 1).map(tab => tab.dataset.tab));
            if (filled.join() !== 'chat') throw new Error(`filled tabs: ${filled.join(', ')}`);
        });

        if (!phone) await step('a panel that closes slides away with what was on it, and Chats follows its edge all the way', async () => {
            // One of SillyTavern's own pages, one with sections open, and one of Pocket Tavern's.
            for (const tab of ['rightNavHolder', 'sys-settings-button', 'advanced-formatting-button', 'pt-lorebooks']) {
                await page.evaluate(id => document.querySelector(`.pt-tab[data-tab="${id}"]`).click(), tab);
                await waitFor(page, tab, want => document.documentElement.dataset.ptPage === want, tab);
                await page.waitForTimeout(600);
                const seen = await page.evaluate(async id => {
                    const out = [];
                    document.querySelector(`.pt-tab[data-tab="${id}"]`).click();
                    const start = performance.now();
                    while (performance.now() - start < 600) {
                        await new Promise(requestAnimationFrame);
                        const panel = document.querySelector('.pt-leaving');
                        if (!panel) continue;
                        const content = document.querySelector('[data-pt-leaving]') ?? panel.querySelector('.pt-page');
                        // A slide the browser draws on its own runs ahead of Chats, and the background showed between them.
                        if ([panel, content].some(one => one?.getAnimations().some(move => move.effect.getKeyframes().some(frame => frame.transform && frame.transform !== 'none')))) out.alone = true;
                        const box = content?.getBoundingClientRect();
                        const edge = panel.getBoundingClientRect().right;
                        const full = !!content && box.height > 300 && getComputedStyle(content).opacity === '1' && getComputedStyle(content).visibility === 'visible';
                        out.push({ edge: Math.round(edge), gap: Math.round(document.getElementById('pt-home').getBoundingClientRect().left - edge), apart: Math.round((box?.right ?? 0) - edge), full });
                    }
                    if (out.alone) throw new Error('the panel slides on its own clock');
                    return out;
                }, tab);
                const edges = seen.map(frame => frame.edge);
                if (new Set(edges).size < 4 || Math.max(...edges) - Math.min(...edges) < 200) throw new Error(`${tab}: the panel did not slide (${edges.join(', ')})`);
                if (seen.some(frame => !frame.full || Math.abs(frame.apart) > 2)) throw new Error(`${tab}: it was empty, or came apart: ${JSON.stringify(seen.find(frame => !frame.full || Math.abs(frame.apart) > 2))}`);
                const gaps = seen.map(frame => frame.gap);
                if (Math.max(...gaps) - Math.min(...gaps) > 3) throw new Error(`${tab}: Chats was ${Math.min(...gaps)} to ${Math.max(...gaps)}px from the panel`);
                if (await page.evaluate(() => document.querySelectorAll('.pt-leaving, [data-pt-leaving]').length)) throw new Error(`${tab}: something stayed behind`);
            }
            // Opened again while it slides away: it is simply open.
            await page.evaluate(async () => {
                const tab = document.querySelector('.pt-tab[data-tab="rightNavHolder"]');
                tab.click();
                await new Promise(resolve => setTimeout(resolve, 600));
                tab.click();
                await new Promise(resolve => setTimeout(resolve, 80));
                tab.click();
                await new Promise(resolve => setTimeout(resolve, 700));
            });
            const again = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage, left: Math.round(document.getElementById('right-nav-panel').getBoundingClientRect().left), marks: document.querySelectorAll('.pt-leaving, [data-pt-leaving]').length }));
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click());
            await page.waitForTimeout(500);
            if (again.page !== 'rightNavHolder' || again.left !== 88 || again.marks) throw new Error(`opened again: ${JSON.stringify(again)}`);
        });

        if (!phone) await step('scrolled, the arrow of Most chatted and the large card pass under the search field', async () => {
            const over = await page.evaluate(() => {
                const list = document.querySelector('#pt-home .pt-quick-picks');
                const arrow = list.parentElement.querySelector('.pt-scroll-arrow--end');
                const search = document.querySelector('#pt-home .pt-chats-search').getBoundingClientRect();
                const body = document.querySelector('#pt-home > .pt-page-body');
                arrow.style.cssText = 'display: grid';
                const box = arrow.getBoundingClientRect();
                body.scrollTop += box.top + box.height / 2 - (search.top + search.height / 2);
                const now = arrow.getBoundingClientRect();
                const hit = document.elementFromPoint(now.left + now.width / 2, now.top + now.height / 2);
                const result = { met: Math.abs(now.top - search.top) < 60, over: arrow.contains(hit) };
                arrow.style.cssText = '';
                body.scrollTop = 0;
                return result;
            });
            if (!over.met || over.over) throw new Error(JSON.stringify(over));
            // The large card of Picture first: its words stay in its own layer, and the field is above it.
            const card = await page.evaluate(() => {
                const search = document.querySelector('#pt-home .pt-chats-search');
                const body = document.querySelector('#pt-home > .pt-page-body');
                const probe = document.createElement('button');
                probe.className = 'pt-hero-card';
                probe.innerHTML = '<span class="pt-hero-card-text"><span class="pt-hero-card-name">PT</span></span>';
                body.querySelector('.pt-quick-picks').closest('section, .pt-picks').before(probe);
                const box = search.getBoundingClientRect();
                const label = probe.querySelector('.pt-hero-card-text');
                const at = label.getBoundingClientRect();
                body.scrollTop += at.top + at.height / 2 - (box.top + box.height / 2);
                const name = label.getBoundingClientRect();
                const y = box.top + box.height / 2;
                const hit = document.elementFromPoint(box.left + box.width / 2, y);
                const result = { name: [name.top, name.bottom, y], met: name.top < y && name.bottom > y, over: probe.contains(hit) };
                probe.remove();
                body.scrollTop = 0;
                return result;
            });
            if (!card.met || card.over) throw new Error(`large card: ${JSON.stringify(card)}`);
        });

        if (!phone) await step('search is only an icon at the end of the title until it is used, and stays open while there are words in it', async () => {
            const box = page.locator('#pt-home .pt-search-box');
            const width = async () => Math.round((await box.boundingBox()).width);
            const input = box.locator('input');
            await page.evaluate(() => document.activeElement?.blur?.());
            const icon = await width();
            const line = await page.evaluate(() => { const [title, search] = ['.pt-home-title', '.pt-chats-search'].map(one => document.querySelector(`#pt-home ${one}`).getBoundingClientRect()); return Math.abs(title.top + title.height / 2 - search.top - search.height / 2); });
            await box.click();
            const open = await width();
            await input.fill('sera');
            await page.evaluate(() => document.activeElement?.blur?.());
            const words = await width();
            await input.fill('');
            await page.evaluate(() => document.activeElement?.blur?.());
            await page.waitForTimeout(300);
            const after = await width();
            if (icon !== 44 || open < 200 || words !== open || after !== 44 || line > 2) throw new Error(JSON.stringify({ icon, open, words, after, line }));
        });

        if (!phone) {
            await step('Ctrl+K focuses Search everything', async () => {
                await page.evaluate(() => document.activeElement?.blur?.());
                await page.keyboard.press(process.platform === 'darwin' ? 'Meta+KeyK' : 'Control+KeyK');
                await waitFor(page, 'wait 13', () => document.activeElement?.closest?.('.pt-chats-search'));
            });
        }

        await step('a chat background shows behind Chats while no chat is open, in the same place; its switch and the theme background take it off', async () => {
            const prev = await page.evaluate(() => { const s = SillyTavern.getContext().extensionSettings.mobileUI; return { theme: s.theme, themeBackdrop: s.themeBackdrop, bgOnHome: s.bgOnHome, bgDim: s.bgDim, bg: document.getElementById('bg1').style.backgroundImage }; });
            const set = patch => page.evaluate(async patch => {
                const { appearance } = await import(new URL('testing.js', [...document.querySelectorAll('link[href*="dist/style.css"]')].at(-1).href).href);
                const { bg, ...rest } = patch;
                if (bg !== undefined) document.getElementById('bg1').style.backgroundImage = bg;
                Object.assign(SillyTavern.getContext().extensionSettings.mobileUI, rest);
                appearance.applyAppearance();
                await new Promise(resolve => setTimeout(resolve, 200));
            }, patch);
            const look = () => page.evaluate(() => {
                const home = document.querySelector('#pt-home, #pt-page[data-page="pt-chats"]');
                const style = getComputedStyle(home, '::before');
                const box = home.getBoundingClientRect();
                return { image: /backgrounds\/bedroom/.test(style.backgroundImage), dim: /0\.4/.test(style.backgroundImage), left: Math.round(box.left + parseFloat(style.left)), top: Math.round(box.top + parseFloat(style.top)), width: parseFloat(style.width), window: innerWidth, sheet: getComputedStyle(home.querySelector('.pt-chats-section')).backgroundColor, css: !!document.getElementById('pt-home-css') };
            });
            try {
                await set({ theme: 'pocket', themeBackdrop: false, bgOnHome: true, bgDim: 40, bg: 'url("backgrounds/bedroom%20clean.jpg")' });
                const on = await look();
                if (!on.image || !on.dim || on.left || on.top || Math.abs(on.width - on.window) > 1 || /rgba\(0, 0, 0, 0\)/.test(on.sheet)) throw new Error(`on: ${JSON.stringify(on)}`);
                await page.screenshot({ path: `${OUT}/${layout}-home-picture.png` });
                if (phone) {
                    const field = await page.evaluate(() => {
                        const strip = document.querySelector('#pt-page .pt-chats-search');
                        const body = strip.closest('.pt-page-body');
                        body.scrollTop = 200;
                        const gap = strip.querySelector('.pt-search-box').getBoundingClientRect().top - body.getBoundingClientRect().top;
                        body.scrollTop = 0;
                        return { strip: getComputedStyle(strip).backgroundColor, box: getComputedStyle(strip.querySelector('.pt-search-box')).backgroundColor, gap: Math.round(gap) };
                    });
                    if (field.strip !== 'rgba(0, 0, 0, 0)' || /, 0\)$/.test(field.box) || Math.abs(field.gap) > 1) throw new Error(`the search field does not float on the picture: ${JSON.stringify(field)}`);
                }
                await set({ bgOnHome: false });
                const off = await look();
                if (off.image || off.css || !await page.evaluate(() => document.documentElement.classList.contains('pt-glass'))) throw new Error(`off: ${JSON.stringify(off)}`);
                await set({ bgOnHome: true, themeBackdrop: true });
                const own = await look();
                if (own.image || own.css) throw new Error(`the theme's own: ${JSON.stringify(own)}`);
            } finally {
                await set(prev);
            }
        });

        if (!phone) await step('what is open beside the chat stays: a chat opening, a new chat, a press in the chat and Home change nothing, and the characters stay a list', async () => {
            const now = () => page.evaluate(() => `${document.documentElement.dataset.ptPage ?? ''} ${document.querySelector('#rm_characters_block').checkVisibility() ? 'list' : ''}`.trim());
            const chatIs = open => waitFor(page, open ? 'the chat' : 'Chats', open => !!SillyTavern.getContext().getCurrentChatId?.() === open && !!document.getElementById('pt-home') !== open, open, 10000);
            if (await page.evaluate(() => !document.getElementById('pt-home'))) await page.locator('#pt-appbar :is(.pt-ab-home, .pt-ab-desk-home):visible').first().click();
            await chatIs(false);
            for (const [tab, want] of [['rightNavHolder', 'rightNavHolder list'], ['pt-settings', 'pt-settings']]) {
                await page.locator(`.pt-tab[data-tab="${tab}"]`).click();
                await waitFor(page, 'the panel', tab => document.documentElement.dataset.ptPage === tab, tab);
                await page.waitForTimeout(500);
                const stays = async what => {
                    await page.waitForTimeout(700);
                    if (await now() !== want) throw new Error(`${what}: "${await now()}" instead of "${want}"`);
                };
                // The card of whoever you open is never drawn over the list on the way either.
                await page.evaluate(() => {
                    window.__cards = 0;
                    const look = () => { if (document.querySelector('#rm_ch_create_block').checkVisibility()) window.__cards += 1; window.__look = requestAnimationFrame(look); };
                    look();
                });
                await page.evaluate(openRow, 'Seraphina');
                await chatIs(true);
                await stays('a chat opened');
                const cards = await page.evaluate(() => { cancelAnimationFrame(window.__look); return window.__cards; });
                if (cards) throw new Error(`the list gave way to a card for ${cards} frames`);
                await page.mouse.click(1250, 300);
                await stays('a press in the chat');
                await page.locator('#pt-appbar .pt-ab-desk-home').click();
                await chatIs(false);
                await stays('Home');
                await page.locator(`.pt-tab[data-tab="${tab}"]`).click();
                await waitFor(page, 'closed by its tab', () => !document.documentElement.dataset.ptPage);
            }
        });

        if (phone) await step('with a browser bar that takes part of the screen, every page still ends above the tabs', async () => {
            // Some browsers count 100dvh without their own bar at the bottom: the box the tabs stand in is then shorter than it.
            await page.evaluate(() => document.documentElement.style.setProperty('height', `${innerHeight - 56}px`, 'important'));
            try {
                for (const tab of ['chat', 'rightNavHolder', 'pt-lorebooks', 'pt-ai', 'pt-settings', 'ai-config-button']) {
                    await page.evaluate(async tab => {
                        const t = await import('/scripts/extensions/third-party/SillyTavern-PocketTavern/dist/testing.js');
                        t.pages.openPage(tab === 'chat' ? 'pt-chats' : tab);
                    }, tab);
                    await page.waitForTimeout(500);
                    const ends = await page.evaluate(() => ({
                        page: Math.round((document.getElementById('pt-page') ?? document.querySelector('#top-settings-holder .openDrawer')).getBoundingClientRect().bottom),
                        tabs: Math.round(document.getElementById('pt-tabbar').getBoundingClientRect().top),
                    }));
                    if (Math.abs(ends.page - ends.tabs) > 1) throw new Error(`${tab} ends at ${ends.page}, the tabs start at ${ends.tabs}`);
                }
            } finally {
                await page.evaluate(() => {
                    document.documentElement.style.removeProperty('height');
                    document.querySelector('.pt-tab[data-tab="chat"]').click();
                });
            }
        });

        await step('a long chat opens with its newest messages, the older ones come as you scroll up, and what you read stays in place', async () => {
            const long = await page.evaluate(async id => {
                const script = await import('/script.js');
                const context = SillyTavern.getContext();
                await context.selectCharacterById(String(id));
                await new Promise(resolve => setTimeout(resolve, 800));
                await script.doNewChat();
                await new Promise(resolve => setTimeout(resolve, 800));
                const chat = SillyTavern.getContext().chat;
                for (let i = 0; i < 140; i++) chat.push({ name: i % 2 ? 'Seraphina' : context.name1, is_user: i % 2 === 0, is_system: false, send_date: new Date(Date.now() - (140 - i) * 60000).toISOString(), mes: `Line ${i} of a long story. ${'The path goes on under the trees. '.repeat(3 + i % 7)}`, extra: {} });
                await SillyTavern.getContext().saveChat();
                return { file: SillyTavern.getContext().getCurrentChatId(), avatar: context.characters[id].avatar, own: context.powerUserSettings.chat_truncation };
            }, made.id);
            const open = file => page.evaluate(async ({ file, avatar, url }) => { await (await import(url)).chatsHome.openChatFile({ file_name: file, avatar }); }, { file, avatar: long.avatar, url: TESTING });
            try {
                await page.evaluate(() => { SillyTavern.getContext().powerUserSettings.chat_truncation = 100; });
                await open(made.files[0]);
                await waitFor(page, 'the short chat', file => SillyTavern.getContext().getCurrentChatId?.() === file, made.files[0]);
                await page.evaluate(() => { window.__ptDrawn = new Promise(resolve => { const see = new MutationObserver(() => { const n = document.querySelectorAll('#chat > .mes').length; if (n && SillyTavern.getContext().chat.length > 100) { see.disconnect(); resolve(n); } }); see.observe(document.getElementById('chat'), { childList: true }); }); });
                await open(long.file);
                await waitFor(page, 'the long chat', file => SillyTavern.getContext().getCurrentChatId?.() === file && document.querySelector('#chat > .mes.last_mes'), long.file);
                const first = await page.evaluate(async () => ({ drawn: await window.__ptDrawn, set: SillyTavern.getContext().powerUserSettings.chat_truncation, last: document.querySelector('#chat > .mes.last_mes').textContent.includes('Line 139'), more: !!document.getElementById('show_more_messages'), tauri: '__TAURITAVERN__' in window }));
                if (first.set !== 100 || !first.last) throw new Error(JSON.stringify(first));
                // TauriTavern's Chat DOM Virtualization draws a part of a chat by itself.
                if (!first.more && first.tauri) return;
                if (first.drawn > 40) throw new Error(`drew ${first.drawn} messages at once`);
                await page.waitForTimeout(1200);
                const worst = await page.evaluate(async () => {
                    const chat = document.getElementById('chat');
                    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
                    chat.dispatchEvent(new WheelEvent('wheel'));
                    let worst = 0;
                    for (let i = 0; i < 100; i++) {
                        const top = chat.getBoundingClientRect().top;
                        const read = [...chat.querySelectorAll(':scope > .mes')].find(mes => mes.getBoundingClientRect().bottom > top + 5);
                        const at = read.getBoundingClientRect().top;
                        const from = chat.scrollTop;
                        chat.scrollTop = from - 60;
                        const did = from - chat.scrollTop;
                        await frame();
                        await frame();
                        worst = Math.max(worst, Math.abs(read.getBoundingClientRect().top - at - did));
                    }
                    return Math.round(worst);
                });
                // Safari's engine does not hold a chat in place by itself, and may miss by a line.
                if (worst > (safari ? 60 : 4)) throw new Error(`the text moved by ${worst}px`);
                for (let i = 0; i < 60 && await page.evaluate(() => document.getElementById('chat').hasAttribute('data-pt-older')); i++) {
                    await page.evaluate(() => { document.getElementById('chat').scrollTop = 0; });
                    await page.waitForTimeout(150);
                }
                const end = await page.evaluate(() => ({ shown: document.querySelectorAll('#chat > .mes').length, more: !!document.getElementById('show_more_messages')?.checkVisibility(), set: SillyTavern.getContext().powerUserSettings.chat_truncation }));
                if (end.shown !== 100 || !end.more || end.set !== 100) throw new Error(`at the top: ${JSON.stringify(end)}`);
            } finally {
                await page.evaluate(async ({ id, long }) => {
                    SillyTavern.getContext().powerUserSettings.chat_truncation = long.own;
                    document.getElementById('option_close_chat')?.click();
                    await new Promise(resolve => setTimeout(resolve, 1500));
                    await (await import('/script.js')).deleteCharacterChatByName(String(id), long.file);
                }, { id: made.id, long });
            }
        });

        await step('opening an older chat loads that chat only, and one deleted elsewhere is not made again', async () => {
            const { avatar, other } = await page.evaluate(id => {
                const { characters } = SillyTavern.getContext();
                return { avatar: characters[id].avatar, other: characters[id].chat };
            }, made.id);
            const file = made.files.find(name => name !== other);
            await page.evaluate(() => {
                window.__ptAsked = [];
                window.__ptFetch = window.fetch;
                window.fetch = function (url, options) {
                    if (/\/api\/(chats\/get|chats\/recent)$/.test(String(url?.url ?? url))) window.__ptAsked.push({ url: String(url?.url ?? url), body: JSON.parse(String(options?.body ?? '{}')) });
                    return window.__ptFetch.apply(this, arguments);
                };
            });
            try {
                const openIt = name => page.evaluate(async ({ name, avatar, url }) => (await import(url)).chatsHome.openChatFile({ file_name: name, avatar }), { name, avatar, url: TESTING });
                await openIt(file);
                await waitFor(page, 'the older chat', name => SillyTavern.getContext().getCurrentChatId?.() === name, file);
                const loads = await page.evaluate(() => window.__ptAsked.filter(item => item.url.endsWith('/get')).map(item => item.body.file_name));
                // TauriTavern reads a chat without asking a server.
                if (!await page.evaluate(() => '__TAURITAVERN__' in window) && (loads.length !== 1 || !String(loads[0]).startsWith(file))) throw new Error(`loaded ${JSON.stringify(loads)}`);

                if (await openIt('PT no such chat') !== false) throw new Error('a chat that is gone was opened');
                const after = await page.evaluate(() => ({ open: SillyTavern.getContext().getCurrentChatId?.(), told: document.querySelector('.toast-message')?.textContent ?? '' }));
                if (after.open !== file || !after.told.includes('no longer here')) throw new Error(JSON.stringify(after));

                // Back in Chats, only the newest chats are asked for.
                await page.evaluate(() => { document.getElementById('option_close_chat')?.click(); });
                await waitFor(page, 'the newest chats were asked for', () => window.__ptAsked.some(item => item.url.endsWith('/recent') && item.body.max <= 20));
            } finally {
                await page.evaluate(() => {
                    window.fetch = window.__ptFetch;
                    delete window.__ptFetch;
                    delete window.__ptAsked;
                });
            }
        });

        await step('Quick picks in Chats can be hidden via Pocket Tavern setting or SillyTavern Hotswap (issue #27)', async () => {
            const prev = await page.evaluate(() => ({
                quickPicks: SillyTavern.getContext().extensionSettings.mobileUI.quickPicks,
                hotswap: SillyTavern.getContext().powerUserSettings.hotswap_enabled,
            }));
            try {
                await page.evaluate(() => {
                    SillyTavern.getContext().extensionSettings.mobileUI.quickPicks = false;
                    document.querySelector('.pt-tab[data-tab="pt-settings"]').click();
                });
                await waitFor(page, 'Settings open', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
                await page.evaluate(() => document.querySelector('.pt-tab[data-tab="chat"]').click());
                await waitFor(page, 'Chats reopened without quick picks', () => (document.documentElement.dataset.ptPage === 'pt-chats' || (!document.documentElement.dataset.ptPage && !!document.getElementById('pt-home'))) && !document.querySelector(':is(#pt-home, #pt-page) .pt-picks'));
            } finally {
                await page.evaluate(({ quickPicks, hotswap }) => {
                    const ctx = SillyTavern.getContext();
                    ctx.extensionSettings.mobileUI.quickPicks = quickPicks;
                    ctx.powerUserSettings.hotswap_enabled = hotswap;
                    ctx.saveSettingsDebounced();
                }, prev).catch(() => {});
            }
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        await context.close();
    }
}

await removeChats(made).catch(error => console.log(`  (cleanup: ${error.message})`));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
