// The Story page (DESIGN.md → Story): the recap written by a stand-in for the AI (in parts, stopped, brought up to date,
// edited), Moments that open an older message, and the Map of a chat with three branches. It makes its own chats with
// Kestrel (or the first character) and deletes them, and puts the API back. Never calls a model. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/story.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/story';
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
const waitFor = (page, label, fn, arg, timeout = 10000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => {
    throw new Error(`${label}: ${await page.evaluate(() => (document.getElementById('pt-page')?.innerText ?? 'no page').slice(0, 300))}`);
});
const text = (page, sel) => page.evaluate(want => [...document.querySelectorAll(`#pt-page ${want}`)].map(el => el.textContent), sel);
const tab = (page, name) => page.locator('#pt-page .pt-segment', { hasText: name }).click();
const press = (page, name) => page.locator('#pt-page .pt-button', { hasText: name }).click();

/** A chat of 150 messages, and three paths out of it (one leaves from another); opens the last. */
async function makeChats(page, layout) {
    return page.evaluate(async layout => {
        const c = SillyTavern.getContext();
        const id = Math.max(0, c.characters.findIndex(x => x.name === 'Kestrel'));
        const who = c.characters[id];
        const say = (user, mes, at) => ({ name: user ? c.name1 : who.name, is_user: user, is_system: false, mes, send_date: new Date(1.78e12 + at * 60000).toISOString(), extra: {} });
        const main = Array.from({ length: 150 }, (_, i) => say(i % 2 === 1, `Turn ${i + 1}: the road wound on past farms and a mill by the river.`, i));
        const name = `PT story ${layout} ${Date.now()}`;
        const chats = [
            [name, null, main],
            [`${name} - Branch #1`, name, [...main.slice(0, 20), say(true, 'I push the tea away.', 900), say(false, 'They let you go.', 901)]],
            [`${name} - Branch #2`, `${name} - Branch #1`, [...main.slice(0, 20), say(true, 'I push the tea away.', 900), say(false, 'I run for the road.', 950)]],
            [`${name} - Branch #3`, name, [...main.slice(0, 148), say(true, '"Show me the tracks."', 999)]],
        ];
        for (const [file, from, list] of chats) {
            await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: who.name, avatar_url: who.avatar, file_name: file, force: true, chat: [{ user_name: c.name1, character_name: who.name, chat_metadata: from ? { main_chat: from } : {} }, ...list] }) });
        }
        const before = who.chat;
        await c.selectCharacterById(id);
        await c.openCharacterChat(chats[3][0]);
        return { id, before, name, avatar: who.avatar };
    }, layout);
}

for (const layout of ['phone', 'desktop']) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    const sent = [];
    let release;
    const hold = new Promise(resolve => { release = resolve; });
    // The second part waits until it is let go, so Stop has something to stop.
    await page.route('**/api/backends/chat-completions/generate', async route => {
        sent.push(route.request().postData() || '');
        const number = sent.length;
        if (number === 2) await hold;
        await route.fulfill({ json: { choices: [{ message: { content: `<think>notes</think>You set out at dawn (part ${number}).\n\nNow you stand by the river.` } }] } }).catch(() => {});
    });
    console.log(`${layout}:`);
    let api = null;
    let made = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(2500);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        api = await page.evaluate(() => document.getElementById('main_api').value);
        await page.evaluate(() => { const select = document.getElementById('main_api'); select.value = 'openai'; jQuery(select).trigger('change'); });
        await page.waitForTimeout(800);
        made = await makeChats(page, layout);
        await page.waitForTimeout(1200);
        // Test page only: as if connected, with a small context so a long chat takes more than one request.
        await page.evaluate(async () => {
            (await import('/script.js')).setOnlineStatus('Connected');
            SillyTavern.getContext().chatCompletionSettings.openai_max_context = 4095;
        });

        await step('the chat\'s ⋯ opens Story on Recap, with nothing written yet and the chat in numbers', async () => {
            await page.evaluate(() => [...document.querySelectorAll('.pt-ab-menu')].find(el => el.checkVisibility()).click());
            await page.locator('#pt-sheet .pt-list-row', { hasText: /^Story/ }).click();
            await waitFor(page, 'Story', () => document.documentElement.dataset.ptPage === 'pt-story' && !!document.querySelector('#pt-page .pt-button--primary'));
            const rows = await text(page, '.pt-list-row-title');
            if (!rows.includes('Words') || !rows.includes('Written by you')) throw new Error(rows.join());
            if (!phone && await page.evaluate(() => document.querySelectorAll('.pt-tab-on').length)) throw new Error('a rail icon is lit for a chat\'s own page');
        });

        await step('Stop ends a recap; what was finished stays, and Update goes on from there', async () => {
            await press(page, 'Write the recap');
            await waitFor(page, 'the first part', () => !!document.querySelector('#pt-page .pt-story-text'));
            await waitFor(page, 'a later part', () => /Reading messages (?!1 )\d+ to \d+ of 149/.test(document.querySelector('#pt-page .pt-story-state')?.textContent ?? ''));
            await page.screenshot({ path: `${OUT}/${layout}-reading.png` });
            await press(page, 'Stop');
            await waitFor(page, 'stopped', () => /messages since then/.test(document.querySelector('#pt-page .pt-story-state')?.textContent ?? ''));
            release();
            const asked = sent.length;
            const upTo = await page.evaluate(() => SillyTavern.getContext().chatMetadata.pocket_tavern.recap.upTo);
            await press(page, 'Update');
            await waitFor(page, 'up to date', () => document.querySelector('#pt-page .pt-story-state')?.textContent === 'Up to date', null, 20000);
            if (sent[asked].includes('Turn 1:') || !sent[asked].includes(`Turn ${upTo + 1}:`) || !sent[asked].includes('You set out at dawn')) throw new Error(`the update did not start after message ${upTo}`);
            const words = await text(page, '.pt-story-text');
            if (words.length !== 2 || words.join(' ').includes('notes')) throw new Error(JSON.stringify(words));
            await page.screenshot({ path: `${OUT}/${layout}-recap.png` });
        });

        await step('Edit saves your own words with the chat, and they are there after a reload of it', async () => {
            await press(page, 'Edit');
            await page.locator('#pt-page .pt-story-edit').fill('I met them in the glade.');
            // A message that arrives meanwhile does not take the field away.
            await page.evaluate(() => { const c = SillyTavern.getContext(); return c.eventSource.emit(c.eventTypes.MESSAGE_EDITED, 0); });
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${OUT}/${layout}-edit.png` });
            await press(page, 'Save');
            await page.waitForTimeout(600);
            await page.evaluate(() => SillyTavern.getContext().reloadCurrentChat());
            await waitFor(page, 'the edited recap', () => document.querySelector('#pt-page .pt-story-text')?.textContent === 'I met them in the glade.');
        });

        await step('a moment shows its message in the chat, loading older ones; removing it empties the tab', async () => {
            await page.evaluate(() => {
                const c = SillyTavern.getContext();
                const pins = c.extensionSettings.mobileUI.pinnedMessages ??= {};
                pins[`c:${c.characterId}|${c.getCurrentChatId()}`] = [{ mesId: 2, name: 'Kestrel', preview: 'Turn 3', sendDate: c.chat[2].send_date, at: 1 }];
            });
            await tab(page, 'Moments');
            await page.locator('#pt-page .pt-list-row-main').click();
            await waitFor(page, 'the message on screen', () => {
                const mes = document.querySelector('#chat .mes[mesid="2"]')?.getBoundingClientRect();
                return !!mes && mes.top > 0 && mes.bottom < innerHeight;
            }, null, 15000);
            if (phone !== await page.evaluate(() => !document.documentElement.dataset.ptPage)) throw new Error('the page should make way on a phone and stay on desktop');
            if (phone) await page.evaluate(() => document.querySelector('#pt-appbar .pt-ab-menu').click()).then(() => page.locator('#pt-sheet .pt-list-row', { hasText: /^Story/ }).click());
            await waitFor(page, 'back on Moments', () => document.querySelector('#pt-page .pt-segment[aria-checked="true"]')?.textContent === 'Moments');
            await page.locator('#pt-page .pt-list-row .pt-icon-button').click();
            await waitFor(page, 'the empty tab', () => !!document.querySelector('#pt-page .pt-empty') || /No moments yet/.test(document.getElementById('pt-page').textContent));
        });

        await step('Map draws the story as a tree, and opening a path opens that chat', async () => {
            await tab(page, 'Map');
            await waitFor(page, 'the tree', () => document.querySelectorAll('#pt-page .pt-path').length === 4);
            const paths = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-path')].map(row => ({
                title: row.querySelector('.pt-list-row-title').textContent, sub: row.querySelector('.pt-list-row-subtitle').textContent, deep: row.querySelectorAll('.pt-path-cell').length, on: row.classList.contains('pt-path--on'), here: row.classList.contains('pt-path--here'),
            })));
            const want = [
                { title: made.name, sub: '150 messages', deep: 0, on: true, here: false },
                { title: 'I push the tea away.', sub: 'From message 20 · 22 messages', deep: 1, on: false, here: false },
                { title: 'I run for the road.', sub: 'From message 21 · 22 messages', deep: 2, on: false, here: false },
                { title: '"Show me the tracks."', sub: 'From message 148 · 149 messages', deep: 1, on: true, here: true },
            ];
            if (JSON.stringify(paths) !== JSON.stringify(want)) throw new Error(JSON.stringify(paths));
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${OUT}/${layout}-map.png` });
            await page.locator('#pt-page .pt-path', { hasText: 'I run for the road.' }).click();
            await page.waitForFunction(want => SillyTavern.getContext().getCurrentChatId() === want, `${made.name} - Branch #2`, { timeout: 10000 });
            // No recap was written on that path.
            if (await page.evaluate(() => SillyTavern.getContext().chatMetadata.pocket_tavern)) throw new Error('the recap followed to another chat');
        });

        await step('New path from here branches with SillyTavern, and the page follows', async () => {
            await page.waitForTimeout(800);
            if (!await page.evaluate(() => document.documentElement.dataset.ptPage === 'pt-story')) {
                await page.evaluate(() => [...document.querySelectorAll('.pt-ab-menu')].find(el => el.checkVisibility()).click());
                await page.locator('#pt-sheet .pt-list-row', { hasText: /^Story/ }).click();
            }
            await press(page, 'New path from here');
            await page.waitForFunction(from => SillyTavern.getContext().chatMetadata.main_chat === from && SillyTavern.getContext().getCurrentChatId() !== from, `${made.name} - Branch #2`, { timeout: 10000 });
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        await page.evaluate(async ({ api, made }) => {
            const c = SillyTavern.getContext();
            if (api) { const select = document.getElementById('main_api'); select.value = api; jQuery(select).trigger('change'); }
            if (!made) return;
            const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
            if (made.before) await c.openCharacterChat(made.before);
            const list = await (await post('/api/characters/chats', { avatar_url: made.avatar, simple: true })).json();
            for (const chat of Object.values(list)) if (chat.file_name.startsWith(made.name)) await post('/api/chats/delete', { avatar_url: made.avatar, chatfile: chat.file_name });
            const pins = c.extensionSettings.mobileUI.pinnedMessages ?? {};
            for (const key of Object.keys(pins)) if (key.includes(made.name)) delete pins[key];
            c.saveSettingsDebounced();
        }, { api, made }).catch(error => console.log(`  (cleanup: ${error.message})`));
        await page.waitForTimeout(1800);
        await context.close();
    }
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
