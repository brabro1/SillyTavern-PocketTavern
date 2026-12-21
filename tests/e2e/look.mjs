// Making Pocket Tavern your own (DESIGN.md → Settings inventory: Appearance, Messages, Interface, Your CSS), on a phone
// and on desktop: Edges and Corners on Interface, a theme made from one colour on Appearance and edited live, export and
// import, your CSS (applied, switched off, kept last), the chat and tab-label choices, deleting a theme from its editor,
// the Picture first style (the large card, the chat's cover, both gone when it is off),
// and nothing left behind when Pocket Tavern turns off.
// Test SillyTavern only; everything it makes is removed and the settings are put back in a `finally`.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/look.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8123';
const OUT = 'results/look';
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
    const state = await page.evaluate(() => ({ page: document.getElementById('pt-page')?.dataset.page ?? '', sheet: !!document.getElementById('pt-sheet'), theme: SillyTavern.getContext().extensionSettings.mobileUI.theme }));
    throw new Error(`${label}: ${JSON.stringify(state)}`);
});

const tapRow = title => {
    const row = [...document.querySelectorAll('#pt-page .pt-list-row')].find(item => item.querySelector('.pt-list-row-title')?.textContent === title);
    (row?.matches('button') ? row : row?.querySelector('.pt-list-row-main'))?.click();
};
const tapMenu = label => [...document.querySelectorAll('#pt-sheet .pt-menu-row')].find(row => row.textContent.includes(label))?.click();
const onPage = (page, id) => waitFor(page, id, want => document.getElementById('pt-page')?.dataset.page === want, id);
/** Back to the Settings hub, from any depth. */
const toHub = async page => {
    for (let i = 0; i < 5 && await page.evaluate(() => document.getElementById('pt-page')?.dataset.page !== 'pt-settings'); i++) {
        // The page's own back arrow, on both layouts: Escape is left to a focused code box.
        await page.locator('#pt-appbar .pt-ab-back').click();
        await page.waitForTimeout(350);
    }
    await onPage(page, 'pt-settings');
};
const css = (page, name) => page.evaluate(variable => getComputedStyle(document.documentElement).getPropertyValue(variable).trim(), name);

for (const layout of ['phone', 'desktop']) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    console.log(`${layout}:`);
    let saved = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(4000);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        saved = await page.evaluate(() => {
            const s = SillyTavern.getContext().extensionSettings.mobileUI;
            const keys = ['uiStyle', 'themeBackdrop', 'adaptiveAccent', 'theme', 'customThemes', 'userCss', 'edges', 'depth', 'corners', 'uiFont', 'uiFontName', 'chatAvatars', 'avatarSize', 'chatNames', 'msgSpacing', 'tabLabels'];
            return JSON.parse(JSON.stringify(Object.fromEntries(keys.map(key => [key, s[key]]))));
        });
        await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); document.querySelector('.pt-tab[data-tab="pt-settings"]')?.click(); });
        await onPage(page, 'pt-settings');

        await step('Settings → Interface opens with shape and depth', async () => {
            await page.evaluate(tapRow, 'Interface');
            await onPage(page, 'pt-interface');
            await page.waitForTimeout(400);
            const headers = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-header')].map(item => item.textContent));
            for (const want of ['Edges', 'Corners', 'Depth']) if (!headers.includes(want)) throw new Error(`missing ${want}: ${headers.join(', ')}`);
            await page.screenshot({ path: `${OUT}/${layout}-interface.png` });
        });

        await step('Edges: None draws no outline on a group; Lines bring it back', async () => {
            const look = () => page.evaluate(() => {
                const group = document.querySelector('#pt-page .pt-list-group');
                const style = getComputedStyle(group);
                return { lines: document.documentElement.classList.contains('pt-edges-lines'), border: getComputedStyle(document.documentElement).getPropertyValue('--pt-border').trim(), shadow: style.boxShadow };
            });
            // Start from None whatever was saved before.
            await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-segment')].find(item => item.dataset.value === 'shadows')?.click());
            await waitFor(page, 'Shadows', () => !document.documentElement.classList.contains('pt-edges-lines'));
            const shadows = await look();
            if (shadows.lines || shadows.border !== 'transparent') throw new Error(`None: ${JSON.stringify(shadows)}`);
            await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-segment')].find(item => item.dataset.value === 'lines')?.click());
            await waitFor(page, 'Lines', () => document.documentElement.classList.contains('pt-edges-lines'));
            const lines = await look();
            if (lines.border === 'transparent' || !lines.border) throw new Error(`Lines: ${JSON.stringify(lines)}`);
            await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-segment')].find(item => item.dataset.value === 'shadows')?.click());
            await waitFor(page, 'Shadows again', () => !document.documentElement.classList.contains('pt-edges-lines'));
        });

        await step('Corners set --pt-radius and the small radius with it', async () => {
            await page.evaluate(() => {
                const range = document.querySelector('#pt-page input[type="range"]');
                range.value = '22';
                range.dispatchEvent(new Event('input', { bubbles: true }));
                range.dispatchEvent(new Event('change', { bubbles: true }));
            });
            await waitFor(page, 'radius 22', () => getComputedStyle(document.documentElement).getPropertyValue('--pt-radius').trim() === '22px');
            const small = await css(page, '--pt-radius-sm');
            if (parseFloat(small) < 17 || parseFloat(small) > 20) throw new Error(`--pt-radius-sm ${small}`);
        });

        let themeId = '';
        await step('Appearance → New theme from one colour: used at once, opened in the editor, every colour with its value', async () => {
            await toHub(page);
            await page.evaluate(tapRow, 'Appearance');
            await onPage(page, 'pt-appearance');
            await page.evaluate(tapRow, 'New theme');
            await waitFor(page, 'New theme sheet', () => !!document.querySelector('#pt-sheet .pt-menu-row'));
            await page.evaluate(tapMenu, 'From one colour');
            await page.waitForTimeout(600);
            await page.evaluate(tapMenu, 'Rose');
            await onPage(page, 'pt-theme-edit');
            await page.waitForTimeout(500);
            const info = await page.evaluate(() => ({
                theme: SillyTavern.getContext().extensionSettings.mobileUI.theme,
                rows: document.querySelectorAll('#pt-page .pt-color-row').length,
                pills: [...document.querySelectorAll('#pt-page .pt-contrast')].map(pill => pill.textContent),
                accent: getComputedStyle(document.documentElement).getPropertyValue('--pt-accent').trim(),
            }));
            themeId = info.theme;
            if (!/^custom:/.test(info.theme) || info.rows !== 10 || info.pills.length !== 6 || info.pills.some(text => !/^\d+\.\d:1$/.test(text))) throw new Error(JSON.stringify(info));
            await page.screenshot({ path: `${OUT}/${layout}-editor.png` });
        });

        await step('Editing a colour shows at once, is saved, and a hex typed by hand works too', async () => {
            await page.evaluate(() => {
                const input = document.querySelector('#pt-page .pt-color-row[data-role="accent"] input[type="color"]');
                input.value = '#22aa66';
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
            });
            await waitFor(page, 'accent applied', () => getComputedStyle(document.documentElement).getPropertyValue('--pt-accent').trim().toLowerCase() === '#22aa66');
            await page.evaluate(() => {
                const field = document.querySelector('#pt-page .pt-color-row[data-role="quote"] .pt-hex-field');
                field.value = 'f0c';
                field.dispatchEvent(new Event('change', { bubbles: true }));
            });
            const stored = await page.evaluate(id => SillyTavern.getContext().extensionSettings.mobileUI.customThemes.find(theme => theme.id === id), themeId);
            if (stored?.accent !== '#22aa66' || stored?.quote !== '#ff00cc') throw new Error(JSON.stringify(stored));
        });

        await step('Export and import: a theme comes back as a new one, user names stay text', async () => {
            const result = await page.evaluate(async id => {
                const script = [...document.querySelectorAll('script[src*="/third-party/"][src$="/index.js"]')].find(item => /PocketTavern/i.test(item.src)) ?? document.querySelector('script[src*="/third-party/"][src$="/index.js"]');
                const { exportTheme, parseImport } = (await import(new URL('testing.js', script.src).href)).customize;
                const theme = SillyTavern.getContext().extensionSettings.mobileUI.customThemes.find(item => item.id === id);
                const text = exportTheme({ ...theme, name: '<img src=x onerror=alert(1)>' });
                const back = parseImport(text);
                const junk = parseImport('{"hello": 1}');
                return { count: back?.themes.length, newId: back?.themes[0]?.id !== id, name: back?.themes[0]?.name, accent: back?.themes[0]?.accent, junk };
            }, themeId);
            if (result.count !== 1 || !result.newId || result.accent !== '#22aa66' || result.junk) throw new Error(JSON.stringify(result));
        });

        await step('Your CSS: an example applies, stays last in the head, and its switch takes it off', async () => {
            await toHub(page);
            await page.evaluate(tapRow, 'Your CSS');
            await onPage(page, 'pt-css');
            await page.evaluate(tapRow, 'Names in the accent colour');
            await onPage(page, 'pt-code');
            await page.waitForTimeout(400);
            await page.screenshot({ path: `${OUT}/${layout}-code.png` });
            const on = await page.evaluate(() => {
                const style = document.getElementById('pt-user-css');
                return { has: !!style?.textContent.includes('.name_text'), last: document.head.lastElementChild === style };
            });
            if (!on.has || !on.last) throw new Error(JSON.stringify(on));
            await page.locator('.pt-code-box').press('End');
            await page.locator('.pt-code-box').type('\n.pt-test-rule { order: 3; }');
            await waitFor(page, 'typed CSS applied', () => document.getElementById('pt-user-css')?.textContent.includes('.pt-test-rule'));
            await page.locator('#pt-appbar .pt-ab-back').click();
            await onPage(page, 'pt-css');
            // The snippet just added, by its name: snippets already saved on this SillyTavern come first.
            await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-snippet-row')].find(row => row.textContent.includes('Names in the accent colour'))?.querySelector('.pt-toggle')?.click());
            await waitFor(page, 'switched off', () => !document.getElementById('pt-user-css')?.textContent.includes('.name_text'));
            await page.screenshot({ path: `${OUT}/${layout}-css.png` });
        });

        await step('Avatars, names and tab labels follow their choices', async () => {
            await page.evaluate(() => {
                const s = SillyTavern.getContext().extensionSettings.mobileUI;
                Object.assign(s, { chatAvatars: 'hide', chatNames: false, msgSpacing: 'roomy', tabLabels: 'never' });
            });
            await toHub(page);
            await page.evaluate(tapRow, 'Interface');
            await onPage(page, 'pt-interface');
            // One choice through the page, which applies them all.
            await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-segment')].find(item => item.dataset.value === 'deep')?.click());
            await page.waitForTimeout(400);
            const marks = await page.evaluate(() => ({ ...document.documentElement.dataset, label: getComputedStyle(document.querySelector('.pt-tab .pt-tab-label') ?? document.body).display }));
            if (marks.ptAvatars !== 'hide' || marks.ptNames !== 'hide' || marks.ptSpacing !== 'roomy' || marks.ptDepth !== 'deep') throw new Error(JSON.stringify(marks));
            if (phone && marks.label !== 'none') throw new Error(`tab label still shows: ${marks.label}`);
        });

        await step("Deleting the theme in use from its editor's ⋯ asks first and falls back to Pocket", async () => {
            await page.evaluate(() => {
                const s = SillyTavern.getContext().extensionSettings.mobileUI;
                Object.assign(s, { chatAvatars: 'show', chatNames: true, msgSpacing: 'normal', tabLabels: 'always', depth: 'soft' });
            });
            await toHub(page);
            await page.evaluate(tapRow, 'Appearance');
            await onPage(page, 'pt-appearance');
            const name = await page.evaluate(id => SillyTavern.getContext().extensionSettings.mobileUI.customThemes.find(theme => theme.id === id)?.name, themeId);
            await page.evaluate(tapRow, `Edit ${name}`);
            await onPage(page, 'pt-theme-edit');
            await page.locator('#pt-page .pt-theme-name-row .pt-icon-button').click();
            await waitFor(page, 'theme menu', () => !!document.querySelector('#pt-sheet .pt-menu-row'));
            await page.evaluate(tapMenu, 'Delete');
            await page.waitForSelector('dialog[open] .popup-button-ok', { timeout: 5000 });
            const question = await page.evaluate(() => document.querySelector('dialog[open] .popup-content')?.textContent ?? '');
            if (!/Delete the theme/.test(question)) throw new Error(question);
            await page.click('dialog[open] .popup-button-ok');
            await waitFor(page, 'theme removed', id => {
                const s = SillyTavern.getContext().extensionSettings.mobileUI;
                return s.theme === 'pocket' && !s.customThemes.some(theme => theme.id === id);
            }, themeId);
            await onPage(page, 'pt-appearance');
        });

        await step("Picture first: the last chat is one large picture, a character's page starts with theirs, and the chat has it behind the header", async () => {
            // A chat background would take the cover's place (the theme's own background is put back by this file's finally).
            await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.themeBackdrop = true; });
            const pick = value => page.evaluate(want => [...document.querySelectorAll('#pt-page .pt-segment')].find(item => item.dataset.value === want)?.click(), value);
            await pick('pictures');
            await waitFor(page, 'the style', () => document.documentElement.dataset.ptStyle === 'pictures' && SillyTavern.getContext().extensionSettings.mobileUI.adaptiveAccent === true);
            // Chats: one large card, on desktop beside the panel (never twice), and it opens that chat.
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="chat"]').click());
            await waitFor(page, 'the large card', () => [...document.querySelectorAll('.pt-hero-card')].filter(card => card.getBoundingClientRect().height > 200).length === 1, null, 12000);
            await page.waitForTimeout(400);
            await page.screenshot({ path: `${OUT}/${layout}-pictures-chats.png` });
            // A character with a picture: their page, then their chat.
            await page.evaluate(async () => {
                const c = SillyTavern.getContext();
                await c.selectCharacterById(c.characters.findIndex(item => item.name === 'Seraphina'));
            });
            await waitFor(page, 'the cover', () => document.querySelector('#pt-chat-cover img')?.naturalWidth > 0 && document.documentElement.classList.contains('pt-cover'), null, 12000);
            const cover = await page.evaluate(() => {
                const layer = document.getElementById('pt-chat-cover');
                const box = layer.getBoundingClientRect();
                const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
                return { inChat: !!layer.closest('#chat'), taps: !!hit?.closest('#pt-chat-cover'), hidden: layer.getAttribute('aria-hidden') };
            });
            if (cover.inChat || cover.taps || cover.hidden !== 'true') throw new Error(JSON.stringify(cover));
            await page.waitForTimeout(400);
            await page.screenshot({ path: `${OUT}/${layout}-pictures-chat.png` });
            // Closing the chat takes it away; so does going back to Quiet.
            await page.evaluate(() => import('/script.js').then(module => module.closeCurrentChat()));
            await waitFor(page, 'no cover without a chat', () => !document.getElementById('pt-chat-cover') && !document.documentElement.classList.contains('pt-cover'));
        });

        await step('Turning Pocket Tavern off leaves none of your look behind', async () => {
            await page.evaluate(() => {
                const s = SillyTavern.getContext().extensionSettings.mobileUI;
                s.userCss = [{ id: 'css-test', name: 'Test', on: true, css: '.pt-test-rule { order: 1; }' }];
            });
            await page.evaluate(() => { const select = document.getElementById('pt_mode'); select.value = 'never'; select.dispatchEvent(new Event('change', { bubbles: true })); });
            await waitFor(page, 'off', () => !document.documentElement.classList.contains('pt-on'));
            await page.waitForTimeout(400);
            const left = await page.evaluate(() => ({
                styles: ['pt-user-css', 'pt-look-css', 'pt-chat-cover'].filter(id => document.getElementById(id)),
                attrs: Object.keys(document.documentElement.dataset).filter(key => /^pt(Style|Edges|Depth|Avatars|AvatarSize|Names|Spacing|TabLabels)$/.test(key)),
                lines: ['pt-edges-lines', 'pt-cover'].some(name => document.documentElement.classList.contains(name)),
            }));
            await page.evaluate(() => { const select = document.getElementById('pt_mode'); select.value = 'auto'; select.dispatchEvent(new Event('change', { bubbles: true })); });
            await waitFor(page, 'on again', () => document.documentElement.classList.contains('pt-on'), null, 15000);
            if (left.styles.length || left.attrs.length || left.lines) throw new Error(JSON.stringify(left));
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        if (saved) {
            await page.evaluate(values => {
                const s = SillyTavern.getContext().extensionSettings.mobileUI;
                for (const [key, value] of Object.entries(values)) {
                    if (value === undefined) delete s[key];
                    else s[key] = value;
                }
                const select = document.getElementById('pt_theme');
                if (select) { select.value = values.theme; select.dispatchEvent(new Event('change', { bubbles: true })); }
                SillyTavern.getContext().saveSettingsDebounced();
            }, saved).catch(() => {});
        }
        await page.waitForTimeout(2500);
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
