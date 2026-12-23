// What helps while you play (DESIGN.md → Playing along): Right now, Memory, What happens next and Texts, with a stand-in for
// the AI. What each reply is told, reading along by itself, deleted messages, a group, and each one turned off. It makes its
// own chats and group and deletes them, and puts the settings and the API back. Never calls a model. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/play.mjs
import { chromium, devices, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/play';
mkdirSync(OUT, { recursive: true });
const safari = process.env.ENGINE === 'webkit';
const browser = await (safari ? webkit.launch() : chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined }));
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

const LOOK = `Here is what I found:
PERSON #3: Old Marrick | the harbour master; he let you in although he fears the watch
**PROMISE** #5: You promised Marrick never to say who opened the gate.
EVENT #8: The night boat left without you.
EVENT: none
PLACE: Harbour office
TIME: Tuesday, after midnight
HERE: Marrick | feeding the stove
YOU: soaked through
CARRY: a brass key
BETWEEN: wary`;
const IDEAS = `DO: Lie to him | Say the street was empty. | "Nobody saw me."
DO: Show him the key | Watch his face. | I set the brass key down.
DO: Say nothing | Dry off by the stove. | I hold my hands to the stove.
STORY: A knock at the door | Someone is out there.
STORY: The lamp goes out | A chair moves.
STORY: Marrick knows the key | He has seen it before.`;
const LINES = ['*The fog has swallowed the pier.* "You are late," Marrick says.', '"The street was full of watchmen."', '"Sit down before you fall down."', 'I sit. "You will not tell them?"', '"Not if you never say who opened the gate."', '"I promise."', '*A horn sounds out on the water.*', '"That was the night boat."'];

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices[safari ? 'iPhone 14' : 'Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });

    const sent = [];
    let slow = 150;
    const kind = body => (body.includes('You keep the notes of a roleplay') ? 'look' : body.includes('decide what happens next') ? 'ideas' : / texting with .* on the phone/.test(body) ? 'texts' : 'reply');
    await page.route('**/api/backends/chat-completions/generate', async route => {
        const body = (JSON.parse(route.request().postData() || '{}').messages ?? []).map(message => message.content).join('\n');
        const what = kind(body);
        sent.push({ what, body });
        await new Promise(done => { setTimeout(done, slow); });
        const content = { look: LOOK, ideas: IDEAS, texts: 'Ines: you home yet?\ndid you get dry', reply: 'He looks up from the stove.' }[what];
        await route.fulfill({ json: { choices: [{ message: { content } }] } }).catch(() => {});
    });
    const asked = what => sent.filter(item => item.what === what);
    const wait = ms => page.waitForTimeout(ms);
    const until = async (what, run, timeout = 10000) => {
        for (const end = Date.now() + timeout; Date.now() < end; await wait(100)) if (await run()) return;
        throw new Error(what);
    };
    const kept = name => page.evaluate(key => SillyTavern.getContext().chatMetadata.pocket_tavern?.[key], name);
    const set = values => page.evaluate(next => { Object.assign(SillyTavern.getContext().extensionSettings.mobileUI, next); }, values);
    const redraw = () => page.evaluate(() => { const c = SillyTavern.getContext(); return c.eventSource.emit(c.eventTypes.CHAT_CHANGED, c.getCurrentChatId()); });
    const chatMenu = async () => {
        if (phone && await page.evaluate(() => document.documentElement.classList.contains('pt-page-open'))) await back();
        await page.evaluate(() => [...document.querySelectorAll('.pt-ab-desk-menu, .pt-ab-menu')].find(el => el.checkVisibility()).click());
        await page.waitForSelector('#pt-sheet .pt-list-row');
        await wait(350);
        return page.evaluate(() => document.querySelector('#pt-sheet').innerText);
    };
    const row = async name => { await page.locator('#pt-sheet .pt-list-row', { hasText: name }).first().click(); await wait(400); };
    const press = name => page.locator('.pt-button:visible', { hasText: name }).first().click();
    const closeSheet = async () => { await page.keyboard.press('Escape'); await wait(400); };
    const back = async () => { await page.locator('.pt-ab-back:visible').first().click(); await wait(450); };
    const shot = name => page.screenshot({ path: `${OUT}/${layout}-${name}.png` });
    const tools = async () => { await page.evaluate(() => document.querySelector('[aria-label="Reply and tools"]').click()); await wait(450); };
    const reply = async words => {
        const before = asked('reply').length;
        await page.evaluate(text => { const box = document.getElementById('send_textarea'); box.value = text; box.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('send_but').click(); }, words);
        await until('no reply was asked for', () => asked('reply').length > before);
        await until('the reply did not end', () => page.evaluate(() => !document.body.dataset.generating && SillyTavern.getContext().chat.at(-1)?.is_user === false));
        await wait(300);
        return asked('reply').at(-1).body;
    };
    /** Opens a new chat with these messages. */
    const newChat = async tag => {
        await page.evaluate(async ({ LINES, tag }) => {
            const c = SillyTavern.getContext();
            const who = c.characters[Math.max(0, c.characters.findIndex(x => x.name === 'Kestrel'))];
            const file = `PT play ${tag} ${Date.now()}`;
            const lines = LINES.map((mes, i) => ({ name: i % 2 ? c.name1 : who.name, is_user: !!(i % 2), is_system: false, mes, send_date: new Date(1.78e12 + i * 60000).toISOString(), extra: {} }));
            await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: who.name, avatar_url: who.avatar, file_name: file, force: true, chat: [{ user_name: c.name1, character_name: who.name, chat_metadata: {} }, ...lines] }) });
            await c.selectCharacterById(c.characters.indexOf(who));
            await c.openCharacterChat(file);
        }, { LINES, tag });
        await wait(700);
    };

    console.log(`${layout}:`);
    let was = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await wait(2500);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        was = await page.evaluate(() => {
            const c = SillyTavern.getContext();
            const { memory, rightNow, nextHelp, textThem, play } = c.extensionSettings.mobileUI;
            const who = c.characters[Math.max(0, c.characters.findIndex(x => x.name === 'Kestrel'))];
            return { mine: { memory, rightNow, nextHelp, textThem, play }, api: document.getElementById('main_api').value, stream: c.chatCompletionSettings.stream_openai, avatar: who.avatar, chat: who.chat };
        });
        await set({ memory: true, rightNow: true, nextHelp: true, textThem: true, play: {} });
        await page.evaluate(() => {
            const select = document.getElementById('main_api');
            select.value = 'openai';
            jQuery(select).trigger('change');
            SillyTavern.getContext().chatCompletionSettings.stream_openai = false;
        });
        await wait(800);
        await newChat(layout);
        await page.evaluate(async () => { (await import('/script.js')).setOnlineStatus('Connected'); });

        await step('nothing asks the AI by itself, and nothing extra goes with a reply until you use it', async () => {
            const body = await reply('I look around.');
            is(!/Remembered from earlier|\[Right now|texted/i.test(body), 'the reply was told more than the chat');
            await chatMenu();
            await row(/^Story/);
            for (const tab of ['Recap', 'Memory', 'Moments', 'Map']) {
                await page.locator('#pt-page .pt-segment', { hasText: tab }).click();
                await wait(150);
            }
            if (phone) await back();
            await chatMenu();
            await row(/^Right now/);
            await closeSheet();
            await chatMenu();
            await row(/^Text/);
            if (phone) await back();
            await tools();
            await page.locator('#pt-sheet button', { hasText: 'What happens next' }).first().click();
            await wait(400);
            is(await page.locator('#pt-sheet .pt-button', { hasText: 'Give me ideas' }).count() === 1, 'no button to ask for ideas');
            await closeSheet();
            // Longer than Pocket Tavern waits after a reply before it reads along.
            await wait(1800);
            is(sent.length === 1, `asked ${sent.length} times: ${sent.map(item => item.what)}`);
            sent.length = 0;
            await newChat(`${layout} start`);
        });

        await step('Right now: one look fills the line at the top, and every reply is told', async () => {
            is(!await page.locator('#pt-now:visible').count(), 'the line is there before anything is known');
            await chatMenu();
            await row(/^Right now/);
            await press('Look at the chat');
            await until('no scene', async () => (await kept('now'))?.where === 'Harbour office');
            await closeSheet();
            await until('no line', () => page.locator('#pt-now:visible').count());
            is((await page.locator('#pt-now').innerText()).includes('Harbour office · Tuesday, after midnight'), 'the line does not say where and when');
            const gap = await page.evaluate(() => { const c = document.getElementById('chat'); c.scrollTop = 0; return document.querySelector('#chat .mes').getBoundingClientRect().top - document.getElementById('pt-now').getBoundingClientRect().bottom; });
            is(gap >= 0, `the first message is ${-gap}px under the line`);
            await shot('now');
            is(asked('look').length === 1, `${asked('look').length} requests`);
            is(!asked('look')[0].body.includes('What must not be forgotten'), 'it looked for memories too');
        });

        await step('Right now: changed by hand, it is saved as you write it', async () => {
            await page.locator('#pt-now').click();
            await wait(400);
            await page.locator('#pt-sheet .pt-now-sheet input').first().fill('The cellar');
            await closeSheet();
            await until('the change was not saved', async () => (await kept('now'))?.where === 'The cellar');
            const told = await reply('I look around.');
            is(told.includes('Place: The cellar') && told.includes('Marrick: feeding the stove'), 'the reply was not told');
        });

        await step('Memory: what it finds waits for a yes, above the message box and in Story', async () => {
            await chatMenu();
            await row(/^Story/);
            await page.locator('#pt-page .pt-segment', { hasText: 'Memory' }).click();
            await press('Look through this chat');
            await until('nothing waits', async () => (await kept('memory'))?.waiting?.length === 3);
            is(!(await kept('memory')).items.length, 'something was kept without asking');
            is(asked('look').at(-1).body.includes('#1 ') && asked('look').at(-1).body.includes('#8 '), 'not every message was read');
            await shot('memory-waiting');
            if (phone) await back();
            is((await page.locator('#pt-note-bar').innerText()).includes('3 new memories'), 'no note above the message box');
            const told = await reply('I wait.');
            is(!told.includes('Remembered from earlier'), 'the reply was told what you have not agreed to');
            await page.locator('.pt-note-button--main').click();
            await until('not kept', async () => (await kept('memory')).items.length === 3);
            await until('the note stayed', async () => !await page.locator('#pt-note-bar').count());
            const now = await reply('I wait more.');
            is(now.includes('Remembered from earlier') && now.includes('- Old Marrick: The harbour master') && now.includes('never to say who opened the gate'), 'the reply was not told what is kept');
        });

        await step('Memory: change one, delete one, write one', async () => {
            await chatMenu();
            await row(/^Story/);
            await page.locator('.pt-memory-row').first().click();
            await page.locator('.pt-memory-edit textarea').fill('He is my uncle.');
            await press('Save');
            await until('not changed', async () => (await kept('memory')).items[0].text === 'He is my uncle.');
            await page.locator('.pt-memory-row').last().click();
            await press('Delete');
            await until('not deleted', async () => (await kept('memory')).items.length === 2);
            await page.locator('#pt-page .pt-list-row', { hasText: 'Write one yourself' }).click();
            await page.locator('.pt-memory-edit textarea').fill('The bell rings at six.');
            await press('Save');
            await until('not written', async () => (await kept('memory')).items.some(item => item.text === 'The bell rings at six.' && item.mine));
            await shot('memory');
            if (phone) await back();
        });

        await step('Memory: a second look brings nothing already known, and deleted messages take theirs along', async () => {
            await chatMenu();
            await row(/^Story/);
            const before = asked('look').length;
            await press('Look for more');
            await until('it did not look', () => asked('look').length > before);
            await wait(600);
            const { items, waiting } = await kept('memory');
            is(asked('look').at(-1).body.includes('[Already remembered]'), 'it was not told what is known');
            // The promise is known; the event you deleted may come again, and the person was changed by you.
            is(!waiting.some(item => item.kind === 'promises'), 'something known came again');
            if (phone) await back();
            const promise = items.find(item => item.kind === 'promises');
            await page.evaluate(async at => { const c = SillyTavern.getContext(); while (c.chat.length >= at) await c.deleteLastMessage(); }, promise.at);
            await wait(700);
            const left = await kept('memory');
            is(!left.items.some(item => item.kind === 'promises') && left.items.some(item => item.text === 'The bell rings at six.'), JSON.stringify(left.items));
            is(left.upTo < promise.at, `it says ${left.upTo} messages are read`);
        });

        await step('by itself: after every reply, one request for both, quietly; a new reply comes first', async () => {
            await newChat(`${layout} auto`);
            await set({ play: { memory: { when: 'reply', keep: 'auto' }, now: { when: 'reply' } } });
            sent.length = 0;
            await reply('I sit by the stove.');
            await until('nothing was read', async () => (await kept('memory'))?.items?.length === 3 && (await kept('now'))?.where);
            is(asked('look').length === 1, `${asked('look').length} requests`);
            is(!await page.locator('.toast').count(), `it said something: ${await page.locator('.toast').allTextContents()}`);
            slow = 2500;
            const before = asked('look').length;
            await page.evaluate(() => { const c = SillyTavern.getContext(); c.eventSource.emit(c.eventTypes.GENERATION_ENDED, c.chat.length); });
            await reply('I warm my hands.');
            slow = 150;
            is(asked('look').length <= before + 1, 'it asked again and again');
            await page.evaluate(() => SillyTavern.getContext().stopGeneration());
            await set({ play: {} });
            await wait(2600);
        });

        await step('What happens next: your idea goes in the message box, behind what is there', async () => {
            await page.evaluate(() => { const box = document.getElementById('send_textarea'); box.value = 'Well.'; box.dispatchEvent(new Event('input', { bubbles: true })); });
            await tools();
            await page.locator('#pt-sheet button', { hasText: 'What happens next' }).first().click();
            await wait(400);
            await press('Give me ideas');
            await until('no ideas', () => page.locator('.pt-idea:not(.pt-idea--waiting)').count());
            await wait(300);
            await shot('next');
            is(await page.locator('.pt-idea').count() === 3, 'not three ideas');
            await page.locator('.pt-idea').nth(1).click();
            await until('not in the box', () => page.evaluate(() => document.getElementById('send_textarea').value === 'Well.\nI set the brass key down.'));
        });

        await step('What happens next: the story does it, with the next reply only, and your draft stays', async () => {
            const messages = await page.evaluate(() => SillyTavern.getContext().chat.length);
            const asks = asked('ideas').length;
            await tools();
            await page.locator('#pt-sheet button', { hasText: 'What happens next' }).first().click();
            await wait(400);
            is(asked('ideas').length === asks, 'it thought again about the same place');
            await page.locator('#pt-sheet .pt-segment', { hasText: 'The story does' }).click();
            await page.locator('#pt-sheet .pt-tag, #pt-sheet .pt-next-chips button', { hasText: 'Trouble arrives' }).first().click();
            await until('no reply', () => page.evaluate(n => SillyTavern.getContext().chat.length === n + 1, messages));
            is(asked('reply').at(-1).body.includes('[For this reply only: trouble arrives'), 'the story was not told');
            await until('the draft is gone', () => page.evaluate(() => document.getElementById('send_textarea').value.startsWith('Well.')));
            is(!(await reply('Then what?')).includes('For this reply only'), 'the next reply was told too');
        });

        await step('Texts: written beside the chat, answered line by line, and the story knows', async () => {
            const messages = await page.evaluate(() => SillyTavern.getContext().chat.length);
            await chatMenu();
            await row(/^Text /);
            await page.locator('.pt-texts-bar input').fill('Home. Wet, but alive.');
            await page.keyboard.press('Enter');
            await until('no answer', () => page.evaluate(() => document.querySelectorAll('.pt-text:not(.pt-text--typing)').length === 3));
            await shot('texts');
            is(await page.evaluate(() => SillyTavern.getContext().chat.length) === messages, 'it landed in the chat');
            is(asked('texts').at(-1).body.includes('Home. Wet, but alive.') && asked('texts').at(-1).body.includes('Then what?'), 'the texts were not told the story');
            if (phone) await back();
            const told = await reply('Morning.');
            is(told.includes('been texting each other') && told.includes('Home. Wet, but alive.'), 'the story was not told of the texts');
        });

        await step('each one turned off is gone from the menus, the chat and the replies', async () => {
            await set({ memory: false, rightNow: false, nextHelp: false, textThem: false });
            await redraw();
            const words = await chatMenu();
            is(!/Right now|^Text /m.test(words), words);
            await row(/^Story/);
            is(!(await page.locator('#pt-page .pt-segment').allInnerTexts()).includes('Memory'), 'Story still has Memory');
            if (phone) await back();
            is(!await page.locator('#pt-now:visible, #pt-note-bar').count(), 'the line stayed');
            await tools();
            is(!(await page.locator('#pt-sheet').innerText()).includes('What happens next'), 'the tools still have it');
            await closeSheet();
            const told = await reply('Hello?');
            is(!/Remembered from earlier|Right now in the story|been texting/.test(told), 'a reply is still told');
            await set({ memory: true, rightNow: true, nextHelp: true, textThem: true });
            await redraw();
        });

        await step('a group: Texts lets you choose who, and each has a thread', async () => {
            const names = await page.evaluate(async tag => {
                const c = SillyTavern.getContext();
                const members = c.characters.slice(0, 3).map(x => x.avatar);
                const made = await (await fetch('/api/groups/create', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: `PT play ${tag}`, members, avatar_url: '', allow_self_responses: false, activation_strategy: 0, generation_mode: 0, disabled_members: [], fav: false, chat_id: `pt-play-${Date.now()}`, chats: [] }) })).json();
                await c.getCharacters();
                // SillyTavern refuses while the last chat is still being saved.
                const { openGroupById } = await import('/scripts/group-chats.js');
                for (let i = 0; i < 20 && !SillyTavern.getContext().groupId; i++) {
                    await openGroupById(made.id);
                    await new Promise(done => setTimeout(done, 300));
                }
                return c.characters.slice(0, 3).map(x => x.name);
            }, layout);
            await until('the group did not open', () => page.evaluate(() => !!SillyTavern.getContext().groupId));
            await wait(1200);
            await chatMenu();
            await row(/^Texts/);
            const chips = page.locator('#pt-page .pt-next-chips button');
            is(await chips.count() === 3, `${await chips.count()} to choose from, of ${names.join(', ')}`);
            await chips.nth(1).click();
            await wait(300);
            await page.locator('.pt-texts-bar input').fill('Only for you.');
            await page.keyboard.press('Enter');
            await until('no answer', () => page.evaluate(() => document.querySelectorAll('.pt-text:not(.pt-text--typing)').length === 3));
            await shot('group');
            is(Object.keys(await kept('texts')).length === 1, 'more than one thread');
            await chips.nth(0).click();
            await wait(300);
            is(!await page.locator('.pt-text').count(), 'the same texts with someone else');
            if (phone) await back();
        });

        await step('Pocket Tavern turned off leaves nothing of it', async () => {
            await page.evaluate(async () => {
                const c = SillyTavern.getContext();
                c.chatMetadata.pocket_tavern = { now: { where: 'Here', when: '', people: [], you: '', carry: '', between: '', at: c.chat.length }, memory: { from: 0, upTo: 0, items: [], waiting: [{ id: 'a', kind: 'events', name: '', text: 'x', at: 1 }] } };
            });
            await redraw();
            is(await page.locator('#pt-now, #pt-note-bar').count() === 2, 'the lines did not show');
            const mode = value => page.evaluate(value => { const select = document.getElementById('pt_mode'); select.value = value; select.dispatchEvent(new Event('change', { bubbles: true })); }, value);
            const told = () => page.evaluate(() => { const c = SillyTavern.getContext(); return Object.keys(c.extensionPrompts).filter(key => key.startsWith('pt_') && c.extensionPrompts[key].value); });
            await page.evaluate(() => { const c = SillyTavern.getContext(); return c.eventSource.emit(c.eventTypes.GENERATION_STARTED, 'normal', {}, true); });
            is((await told()).includes('pt_now'), 'the note was not there to begin with');
            await mode('never');
            await until('Pocket Tavern is still on', () => page.evaluate(() => !document.documentElement.classList.contains('pt-on')));
            const left = { lines: await page.locator('#pt-now, #pt-note-bar').count(), told: await told() };
            await mode('auto');
            await until('Pocket Tavern did not come back', () => page.evaluate(() => document.documentElement.classList.contains('pt-on')));
            is(!left.lines && !left.told.length, JSON.stringify(left));
        });

        await step('no errors from Pocket Tavern', async () => { if (errors.length) throw new Error(errors.join(' | ')); });
    } finally {
        await page.evaluate(async was => {
            const c = SillyTavern.getContext();
            const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
            const mine = c.extensionSettings.mobileUI;
            for (const [key, value] of Object.entries(was.mine)) if (value === undefined) delete mine[key]; else mine[key] = value;
            c.chatCompletionSettings.stream_openai = was.stream;
            const select = document.getElementById('main_api');
            select.value = was.api;
            jQuery(select).trigger('change');
            for (const group of c.groups.filter(item => item.name?.startsWith('PT play '))) {
                await post('/api/chats/group/delete', { id: group.chat_id });
                await post('/api/groups/delete', { id: group.id });
            }
            const id = c.characters.findIndex(x => x.avatar === was.avatar);
            await c.selectCharacterById(id);
            await c.openCharacterChat(was.chat);
            const chats = await (await post('/api/characters/chats', { avatar_url: was.avatar })).json();
            for (const chat of Object.values(chats).filter(item => item.file_name?.startsWith('PT play '))) await post('/api/chats/delete', { chatfile: chat.file_name, avatar_url: was.avatar });
            c.saveSettingsDebounced();
        }, was).catch(error => console.log(`  (cleaning up: ${error.message.split('\n')[0]})`));
        await wait(2000);
        await context.close();
    }
}
await browser.close();
process.exit(failed ? 1 : 0);
