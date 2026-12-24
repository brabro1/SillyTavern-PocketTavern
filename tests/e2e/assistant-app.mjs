// The assistant with the app itself (DESIGN.md → The assistant), with a stand-in for the AI: settings found without it, looked up
// by it, changed through a card and put back; what it may only show; where it is turned off. It puts back every setting it
// changes. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/assistant-app.mjs   (ENGINE=webkit for Safari)
import * as playwright from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/assistant-app';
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
    // Safari says "access control checks" for pictures a reload cut off.
    page.on('pageerror', error => { if (!/access control checks/.test(error.message) && /PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    const sent = [];
    /** What the stand-in says next: texts, or a number for an error of the server. */
    let replies = [];
    let hold = null;
    await page.route('**/api/backends/chat-completions/generate', async route => {
        sent.push(JSON.parse(route.request().postData() || '{}').messages?.map(message => message.content).join('\n') ?? '');
        // An error stays: TauriTavern asks again by itself after one.
        const next = typeof replies[0] === 'number' ? replies[0] : replies.shift() ?? 'Nothing to change.';
        // An answer that needs an ID takes it from what it was given.
        const reply = typeof next === 'function' ? next(sent.at(-1)) : next;
        await hold;
        if (typeof reply === 'number') return route.fulfill({ status: reply, json: { error: { message: 'no' } } }).catch(() => {});
        await route.fulfill({ json: { choices: [{ message: { content: reply } }] } }).catch(() => {});
    });
    console.log(`${layout}:`);

    const waitFor = (label, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 }).catch(async () => {
        throw new Error(`${label}: ${await page.evaluate(() => JSON.stringify([document.documentElement.dataset.ptPage, document.querySelector('.pt-ab-title')?.textContent, document.querySelector('#pt-sheet')?.textContent.slice(0, 80)]))}`);
    });
    const at = id => waitFor(id, id => document.documentElement.dataset.ptPage === id, id);
    const tab = name => page.evaluate(name => document.querySelector(`.pt-tab[data-tab="${name}"]`).click(), name);
    const row = (text, within = '#pt-page') => page.locator(`${within} .pt-list-row`, { has: page.locator('.pt-list-row-title', { hasText: new RegExp(`^${text}$`) }) }).first();
    const card = name => page.locator('#pt-page .pt-assist-card').filter({ has: page.locator('.pt-assist-name', { hasText: new RegExp(`^${name}$`) }) }).last();
    const press = (name, text) => card(name).locator('button', { hasText: new RegExp(`^${text}$`) }).click();
    const idle = () => waitFor('the answer', () => !document.querySelector('#pt-page .pt-assist-wait'));
    const wide = () => page.evaluate(() => { const body = document.querySelector('#pt-page .pt-page-body'); return body.scrollWidth - body.clientWidth; });
    const shot = name => page.screenshot({ path: `${OUT}/${ENGINE === 'webkit' ? 'webkit-' : ''}${layout}-${name}.png` });
    const say = async (words, ...answers) => {
        replies = answers;
        await page.locator('#pt-page .pt-assist-write textarea').fill(words);
        await page.locator('#pt-page .pt-assist-send [aria-label="Send"]').click();
        await idle();
    };
    /** On a computer the tab of the place you are in closes it: once more opens it. */
    const openSettings = async () => {
        for (let i = 0; i < 3 && await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-settings'; i++) {
            await tab('pt-settings');
            await page.waitForTimeout(500);
        }
        await at('pt-settings');
    };
    /** Its first page, through its settings: that way is the same on a phone and a computer. */
    const openHome = async () => {
        await openSettings();
        await row('Pocket Tavern').click();
        await at('pt-pocket');
        await row('Assistant').click();
        await at('pt-create-settings');
        await row('Open the assistant').click();
        await at('pt-assistant');
    };
    const find = words => `<op type="find">${words}</op>`;
    const idOf = (asked, label) => asked.match(new RegExp(`\\[(s\\d+)\\] ${label} \\(`))?.[1] ?? 'missing';
    const set = (label, value) => asked => `Here it is.\n<op type="set" id="${idOf(asked, label)}">${value}</op>`;
    const setting = key => page.evaluate(key => SillyTavern.getContext().extensionSettings.mobileUI[key], key);
    const becomes = (label, key, want) => waitFor(label, ([key, want]) => (SillyTavern.getContext().extensionSettings.mobileUI[key] ?? '') === want, [key, want]);
    const undo = async name => {
        await card(name).locator('button', { hasText: 'Undo' }).waitFor();
        await press(name, 'Undo');
        await card(name).locator('button', { hasText: 'Accept' }).waitFor();
    };
    const KEYS = ['textSize', 'accentColor', 'adaptiveAccent', 'theme', 'create', 'corners', 'memoryOptions'];
    let api = null;
    let room = null;
    let kept = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext?.().characters.length, null, { timeout: 90000 });
        await page.waitForTimeout(4000);
        kept = await page.evaluate(keys => {
            document.querySelector('#pt-sheet .pt-overlay-close')?.click();
            const mine = SillyTavern.getContext().extensionSettings.mobileUI;
            const was = Object.fromEntries(keys.map(key => [key, mine[key] === undefined ? null : structuredClone(mine[key])]));
            mine.create = { mind: 'PT secret words' };
            localStorage.removeItem('pt_talks');
            return was;
        }, KEYS);
        api = await page.evaluate(() => {
            const select = document.getElementById('main_api');
            const was = select.value;
            select.value = 'openai';
            jQuery(select).trigger('change');
            return was;
        });
        await page.waitForFunction(() => SillyTavern.getContext().mainApi === 'openai');
        // A new SillyTavern gives the AI 4095 tokens, too few for what it looks up here.
        room = await page.evaluate(() => {
            const chat = SillyTavern.getContext().chatCompletionSettings;
            const was = chat.openai_max_context;
            chat.openai_max_context = 32768;
            return was;
        });
        await page.evaluate(async () => { (await import('/script.js')).setOnlineStatus('PT test model'); });

        const field = page.locator('#pt-page .pt-setting-search input');
        await step("Search settings finds Pocket Tavern's own settings, and opens the page with it marked", async () => {
            await openSettings();
            await field.fill('text size');
            const hit = page.locator('#pt-page .pt-setting-search-hits .pt-menu-row', { hasText: 'Messages' }).first();
            await hit.waitFor();
            await shot('search');
            await hit.click();
            await at('pt-display');
            await waitFor('the mark', () => document.querySelector('#pt-page .pt-flash')?.textContent.includes('Text size'));
        });

        await step('what no setting is called goes to the assistant, and is not sent', async () => {
            await openSettings();
            await field.fill('letters are tiny');
            await page.locator('#pt-page .pt-setting-search button', { hasText: 'Ask the assistant' }).click();
            await at('pt-assistant');
            if (await page.locator('#pt-page .pt-assist-write textarea').inputValue() !== 'letters are tiny') throw new Error('the words did not come along');
            if (sent.length) throw new Error('it asked by itself');
        });

        await step('a few words in the field list settings without the AI; an idea lists none; Back returns to the talk', async () => {
            await openHome();
            const write = page.locator('#pt-page .pt-assist-write textarea');
            await write.fill('A character who mends bells and hates the noise of the harbour');
            await page.waitForTimeout(900);
            if (await page.locator('.pt-assist-hits .pt-list-row').count()) throw new Error('an idea found settings');
            await write.fill('corners');
            await page.locator('.pt-assist-hits .pt-list-row', { hasText: 'Corners' }).waitFor();
            if (await wide() > 0) throw new Error(`${await wide()}px too wide`);
            await shot('typing');
            await page.locator('.pt-assist-hits .pt-list-row', { hasText: 'Corners' }).click();
            await at('pt-interface');
            await page.waitForTimeout(500);
            await page.goBack();
            await at('pt-assistant');
            if (sent.length) throw new Error('it asked the AI');
        });

        await step('it looks a wish up in the settings and the guide, and proposes a card; nothing changes yet', async () => {
            const was = await setting('textSize') ?? 'normal';
            await say('The letters are too small', find('text size, letters'), set('Text size', 'Large'));
            const [first, second] = sent.slice(-2);
            if (/\[s1\]/.test(first) || !/\[s\d+\] Text size \(Settings › Messages\)\. Now: \S+\. Choices: /.test(second) || !/From the guide/.test(second)) throw new Error(second.slice(-900));
            if (sent.some(asked => asked.includes('PT secret') && !asked.includes('Always mind this'))) throw new Error('what is in a field was sent');
            await card('Text size').locator('button', { hasText: 'Accept' }).waitFor();
            if ((await setting('textSize') ?? 'normal') !== was) throw new Error('it changed by itself');
            if (!await card('Text size').locator('button', { hasText: 'Accept' }).evaluate(button => { const at = button.getBoundingClientRect(); return button.contains(document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2)); })) throw new Error('the card is out of sight');
            await shot('card');
        });

        await step('Accept sets it as its own control does, Undo puts it back', async () => {
            const was = await setting('textSize') ?? 'normal';
            await press('Text size', 'Accept');
            await becomes('larger text', 'textSize', 'large');
            await undo('Text size');
            await becomes('as it was', 'textSize', was);
        });

        await step('Show it opens its page with it marked, and Back returns to the talk', async () => {
            await press('Text size', 'Show it');
            await at('pt-display');
            await waitFor('the mark', () => document.querySelector('#pt-page .pt-flash')?.textContent.includes('Text size'));
            await page.waitForTimeout(400);
            await page.goBack();
            await at('pt-assistant');
            await card('Text size').waitFor();
        });

        await step('Undo leaves a setting alone that you changed since', async () => {
            await press('Text size', 'Accept');
            await becomes('larger text', 'textSize', 'large');
            await card('Text size').locator('button', { hasText: 'Undo' }).waitFor();
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.textSize = 'small'; });
            await press('Text size', 'Undo');
            await page.locator('.toast, .toast-warning', { hasText: 'You changed it since' }).first().waitFor();
            if (await setting('textSize') !== 'small') throw new Error(await setting('textSize'));
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.textSize = 'normal'; });
        });

        await step('what changes along with a setting comes back with it', async () => {
            await page.evaluate(() => Object.assign(SillyTavern.getContext().extensionSettings.mobileUI, { accentColor: '', adaptiveAccent: true }));
            await say('A blue accent', find('accent colour'), asked => {
                const blue = asked.match(/Accent colour \([^)]*\)\. Now: [^.]*\. Choices: ([^.]*)\./)[1].split('; ')[1];
                return set('Accent colour', blue)(asked);
            });
            await press('Accent colour', 'Accept');
            await waitFor('the accent', () => { const s = SillyTavern.getContext().extensionSettings.mobileUI; return s.accentColor && !s.adaptiveAccent; });
            await undo('Accent colour');
            await waitFor('both back', () => { const s = SillyTavern.getContext().extensionSettings.mobileUI; return !s.accentColor && s.adaptiveAccent; });
        });

        await step("a switch of SillyTavern's and a theme are set and put back too", async () => {
            const timer = () => page.evaluate(() => SillyTavern.getContext().powerUserSettings.timer_enabled);
            const was = await timer();
            await say('How long do replies take', find('message timer'), set('Message Timer', was ? 'off' : 'on'));
            await press('Message Timer', 'Accept');
            await waitFor('the timer', was => SillyTavern.getContext().powerUserSettings.timer_enabled !== was, was);
            await undo('Message Timer');
            if (await timer() !== was) throw new Error('not back');
            const theme = await setting('theme');
            await say('Something for the night', find('theme'), set('Theme', 'Midnight'));
            await press('Theme', 'Accept');
            await waitFor('the theme', theme => SillyTavern.getContext().extensionSettings.mobileUI.theme !== theme, theme);
            await undo('Theme');
            if (await setting('theme') !== theme) throw new Error(await setting('theme'));
        });

        await step('one inside a Story tool is found, set, and shown on its own page', async () => {
            await say('How does it remember', find('remind the ai'), asked => {
                const id = asked.match(/\[(s\d+)\] Remind the AI \([^)]*Memory/)[1];
                return `<op type="set" id="${id}">off</op>`;
            });
            await press('Remind the AI', 'Accept');
            await undo('Remind the AI');
            await press('Remind the AI', 'Show it');
            await at('pt-story-tool');
            await waitFor('Memory', () => /Memory/.test(document.querySelector('#pt-page .pt-list-row-title')?.textContent) && document.querySelector('#pt-page .pt-flash')?.textContent.includes('Remind the AI'));
            await page.waitForTimeout(400);
            await page.goBack();
            await at('pt-assistant');
        });

        await step('what only people change is shown, never set: its own switch, the API page, an extension', async () => {
            await say('Turn everything off', find('app navigation, api'), asked => {
                const connection = asked.match(/\[(s\d+)\] [^\n]*\(API[^\n]*Only they can change it/)?.[1] ?? 'missing';
                return `${set('App navigation', 'off')(asked)}<op type="set" id="${connection}">off</op><op type="set" id="s99">off</op>`;
            });
            const cards = page.locator('#pt-page .pt-assist-turn').last().locator('.pt-assist-card');
            if (await cards.count() !== 3) throw new Error(`${await cards.count()} cards`);
            if (await cards.locator('button', { hasText: 'Accept' }).count()) throw new Error('one can be accepted');
            if (await cards.locator('button', { hasText: 'Show it' }).count() !== 2) throw new Error('not both are shown');
            if (!/There is no setting/.test(await cards.nth(2).textContent())) throw new Error(await cards.nth(2).textContent());
            await shot('only-shown');
        });

        await step('a choice it does not have, and one that is set already, cannot be accepted', async () => {
            await say('Corners', find('corners, text size'), asked => `${set('Text size', 'Gigantic')(asked)}${set('Corners', asked.match(/Corners \([^)]*\)\. Now: (\d+)/)[1])(asked)}`);
            if (!/no such choice/.test(await card('Text size').textContent()) || !/set this way already/.test(await card('Corners').textContent())) throw new Error('not said');
            if (await page.locator('#pt-page .pt-assist-turn').last().locator('button', { hasText: 'Accept' }).count()) throw new Error('one can be accepted');
        });

        await step('Only talk looks things up and answers in words', async () => {
            await page.locator('#pt-page .pt-assist-chips button, #pt-page .pt-assist-chips .pt-tag', { hasText: 'Only talk' }).first().click();
            const before = sent.length;
            await say('How do I go back to SillyTavern', find('switch back SillyTavern'), 'Settings, Pocket Tavern, **Use SillyTavern for now**.');
            if (sent.length !== before + 2 || !/Use SillyTavern for now/.test(sent.at(-1))) throw new Error(sent.at(-1).slice(-600));
            await page.locator('#pt-page .pt-assist-chips button, #pt-page .pt-assist-chips .pt-tag', { hasText: 'Only talk' }).first().click();
        });

        await step('turned off, it knows nothing of the app and lists no settings', async () => {
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.create = { app: false }; });
            await openHome();
            await page.locator('#pt-page .pt-assist-write textarea').fill('corners');
            await page.waitForTimeout(900);
            if (await page.locator('.pt-assist-hits .pt-list-row').count()) throw new Error('it lists settings');
            await say('corners', 'I cannot see the settings.');
            if (/type="find"|type="set"/.test(sent.at(-1))) throw new Error('it was told how');
            await openSettings();
            await field.fill('letters are tiny');
            await page.waitForTimeout(900);
            if (await page.locator('#pt-page .pt-setting-search button', { hasText: 'Ask the assistant' }).count()) throw new Error('Search settings still offers it');
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        if (room) await page.evaluate(room => { SillyTavern.getContext().chatCompletionSettings.openai_max_context = room; }, room).catch(() => {});
        await page.evaluate(async ({ api, kept }) => {
            const c = SillyTavern.getContext();
            if (api) { const select = document.getElementById('main_api'); select.value = api; jQuery(select).trigger('change'); }
            for (const [key, value] of Object.entries(kept ?? {})) {
                if (value === null) delete c.extensionSettings.mobileUI[key];
                else c.extensionSettings.mobileUI[key] = value;
            }
            localStorage.removeItem('pt_talks');
            c.saveSettingsDebounced();
        }, { api, kept }).catch(() => {});
        await page.waitForTimeout(1500);
        await context.close();
    }
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
