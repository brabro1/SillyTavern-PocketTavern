// The Settings place (DESIGN.md → Key screens → Settings; Settings inventory), on a phone and on desktop:
// flat depth-1 Settings overview (Search settings, Pocket Tavern group, SillyTavern sections directly),
// Appearance, Pocket Tavern switches (including Persona button in message box), Personas (Global Settings
// toggle rows, card Edit button, sidebar-integrated sheets on desktop), Universal Full-Screen Editor (⛶),
// Extensions list, and Sync across devices. Every setting changed is restored. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/settings.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/settings';
mkdirSync(OUT, { recursive: true });
const VERSION = JSON.parse(readFileSync(new URL('../../manifest.json', import.meta.url), 'utf8')).version;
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
    const state = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', real: document.getElementById('pt-page')?.dataset.page ?? '', sheet: !!document.getElementById('pt-sheet'), fs: !!document.getElementById('pt-fs-editor') }));
    throw new Error(`${label}: ${JSON.stringify(state)}`);
});

const rowTitles = () => [...document.querySelectorAll('#pt-page .pt-list-row')].filter(row => !row.hidden).map(row => row.querySelector('.pt-list-row-title')?.textContent);
const tapRow = title => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === title)?.click();

const openSettings = async page => {
    await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); });
    await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-settings"]').click());
    await waitFor(page, 'Settings', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
};
const openOwn = async (page, title, id) => {
    await page.evaluate(tapRow, title);
    await waitFor(page, title, want => document.getElementById('pt-page')?.dataset.page === want, id);
    await page.waitForTimeout(400);
};
const back = async (page, phone) => {
    if (phone) await page.locator('#pt-appbar .pt-ab-back').click();
    else {
        for (let i = 0; i < 3 && await page.evaluate(() => document.getElementById('pt-page')?.dataset.page !== 'pt-settings'); i++) {
            await page.keyboard.press('Escape');
            await page.waitForTimeout(250);
        }
    }
    await waitFor(page, 'back to Settings', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
};
const filter = (page, text) => page.locator('#pt-page .pt-search-box-input').fill(text).then(() => page.waitForTimeout(350));

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/Mobile-UI|PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    console.log(`${layout}:`);
    let saved = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(5000);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        saved = await page.evaluate(() => { const s = SillyTavern.getContext().extensionSettings.mobileUI; return { theme: s.theme, stTheme: s.stTheme, accentColor: s.accentColor ?? '', adaptiveAccent: !!s.adaptiveAccent, bgDim: Number(s.bgDim) || 0, chatLook: s.chatLook ?? 'quiet', readingFont: s.readingFont ?? 'system', modernFont: s.modernFont ?? true, textSize: s.textSize ?? 'normal', jumpButton: s.jumpButton, personaButton: s.personaButton ?? true, extensionsTab: !!s.extensionsTab, lorebookUi: s.lorebookUi ?? 'both' }; });
        await openSettings(page);
        await page.waitForTimeout(350);
        await page.screenshot({ path: `${OUT}/${layout}-hub.png` });

        await step('flat depth-1 Settings hub: Search settings, Pocket Tavern group, and every SillyTavern section directly', async () => {
            const info = await page.evaluate(() => ({
                searchBtn: !!document.querySelector('#pt-page .pt-setting-search input[type="search"]'),
                searchHeight: document.querySelector('#pt-page .pt-setting-search .pt-search-box')?.getBoundingClientRect().height ?? 0,
                titles: [...document.querySelectorAll('#pt-page .pt-list-row')].filter(r => !r.hidden).map(r => r.querySelector('.pt-list-row-title')?.textContent),
            }));
            if (!info.searchBtn) throw new Error('missing the Search settings field');
            // It once shrank to 24px: the page body is a flex column and nothing stopped it shrinking.
            if (info.searchHeight < 44) throw new Error(`Search settings is ${info.searchHeight}px tall`);
            const expected = phone
                ? ['Appearance', 'Messages', 'Interface', 'Your CSS', 'Pocket Tavern', 'About', 'Personas', 'Extensions', 'Look', 'Display', 'Chat', 'Characters', 'Sounds and more', 'STscript']
                : ['Appearance', 'Messages', 'Interface', 'Your CSS', 'Pocket Tavern', 'About', 'Look', 'Display', 'Chat', 'Characters', 'Sounds and more', 'STscript'];
            const order = expected.map(title => info.titles.indexOf(title));
            if (order.some(at => at === -1) || order.some((at, i) => i && at < order[i - 1])) throw new Error(JSON.stringify(info.titles));
            // SillyTavern's Custom CSS is on Your CSS, not listed twice (DESIGN.md → Settings inventory).
            if (info.titles.includes('Custom CSS')) throw new Error(`Custom CSS is listed in the hub: ${JSON.stringify(info.titles)}`);
            const icons = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row')]
                .filter(row => row.closest('.pt-list-section')?.querySelector('.pt-list-header')?.textContent !== 'Extension menus')
                .map(row => row.querySelector('svg')?.innerHTML ?? ''));
            const twice = icons.filter((icon, index) => icon && icons.indexOf(icon) !== index);
            if (twice.length) throw new Error(`${twice.length} Settings rows share an icon`);
            if (!phone && (info.titles.includes('Personas') || info.titles.includes('Extensions'))) {
                throw new Error(`Desktop Settings should not duplicate rail routes: ${JSON.stringify(info.titles)}`);
            }
        });

        await step('Search settings searches as you type: results take the place of the rows, a result jumps to its setting', async () => {
            const field = page.locator('#pt-page .pt-setting-search input');
            await field.click();
            await field.fill('font scale');
            await waitFor(page, 'results in place', () => document.querySelectorAll('#pt-page .pt-setting-search-hits .pt-menu-row').length > 0);
            const shown = await page.evaluate(() => ({
                sheet: !!document.getElementById('pt-sheet'),
                rows: [...document.querySelectorAll('#pt-page .pt-list-section')].filter(section => section.getClientRects().length).length,
            }));
            if (shown.sheet || shown.rows) throw new Error(`the results did not take the rows' place: ${JSON.stringify(shown)}`);
            await page.screenshot({ path: `${OUT}/${layout}-search.png` });
            await field.fill('');
            await waitFor(page, 'the rows again', () => [...document.querySelectorAll('#pt-page .pt-list-section')].some(section => section.getClientRects().length) && !document.querySelector('#pt-page .pt-setting-search-hits .pt-menu-row'));
            await field.fill('font scale');
            await waitFor(page, 'results again', () => !!document.querySelector('#pt-page .pt-setting-search-hits .pt-menu-row'));
            await page.locator('#pt-page .pt-setting-search-hits .pt-menu-row').first().click();
            await waitFor(page, 'the setting', () => document.documentElement.dataset.ptPage === 'user-settings-button' && !!document.querySelector('.pt-flash'));
            await page.evaluate(() => document.querySelector('#pt-appbar .pt-ab-back')?.click());
            await waitFor(page, 'back on Settings', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
            if (await page.evaluate(() => document.querySelector('#pt-page .pt-setting-search input')?.value)) throw new Error('the field kept its text');
        });

        await step('SillyTavern Settings sections are flat rows with their sections as one tab switch, and Back returns straight to Settings', async () => {
            await page.evaluate(tapRow, 'Display');
            await waitFor(page, 'Display section open', () => document.documentElement.dataset.ptPage === 'user-settings-button' && document.getElementById('user-settings-block')?.dataset.ptView === 'display');
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${OUT}/${layout}-st-display.png` });
            const displayInfo = await page.evaluate(() => {
                const pills = [...document.querySelectorAll('#user-settings-block .pt-sec-pill')];
                const card = document.querySelector('#user-settings-block-content [data-pt-sec="display"]:not(.pt-sec-off):not(h4)');
                return {
                    title: document.querySelector('#pt-appbar .pt-ab-title')?.textContent,
                    pillCount: pills.length,
                    activePill: pills.find(p => p.classList.contains('pt-sec-pill--on'))?.dataset.sec ?? '',
                    cardBg: card ? getComputedStyle(card).backgroundColor : '',
                };
            });
            if (displayInfo.title !== 'Display' || displayInfo.pillCount < 6 || displayInfo.activePill !== 'display' || displayInfo.cardBg !== 'rgba(0, 0, 0, 0)') {
                throw new Error(JSON.stringify(displayInfo));
            }
            // Jump straight to Look via the quick pill bar without going Back, and verify redundant controls stay hidden.
            await page.locator('#user-settings-block .pt-sec-pill[data-sec="look"]').click();
            await waitFor(page, 'Look section via pill', () => document.getElementById('user-settings-block')?.dataset.ptView === 'look');
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${OUT}/${layout}-st-look.png` });
            const hiddenAudit = await page.evaluate(() => ({
                blurHidden: getComputedStyle(document.getElementById('blur_strength').closest('.flexBasis48p')).display === 'none',
                fastUiHidden: getComputedStyle(document.querySelector('label[for="fast_ui_mode"]')).display === 'none',
                compactInputHidden: getComputedStyle(document.querySelector('label[for="compact_input_area"]')).display === 'none',
                expandActionsHidden: getComputedStyle(document.querySelector('label[for="expandMessageActions"]')).display === 'none',
                lookCardClean: getComputedStyle(document.getElementById('UI-presets-block')).borderTopWidth === '0px',
            }));
            if (!hiddenAudit.blurHidden || !hiddenAudit.fastUiHidden || !hiddenAudit.compactInputHidden || !hiddenAudit.expandActionsHidden || !hiddenAudit.lookCardClean) {
                throw new Error(`settings audit failed: ${JSON.stringify(hiddenAudit)}`);
            }
            // Jump to Custom CSS via pill and verify the paused Custom CSS banner appears with 1-tap enable.
            await page.locator('#user-settings-block .pt-sec-pill[data-sec="css"]').click();
            await waitFor(page, 'Custom CSS via pill', () => document.getElementById('user-settings-block')?.dataset.ptView === 'css');
            await page.waitForTimeout(250);
            await page.screenshot({ path: `${OUT}/${layout}-st-css.png` });
            const hasCssNote = await page.evaluate(() => !!document.getElementById('pt_css_note'));
            if (!hasCssNote) throw new Error('expected #pt_css_note banner while Pocket Tavern theme pauses Custom CSS');
            await back(page, phone);
        });

        await step('Appearance: theme cards (including Obsidian Gold, Velvet, Sepia Book), accent swatches and Background dim work', async () => {
            await openOwn(page, 'Appearance', 'pt-appearance');
            await page.screenshot({ path: `${OUT}/${layout}-appearance.png` });
            const cards = await page.evaluate(() => ({
                count: document.querySelectorAll('#pt-page .pt-themes:not(.pt-themes-st) .pt-theme-card').length,
                on: document.querySelectorAll('#pt-page .pt-theme-on').length,
                luxury: ['obsidian-gold', 'velvet', 'sepia-book'].every(id => !!document.querySelector(`#pt-page .pt-theme-card[data-theme="${id}"]`)),
                swatches: document.querySelectorAll('#pt-page .pt-swatch').length,
                dimSlider: !!document.querySelector('#pt-page .pt-dim-setting input[type="range"]'),
            }));
            if (cards.count < 17 || cards.on !== 1 || !cards.luxury || cards.swatches < 9 || !cards.dimSlider) throw new Error(JSON.stringify(cards));
            const other = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-themes:not(.pt-themes-st) .pt-theme-card')].find(card => !card.classList.contains('pt-theme-on')).dataset.theme);
            await page.locator(`#pt-page .pt-theme-card[data-theme="${other}"]`).click();
            await waitFor(page, 'the theme picked', want => SillyTavern.getContext().extensionSettings.mobileUI.theme === want && document.querySelector('#pt-page .pt-theme-on')?.dataset.theme === want, other);
            await page.locator('#pt-page .pt-swatch[data-accent="gold"]').click();
            await waitFor(page, 'gold accent picked', () => SillyTavern.getContext().extensionSettings.mobileUI.accentColor === 'gold');
            await page.locator('#pt-page .pt-swatch--default').click();
            await waitFor(page, 'default accent restored', () => SillyTavern.getContext().extensionSettings.mobileUI.accentColor === '');
        });

        await step('Appearance starts with the Style and the chat background and holds only colours and themes; the rest is on Messages and Interface', async () => {
            const look = await page.evaluate(() => ({
                first: document.querySelector('#pt-page .pt-list-row-title')?.textContent,
                choices: [...document.querySelectorAll('#pt-page .pt-choice-setting .pt-list-header')].map(node => node.textContent),
            }));
            const groups = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-header')].map(node => node.textContent));
            for (const want of ['Your themes', 'Your whole look']) if (!groups.includes(want)) throw new Error(`no ${want}: ${JSON.stringify(groups)}`);
            if (look.first !== 'Chat background' || look.choices.join() !== 'Style') throw new Error(JSON.stringify(look));
            await back(page, phone);
            await openOwn(page, 'Messages', 'pt-display');
        });

        await step('Messages: Editorial look, Serif/Mono reading fonts and Text size save at once', async () => {
            const lookGroup = page.locator('#pt-page .pt-choice-setting', { hasText: 'Chat look' });
            await lookGroup.locator('.pt-segment[data-value="editorial"]').click();
            await waitFor(page, 'editorial look saved', () => SillyTavern.getContext().extensionSettings.mobileUI.chatLook === 'editorial' && document.documentElement.dataset.ptLook === 'editorial');
            await lookGroup.locator('.pt-segment[data-value="cards"]').click();
            await waitFor(page, 'cards look saved', () => SillyTavern.getContext().extensionSettings.mobileUI.chatLook === 'cards' && !document.documentElement.dataset.ptLook);
            await lookGroup.locator('.pt-segment[data-value="quiet"]').click();
            await waitFor(page, 'quiet look saved', () => document.documentElement.dataset.ptLook === 'quiet');
            const fontGroup = page.locator('#pt-page .pt-choice-setting', { hasText: 'Reading font' });
            await fontGroup.locator('.pt-segment[data-value="serif"]').click();
            await waitFor(page, 'serif font saved', () => SillyTavern.getContext().extensionSettings.mobileUI.readingFont === 'serif' && document.documentElement.dataset.ptFont === 'serif');
            await fontGroup.locator('.pt-segment[data-value="system"]').click();
            await waitFor(page, 'system font restored', () => SillyTavern.getContext().extensionSettings.mobileUI.readingFont === 'system' && !document.documentElement.dataset.ptFont);
            const next = saved.textSize === 'large' ? 'normal' : 'large';
            const group = page.locator('#pt-page .pt-choice-setting', { hasText: 'Text size' });
            // Issue #38: Extra small text size option applies data-pt-text="xs" and scales message text down.
            await group.locator('.pt-segment[data-value="xs"]').click();
            await waitFor(page, 'extra small text size saved', () => SillyTavern.getContext().extensionSettings.mobileUI.textSize === 'xs' && document.documentElement.dataset.ptText === 'xs');
            const xsScale = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pt-text-scale').trim());
            if (xsScale !== '0.84') throw new Error(`expected --pt-text-scale 0.84 for xs, got ${xsScale}`);
            await group.locator(`.pt-segment[data-value="${next}"]`).click();
            await waitFor(page, 'text size saved', want => SillyTavern.getContext().extensionSettings.mobileUI.textSize === want, next);
            if (await group.locator(`.pt-segment[data-value="${next}"]`).getAttribute('aria-checked') !== 'true') throw new Error('segment not shown as picked');
            // Labels break between words, never inside one ("SillyTave rn's", "Rectangl e").
            const clipped = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-choice-setting .pt-segment')].filter(segment => {
                const range = document.createRange();
                range.selectNodeContents(segment);
                const lines = new Set([...range.getClientRects()].map(rect => Math.round(rect.top)));
                const words = segment.textContent.replace(/\u00AD/g, '').trim().split(/\s+/).length;
                return segment.scrollWidth > segment.clientWidth + 1 || lines.size > Math.max(words, segment.textContent.includes('\u00AD') ? 2 : 1);
            }).map(segment => segment.textContent));
            if (clipped.length) throw new Error(`segments broken inside a word: ${JSON.stringify(clipped)}`);
        });

        await step('the filter hides what does not match, and says so when nothing does', async () => {
            await filter(page, 'spacing');
            // Read what is drawn, not the hidden attribute: the sections set their own display, which once beat [hidden].
            const drawn = element => !!element && getComputedStyle(element).display !== 'none' && element.getClientRects().length > 0;
            const shown = await page.evaluate(`[...document.querySelectorAll('#pt-page .pt-list-section')].filter(${drawn}).map(section => section.querySelector('.pt-list-header')?.textContent ?? '')`);
            if (shown.join() !== 'Message spacing') throw new Error(JSON.stringify(shown));
            await filter(page, 'zzzz');
            if (!await page.evaluate(`(${drawn})(document.querySelector('#pt-page .pt-filter-none'))`)) throw new Error('no "Nothing matches that."');
            await filter(page, '');
            // The switches about how messages look live here, not on Pocket Tavern.
            const titles = await page.evaluate(rowTitles);
            for (const want of ['Names on messages', 'Model on replies', 'Short timestamps', 'Day dividers', 'Fold long messages']) if (!titles.includes(want)) throw new Error(`no ${want}: ${JSON.stringify(titles)}`);
            await back(page, phone);
        });

        await step('Interface: layout, shape and depth, font and motion, each set in one place', async () => {
            await openOwn(page, 'Interface', 'pt-interface');
            await page.screenshot({ path: `${OUT}/${layout}-interface.png` });
            const headers = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-header')].map(node => node.textContent));
            for (const want of ['Layout', 'Density', 'Edges', 'Corners', 'Depth', 'Animations']) if (!headers.includes(want)) throw new Error(`no ${want}: ${JSON.stringify(headers)}`);
            if (headers.includes('Tab labels') === !phone) throw new Error(`Tab labels on the wrong layout: ${JSON.stringify(headers)}`);
            await back(page, phone);
        });

        await step("Your CSS: SillyTavern's Custom CSS has its switch here and opens its own section, Back returns", async () => {
            await openOwn(page, 'Your CSS', 'pt-css');
            await page.screenshot({ path: `${OUT}/${layout}-your-css.png` });
            const before = await page.evaluate(() => !!SillyTavern.getContext().extensionSettings.mobileUI.stCustomCss);
            const row = page.locator('#pt-page .pt-list-row--toggle', { hasText: "Use it with Pocket Tavern's themes" });
            await row.locator('.pt-toggle').click();
            await waitFor(page, 'switch saved', want => !!SillyTavern.getContext().extensionSettings.mobileUI.stCustomCss === want, !before);
            await row.locator('.pt-toggle').click();
            await waitFor(page, 'switch back', want => !!SillyTavern.getContext().extensionSettings.mobileUI.stCustomCss === want, before);
            await page.evaluate(tapRow, "Open SillyTavern's Custom CSS");
            await waitFor(page, 'Custom CSS section', () => document.getElementById('user-settings-block')?.dataset.ptView === 'css');
            if (phone) await page.locator('#pt-appbar .pt-ab-back').click();
            else await page.keyboard.press('Escape');
            await waitFor(page, 'back on Your CSS', () => document.getElementById('pt-page')?.dataset.page === 'pt-css');
            await back(page, phone);
        });

        await step('Pocket Tavern: device line, Use SillyTavern for now, and every switch in groups (including Persona button)', async () => {
            await openOwn(page, 'Pocket Tavern', 'pt-pocket');
            await page.screenshot({ path: `${OUT}/${layout}-pocket-tavern.png` });
            const info = await page.evaluate(() => ({
                headers: [...document.querySelectorAll('#pt-page .pt-list-header')].map(node => node.textContent),
                switches: document.querySelectorAll('#pt-page .pt-list-row--toggle').length,
                titles: [...document.querySelectorAll('#pt-page .pt-list-row-title')].map(node => node.textContent),
            }));
            for (const header of ['Chat tools', 'Characters and lorebooks', 'Pictures', 'Navigation', 'Notifications and device', 'Updates']) {
                if (!info.headers.includes(header)) throw new Error(`no ${header}: ${JSON.stringify(info.headers)}`);
            }
            if (!info.titles.includes('Use it on this device') || !info.titles.includes('Persona button in message box')) throw new Error(JSON.stringify(info.titles));
            if (info.switches < 18) throw new Error(`only ${info.switches} switches`);
            if (info.titles.includes('Model on replies')) throw new Error('Model on replies is on Pocket Tavern as well as Messages');
        });

        await step('Persona button switch hides and restores the composer persona chip cleanly', async () => {
            await filter(page, 'persona button');
            const toggle = page.locator('#pt-page .pt-list-row--toggle:not([hidden]) .pt-toggle');
            // From either state (a test copy may have it off): off hides the chip, on brings it back.
            const shown = want => !!document.querySelector('.pt-persona-chip') === want && SillyTavern.getContext().extensionSettings.mobileUI.personaButton === want;
            const start = await page.evaluate(() => SillyTavern.getContext().extensionSettings.mobileUI.personaButton !== false);
            await toggle.click();
            await waitFor(page, `persona chip ${start ? 'hidden' : 'shown'}`, shown, !start);
            await toggle.click();
            await waitFor(page, `persona chip ${start ? 'restored' : 'hidden again'}`, shown, start);
        });

        await step('a switch saves at once and the Extensions panel follows', async () => {
            await filter(page, 'jump');
            const titles = await page.evaluate(rowTitles);
            if (titles.join() !== 'Jump to latest') throw new Error(JSON.stringify(titles));
            const before = await page.evaluate(() => SillyTavern.getContext().extensionSettings.mobileUI.jumpButton);
            await page.locator('#pt-page .pt-list-row--toggle:not([hidden]) .pt-toggle').click();
            await waitFor(page, 'saved', want => SillyTavern.getContext().extensionSettings.mobileUI.jumpButton === want && document.getElementById('pt_jump')?.checked === want, !before);
            if (await page.locator('#pt-page .pt-search-box-input').inputValue() !== 'jump') throw new Error('the filter was cleared');
            await back(page, phone);
        });

        await step('About: the version, updates and help', async () => {
            await openOwn(page, 'About', 'pt-about');
            await page.screenshot({ path: `${OUT}/${layout}-about.png` });
            const about = await page.evaluate(() => ({ version: document.querySelector('#pt-page .pt-about-version')?.textContent, titles: [...document.querySelectorAll('#pt-page .pt-list-row-title')].map(node => node.textContent) }));
            if (about.version !== `v${VERSION}`) throw new Error(JSON.stringify(about));
            const tauri = await page.evaluate(() => '__TAURITAVERN__' in window);
            for (const title of ["What's new", 'Update Pocket Tavern', 'Older versions', ...(tauri ? [] : ['SillyTavern updates']), 'Guide', 'GitHub', 'Report a problem']) {
                if (!about.titles.includes(title)) throw new Error(`no ${title}: ${JSON.stringify(about.titles)}`);
            }
            await back(page, phone);
        });

        await step('About → Older versions: every version, a question first, then this one steps aside and comes back as it was', async () => {
            // A visit of its own: SillyTavern's answers about extensions are played here, so nothing is downloaded or installed.
            const visit = await context.newPage();
            const tauri = await page.evaluate(() => '__TAURITAVERN__' in window);
            let installed = '';
            const asked = [];
            let stored = null;
            await visit.route('**/api/extensions/install', async route => {
                const body = route.request().postDataJSON();
                asked.push(body);
                installed = body.branch;
                await route.fulfill({ json: { version: installed, author: '', display_name: '', extensionPath: '' } });
            });
            await visit.route('**/api/extensions/delete', async route => {
                const was = installed;
                installed = '';
                await route.fulfill(was ? { body: 'ok' } : { status: 404, body: 'none' });
            });
            await visit.route('**/api/extensions/discover', async route => {
                const list = await (await route.fetch()).json();
                await route.fulfill({ json: installed ? [...list, { type: 'local', name: 'third-party/PocketTavern-Versions' }] : list });
            });
            await visit.route('**/third-party/PocketTavern-Versions/manifest.json', route => route.fulfill({ json: { display_name: 'Pocket Tavern', version: installed, author: '', loading_order: 1, requires: [], optional: [], js: 'index.js' } }));
            await visit.route('**/third-party/PocketTavern-Versions/index.js', route => route.fulfill({ contentType: 'text/javascript', body: "document.documentElement.dataset.ptOlder = '1'; const s = SillyTavern.getContext().extensionSettings; s.mobileUI = { theme: 'changed by the older one' };" }));
            // What is saved stays in this visit.
            await visit.route('**/api/settings/save', async route => { stored = route.request().postData(); await route.fulfill({ json: { result: 'ok' } }); });
            await visit.route('**/api/settings/get', async route => {
                const answer = await (await route.fetch()).json();
                await route.fulfill({ json: stored ? { ...answer, settings: stored } : answer });
            });
            const mine = () => visit.evaluate(() => JSON.stringify(SillyTavern.getContext().extensionSettings.mobileUI));
            try {
                await visit.goto(ST_URL, { waitUntil: 'domcontentloaded' });
                await waitFor(visit, 'ready', () => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length && !document.querySelector('.splash-screen'), null, 60000);
                await visit.waitForTimeout(3000);
                await openSettings(visit);
                await openOwn(visit, 'About', 'pt-about');
                await openOwn(visit, 'Older versions', 'pt-versions');
                await visit.screenshot({ path: `${OUT}/${layout}-older-versions.png` });
                const versions = await visit.evaluate(rowTitles);
                if (versions.length < 69 || versions.at(-1) !== '1.0.0' || versions.includes(VERSION)) throw new Error(`the list: ${versions.length}, last ${versions.at(-1)}`);
                // TauriTavern answers these questions itself, inside the page: its own check is done by hand (docs/development.md).
                if (tauri) return;
                const before = await mine();
                await visit.evaluate(tapRow, '2.10.0');
                await waitFor(visit, 'the question', () => !!document.querySelector('dialog[open] .popup-button-ok'));
                await visit.screenshot({ path: `${OUT}/${layout}-older-question.png` });
                if (asked.length) throw new Error('it was installed before the question was answered');
                await Promise.all([visit.waitForEvent('framenavigated', { timeout: 20000 }), visit.click('dialog[open] .popup-button-ok')]);
                await waitFor(visit, 'the older one runs', () => document.documentElement?.dataset.ptOlder === '1' && !!document.getElementById('pt-older-version'), null, 60000);
                if (asked[0]?.branch !== '2.10.0' || asked[0].global) throw new Error(JSON.stringify(asked));
                const aside = await visit.evaluate(() => ({ on: document.documentElement.classList.contains('pt-on'), own: document.querySelectorAll('#pt-tabbar, #pt-appbar, #pt-home').length, says: document.getElementById('pt-older-version').textContent }));
                if (aside.on || aside.own || !aside.says.includes('2.10.0')) throw new Error(JSON.stringify(aside));
                await visit.evaluate(() => document.querySelector('#pt-older-version .inline-drawer-toggle').click());
                await waitFor(visit, 'the note that says how to come back is out of the way', () => ![...document.querySelectorAll('.toast-message')].some(note => note.textContent.includes('To come back')));
                await Promise.all([visit.waitForEvent('framenavigated', { timeout: 20000 }), visit.evaluate(() => document.querySelector('#pt-older-version .menu_button').click())]);
                await waitFor(visit, 'this one is back', () => document.documentElement?.classList.contains('pt-on') && SillyTavern.getContext().characters.length && !document.querySelector('.splash-screen'), null, 60000);
                if (await mine() !== before) throw new Error('its settings are not as they were');
                if (await visit.evaluate(() => 'mobileUI_newest' in SillyTavern.getContext().extensionSettings)) throw new Error('the kept settings were left behind');
            } finally {
                await visit.close();
            }
        });

        await step('inside TauriTavern: its own settings have a row, and About leaves out what that app does itself', async () => {
            await page.evaluate(() => {
                window.__TAURITAVERN__ ??= { standIn: true };
                if (!document.getElementById('tauritavern_settings_button')) document.body.append(Object.assign(document.createElement('div'), { id: 'tauritavern_settings_button', hidden: true, onclick: () => { window.__ptTauri = true; } }));
            });
            try {
                await openOwn(page, 'About', 'pt-about');
                const titles = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row-title')].map(el => el.textContent));
                if (titles.includes('SillyTavern updates') || titles.includes('Install as an app') || !titles.includes('Update Pocket Tavern')) throw new Error(JSON.stringify(titles));
                await back(page, phone);
                await page.evaluate(tapRow, 'TauriTavern');
                if (!await page.evaluate(() => window.__ptTauri || !window.__TAURITAVERN__.standIn)) throw new Error('the row opened nothing');
            } finally {
                // In the real app its settings open a moment later.
                if (await page.evaluate(() => '__TAURITAVERN_HANDLE_BACK__' in window)) {
                    await waitFor(page, 'its settings', () => !!document.querySelector('dialog[open]'));
                    await page.keyboard.press('Escape');
                }
                await waitFor(page, 'its settings closed', () => !document.querySelector('dialog[open]'));
                await page.evaluate(() => { if (window.__TAURITAVERN__?.standIn) { delete window.__TAURITAVERN__; document.getElementById('tauritavern_settings_button')?.remove(); } });
            }
        });

        await step('Personas: card Edit button, Global Settings toggle rows, sidebar-docked sheet on desktop, and universal full-screen editor (⛶)', async () => {
            // On desktop from here on a chat is open, so pages are panels beside it.
            if (!phone) {
                await page.evaluate(async () => { const st = SillyTavern.getContext(); await st.selectCharacterById(st.characters.findIndex(c => c.name === 'Seraphina')); });
                await waitFor(page, 'a chat beside the pages', () => !!SillyTavern.getContext().getCurrentChatId?.() && !document.documentElement.classList.contains('pt-panel-full'));
            }
            if (phone) await page.evaluate(tapRow, 'Personas');
            else await page.locator('.pt-tab[data-tab="persona-management-button"]').click();
            await waitFor(page, 'Personas', () => document.documentElement.dataset.ptPage === 'persona-management-button' && !!document.getElementById('pt_persona_more'));
            await page.waitForTimeout(600);
            await page.screenshot({ path: `${OUT}/${layout}-personas.png` });
            const info = await page.evaluate(() => {
                const shown = node => !!node && node.getClientRects().length > 0 && getComputedStyle(node).display !== 'none';
                const total = Object.keys(SillyTavern.getContext().powerUserSettings?.personas ?? {}).length;
                const perPage = Number(document.querySelector('#persona_pagination_container select')?.value) || Infinity;
                return {
                    oldButtons: shown(document.querySelector('#persona-management-button .user_stats_button')) || shown(document.getElementById('persona_grid_toggle')),
                    pages: shown(document.getElementById('persona_pagination_container')),
                    fits: total <= perPage,
                    inUse: [...document.querySelectorAll('#user_avatar_block .avatar-container.selected .pt-in-use')].length,
                    editBtns: document.querySelectorAll('#user_avatar_block .avatar-container .pt-persona-edit-btn').length,
                    more: Math.round(document.getElementById('pt_persona_more').getBoundingClientRect().height),
                };
            });
            if (info.oldButtons || info.pages === info.fits || info.inUse !== 1 || info.editBtns < 1 || info.more < 44) throw new Error(JSON.stringify(info));
            await page.locator('#pt_persona_more').click();
            await waitFor(page, 'the persona tools', () => !!document.querySelector('#pt-sheet .pt-list-row'));
            const sheetInfo = await page.evaluate(() => ({
                rows: [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(node => node.textContent),
                sidebar: document.getElementById('pt-sheet')?.classList.contains('pt-sheet-sidebar') ?? false,
            }));
            if (sheetInfo.rows.slice(0, 5).join('|') !== 'Make with the assistant|Ask the assistant|Usage stats|Backup|Restore' || !/^(Grid|List) view$/.test(sheetInfo.rows[5])) throw new Error(JSON.stringify(sheetInfo));
            if (!phone && !sheetInfo.sidebar) throw new Error('Desktop sidebar sheet did not dock inside sidebar (.pt-sheet-sidebar)');
            if (!phone) {
                await page.waitForTimeout(350);
                await page.screenshot({ path: `${OUT}/${layout}-sidebar-sheet.png` });
            }
            await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
            await waitFor(page, 'closed', () => !document.getElementById('pt-sheet'));

            // Click the card Edit (✎) button directly to open Edit view & verify Global Settings styling + ⛶ full-screen editor.
            await page.locator('#user_avatar_block .avatar-container.selected .pt-persona-edit-btn').click();
            await waitFor(page, 'Persona edit tab opened via card button', () => document.getElementById('persona-management-block')?.classList.contains('pt-persona-edit'));
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${OUT}/${layout}-persona-edit.png` });
            const globalInfo = await page.evaluate(() => ({
                setrows: document.querySelectorAll('#persona-management-block .persona_management_global_settings label.pt-setrow').length,
                headerBg: getComputedStyle(document.querySelector('#persona-management-block .persona_management_global_settings > h4.standoutHeader')).backgroundColor,
            }));
            if (globalInfo.setrows < 3 || globalInfo.headerBg !== 'rgba(0, 0, 0, 0)') throw new Error(`Global Settings not restyled: ${JSON.stringify(globalInfo)}`);
            if (!phone) {
                await page.evaluate(() => document.querySelector('#persona-management-block .persona_management_global_settings')?.scrollIntoView({ block: 'end' }));
                await page.waitForTimeout(200);
                await page.screenshot({ path: `${OUT}/${layout}-persona-global.png` });
                await page.evaluate(() => document.querySelector('#persona-management-block')?.closest('.drawer-content')?.scrollTo({ top: 0 }));
            }

            // Universal full-screen editor on Persona Description (.editor_maximize[data-for="persona_description"])
            const prevDesc = await page.evaluate(() => document.getElementById('persona_description')?.value ?? '');
            try {
                await page.locator('#persona-management-block .editor_maximize[data-for="persona_description"]').click();
                await waitFor(page, 'full-screen editor opens', () => !!document.getElementById('pt-fs-editor') && !document.querySelector('dialog.popup[open]'));
                await page.waitForTimeout(300);
                await page.screenshot({ path: `${OUT}/${layout}-fullscreen-editor.png` });
                await page.locator('#pt-fs-editor .pt-fs-textarea').fill('Pocket Tavern full-screen test');
                const synced = await page.evaluate(() => document.getElementById('persona_description')?.value);
                if (synced !== 'Pocket Tavern full-screen test') throw new Error(`full-screen editor did not live-sync: ${synced}`);
                await page.locator('#pt-fs-editor .pt-fs-done').click();
                await waitFor(page, 'full-screen editor closed', () => !document.getElementById('pt-fs-editor'));
            } finally {
                await page.evaluate(val => {
                    const box = document.getElementById('persona_description');
                    if (box) { box.value = val; jQuery(box).trigger('input').trigger('change'); }
                }, prevDesc);
            }
            if (phone) await back(page, phone);
            else await openSettings(page);
        });

        await step("a SillyTavern theme picked in SillyTavern's settings never shows through a Pocket Tavern theme", async () => {
            const start = await page.evaluate(() => ({ st: document.getElementById('themes').value, pt: SillyTavern.getContext().extensionSettings.mobileUI.theme, css: document.getElementById('customCSS').value }));
            const look = () => page.evaluate(() => {
                const html = getComputedStyle(document.documentElement);
                return {
                    text: html.getPropertyValue('--SmartThemeBodyColor').trim(),
                    border: html.getPropertyValue('--SmartThemeBorderColor').trim(),
                    checkbox: html.getPropertyValue('--SmartThemeCheckboxBgColorR').trim(),
                    scale: html.getPropertyValue('--fontScale').trim(),
                    flat: document.getElementById('chat_display').value === '0',
                    shape: document.getElementById('avatar_style').value,
                    media: document.getElementById('custom-style')?.getAttribute('media') ?? null,
                };
            });
            try {
                await page.evaluate(() => {
                    const box = document.getElementById('customCSS');
                    box.value = '#chat .mes_text { color: rgb(255, 0, 0) !important; }';
                    jQuery(box).trigger('input');
                });
                await page.waitForTimeout(800);
                const base = await look();
                for (const name of ['Cappuccino', 'Celestial Macaron']) {
                    const has = await page.evaluate(value => [...document.querySelectorAll('#themes option')].some(option => option.value === value), name);
                    if (!has) continue;
                    await page.evaluate(value => { const select = document.getElementById('themes'); select.value = value; jQuery(select).trigger('change'); }, name);
                    await page.waitForTimeout(2300);
                    const now = await look();
                    if (JSON.stringify(now) !== JSON.stringify(base) || !now.flat || now.media !== 'not all') {
                        const savedState = await page.evaluate(() => { const m = SillyTavern.getContext().extensionSettings.mobileUI; return { avatarShape: m.avatarShape, theme: m.theme, options: [...document.querySelectorAll('#avatar_style option')].map(o => o.value) }; });
                        throw new Error(`${name}: ${JSON.stringify({ base, now, saved: savedState })}`);
                    }
                }
            } finally {
                await page.evaluate(({ st, css }) => {
                    const select = document.getElementById('themes');
                    if (select.value !== st) { select.value = st; jQuery(select).trigger('change'); }
                    const box = document.getElementById('customCSS');
                    box.value = css;
                    jQuery(box).trigger('input');
                }, start);
                await page.waitForTimeout(1500);
            }
        });

        await step('Settings button behaves consistently for both Pocket Tavern and SillyTavern sub-menus (issue #19)', async () => {
            if (!phone) {
                await openOwn(page, 'Appearance', 'pt-appearance');
                await page.locator('.pt-tab[data-tab="pt-settings"]').click();
                await waitFor(page, 'Settings closed', () => !document.documentElement.dataset.ptPage);
                await page.locator('.pt-tab[data-tab="pt-settings"]').click();
                await waitFor(page, 'Settings root after Appearance', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');

                await page.evaluate(tapRow, 'Display');
                await waitFor(page, 'Display', () => document.documentElement.dataset.ptPage === 'user-settings-button');
                await page.locator('.pt-tab[data-tab="pt-settings"]').click();
                await waitFor(page, 'Settings closed after Display', () => !document.documentElement.dataset.ptPage);
                await page.locator('.pt-tab[data-tab="pt-settings"]').click();
                await waitFor(page, 'Settings root after Display', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
            } else {
                await openOwn(page, 'Appearance', 'pt-appearance');
                await page.locator('.pt-tab[data-tab="rightNavHolder"]').click();
                await waitFor(page, 'Characters', () => document.documentElement.dataset.ptPage === 'rightNavHolder');
                await page.locator('.pt-tab[data-tab="pt-settings"]').click();
                await waitFor(page, 'reopened Appearance', () => document.getElementById('pt-page')?.dataset.page === 'pt-appearance');
                await page.locator('.pt-tab[data-tab="pt-settings"]').click();
                await waitFor(page, 'Settings root on second tap', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
            }
        });

        if (!phone) {
            await step('dragging the desktop panel edge on a Pocket Tavern page never snaps back on click (issue #15)', async () => {
                try {
                    const panelBox = () => page.evaluate(() => Math.round(document.getElementById('pt-page')?.getBoundingClientRect().width ?? 0));
                    const edgeCenter = () => page.evaluate(() => {
                        const r = document.getElementById('pt-panel-edge').getBoundingClientRect();
                        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
                    });
                    // The panel and its edge slide in; the edge is grabbed where it comes to rest.
                    await page.waitForTimeout(400);
                    const before = await panelBox();
                    const p1 = await edgeCenter();
                    await page.mouse.move(p1.x, p1.y);
                    await page.mouse.down();
                    await page.mouse.move(p1.x + 120, p1.y, { steps: 6 });
                    await page.mouse.up();
                    await page.waitForTimeout(100);
                    const widened = await panelBox();
                    if (widened < before + 90) throw new Error(`did not widen: ${before} -> ${widened}`);
                    const p2 = await edgeCenter();
                    await page.mouse.move(p2.x, p2.y);
                    await page.mouse.down();
                    await page.mouse.move(p2.x + 40, p2.y, { steps: 4 });
                    await page.waitForTimeout(50);
                    const during = await panelBox();
                    await page.mouse.up();
                    if (during < widened + 20) throw new Error(`snapped back on second drag: widened=${widened}, during=${during}`);
                } finally {
                    await page.locator('#pt-panel-edge').dblclick().catch(() => {});
                    await page.evaluate(() => localStorage.removeItem('pt_panel_w')).catch(() => {});
                }
            });
        }

        if (phone) {
            await step('Extensions button switch adds a dedicated Extensions button to the phone navigation bar (issue #18)', async () => {
                try {
                    await openOwn(page, 'Pocket Tavern', 'pt-pocket');
                    await filter(page, 'extensions button');
                    await page.locator('#pt-page .pt-list-row--toggle:not([hidden]) .pt-toggle').click();
                    await waitFor(page, 'Extensions tab added', () => !!document.querySelector('.pt-tab[data-tab="pt-extensions"]') && document.querySelectorAll('.pt-tab').length === 6);
                    await page.locator('.pt-tab[data-tab="pt-extensions"]').click();
                    await waitFor(page, 'Extensions opened from tab', () => document.documentElement.dataset.ptPage === 'extensions-settings-button' || document.getElementById('pt-page')?.dataset.page === 'pt-extensions');
                    await page.waitForTimeout(300);
                    await page.screenshot({ path: `${OUT}/${layout}-extensions-tab.png` });
                    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
                    if (overflow) throw new Error('horizontal overflow with 6 tabs');
                } finally {
                    await page.locator('.pt-tab[data-tab="pt-settings"]').click();
                    await waitFor(page, 'Settings or Pocket Tavern open', () => ['pt-settings', 'pt-pocket'].includes(document.getElementById('pt-page')?.dataset.page));
                    if (await page.evaluate(() => document.getElementById('pt-page')?.dataset.page !== 'pt-pocket')) {
                        await openOwn(page, 'Pocket Tavern', 'pt-pocket');
                    }
                    await filter(page, 'extensions button');
                    const checked = await page.locator('#pt-page .pt-list-row--toggle:not([hidden]) .pt-toggle').getAttribute('aria-checked');
                    if (checked === 'true') {
                        await page.locator('#pt-page .pt-list-row--toggle:not([hidden]) .pt-toggle').click();
                        await waitFor(page, '5 tabs restored', () => document.querySelectorAll('.pt-tab').length === 5);
                    }
                    await back(page, phone);
                }
            });
        }

        await step('Settings → Pocket Tavern → Sync across devices shows zero-terminal encrypted sync, full backup, and settings JSON', async () => {
            await openOwn(page, 'Pocket Tavern', 'pt-pocket');
            await page.evaluate(tapRow, 'Sync across devices');
            await waitFor(page, 'Sync page open', () => document.getElementById('pt-page')?.dataset.page === 'pt-sync');
            await page.waitForTimeout(300);
            const info = await page.evaluate(() => ({
                cards: document.querySelectorAll('#pt-page .pt-sync-card').length,
                tabs: [...document.querySelectorAll('#pt-page .pt-sync-tab')].map(n => n.textContent),
                rows: [...document.querySelectorAll('#pt-page .pt-list-row-title')].map(n => n.textContent),
            }));
            if (info.cards < 1 || !info.tabs.includes('Set up first device') || !info.tabs.includes('Pair second device')
                || !info.rows.includes('Export full backup (.ptsync)') || !info.rows.includes('Export settings file')
                || !info.rows.includes('Import settings file')) {
                throw new Error(`unexpected sync page: ${JSON.stringify(info)}`);
            }
            await page.screenshot({ path: `${OUT}/${layout}-sync.png` });
            if (phone) await page.locator('#pt-appbar .pt-ab-back').click();
            else await page.keyboard.press('Escape');
            await waitFor(page, 'back to Pocket Tavern', () => document.getElementById('pt-page')?.dataset.page === 'pt-pocket');
            await back(page, phone);
        });

        await step('MovingUI and deprecated Extras API are hidden, and nested settings toggles stay styled (issues #23, #30, #31)', async () => {
            await page.evaluate(tapRow, 'Sounds and more');
            await waitFor(page, 'Sounds and more section', () => document.documentElement.dataset.ptPage === 'user-settings-button' && document.getElementById('user-settings-block')?.dataset.ptView === 'other');
            await page.waitForTimeout(300);
            const stCheck = await page.evaluate(() => {
                const hidden = id => {
                    const el = document.getElementById(id);
                    return !el || getComputedStyle(el).display === 'none' || getComputedStyle(el.parentElement).display === 'none';
                };
                const smooth = document.querySelector('#smooth_streaming_control small');
                const sound = document.querySelector('label[for="play_message_sound"] small');
                return {
                    movingUiHidden: hidden('movingUIModeCheckBlock') && hidden('MovingUI-presets-block'),
                    smoothSize: smooth ? parseFloat(getComputedStyle(smooth).fontSize) : 0,
                    soundSize: sound ? parseFloat(getComputedStyle(sound).fontSize) : 0,
                };
            });
            if (!stCheck.movingUiHidden || stCheck.smoothSize < 15 || stCheck.soundSize < 15) {
                throw new Error(JSON.stringify(stCheck));
            }
            await back(page, phone);
            if (phone) await page.evaluate(tapRow, 'Extensions');
            else await page.locator('.pt-tab[data-tab="pt-extensions"]').click();
            await waitFor(page, 'Extensions', () => document.documentElement.dataset.ptPage === 'extensions-settings-button' || document.getElementById('pt-page')?.dataset.page === 'pt-extensions');
            if (await page.evaluate(() => document.getElementById('pt-page')?.dataset.page === 'pt-extensions')) {
                await page.evaluate(tapRow, 'All extensions');
                await waitFor(page, 'All extensions', () => document.documentElement.dataset.ptPage === 'extensions-settings-button');
            }
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${OUT}/${layout}-extensions.png` });
            const extCheck = await page.evaluate(() => {
                const url = document.getElementById('extensions_url');
                const auto = document.getElementById('extensions_autoconnect');
                const isGone = el => !el || el.getBoundingClientRect().height === 0;
                const rows = [...document.querySelectorAll('#rm_extensions_block .pt-ext-row')].filter(el => el.getBoundingClientRect().height > 0).length;
                return { extrasGone: isGone(url) && isGone(auto), visibleRows: rows };
            });
            if (!extCheck.extrasGone || extCheck.visibleRows < 4) throw new Error(`Extensions check failed: ${JSON.stringify(extCheck)}`);

            // Issue #37: clicking an extension drawer opens it and it MUST stay open (never re-clicked shut at 80ms).
            const extOpen = await page.evaluate(async () => {
                const row = [...document.querySelectorAll('#rm_extensions_block .pt-ext-row')].find(el => el.getBoundingClientRect().height > 0);
                if (!row) return { found: false };
                const hdr = row.querySelector(':scope > .inline-drawer-header, :scope > .inline-drawer-toggle');
                const content = row.querySelector(':scope > .inline-drawer-content');
                hdr?.click();
                await new Promise(r => setTimeout(r, 450));
                return {
                    found: true,
                    ptView: document.getElementById('rm_extensions_block')?.dataset.ptView,
                    openClass: row.classList.contains('pt-ext-open'),
                    display: content ? getComputedStyle(content).display : 'none',
                    height: Math.round(content?.getBoundingClientRect().height ?? 0),
                };
            });
            if (!extOpen.found || extOpen.ptView !== 'ext' || !extOpen.openClass || extOpen.display === 'none' || extOpen.height < 20) {
                throw new Error(`Issue #37 regression — extension menu closed: ${JSON.stringify(extOpen)}`);
            }
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor(page, 'back to Extensions list', () => document.getElementById('rm_extensions_block')?.dataset.ptView === 'home');
            if (phone) await back(page, phone);
        });

        await step("Quick Reply: New set and ⋯ replace its six icons, its checkboxes are switches, and Look hides what Pocket Tavern repeats", async () => {
            if (phone) await page.evaluate(tapRow, 'Extensions');
            // On a computer the step before leaves Extensions open, and clicking its rail icon again would close it.
            else if (await page.evaluate(() => document.documentElement.dataset.ptPage !== 'extensions-settings-button')) await page.locator('.pt-tab[data-tab="pt-extensions"]').click();
            await waitFor(page, 'Extensions', () => document.documentElement.dataset.ptPage === 'extensions-settings-button' || document.getElementById('pt-page')?.dataset.page === 'pt-extensions');
            if (await page.evaluate(() => document.getElementById('pt-page')?.dataset.page === 'pt-extensions')) {
                await page.evaluate(tapRow, 'All extensions');
                await waitFor(page, 'All extensions', () => document.documentElement.dataset.ptPage === 'extensions-settings-button');
            }
            const opened = await page.evaluate(async () => {
                const row = [...document.querySelectorAll('#rm_extensions_block .pt-ext-row')].find(el => el.querySelector(':scope > .inline-drawer-header, :scope > .inline-drawer-toggle')?.textContent.trim().startsWith('Quick Reply'));
                row?.querySelector(':scope > .inline-drawer-header, :scope > .inline-drawer-toggle')?.click();
                await new Promise(resolve => setTimeout(resolve, 450));
                return !!row;
            });
            if (!opened) throw new Error('Quick Reply is not in Extensions');
            await waitFor(page, 'the set toolbar', () => !!document.querySelector('.pt-tb--quick-reply .pt-preset-act--primary')?.offsetParent);
            // Quick Reply draws its page again when the chat changes: the row comes back with it.
            await page.evaluate(async () => { const { eventSource, eventTypes, getCurrentChatId } = SillyTavern.getContext(); document.querySelector('.pt-tb--quick-reply').dataset.old = '1'; await eventSource.emit(eventTypes.CHAT_CHANGED, getCurrentChatId()); });
            await waitFor(page, 'the set toolbar after a redraw', () => !!document.querySelector('.pt-tb--quick-reply:not([data-old]) .pt-preset-act--primary')?.offsetParent);
            await page.evaluate(() => document.getElementById('qr--editor')?.scrollIntoView());
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${OUT}/${layout}-quick-reply.png` });
            const qr = await page.evaluate(() => {
                const buttons = [...document.querySelectorAll('.pt-tb--quick-reply button')];
                const enable = document.getElementById('qr--isEnabled');
                const editor = document.getElementById('qr--editor');
                return {
                    pills: buttons.map(button => button.textContent.trim()),
                    heights: buttons.map(button => Math.round(button.getBoundingClientRect().height)),
                    icons: ['qr--set-rename', 'qr--set-new', 'qr--set-import', 'qr--set-export', 'qr--set-duplicate', 'qr--set-delete'].filter(id => document.getElementById(id)?.offsetParent),
                    switchRow: !!enable?.closest('label')?.classList.contains('pt-setrow-ext'),
                    switchWidth: enable ? Math.round(enable.getBoundingClientRect().width) : 0,
                    sideways: editor.scrollWidth > editor.clientWidth + 1,
                };
            });
            if (qr.pills[0] !== 'New set' || qr.pills.length !== 2) throw new Error(`toolbar: ${JSON.stringify(qr)}`);
            if (qr.heights.some(height => height < 44)) throw new Error(`toolbar buttons under 44px: ${qr.heights}`);
            if (qr.icons.length) throw new Error(`Quick Reply's icons still show: ${qr.icons}`);
            if (!qr.switchRow || qr.switchWidth < 40) throw new Error(`Enable Quick Replies is not a switch row: ${JSON.stringify(qr)}`);
            if (qr.sideways) throw new Error('the set editor scrolls sideways');
            await page.locator('.pt-tb--quick-reply .pt-tb-more').click();
            await waitFor(page, 'the set menu', () => document.querySelectorAll('#pt-sheet .pt-menu-row-danger').length > 0);
            const rows = await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-menu-row')].map(row => row.querySelector('.pt-row-text > span')?.textContent ?? ''));
            await page.keyboard.press('Escape');
            await page.waitForTimeout(400);
            for (const want of ['Rename set', 'Duplicate set', 'Import set', 'Export set']) if (!rows.includes(want)) throw new Error(`menu lacks ${want}: ${rows}`);
            if (rows.at(-1) !== 'Delete set') throw new Error(`Delete is not last: ${rows}`);
            if (await page.evaluate(() => document.documentElement.dataset.ptPage) !== 'extensions-settings-button') throw new Error('Escape on the menu closed the page');
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor(page, 'back to Extensions list', () => document.getElementById('rm_extensions_block')?.dataset.ptView === 'home');
            if (phone) await back(page, phone);

            await openSettings(page);
            await page.evaluate(tapRow, 'Look');
            await waitFor(page, 'Look', () => document.getElementById('user-settings-block')?.dataset.ptView === 'look');
            const look = await page.evaluate(() => ({
                themed: document.documentElement.classList.contains('pt-themed'),
                modelNames: document.documentElement.classList.contains('pt-model-names'),
                avatars: !!document.getElementById('avatar_style')?.offsetParent,
                chatStyle: !!document.getElementById('chat_display')?.offsetParent,
                modelIcons: !!document.getElementById('messageModelIconEnabled')?.offsetParent,
            }));
            if (look.avatars) throw new Error("SillyTavern's Avatars picker repeats Messages → Avatar shape");
            if (look.themed && look.chatStyle) throw new Error("SillyTavern's Chat Style shows under a Pocket Tavern theme");
            if (look.modelNames && look.modelIcons) throw new Error('Model Icons shows beside Model on replies');
            await back(page, phone);
        });

        await step('redesigned sliders, value pills and full descriptions across SillyTavern settings', async () => {
            if (await page.evaluate(() => document.getElementById('pt-page')?.dataset.page !== 'pt-settings')) {
                await page.locator('.pt-tab[data-tab="pt-settings"]').click();
            }
            await waitFor(page, 'Settings root', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
            await page.evaluate(tapRow, 'Look');
            await waitFor(page, 'Look section', () => document.getElementById('user-settings-block')?.dataset.ptView === 'look');
            await page.waitForTimeout(250);
            const lookCheck = await page.evaluate(() => {
                const slider = document.getElementById('chat_width_slider');
                const counter = document.getElementById('chat_width_slider_counter');
                const box = slider?.closest('.flexBasis48p');
                const help = box?.querySelector(':scope > .pt-help');
                const ss = slider ? getComputedStyle(slider) : null;
                const cs = counter ? getComputedStyle(counter) : null;
                return {
                    hasSlider: !!slider,
                    sliderPadTop: ss?.paddingTop,
                    sliderHeight: ss?.height,
                    counterRadius: cs?.borderRadius,
                    counterHeight: cs?.height,
                    counterAlign: cs?.textAlign,
                    helpText: help?.textContent?.trim() ?? '',
                };
            });
            if (!lookCheck.hasSlider || lookCheck.sliderPadTop !== '0px' || lookCheck.sliderHeight !== '44px') {
                throw new Error(`Look slider not redesigned cleanly: ${JSON.stringify(lookCheck)}`);
            }
            if (parseFloat(lookCheck.counterRadius) < 8 || parseFloat(lookCheck.counterRadius) > 14 || lookCheck.counterHeight !== '36px' || lookCheck.counterAlign !== 'center') {
                throw new Error(`Look number pill not styled cleanly: ${JSON.stringify(lookCheck)}`);
            }
            if (!lookCheck.helpText) throw new Error(`Look Chat Width missing description: ${JSON.stringify(lookCheck)}`);
            await page.evaluate(() => document.getElementById('chat_width_slider')?.scrollIntoView({ block: 'center', behavior: 'instant' }));
            await page.waitForTimeout(100);
            await page.screenshot({ path: `${OUT}/${layout}-st-look-sliders.png` });

            // Switch to Chat section via quick pill and verify settings without native ST tooltips now show descriptions.
            await page.locator('.pt-sec-pill[data-sec="chat"]').click();
            await waitFor(page, 'Chat section', () => document.getElementById('user-settings-block')?.dataset.ptView === 'chat');
            await page.waitForTimeout(250);
            const chatCheck = await page.evaluate(() => {
                const checkHelp = id => {
                    const el = document.getElementById(id);
                    const row = el?.closest('label.checkbox_label, .pt-selrow');
                    return row?.querySelector('.pt-help')?.textContent?.trim() ?? '';
                };
                return {
                    autoScroll: checkHelp('auto_scroll_chat_to_bottom'),
                    confirmDelete: checkHelp('confirm_message_delete'),
                    sendOnEnter: checkHelp('send_on_enter'),
                    continueOnSend: checkHelp('continue_on_send'),
                };
            });
            for (const [key, val] of Object.entries(chatCheck)) {
                if (!val) throw new Error(`Missing fallback description for ${key}: ${JSON.stringify(chatCheck)}`);
            }
            await back(page, phone);
        });

        if (!phone) {
            await step('desktop multitasking floating windows: drag rail tabs, multi-window, resize, collapse, dock and Esc', async () => {
                try {
                    const dragFromTo = async (selector, toX, toY) => {
                        const box = await page.locator(selector).first().boundingBox();
                        if (!box) throw new Error(`missing drag target: ${selector}`);
                        const sx = box.x + box.width / 2;
                        const sy = box.y + box.height / 2;
                        await page.mouse.move(sx, sy);
                        await page.mouse.down();
                        await page.mouse.move(toX, toY, { steps: 10 });
                        await page.mouse.up();
                        await page.waitForTimeout(250);
                    };

                    // 1. Drag Presets (SillyTavern drawer) from rail onto the right side of the canvas.
                    await dragFromTo('.pt-tab[data-tab="ai-config-button"]', 1060, 120);
                    const presetsState = await page.evaluate(() => {
                        const win = document.querySelector('.pt-win[data-pt-win="ai-config-button"]');
                        const drawer = document.getElementById('ai-config-button')?.querySelector(':scope > .drawer-content');
                        const tab = document.querySelector('.pt-tab[data-tab="ai-config-button"]');
                        return {
                            hasWin: !!win,
                            inTopHolder: !!drawer?.closest('#top-settings-holder'),
                            hasWinDrawer: !!drawer?.classList.contains('pt-win-drawer'),
                            drawerHeight: Math.round(drawer?.getBoundingClientRect().height ?? 0),
                            tabFloated: !!tab?.classList.contains('pt-tab--floated'),
                            hasWinsClass: document.documentElement.classList.contains('pt-has-wins'),
                        };
                    });
                    if (!presetsState.hasWin || !presetsState.inTopHolder || !presetsState.hasWinDrawer || presetsState.drawerHeight < 200 || !presetsState.tabFloated || !presetsState.hasWinsClass) {
                        throw new Error(`Presets floating window failed: ${JSON.stringify(presetsState)}`);
                    }

                    // 2. Simultaneously drag Settings (Pocket Tavern own page) from rail into a second window.
                    await dragFromTo('.pt-tab[data-tab="pt-settings"]', 580, 180);
                    // Also open Chats in the docked sidebar so sidebar + 2 floating windows are all live together!
                    await page.locator('.pt-tab[data-tab="chat"]').click();
                    await waitFor(page, 'Chats docked sidebar', () => document.getElementById('pt-page')?.dataset.page === 'pt-chats');
                    await page.waitForTimeout(250);
                    const multiCount = await page.evaluate(() => document.querySelectorAll('.pt-win').length);
                    if (multiCount !== 2) throw new Error(`expected 2 floating windows, got ${multiCount}`);

                    await page.screenshot({ path: `${OUT}/desktop-floating-windows.png` });

                    // 3. Nested navigation inside floating own-page window (Settings -> Appearance -> Back).
                    await page.locator('.pt-win[data-pt-win="pt-settings"] .pt-list-row', { hasText: 'Appearance' }).first().click();
                    await page.waitForTimeout(150);
                    const navPage = await page.locator('.pt-win[data-pt-win="pt-settings"]').getAttribute('data-pt-win-page');
                    if (navPage !== 'pt-appearance') throw new Error(`expected nested floating Appearance, got ${navPage}`);
                    await page.locator('.pt-win[data-pt-win="pt-settings"] .pt-win-back').click();
                    await page.waitForTimeout(150);
                    const backPage = await page.locator('.pt-win[data-pt-win="pt-settings"]').getAttribute('data-pt-win-page');
                    if (backPage !== 'pt-settings') throw new Error(`floating Back failed, got ${backPage}`);

                    // 4. Resize Settings window via SE handle.
                    const beforeBox = await page.locator('.pt-win[data-pt-win="pt-settings"]').boundingBox();
                    const handleBox = await page.locator('.pt-win[data-pt-win="pt-settings"] .pt-win-resize--se').boundingBox();
                    await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
                    await page.mouse.down();
                    await page.mouse.move(handleBox.x + 80, handleBox.y + 40, { steps: 6 });
                    await page.mouse.up();
                    await page.waitForTimeout(120);
                    const afterBox = await page.locator('.pt-win[data-pt-win="pt-settings"]').boundingBox();
                    if (afterBox.width < beforeBox.width + 50) throw new Error(`resize failed: ${beforeBox.width} -> ${afterBox.width}`);

                    // 5. Collapse Presets window, then click its rail tab to un-collapse & focus.
                    await page.locator('.pt-win[data-pt-win="ai-config-button"] .pt-win-collapse').click();
                    await page.waitForTimeout(120);
                    const collapsedH = Math.round((await page.locator('.pt-win[data-pt-win="ai-config-button"]').boundingBox()).height);
                    if (collapsedH > 50) throw new Error(`expected collapsed height <= 50, got ${collapsedH}`);
                    await page.locator('.pt-tab[data-tab="ai-config-button"]').click();
                    await page.waitForTimeout(150);
                    const expandedH = Math.round((await page.locator('.pt-win[data-pt-win="ai-config-button"]').boundingBox()).height);
                    if (expandedH < 200) throw new Error(`rail click did not un-collapse window: ${expandedH}`);

                    // 6. Focus Settings window by clicking its titlebar, test own->ST section navigation (Settings -> Look -> Back), then dock back.
                    await page.locator('.pt-win[data-pt-win="pt-settings"] .pt-win-title').click();
                    await page.waitForTimeout(100);
                    await page.locator('.pt-win[data-pt-win="pt-settings"] .pt-list-row', { has: page.locator('.pt-list-row-title', { hasText: /^Look$/ }) }).first().click();
                    await page.waitForTimeout(300);
                    const lookInWin = await page.evaluate(() => {
                        const win = document.querySelector('.pt-win[data-pt-win="pt-settings"]');
                        const block = document.getElementById('user-settings-block');
                        return {
                            winPage: win?.getAttribute('data-pt-win-page'),
                            winTitle: win?.querySelector('.pt-win-title')?.textContent?.trim(),
                            hasWinDrawer: !!block?.classList.contains('pt-win-drawer'),
                            view: block?.dataset.ptView,
                        };
                    });
                    if (lookInWin.winPage !== 'user-settings-button' || !lookInWin.hasWinDrawer || lookInWin.view !== 'look') {
                        throw new Error(`Settings -> Look did not open inside floating window: ${JSON.stringify(lookInWin)}`);
                    }
                    await page.locator('.pt-win[data-pt-win="pt-settings"] .pt-win-back').click();
                    await page.waitForTimeout(200);
                    if (await page.locator('.pt-win[data-pt-win="pt-settings"]').getAttribute('data-pt-win-page') !== 'pt-settings') {
                        throw new Error('Back from floating Look did not return to Settings');
                    }

                    await page.locator('.pt-win[data-pt-win="pt-settings"] .pt-win-dock').click();
                    await waitFor(page, 'Settings docked back', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
                    if (await page.evaluate(() => document.querySelectorAll('.pt-win').length) !== 1) {
                        throw new Error('dock did not close Settings floating window');
                    }

                    // 7. Escape closes the remaining floating window cleanly.
                    await page.keyboard.press('Escape');
                    await page.waitForTimeout(150);

                    // 8. Pop out an open Chats sidebar via its header button: sidebar top bar MUST disappear immediately!
                    await page.locator('.pt-tab[data-tab="chat"]').click();
                    await waitFor(page, 'Chats docked sidebar for pop-out', () => document.getElementById('pt-page')?.dataset.page === 'pt-chats');
                    await page.locator('.pt-ab-panel-popout').click();
                    await page.waitForTimeout(200);
                    const popoutCheck = await page.evaluate(() => ({
                        pageOpen: document.documentElement.classList.contains('pt-page-open'),
                        chatsBar: document.getElementById('pt-appbar')?.classList.contains('pt-ab-chats-panel'),
                        panelSlotH: Math.round(document.querySelector('.pt-ab-panel-slot')?.getBoundingClientRect().height ?? 0),
                        hasChatsWin: !!document.querySelector('.pt-win[data-pt-win="pt-chats"]'),
                    }));
                    if (popoutCheck.pageOpen || popoutCheck.chatsBar || popoutCheck.panelSlotH > 0 || !popoutCheck.hasChatsWin) {
                        throw new Error(`Pop-out left top bar behind: ${JSON.stringify(popoutCheck)}`);
                    }
                    await page.keyboard.press('Escape');
                    await page.waitForTimeout(150);

                    // 9. Lorebooks floating window: opening a lorebook AND editing an entry stay 100% INSIDE the floating window!
                    await dragFromTo('.pt-tab[data-tab="pt-lorebooks"]', 760, 140);
                    await page.waitForTimeout(200);
                    const loreRow = page.locator('.pt-win[data-pt-win="pt-lorebooks"] .pt-list-row', { hasText: 'Eldoria' }).first();
                    if (await loreRow.count()) {
                        await loreRow.click();
                        await page.waitForTimeout(350);
                        const inWin = () => page.evaluate(() => {
                            const win = document.querySelector('.pt-win[data-pt-win="pt-lorebooks"]');
                            return {
                                sidebarOpen: document.documentElement.classList.contains('pt-page-open'),
                                page: win?.getAttribute('data-pt-win-page'),
                                title: win?.querySelector('.pt-win-title')?.textContent?.trim(),
                            };
                        });
                        const book = await inWin();
                        if (book.sidebarOpen || book.page !== 'pt-lorebook' || book.title !== 'Eldoria') throw new Error(`Lorebook did not open inside floating window: ${JSON.stringify(book)}`);
                        // Open an entry inside the floating Lorebook window: the title follows its name.
                        await page.locator('.pt-win .pt-lore-row-main').first().click();
                        await page.waitForTimeout(350);
                        const entry = await inWin();
                        const name = await page.locator('.pt-win .pt-lore-top input').first().inputValue();
                        if (entry.sidebarOpen || entry.page !== 'pt-lore-entry' || (name && entry.title !== name)) throw new Error(`Lorebook entry escaped floating window: ${JSON.stringify(entry)}`);
                        await page.screenshot({ path: `${OUT}/desktop-floating-lorebook-entry.png` });
                        // Back from entry -> lorebook list -> all lorebooks.
                        await page.locator('.pt-win[data-pt-win="pt-lorebooks"] .pt-win-back').click();
                        await page.waitForTimeout(200);
                        if ((await inWin()).page !== 'pt-lorebook') throw new Error('Back inside the window did not return to the lorebook');
                        await page.locator('.pt-win[data-pt-win="pt-lorebooks"] .pt-win-back').click();
                        await page.waitForTimeout(200);
                        if (await page.locator('.pt-win[data-pt-win="pt-lorebooks"]').getAttribute('data-pt-win-page') !== 'pt-lorebooks') {
                            throw new Error('Second Back did not return to Lorebooks list inside floating window');
                        }
                    }
                    await page.keyboard.press('Escape');
                    await page.waitForTimeout(150);

                    const finalState = await page.evaluate(() => ({
                        wins: document.querySelectorAll('.pt-win').length,
                        drawers: document.querySelectorAll('.pt-win-drawer').length,
                        hasClass: document.documentElement.classList.contains('pt-has-wins'),
                    }));
                    if (finalState.wins !== 0 || finalState.drawers !== 0 || finalState.hasClass) {
                        throw new Error(`floating windows did not clean up: ${JSON.stringify(finalState)}`);
                    }
                } finally {
                    await page.evaluate(() => localStorage.removeItem('pt_win_layout')).catch(() => {});
                }
            });
        }

        await step('extension menus and embedded panels: dynamic drawer, toggle-only drawer, and Character Library clean up on close (issue #45)', async () => {
            await page.evaluate(() => {
                const holder = document.getElementById('top-settings-holder');
                if (!holder) return;
                // 1. Late-added extension drawer with .drawer-content (like Every Text Line Editor).
                const dyn = document.createElement('div');
                dyn.id = 'pt-test-dyn-drawer';
                dyn.className = 'drawer';
                dyn.innerHTML = '<div class="drawer-toggle drawer-header"><div class="drawer-icon fa-solid fa-pen-to-square closedIcon" title="Test Line Editor"></div></div><div id="pt-test-dyn-panel" class="drawer-content closedDrawer"><button type="button" id="pt-test-dyn-close">Close</button></div>';
                const dynPanel = dyn.querySelector('#pt-test-dyn-panel');
                const toggleDyn = () => {
                    const open = dynPanel.classList.toggle('openDrawer');
                    dynPanel.classList.toggle('closedDrawer', !open);
                };
                dyn.querySelector('.drawer-toggle').addEventListener('click', toggleDyn);
                dyn.querySelector('#pt-test-dyn-close').addEventListener('click', () => {
                    dynPanel.classList.remove('openDrawer');
                    dynPanel.classList.add('closedDrawer');
                });
                holder.append(dyn);

                // 2. Toggle-only extension drawer without .drawer-content + embedded panel (like Character Library).
                const btn = document.createElement('div');
                btn.id = 'st-gallery-btn';
                btn.className = 'drawer';
                btn.innerHTML = '<div class="drawer-toggle drawer-header"><div class="drawer-icon fa-solid fa-layer-group closedIcon" title="Open Character Library"></div></div>';
                const cl = document.createElement('div');
                cl.id = 'charlib-embedded-container';
                cl.style.cssText = 'position:fixed;top:40px;left:0;right:0;bottom:0;display:none;background:#1a1a2e;';
                document.body.append(cl);
                btn.addEventListener('click', () => {
                    cl.style.display = cl.style.display === 'none' ? 'block' : 'none';
                });
                holder.append(btn);
            });
            try {
                // Open the Extensions page (desktop rail or phone Settings → Extension menus).
                if (phone) {
                    await openSettings(page);
                    await page.waitForTimeout(250);
                } else {
                    await page.locator('.pt-tab[data-tab="pt-extensions"]').click();
                    await waitFor(page, 'Extensions page', () => document.getElementById('pt-page')?.dataset.page === 'pt-extensions');
                    await page.waitForTimeout(250);
                }
                // 1. Open the late-added drawer: header must switch to its title, not stay stuck on Extensions/Settings.
                await page.evaluate(tapRow, 'Test Line Editor');
                await waitFor(page, 'dynamic extension drawer opens', () => document.documentElement.dataset.ptPage === 'pt-test-dyn-drawer');
                const openDyn = await page.evaluate(() => ({
                    title: document.querySelector('#pt-appbar .pt-ab-title')?.textContent,
                    backVisible: getComputedStyle(document.querySelector('#pt-appbar .pt-ab-back')).display !== 'none',
                }));
                if (openDyn.title !== 'Test Line Editor' || !openDyn.backVisible) throw new Error(`dynamic drawer header: ${JSON.stringify(openDyn)}`);

                // Close it through the extension's own close button: pt-page-open and panel edge must clear cleanly.
                await page.locator('#pt-test-dyn-close').click();
                await waitFor(page, 'dynamic extension drawer closes', () => document.documentElement.dataset.ptPage !== 'pt-test-dyn-drawer');
                const afterDyn = await page.evaluate(() => ({
                    ptPage: document.documentElement.dataset.ptPage ?? '',
                    edge: getComputedStyle(document.getElementById('pt-panel-edge')).display,
                }));
                // With no chat open a phone goes straight on to Chats, its home.
                if ((afterDyn.ptPage && !(phone && afterDyn.ptPage === 'pt-chats')) || (!phone && afterDyn.edge !== 'none')) throw new Error(`after dynamic close: ${JSON.stringify(afterDyn)}`);

                // 2. Open toggle-only Character Library from Extensions/Settings: must clear pt-page-open and hide drag edge.
                if (phone) {
                    await openSettings(page);
                    await page.waitForTimeout(250);
                } else {
                    await page.locator('.pt-tab[data-tab="pt-extensions"]').click();
                    await waitFor(page, 'Extensions page again', () => document.getElementById('pt-page')?.dataset.page === 'pt-extensions');
                    await page.waitForTimeout(250);
                }
                await page.evaluate(tapRow, 'Open Character Library');
                await waitFor(page, 'Character Library opens', () => document.documentElement.classList.contains('pt-charlib-open'));
                await page.waitForTimeout(200);
                const clState = await page.evaluate(() => {
                    const cl = document.getElementById('charlib-embedded-container').getBoundingClientRect();
                    const bar = document.getElementById('pt-appbar');
                    const edge = document.getElementById('pt-panel-edge');
                    return {
                        pageOpen: document.documentElement.classList.contains('pt-page-open'),
                        ptPage: document.documentElement.dataset.ptPage ?? '',
                        clTop: Math.round(cl.top),
                        clHeight: Math.round(cl.height),
                        vh: window.innerHeight,
                        barDisplay: getComputedStyle(bar).display,
                        barTitle: bar.querySelector('.pt-ab-title')?.textContent,
                        backVisible: getComputedStyle(bar.querySelector('.pt-ab-back')).display !== 'none',
                        edgeDisplay: edge ? getComputedStyle(edge).display : 'none',
                    };
                });
                if (clState.pageOpen || clState.ptPage) throw new Error(`pt-page-open stuck while Character Library open: ${JSON.stringify(clState)}`);
                if (phone) {
                    if (clState.barTitle !== 'Character Library' || !clState.backVisible) throw new Error(`phone Character Library header: ${JSON.stringify(clState)}`);
                    // Phone Back closes Character Library cleanly.
                    await page.locator('#pt-appbar .pt-ab-back').click();
                } else {
                    if (clState.clTop !== 0 || clState.clHeight !== clState.vh || clState.barDisplay !== 'none' || clState.edgeDisplay !== 'none') {
                        throw new Error(`desktop Character Library geometry: ${JSON.stringify(clState)}`);
                    }
                    // Closing Character Library itself (as its "Back to chat" button does) restores the shell cleanly.
                    await page.evaluate(() => { document.getElementById('charlib-embedded-container').style.display = 'none'; });
                }
                await waitFor(page, 'Character Library closes', () => !document.documentElement.classList.contains('pt-charlib-open'));
                await page.waitForTimeout(200);
                const afterCl = await page.evaluate(phone => ({
                    // With no chat open Chats comes back: a page on a phone, the main screen on a computer.
                    pageOpen: document.documentElement.classList.contains('pt-page-open') !== (phone && SillyTavern.getContext().getCurrentChatId?.() === undefined),
                    home: !!document.getElementById('pt-home'),
                    barDisplay: getComputedStyle(document.getElementById('pt-appbar')).display,
                    edgeDisplay: getComputedStyle(document.getElementById('pt-panel-edge')).display,
                }), phone);
                if (afterCl.pageOpen || (afterCl.barDisplay === 'none' && !afterCl.home) || (!phone && afterCl.edgeDisplay !== 'none')) {
                    throw new Error(`after Character Library close: ${JSON.stringify(afterCl)}`);
                }
            } finally {
                await page.evaluate(() => {
                    document.getElementById('pt-test-dyn-drawer')?.remove();
                    document.getElementById('st-gallery-btn')?.remove();
                    document.getElementById('charlib-embedded-container')?.remove();
                }).catch(() => {});
            }
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        if (saved) {
            await page.evaluate(values => {
                const settings = SillyTavern.getContext().extensionSettings.mobileUI;
                Object.assign(settings, values);
                SillyTavern.getContext().saveSettingsDebounced();
            }, saved).catch(() => {});
        }
        await page.waitForTimeout(2000);
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
