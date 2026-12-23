// The first start (DESIGN.md → First start): a SillyTavern nobody has set up, made by answering for the server: its settings,
// keys, characters and AI. Everything the page saves stays in this test, so the test copy is never changed. Never calls a model.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/first-start.mjs
import { chromium, devices, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/first-start';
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

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices[safari ? 'iPhone 14' : 'Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });

    /** What the server says. `mine` is Pocket Tavern's settings; null for somebody new. */
    const server = { mine: null, saved: null, keys: {}, answers: false, asked: [] };
    const body = route => JSON.parse(route.request().postData() || '{}');
    await page.route('**/api/settings/get', async route => {
        const answer = await route.fetch();
        const json = await answer.json();
        const settings = server.saved ?? JSON.parse(json.settings);
        if (!server.saved) {
            settings.extension_settings.mobileUI = server.mine ?? {};
            settings.main_api = 'koboldhorde';
            settings.firstRun = false;
            settings.active_character = settings.active_group = null;
            (settings.power_user ??= {}).auto_connect = false;
            settings.power_user.auto_load_chat = false;
        }
        await route.fulfill({ response: answer, json: { ...json, settings: JSON.stringify(settings) } });
    });
    await page.route('**/api/settings/save', route => { server.saved = body(route); return route.fulfill({ json: { result: 'ok' } }); });
    await page.route('**/api/secrets/read', route => route.fulfill({ json: server.keys }));
    await page.route('**/api/secrets/write', route => {
        const { key, value } = body(route);
        server.keys[key] = [{ id: 'one', value: '***', label: '', active: true, length: value.length }];
        return route.fulfill({ json: { id: 'one' } });
    });
    await page.route('**/api/characters/all', async route => {
        const answer = await route.fetch();
        await route.fulfill({ response: answer, json: (await answer.json()).slice(0, 2) });
    });
    for (const quiet of ['**/api/chats/save', '**/api/characters/edit*', '**/api/avatars/upload*', '**/api/stats/update']) await page.route(quiet, route => route.fulfill({ json: { ok: true } }));
    await page.route('**/api/horde/**', route => route.fulfill({ json: route.request().url().includes('models') ? [] : { ok: true } }));
    await page.route('**/api/backends/chat-completions/status', route => {
        const { chat_completion_source: source, custom_url: address, secret_id: key } = body(route);
        server.asked.push({ source, address, key });
        if (source === 'openrouter') return route.fulfill({ json: { data: [{ id: 'openrouter/free', name: 'Free models', context_length: 32000, pricing: { prompt: '0', completion: '0' } }] } });
        return route.fulfill({ json: address === 'http://127.0.0.1:1234/v1' ? { data: [{ id: 'made-up-24b' }] } : { error: true } });
    });
    await page.route('**/api/backends/chat-completions/generate', route => (server.answers
        ? route.fulfill({ json: { choices: [{ message: { content: 'OK' } }] } })
        : route.fulfill({ status: 401, json: { error: { message: 'No auth credentials found' } } })));

    const wait = ms => page.waitForTimeout(ms);
    const until = async (what, run, timeout = 8000) => {
        for (const end = Date.now() + timeout; Date.now() < end; await wait(100)) if (await run()) return;
        throw new Error(what);
    };
    const start = page.locator('#pt-start');
    const row = name => start.locator('.pt-list-row', { hasText: name }).first().click();
    const press = name => start.locator('.pt-button', { hasText: name }).first().click();
    const reads = async words => until(`it does not say "${words}"`, async () => (await start.innerText()).includes(words));
    const shot = name => page.screenshot({ path: `${OUT}/${layout}-${name}.png` });
    const open = async () => {
        await page.goto(ST_URL);
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && !document.getElementById('preloader'), null, { timeout: 45000 });
        await wait(1500);
    };
    /** Nothing is wider than the page, and on a phone everything to press is big enough. */
    const fits = async () => {
        const wrong = await page.evaluate(touch => {
            const dialog = document.getElementById('pt-start');
            const small = [...dialog.querySelectorAll('button, input, textarea')].filter(el => touch && el.checkVisibility() && el.getBoundingClientRect().height < 43.5).map(el => el.textContent || el.className);
            const body = dialog.querySelector('.pt-start-body');
            return [...small, ...(body.scrollWidth > body.clientWidth ? ['it scrolls sideways'] : [])];
        }, phone);
        is(!wrong.length, wrong.join(', '));
    };
    const inPage = run => page.evaluate(run);

    console.log(`${layout}:`);
    try {
        await step('someone new is met by three steps', async () => {
            await open();
            await start.waitFor();
            await reads('Where does your AI come from?');
            await fits();
            await shot('1-ai');
        });

        await step('what there is and what it costs', async () => {
            await row("I don't have one yet");
            await reads('Pay for what you use');
            await fits();
            await shot('2-ways');
            await press('Back');
            await reads('Where does your AI come from?');
        });

        await step('a key is recognised, and one that does not work is said so', async () => {
            await row('I have a key');
            await start.locator('.pt-start-key').fill('sk-or-v1-made-up');
            await reads('OpenRouter');
            is(await start.locator('.pt-start-key').evaluate(el => el === document.activeElement && el.type === 'password'), 'the field lost the cursor, or shows the key');
            await press('Connect');
            await reads('the AI did not answer');
            await fits();
            await shot('3-key');
        });

        await step('a key that works makes the AI ready, on a free model', async () => {
            server.answers = true;
            await press('Connect');
            await reads('Your AI is ready');
            is(await inPage(() => SillyTavern.getContext().chatCompletionSettings.openrouter_model) === 'openrouter/free', 'the model is not the free one');
        });

        await step('a program on this computer is found, without sending a key around', async () => {
            await row('It runs on a computer');
            server.asked.length = 0;
            await press('Look for it');
            await reads('made-up-24b');
            is(server.asked.length === 5 && server.asked.every(item => item.key === 'none'), JSON.stringify(server.asked));
            await fits();
            await shot('4-found');
            await start.locator('input').fill('not an address');
            await start.locator('.pt-button', { hasText: 'Connect' }).click();
            await reads('That is not an address');
            await row('LM Studio');
            await reads('Your AI is ready');
            const now = await inPage(() => { const c = SillyTavern.getContext(); return [c.chatCompletionSettings.custom_model, c.powerUserSettings.auto_connect]; });
            is(now[0] === 'made-up-24b' && now[1] === true, `model and connecting again: ${now}`);
        });

        await step('who you are is saved as your persona', async () => {
            await press('Continue');
            await reads('Who are you?');
            await start.locator('input').first().fill('');
            await press('Continue');
            await reads('You need a name.');
            await start.locator('input').first().fill('Robin Test');
            await start.locator('textarea').fill('Tall, in a green coat.');
            await fits();
            await shot('5-you');
            await press('Continue');
            await reads('Who do you want to meet?');
            const me = await inPage(() => { const c = SillyTavern.getContext(); return [c.name1, c.powerUserSettings.persona_description]; });
            is(me[0] === 'Robin Test' && me[1] === 'Tall, in a green coat.', String(me));
        });

        await step('Back goes one step back, and nothing is lost', async () => {
            await page.keyboard.press('Escape');
            await reads('Who are you?');
            is(await start.locator('input').first().inputValue() === 'Robin Test', 'the name is gone');
            await press('Continue');
            await reads('Who do you want to meet?');
            await until('a notice covers the steps', () => page.evaluate(() => !document.querySelector('#toast-container .toast')));
            await fits();
            await shot('6-meet');
        });

        await step('Start talking opens the chat with the one you chose', async () => {
            const last = start.locator('[role="radio"]').last();
            const name = (await last.innerText()).trim();
            await last.click();
            is(await start.locator('[aria-checked="true"]').count() === 1, 'not one is chosen');
            await press('Start talking');
            await until('the chat did not open', () => page.evaluate(want => SillyTavern.getContext().name2 === want && !document.getElementById('pt-start'), name));
            await wait(600);
            await shot('7-chat');
        });

        await step('it does not come again, and the AI is still there', async () => {
            await until('nothing was saved', () => server.saved?.extension_settings.mobileUI.firstStartSeen);
            await wait(1500);
            await open();
            is(!await start.count(), 'it came again');
            await until('the AI is not connected', () => page.evaluate(() => SillyTavern.getContext().onlineStatus !== 'no_connection'));
        });

        await step('First steps in About opens it again; turning Pocket Tavern off takes it away', async () => {
            await page.evaluate(() => document.querySelector('.pt-tabs-btn')?.click());
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-settings"]').click());
            for (const name of ['About', 'First steps']) {
                await page.locator('#pt-page .pt-list-row', { hasText: name }).first().click();
                await wait(400);
            }
            await start.waitFor();
            const mode = value => page.evaluate(value => { const select = document.getElementById('pt_mode'); select.value = value; select.dispatchEvent(new Event('change', { bubbles: true })); }, value);
            await mode('never');
            await until('it is still there', async () => !await start.count());
            is(await page.evaluate(() => !document.querySelector('dialog[open]')), 'a dialog is still open');
            await mode('auto');
        });

        await step('who already used Pocket Tavern, or has a key, never sees it', async () => {
            for (const [mine, keys] of [[{ lastSeenVersion: '3.5.5' }, {}], [null, { api_key_openai: [{ id: 'a', value: '***', label: '', active: true }] }]]) {
                Object.assign(server, { mine, keys, saved: null });
                await open();
                is(!await start.count(), `it came for ${JSON.stringify(mine ?? keys)}`);
            }
        });

        await step('no errors from Pocket Tavern', async () => { if (errors.length) throw new Error(errors.join(' | ')); });
    } finally {
        await context.close();
    }
}
await browser.close();
process.exit(failed ? 1 : 0);
