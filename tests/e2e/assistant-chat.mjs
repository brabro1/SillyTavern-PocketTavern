// The assistant on the main screen, with the open chat and on the AI's pages (DESIGN.md → The assistant), with a stand-in for the AI: what it is told,
// the Author's Note as a card, what it never does to the chat, settings of the page it came from, its switches. It puts back every
// setting it changes. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/assistant-chat.mjs   (ENGINE=webkit for Safari)
import * as playwright from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/assistant-chat';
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
        console.log(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n').slice(0, 4).join(' ').slice(0, 600)}`);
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
    let replies = [];
    let hold = null;
    await page.route('**/api/backends/chat-completions/generate', async route => {
        sent.push(JSON.parse(route.request().postData() || '{}').messages?.map(message => message.content).join('\n') ?? '');
        const next = replies.shift() ?? 'Nothing to change.';
        const reply = typeof next === 'function' ? next(sent.at(-1)) : next;
        await hold;
        await route.fulfill({ json: { choices: [{ message: { content: reply } }] } }).catch(() => {});
    });
    console.log(`${layout}:`);

    const waitFor = (label, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 }).catch(async () => {
        throw new Error(`${label}: ${await page.evaluate(() => JSON.stringify([document.documentElement.dataset.ptPage, document.querySelector('.pt-ab-title')?.textContent, document.querySelector('#pt-sheet')?.textContent.slice(0, 80), document.querySelector('#pt-page')?.textContent.slice(-300)]))}`);
    });
    const at = id => waitFor(id, id => document.documentElement.dataset.ptPage === id, id);
    const row = (text, within = '#pt-page') => page.locator(`${within} .pt-list-row`, { has: page.locator('.pt-list-row-title', { hasText: new RegExp(`^${text}$`) }) }).first();
    const card = name => page.locator('#pt-page .pt-assist-card').filter({ has: page.locator('.pt-assist-name', { hasText: new RegExp(`^${name}$`) }) }).last();
    const press = (name, text) => card(name).locator('button', { hasText: new RegExp(`^${text}$`) }).click();
    const top = text => waitFor(`"${text}" at the top`, text => document.querySelector('#pt-page .pt-assist-book')?.textContent === text, text);
    const idle = () => waitFor('the answer', () => !document.querySelector('#pt-page .pt-assist-wait'));
    const shot = name => page.screenshot({ path: `${OUT}/${ENGINE === 'webkit' ? 'webkit-' : ''}${layout}-${name}.png` });
    const field = page.locator('#pt-page .pt-assist-write textarea');
    const say = async (words, ...answers) => {
        replies = answers;
        await field.fill(words);
        await page.locator('#pt-page .pt-assist-send [aria-label="Send"]').click();
        await idle();
    };
    const note = () => page.evaluate(() => { const m = SillyTavern.getContext().chatMetadata; return [m.note_prompt ?? '', Number(m.note_interval)]; });
    const noteIs = (text, every) => waitFor(`the note "${text}"`, ([text, every]) => { const m = SillyTavern.getContext().chatMetadata; return (m.note_prompt ?? '') === text && (every === null || Number(m.note_interval) === every); }, [text, every ?? null]);
    const setNote = (text, every) => page.evaluate(([text, every]) => {
        jQuery('#extension_floating_prompt').val(text).trigger('input');
        jQuery('#extension_floating_interval').val(every).trigger('input');
    }, [text, every]);
    const closeAll = () => page.evaluate(async () => {
        document.querySelector('#pt-sheet .pt-overlay-close')?.click();
        const url = new URL('testing.js', [...document.querySelectorAll('link[href*="dist/style.css"]')].at(-1).href).href;
        (await import(url)).pages.closePages();
    });
    /** The + menu of the chat; the row, or null when it is not there. */
    const plus = async () => {
        await closeAll();
        await page.waitForTimeout(500);
        await page.locator('.pt-plus-btn').first().click();
        await page.locator('#pt-sheet .pt-list-row').first().waitFor();
        await page.waitForTimeout(400);
        return row('Ask the assistant', '#pt-sheet');
    };
    const openChatTalk = async () => {
        await (await plus()).click();
        await at('pt-assistant');
        await field.waitFor();
    };
    const openPage = id => page.evaluate(async id => {
        const url = new URL('testing.js', [...document.querySelectorAll('link[href*="dist/style.css"]')].at(-1).href).href;
        (await import(url)).pages.openPage(id);
    }, id);
    const robot = page.locator('.pt-ab-main .pt-ab-assist');
    const rail = page.locator('.pt-tab-assist');
    const messages = () => page.evaluate(() => JSON.stringify(SillyTavern.getContext().chat.map(message => [message.mes, message.swipes?.length])));
    let api = null;
    let kept = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext?.().characters.length, null, { timeout: 90000 });
        await page.waitForTimeout(4000);
        kept = await page.evaluate(() => {
            document.querySelector('#pt-sheet .pt-overlay-close')?.click();
            const c = SillyTavern.getContext();
            const mine = c.extensionSettings.mobileUI;
            const was = { create: mine.create === undefined ? null : structuredClone(mine.create), chara: structuredClone(c.extensionSettings.note?.chara ?? null) };
            mine.create = {};
            localStorage.removeItem('pt_talks');
            return was;
        });
        api = await page.evaluate(() => {
            const select = document.getElementById('main_api');
            const was = select.value;
            select.value = 'openai';
            jQuery(select).trigger('change');
            return was;
        });
        await page.waitForFunction(() => SillyTavern.getContext().mainApi === 'openai');
        await page.evaluate(async () => {
            const script = await import('/script.js');
            script.setOnlineStatus('PT test model');
            const c = SillyTavern.getContext();
            await c.selectCharacterById(String(c.characters.findIndex(one => one.name === 'Seraphina')));
            await new Promise(done => setTimeout(done, 800));
            const { avatar } = c.characters.find(one => one.name === 'Seraphina');
            const chats = async () => Object.values(await (await fetch('/api/characters/chats', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ avatar_url: avatar, simple: true }) })).json()).map(chat => chat.file_name);
            window.__ptBefore = { avatar, open: c.getCurrentChatId(), there: await chats(), chats };
            await script.doNewChat();
        });
        await page.waitForTimeout(1200);
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            await c.executeSlashCommandsWithOptions('/send PT I knock on the red door. | /sendas name="Seraphina" PT You step in and you feel afraid of the lamp.');
        });
        await setNote('PT old rule', 1);
        await page.waitForTimeout(600);
        const chatId = await page.evaluate(() => SillyTavern.getContext().getCurrentChatId());
        const before = await messages();

        await step('the + menu opens it about the open chat, and asks nothing by itself', async () => {
            const entry = await plus();
            await entry.waitFor();
            await shot('plus');
            await entry.click();
            await at('pt-assistant');
            await top('Seraphina');
            await page.locator('.pt-assist-starts button', { hasText: 'It speaks for me' }).waitFor();
            const chips = await page.locator('#pt-page .pt-assist-chips').textContent();
            if (/Read the c/.test(chips)) throw new Error(`chips: ${chips}`);
            if (await page.evaluate(() => { const body = document.querySelector('#pt-page .pt-page-body'); return body.scrollWidth - body.clientWidth; }) > 0) throw new Error('too wide');
            if (sent.length) throw new Error('it asked by itself');
            await shot('start');
        });

        await step('it reads the messages, the character, the note and how the AI is set up; the note comes as a card', async () => {
            replies = ['In "you feel afraid" it plays you.\n<op type="note">\nPT old rule\nWrite only what [CHAR] does.\n</op>'];
            await page.locator('.pt-assist-starts button', { hasText: 'It speaks for me' }).click();
            await idle();
            const asked = sent.at(-1);
            for (const part of [/<character name="Seraphina">\n.{40}/s, /PT I knock on the red door/, /you feel afraid of the lamp/, /<note>\nPT old rule/, /Response length: \d+/, /<persona name=/]) if (!part.test(asked)) throw new Error(`not told: ${part}`);
            if (/api_key|secret_key|Bearer/i.test(asked)) throw new Error('a key');
            await card("Author's Note").locator('ins', { hasText: 'Write only what Seraphina does' }).waitFor();
            if ((await note())[0] !== 'PT old rule') throw new Error('it changed by itself');
            await shot('note');
        });

        await step('Accept writes the note in SillyTavern, Undo puts it back', async () => {
            await press("Author's Note", 'Accept');
            await noteIs('PT old rule\nWrite only what {{char}} does.', 1);
            if (await page.evaluate(() => document.querySelector('#extension_floating_prompt').value) !== 'PT old rule\nWrite only what {{char}} does.') throw new Error("SillyTavern's field does not have it");
            await press("Author's Note", 'Undo');
            await noteIs('PT old rule', 1);
        });

        await step('Undo leaves a note alone that you changed since', async () => {
            await press("Author's Note", 'Accept');
            await card("Author's Note").locator('button', { hasText: 'Undo' }).waitFor();
            await setNote('PT mine now', 1);
            await press("Author's Note", 'Undo');
            await page.locator('.toast', { hasText: 'You changed it since' }).first().waitFor();
            if ((await note())[0] !== 'PT mine now') throw new Error((await note())[0]);
        });

        await step('a note that was turned off is turned on with it, and off again', async () => {
            await setNote('', 0);
            await say('Shorter please', '<op type="note">PT two paragraphs at most.</op>');
            await press("Author's Note", 'Accept');
            await noteIs('PT two paragraphs at most.', 1);
            await press("Author's Note", 'Undo');
            await noteIs('', 0);
        });

        await step("when the character's own note stands in for it, the card says so and cannot be accepted", async () => {
            await page.evaluate(() => {
                const c = SillyTavern.getContext();
                const file = c.characters[c.characterId].avatar.replace(/\.[^.]+$/, '');
                c.extensionSettings.note.chara = [{ name: file, prompt: 'PT own', useChara: true, position: 0 }];
            });
            await say('Shorter please', '<op type="note">PT short.</op>');
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.note.chara = []; });
            if (!/has a note of its own/.test(await card("Author's Note").textContent())) throw new Error('not said');
            if (await card("Author's Note").locator('button', { hasText: 'Accept' }).count()) throw new Error('it can be accepted');
            if (!/It is not sent/.test(sent.at(-1))) throw new Error('the AI was not told');
        });

        await step('it opens the character that causes it, your words come along, and Back returns', async () => {
            await say('Is she too timid?', 'Her card says so.\n<op type="open" kind="character"><name>Seraphina</name></op>');
            await press('Seraphina', 'Go on there');
            await waitFor('her talk', () => document.querySelector('#pt-page .pt-list-row-title')?.textContent === 'Go through it part by part');
            if (await field.inputValue() !== 'Is she too timid?') throw new Error('the words did not come along');
        });

        await step('nothing of all this changed or sent a message', async () => {
            if (await messages() !== before) throw new Error('the chat changed');
        });

        await step('each chat has its own talk; it goes along when another is opened', async () => {
            await openChatTalk();
            const turns = await page.locator('#pt-page .pt-assist-me').count();
            if (!turns) throw new Error('the talk is gone');
            await page.evaluate(async () => { await (await import('/script.js')).doNewChat(); });
            await page.waitForTimeout(1500);
            if (phone) await openChatTalk();
            await waitFor('an empty talk', () => document.querySelector('#pt-page .pt-assist-start') && !document.querySelector('#pt-page .pt-assist-me'));
            await page.evaluate(async id => { await SillyTavern.getContext().openCharacterChat(id); }, chatId);
            await page.waitForTimeout(1200);
            if (phone) await openChatTalk();
            await waitFor('the first talk', turns => document.querySelectorAll('#pt-page .pt-assist-me').length === turns, turns);
        });

        await step("the robot on SillyTavern's Presets page opens it with that page's settings, and Back returns", async () => {
            await closeAll();
            await openPage('ai-config-button');
            await at('ai-config-button');
            await robot.waitFor();
            await page.waitForTimeout(500);
            await shot('robot');
            await robot.click();
            await at('pt-assistant');
            await page.locator('.pt-assist-starts button', { hasText: 'Explain this page' }).waitFor();
            await shot('replies');
            const was = await page.evaluate(() => Number(document.querySelector('#temp_openai').value));
            const next = was === 0.8 ? 0.9 : 0.8;
            await say('Too wild', asked => `Temperature decides that.\n<op type="set" id="${asked.match(/\[(s\d+)\] Temperature[^\n]*Now: /)?.[1]}">${next}</op>`);
            const asked = sent.at(-1);
            if (!/PT test model|API: /.test(asked) || !/The page they came from/.test(asked)) throw new Error(asked.slice(-1500));
            const temperature = page.locator('#pt-page .pt-assist-card').last();
            await temperature.locator('button', { hasText: 'Accept' }).click();
            await waitFor('the temperature', next => Number(document.querySelector('#temp_openai').value) === next, next);
            await shot('setting');
            await temperature.locator('button', { hasText: 'Undo' }).click();
            await waitFor('the temperature back', was => Number(document.querySelector('#temp_openai').value) === was, was);
            await page.goBack();
            await at('ai-config-button');
        });

        await step('it is on API and Formatting too; on API it can only show, and it is told no address or key', async () => {
            await openPage('advanced-formatting-button');
            await at('advanced-formatting-button');
            await robot.waitFor();
            await page.evaluate(() => { for (const input of document.querySelectorAll('#rm_api_block input[type="text"], #rm_api_block input[type="password"]')) input.value = 'PTSECRET'; });
            await openPage('sys-settings-button');
            await at('sys-settings-button');
            await robot.click();
            await at('pt-assistant');
            await say('Explain it', 'Here you choose the AI.');
            if (/PTSECRET/.test(sent.at(-1))) throw new Error('what is in a field was sent');
            if (!/Only they can change these/.test(sent.at(-1))) throw new Error('the page was not told');
        });

        await step('its first page leads to both', async () => {
            await page.locator('#pt-page [aria-label="First page"]').click();
            await row('This chat').waitFor();
            await shot('first-page');
            await row('How the AI answers').click();
            await top('How the AI answers');
            if (await page.locator('.pt-assist-starts button', { hasText: 'Explain this page' }).count()) throw new Error('no page to explain here');
            await page.goBack();
            await row('This chat').click();
            await top('Seraphina');
        });

        await step('its button on the main screen opens its first page', async () => {
            await closeAll();
            await page.waitForTimeout(500);
            const asked = sent.length;
            if (phone) {
                if (await robot.isVisible()) throw new Error('the robot is in the header of a chat');
                await openPage('pt-chats');
                await robot.click();
                await at('pt-assistant');
                await row('Lorebook').waitFor();
                await shot('main');
                await waitFor('its entry for Back', () => history.state?.pt > 0);
                await page.goBack();
                await at('pt-chats');
                await robot.waitFor();
            } else {
                await rail.click();
                await at('pt-assistant');
                await row('Lorebook').waitFor();
                const lit = await page.evaluate(() => [...document.querySelectorAll('.pt-tab-on, .pt-tab[aria-current]')].map(tab => tab.className.includes('pt-tab-assist')).join());
                if (lit !== 'true') throw new Error(`lit on the rail: ${lit}`);
                const low = await page.evaluate(() => {
                    const bar = document.getElementById('pt-tabbar');
                    return bar.scrollHeight <= bar.clientHeight + 2 && bar.getBoundingClientRect().bottom - document.querySelector('.pt-tab-assist').getBoundingClientRect().bottom < 24;
                });
                if (!low) throw new Error('not at the foot of the rail');
                await shot('main');
                await rail.click();
                await waitFor('closed', () => !document.documentElement.dataset.ptPage && !document.querySelector('.pt-tab-assist.pt-tab-on'));
            }
            if (sent.length !== asked) throw new Error('it asked by itself');
        });

        await step('Back from a talk opened in a chat returns to the chat', async () => {
            await openChatTalk();
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor('the chat', () => !document.documentElement.dataset.ptPage && SillyTavern.getContext().chat.length);
            await openChatTalk();
            await waitFor('its entry for Back', () => history.state?.pt > 0);
            await page.goBack();
            await waitFor('the chat, with the browser', () => !document.documentElement.dataset.ptPage && SillyTavern.getContext().chat.length);
        });

        if (phone) await step('its row on the AI page is about how the AI answers', async () => {
            await openPage('pt-ai');
            await row('Ask the assistant').click();
            await top('How the AI answers');
            await waitFor('its entry for Back', () => history.state?.pt > 1);
            await page.goBack();
            await at('pt-ai');
        });

        await step('turned off, it leaves the main screen at once', async () => {
            const gone = async () => {
                if (phone) { await openPage('pt-chats'); await at('pt-chats'); await page.waitForTimeout(400); }
                return !(await (phone ? robot : rail).isVisible());
            };
            if (await gone()) throw new Error('it was not there');
            await openPage('pt-create-settings');
            const main = page.locator('#pt-page .pt-switch-row, #pt-page .pt-list-row, #pt-page label').filter({ hasText: 'On the main screen' }).first();
            await main.click();
            await waitFor('the setting', () => SillyTavern.getContext().extensionSettings.mobileUI.create?.main === false);
            await page.waitForTimeout(400);
            if (!await gone()) throw new Error('still on the main screen');
            await openPage('pt-create-settings');
            await main.click();
            await waitFor('the setting back', () => SillyTavern.getContext().extensionSettings.mobileUI.create?.main !== false);
            if (await gone()) throw new Error('it did not come back');
        });

        await step('each place can be turned off', async () => {
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.create = { chats: false, ai: false }; });
            const entry = await plus();
            if (await entry.count()) throw new Error('still in the + menu');
            await closeAll();
            await page.waitForTimeout(400);
            await openPage('ai-config-button');
            await at('ai-config-button');
            await page.waitForTimeout(400);
            if (await robot.isVisible()) throw new Error('the robot is still there');
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        // Back to the chat that was open, and this test's own chats away: the next test finds the character as they were.
        await page.evaluate(async () => {
            const { avatar, open, there, chats } = window.__ptBefore ?? {};
            const c = SillyTavern.getContext();
            if (!open) return;
            await c.selectCharacterById(String(c.characters.findIndex(one => one.avatar === avatar)));
            await new Promise(done => setTimeout(done, 800));
            await c.openCharacterChat(open);
            for (const chatfile of (await chats()).filter(name => !there.includes(name) && name !== `${open}.jsonl`)) await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile, avatar_url: avatar }) });
        }).catch(error => console.log(`  could not tidy up: ${error.message.split('\n')[0]}`));
        await page.evaluate(async ({ api, kept }) => {
            const c = SillyTavern.getContext();
            if (api) { const select = document.getElementById('main_api'); select.value = api; jQuery(select).trigger('change'); }
            if (kept) {
                if (kept.create === null) delete c.extensionSettings.mobileUI.create;
                else c.extensionSettings.mobileUI.create = kept.create;
                if (c.extensionSettings.note && kept.chara) c.extensionSettings.note.chara = kept.chara;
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
