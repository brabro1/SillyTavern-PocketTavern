// The assistant with characters and personas, and its first page (DESIGN.md → The assistant), with a stand-in for the AI: parts
// changed, taken back and added, something new started from a proposal, one they have opened by name, and where it shows.
// It makes its own character and persona and deletes them. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/assistant-people.mjs   (ENGINE=webkit for Safari)
import * as playwright from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/assistant-people';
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

const LONG = '{{char}} keeps the light and counts the ships that never came. '.repeat(6).trim();
const ANSWER = `She is **flat**: she only does her job.

<op type="change" part="personality"><content>
[CHAR] feeds [USER] before asking anything.
</content></op>
<op type="change" part="description"><content>[CHAR] keeps the light.</content></op>
<op type="change" part="opening-1"><content>*Fog.* "Who is there, [USER]?"</content></op>
<op type="new" part="opening"><content>*The lamp is out.*</content></op>
<op type="delete" part="opening-2"></op>
<op type="change" part="shoes"><content>Boots.</content></op>`;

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
    const at = id => waitFor(id, id => document.documentElement.dataset.ptPage === id, id);
    const tab = name => page.evaluate(name => document.querySelector(`.pt-tab[data-tab="${name}"]`).click(), name);
    const row = (text, within = '#pt-page') => page.locator(`${within} .pt-list-row`, { has: page.locator('.pt-list-row-title', { hasText: new RegExp(`^${text}$`) }) }).first();
    const card = name => page.locator('#pt-page .pt-assist-card').filter({ has: page.locator('.pt-assist-name', { hasText: new RegExp(`^${name}$`) }) }).last();
    const press = (name, text) => card(name).locator('button', { hasText: new RegExp(`^${text}$`) }).click();
    const idle = () => waitFor('the answer', () => !document.querySelector('#pt-page .pt-assist-wait'));
    const about = name => waitFor(`about ${name}`, name => document.querySelector('#pt-page .pt-assist-book')?.textContent === name, name);
    const wide = () => page.evaluate(() => { const body = document.querySelector('#pt-page .pt-page-body'); return body.scrollWidth - body.clientWidth; });
    const shot = name => page.screenshot({ path: `${OUT}/${ENGINE === 'webkit' ? 'webkit-' : ''}${layout}-${name}.png` });
    const say = async (words, ...answers) => {
        replies = answers;
        await page.locator('#pt-page .pt-assist-write textarea').fill(words);
        await page.locator('#pt-page .pt-assist-send [aria-label="Send"]').click();
        await idle();
    };
    /** Their card as the server has it. */
    const stored = () => page.evaluate(async file => {
        const { data } = await (await fetch('/api/characters/get', { method: 'POST', headers: SillyTavern.getContext().getRequestHeaders(), body: JSON.stringify({ avatar_url: file }) })).json();
        return { who: data.description, personality: data.personality, first: data.first_mes, openings: data.alternate_greetings, kept: data.system_prompt };
    }, file);
    const filed = async (label, test) => {
        let last;
        for (let i = 0; i < 40; i++) {
            last = await stored();
            if (test(last)) return last;
            await page.waitForTimeout(150);
        }
        throw new Error(`${label}: ${JSON.stringify({ ...last, who: '' })}`);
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
    const openPeople = async () => {
        await openSettings();
        for (let i = 0; i < 3 && await page.evaluate(() => !document.getElementById('rightNavHolder').querySelector('.openDrawer')); i++) {
            await tab('rightNavHolder');
            await page.waitForTimeout(900);
        }
        await page.evaluate(() => document.querySelector('.pt-ab-back')?.checkVisibility() && document.getElementById('rm_button_characters')?.click());
        await page.locator('#rm_print_characters_block .character_select', { hasText: 'PT Mara' }).first().click();
        await at('pt-character');
    };
    let api = null;
    let file = '';
    let persona = '';
    let was = null;

    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(3500);
        await page.evaluate(() => { document.querySelector('#pt-sheet .pt-overlay-close')?.click(); document.querySelector('.pt-tabs-btn')?.click(); });
        api = await page.evaluate(() => document.getElementById('main_api').value);
        await page.evaluate(async () => {
            const select = document.getElementById('main_api');
            select.value = 'openai';
            jQuery(select).trigger('change');
            await new Promise(resolve => setTimeout(resolve, 800));
            (await import('/script.js')).setOnlineStatus('Connected');
            SillyTavern.getContext().extensionSettings.mobileUI.create = {};
            for (const key of ['pt_talks', 'pt-create', 'pt-create-pictures']) localStorage.removeItem(key);
        });
        [file, persona] = await page.evaluate(async long => {
            const c = SillyTavern.getContext();
            const form = new FormData();
            for (const [key, value] of Object.entries({ ch_name: 'PT Mara', description: long, personality: 'Kind.', first_mes: 'Hello, {{user}}.', system_prompt: 'PT keep me' })) form.append(key, value);
            for (const text of ['One morning.', 'One evening.']) form.append('alternate_greetings', text);
            const headers = c.getRequestHeaders({ omitContentType: true });
            delete headers['Content-Type'];
            const made = await (await fetch('/api/characters/create', { method: 'POST', headers, body: form })).text();
            await (await import('/script.js')).getCharacters();
            const persona = await c.SlashCommandParser.commands['persona-create'].callback({ name: 'PT Jo', description: '{{user}} is tall.', select: 'false' }, '');
            return [made, persona];
        }, LONG);
        was = await stored();

        await step('Ask the assistant in their menu opens it about them, and asks nothing by itself', async () => {
            await openPeople();
            await page.locator('#pt-page .pt-icon-button[aria-label="More actions"]').first().click();
            await row('Ask the assistant', '#pt-sheet').click();
            await at('pt-assistant');
            await about('PT Mara');
            await page.locator('.pt-assist-start').waitFor();
            await page.waitForTimeout(500);
            await shot('character');
            if (sent.length) throw new Error('it asked by itself');
            if (await wide() > 0) throw new Error('the page is wider than its place');
        });

        await step('it reads their parts, and an answer becomes cards with names in place of the marks', async () => {
            await say('What is weak?', ANSWER);
            if (!sent[0].includes('[personality]\nKind.') || !sent[0].includes('[opening-2]\nOne evening.') || !sent[0].includes('PT Mara')) throw new Error(sent[0].slice(-900));
            if (await page.locator('.pt-assist-card').count() !== 6) throw new Error(`${await page.locator('.pt-assist-card').count()} cards`);
            if (!/PT Mara feeds/.test(await card('Personality').textContent())) throw new Error(await card('Personality').textContent());
            if (!await card('Who they are').locator('.pt-lore-warn').count()) throw new Error('a heavy cut is not marked');
            if (await card('shoes').locator('.pt-button').count()) throw new Error('a part that is not there can be accepted');
            if (JSON.stringify(await stored()) !== JSON.stringify(was)) throw new Error('something was changed already');
            await shot('cards');
            if (await wide() > 0) throw new Error('the page is wider than its place');
        });

        await step('Accept all takes the safe ones, and the rest of the card stays', async () => {
            await page.locator('.pt-assist-all .pt-button', { hasText: 'Accept all 3' }).click();
            const now = await filed('accepted', card => card.openings.length === 3 && card.personality.includes('feeds'));
            if (now.personality !== '{{char}} feeds {{user}} before asking anything.' || now.openings[0] !== '*Fog.* "Who is there, {{user}}?"' || now.openings[1] !== 'One evening.' || now.openings[2] !== '*The lamp is out.*') throw new Error(JSON.stringify(now));
            if (now.who !== was.who || now.first !== was.first || now.kept !== was.kept) throw new Error('something else changed');
            await page.waitForTimeout(400);
            await shot('accepted');
        });

        await step('taking an opening away asks by itself; Undo brings each one back to the right place', async () => {
            await page.locator('#pt-page .pt-assist-card', { hasText: 'One evening.' }).locator('.pt-button--danger').click();
            await filed('one less', card => card.openings.length === 2 && !card.openings.includes('One evening.'));
            const cardOf = text => page.locator('#pt-page .pt-assist-card', { hasText: text });
            await cardOf('Fog').locator('button', { hasText: 'Undo' }).click();
            await filed('the first one back', card => card.openings[0] === 'One morning.' && card.openings[1] === '*The lamp is out.*');
            await cardOf('The lamp is out').locator('button', { hasText: 'Undo' }).click();
            await filed('the new one gone', card => card.openings.length === 1);
            await cardOf('One evening.').locator('button', { hasText: 'Undo' }).click();
            await filed('both back', card => card.openings.join() === 'One morning.,One evening.');
        });

        await step('Undo never throws away what you wrote since', async () => {
            await page.evaluate(async file => {
                const c = SillyTavern.getContext();
                await fetch('/api/characters/merge-attributes', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ avatar: file, data: { personality: 'My own words.' }, personality: 'My own words.' }) });
                await (await import('/script.js')).getOneCharacter(file);
            }, file);
            await press('Personality', 'Undo');
            await page.waitForTimeout(900);
            if ((await stored()).personality !== 'My own words.') throw new Error('it was thrown away');
        });

        await step('Go through it part by part opens the guided page, and Back returns to the talk', async () => {
            await row('Go through it part by part').click();
            await at('pt-create');
            await page.locator('#pt-page .pt-create-step').first().waitFor();
            await page.waitForTimeout(400);
            await page.goBack();
            await at('pt-assistant');
            await about('PT Mara');
        });

        await step('the first page has the ways to something new and to what you have', async () => {
            await openHome();
            await page.waitForTimeout(300);
            await shot('home');
            const heads = await page.locator('#pt-page .pt-list-header').allTextContents();
            if (heads.join('|') !== 'Make something new|Work on one you have|Better replies') throw new Error(heads.join('|'));
            if (await wide() > 0) throw new Error('the page is wider than its place');
        });

        await step('one they have is opened by name, with the words along, and Back returns to the first page', async () => {
            const before = sent.length;
            await say('Is PT Mara any good?', 'Let me look. <op type="open" kind="character"><name>pt mara</name></op><op type="open" kind="lorebook"><name>PT nowhere</name></op>');
            if (!sent.at(-1).includes('PT Mara') || !sent.at(-1).includes('PT Jo') || sent.at(-1).includes('counts the ships')) throw new Error('it should know the names, and only those');
            if (await card('PT nowhere').locator('.pt-button').count()) throw new Error('one that is not there can be opened');
            await shot('open');
            await press('PT Mara', 'Go on there');
            await about('PT Mara');
            if (await page.locator('#pt-page .pt-assist-write textarea').inputValue() !== 'Is PT Mara any good?') throw new Error('the words did not come along');
            if (sent.length !== before + 1) throw new Error('it asked by itself');
            await page.waitForTimeout(500);
            await page.goBack();
            await about('');
        });

        await step('something new starts from a proposal on the guided page', async () => {
            await say('Someone who mends bells', 'Good one. <op type="make" kind="character"><idea>PT bell mender who hates noise</idea></op>');
            await press('New character', 'Start with this');
            await at('pt-create');
            if (await page.locator('#pt-page .pt-create-idea').inputValue() !== 'PT bell mender who hates noise') throw new Error('the idea is not there');
            await page.waitForTimeout(400);
            await page.goBack();
            await at('pt-assistant');
            await page.locator('#pt-page .pt-list-section', { hasText: 'Not finished' }).locator('.pt-list-row', { hasText: 'PT bell mender' }).waitFor();
        });

        await step('a persona is picked, changed and put back', async () => {
            const text = () => page.evaluate(id => SillyTavern.getContext().powerUserSettings.persona_descriptions[id].description, persona);
            await page.locator('#pt-page .pt-list-section', { hasText: 'Work on one you have' }).locator('.pt-list-row', { hasText: 'Persona' }).click();
            await page.locator('#pt-sheet .pt-list-row', { hasText: 'PT Jo' }).click();
            await about('PT Jo');
            await say('Shorter', '<op type="change" part="persona"><content>[USER] is very tall and hums.</content></op>');
            if (!/PT Jo is/.test(await card('Who you are').textContent())) throw new Error(await card('Who you are').textContent());
            await shot('persona');
            await press('Who you are', 'Accept');
            await card('Who you are').locator('button', { hasText: 'Undo' }).waitFor();
            if (await text() !== '{{user}} is very tall and hums.') throw new Error(await text());
            await press('Who you are', 'Undo');
            await card('Who you are').locator('button', { hasText: 'Accept' }).waitFor();
            if (await text() !== '{{user}} is tall.') throw new Error(await text());
        });

        await step('turned off with characters, it leaves their menus; the talk of a deleted character goes with it', async () => {
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.create = { people: false }; });
            await openPeople();
            await page.locator('#pt-page .pt-icon-button[aria-label="More actions"]').first().click();
            await row('Export', '#pt-sheet').waitFor();
            if (await row('Ask the assistant', '#pt-sheet').count()) throw new Error('it is still in the menu');
            await page.keyboard.press('Escape');
            await page.evaluate(async file => { await (await import('/script.js')).deleteCharacter(file, { deleteChats: true }); }, file);
            await page.waitForTimeout(800);
            if (await page.evaluate(file => `character:${file}` in JSON.parse(localStorage.getItem('pt_talks') ?? '{}'), file)) throw new Error('the talk is still kept');
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        await page.evaluate(async ({ api, file, persona }) => {
            const c = SillyTavern.getContext();
            if (api) { const select = document.getElementById('main_api'); select.value = api; jQuery(select).trigger('change'); }
            const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
            if (file && c.characters.some(one => one.avatar === file)) await post('/api/characters/delete', { avatar_url: file, delete_chats: true });
            if (persona) {
                delete c.powerUserSettings.personas[persona];
                delete c.powerUserSettings.persona_descriptions[persona];
                await post('/api/avatars/delete', { avatar: persona });
            }
            delete c.extensionSettings.mobileUI.create;
            for (const key of ['pt_talks', 'pt-create', 'pt-create-pictures']) localStorage.removeItem(key);
            c.saveSettingsDebounced();
        }, { api, file, persona }).catch(() => {});
        await page.waitForTimeout(1500);
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
