// The chat's shortcuts to the preset's prompts, and the message row (DESIGN.md → The chat), on a phone and on desktop:
// Prompts in +, Back to the chat, the optional button at the top of the chat, and ✎ and ⋯ staying one row with
// SillyTavern's Expand Message Actions on and with a button from another extension. It puts every setting back.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/prompts.mjs   (LAYOUT=phone or desktop runs one; ENGINE=webkit for Safari's engine)
import { chromium, devices, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/prompts';
mkdirSync(OUT, { recursive: true });
const safari = process.env.ENGINE === 'webkit';
const browser = await (safari ? webkit.launch() : chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined }));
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

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const { defaultBrowserType, ...device } = devices[safari ? 'iPhone 14' : 'Pixel 7'];
    const context = await browser.newContext(phone ? { ...device, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.setDefaultNavigationTimeout(60000);
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`) && !/access control checks/.test(error.message)) errors.push(error.message); });
    const wait = ms => page.waitForTimeout(ms);
    const shot = name => page.screenshot({ path: `${OUT}/${safari ? 'webkit-' : ''}${layout}-${name}.png` });
    const at = want => page.waitForFunction(want => (document.documentElement.dataset.ptPage ?? '') === want, want, { timeout: 5000 })
        .catch(async () => { throw new Error(`on "${await page.evaluate(() => document.documentElement.dataset.ptPage)}", not "${want}"`); });
    const promptsShown = () => page.waitForFunction(() => document.querySelector('#completion_prompt_manager_list')?.checkVisibility(), null, { timeout: 5000 }).catch(() => { throw new Error('the list of prompts is not on screen'); });
    const plus = async () => {
        await page.locator('.pt-plus-btn').click();
        await page.waitForSelector('#pt-sheet .pt-plus-quick');
        await wait(350);
    };
    const chip = () => page.locator('#pt-sheet .pt-plus-quick-chip', { hasText: 'Prompts' });
    const setting = on => page.evaluate(async on => {
        const t = await import('/scripts/extensions/third-party/SillyTavern-PocketTavern/dist/testing.js');
        t.pages.openPage('pt-pocket');
        await new Promise(done => setTimeout(done, 500));
        const row = [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Prompts button in a chat');
        const box = row.querySelector('input, [role="switch"]') ?? row;
        if ((box.checked ?? box.getAttribute('aria-checked') === 'true') !== on) box.click();
        await new Promise(done => setTimeout(done, 300));
        t.pages.closePages();
        await new Promise(done => setTimeout(done, 500));
    }, on);
    const headerButton = page.locator('#pt-appbar .pt-ab-prompts:visible');
    const back = () => page.evaluate(() => document.querySelector('#pt-appbar .pt-ab-back').click());
    const api = name => page.evaluate(async name => {
        const select = document.getElementById('main_api');
        select.value = name;
        jQuery(select).trigger('change');
        await new Promise(done => setTimeout(done, 700));
    }, name);
    console.log(`${layout}:`);
    let was = '';
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext?.().characters.length, null, { timeout: 60000 });
        await wait(3500);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        was = await page.evaluate(() => document.getElementById('main_api').value);
        await api('openai');
        await page.evaluate(async () => {
            const context = SillyTavern.getContext();
            await context.selectCharacterById(String(context.characters.findIndex(one => one.name === 'Seraphina')));
        });
        await page.waitForSelector('#chat .mes');
        await wait(1200);

        await step('+ has Prompts, which opens the preset\'s prompts, and Back returns to the chat', async () => {
            await plus();
            await shot('plus');
            await chip().click();
            await at('ai-config-button');
            await promptsShown();
            await wait(700);
            await shot('list');
            // Each row: the name after its handle, and a switch that can be pressed.
            const rows = await page.evaluate(() => [...document.querySelectorAll('#completion_prompt_manager_list li.completion_prompt_manager_prompt')]
                .filter(row => row.querySelector('.prompt-manager-toggle-action') && row.getBoundingClientRect().bottom < innerHeight - 90).map(row => {
                    const [line, name, toggle] = [row, row.querySelector('.prompt-manager-inspect-action'), row.querySelector('.prompt-manager-toggle-action')].map(one => one.getBoundingClientRect());
                    return { name: name.left - line.left, wide: toggle.width, hit: !!document.elementFromPoint(toggle.left + toggle.width / 2, toggle.top + toggle.height / 2)?.closest('.prompt-manager-toggle-action'), inside: toggle.right <= line.right };
                }));
            const bad = rows.find(row => row.name > 60 || row.wide < 40 || !row.hit || !row.inside);
            if (!rows.length || bad) throw new Error(`a row's switch cannot be pressed: ${JSON.stringify(bad ?? 'no rows')}`);
            if (phone) await back();
            else await page.goBack();
            await at('');
            await wait(600);
            const left = await page.evaluate(() => history.state?.pt ?? 0);
            if (left) throw new Error(`${left} steps left in the history`);
        });

        await step('a prompt in full screen: its name is the title of one header, nothing lies over the text, and it is a column to write in', async () => {
            await plus();
            await chip().click();
            await at('ai-config-button');
            await wait(700);
            await page.evaluate(() => document.querySelector('#completion_prompt_manager_list .prompt-manager-edit-action').click());
            await wait(600);
            await page.locator('#pt_prompt_full').click();
            await wait(500);
            await shot('full');
            const seen = await page.evaluate(() => {
                const field = document.getElementById('completion_prompt_manager_popup_entry_form_prompt');
                const box = field.getBoundingClientRect();
                const over = [[box.right - 40, box.top + 8], [box.left + 40, box.top + 8], [box.left + 40, box.bottom - 8]].map(([x, y]) => document.elementFromPoint(x, y)).find(one => one !== field);
                return {
                    title: document.querySelector('#pt-appbar .pt-ab-title').textContent, name: document.getElementById('completion_prompt_manager_popup_entry_form_name').value.trim(),
                    chat: !!document.querySelector('#pt-appbar .pt-ab-desk-chat')?.checkVisibility(), over: over?.className, wide: box.width,
                    save: document.getElementById('completion_prompt_manager_popup_entry_form_save').getBoundingClientRect().bottom <= document.getElementById('completion_prompt_manager_popup').getBoundingClientRect().bottom,
                };
            });
            if (seen.title !== seen.name || seen.chat || seen.over || !seen.save || seen.wide > 861) throw new Error(JSON.stringify(seen));
            await page.locator('#pt_prompt_full').click();
            await wait(300);
            if (await page.evaluate(() => document.querySelector('#pt-appbar .pt-ab-title').textContent) !== 'Edit prompt') throw new Error('the title did not come back');
            await page.evaluate(() => document.getElementById('completion_prompt_manager_popup_entry_form_close').click());
            await wait(500);
            await page.evaluate(async () => (await import('/scripts/extensions/third-party/SillyTavern-PocketTavern/dist/testing.js')).pages.closePages());
            await at('');
            await wait(500);
        });

        await step('the browser\'s Back does the same in one step, and Presets opened from its own place still goes back there', async () => {
            await plus();
            await chip().click();
            await at('ai-config-button');
            await wait(700);
            await page.goBack();
            await at('');
            if (!phone) return;
            const open = id => page.evaluate(async id => (await import('/scripts/extensions/third-party/SillyTavern-PocketTavern/dist/testing.js')).pages.openPage(id), id);
            await open('pt-ai');
            await at('pt-ai');
            await open('ai-config-button');
            await at('ai-config-button');
            await wait(500);
            await back();
            await at('pt-ai');
            await wait(500);
            await page.evaluate(async () => (await import('/scripts/extensions/third-party/SillyTavern-PocketTavern/dist/testing.js')).pages.closePages());
            await at('');
        });

        await step('the button at the top of a chat is off at first; on, it opens the prompts and fits every width', async () => {
            if (await headerButton.count()) throw new Error('it shows before its switch is on');
            await setting(true);
            await headerButton.waitFor();
            for (const width of phone ? [320, 360, 390, 412] : [1024, 1440]) {
                await page.setViewportSize({ width, height: phone ? 844 : 900 });
                await wait(300);
                // Neighbours share 4px on a narrow phone (styles/shell/app-shell.css).
                const bad = await page.evaluate(() => {
                    const buttons = [...document.querySelectorAll('#pt-appbar button')].filter(one => one.checkVisibility()).map(one => ({ name: one.className, box: one.getBoundingClientRect() }));
                    const title = [...document.querySelectorAll('#pt-appbar .pt-ab-title, #pt-appbar .pt-ab-desk-title')].find(one => one.checkVisibility()).getBoundingClientRect();
                    if (title.width < 40) return `the name has ${title.width}px`;
                    return buttons.find(({ box }, i) => box.right > innerWidth + 1 || box.left < -1 || box.height < 40 || buttons.some((other, j) => j > i && other.box.left < box.right - 5 && box.left < other.box.right - 5 && other.box.top < box.bottom - 1 && box.top < other.box.bottom - 1))?.name;
                });
                if (width === 320 || width === 1440) await shot(`header-${width}`);
                if (bad) throw new Error(`${width}: ${bad}`);
            }
            await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
            await wait(300);
            await headerButton.click();
            await at('ai-config-button');
            await promptsShown();
            await wait(600);
            if (!phone) {
                if (!await headerButton.count()) throw new Error('the chat beside the panel lost its button');
                await shot('beside');
            }
            await page.goBack();
            await at('');
        });

        await step('another kind of API has no list of prompts, so neither shows', async () => {
            await api('textgenerationwebui');
            try {
                if (await headerButton.count()) throw new Error('the button still shows');
                await plus();
                if (await chip().count()) throw new Error('+ still has Prompts');
                await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close').click());
                await wait(400);
            } finally {
                await api('openai');
            }
            if (!await headerButton.count()) throw new Error('the button did not come back');
            await setting(false);
            if (await headerButton.count()) throw new Error('the button stays with its switch off');
        });

        await step('with Expand Message Actions on, a message keeps ✎ and ⋯ in one row, and ⋯ has every button with a name', async () => {
            const row = () => page.evaluate(() => {
                const message = [...document.querySelectorAll('#chat .mes')].pop();
                const seen = [...message.querySelectorAll('.mes_buttons .mes_button, .extraMesButtons > *')].filter(one => one.checkVisibility() && one.getBoundingClientRect().width);
                return { names: seen.map(one => one.className.split(' ').find(name => /^mes_edit$|^extraMesButtonsHint$/.test(name)) ?? one.className), tops: new Set(seen.map(one => Math.round(one.getBoundingClientRect().top))).size };
            });
            const plain = JSON.stringify(await row());
            try {
                await page.evaluate(() => {
                    document.body.classList.add('expandMessageActions');
                    const button = document.createElement('div');
                    button.className = 'pt-test-foreign fa-solid fa-caret-right';
                    button.title = 'Foreign button';
                    button.addEventListener('click', () => { button.dataset.pressed = '1'; });
                    [...document.querySelectorAll('#chat .mes')].pop().querySelector('.extraMesButtons').append(button);
                });
                await wait(300);
                const now = await row();
                if (JSON.stringify(now) !== plain || now.names.length !== 2) throw new Error(`${JSON.stringify(now)}, was ${plain}`);
                await shot('row');
                await page.evaluate(() => [...document.querySelectorAll('#chat .mes')].pop().querySelector('.extraMesButtonsHint').click());
                const item = page.locator('#pt-sheet .pt-menu-row', { hasText: 'Foreign button' });
                await item.waitFor();
                if (await item.count() !== 1) throw new Error('it is there twice');
                await item.click();
                await wait(400);
                if (!await page.evaluate(() => document.querySelector('.pt-test-foreign').dataset.pressed)) throw new Error('the button was not pressed');
                // Without Pocket Tavern's message menu, SillyTavern's setting does what it says.
                const spread = await page.evaluate(async () => {
                    document.documentElement.classList.remove('pt-msgmenu');
                    const shown = [...document.querySelectorAll('#chat .mes')].pop().querySelector('.extraMesButtons').checkVisibility();
                    document.documentElement.classList.add('pt-msgmenu');
                    return shown;
                });
                if (!spread) throw new Error('the setting does nothing with the message menu off');
            } finally {
                await page.evaluate(() => {
                    document.body.classList.remove('expandMessageActions');
                    document.querySelectorAll('.pt-test-foreign').forEach(one => one.remove());
                });
            }
        });

        await step('no errors from Pocket Tavern', async () => { if (errors.length) throw new Error(errors.join(' | ')); });
    } catch (error) {
        failed++;
        console.log(`  ✗ ${String(error?.message ?? error).split('\n')[0]}`);
    } finally {
        await page.evaluate(async was => {
            SillyTavern.getContext().extensionSettings.mobileUI.promptsButton = false;
            if (was) { document.getElementById('main_api').value = was; jQuery('#main_api').trigger('change'); }
            SillyTavern.getContext().saveSettingsDebounced();
        }, was).catch(() => {});
        await wait(2000);
        await context.close();
    }
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
