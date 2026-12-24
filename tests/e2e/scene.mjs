// Scene view (DESIGN.md → Scene view): a chat read a few lines at a time with the character on screen. A stand-in for the
// AI writes the replies. It makes its own chats (with Seraphina, or the first character) and a group, deletes them after,
// and puts the API back. Never calls a model. Test SillyTavern only. LAYOUT=phone or desktop runs one.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/scene.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/scene';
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
const shown = page => page.evaluate(() => ({
    on: document.documentElement.classList.contains('pt-scene'),
    name: document.querySelector('.pt-scene-name')?.textContent,
    text: document.querySelector('.pt-scene-text')?.textContent.trim(),
    dashes: document.querySelectorAll('.pt-scene-dash').length,
    done: document.querySelectorAll('.pt-scene-dash--on').length,
    back: !!document.querySelector('.pt-scene-foot > .pt-icon-button:not([hidden])'),
    foot: [...document.querySelectorAll('.pt-scene-on:not([hidden])')].map(node => node.textContent).join(),
    people: [...document.querySelectorAll('.pt-scene-person:not(.pt-scene-person--out)')].map(node => `${node.dataset.src.split('/').pop().split('?')[0]} ${/--(lead|left|right)/.exec(node.className)[1]}`),
}));
const waitFor = (page, label, fn, arg, timeout = 10000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => {
    throw new Error(`${label}: ${JSON.stringify(await shown(page))}`);
});
const says = (page, label, words) => waitFor(page, label, want => document.querySelector('.pt-scene-text')?.textContent.includes(want), words);
/** Opens the chat's ⋯ and picks a row. */
async function menu(page, row) {
    await page.evaluate(() => [...document.querySelectorAll('.pt-ab-menu, .pt-ab-desk-menu')].find(el => el.checkVisibility()).click());
    await page.locator('#pt-sheet .pt-list-row', { hasText: row }).click();
    await page.waitForFunction(() => !document.getElementById('pt-sheet'), null, { timeout: 5000 });
}
const header = page => page.locator('.pt-ab-scene:visible');

const OPENING = '*Seraphina looks up from the hearth, and her smile warms the whole room.* "You came back. I was not sure that you would, after the storm and everything that happened on the north road. Sit, the tea is still hot, and nobody is going to ask you anything until you have finished it."\n\n*She sets the cup down.* "The tracks go north. Two people, maybe three. One of them is hurt, and the snow will hide them before the morning comes."\n\n- a lantern\n- a rope\n- two days of bread';

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    let hold = null;
    let release = () => {};
    let replies = 0;
    await page.route('**/api/backends/chat-completions/generate', async route => {
        replies++;
        await hold;
        await route.fulfill({ json: { choices: [{ message: { content: `"Then we go together, before the snow closes the pass." *Reply ${replies}.*` } }] } }).catch(() => {});
    });
    console.log(`${layout}:`);
    let api = null;
    let made = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(2500);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        api = await page.evaluate(() => document.getElementById('main_api').value);
        await page.evaluate(() => { const select = document.getElementById('main_api'); select.value = 'openai'; jQuery(select).trigger('change'); });
        await page.waitForTimeout(800);
        made = await page.evaluate(async ([layout, opening]) => {
            const c = SillyTavern.getContext();
            const id = Math.max(0, c.characters.findIndex(x => x.name === 'Seraphina'));
            const who = c.characters[id];
            const say = (user, mes) => ({ name: user ? c.name1 : who.name, is_user: user, is_system: false, mes, send_date: new Date().toISOString(), extra: {} });
            const name = `PT scene ${layout} ${Date.now()}`;
            const plain = `${name} plain`;
            for (const [file, list] of [[name, [say(false, 'An old greeting.'), say(true, 'I knock twice.'), say(false, opening)]], [plain, [say(false, 'Another chat.')]]]) {
                await fetch('/api/chats/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: who.name, avatar_url: who.avatar, file_name: file, force: true, chat: [{ user_name: c.name1, character_name: who.name, chat_metadata: {} }, ...list] }) });
            }
            const before = who.chat;
            await c.selectCharacterById(id);
            await c.openCharacterChat(name);
            return { id, before, name, plain, who: who.name, avatar: who.avatar };
        }, [layout, OPENING]);
        await page.waitForTimeout(1200);
        // Test page only: as if connected, and whole replies (the stand-in does not stream).
        await page.evaluate(async () => {
            (await import('/script.js')).setOnlineStatus('Connected');
            SillyTavern.getContext().chatCompletionSettings.stream_openai = false;
        });

        await step('⋯ → Scene view shows the newest message\'s first lines, whole sentences, with the character behind', async () => {
            await menu(page, 'Scene view');
            await says(page, 'the first lines', 'Seraphina looks up');
            const now = await shown(page);
            if (now.name !== made.who || now.dashes < 3 || now.done !== 1 || !now.back || !/to go on/.test(now.foot)) throw new Error(JSON.stringify(now));
            if (!/["”.]$/.test(now.text)) throw new Error(`cut inside a sentence: ${now.text}`);
            await waitFor(page, 'the character', () => document.querySelectorAll('.pt-scene-person').length === 1);
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${OUT}/${layout}-first.png` });
            const boxes = await page.evaluate(() => {
                const box = sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: r.top, right: r.right, bottom: r.bottom, left: r.left }; };
                return { panel: box('.pt-scene-panel'), foot: box('.pt-scene-foot'), form: box('#send_form'), chat: getComputedStyle(document.getElementById('chat')).visibility, wide: document.documentElement.scrollWidth - innerWidth };
            });
            if (boxes.foot.bottom > boxes.form.top + 1 || boxes.form.left < boxes.panel.left || boxes.form.right > boxes.panel.right || boxes.form.bottom > boxes.panel.bottom || boxes.chat !== 'hidden' || boxes.wide > 0) throw new Error(JSON.stringify(boxes));
        });

        await step('a tap on the scene goes on, a list stands alone, and the end offers another version', async () => {
            const first = (await shown(page)).text;
            await page.mouse.click(phone ? 195 : 760, 200);
            await waitFor(page, 'the next lines', before => document.querySelector('.pt-scene-text').textContent.trim() !== before, first);
            for (let i = 0; i < 8 && /to go on/.test((await shown(page)).foot); i++) await page.locator('.pt-scene-text').click();
            const end = await shown(page);
            if (!end.text.startsWith('a lantern') || end.text.includes('snow') || end.foot !== 'Another version' || end.done !== end.dashes) throw new Error(JSON.stringify(end));
        });

        await step('back goes through the lines and into the messages before', async () => {
            const back = page.locator('.pt-scene-foot > .pt-icon-button');
            for (let i = 0; i < 12 && await back.isVisible(); i++) await back.click();
            const start = await shown(page);
            if (start.text !== 'An old greeting.' || start.back) throw new Error(JSON.stringify(start));
            await page.locator('.pt-scene-text').click();
            const you = await shown(page);
            if (you.text !== 'I knock twice.' || you.people.length !== 1) throw new Error(JSON.stringify(you));
        });

        await step('back also reaches messages that are not drawn yet', async () => {
            // As in a long chat, where SillyTavern draws only the last ones at first.
            await page.evaluate(async () => {
                const c = SillyTavern.getContext();
                window.__ptTruncation = c.powerUserSettings.chat_truncation;
                c.powerUserSettings.chat_truncation = 1;
                await c.reloadCurrentChat();
            });
            try {
                await page.waitForTimeout(800);
                const drawn = await page.evaluate(() => document.querySelectorAll('#chat > .mes').length);
                if (drawn > 1 && !await page.evaluate(() => '__TAURITAVERN__' in window)) throw new Error(`${drawn} messages are drawn, so this shows nothing`);
                const back = page.locator('.pt-scene-foot > .pt-icon-button');
                for (let i = 0; i < 12 && await back.isVisible(); i++) {
                    // Back leaves at the first message, which can be between looking and pressing.
                    await back.click({ timeout: 2000 }).catch(() => {});
                    await page.waitForTimeout(250);
                }
                await says(page, 'the first message', 'An old greeting.');
                if (await back.isVisible()) throw new Error('back is offered before the first message');
                await page.locator('.pt-scene-text').click();
                await says(page, 'on again', 'I knock twice.');
            } finally {
                await page.evaluate(() => { SillyTavern.getContext().powerUserSettings.chat_truncation = window.__ptTruncation; });
            }
        });

        await step('the arrow keys and Space read on and never change the reply\'s version', async () => {
            const before = replies;
            await page.evaluate(() => document.activeElement?.blur());
            await page.keyboard.press('ArrowRight');
            await says(page, '→', 'Seraphina looks up');
            await page.keyboard.press('Space');
            await page.keyboard.press('ArrowLeft');
            await says(page, '←', 'Seraphina looks up');
            await page.waitForTimeout(400);
            if (replies !== before) throw new Error('a new version was written');
        });

        await step('a message you send shows, then "Writing…", then the reply from its first lines', async () => {
            hold = new Promise(resolve => { release = resolve; });
            await page.locator('#send_textarea').fill('We leave tonight.');
            await page.evaluate(() => document.getElementById('send_but').click());
            await says(page, 'your message', 'We leave tonight.');
            await waitFor(page, 'Writing…', () => [...document.querySelectorAll('.pt-scene-on:not([hidden])')].map(node => node.textContent).join() === 'Writing…');
            await page.screenshot({ path: `${OUT}/${layout}-writing.png` });
            release();
            await says(page, 'the reply', 'Then we go together');
            await waitFor(page, 'the end of the reply', () => [...document.querySelectorAll('.pt-scene-on:not([hidden])')].map(node => node.textContent).join() === 'Another version');
        });

        await step('Another version writes one and shows it', async () => {
            const count = replies;
            await page.locator('.pt-scene-on:visible').click();
            await says(page, 'the new version', `Reply ${count + 1}.`);
        });

        await step('a reply that streams in grows where you are reading', async () => {
            await page.evaluate(async () => {
                const c = SillyTavern.getContext();
                c.chat.push({ name: c.name2, is_user: false, is_system: false, send_date: Date.now(), mes: '', extra: {} });
                const id = c.chat.length - 1;
                c.addOneMessage(c.chat[id]);
                await c.eventSource.emit(c.eventTypes.GENERATION_STARTED, 'normal', {}, false);
                if (c.eventTypes.GENERATION_AFTER_COMMANDS) await c.eventSource.emit(c.eventTypes.GENERATION_AFTER_COMMANDS, 'normal', {}, false);
                const text = document.querySelector(`#chat .mes[mesid="${id}"] .mes_text`);
                for (let i = 1; i <= 20; i++) {
                    c.chat[id].mes += `Sentence ${i} walks on through the snow. `;
                    text.innerHTML = c.messageFormatting(c.chat[id].mes, c.name2, false, false, id);
                    await new Promise(resolve => setTimeout(resolve, 20));
                }
            });
            await says(page, 'the start', 'Sentence 1 ');
            await waitFor(page, 'its parts', () => document.querySelectorAll('.pt-scene-dash').length > 2);
            const now = await shown(page);
            if (now.done !== 1 || now.text.includes('Sentence 20')) throw new Error(JSON.stringify(now));
            await page.evaluate(async () => {
                const c = SillyTavern.getContext();
                await c.eventSource.emit(c.eventTypes.GENERATION_ENDED, c.chat.length);
                await c.deleteLastMessage();
            });
            await says(page, 'the message before, once it is gone', 'Then we go together');
        });

        if (made.who === 'Seraphina') {
            await step('the character\'s picture follows the mood SillyTavern shows', async () => {
                // SillyTavern skips a mood that comes while the one before is still fading in: asked again until it shows it.
                const mood = async want => {
                    for (let i = 0; i < 8; i++) {
                        await page.evaluate(name => SillyTavern.getContext().executeSlashCommandsWithOptions(`/expression-set ${name}`), want);
                        await page.waitForTimeout(700);
                        if (await page.evaluate(name => document.getElementById('expression-image')?.dataset.expression === name, want)) return;
                    }
                    throw new Error(`SillyTavern never showed ${want}`);
                };
                await mood('joy');
                await waitFor(page, 'joy', () => [...document.querySelectorAll('.pt-scene-person:not(.pt-scene-person--out)')].some(node => node.dataset.src.includes('joy')));
                await mood('fear');
                await waitFor(page, 'fear, alone', () => { const people = [...document.querySelectorAll('.pt-scene-person')]; return people.length === 1 && people[0].dataset.src.includes('fear'); });
            });
        }

        await step('Search this chat and editing show the messages; the header goes back to the scene', async () => {
            await menu(page, 'Search this chat');
            if ((await shown(page)).on || await page.locator('#chat').evaluate(node => getComputedStyle(node).visibility) !== 'visible') throw new Error('the scene still covers the chat');
            await page.keyboard.press('Escape');
            await page.evaluate(() => document.querySelector('.pt-chat-finder button[aria-label="Close"]')?.click());
            await header(page).click();
            await waitFor(page, 'the scene again', () => document.documentElement.classList.contains('pt-scene'));
            await page.evaluate(() => document.querySelector('#chat > .mes:last-child .mes_edit').click());
            await page.waitForFunction(() => document.documentElement.classList.contains('pt-editing') && !document.documentElement.classList.contains('pt-scene'), null, { timeout: 5000 });
            await page.evaluate(() => document.querySelector('#chat > .mes:last-child .mes_edit_cancel').click());
            await page.waitForFunction(() => !document.documentElement.classList.contains('pt-editing'), null, { timeout: 5000 });
            await header(page).click();
            await waitFor(page, 'the scene after editing', () => document.documentElement.classList.contains('pt-scene'));
        });

        if (!phone) {
            await step('a page beside the chat leaves the scene in the room that is left', async () => {
                await page.locator('.pt-tab[data-tab="pt-lorebooks"]').click();
                await page.waitForTimeout(700);
                await page.screenshot({ path: `${OUT}/${layout}-beside.png` });
                const stage = await page.evaluate(() => [document.querySelector('.pt-scene-stage').getBoundingClientRect().left, document.querySelector('#pt-page').getBoundingClientRect().right].map(Math.round));
                if (Math.abs(stage[0] - stage[1]) > 2) throw new Error(stage.join());
                if (!await header(page).isVisible()) throw new Error('the chat\'s header lost Show as chat');
                await page.locator('.pt-tab[data-tab="pt-lorebooks"]').click();
            });
        }

        await step('it stays with the chat: another chat is a chat, this one opens as a scene', async () => {
            await page.waitForTimeout(600);
            await page.evaluate(name => SillyTavern.getContext().openCharacterChat(name), made.plain);
            await page.waitForFunction(() => !document.documentElement.classList.contains('pt-scene') && !document.querySelector('.pt-scene-stage, .pt-scene-panel'), null, { timeout: 8000 });
            if (await header(page).count()) throw new Error('the header offers a scene in a plain chat');
            await page.evaluate(name => SillyTavern.getContext().openCharacterChat(name), made.name);
            await waitFor(page, 'the scene', () => document.documentElement.classList.contains('pt-scene') && document.querySelector('.pt-scene-text')?.textContent.includes('Then we go together'));
        });

        await step('Pocket Tavern off: SillyTavern\'s chat is there to see, with nothing of the scene; on again, the scene is back', async () => {
            const mode = on => page.evaluate(want => { const box = document.getElementById('pt_mode'); box.value = want ? 'auto' : 'never'; box.dispatchEvent(new Event('change', { bubbles: true })); }, on);
            await mode(false);
            await page.waitForFunction(() => !document.documentElement.classList.contains('pt-on') && !document.documentElement.classList.contains('pt-scene') && !document.querySelector('.pt-scene-stage, .pt-scene-panel, .pt-scene-person'), null, { timeout: 8000 });
            if (await page.locator('#chat').evaluate(node => getComputedStyle(node).visibility) !== 'visible') throw new Error('the chat is still hidden');
            await mode(true);
            await waitFor(page, 'the scene back', () => document.documentElement.classList.contains('pt-scene') && !!document.querySelector('.pt-scene-text')?.textContent);
        });

        await step('Show as chat turns it off and leaves nothing behind', async () => {
            await header(page).click();
            await page.waitForFunction(() => !document.documentElement.classList.contains('pt-scene') && !document.querySelector('.pt-scene-stage, .pt-scene-panel'), null, { timeout: 5000 });
            await page.waitForTimeout(500);
            if (await page.evaluate(() => SillyTavern.getContext().chatMetadata.pocket_tavern?.scene)) throw new Error('still saved as a scene');
        });

        await step('in a group the one who speaks stands in front', async () => {
            made.group = await page.evaluate(async layout => {
                const c = SillyTavern.getContext();
                const cast = c.characters.slice(0, 3);
                const name = `PT scene group ${layout}`;
                const chat = `PT scene group ${layout} ${Date.now()}`;
                const answer = await fetch('/api/groups/create', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name, members: cast.map(x => x.avatar), avatar_url: '', allow_self_responses: false, activation_strategy: 0, generation_mode: 0, disabled_members: [], fav: false, chat_id: chat, chats: [chat] }) });
                const group = await answer.json();
                await fetch('/api/chats/group/save', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ id: chat, force: true, chat: [{ chat_metadata: { pocket_tavern: { scene: true } }, user_name: 'unused', character_name: 'unused' }, ...cast.map(x => ({ name: x.name, original_avatar: x.avatar, force_avatar: c.getThumbnailUrl('avatar', x.avatar), is_user: false, is_system: false, is_group: true, mes: `${x.name} says a word.`, send_date: new Date().toISOString(), extra: {} }))] }) });
                await c.getCharacters();
                await (await import('/scripts/group-chats.js')).openGroupById(group.id);
                return { id: group.id, last: cast[2].name };
            }, layout);
            await says(page, 'the group', `${made.group.last} says a word.`);
            await waitFor(page, 'the cast', count => document.querySelectorAll('.pt-scene-person:not(.pt-scene-person--out)').length === count, phone ? 1 : 3);
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${OUT}/${layout}-group.png` });
            const before = (await shown(page)).people.find(person => person.endsWith('lead'));
            await page.locator('.pt-scene-foot > .pt-icon-button').click();
            await waitFor(page, 'someone else in front', lead => [...document.querySelectorAll('.pt-scene-person--lead:not(.pt-scene-person--out)')].some(node => node.dataset.src.split('/').pop().split('?')[0] !== lead.split(' lead')[0]), before);
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors[0]);
        });
    } finally {
        release();
        await page.evaluate(async ([made, api]) => {
            const c = SillyTavern.getContext();
            if (made?.group) {
                await c.closeCurrentChat?.();
                await fetch('/api/groups/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ id: made.group.id }) });
                await c.getCharacters();
            }
            if (made) {
                await c.selectCharacterById(c.characters.findIndex(x => x.avatar === made.avatar));
                if (made.before) await c.openCharacterChat(made.before);
                for (const file of [made.name, made.plain]) await fetch('/api/chats/delete', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ chatfile: `${file}.jsonl`, avatar_url: made.avatar }) });
            }
            if (api) { const select = document.getElementById('main_api'); select.value = api; jQuery(select).trigger('change'); }
        }, [made, api]).catch(error => console.log(`  clean-up: ${error.message.split('\n')[0]}`));
        await page.waitForTimeout(2000).catch(() => {});
        await context.close();
    }
}
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
