// Create with help (DESIGN.md → Create): a character, a persona and a lorebook entry drafted by a stand-in for the AI,
// changed, undone, stopped, kept through a reload, and what SillyTavern stored for each. It deletes what it makes and puts
// the API back. Never calls a model. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/create.mjs   (LAYOUT=phone or desktop runs one)
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/create';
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
const area = page => page.locator('#pt-page .pt-create-text');
/** The part is written: its text holds these words and nothing is being asked. */
const wrote = (page, words) => waitFor(page, words, want => document.querySelector('#pt-page .pt-create-text')?.value.includes(want) && !document.querySelector('#pt-page .pt-create-state'), words);
const segment = (page, name) => page.locator('#pt-page .pt-segment', { hasText: name }).click();
const chip = (page, name) => page.locator('#pt-page .pt-tag', { hasText: name }).click();
const press = (page, name) => page.locator('#pt-page .pt-button', { hasText: name }).click();

/** What the stand-in answers, by what it is asked for. */
function answer(body) {
    if (body.includes('with this change')) return body.includes('Name: ') ? 'Name: Someone Else\n\n[CHAR] is sixty and tired.' : 'Changed.';
    if (body.includes('who this character is')) return '<think>hm</think>Name: Old Marrick\n\n[CHAR] is sixty and has kept the light for thirty years.';
    if (body.includes('this character\'s personality')) return 'Short answers. [CHAR] puts the kettle on for [USER].';
    if (body.includes('example lines')) return '[USER]: Is it always this bright?\n[CHAR]: No. Mind the step.\n\n[USER]: Do you like it here?\n[CHAR]: The gulls do.';
    if (body.includes('first message')) return '*The door opens.* "Wipe your boots, [USER]."';
    if (body.includes('Write the persona')) return '**Name:** PT Jules\n**Title:** Retired duelist\n\n[USER] left the city with good stories.';
    return 'Name: PT Gull Light\nWords: lighthouse, the lamp, "gulls"\n\nIts lamp has been dark for three nights.';
}

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    const sent = [];
    let release = null;
    let hold = null;
    await page.route('**/api/backends/chat-completions/generate', async route => {
        const body = JSON.parse(route.request().postData() || '{}').messages?.map(message => message.content).join('\n') ?? '';
        sent.push(body);
        await hold;
        await route.fulfill({ json: { choices: [{ message: { content: answer(body) } }] } }).catch(() => {});
    });
    const book = `PT harbour ${layout} ${Date.now()}`;
    const pressed = () => page.evaluate(() => document.querySelector('#pt-page .pt-create-bar .pt-button--primary')?.click());
    const ready = async () => {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(2500);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        await page.evaluate(() => { const select = document.getElementById('main_api'); select.value = 'openai'; jQuery(select).trigger('change'); });
        await page.waitForTimeout(800);
        // Test page only: as if connected.
        await page.evaluate(async () => { (await import('/script.js')).setOnlineStatus('Connected'); });
    };
    const openFromCharacters = async () => {
        // On desktop the tab of the place you are in closes its panel: once more opens it.
        const plus = () => page.evaluate(() => { const add = [...document.querySelectorAll('.pt-ctool-add')].find(el => el.checkVisibility()); add?.click(); return !!add; });
        for (let i = 0; i < 3 && !await plus(); i++) {
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="rightNavHolder"]').click());
            await page.waitForTimeout(900);
        }
        await page.locator('#pt-sheet .pt-menu-row', { hasText: 'Create with help' }).click();
        await waitFor(page, 'Create', () => document.documentElement.dataset.ptPage === 'pt-create');
    };
    console.log(`${layout}:`);
    let api = null;
    let before = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => globalThis.SillyTavern?.getContext?.().characters?.length, null, { timeout: 60000 });
        await page.waitForTimeout(1500);
        api = await page.evaluate(() => document.getElementById('main_api').value);
        await ready();
        before = await page.evaluate(() => {
            const c = SillyTavern.getContext();
            // Someone left a new character half-written in SillyTavern's own form.
            c.createCharacterData.name = 'PT half-written';
            return { characters: c.characters.map(x => x.avatar), personas: Object.keys(c.powerUserSettings.personas), persona: c.name1 };
        });

        await step('Characters\' ＋ opens Create; an idea, a feel and Draft it give the first part with its name', async () => {
            await openFromCharacters();
            await page.locator('#pt-page textarea').fill('A grumpy lighthouse keeper');
            await chip(page, 'Warm');
            await page.screenshot({ path: `${OUT}/${layout}-idea.png` });
            await press(page, 'Draft it');
            await wrote(page, 'Old Marrick is sixty');
            if (await page.locator('#pt-page .pt-create-name input').inputValue() !== 'Old Marrick') throw new Error('the name was not filled in');
            if (!sent[0].includes('A grumpy lighthouse keeper') || !sent[0].includes('warm')) throw new Error('the idea or the feel was not sent');
            await page.screenshot({ path: `${OUT}/${layout}-part.png` });
        });

        await step('say what to change rewrites it and keeps the name; Undo brings the old text back; Stop ends a wait', async () => {
            await page.locator('#pt-page .pt-create-change input').fill('make them tired');
            await page.locator('#pt-page .pt-create-change input').press('Enter');
            await wrote(page, 'Old Marrick is sixty and tired');
            await chip(page, 'Undo');
            await wrote(page, 'thirty years');
            hold = new Promise(resolve => { release = resolve; });
            await chip(page, 'Shorter');
            await waitFor(page, 'writing', () => !!document.querySelector('#pt-page .pt-create-state'));
            await press(page, 'Stop');
            await wrote(page, 'thirty years');
            release();
            hold = null;
        });

        await step('Keep moves on and drafts the next part; what was made is still there after a reload', async () => {
            await press(page, 'Keep');
            await wrote(page, 'puts the kettle on for');
            await page.waitForTimeout(300);
            await ready();
            await openFromCharacters();
            if (!(await area(page).inputValue()).includes('puts the kettle on')) throw new Error('the part was lost');
            await press(page, 'Keep');
            await wrote(page, 'Old Marrick: No. Mind the step.');
            await press(page, 'Keep');
            await wrote(page, 'Wipe your boots');
            await page.screenshot({ path: `${OUT}/${layout}-last.png` });
        });

        await step('a new name changes every text; Create character saves it with SillyTavern\'s names and opens its page', async () => {
            await page.locator('#pt-page .pt-list-row', { hasText: 'Who they are' }).click();
            await page.locator('#pt-page .pt-create-name input').fill('PT Marrick');
            if (!(await area(page).inputValue()).startsWith('PT Marrick is sixty')) throw new Error(await area(page).inputValue());
            await page.locator('#pt-page .pt-list-row', { hasText: 'Your idea' }).waitFor();
            for (let i = 0; i < 3; i++) await press(page, 'Keep');
            await press(page, 'Create character');
            await waitFor(page, 'the character\'s page', () => document.documentElement.dataset.ptPage === 'pt-character', null, 20000);
            const made = await page.evaluate(known => { const c = SillyTavern.getContext(); const x = c.characters.find(item => !known.includes(item.avatar)); return x && { name: x.name, d: x.description ?? x.data?.description, p: x.personality, f: x.first_mes, e: x.mes_example?.replace(/\r/g, ''), left: c.createCharacterData.name }; }, before.characters);
            if (made?.name !== 'PT Marrick' || !made.d.startsWith('{{char}} is sixty')) throw new Error(JSON.stringify(made));
            if (made.p !== undefined && (made.p !== 'Short answers. {{char}} puts the kettle on for {{user}}.' || !made.f.includes('boots, {{user}}') || made.e !== '<START>\n{{user}}: Is it always this bright?\n{{char}}: No. Mind the step.\n<START>\n{{user}}: Do you like it here?\n{{char}}: The gulls do.')) throw new Error(JSON.stringify(made));
        });

        await step('the character half-written in SillyTavern\'s own form is not touched', async () => {
            await page.evaluate(() => { SillyTavern.getContext().createCharacterData.name = 'PT half-written'; });
            await openFromCharacters();
            await press(page, 'Write it myself');
            await page.locator('#pt-page .pt-create-name input').fill('PT Other');
            await area(page).fill('Typed by hand.');
            for (const button of ['Keep', 'Skip', 'Skip', 'Create character']) await press(page, button);
            await waitFor(page, 'the character\'s page', () => document.documentElement.dataset.ptPage === 'pt-character', null, 20000);
            const left = await page.evaluate(() => SillyTavern.getContext().createCharacterData.name);
            if (left !== 'PT half-written') throw new Error(`"${left}"`);
        });

        await step('a persona fit to the open chat reads its character, and SillyTavern saves it without switching to it', async () => {
            await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.selectCharacterById(0); });
            await page.waitForTimeout(1200);
            await openFromCharacters();
            await segment(page, 'Persona');
            const name = await page.evaluate(() => SillyTavern.getContext().characters[0].name);
            await page.locator('#pt-page .pt-list-row', { hasText: `Fit it to ${name}` }).waitFor();
            await press(page, 'Draft it');
            await wrote(page, 'PT Jules left the city');
            if (!sent.at(-1).includes(`It must fit this story with ${name}`)) throw new Error('the character was not sent');
            await page.screenshot({ path: `${OUT}/${layout}-persona.png` });
            await press(page, 'Save persona');
            await waitFor(page, 'Personas', () => document.documentElement.dataset.ptPage === 'persona-management-button', null, 15000);
            const made = await page.evaluate(known => { const c = SillyTavern.getContext(); const u = c.powerUserSettings; const id = Object.keys(u.personas).find(key => !known.includes(key)); return { name: u.personas[id], ...u.persona_descriptions[id], now: c.name1 }; }, before.personas);
            if (made.name !== 'PT Jules' || made.title !== 'Retired duelist' || made.description !== '{{user}} left the city with good stories.' || made.now !== before.persona) throw new Error(JSON.stringify(made));
        });

        await step('an entry gets its words, a new lorebook and who it is never for', async () => {
            await openFromCharacters();
            await segment(page, 'Lore');
            await press(page, 'Draft it');
            await wrote(page, 'dark for three nights');
            await page.locator('#pt-page .pt-create-add input').fill('harbour');
            await page.locator('#pt-page .pt-create-add input').press('Enter');
            await page.locator('#pt-page .pt-tag', { hasText: 'gulls' }).locator('.pt-tag-remove').click();
            await segment(page, 'All but some');
            await page.locator('#pt-page .pt-list-row', { hasText: 'Never for' }).click();
            await page.locator('#pt-sheet .pt-list-row').first().click();
            await page.keyboard.press('Escape');
            await page.waitForTimeout(500);
            if (await page.locator('#pt-page .pt-form-field', { hasText: 'Name of the new lorebook' }).count() === 0) {
                await page.locator('#pt-page .pt-list-row', { hasText: 'Lorebook' }).click();
                await page.locator('#pt-sheet .pt-menu-row', { hasText: 'New lorebook' }).first().click();
            }
            await page.locator('#pt-page .pt-form-field', { hasText: 'Name of the new lorebook' }).locator('input').fill(book);
            await page.screenshot({ path: `${OUT}/${layout}-lore.png` });
            await pressed();
            await waitFor(page, 'the lorebook', () => document.documentElement.dataset.ptPage === 'WI-SP-button', null, 15000);
            const entry = await page.evaluate(async name => {
                const c = SillyTavern.getContext();
                const data = await (await fetch('/api/worldinfo/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name }) })).json();
                return { ...Object.values(data.entries)[0], first: c.characters[0].avatar.replace(/\.[^.]+$/, '') };
            }, book);
            const filter = entry.characterFilter;
            const never = Array.isArray(filter) ? filter.length === 1 && filter[0].name === entry.first && filter[0].state === 'excluded' : filter?.isExclude && filter.names.join() === entry.first;
            if (entry.comment !== 'PT Gull Light' || entry.key.join() !== 'lighthouse,the lamp,harbour' || !never) throw new Error(JSON.stringify([entry.comment, entry.key, filter]));
        });

        await step('no errors from Pocket Tavern', async () => { if (errors.length) throw new Error(errors.join(' | ')); });
    } finally {
        await page.evaluate(async ({ api, before, book }) => {
            const c = SillyTavern.getContext();
            localStorage.removeItem('pt-create');
            if (api) { const select = document.getElementById('main_api'); select.value = api; jQuery(select).trigger('change'); }
            const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
            await post('/api/worldinfo/delete', { name: book });
            if (!before) return;
            for (const x of c.characters) if (!before.characters.includes(x.avatar)) await post('/api/characters/delete', { avatar_url: x.avatar, delete_chats: true });
            const u = c.powerUserSettings;
            for (const id of Object.keys(u.personas)) {
                if (before.personas.includes(id)) continue;
                delete u.personas[id];
                delete u.persona_descriptions[id];
                await post('/api/avatars/delete', { avatar: id });
            }
            c.saveSettingsDebounced();
        }, { api, before, book }).catch(error => console.log(`  (cleanup: ${error.message})`));
        await page.waitForTimeout(1800);
        await context.close();
    }
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
