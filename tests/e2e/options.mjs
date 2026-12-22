// The settings of what 4.0 brought (DESIGN.md → Settings inventory): Create with help and the Story tools. Each is turned off
// and on, changed, and looked for where it should show; the second look at what the AI wrote is tested with a stand-in.
// It puts the settings back. Never calls a model. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/options.mjs   (LAYOUT=phone or desktop runs one; ENGINE=webkit runs in Safari's engine)
import { chromium, devices, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/options';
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
        await browser.contexts()[0]?.pages()[0]?.screenshot({ path: `${OUT}/failed-${failed}.png` }).catch(() => {});
        console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n')[0]}`);
    }
}
const WORN = 'Her voice is barely above a whisper. She keeps bees.';
const GOOD = 'She talks so low that the beekeepers lean in. She keeps bees.';

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices[safari ? 'iPhone 14' : 'Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    const sent = [];
    await page.route('**/api/backends/chat-completions/generate', async route => {
        const body = JSON.parse(route.request().postData() || '{}').messages?.map(message => message.content).join('\n') ?? '';
        sent.push(body);
        await route.fulfill({ json: { choices: [{ message: { content: body.includes('with this change') ? GOOD : body.includes('keeps the notes of a roleplay') || body.includes('Write a recap') ? 'You came back to the harbour.' : `Name: PT Ida\nTitle: Beekeeper\nWords: bees\n\n${WORN}` } }] } }).catch(() => {});
    });
    const wait = ms => page.waitForTimeout(ms);
    const waitFor = (label, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 }).catch(async () => { throw new Error(`${label}: ${await page.evaluate(() => (document.getElementById('pt-page')?.innerText ?? 'no page').slice(0, 200))}`); });
    const on = id => waitFor(id, want => document.documentElement.dataset.ptPage === want, id);
    const row = name => page.locator('#pt-page .pt-list-row', { hasText: name }).first();
    const toggle = async name => {
        const line = page.locator('#pt-page .pt-list-row').filter({ has: page.locator('.pt-list-row-title', { hasText: new RegExp(`^${name}$`) }) }).first();
        await line.scrollIntoViewIfNeeded();
        await line.click();
        await wait(150);
    };
    const pick = async (name, value) => {
        await row(name).click();
        await page.locator('#pt-sheet .pt-menu-row, #pt-sheet .pt-list-row, #pt-sheet .pt-choice', { hasText: value }).first().click();
        await wait(350);
    };
    const field = name => page.locator('#pt-page .pt-form-field', { hasText: name }).locator('textarea, input').first();
    const shot = name => page.screenshot({ path: `${OUT}/${safari ? 'webkit-' : ''}${layout}-${name}.png` });
    const place = async tab => {
        await page.evaluate(id => document.querySelector(`.pt-tab[data-tab="${id}"]`).click(), tab);
        await wait(500);
    };
    /** The settings page, the way a person gets there. */
    const settingsOf = async name => {
        if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-settings') await place('pt-settings');
        if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-settings') await place('pt-settings');
        await row('Pocket Tavern').click();
        await on('pt-pocket');
        await page.locator('#pt-page .pt-list-row--nav, #pt-page .pt-list-row', { hasText: name }).first().click();
        await wait(300);
    };
    /** One tool's page under Story tools. */
    const tool = async name => {
        await settingsOf('Story tools');
        await on('pt-story-settings');
        await page.locator('#pt-page .pt-list-row').filter({ has: page.locator('.pt-list-row-title', { hasText: new RegExp(`^${name}$`) }) }).click();
        await on('pt-story-tool');
    };
    /** Create through Search, as it is opened from anywhere, or false when it is not offered in Lorebooks. */
    const create = async () => {
        await place('pt-lorebooks');
        if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-lorebooks') await place('pt-lorebooks');
        if (!await row('Create with help').count()) return false;
        await row('Create with help').click();
        await on('pt-create');
        await wait(200);
        // It opens where it was left: back to the first step.
        const idea = page.locator('#pt-page .pt-create-goto', { hasText: 'Idea' });
        if (await idea.count() && await idea.isEnabled()) await idea.click();
        await wait(200);
        return true;
    };
    const segment = name => page.locator('#pt-page .pt-segment', { hasText: name }).click();
    const quiet = () => waitFor('the AI to finish', () => !document.querySelector('#pt-page .pt-create-state'));
    const chatMenu = async () => {
        await page.evaluate(() => [...document.querySelectorAll('.pt-ab-desk-menu, .pt-ab-menu')].find(el => el.checkVisibility()).click());
        await page.locator('#pt-sheet .pt-list-row').first().waitFor();
        await wait(300);
        return page.locator('#pt-sheet').innerText();
    };
    const closeSheet = async () => { await page.keyboard.press('Escape'); await wait(400); };
    /** A page covers the chat: the phone's own tab for it, or the lit one again on a computer. */
    const leavePages = async () => {
        await page.evaluate(small => { if (document.documentElement.dataset.ptPage) document.querySelector(small ? '.pt-tab[data-tab="chat"]' : '.pt-tab-on')?.click(); }, phone);
        await wait(500);
    };
    const openChat = async id => {
        await leavePages();
        await page.evaluate(chid => SillyTavern.getContext().selectCharacterById(chid), id);
        await wait(1200);
        await leavePages();
    };
    const set = change => page.evaluate(change => Object.assign(SillyTavern.getContext().extensionSettings.mobileUI, change), change);

    console.log(`${layout}:`);
    let api = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length && document.querySelector('.pt-tab'), null, { timeout: 60000 });
        await wait(2500);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        api = await page.evaluate(() => { const select = document.getElementById('main_api'); const was = select.value; select.value = 'openai'; jQuery(select).trigger('change'); localStorage.removeItem('pt-create'); return was; });
        await wait(600);
        await page.evaluate(async () => { (await import('/script.js')).setOnlineStatus('Connected'); });

        await step('Create\'s settings open from Settings → Pocket Tavern, and Back returns there', async () => {
            await settingsOf('Create with help');
            await on('pt-create-settings');
            await wait(400);
            await shot('create');
            await page.goBack();
            await on('pt-pocket');
        });

        await step('what new ones start with reaches the page and the AI; with no plan it is written at once', async () => {
            await settingsOf('Create with help');
            await pick('Length', 'Detailed');
            await pick('Actions and speech', 'like a novel');
            await field('Always mind').fill('PT no magic');
            await toggle('Make a plan first');
            await pick('Second look', 'Never');
            await create();
            await segment('Character');
            await page.locator('#pt-page .pt-create-idea').fill('A beekeeper');
            if (await page.locator('#pt-page .pt-create-goto').count() !== 2) throw new Error('the plan is still a step');
            await page.locator('#pt-page .pt-fold-head').click();
            if (await page.locator('#pt-page .pt-segment[aria-checked="true"]', { hasText: 'Detailed' }).count() !== 1) throw new Error('the length is not Detailed');
            sent.length = 0;
            await page.locator('#pt-page .pt-button', { hasText: 'Write it' }).last().click();
            await quiet();
            if (sent.length !== 5) throw new Error(`${sent.length} asked for`);
            if (!sent.every(body => body.includes('PT no magic')) || !sent[0].includes('About 540 words') || !sent[4].includes('like a novel')) throw new Error('the choices were not sent');
            if (await page.locator('#pt-page .pt-create-name').inputValue() !== 'PT Ida') throw new Error('it has no name');
        });

        await step('the second look rewrites worn-out words once, and leaves what is right alone', async () => {
            await set({ create: { second: 'needed', plan: false } });
            await page.evaluate(() => localStorage.removeItem('pt-create'));
            sent.length = 0;
            const text = page.locator('#pt-page .pt-create-text');
            await text.fill('');
            await page.locator('#pt-page .pt-tag', { hasText: 'Draft it' }).click();
            await quiet();
            if (sent.length !== 2 || !sent[1].includes('"barely above a whisper"')) throw new Error(`${sent.length} asked for`);
            if (await text.inputValue() !== GOOD) throw new Error(await text.inputValue());
        });

        await step('your own instruction and length are used for a part, and can be taken back', async () => {
            await settingsOf('Create with help');
            await row('Lorebook entry').click();
            await on('pt-create-part');
            await page.locator('#pt-page .pt-button', { hasText: 'Insert the built-in instruction' }).click();
            const own = page.locator('#pt-page .pt-create-own textarea');
            if (!(await own.inputValue()).includes('Write one lorebook entry')) throw new Error('the built-in one was not put in');
            await own.fill('PT write {{user}} a rumour.');
            await page.locator('#pt-page .pt-value-input').first().fill('77');
            await page.keyboard.press('Tab');
            await wait(300);
            await shot('part');
            await page.goBack();
            await on('pt-create-settings');
            if (!/Yours/.test(await row('Lorebook entry').innerText())) throw new Error('it does not say Yours');
            await create();
            await segment('Lorebook');
            await segment('One entry');
            sent.length = 0;
            await page.locator('#pt-page .pt-button', { hasText: 'Write the entry' }).click();
            await quiet();
            if (!sent[0].includes('PT write [USER] a rumour.') || !sent[0].includes('About 77 words') || sent[0].includes('Write one lorebook entry')) throw new Error('it was not used');
        });

        await step('what is off does not show on the page', async () => {
            await set({ create: { ideas: false, improve: false, check: false, tryOut: false } });
            await create();
            await segment('Persona');
            if (await page.locator('#pt-page .pt-tag', { hasText: 'Give me ideas' }).count() || await row('Improve one you have').count()) throw new Error('something is still there');
            // The part stays open or closed as it was left.
            if (!await page.locator('#pt-page .pt-button', { hasText: 'Change what new ones start with' }).isVisible()) await page.locator('#pt-page .pt-fold-head').click();
            await page.locator('#pt-page .pt-button', { hasText: 'Change what new ones start with' }).click();
            await on('pt-create-settings');
            await page.goBack();
            await on('pt-create');
        });

        await step('Create turned off is offered nowhere; Reset brings the defaults back', async () => {
            await settingsOf('Create with help');
            await toggle('Create with help');
            if (await create()) throw new Error('Lorebooks still offers it');
            await settingsOf('Create with help');
            await toggle('Create with help');
            await page.locator('#pt-page .pt-button', { hasText: 'Reset to defaults' }).click();
            await wait(300);
            if (!await create()) throw new Error('it did not come back');
            await page.locator('#pt-page .pt-tag', { hasText: 'Give me ideas' }).waitFor();
        });

        await step('Story shows what is wanted, writes the recap as asked, and can be turned off', async () => {
            await openChat(0);
            await set({ memory: false, story: { map: false, moments: false, recapLength: 'short', recapNotes: 'PT debts' } });
            if (!/Story/.test(await chatMenu())) throw new Error('the menu has no Story');
            await page.locator('#pt-sheet .pt-list-row').filter({ has: page.locator('.pt-list-row-title', { hasText: /^Story$/ }) }).click();
            await on('pt-story');
            if (await page.locator('#pt-page .pt-segment').count()) throw new Error('the tabs are still there');
            sent.length = 0;
            await page.locator('#pt-page .pt-button', { hasText: /Write the recap|Write again|Update/ }).click();
            await waitFor('the recap', () => document.querySelector('#pt-page .pt-story-text')?.textContent.includes('harbour'));
            if (!sent[0].includes('70 words at most') || !sent[0].includes('PT debts')) throw new Error('the choices were not sent');
            await tool('Story');
            await wait(400);
            await shot('story');
            await toggle('Story');
            await openChat(1);
            if (/\bStory\b/.test(await chatMenu())) throw new Error('the menu still has Story');
            await closeSheet();
            await set({ storyPage: true, memory: true, story: {} });
        });

        await step('Scene view: every chat as one, fewer lines at a time, and none when it is off', async () => {
            const scene = () => page.evaluate(() => document.documentElement.classList.contains('pt-scene'));
            const beats = async lines => {
                await set({ scene: { every: true, lines } });
                await openChat(0);
                await openChat(1);
                if (!await scene()) throw new Error('the chat did not open as a scene');
                return page.evaluate(() => Number(document.querySelector('.pt-scene-count')?.textContent.split('/')[1]) || document.querySelectorAll('.pt-scene-dash').length || 1);
            };
            const few = await beats('few');
            await shot('scene');
            const many = await beats('many');
            if (few <= many) throw new Error(`${few} parts with a line or two, ${many} with a whole paragraph`);
            await chatMenu();
            await page.locator('#pt-sheet .pt-list-row', { hasText: 'Show as chat' }).click();
            await wait(500);
            await openChat(0);
            await openChat(1);
            if (await scene()) throw new Error('a chat turned back did not stay one');
            await chatMenu();
            await page.locator('#pt-sheet .pt-list-row', { hasText: 'Scene view' }).click();
            await wait(500);
            if (!await scene()) throw new Error('it did not turn into a scene again');
            await tool('Scene view');
            await toggle('Scene view');
            if (await scene()) throw new Error('it is still a scene');
            await openChat(0);
            if (/Scene view/.test(await chatMenu())) throw new Error('the menu still has it');
            await closeSheet();
        });

        await step('nothing on the pages is wider than them, and every control is large enough', async () => {
            for (const name of ['Create with help', 'Story tools', 'Story', 'Memory', 'Right now', 'What happens next', 'Texts', 'Scene view']) {
                await (/^(Create|Story tools)/.test(name) ? settingsOf(name) : tool(name));
                await wait(350);
                if (/^(Memory|Texts)$/.test(name)) await shot(name.toLowerCase());
                const found = await page.evaluate(least => {
                    const body = document.querySelector('#pt-page .pt-page-body');
                    return [body.scrollWidth - body.clientWidth, ...[...body.querySelectorAll('button')].filter(el => el.checkVisibility() && el.offsetHeight < least).map(el => `${el.className} ${el.offsetHeight}px`)];
                }, phone ? 44 : 32);
                if (found[0] > 0 || found.length > 1) throw new Error(`${name}: ${found.join(', ')}`);
            }
        });

        await step('no errors from Pocket Tavern', async () => { if (errors.length) throw new Error(errors.join(' | ')); });
    } finally {
        await page.evaluate(async api => {
            const c = SillyTavern.getContext();
            const own = c.extensionSettings.mobileUI;
            for (const key of ['create', 'story', 'scene', 'createHelp', 'storyPage', 'sceneView', 'memory']) delete own[key];
            localStorage.removeItem('pt-create');
            for (const id of [0, 1]) {
                await c.selectCharacterById(id);
                delete c.chatMetadata.pocket_tavern;
                await c.saveMetadata();
            }
            if (api) { const select = document.getElementById('main_api'); select.value = api; jQuery(select).trigger('change'); }
            c.saveSettingsDebounced();
        }, api).catch(error => console.log(`  (cleanup: ${error.message})`));
        await wait(1800);
        await context.close();
    }
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
