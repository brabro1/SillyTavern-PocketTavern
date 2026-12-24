// AI screens (DESIGN.md → Key screens → AI & Desktop navigation), on a phone (pt-ai hub) and on desktop
// (direct 10-icon rail: Presets, API, Formatting). Also verifies Formatting auto-expanded <details>,
// Prompt Manager crisp surface cards & colorblind-friendly detach/delete contrast. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/ai.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/ai';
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

const waitFor = (page, label, fn, arg, timeout = 8000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => {
    const state = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', real: document.getElementById('pt-page')?.dataset.page ?? '', sheet: !!document.getElementById('pt-sheet'), api: SillyTavern.getContext().mainApi, status: SillyTavern.getContext().onlineStatus }));
    throw new Error(`${label}: ${JSON.stringify(state)}`);
});

const openAi = async page => {
    await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); });
    await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-ai"]').click());
    await waitFor(page, 'the AI page', () => document.getElementById('pt-page')?.dataset.page === 'pt-ai' && !!document.querySelector('#pt-page .pt-ai-status'));
};
const row = title => [...document.querySelectorAll('#pt-page .pt-list-row')].find(node => node.querySelector('.pt-list-row-title')?.textContent === title)?.click();

for (const layout of ['phone', 'desktop']) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/Mobile-UI|PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    console.log(`${layout}:`);
    let api = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(5000);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        api = await page.evaluate(() => document.getElementById('main_api').value);

        if (phone) {
            await openAi(page);
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${OUT}/${layout}-ai.png` });

            await step('the status card names the API (and the model when there is one), with a status-coloured dot', async () => {
                const card = await page.evaluate(() => {
                    const node = document.querySelector('#pt-page .pt-ai-status');
                    return {
                        api: node.querySelector('.pt-ai-status-api')?.textContent ?? '',
                        state: node.querySelector('.pt-ai-status-state')?.textContent,
                        dot: getComputedStyle(node.querySelector('.pt-ai-status-dot')).backgroundColor,
                        connected: SillyTavern.getContext().onlineStatus !== 'no_connection',
                        connect: !!node.querySelector('.pt-button'),
                    };
                });
                if (!card.api || card.state !== (card.connected ? 'Connected' : 'Not connected') || card.connect === card.connected || card.dot === 'rgba(0, 0, 0, 0)') throw new Error(JSON.stringify(card));
            });

            await step('not connected: the card says so with Connect, and the AI tab gets a dot', async () => {
                const before = await page.evaluate(() => SillyTavern.getContext().onlineStatus);
                try {
                    await page.evaluate(async () => (await import('/script.js')).setOnlineStatus('no_connection'));
                    await waitFor(page, 'the card without a connection', () => document.querySelector('#pt-page .pt-ai-status--off .pt-button') && document.querySelector('.pt-tab[data-tab="pt-ai"]')?.classList.contains('pt-tab-alert'));
                    await page.screenshot({ path: `${OUT}/${layout}-not-connected.png` });
                    const dot = await page.evaluate(() => getComputedStyle(document.querySelector('.pt-tab[data-tab="pt-ai"] .pt-tab-icon'), '::after').backgroundColor);
                    if (!dot || dot === 'rgba(0, 0, 0, 0)') throw new Error(`tab dot: ${dot}`);
                } finally {
                    await page.evaluate(async status => (await import('/script.js')).setOnlineStatus(status), before);
                }
                if (before !== 'no_connection') await waitFor(page, 'the dot gone again', () => !document.querySelector('.pt-tab[data-tab="pt-ai"]')?.classList.contains('pt-tab-alert'));
            });

            await step('a quick row (preset or model) shows the current choice and opens the choices', async () => {
                const quick = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row--picker')].map(node => ({ title: node.querySelector('.pt-list-row-title').textContent, value: node.querySelector('.pt-list-row-value').textContent })));
                const target = quick.find(item => item.title === 'Preset') ?? quick[0];
                if (!target?.value) throw new Error(`quick rows: ${JSON.stringify(quick)}`);
                await page.evaluate(row, target.title);
                await waitFor(page, 'the quick choices', () => document.querySelectorAll('#pt-sheet .pt-choice').length > 1 && !!document.querySelector('#pt-sheet .pt-choice-on'));
                await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
                await waitFor(page, 'choices closed', () => !document.getElementById('pt-sheet'));
            });

            await step('Quick samplers show live sliders bound to SillyTavern controls', async () => {
                const count = await page.evaluate(() => document.querySelectorAll('#pt-page .pt-ai-samplers .pt-number-row').length);
                if (count < 1) throw new Error(`expected quick sampler rows on AI page, got ${count}`);
            });

            await step("Connection settings, Presets & samplers and Formatting open SillyTavern's pages, and Back returns to AI (issues #24, #32)", async () => {
                for (const [title, id] of [['Connection settings', 'sys-settings-button'], ['Presets & samplers', 'ai-config-button'], ['Formatting', 'advanced-formatting-button']]) {
                    await page.evaluate(row, title);
                    await waitFor(page, `${title} opens`, want => document.documentElement.dataset.ptPage === want, id);
                    await page.waitForTimeout(500);
                    if (id === 'sys-settings-button') {
                        await page.screenshot({ path: `${OUT}/${layout}-api.png` });
                        const apiStyle = await page.evaluate(() => {
                            const btn = document.querySelector('#rm_api_block [id^="api_button"]:not([style*="display: none"])')
                                ?? document.querySelector('#rm_api_block [id^="api_button"]');
                            return btn ? { radius: parseFloat(getComputedStyle(btn).borderTopLeftRadius) } : null;
                        });
                        if (apiStyle && Math.abs(apiStyle.radius - await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pt-radius-sm')))) > 1) throw new Error(`Connect does not have the buttons' corners: ${JSON.stringify(apiStyle)}`);
                    }
                    await page.locator('#pt-appbar .pt-ab-back').click();
                    await waitFor(page, `back from ${title}`, () => document.getElementById('pt-page')?.dataset.page === 'pt-ai');
                    await page.waitForTimeout(300);
                }
            });
        } else {
            await step('desktop rail shows 10 direct icons (no AI/More hubs) with zero clipping', async () => {
                const rail = await page.evaluate(() => {
                    const tabs = [...document.querySelectorAll('.pt-tab[data-tab]')];
                    const bar = document.getElementById('pt-tabbar');
                    return {
                        ids: tabs.map(t => t.dataset.tab),
                        labels: tabs.map(t => t.querySelector('.pt-tab-label')?.textContent),
                        fits: bar.scrollHeight <= bar.clientHeight + 2,
                    };
                });
                const expected = ['chat', 'rightNavHolder', 'pt-lorebooks', 'ai-config-button', 'sys-settings-button', 'persona-management-button', 'advanced-formatting-button', 'backgrounds-button', 'pt-extensions', 'pt-settings'];
                if (rail.ids.join(',') !== expected.join(',') || !rail.fits) throw new Error(JSON.stringify(rail));
            });

            await step('not connected: the API rail icon gets the amber alert dot on desktop', async () => {
                const before = await page.evaluate(() => SillyTavern.getContext().onlineStatus);
                try {
                    await page.evaluate(async () => (await import('/script.js')).setOnlineStatus('no_connection'));
                    await waitFor(page, 'API rail alert dot', () => document.querySelector('.pt-tab[data-tab="sys-settings-button"]')?.classList.contains('pt-tab-alert'));
                    const dot = await page.evaluate(() => getComputedStyle(document.querySelector('.pt-tab[data-tab="sys-settings-button"] .pt-tab-icon'), '::after').backgroundColor);
                    if (!dot || dot === 'rgba(0, 0, 0, 0)') throw new Error(`tab dot: ${dot}`);
                } finally {
                    await page.evaluate(async status => (await import('/script.js')).setOnlineStatus(status), before);
                }
                if (before !== 'no_connection') await waitFor(page, 'the dot gone again', () => !document.querySelector('.pt-tab[data-tab="sys-settings-button"]')?.classList.contains('pt-tab-alert'));
            });

            await step('API, Presets and Formatting open in 1 click from the desktop rail and toggle closed cleanly', async () => {
                // Beside a chat a page's own tab closes it; with no chat a page has nothing to give way to.
                await page.evaluate(async () => { const st = SillyTavern.getContext(); await st.selectCharacterById(st.characters.findIndex(c => c.name === 'Seraphina')); });
                await waitFor(page, 'a chat beside the pages', () => !!SillyTavern.getContext().getCurrentChatId?.() && !document.documentElement.classList.contains('pt-no-chat'));
                await page.evaluate(() => { if (document.documentElement.dataset.ptPage) document.querySelector('.pt-tab-on')?.click(); });
                await waitFor(page, 'the chat alone', () => !document.documentElement.dataset.ptPage);
                for (const id of ['sys-settings-button', 'ai-config-button', 'advanced-formatting-button']) {
                    await page.locator(`.pt-tab[data-tab="${id}"]`).click();
                    await waitFor(page, `${id} opens`, want => document.documentElement.dataset.ptPage === want, id);
                    await page.waitForTimeout(450);
                    if (id === 'sys-settings-button') {
                        await page.screenshot({ path: `${OUT}/${layout}-api.png` });
                        const apiStyle = await page.evaluate(() => {
                            const btn = document.querySelector('#rm_api_block [id^="api_button"]:not([style*="display: none"])')
                                ?? document.querySelector('#rm_api_block [id^="api_button"]');
                            return btn ? { radius: parseFloat(getComputedStyle(btn).borderTopLeftRadius) } : null;
                        });
                        if (apiStyle && Math.abs(apiStyle.radius - await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pt-radius-sm')))) > 1) throw new Error(`Connect does not have the buttons' corners: ${JSON.stringify(apiStyle)}`);
                    }
                    await page.locator(`.pt-tab[data-tab="${id}"]`).click();
                    await waitFor(page, `${id} toggles closed`, () => !document.documentElement.dataset.ptPage);
                }
            });
        }

        await step("Formatting: switch rows work and Reasoning auto-expands its <details> subsections", async () => {
            const section = title => page.evaluate(want => [...document.querySelectorAll('#AdvancedFormatting .pt-menu-row')].find(node => node.querySelector('.pt-row-text > span')?.textContent === want)?.click(), title);
            const back = async () => {
                if (phone) await page.locator('#pt-appbar .pt-ab-back').click();
                else await page.keyboard.press('Escape');
                await page.waitForTimeout(400);
            };
            if (phone) await page.evaluate(row, 'Formatting');
            else await page.locator('.pt-tab[data-tab="advanced-formatting-button"]').click();
            await waitFor(page, 'Formatting opens', () => document.documentElement.dataset.ptPage === 'advanced-formatting-button' && !!document.querySelector('#AdvancedFormatting .pt-menu-row'));
            const before = await page.evaluate(() => document.getElementById('sysprompt_enabled').checked);
            try {
                await section('System prompt');
                await waitFor(page, 'the System prompt section', () => document.getElementById('AdvancedFormatting').dataset.ptView === 'sysprompt');
                const shown = await page.evaluate(() => {
                    const top = [...document.querySelectorAll('#AdvancedFormatting .pt-fmt-top')].find(node => node.dataset.ptSec === 'sysprompt');
                    const control = top?.querySelector('[role="switch"]');
                    const note = top?.querySelector('.pt-fmt-cc');
                    const select = document.getElementById('sysprompt_select');
                    return {
                        title: top?.querySelector('.pt-list-row-title')?.textContent,
                        on: control?.getAttribute('aria-checked'),
                        power: getComputedStyle(document.getElementById('sysprompt_enabled_label')).display,
                        note: note ? getComputedStyle(note).display : null,
                        cc: document.getElementById('main_api').value === 'openai',
                        selectWidth: Math.round(select.getBoundingClientRect().width),
                        rowWidth: Math.round(select.parentElement.getBoundingClientRect().width),
                        content: Math.round(document.getElementById('sysprompt_content').getBoundingClientRect().height),
                    };
                });
                await page.screenshot({ path: `${OUT}/${layout}-sysprompt.png` });
                if (shown.title !== 'Use the system prompt' || shown.on !== String(before) || shown.power !== 'none') throw new Error(JSON.stringify(shown));
                if ((shown.note === 'flex') !== shown.cc) throw new Error(`the Chat Completion note: ${JSON.stringify(shown)}`);
                if (phone && shown.selectWidth < shown.rowWidth - 2) throw new Error(`the preset picker does not take its own line: ${JSON.stringify(shown)}`);
                if (shown.content < 160) throw new Error(`the prompt box is ${shown.content}px tall`);
                await page.locator('#AdvancedFormatting .pt-fmt-top[data-pt-sec="sysprompt"] [role="switch"]').click();
                await waitFor(page, 'the checkbox follows', want => document.getElementById('sysprompt_enabled').checked === want, !before);
                await back();

                await section('Reasoning');
                await waitFor(page, 'the Reasoning section', () => document.getElementById('AdvancedFormatting').dataset.ptView === 'reasoning');
                const reasoningDetails = await page.evaluate(() => {
                    const boxes = [...document.querySelectorAll('#AdvancedFormatting [data-pt-sec="reasoning"] details')];
                    return { count: boxes.length, allOpen: boxes.every(d => d.open) };
                });
                await page.screenshot({ path: `${OUT}/${layout}-reasoning.png` });
                if (reasoningDetails.count > 0 && !reasoningDetails.allOpen) throw new Error(`Reasoning details stayed collapsed: ${JSON.stringify(reasoningDetails)}`);
                await back();

                await section('Instruct template');
                await waitFor(page, 'the Instruct section', () => document.getElementById('AdvancedFormatting').dataset.ptView === 'instruct');
                const instruct = await page.evaluate(() => ({
                    on: document.querySelector('#AdvancedFormatting .pt-fmt-top[data-pt-sec="instruct"] [role="switch"]')?.getAttribute('aria-checked'),
                    box: document.getElementById('instruct_enabled').checked,
                }));
                if (instruct.on !== String(instruct.box)) throw new Error(JSON.stringify(instruct));
                const template = await page.evaluate(() => {
                    const bar = document.querySelector('.pt-tb--template-instruct');
                    const buttons = [...(bar?.querySelectorAll('button') ?? [])].filter(button => button.offsetParent);
                    return {
                        pills: buttons.map(button => button.textContent.trim()),
                        heights: buttons.map(button => Math.round(button.getBoundingClientRect().height)),
                        stIcons: [...document.querySelectorAll('#AdvancedFormatting [data-preset-manager-update="instruct"], #AdvancedFormatting [data-preset-manager-delete="instruct"]')].filter(el => el.offsetParent).length,
                    };
                });
                if (template.pills.join('|') !== 'Save|Save as|') throw new Error(`Instruct toolbar: ${JSON.stringify(template)}`);
                if (template.heights.some(height => height < 44)) throw new Error(`Instruct toolbar under 44px: ${template.heights}`);
                if (template.stIcons) throw new Error("SillyTavern's template icons still show");
                await page.locator('.pt-tb--template-instruct .pt-tb-more').click();
                await waitFor(page, 'the template menu', () => document.querySelectorAll('#pt-sheet .pt-menu-row-danger').length > 0);
                const menu = await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-menu-row')].map(node => node.querySelector('.pt-row-text > span')?.textContent ?? ''));
                await page.keyboard.press('Escape');
                await page.waitForTimeout(400);
                for (const want of ['Rename template', 'Import template', 'Export template', 'Restore default']) if (!menu.includes(want)) throw new Error(`template menu lacks ${want}: ${menu}`);
                if (menu.at(-1) !== 'Delete template') throw new Error(`Delete is not last: ${menu}`);
                await back();
            } finally {
                await page.evaluate(want => { const box = document.getElementById('sysprompt_enabled'); if (box.checked !== want) box.click(); }, before);
                await page.waitForTimeout(1500);
            }
            if (phone) {
                await back();
                await waitFor(page, 'back on AI', () => document.getElementById('pt-page')?.dataset.page === 'pt-ai');
            }
        });

        await step('Presets studio works across ALL APIs (Chat Completion, Text Completion, NovelAI) with unified cards and tabs', async () => {
            await page.evaluate(() => { const select = document.getElementById('main_api'); select.value = 'openai'; jQuery(select).trigger('change'); });
            if (phone) {
                await waitFor(page, 'a Prompts row', () => [...document.querySelectorAll('#pt-page .pt-list-row-title')].some(node => node.textContent === 'Prompts'));
                await page.evaluate(row, 'Prompts');
            } else {
                await page.locator('.pt-tab[data-tab="ai-config-button"]').click();
                await waitFor(page, 'Presets opened', () => document.documentElement.dataset.ptPage === 'ai-config-button');
                await page.waitForTimeout(300);
                await page.evaluate(() => document.getElementById('pt_ptab_prompts')?.click());
            }
            await waitFor(page, 'the prompt list shown', () => {
                if (document.documentElement.dataset.ptPage !== 'ai-config-button') return false;
                const manager = document.getElementById('completion_prompt_manager');
                const ours = document.getElementById('pt_ptab_prompts');
                return ours ? ours.getAttribute('aria-selected') === 'true' : !!manager?.getBoundingClientRect().height;
            }, null, 10000);
            await page.waitForTimeout(400);
            await page.screenshot({ path: `${OUT}/${layout}-prompts.png` });
            const pmStyle = await page.evaluate(() => {
                const item = document.querySelector('#completion_prompt_manager_list li.completion_prompt_manager_prompt');
                const tabs = [...document.querySelectorAll('#left-nav-panel .pt-ptabs > .pt-seg')].map(b => b.textContent.trim());
                return {
                    itemBg: item ? getComputedStyle(item).backgroundColor : null,
                    tabs,
                    tipsDisplay: getComputedStyle(document.getElementById('clickSlidersTips')).display,
                };
            });
            if (pmStyle.itemBg !== 'rgba(0, 0, 0, 0)') throw new Error(`the prompt list's rows are not flat rows on the page: ${JSON.stringify(pmStyle)}`);
            if (pmStyle.tipsDisplay !== 'none') throw new Error(`clickSlidersTips still visible: ${JSON.stringify(pmStyle)}`);
            if (pmStyle.tabs.length && pmStyle.tabs.join('|') !== 'Parameters|Prompts|Advanced') throw new Error(`Chat Completion tabs: ${JSON.stringify(pmStyle.tabs)}`);

            // A prompt that is off is fainter than one that is on, and can still be read (3:1).
            const faded = await page.evaluate(async () => {
                const rows = () => [...document.querySelectorAll('#completion_prompt_manager_list li.completion_prompt_manager_prompt')].filter(row => row.querySelector('.prompt-manager-toggle-action'));
                const isOff = row => row.classList.contains('completion_prompt_manager_prompt_disabled');
                const press = async id => {
                    const before = isOff(rows().find(row => row.dataset.pmIdentifier === id));
                    rows().find(row => row.dataset.pmIdentifier === id).querySelector('.prompt-manager-toggle-action').click();
                    for (let i = 0; i < 40; i++) {
                        await new Promise(done => setTimeout(done, 100));
                        const row = rows().find(one => one.dataset.pmIdentifier === id);
                        if (row && isOff(row) !== before) return;
                    }
                    throw new Error('the prompt did not switch');
                };
                const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
                const page = getComputedStyle(document.documentElement).getPropertyValue('--pt-bg').trim();
                const light = colour => {
                    paint.fillStyle = page;
                    paint.fillRect(0, 0, 1, 1);
                    paint.fillStyle = colour;
                    paint.fillRect(0, 0, 1, 1);
                    const [r, g, b] = [...paint.getImageData(0, 0, 1, 1).data].map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
                    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
                };
                const contrast = row => {
                    const [a, b] = [light(getComputedStyle(row.querySelector('.prompt-manager-inspect-action') ?? row.querySelector('.completion_prompt_manager_prompt_name')).color), light(page)].sort((x, y) => y - x);
                    return (a + 0.05) / (b + 0.05);
                };
                const id = rows()[0].dataset.pmIdentifier;
                const find = () => rows().find(row => row.dataset.pmIdentifier === id);
                const first = isOff(find()) ? 'off' : 'on';
                const out = { [first]: contrast(find()) };
                await press(id);
                out[first === 'on' ? 'off' : 'on'] = contrast(find());
                await press(id);
                return out;
            });
            if (!(faded.off >= 3) || !(faded.on > faded.off * 1.8)) throw new Error(`a prompt that is off does not stand apart, or cannot be read: ${JSON.stringify(faded)}`);

            // The prompt list's buttons are labelled, and the ⋯ names the rest.
            const bar = await page.evaluate(() => [...document.querySelectorAll('#completion_prompt_manager .pt-preset-act')].filter(b => b.offsetWidth).map(b => b.textContent.trim()));
            if (!bar.includes('Add to list') || !bar.includes('New prompt')) throw new Error(`the prompt list's buttons: ${JSON.stringify(bar)}`);

            // A prompt opens filled in from the first frame, and Back has the list there at once, no empty page.
            const prompt = await page.evaluate(async () => {
                const frame = () => new Promise(done => requestAnimationFrame(done));
                const popup = document.getElementById('completion_prompt_manager_popup');
                [...document.querySelectorAll('.prompt-manager-edit-action')].find(node => node.checkVisibility()).click();
                await frame();
                const opened = { shown: popup.checkVisibility(), height: popup.style.height, name: document.getElementById('completion_prompt_manager_popup_entry_form_name').value };
                await new Promise(done => setTimeout(done, 400));
                [...document.querySelectorAll('.pt-ab-back')].find(node => node.checkVisibility()).click();
                await frame();
                return { ...opened, left: popup.checkVisibility(), list: document.getElementById('completion_prompt_manager_list').checkVisibility() };
            });
            if (!prompt.shown || prompt.height || !prompt.name || prompt.left || !prompt.list) throw new Error(`a prompt does not open or close at once: ${JSON.stringify(prompt)}`);

            // Switch to Parameters tab and capture Chat Completion parameters card layout.
            await page.evaluate(() => document.getElementById('pt_ptab_params')?.click());
            await page.waitForTimeout(250);
            await page.screenshot({ path: `${OUT}/${layout}-presets-openai.png` });

            // Switch to Text Completion and verify Core | Advanced tabs + unified preset card.
            await page.evaluate(() => { const select = document.getElementById('main_api'); select.value = 'textgenerationwebui'; jQuery(select).trigger('change'); });
            await waitFor(page, 'Text Completion preset tabs', () => {
                const tabs = [...document.querySelectorAll('#left-nav-panel .pt-ptabs > .pt-seg')].map(b => b.textContent.trim());
                return tabs.join('|') === 'Core|Advanced';
            });
            await page.waitForTimeout(250);
            await page.screenshot({ path: `${OUT}/${layout}-presets-textgen.png` });

            // TauriTavern has no NovelAI.
            if (!await page.evaluate(() => !!document.querySelector('#main_api option[value="novel"]'))) return;
            // Switch to NovelAI and verify Core | Order & Bias tabs.
            await page.evaluate(() => { const select = document.getElementById('main_api'); select.value = 'novel'; jQuery(select).trigger('change'); });
            await waitFor(page, 'NovelAI preset tabs', () => {
                const tabs = [...document.querySelectorAll('#left-nav-panel .pt-ptabs > .pt-seg')].map(b => b.textContent.trim());
                return tabs.join('|') === 'Core|Order & Bias';
            });
            await page.waitForTimeout(250);
            await page.screenshot({ path: `${OUT}/${layout}-presets-novel.png` });
        });

        await step('Connection profiles apply and save cleanly when switched via Pocket Tavern picker', async () => {
            const profileName = `PT_Profile_Test_${layout}`;
            const result = await page.evaluate(async name => {
                const ctx = SillyTavern.getContext();
                const cm = ctx.extensionSettings?.connectionManager;
                const sel = document.getElementById('connection_profiles');
                if (!cm || !sel || !ctx.executeSlashCommandsWithOptions) return { skipped: true };

                // Switch to OpenAI Chat Completion, create a real profile via Connection Manager, switch away, then pick it via Pocket Tavern's pickFromSelect!
                const mainApi = document.getElementById('main_api');
                mainApi.value = 'openai';
                mainApi.dispatchEvent(new Event('change', { bubbles: true }));
                await new Promise(r => setTimeout(r, 200));

                await ctx.executeSlashCommandsWithOptions(`/profile-create ${name}`);
                await new Promise(r => setTimeout(r, 300));
                const created = cm.profiles.find(p => p.name === name);
                if (!created) return { error: 'profile was not created' };

                // Switch away to <None> and a different API, then pick our saved profile through pickFromSelect!
                sel.value = '';
                sel.dispatchEvent(new Event('change', { bubbles: true }));
                mainApi.value = 'textgenerationwebui';
                mainApi.dispatchEvent(new Event('change', { bubbles: true }));
                await new Promise(r => setTimeout(r, 200));

                const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                const base = link ? new URL('.', link.href).href : `${location.origin}/scripts/extensions/third-party/ST-Mobile-UI/`;
                const { pickFromSelect } = (await import(`${base}testing.js`)).choiceSheet;

                pickFromSelect(sel, created.id);
                // SillyTavern 1.20 counts a profile as chosen only after it has applied it and waited for the connection (about 5 s).
                for (let i = 0; i < 120 && (cm.selectedProfile !== created.id || document.getElementById('main_api')?.value !== 'openai'); i++) {
                    await new Promise(r => setTimeout(r, 100));
                }

                const applied = {
                    selectedProfile: cm.selectedProfile,
                    expectedId: created.id,
                    mainApiAfter: document.getElementById('main_api')?.value,
                };

                // Clean up test profile.
                cm.profiles = cm.profiles.filter(p => p.id !== created.id);
                cm.selectedProfile = '';
                sel.value = '';
                sel.dispatchEvent(new Event('change', { bubbles: true }));
                ctx.saveSettingsDebounced();
                return applied;
            }, profileName);
            if (result.error) throw new Error(result.error);
            if (!result.skipped && (result.selectedProfile !== result.expectedId || result.mainApiAfter !== 'openai')) {
                throw new Error(`Connection profile did not apply/save: ${JSON.stringify(result)}`);
            }
        });

        // The AI page with its Connection profile row is a phone page.
        if (layout === 'phone') await step('a connection profile that cannot be applied leaves the AI page naming the one in use', async () => {
            // One of the profile's settings fails after a moment, as one that waits for a server does.
            await page.evaluate(() => {
                const context = SillyTavern.getContext();
                const cm = context.extensionSettings.connectionManager;
                const command = context.SlashCommandParser.commands.model;
                window.__ptModelCallback = command.callback;
                command.callback = async () => { await new Promise(resolve => setTimeout(resolve, 1200)); throw new Error('test: no such model'); };
                cm.profiles.push({ id: 'pt-test-broken', name: 'PT_Broken_Profile', mode: 'cc', exclude: [], model: 'pt-no-such-model' });
                document.getElementById('connection_profiles').append(new Option('PT_Broken_Profile', 'pt-test-broken'));
                document.querySelector('.pt-tab[data-tab="chat"]').click();
            });
            try {
                await page.waitForTimeout(500);
                await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-ai"]').click());
                await page.locator('#pt-page .pt-list-row', { hasText: 'Connection profile' }).first().click();
                await page.locator('#pt-sheet button', { hasText: 'PT_Broken_Profile' }).first().click();
                await page.waitForTimeout(3000);
                const seen = await page.evaluate(() => ({
                    picker: document.getElementById('connection_profiles').selectedOptions[0]?.textContent.trim(),
                    row: [...document.querySelectorAll('#pt-page .pt-list-row')].find(item => /Connection profile/.test(item.textContent))?.textContent ?? '',
                }));
                if (!seen.row.includes(seen.picker)) throw new Error(`the page and the picker disagree: ${JSON.stringify(seen)}`);
            } finally {
                await page.evaluate(() => {
                    const context = SillyTavern.getContext();
                    const cm = context.extensionSettings.connectionManager;
                    const sel = document.getElementById('connection_profiles');
                    context.SlashCommandParser.commands.model.callback = window.__ptModelCallback;
                    cm.profiles = cm.profiles.filter(profile => profile.id !== 'pt-test-broken');
                    if (cm.selectedProfile === 'pt-test-broken') cm.selectedProfile = '';
                    sel.querySelector('option[value="pt-test-broken"]')?.remove();
                    sel.value = cm.selectedProfile ?? '';
                    context.saveSettingsDebounced();
                });
            }
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        if (api) await page.evaluate(value => { const select = document.getElementById('main_api'); if (select.value !== value) { select.value = value; jQuery(select).trigger('change'); } }, api).catch(() => {});
        await page.waitForTimeout(2000);
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
