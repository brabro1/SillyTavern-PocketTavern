// Moonlit Echoes with Pocket Tavern (DESIGN.md → SillyTavern's own screens → Moonlit Echoes), on a phone and on desktop:
// it draws the messages exactly as it does without Pocket Tavern, its switch on Messages gives them back to Pocket
// Tavern, its chat styles, preset and settings are there too, a style stays through a theme change and a reload, and
// nothing is left when Pocket Tavern is off.
// Needs a test SillyTavern (never your own data) with the real extension installed. Requests to an AI are blocked, chats
// are not saved, and the settings are put back in a `finally`.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node moonlit.mjs        LAYOUT=phone or desktop for one of them
import { chromium, devices, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8123';
const OUT = 'results/moonlit';
const KEY = 'SillyTavernMoonlitEchoesTheme';
const STYLES = { 0: 'Flat', 1: 'Bubbles', 2: 'Document', 3: 'Echo', 4: 'Whisper', 5: 'Hush', 6: 'Ripple', 7: 'Tide' };
mkdirSync(OUT, { recursive: true });
const browser = process.env.ENGINE === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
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
const fail = detail => { throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail)); };

/** Waits for SillyTavern and Pocket Tavern, and gives the page Pocket Tavern's own modules as `T`. */
async function ready(page) {
    await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && globalThis.SillyTavern?.getContext().characters.length && window.MoonlitEchoesTheme, null, { timeout: 90000 }).catch(() => fail('Install Moonlit Echoes in this SillyTavern first.'));
    await page.waitForTimeout(2500);
    await page.evaluate(async () => {
        document.querySelector('#pt-sheet .pt-overlay-close')?.click();
        const own = [...document.querySelectorAll('script[src], link[href]')].map(item => item.src || item.href).find(url => /PocketTavern\/dist\//i.test(url));
        globalThis.T = await import(own.replace(/dist\/.*/, 'dist/testing.js'));
    });
}
/** A chat with short and long names, several paragraphs and other replies. */
async function openChat(page) {
    await page.evaluate(async () => {
        const context = SillyTavern.getContext();
        await context.selectCharacterById(String(context.characters.findIndex(item => item.name === 'Seraphina')));
    });
    await page.waitForTimeout(1500);
    await page.evaluate(async () => {
        const context = SillyTavern.getContext();
        const message = (mes, user) => ({ name: user ? 'Jules Marlowe' : 'Seraphina', is_user: !!user, is_system: false, mes, send_date: 'December 26, 2026 11:28am', extra: {} });
        context.chat.splice(1);
        context.chat.push(message('*I look around.* "Where am I?"', true), message('"You are in my glade. The river carried you here at dawn."\n\n*She pours a cup of warm tea.*'), message('"Thank you." *I take the cup with both hands.*', true), { ...message('*She smiles.* "Rest now."'), swipes: ['a', '*She smiles.* "Rest now."'], swipe_id: 1, swipe_info: [{}, {}] });
        await context.clearChat();
        await context.printMessages();
        await context.eventSource.emit('character_message_rendered', 4);
    });
    await page.waitForTimeout(700);
}
const openPage = async (page, id) => { await page.evaluate(want => T.pages.openPage(want), id); await page.waitForFunction(want => document.getElementById('pt-page')?.dataset.page === want, id, { timeout: 8000 }); await page.waitForTimeout(250); };
const rows = page => page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row-title, #pt-page .pt-setting-title, #pt-page .pt-list-header')].map(item => item.textContent.trim()));
const tapRow = (page, title) => page.evaluate(text => {
    const row = [...document.querySelectorAll('#pt-page .pt-list-row')].find(item => item.querySelector('.pt-list-row-title')?.textContent === text);
    if (!row) throw new Error(`no row ${text}`);
    (row.matches('button') ? row : row.querySelector('.pt-list-row-main')).click();
}, title);
const setMoonlit = async (page, id, value) => {
    await page.evaluate(([varId, next]) => {
        const field = document.getElementById(`cts-${varId}-text`) ?? document.getElementById(`cts-${varId}`) ?? document.getElementById(`cts-checkbox-${varId}`);
        if (field.type === 'checkbox') { if (field.checked !== next) field.click(); return; }
        field.value = next;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
    }, [id, value]);
    await page.waitForTimeout(450);
};
/** How the last messages are drawn, and whether anything is too wide or covered. */
const measure = page => page.evaluate(() => {
    const chat = document.getElementById('chat');
    chat.scrollTop = chat.scrollHeight;
    const look = (item, keys) => { const style = item && getComputedStyle(item); return style ? keys.map(key => style[key]) : null; };
    const messages = [...chat.querySelectorAll('.mes')].slice(-2);
    const last = messages.at(-1);
    const box = document.getElementById('send_form').getBoundingClientRect();
    return {
        drawn: messages.map(item => ({
            message: look(item, ['display', 'padding', 'margin', 'backgroundColor', 'borderTopWidth']),
            block: look(item.querySelector('.mes_block'), ['display', 'padding', 'backgroundColor', 'borderRadius', 'borderTopColor']),
            words: look(item.querySelector('.mes_text'), ['color', 'fontSize', 'lineHeight', 'fontWeight', 'textShadow']),
            paragraph: look(item.querySelector('.mes_text p'), ['color', 'fontSize', 'lineHeight', 'margin', 'textAlign']),
            quote: look(item.querySelector('q'), ['color']), italics: look(item.querySelector('em'), ['color']),
            name: look(item.querySelector('.name_text'), ['display', 'color', 'fontSize', 'fontWeight']),
            time: [...look(item.querySelector('.timestamp'), ['fontSize', 'color', 'opacity']), item.querySelector('.timestamp').textContent],
            picture: look(item.querySelector('.avatar'), ['display', 'width', 'height', 'borderRadius']),
            edit: look(item.querySelector('.mes_edit'), ['fontSize', 'opacity', 'color', 'backgroundColor']),
        })),
        arrows: [look(last.querySelector('.swipe_left'), ['display', 'right', 'bottom', 'fontSize', 'backgroundColor']), look(last.querySelector('.swipe_right'), ['display', 'fontSize', 'backgroundColor']), look(last.querySelector('.swipes-counter'), ['fontSize', 'width'])],
        wide: chat.scrollWidth - chat.clientWidth,
        room: Math.round(box.top - last.querySelector('.mes_text').getBoundingClientRect().bottom),
        page: getComputedStyle(document.getElementById('sheld')).backgroundColor,
    };
});
const setStyle = async (page, value) => { await page.evaluate(next => { const select = document.getElementById('chat_display'); select.value = next; select.dispatchEvent(new Event('change', { bubbles: true })); }, value); await page.waitForTimeout(950); };
const turn = async (page, on) => {
    await page.evaluate(want => { const box = document.getElementById('pt_enabled'); if (box.checked === want) return; box.checked = want; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); }, on);
    await page.waitForFunction(want => document.documentElement.classList.contains('pt-on') === want, on, { timeout: 8000 });
    await page.waitForTimeout(1200);
};
/** Every field that is not the same, as "message 0 name: a, b". */
const differences = (ours, theirs, path = '') => ours && typeof ours === 'object'
    ? Object.keys(ours).flatMap(key => differences(ours[key], theirs?.[key], `${path} ${key}`))
    : ours === theirs ? [] : [`${path.trim()}: ${ours}, without Pocket Tavern ${theirs}`];

for (const layout of process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop']) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices[process.env.ENGINE === 'webkit' ? 'iPhone 14' : 'Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await context.route(/\/api\/(chats\/(group\/)?save|backends\/.*generate)/, route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"result":"ok"}' }));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    const shot = name => page.screenshot({ path: `${OUT}/${layout}-${name}.png` });
    console.log(`${layout}:`);
    let saved = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await ready(page);
        saved = await page.evaluate(key => {
            const all = SillyTavern.getContext().extensionSettings;
            return { ours: structuredClone(all.mobileUI), theirs: structuredClone(all[key]), style: document.getElementById('chat_display').value };
        }, KEY);
        await page.evaluate(() => { for (const [key, value] of Object.entries({ theme: 'pocket', accentColor: '', textSize: 'normal', chatNames: true, chatAvatars: 'show' })) T.appearance.setAppearance(key, value); });
        await openChat(page);

        await step('It draws the messages in every chat style exactly as it does without Pocket Tavern', async () => {
            const ours = {}, bad = [];
            for (const [value, name] of Object.entries(STYLES)) {
                await setStyle(page, value);
                ours[value] = await measure(page);
                if (ours[value].wide > 1 || ours[value].room < 0) bad.push(`${name}: ${ours[value].wide}px too wide, ${ours[value].room}px above the box`);
                await shot(`style-${name.toLowerCase()}`);
            }
            await turn(page, false);
            try {
                for (const [value, name] of Object.entries(STYLES)) {
                    await setStyle(page, value);
                    const theirs = await measure(page);
                    bad.push(...differences({ drawn: ours[value].drawn, arrows: ours[value].arrows }, theirs).slice(0, 4).map(text => `${name}, ${text}`));
                }
            } finally {
                await turn(page, true);
            }
            if (bad.length) fail(bad.join('; '));
        });

        await step('Messages has who draws them, the chat style, the preset and its settings, and nothing that does nothing', async () => {
            await openPage(page, 'pt-display');
            const titles = await rows(page);
            await shot('messages');
            for (const row of ['Moonlit Echoes draws the messages', 'Chat style', 'Preset', 'Its settings', 'Message box']) if (!titles.includes(row)) fail(`no ${row}`);
            for (const gone of ['Chat look', 'Text size', 'Reading font', 'Avatars', 'Avatar size', 'Message spacing', 'Names on messages', 'Short timestamps']) if (titles.includes(gone)) fail(`${gone} does nothing here`);
            await tapRow(page, 'Chat style');
            await page.waitForTimeout(500);
            await page.evaluate(() => [...document.querySelectorAll('.pt-sheet-open [role="menuitemradio"], #pt-sheet .pt-menu-row, .pt-popover .pt-menu-row')].find(row => row.textContent.trim() === 'Tide').click());
            await page.waitForTimeout(700);
            if (await page.evaluate(() => document.getElementById('chat_display').value) !== '7') fail('Tide was not picked');
        });

        await step("Off, Pocket Tavern's own looks draw the messages; on, it takes them again in the same style", async () => {
            await openPage(page, 'pt-display');
            const flip = () => page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.textContent.includes('Moonlit Echoes draws')).querySelector('[role="switch"], input').click());
            const state = () => page.evaluate(() => ({ ours: document.documentElement.classList.contains('pt-messages'), look: document.documentElement.dataset.ptLook ?? '', style: document.getElementById('chat_display').value }));
            await flip();
            await page.waitForTimeout(1200);
            const off = await state(), titles = await rows(page);
            await shot('switched-off');
            await flip();
            await page.waitForTimeout(1200);
            const on = await state();
            if (!off.ours || off.look !== 'quiet' || off.style !== '0' || !titles.includes('Chat look') || on.ours || on.look || on.style !== '7') fail({ off, on });
        });

        await step("Its colours are your SillyTavern theme's, also after they change; a dark chat is never put in a light app", async () => {
            const words = () => page.evaluate(() => getComputedStyle(document.querySelector('#chat .last_mes .mes_text q')).color);
            const root = value => page.evaluate(next => { const { style } = document.documentElement; const was = style.getPropertyValue('--SmartThemeQuoteColor'); style.setProperty('--SmartThemeQuoteColor', next); return was; }, value);
            const was = await root('rgb(10, 200, 30)');
            await page.waitForTimeout(900);
            const changed = await words();
            await root(was);
            await page.evaluate(() => T.appearance.setAppearance('theme', T.themes.THEMES.find(theme => theme.mode === 'light').id));
            await page.waitForTimeout(1500);
            const light = await page.evaluate(() => ({ dark: !!document.getElementById('pt-moonlit-colors'), page: getComputedStyle(document.getElementById('sheld')).backgroundColor }));
            await shot('light');
            await page.evaluate(() => T.appearance.setAppearance('theme', 'pocket'));
            await page.waitForTimeout(900);
            if (changed !== 'rgb(10, 200, 30)' || light.dark || (await words()) === changed) fail({ changed, light });
        });

        await step('Its style stays with another theme and after a reload', async () => {
            await page.evaluate(() => T.appearance.setAppearance('theme', T.themes.THEMES.find(theme => theme.id !== 'pocket' && !theme.st).id));
            await page.waitForTimeout(2500);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await ready(page);
            const state = await page.evaluate(() => ({ style: document.getElementById('chat_display').value, body: document.body.classList.contains('tidestyle') }));
            if (state.style !== '7' || !state.body) fail(state);
            await openChat(page);
        });

        await step("Its settings open at the options of the chat style in use", async () => {
            await setStyle(page, '6');
            await openPage(page, 'pt-display');
            await tapRow(page, 'Its settings');
            await page.waitForFunction(() => { const top = document.getElementById('moonlit-section-chat-ripple').getBoundingClientRect().top; return top > 0 && top < innerHeight * 0.6; }, null, { timeout: 6000 }).catch(() => {});
            await page.waitForTimeout(300);
            const at = await page.evaluate(() => {
                const section = document.getElementById('moonlit-section-chat-ripple');
                const box = section.getBoundingClientRect();
                return { shown: section.checkVisibility(), open: section.classList.contains('expanded'), top: Math.round(box.top), high: innerHeight };
            });
            await shot('options');
            if (!at.shown || !at.open || at.top < 0 || at.top > at.high * 0.6) fail(at);
        });

        await step('Its page leaves out what Pocket Tavern draws, and says so', async () => {
            const page_ = await page.evaluate(() => {
                const gone = ['cts-customTopBarColor-text', 'cts-checkbox-disableTopMenuAnimation', 'cts-checkbox-forceFixedMenuHeight', 'cts-checkbox-enableMobile-send_form'];
                document.querySelectorAll('.moonlit-section-content').forEach(item => { item.dataset.was = item.style.display; item.style.display = 'block'; });
                document.querySelectorAll('.moonlit-tab-content').forEach(item => item.classList.add('active'));
                const shown = gone.filter(id => document.getElementById(id)?.closest('.theme-setting-item').checkVisibility());
                return { shown, note: !!document.querySelector('#pt_moonlit_note')?.checkVisibility(), popout: !!document.getElementById('moonlit_settings_popout_button')?.checkVisibility() };
            });
            if (page_.shown.length || !page_.note || page_.popout) fail(page_);
        });

        await step('Its options are switches you can see, and so is every empty checkbox in the app', async () => {
            const look = () => page.evaluate(() => {
                const edge = box => { const style = getComputedStyle(box); return style.borderTopStyle !== 'none' && parseFloat(style.borderTopWidth) > 0 || !/, 0\)$|^transparent$/.test(style.backgroundColor); };
                const own = [...document.querySelectorAll('.moonlit-section-content input[type="checkbox"]')];
                const every = [...document.querySelectorAll('.drawer-content input[type="checkbox"]:not(:checked)')].filter(box => box.checkVisibility());
                return { own: own.length, switches: own.filter(box => box.matches('.pt-switch') && (edge(box) || !box.checkVisibility())).length, looked: every.length, unseen: every.filter(box => !edge(box)).map(box => box.id || box.name).slice(0, 8) };
            });
            const seen = await look();
            for (const id of ['rightNavHolder', 'extensions-settings-button', 'ai-config-button']) {
                await page.evaluate(want => T.pages.openPage(want), id);
                await page.waitForTimeout(600);
                seen.unseen.push(...(await look()).unseen);
            }
            if (!seen.own || !seen.looked || seen.own !== seen.switches || seen.unseen.length) fail(seen);
        });

        await step('Appearance has its colour as an accent, which follows it', async () => {
            await openPage(page, 'pt-appearance');
            await page.evaluate(() => document.querySelector('#pt-page .pt-swatch[aria-label="Moonlit Echoes"]').click());
            const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pt-accent').trim().toLowerCase());
            await page.waitForTimeout(300);
            const first = await accent();
            await setMoonlit(page, 'customThemeColor', '#dc5a28');
            const second = await accent();
            if (first === second) fail({ first, second });
            await shot('appearance');
        });

        await step('A preset file goes in through Import, and Preset switches between them', async () => {
            const before = await page.evaluate(() => MoonlitEchoesTheme.presets.getActive().name);
            const text = JSON.stringify({ moonlitEchoesPreset: true, presetVersion: '1.0', presetName: 'Test Harbour', settings: { ...saved.theirs.presets?.[before], customThemeColor: 'rgba(40, 160, 120, 1)' } });
            await tapRow(page, 'Import');
            await page.waitForFunction(() => document.querySelector('#pt-sheet'), null, { timeout: 4000 });
            const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 6000 }), page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-menu-row')].find(row => /file/i.test(row.textContent)).click())]);
            await chooser.setFiles({ name: '[Moonlit] Test Harbour.json', mimeType: 'application/json', buffer: Buffer.from(text) });
            await page.waitForFunction(() => Object.keys(MoonlitEchoesTheme.presets.getAll()).includes('Test Harbour'), null, { timeout: 6000 }).catch(() => fail('the preset was not added'));
            await page.waitForTimeout(800);
            await openPage(page, 'pt-display');
            await tapRow(page, 'Preset');
            await page.waitForTimeout(500);
            await page.evaluate(name => [...document.querySelectorAll('.pt-sheet-open [role="menuitemradio"], #pt-sheet .pt-menu-row, .pt-popover .pt-menu-row')].find(row => row.textContent.includes(name)).click(), before);
            await page.waitForFunction(name => MoonlitEchoesTheme.presets.getActive().name === name, before, { timeout: 5000 }).catch(() => fail('Preset did not switch'));
        });

        await step('Its row in the wand menu opens its page, not an empty window', async () => {
            await page.evaluate(() => [...document.querySelectorAll('#extensionsMenu .list-group-item')].find(row => row.querySelector(':scope > .fa-moon')).click());
            await page.waitForFunction(() => document.querySelector('.moonlit-tabs')?.checkVisibility(), null, { timeout: 6000 }).catch(() => {});
            await page.waitForTimeout(300);
            const state = await page.evaluate(() => ({ page: !!document.querySelector('.moonlit-tabs')?.checkVisibility(), popout: !!document.querySelector('#moonlit_settings_popout')?.checkVisibility() }));
            if (!state.page || state.popout) fail(state);
        });

        await step('Off leaves it as it was', async () => {
            await turn(page, false);
            const left = await page.evaluate(() => ({ mark: document.documentElement.dataset.ptMoonlit, colors: document.getElementById('pt-moonlit-colors') ? '' : undefined, note: !!document.getElementById('pt_moonlit_note'), aside: document.querySelectorAll('[data-pt-off]').length + document.querySelectorAll('.moonlit-section-content .pt-switch').length, style: document.getElementById('chat_display').value }));
            await shot('off');
            if (left.mark !== undefined || left.colors !== undefined || left.note || left.aside || left.style !== '6') fail(left);
        });

        await step('No errors from Pocket Tavern', async () => { if (errors.length) fail(errors.join(' | ')); });
    } catch (error) {
        failed++;
        console.log(`  ✗ ${layout}: ${String(error?.message ?? error).split('\n')[0]}`);
    } finally {
        if (saved) {
            await page.evaluate(async ([key, was]) => {
                const context = SillyTavern.getContext();
                const select = document.getElementById('chat_display');
                select.value = was.style;
                select.dispatchEvent(new Event('change', { bubbles: true }));
                for (const [name, value] of [['mobileUI', was.ours], [key, was.theirs]]) {
                    const now = context.extensionSettings[name];
                    for (const item of Object.keys(now)) if (!(item in value)) delete now[item];
                    Object.assign(now, value);
                }
                context.saveSettingsDebounced();
            }, [KEY, saved]).catch(() => {});
            await page.waitForTimeout(2000);
        }
        await context.close();
    }
}
await browser.close();
console.log(failed ? `${failed} step(s) failed` : 'All Moonlit Echoes steps passed');
process.exit(failed ? 1 : 0);
