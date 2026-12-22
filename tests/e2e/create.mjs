// Create (DESIGN.md → Create): a character, a persona and a lorebook entry drafted by a stand-in for the AI, changed, compared,
// stopped, kept through a reload, then improved; and what SillyTavern stored for each. It deletes what it makes and puts the
// API back. Never calls a model. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/create.mjs   (LAYOUT=phone or desktop runs one; ENGINE=webkit runs in Safari's engine)
import { chromium, devices, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/create';
mkdirSync(OUT, { recursive: true });
/** A plain red picture, made here. */
const PICTURE = { name: 'red.png', mimeType: 'image/png', buffer: null };
const safari = process.env.ENGINE === 'webkit';
const browser = await (safari ? webkit.launch() : chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined }));
{
    const page = await browser.newPage();
    await page.setContent('<body style="margin:0;background:#c84030"></body>');
    PICTURE.buffer = await page.screenshot({ clip: { x: 0, y: 0, width: 400, height: 600 } });
    await page.close();
}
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
/** Nothing is being asked. */
const quiet = page => waitFor(page, 'the AI to finish', () => !document.querySelector('#pt-page .pt-create-state'));
/** The part that is open is written: its text holds these words and nothing is being asked. */
const wrote = (page, words) => waitFor(page, words, want => document.querySelector('#pt-page .pt-create-text')?.value.includes(want) && !document.querySelector('#pt-page .pt-create-state'), words);
const part = (page, name) => page.locator('#pt-page .pt-create-step', { hasText: name });
const segment = (page, name) => page.locator('#pt-page .pt-segment', { hasText: name }).click();
const chip = (page, name) => page.locator('#pt-page .pt-tag', { hasText: name }).click();
const press = (page, name) => page.locator('#pt-page .pt-button', { hasText: name }).click();

const PLAN = ['name: Old Marrick', '**concept:** A keeper who talks to gulls', 'looks: Sixty, salt-stained', 'past: A wreck he', 'did not see', 'wants: Company, and will not say so', 'fears: The dark lamp', 'hides: He writes letters to nobody', 'clash: Sends away those he waits for', 'voice: Short. "Mind the step."', 'tie: [USER] owes him a boat', 'start: The last ferry has gone'].join('\n');
const BOOK = ['Lorebook: PT Saltmere', '1. **Saltmere** | A harbour town where the sea gives things back | Saltmere, the town', '2. The Returners | A guild that sells what comes ashore; they run Saltmere | Returners, guild', '| Low Bell | A bell under the water | bell, Low Bell |'].join('\n');

/** What the stand-in answers, by what it is asked for. */
function answer(body) {
    if (body.includes('exactly these lines')) return body.includes('Plan the persona') ? 'name: PT Jules\ntitle: Retired duelist\nconcept: A duelist who quit\nlooks: Tall\ngood: Listening' : body.includes('this change') ? PLAN.replace('talks to gulls', 'talks to nobody') : PLAN;
    if (body.includes('exactly like this:\nname |')) return BOOK;
    if (body.includes('[The one to write now]')) return `${body.match(/\[The one to write now\] ([^:]*):/)[1]} is written in full.`;
    if (body.includes('Give three ideas')) return '- A clockmaker who only repairs watches that stopped at the same minute.\n- A ferry pilot who refuses to land on one shore.\n- A cook who tastes lies.';
    if (body.includes('strict but fair editor')) return 'who | Says sixty here and forty elsewhere | Make the age sixty everywhere\nnonsense line';
    if (body.includes('Write what is always true')) return 'The last ferry has gone, and [USER] knocks.';
    if (body.includes('Write what')) return 'Old Marrick: *shrugs* "Ask the gulls."';
    if (body.includes('Write that piece again')) return 'keeps bees';
    if (/with this change: [^\n]*clear/i.test(body)) return '[CHAR] is sixty, plain as day.';
    if (body.includes('with this change')) return body.includes('Shorter') || body.includes('horter') ? '[CHAR] is sixty. Short.' : '[CHAR] is sixty and tired. [[random:a,b]]';
    if (body.includes('Write who [CHAR] is')) return '<think>hm</think>[CHAR] is sixty and has kept the light for thirty years.';
    if (body.includes('Write how [CHAR] behaves')) return 'Short answers. [CHAR] puts the kettle on for [USER].';
    if (body.includes('Write example lines')) return '[USER]: Is it always this bright?\n[CHAR]: No. Mind the step.\n\n[USER]: Do you like it here?\n[CHAR]: The gulls do.';
    if (body.includes('Write the first message')) return '*The door opens.* "Wipe your boots, [USER]."';
    if (body.includes('Write another first message')) return '*Fog.* "Who is there?"';
    if (body.includes('Write a short note')) return 'A slow story by the sea.';
    if (body.includes('tags people would search')) return 'sea, mystery, slow burn';
    if (body.includes('Write the persona someone plays')) return '[USER] left the city with good stories.';
    return 'Name: PT Gull Light\nWords: lighthouse, the lamp, "gulls"\n\nIts lamp has been dark for three nights.';
}

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices[safari ? 'iPhone 14' : 'Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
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
        // The second look would ask twice for a stand-in's short answers; e2e/options.mjs tests it.
        await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.create = { second: 'never' }; });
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

        const shot = name => page.screenshot({ path: `${OUT}/${safari ? 'webkit-' : ''}${layout}-${name}.png` });
        const stored = avatar => page.evaluate(async file => {
            const c = SillyTavern.getContext();
            const x = await (await fetch('/api/characters/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ avatar_url: file }) })).json();
            return { name: x.name, ...x.data, mes_example: x.data.mes_example.replace(/\r/g, '') };
        }, avatar);
        const newest = known => page.evaluate(files => SillyTavern.getContext().characters.find(item => !files.includes(item.avatar))?.avatar, known);
        const onCharacterPage = () => waitFor(page, 'the character\'s page', () => document.documentElement.dataset.ptPage === 'pt-character', null, 20000);
        let marrick = '';

        await step('Give me ideas offers three; one becomes the idea', async () => {
            await openFromCharacters();
            await chip(page, 'Give me ideas');
            await page.locator('#pt-page .pt-create-idea-row').nth(2).waitFor();
            await shot('ideas');
            await page.locator('#pt-page .pt-create-idea-row').first().click();
            if (!(await page.locator('#pt-page .pt-create-idea').inputValue()).startsWith('A clockmaker')) throw new Error('the idea was not taken');
        });

        await step('Make a plan reads the idea and the choices; the plan can be changed by hand and by asking, and the one before comes back', async () => {
            await page.locator('#pt-page .pt-create-idea').fill('A grumpy lighthouse keeper');
            await page.locator('#pt-page .pt-fold-head').click();
            await chip(page, 'Warm');
            await chip(page, 'Rival');
            await shot('idea');
            sent.length = 0;
            await press(page, 'Make a plan');
            await page.locator('#pt-page .pt-create-plan').waitFor();
            if (!sent[0].includes('A grumpy lighthouse keeper') || !/warm/i.test(sent[0]) || !/rival/i.test(sent[0])) throw new Error('the idea or the choices were not sent');
            const line = name => page.locator(`#pt-page .pt-create-plan-text[aria-label="${name}"]`);
            if (await line('Name').inputValue() !== 'Old Marrick' || await line('What made them so').inputValue() !== 'A wreck he did not see') throw new Error('the plan was not read');
            await shot('plan');
            await page.locator('#pt-page .pt-create-change input').fill('no gulls');
            await page.locator('#pt-page .pt-create-change input').press('Enter');
            await waitFor(page, 'the changed plan', () => document.querySelector('#pt-page .pt-create-plan-text[aria-label="In a sentence"]')?.value.includes('nobody'));
            await chip(page, 'The plan before');
            if (!(await line('In a sentence').inputValue()).includes('gulls')) throw new Error('the plan before did not come back');
            await line('What they fear').fill('PT deep water');
        });

        await step('Write it writes every part in turn from the plan', async () => {
            sent.length = 0;
            await press(page, 'Write it');
            await wrote(page, 'Old Marrick is sixty');
            if (!sent.every(body => body.includes('PT deep water'))) throw new Error('a part did not have the plan');
            if (await page.locator('#pt-page .pt-create-name').inputValue() !== 'Old Marrick') throw new Error('the name was not filled in');
            if (sent.length !== 5) throw new Error(`${sent.length} parts were asked for`);
            if (!sent[1].includes('kept the light')) throw new Error('the second part did not know the first');
            await shot('parts');
        });

        await step('a change makes a version; what changed shows; the versions step back and forth', async () => {
            await page.locator('#pt-page .pt-create-part .pt-create-change input').fill('make them tired');
            await page.locator('#pt-page .pt-create-part .pt-create-change input').press('Enter');
            await wrote(page, 'Old Marrick is sixty and tired');
            await chip(page, 'What changed');
            const [out, added] = await page.evaluate(() => ['del', 'ins'].map(tag => [...document.querySelectorAll(`#pt-page .pt-create-diff ${tag}`)].map(el => el.textContent).join(' ')));
            if (!out.includes('thirty') || !added.includes('tired')) throw new Error(`out "${out}", in "${added}"`);
            await shot('diff');
            await chip(page, 'What changed');
            await page.locator('#pt-page [aria-label="Earlier version"]').click();
            await wrote(page, 'thirty years');
        });

        await step('with words selected, only those change', async () => {
            await area(page).evaluate(field => { const from = field.value.indexOf('has kept the light'); field.focus(); field.setSelectionRange(from, from + 'has kept the light'.length); field.dispatchEvent(new Event('select')); });
            await page.locator('#pt-page .pt-create-picked:not([hidden])').waitFor();
            await shot('selection');
            await page.locator('#pt-page .pt-create-part .pt-create-change input').fill('something else');
            await page.locator('#pt-page .pt-create-part .pt-create-change input').press('Enter');
            await wrote(page, 'keeps bees');
            const text = await area(page).inputValue();
            if (text !== 'Old Marrick is sixty and keeps bees for thirty years.') throw new Error(text);
        });

        await step('Stop ends a wait and keeps the text; a late answer is not used', async () => {
            const before = await area(page).inputValue();
            hold = new Promise(resolve => { release = resolve; });
            await chip(page, 'Shorter');
            await waitFor(page, 'writing', () => !!document.querySelector('#pt-page .pt-create-state'));
            await shot('writing');
            await press(page, 'Stop');
            await wrote(page, before);
            release();
            hold = null;
            await page.waitForTimeout(300);
            if (await area(page).inputValue() !== before) throw new Error('a stopped answer still came in');
        });

        await step('Check it over lists what to fix and fixes it; Try them out answers', async () => {
            const row = name => page.locator('#pt-page .pt-create-last .pt-list-row', { hasText: name }).click();
            await row('Check it over');
            await page.locator('#pt-page .pt-create-finding').waitFor();
            if (await page.locator('#pt-page .pt-create-finding').count() !== 1) throw new Error('a line that is no finding shows');
            await quiet(page);
            await row('Try them out');
            await page.locator('#pt-page .pt-create-last .pt-create-change input').fill('Hello there');
            await page.locator('#pt-page .pt-create-last .pt-create-change input').press('Enter');
            await waitFor(page, 'the answer', () => /Ask the gulls/.test(document.querySelector('#pt-page .pt-create-talk')?.innerText ?? ''));
            await quiet(page);
            await page.locator('#pt-page .pt-create-talk').scrollIntoViewIfNeeded();
            await shot('check');
            await press(page, 'Fix it');
            await wrote(page, 'tired');
            if (!sent.at(-1).includes('Make the age sixty everywhere')) throw new Error('the fix was not asked for');
        });

        await step('Another opening is written and Fill in the rest writes only what is empty', async () => {
            await chip(page, 'Another opening');
            sent.length = 0;
            await chip(page, 'Fill in the rest');
            await wrote(page, 'Who is there');
            if (sent.length !== 3) throw new Error(`${sent.length} asked for`);
            await chip(page, 'Another opening');
            await press(page, 'Remove this opening');
        });

        await step('it is all there after a reload', async () => {
            await page.waitForTimeout(300);
            await ready();
            await openFromCharacters();
            if (await part(page, 'What is always true').innerText().then(text => !text.includes('last ferry'))) throw new Error('a part was lost');
            if (await part(page, 'Another opening').count() !== 1) throw new Error('the other opening was lost');
        });

        await step('a new name changes every text; Create character saves it with SillyTavern\'s names and a picture', async () => {
            await page.locator('#pt-page .pt-create-name').fill('PT Marrick');
            if (!(await part(page, 'Personality').innerText()).includes('PT Marrick puts')) throw new Error(await part(page, 'Personality').innerText());
            await page.locator('#pt-page .pt-create-face').click();
            const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#pt-sheet .pt-list-row', { hasText: 'Choose a picture' }).click()]);
            await chooser.setFiles(PICTURE);
            await page.locator('dialog.popup[open] .popup-button-ok').click();
            await waitFor(page, 'the picture', () => document.querySelector('#pt-page .pt-create-face img')?.src.startsWith('data:image/'));
            await page.waitForTimeout(400);
            await shot('ready');
            await press(page, 'Create character');
            await onCharacterPage();
            marrick = await newest(before.characters);
            const made = await stored(marrick);
            if (made.name !== 'PT Marrick' || !made.description.startsWith('{{char}} is sixty')) throw new Error(JSON.stringify(made));
            if (made.personality !== 'Short answers. {{char}} puts the kettle on for {{user}}.' || !made.first_mes.includes('boots, {{user}}') || made.scenario !== 'The last ferry has gone, and {{user}} knocks.' || made.tags.join() !== 'sea,mystery,slow burn' || made.alternate_greetings.join() !== '*Fog.* "Who is there?"'
                || made.mes_example !== '<START>\n{{user}}: Is it always this bright?\n{{char}}: No. Mind the step.\n<START>\n{{user}}: Do you like it here?\n{{char}}: The gulls do.') throw new Error(JSON.stringify(made));
            const size = await page.evaluate(async file => { const image = new Image(); image.src = `/characters/${encodeURIComponent(file)}?${Date.now()}`; await image.decode(); const pen = document.createElement('canvas').getContext('2d'); pen.drawImage(image, 0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data]; }, marrick);
            if (size[0] < 150 || size[1] > 110) throw new Error(`the picture is not the one chosen: ${size}`);
        });

        await step('Improve with help opens a character as it is; what is asked is rewritten and only that is saved', async () => {
            // Things Create does not show, and a text no name may be changed in.
            await page.evaluate(async file => {
                const c = SillyTavern.getContext();
                const { getOneCharacter } = await import('/script.js');
                await fetch('/api/characters/merge-attributes', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ avatar: file, data: { system_prompt: 'PT keep me', scenario: 'PT Marrick waits.  {{random:a,b}}', extensions: { pt_test: { kept: true } } } }) });
                await getOneCharacter(file);
            }, marrick);
            await page.locator('#pt-page .pt-icon-button[aria-label="More actions"]').first().click();
            await page.locator('#pt-sheet .pt-list-row', { hasText: 'Improve with help' }).click();
            await waitFor(page, 'the character', () => /PT Marrick/.test(document.querySelector('#pt-page .pt-create-title')?.innerText ?? ''));
            await page.waitForTimeout(400);
            await shot('improve');
            sent.length = 0;
            await chip(page, 'All a good one has');
            await chip(page, 'Clearer');
            await page.locator('#pt-page .pt-create-goals .pt-fold-head').click();
            for (const name of ['Personality', 'What is always true', 'How they talk', 'First message']) await page.locator('#pt-page .pt-create-goals .pt-tag', { hasText: name }).click();
            await press(page, 'Improve it');
            await waitFor(page, 'changed', () => !!document.querySelector('#pt-page .pt-create-step--changed') && !document.querySelector('#pt-page .pt-create-state'));
            if (sent.length !== 1 || !sent[0].includes('keeps bees') && !sent[0].includes('tired')) throw new Error(`${sent.length} asked for`);
            await part(page, 'Who they are').click();
            await page.waitForTimeout(300);
            await shot('improved');
            const was = await stored(marrick);
            if (await page.locator('#pt-page .pt-create-step--changed').count() !== 1) throw new Error('more than one part says it changed');
            await area(page).fill('PT Marrick is sixty-one.');
            await press(page, 'Save changes');
            await onCharacterPage();
            const now = await stored(marrick);
            if (now.description !== '{{char}} is sixty-one.') throw new Error(now.description);
            for (const key of ['name', 'personality', 'scenario', 'first_mes', 'mes_example', 'system_prompt', 'creator_notes']) if (now[key] !== was[key]) throw new Error(`${key}: ${now[key]}`);
            if (!now.extensions.pt_test?.kept || now.alternate_greetings.length !== 1 || now.tags.length !== 3) throw new Error('something else was lost');
        });

        await step('Back goes to the list it was picked from; Put it back drops the changes; one with changes says so', async () => {
            await openFromCharacters();
            await page.locator('#pt-page .pt-list-row', { hasText: 'Improve one you have' }).click();
            await page.locator('#pt-page .pt-list-row', { hasText: 'PT Marrick' }).click();
            await part(page, 'Personality').click();
            await area(page).fill('Never quiet.');
            await page.waitForTimeout(500);
            await page.goBack();
            await page.locator('#pt-page .pt-create-unsaved').waitFor();
            await shot('list');
            await page.locator('#pt-page .pt-create-have .pt-list-row').first().click();
            await wrote(page, 'Never quiet.');
            await press(page, 'Put it back as it was');
            await page.locator('dialog.popup[open] .popup-button-ok').click();
            await wrote(page, 'puts the kettle on');
            await page.locator('#pt-page .pt-create-bar .pt-button', { hasText: 'Improve it' }).waitFor();
        });

        await step('Save as a new one leaves the old one alone; openings alone can be saved', async () => {
            const was = await stored(marrick);
            const known = await page.evaluate(() => SillyTavern.getContext().characters.map(x => x.avatar));
            await chip(page, 'Another opening');
            await area(page).fill('A second morning.');
            await press(page, 'Save as a new one');
            await onCharacterPage();
            const copy = await stored(await newest(known));
            if (copy.alternate_greetings.length !== 2 || copy.alternate_greetings[1] !== 'A second morning.' || copy.description !== was.description || copy.system_prompt !== 'PT keep me') throw new Error(JSON.stringify(copy.alternate_greetings));
            if (JSON.stringify((await stored(marrick)).alternate_greetings) !== JSON.stringify(was.alternate_greetings)) throw new Error('the old one changed');
        });

        await step('the character half-written in SillyTavern\'s own form is not touched', async () => {
            await page.evaluate(() => { SillyTavern.getContext().createCharacterData.name = 'PT half-written'; });
            await openFromCharacters();
            await press(page, 'Write it myself');
            await press(page, 'Create character');
            if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'pt-create') throw new Error('it was made without a name');
            await page.locator('#pt-page .pt-create-name').fill('PT Other');
            await area(page).fill('Typed by hand.');
            await press(page, 'Create character');
            await onCharacterPage();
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
            await press(page, 'Make a plan');
            await page.locator('#pt-page .pt-create-plan').waitFor();
            await press(page, 'Write it');
            await wrote(page, 'PT Jules left the city');
            if (!sent.at(-1).includes(name)) throw new Error('the character was not sent');
            await shot('persona');
            await press(page, 'Save persona');
            await waitFor(page, 'Personas', () => document.documentElement.dataset.ptPage === 'persona-management-button', null, 15000);
            const made = await page.evaluate(known => { const c = SillyTavern.getContext(); const u = c.powerUserSettings; const id = Object.keys(u.personas).find(key => !known.includes(key)); return { name: u.personas[id], ...u.persona_descriptions[id], now: c.name1 }; }, before.personas);
            if (made.name !== 'PT Jules' || made.title !== 'Retired duelist' || made.description !== '{{user}} left the city with good stories.' || made.now !== before.persona) throw new Error(JSON.stringify(made));
        });

        await step('a persona is improved in place', async () => {
            await openFromCharacters();
            await segment(page, 'Persona');
            await page.locator('#pt-page .pt-list-row', { hasText: 'Improve one you have' }).click();
            await page.locator('#pt-page .pt-list-row', { hasText: 'PT Jules' }).click();
            await wrote(page, 'PT Jules left the city');
            await area(page).fill('PT Jules came back.');
            await press(page, 'Save changes');
            await waitFor(page, 'Personas', () => document.documentElement.dataset.ptPage === 'persona-management-button', null, 15000);
            const made = await page.evaluate(known => { const u = SillyTavern.getContext().powerUserSettings; const ids = Object.keys(u.personas).filter(key => !known.includes(key)); return ids.map(id => ({ name: u.personas[id], ...u.persona_descriptions[id] })); }, before.personas);
            if (made.length !== 1 || made[0].description !== '{{user}} came back.' || made[0].title !== 'Retired duelist') throw new Error(JSON.stringify(made));
        });

        const entries = (name = book) => page.evaluate(async name => {
            const c = SillyTavern.getContext();
            const data = await (await fetch('/api/worldinfo/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name }) })).json();
            return Object.values(data.entries).map(entry => ({ ...entry, first: c.characters[0].avatar.replace(/\.[^.]+$/, '') }));
        }, name);

        await step('an entry gets its words, a new lorebook and who it is never for; the next one keeps them', async () => {
            await openFromCharacters();
            await segment(page, 'Lorebook');
            await segment(page, 'One entry');
            await press(page, 'Write the entry');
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
                await page.locator('#pt-page .pt-create-lore .pt-list-row', { hasText: 'Lorebook' }).click();
                await page.locator('#pt-sheet .pt-menu-row', { hasText: 'New lorebook' }).first().click();
            }
            await page.locator('#pt-page .pt-form-field', { hasText: 'Name of the new lorebook' }).locator('input').fill(book);
            await shot('lore');
            await pressed();
            await page.locator('#pt-sheet .pt-list-row', { hasText: 'Another one like this' }).waitFor();
            await page.waitForTimeout(400);
            await shot('saved');
            await page.locator('#pt-sheet .pt-list-row', { hasText: 'Another one like this' }).click();
            await press(page, 'Write it myself');
            if (!(await page.locator('#pt-page .pt-create-lore').innerText()).includes(book)) throw new Error('the next one goes somewhere else');
            const [entry] = await entries();
            const filter = entry.characterFilter;
            const never = Array.isArray(filter) ? filter.length === 1 && filter[0].name === entry.first && filter[0].state === 'excluded' : filter?.isExclude && filter.names.join() === entry.first;
            if (entry.comment !== 'PT Gull Light' || entry.key.join() !== 'lighthouse,the lamp,harbour' || !never) throw new Error(JSON.stringify([entry.comment, entry.key, filter]));
        });

        await step('an entry is improved, and the rest of it stays', async () => {
            const [was] = await entries();
            await page.locator('#pt-page .pt-create-goto', { hasText: 'Idea' }).click();
            await page.locator('#pt-page .pt-list-row', { hasText: 'Improve one you have' }).click();
            await page.locator('#pt-page .pt-list-row', { hasText: book }).click();
            await page.locator('#pt-page .pt-list-row', { hasText: 'PT Gull Light' }).click();
            await wrote(page, 'dark for three nights');
            await press(page, 'Improve it');
            await wrote(page, 'tired');
            await page.locator('#pt-page .pt-create-add input').fill('beacon');
            await page.locator('#pt-page .pt-create-add input').press('Enter');
            await shot('entry');
            await press(page, 'Save changes');
            await waitFor(page, 'the lorebook', () => document.documentElement.dataset.ptPage === 'WI-SP-button', null, 15000);
            const [now] = await entries();
            if (!now.content.includes('tired') || now.key.at(-1) !== 'beacon') throw new Error(JSON.stringify([now.content, now.key]));
            for (const key of Object.keys(was)) if (!['content', 'key'].includes(key) && JSON.stringify(was[key]) !== JSON.stringify(now[key])) throw new Error(`${key} changed`);
        });

        await step('a whole lorebook: planned as entries, changed, written in turn and saved, its overview always on', async () => {
            await openFromCharacters();
            await segment(page, 'Lorebook');
            await segment(page, '6 entries');
            await page.locator('#pt-page .pt-create-idea').fill('A town the sea gives things back to');
            await page.locator('#pt-page .pt-fold-head').click();
            await page.locator('#pt-page .pt-fold .pt-list-row', { hasText: 'Lorebook' }).click();
            await page.locator('#pt-sheet .pt-menu-row', { hasText: 'New lorebook' }).first().click();
            await page.waitForTimeout(400);
            await press(page, 'Make a plan');
            await page.locator('#pt-page .pt-create-plan-entry').nth(2).waitFor();
            await shot('book-plan');
            await page.locator('#pt-page .pt-create-plan-entry').nth(2).locator('.pt-tag', { hasText: 'Remove' }).click();
            sent.length = 0;
            await press(page, 'Write the entries');
            await waitFor(page, 'the entries', () => document.querySelectorAll('#pt-page .pt-create-step--done').length === 2 && !document.querySelector('#pt-page .pt-create-state'));
            if (sent.length !== 2 || !sent[0].includes('Write the overview of this world') || !sent[1].includes('- Saltmere:')) throw new Error(`${sent.length} asked for`);
            if (await page.locator('#pt-page .pt-create-name').inputValue() !== 'PT Saltmere') throw new Error('the lorebook has no name');
            await page.locator('#pt-page .pt-create-name').fill(`${book} whole`);
            await shot('book');
            await press(page, 'Save lorebook');
            await waitFor(page, 'the lorebook', () => document.documentElement.dataset.ptPage === 'WI-SP-button', null, 15000);
            const made = await entries(`${book} whole`);
            if (made.map(entry => `${entry.comment}/${entry.key}/${entry.constant}/${entry.content}`).join(' ') !== 'Saltmere/Saltmere,the town/true/Saltmere is written in full. The Returners/Returners,guild/false/The Returners is written in full.') throw new Error(JSON.stringify(made.map(({ comment, key, constant, content }) => [comment, key, constant, content])));
        });

        await step('nothing on the page is wider than it', async () => {
            await openFromCharacters();
            const wide = await page.evaluate(() => { const body = document.querySelector('#pt-page .pt-page-body') ?? document.querySelector('#pt-page'); return body.scrollWidth - body.clientWidth; });
            if (wide > 0) throw new Error(`${wide}px`);
        });

        await step('no errors from Pocket Tavern', async () => { if (errors.length) throw new Error(errors.join(' | ')); });
    } finally {
        await page.evaluate(async ({ api, before, book }) => {
            const c = SillyTavern.getContext();
            delete c.extensionSettings.mobileUI.create;
            localStorage.removeItem('pt-create');
            localStorage.removeItem('pt-create-pictures');
            if (api) { const select = document.getElementById('main_api'); select.value = api; jQuery(select).trigger('change'); }
            const post = (url, body) => fetch(url, { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify(body) });
            for (const name of [book, `${book} whole`]) await post('/api/worldinfo/delete', { name });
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
