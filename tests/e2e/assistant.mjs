// The assistant in a lorebook (DESIGN.md → The assistant), with a stand-in for the AI: cards to accept, refuse, edit and
// take back, reading more entries, only talking, stopping, no answer, an answer cut short, and that nothing is asked by itself.
// It makes its own lorebook and deletes it. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/assistant.mjs   (ENGINE=webkit for Safari)
import * as playwright from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/assistant';
const BOOK = 'PT assistant test';
const NEXT = 'PT assistant renamed';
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

const LONG = 'The bell rings when someone who drowned comes home. '.repeat(8).trim();
const PROPOSAL = `<think>Hidden thoughts.</think>The harbor has no **ruler** yet, and two entries can say more.

<op type="new">
<title>The Salt Court</title>
<keys>salt court, judges</keys>
<content>
Nine judges who sit with their feet in seawater. [CHAR] fears them.
</content>
<folder>Places</folder>
<settings>order=120</settings>
</op>
<op type="change" id="e1">
<keys>ansel, bell keeper</keys>
<content>Keeps the Tide Bell. Sixty, one blue eye.</content>
</op>
<op type="change" id="e0"><content>It rings.</content></op>
<op type="delete" id="e3"></op>
<op type="change" id="e77"><title>Nobody</title></op>`;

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
        const reply = typeof replies[0] === 'number' ? replies[0] : replies.shift() ?? 'Nothing to change.';
        await hold;
        if (typeof reply === 'number') return route.fulfill({ status: reply, json: { error: { message: 'no' } } }).catch(() => {});
        await route.fulfill({ json: { choices: [{ message: { content: reply } }] } }).catch(() => {});
    });
    console.log(`${layout}:`);

    const waitFor = (label, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 }).catch(async () => {
        throw new Error(`${label}: ${await page.evaluate(() => JSON.stringify([document.documentElement.dataset.ptPage, document.querySelector('.pt-ab-title')?.textContent, document.querySelector('#pt-sheet')?.textContent.slice(0, 80)]))}`);
    });
    const at = (id, title) => waitFor(`${id} ${title ?? ''}`, ([id, title]) => document.documentElement.dataset.ptPage === id && (!title || document.querySelector('.pt-ab-title')?.textContent === title), [id, title]);
    const back = () => page.locator('#pt-appbar .pt-ab-back').click();
    /** The entries as the server has them, by name. */
    const file = (name = BOOK) => page.evaluate(async name => {
        const data = await (await fetch('/api/worldinfo/get', { method: 'POST', headers: SillyTavern.getContext().getRequestHeaders(), body: JSON.stringify({ name }) })).json();
        return Object.fromEntries(Object.values(data.entries ?? {}).map(entry => [entry.comment || entry.key[0] || String(entry.uid), entry]));
    }, name);
    const filed = async (label, test, name = BOOK) => {
        let last;
        for (let i = 0; i < 30; i++) {
            last = await file(name);
            if (test(last)) return last;
            await page.waitForTimeout(150);
        }
        throw new Error(`${label}, in the file: ${JSON.stringify(last).slice(0, 400)}`);
    };
    const sheetRow = text => page.locator('#pt-sheet .pt-list-row, #pt-sheet .pt-menu-row', { hasText: text }).first().click();
    const sheetGone = () => waitFor('the sheet to close', () => !document.getElementById('pt-sheet'));
    const tab = name => page.evaluate(name => document.querySelector(`.pt-tab[data-tab="${name}"]`).click(), name);
    /** The Lorebooks page: its tab goes back to the lorebook that was open, a second press to the list. */
    const openBooks = async () => {
        await tab('pt-settings');
        await at('pt-settings');
        await tab('pt-lorebooks');
        await page.waitForTimeout(300);
        if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-lorebooks') await tab('pt-lorebooks');
        await at('pt-lorebooks');
    };
    const openBook = async (name = BOOK) => {
        if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-lorebooks') await openBooks();
        await page.locator('#pt-page .pt-list-row', { hasText: name }).first().click();
        await at('pt-lorebook', name);
    };
    const wide = () => page.evaluate(() => { const body = document.querySelector('#pt-page .pt-page-body'); return body.scrollWidth - body.clientWidth; });
    const card = name => page.locator('#pt-page .pt-assist-card').filter({ has: page.locator('.pt-assist-name', { hasText: new RegExp(`^${name}$`) }) }).last();
    const press = (name, text) => card(name).locator('button', { hasText: new RegExp(`^${text}$`) }).click();
    const state = (name, want) => waitFor(`${name} ${want}`, ([name, want]) => [...document.querySelectorAll('#pt-page .pt-assist-card')].findLast(card => card.querySelector('.pt-assist-name').textContent === name)?.dataset.state === want, [name, want]);
    const idle = () => waitFor('the answer', () => !document.querySelector('#pt-page .pt-assist-wait'));
    const say = async (words, ...answers) => {
        replies = answers;
        await page.locator('#pt-page .pt-assist-write textarea').fill(words);
        await page.locator('#pt-page .pt-assist-send [aria-label="Send"]').click();
        if (!hold) await idle();
    };
    const openAssistant = async () => {
        await page.locator('#pt-page [aria-label="Assistant"]').first().click();
        await at('pt-assistant', 'Assistant');
    };
    const connect = () => page.evaluate(async () => {
        const select = document.getElementById('main_api');
        select.value = 'openai';
        jQuery(select).trigger('change');
        await new Promise(resolve => setTimeout(resolve, 800));
        // A new SillyTavern gives the AI 4095 tokens, too few for what it looks up here.
        SillyTavern.getContext().chatCompletionSettings.openai_max_context = 32768;
        (await import('/script.js')).setOnlineStatus('Connected');
    });
    const ready = async () => {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(3500);
        await page.evaluate(() => { document.querySelector('#pt-sheet .pt-overlay-close')?.click(); document.querySelector('.pt-tabs-btn')?.click(); });
        await connect();
    };
    let api = null;
    let room = null;

    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => globalThis.SillyTavern?.getContext?.().characters?.length, null, { timeout: 60000 });
        await page.waitForTimeout(1500);
        api = await page.evaluate(() => document.getElementById('main_api').value);
        room = await page.evaluate(() => SillyTavern.getContext().chatCompletionSettings.openai_max_context);
        await ready();
        await page.evaluate(async ([book, long]) => {
            const wi = await import('/scripts/world-info.js');
            SillyTavern.getContext().extensionSettings.mobileUI.lore = {};
            SillyTavern.getContext().extensionSettings.mobileUI.create = {};
            localStorage.removeItem('pt_talks');
            await wi.deleteWorldInfo(book).catch(() => {});
            await wi.createNewWorldInfo(book);
            const data = { entries: {} };
            [
                { comment: 'Tide Bell', content: long, key: ['bell', 'tide'] },
                { comment: 'Ansel', content: 'Keeps the bell. {{user}} knows him.', key: ['ansel'] },
                { comment: 'House style', content: 'Past tense.', constant: true },
                { comment: 'Old fire', content: 'It burned.', key: ['fire'], disable: true },
            ].forEach((fields, index) => Object.assign(wi.createWorldInfoEntry(book, data), { displayIndex: index, addMemo: true }, fields));
            await wi.saveWorldInfo(book, data, true);
            await wi.updateWorldInfoList();
        }, [BOOK, LONG]);

        await step('the assistant opens from the lorebook, and asks nothing until something is sent', async () => {
            await openBook();
            await openAssistant();
            if (!await page.locator('.pt-assist-start').isVisible()) throw new Error('no start');
            await page.waitForTimeout(600);
            if (sent.length) throw new Error('it asked by itself');
            await page.screenshot({ path: `${OUT}/${layout}-start.png` });
            if (await wide() > 0) throw new Error('the page is wider than its place');
        });

        await step('an answer becomes words and cards; the lorebook is as it was', async () => {
            const was = JSON.stringify(await file());
            await say('What is missing?', PROPOSAL);
            const words = await page.locator('.pt-assist-words').first().textContent();
            if (!words.startsWith('The harbor has no ruler yet') || /<op|Hidden/.test(await page.locator('.pt-assist-list').textContent())) throw new Error(words);
            if (await page.locator('.pt-assist-card').count() !== 5) throw new Error('cards');
            if (!/bell keeper/.test(await card('Ansel').locator('ins').allTextContents().then(all => all.join('|')))) throw new Error('the new keyword is not marked');
            if (!await card('Tide Bell').locator('.pt-lore-warn').count()) throw new Error('a heavy cut is not marked');
            await state('Nobody', 'wrong');
            if (await card('Nobody').locator('.pt-button').count()) throw new Error('a change without its entry can be accepted');
            if (JSON.stringify(await file()) !== was) throw new Error('something was changed already');
            if (!sent[0].includes('Keeps the bell. [USER] knows him.') || !sent[0].includes('What is missing?')) throw new Error(sent[0].slice(0, 300));
            await page.screenshot({ path: `${OUT}/${layout}-cards.png` });
            if (await wide() > 0) throw new Error('the page is wider than its place');
        });

        await step('Accept all takes the safe ones only, and they reach the file', async () => {
            await page.locator('.pt-assist-all .pt-button', { hasText: 'Accept all 2' }).click();
            const data = await filed('both', all => all['The Salt Court'] && all.Ansel.key.length === 2);
            const made = data['The Salt Court'];
            if (made.content.trim() !== 'Nine judges who sit with their feet in seawater. {{char}} fears them.' && !made.content.includes('fears them')) throw new Error(made.content);
            if (made.order !== 120 || made.key.join() !== 'salt court,judges') throw new Error(JSON.stringify(made).slice(0, 300));
            if (data.Ansel.content !== 'Keeps the Tide Bell. Sixty, one blue eye.') throw new Error(data.Ansel.content);
            if (data['Tide Bell'].content !== LONG || !data['Old fire']) throw new Error('it took a heavy one too');
            await state('The Salt Court', 'taken');
        });

        await step('Undo brings a text back, and never throws your own later work away', async () => {
            await press('Ansel', 'Undo');
            await filed('undone', all => all.Ansel.content === 'Keeps the bell. {{user}} knows him.' && all.Ansel.key.join() === 'ansel');
            await press('Ansel', 'Accept');
            await filed('again', all => all.Ansel.key.length === 2);
            await press('Ansel', 'Open it');
            await at('pt-lore-entry', 'Ansel');
            await page.locator('#pt-page .pt-lore-text textarea, #pt-page textarea').first().fill('My own words.');
            await filed('mine', all => all.Ansel.content === 'My own words.');
            await back();
            await at('pt-assistant');
            await press('Ansel', 'Undo');
            await page.waitForTimeout(500);
            if ((await file()).Ansel.content !== 'My own words.') throw new Error('it was thrown away');
            await state('Ansel', 'taken');
        });

        await step('a deletion asks by itself, and comes back whole with Undo', async () => {
            await press('Old fire', 'Delete entry');
            await filed('gone', all => !all['Old fire']);
            await press('Old fire', 'Undo');
            await filed('back', all => all['Old fire']?.content === 'It burned.' && all['Old fire'].disable === true);
        });

        await step('No refuses, and the next question says so', async () => {
            await press('Tide Bell', 'No');
            await state('Tide Bell', 'refused');
            await say('And now?', 'It is fine as it is.');
            const last = sent.at(-1);
            if (!/Refused: [^.]*Tide Bell/.test(last) || !/Accepted: [^.]*Salt Court/.test(last)) throw new Error(last.slice(-600));
        });

        await step('Edit changes the proposal before it is accepted', async () => {
            await say('One more', '<op type="new"><title>Ice market</title><keys>ice</keys><content>Stalls on the ice.</content></op>');
            await press('Ice market', 'Edit');
            const form = page.locator('.pt-assist-edit');
            await form.locator('input').first().fill('Winter market');
            await form.locator('input').nth(1).fill('ice market, winter');
            await form.locator('textarea').fill('Stalls open when the canals freeze.');
            await page.screenshot({ path: `${OUT}/${layout}-edit.png` });
            await form.locator('button', { hasText: 'Done' }).click();
            await press('Winter market', 'Accept');
            await filed('the edited one', all => all['Winter market']?.key.join() === 'ice market,winter' && all['Winter market'].content === 'Stalls open when the canals freeze.');
        });

        await step('it can ask to read more, and says what it read', async () => {
            await page.evaluate(async book => {
                const wi = await import('/scripts/world-info.js');
                const data = await wi.loadWorldInfo(book);
                for (let i = 0; i < 30; i++) Object.assign(wi.createWorldInfoEntry(book, data), { comment: `Place ${i}`, key: [`place ${i}`], addMemo: true, content: `Begin ${i}. ${'A quiet street with a name people forget. '.repeat(30)}End ${i}.` });
                await wi.saveWorldInfo(book, data, true);
                SillyTavern.getContext().extensionSettings.mobileUI.create.reads = '4000';
            }, BOOK);
            await page.waitForTimeout(600);
            const before = sent.length;
            const uid = (await file())['Place 20'].uid;
            await say('Something about far streets', `<op type="read" ids="e${uid}"></op>`, 'I read it.');
            if (sent.length - before !== 2) throw new Error(`asked ${sent.length - before} times`);
            if (sent.at(-2).includes('End 20.') || !sent.at(-1).includes('End 20.')) throw new Error('the entry was not read the second time');
            await page.locator('.pt-assist-read').last().click();
            await waitFor('what it read', () => /Place 20/.test(document.getElementById('pt-sheet')?.textContent ?? ''));
            await page.waitForTimeout(350);
            await page.screenshot({ path: `${OUT}/${layout}-read.png` });
            await page.keyboard.press('Escape');
            await sheetGone();
        });

        await step('Only talk brings no cards', async () => {
            await page.locator('.pt-assist-chips .pt-tag', { hasText: 'Only talk' }).locator('.pt-tag-main').click();
            const cards = await page.locator('.pt-assist-card').count();
            await say('Is it any good?', 'Yes, the bell is.');
            if (await page.locator('.pt-assist-card').count() !== cards) throw new Error('cards');
            if (sent.at(-1).includes('<op type="new">')) throw new Error('it was told how to propose');
            await page.locator('.pt-assist-chips .pt-tag', { hasText: 'Only talk' }).locator('.pt-tag-main').click();
        });

        await step('Stop ends it, no answer says so, and Try again asks for the same', async () => {
            let free;
            hold = new Promise(resolve => { free = resolve; });
            await say('Wait for it', 'Too late.');
            await waitFor('writing', () => document.querySelector('.pt-assist-wait'));
            await page.locator('.pt-assist-send [aria-label="Stop"]').click();
            hold = null;
            free();
            await idle();
            if (/Too late/.test(await page.locator('.pt-assist-list').textContent())) throw new Error('the stopped answer came');
            replies = [500];
            await page.locator('.pt-assist-mend .pt-button', { hasText: 'Try again' }).click();
            await waitFor('the failure', () => document.querySelector('.pt-assist-mend .pt-lore-warn'));
            await page.screenshot({ path: `${OUT}/${layout}-failed.png` });
            const hidden = await page.evaluate(() => document.querySelector('.pt-assist-mend .pt-button').getBoundingClientRect().bottom - document.querySelector('.pt-assist-bar').getBoundingClientRect().top);
            if (hidden > 0) throw new Error(`Try again is ${hidden}px under the field`);
            replies = ['Here I am.'];
            await page.locator('.pt-assist-mend .pt-button', { hasText: 'Try again' }).click();
            await waitFor('the answer', () => /Here I am/.test(document.querySelector('.pt-assist-list').textContent));
            if (!sent.at(-1).includes('Wait for it')) throw new Error('another question');
        });

        await step('an answer cut short keeps what came, and can go on', async () => {
            await say('Two more', '<op type="new"><title>Whole</title><keys>whole</keys><content>Whole.</content></op>\n<op type="new"><title>Half</title><content>It ends in the mid');
            await card('Whole').waitFor();
            if (await card('Half').count()) throw new Error('half an entry can be accepted');
            replies = ['<op type="new"><title>Half</title><keys>half</keys><content>Now whole.</content></op>'];
            await page.locator('.pt-assist-mend .pt-button', { hasText: 'Go on' }).click();
            await card('Half').waitFor();
        });

        await step(phone ? 'Enter is a new line on a phone' : 'Enter sends, Shift and Enter is a new line', async () => {
            const field = page.locator('#pt-page .pt-assist-write textarea');
            const before = sent.length;
            await field.fill('one');
            await field.press(phone ? 'Enter' : 'Shift+Enter');
            await page.keyboard.type('two');
            if (await field.inputValue() !== 'one\ntwo' || sent.length !== before) throw new Error(await field.inputValue());
            if (!phone) {
                await field.press('Enter');
                await waitFor('sent', () => !document.querySelector('#pt-page .pt-assist-write textarea').value);
                await idle();
            } else await field.fill('');
        });

        await step('an entry and picked entries can be asked about', async () => {
            await back();
            await at('pt-lorebook', BOOK);
            await page.locator('#pt-page [aria-label="Select entries"]').click();
            for (const name of ['Ansel', 'House style']) await page.locator('#pt-page .pt-lore-row-name', { hasText: new RegExp(`^${name}$`) }).click();
            await page.screenshot({ path: `${OUT}/${layout}-select.png` });
            await page.locator('.pt-lore-bar button', { hasText: 'Ask' }).click();
            await at('pt-assistant');
            const chips = await page.locator('.pt-assist-chips').textContent();
            if (!chips.includes('Ansel') || !chips.includes('House style')) throw new Error(chips);
            await say('Make these better', 'They are good.');
            const about = await page.locator('.pt-assist-about').last().textContent();
            if (about !== 'Ansel, House style') throw new Error(about);
        });

        await step('the talk is there after a reload, and follows a new name', async () => {
            await page.waitForTimeout(1500);
            await ready();
            await openBook();
            await page.locator('#pt-page [aria-label="Lorebook options"]').click();
            await sheetRow('Rename');
            await page.locator('dialog[open] .popup-input').fill(NEXT);
            await page.locator('dialog[open] .popup-button-ok').click();
            await at('pt-lorebook', NEXT);
            await openAssistant();
            if (!/They are good/.test(await page.locator('.pt-assist-list').textContent())) throw new Error('the talk is gone');
        });

        await step('Start over asks first, and leaves the lorebook alone', async () => {
            await page.locator('#pt-page [aria-label="Start over"]').click();
            await page.locator('dialog[open] .popup-button-ok').click();
            await page.locator('.pt-assist-start').waitFor();
            if (!(await file(NEXT))['The Salt Court']) throw new Error('the lorebook changed');
        });

        await step('its settings open and go back to it; turned off, it is nowhere', async () => {
            await page.locator('#pt-page [aria-label="Assistant settings"]').click();
            await at('pt-create-settings');
            await page.screenshot({ path: `${OUT}/${layout}-settings.png` });
            await back();
            await at('pt-assistant');
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.create.books = false; });
            await openBooks();
            await openBook(NEXT);
            if (await page.locator('#pt-page [aria-label="Assistant"]').count()) throw new Error('its button is still there');
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        if (room) await page.evaluate(room => { SillyTavern.getContext().chatCompletionSettings.openai_max_context = room; }, room).catch(() => {});
        if (api) await page.evaluate(api => { const select = document.getElementById('main_api'); select.value = api; jQuery(select).trigger('change'); }, api).catch(() => {});
        await page.evaluate(async list => {
            const wi = await import('/scripts/world-info.js');
            for (const name of wi.world_names.filter(name => list.some(one => name.startsWith(one)))) await wi.deleteWorldInfo(name);
            const settings = SillyTavern.getContext().extensionSettings.mobileUI;
            settings.lore = {};
            delete settings.create;
            localStorage.removeItem('pt_talks');
            SillyTavern.getContext().saveSettingsDebounced();
        }, [BOOK, 'PT assistant']).catch(() => {});
        await page.waitForTimeout(1500);
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
