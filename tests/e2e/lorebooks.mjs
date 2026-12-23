// The Lorebooks place (DESIGN.md → Key screens → Lorebooks), on a phone and on desktop: the Lorebooks page
// (Active lorebooks, Activation settings, New lorebook, Import, every lorebook as a row), a lorebook's page
// (with Lorebook pages off: SillyTavern's editor for that one lorebook, its name in the header; lorebook-pages.mjs has the pages), Activation settings, Back, and
// deleting the open lorebook. It makes its own test lorebook and deletes it. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/lorebooks.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/lorebooks';
const BOOK = 'Pocket Tavern lorebook test';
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
    const state = await page.evaluate(() => ({ page: document.documentElement.dataset.ptPage ?? '', real: document.getElementById('pt-page')?.dataset.page ?? '', mode: document.documentElement.dataset.ptWi ?? '', title: document.querySelector('.pt-ab-title')?.textContent, sheet: !!document.getElementById('pt-sheet') }));
    throw new Error(`${label}: ${JSON.stringify(state)}`);
});

const visible = selector => { const node = document.querySelector(selector); return !!node && node.getClientRects().length > 0 && getComputedStyle(node).display !== 'none'; };
const tapRow = title => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === title)?.click();
const home = page => waitFor(page, 'the Lorebooks page', () => document.getElementById('pt-page')?.dataset.page === 'pt-lorebooks');
const back = async (page, phone) => {
    if (phone) await page.locator('#pt-appbar .pt-ab-back').click();
    else await page.keyboard.press('Escape');
    await home(page);
};

for (const layout of ['phone', 'desktop']) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/Mobile-UI|PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    console.log(`${layout}:`);
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(5000);
        await page.evaluate(() => { SillyTavern.getContext().extensionSettings.mobileUI.lorePages = false; });
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); });
        await page.waitForTimeout(200);
        await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-lorebooks"]').click());
        await home(page);
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}/${layout}-home.png` });

        await step('the Lorebooks page: Global lorebooks with how many are on, Activation settings, New lorebook, Make with the assistant, Import, then every lorebook (issue #26)', async () => {
            const shown = await page.evaluate(() => ({
                titles: [...document.querySelectorAll('#pt-page .pt-list-row-title')].map(node => node.textContent),
                value: document.querySelector('#pt-page .pt-list-row--picker .pt-list-row-value')?.textContent,
                books: [...document.getElementById('world_editor_select').options].filter(option => option.value !== '').map(option => option.textContent.trim()),
                active: document.getElementById('world_info').selectedOptions.length,
            }));
            if (shown.titles.slice(0, 5).join('|') !== 'Global lorebooks|Activation settings|New lorebook|Make with the assistant|Import') throw new Error(JSON.stringify(shown.titles));
            if (shown.titles.slice(5).join('|') !== shown.books.join('|')) throw new Error(`rows ${JSON.stringify(shown.titles.slice(5))} vs ${JSON.stringify(shown.books)}`);
            if (shown.value !== `${shown.active} of ${shown.books.length}`) throw new Error(`value ${shown.value}`);
        });

        await step('a lorebook made in SillyTavern shows up as a row at once', async () => {
            await page.evaluate(async name => {
                const context = SillyTavern.getContext();
                await context.saveWorldInfo(name, { entries: {} }, true);
                await context.updateWorldInfoList();
            }, BOOK);
            await waitFor(page, 'the new row', name => [...document.querySelectorAll('#pt-page .pt-list-row-title')].some(node => node.textContent === name), BOOK);
        });

        await step("its row opens its page: its name in the header, its tools and entries, and none of World Info's other parts", async () => {
            await page.evaluate(tapRow, BOOK);
            await waitFor(page, 'the lorebook page', name => document.documentElement.dataset.ptPage === 'WI-SP-button' && document.documentElement.dataset.ptWi === 'book' && document.querySelector('.pt-ab-title')?.textContent === name, BOOK);
            // New entry is Pocket Tavern's labelled button; it presses SillyTavern's hidden one.
            await waitFor(page, 'its tools', () => !!document.querySelector('.pt-tb--lorebook .pt-preset-act--primary')?.offsetParent, null, 10000);
            for (let i = 0; i < 3; i++) {
                await page.evaluate(() => document.querySelector('.pt-tb--lorebook .pt-preset-act--primary').click());
                await page.waitForTimeout(250);
            }
            await waitFor(page, 'three entries', () => document.querySelectorAll('#world_popup_entries_list .world_entry').length >= 3, null, 10000);
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${OUT}/${layout}-book.png` });
            const parts = await page.evaluate(visible => ({
                top: new Function(`return (${visible})`)()('#wiTopBlock'),
                create: new Function(`return (${visible})`)()('#world_create_button'),
                select: new Function(`return (${visible})`)()('#world_editor_select'),
                search: new Function(`return (${visible})`)()('#world_info_search'),
                tab: document.querySelector('.pt-tab-on')?.dataset.tab,
            }), visible.toString());
            if (parts.top || parts.create || parts.select || !parts.search || parts.tab !== 'pt-lorebooks') throw new Error(JSON.stringify(parts));
        });

        await step('redesigned entry cards show strategy pills, compact metadata, and quick filters without raw 4-column inputs', async () => {
            const cardInfo = await page.evaluate(() => {
                const entry = document.querySelector('#world_popup_entries_list .world_entry');
                const rawMeta = entry?.querySelector('.WIEnteryHeaderControls');
                const pill = entry?.querySelector('.pt-entry-state');
                const compactMeta = entry?.querySelector('.pt-entry-meta');
                const filterBar = document.getElementById('pt-lore-filter');
                return {
                    filterCount: filterBar?.querySelectorAll('.pt-lore-chip').length ?? 0,
                    rawHidden: !rawMeta || getComputedStyle(rawMeta).display === 'none',
                    stateText: pill?.textContent?.trim() ?? '',
                    metaText: compactMeta?.textContent?.trim() ?? '',
                };
            });
            if (cardInfo.filterCount !== 4 || !cardInfo.rawHidden || !cardInfo.stateText || !cardInfo.metaText) {
                throw new Error(JSON.stringify(cardInfo));
            }
            // Cycling the strategy pill switches the first entry to Constant and the Constant filter isolates it.
            await page.locator('#world_popup_entries_list .world_entry .pt-entry-state').first().click();
            await waitFor(page, 'first entry Constant', () => document.querySelector('#world_popup_entries_list .world_entry')?.dataset.ptState === 'constant');
            await page.locator('#pt-lore-filter .pt-lore-chip[data-filter="constant"]').click();
            await waitFor(page, 'Constant filter applied', () => {
                const visibleCards = [...document.querySelectorAll('#world_popup_entries_list .world_entry')].filter(el => getComputedStyle(el).display !== 'none');
                return visibleCards.length === 1;
            });
            await page.locator('#pt-lore-filter .pt-lore-chip[data-filter="all"]').click();
        });

        await step('a lorebook\'s tools are one row: New entry and ⋯ naming every action, Delete last; SillyTavern\'s icons hidden', async () => {
            const bar = await page.evaluate(() => {
                const row = document.querySelector('.pt-tb--lorebook');
                const shown = id => { const el = document.getElementById(id); return !!el && getComputedStyle(el).display !== 'none' && !!el.offsetParent; };
                return {
                    pills: [...(row?.querySelectorAll('button') ?? [])].map(button => button.textContent.trim()),
                    heights: [...(row?.querySelectorAll('button') ?? [])].map(button => Math.round(button.getBoundingClientRect().height)),
                    stShown: ['world_popup_new', 'world_popup_delete', 'world_popup_name_button', 'OpenAllWIEntries', 'world_refresh'].filter(shown),
                    search: shown('world_info_search'),
                };
            });
            if (bar.pills[0] !== 'New entry' || bar.pills.length !== 2) throw new Error(`toolbar: ${JSON.stringify(bar)}`);
            if (bar.heights.some(height => height < 44)) throw new Error(`toolbar buttons under 44px: ${bar.heights}`);
            if (bar.stShown.length) throw new Error(`SillyTavern's icons still show: ${bar.stShown}`);
            if (!bar.search) throw new Error('the search field went with the icons');
            await page.locator('.pt-tb--lorebook .pt-tb-more').click();
            await waitFor(page, 'the lorebook menu', () => document.querySelectorAll('#pt-sheet .pt-menu-row-danger').length > 0);
            const rows = await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-menu-row')].map(row => row.querySelector('.pt-row-text > span')?.textContent ?? ''));
            await page.keyboard.press('Escape');
            for (const want of ['Open all entries', 'Rename lorebook', 'Export lorebook']) if (!rows.includes(want)) throw new Error(`menu lacks ${want}: ${rows}`);
            if (rows.at(-1) !== 'Delete lorebook') throw new Error(`Delete is not last: ${rows}`);
            await page.waitForTimeout(400);
        });

        await step('the filter strip counts the whole lorebook, not only the entries on this page', async () => {
            // 30 entries: more than SillyTavern shows on one page. Written with SillyTavern's own functions.
            const total = await page.evaluate(async name => {
                const context = SillyTavern.getContext();
                const wi = await import('/scripts/world-info.js');
                const data = await context.loadWorldInfo(name);
                for (let i = 0; i < 27; i++) {
                    const entry = wi.createWorldInfoEntry(name, data);
                    Object.assign(entry, { key: [`place ${i}`], comment: `Place ${i}`, content: `Place ${i} is a quiet spot in the story.`, constant: i < 2, disable: i >= 25 });
                }
                await context.saveWorldInfo(name, data, true);
                wi.reloadEditor(name);
                return Object.keys(data.entries).length;
            }, BOOK);
            await waitFor(page, 'the entries reloaded', () => document.querySelectorAll('#world_popup_entries_list .world_entry').length > 3, null, 10000);
            await page.waitForTimeout(800);
            const counts = await page.evaluate(() => ({
                onPage: document.querySelectorAll('#world_popup_entries_list .world_entry').length,
                chips: Object.fromEntries([...document.querySelectorAll('#pt-lore-filter .pt-lore-chip')].map(chip => [chip.dataset.filter, Number(chip.querySelector('.pt-lore-chip-count')?.textContent.replace(/\D/g, '') || 0)])),
            }));
            if (counts.chips.all !== total) throw new Error(`All says ${counts.chips.all}, the book has ${total}: ${JSON.stringify(counts)}`);
            if (counts.onPage >= total) throw new Error(`all ${total} entries fit on one page: ${JSON.stringify(counts)}`);
            if (counts.chips.disabled !== 2 || counts.chips.constant < 2) throw new Error(JSON.stringify(counts));
        });

        await step('opening an entry shows the structured 4-tab editor with unified top-bar navigation and respects motion off (issues #28, #29)', async () => {
            await page.locator('#world_popup_entries_list .world_entry .pt-entry-meta').first().click();
            await waitFor(page, 'entry editor opened', () => !!document.querySelector('#world_popup_entries_list .world_entry.pt-entry-open .pt-entry-tabs'));
            await page.waitForTimeout(350);
            const tabs = await page.evaluate(() => [...document.querySelectorAll('.world_entry.pt-entry-open .pt-etab')].map(el => el.dataset.etab));
            if (tabs.join(',') !== 'content,triggers,placement,advanced') throw new Error(JSON.stringify(tabs));
            // TauriTavern hides what its watcher counts as out of sight; an opened entry stays (issue #47).
            const kept = await page.evaluate(() => {
                const css = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '#world_popup_entries_list > .world_entry { content-visibility: auto; } #world_popup_entries_list > .world_entry.dormant { content-visibility: hidden; } #world_popup_entries_list > .world_entry.dormant > .world_entry_form > .inline-drawer > .inline-drawer-header { display: none; }' }));
                const open = document.querySelector('.world_entry.pt-entry-open');
                const was = open.classList.contains('dormant');
                open.classList.add('dormant');
                try {
                    return ['.pt-entry-tabs', 'textarea[name="content"], .tt-codemirror-editor'].every(want => [...open.querySelectorAll(want)].some(el => el.checkVisibility({ contentVisibilityAuto: true }) && el.offsetHeight > 0));
                } finally {
                    css.remove();
                    open.classList.toggle('dormant', was);
                }
            });
            if (!kept) throw new Error('an entry TauriTavern counts as out of sight goes blank');
            // Content tab shows textarea[name="content"], hides raw Placement controls, and uses the top bar instead of a duplicate inner back arrow (issue #28).
            const onContent = await page.evaluate(() => {
                const open = document.querySelector('.world_entry.pt-entry-open');
                const innerBack = open.querySelector('.world_entry_thin_controls > .inline-drawer-toggle');
                const appBack = document.querySelector('#pt-appbar .pt-ab-back');
                return {
                    // TauriTavern shows its own text editor in place of the textarea.
                    contentShown: getComputedStyle(open.querySelector('textarea[name="content"]')).display !== 'none' || !!open.querySelector('.tt-codemirror-editor')?.checkVisibility(),
                    placementHidden: getComputedStyle(open.querySelector('.WIEnteryHeaderControls')).display === 'none',
                    innerBackHidden: !innerBack || getComputedStyle(innerBack).display === 'none',
                    appBackShown: !!appBack && getComputedStyle(appBack).display !== 'none',
                    appSub: document.querySelector('#pt-appbar .pt-ab-sub')?.textContent ?? '',
                };
            });
            if (!onContent.contentShown || !onContent.placementHidden || !onContent.innerBackHidden || !onContent.appBackShown || onContent.appSub !== BOOK) {
                throw new Error(JSON.stringify(onContent));
            }
            await page.screenshot({ path: `${OUT}/${layout}-entry-editor.png` });
            // Motion off disables animations on the entry editor (issue #29).
            const noAnim = await page.evaluate(() => {
                document.documentElement.classList.add('pt-motion-off');
                const anim = getComputedStyle(document.querySelector('.world_entry.pt-entry-open')).animationName;
                document.documentElement.classList.remove('pt-motion-off');
                return anim;
            });
            if (noAnim !== 'none') throw new Error(`expected animationName none with motion off, got ${noAnim}`);
            // Switch to Placement tab and verify Position/Order controls appear.
            await page.locator('.world_entry.pt-entry-open .pt-etab[data-etab="placement"]').click();
            await waitFor(page, 'Placement tab active', () => document.querySelector('.world_entry.pt-entry-open')?.dataset.ptEtab === 'placement');
            await page.waitForTimeout(250);
            const onPlacement = await page.evaluate(() => {
                const open = document.querySelector('.world_entry.pt-entry-open');
                return getComputedStyle(open.querySelector('.WIEnteryHeaderControls')).display !== 'none';
            });
            if (!onPlacement) throw new Error('Placement controls did not appear');
            await page.screenshot({ path: `${OUT}/${layout}-entry-placement.png` });
            // Close the entry back to the lorebook list via the top app bar back button (issue #28).
            await page.locator('#pt-appbar .pt-ab-back').click();
            await waitFor(page, 'entry closed', () => !document.querySelector('#world_popup_entries_list .world_entry.pt-entry-open'));
        });

        await step('an entry opens as a solid page with its own name from the first frame, and Back has the lorebook\'s name at once', async () => {
            const seen = await page.evaluate(async () => {
                const frame = () => new Promise(done => requestAnimationFrame(done));
                const title = () => document.querySelector('#pt-appbar .pt-ab-title')?.textContent ?? '';
                document.querySelector('#world_popup_entries_list .world_entry .pt-entry-meta').click();
                await frame();
                const open = document.querySelector('.world_entry.pt-entry-open');
                const opened = {
                    open: !!open?.querySelector('.pt-entry-tabs'),
                    solid: open ? getComputedStyle(open).opacity : '',
                    background: open ? getComputedStyle(open).backgroundColor : '',
                    title: title(),
                    name: open?.querySelector('textarea[name="comment"]')?.value ?? '',
                };
                await new Promise(done => setTimeout(done, 400));
                document.querySelector('#pt-appbar .pt-ab-back').click();
                await frame();
                return { ...opened, stillOpen: !!document.querySelector('.world_entry.pt-entry-open'), after: title() };
            });
            if (!seen.open || seen.solid !== '1' || /, 0\)$|transparent/.test(seen.background) || seen.stillOpen || seen.after !== BOOK || (seen.name && seen.title !== seen.name)) throw new Error(JSON.stringify(seen));
        });

        await step(phone ? '‹ goes back to the Lorebooks page' : 'Escape goes back to the Lorebooks page', async () => {
            await back(page, phone);
        });

        await step('Activation settings is its own page, without the editor', async () => {
            await page.evaluate(tapRow, 'Activation settings');
            await waitFor(page, 'the settings page', () => document.documentElement.dataset.ptWi === 'settings' && document.querySelector('.pt-ab-title')?.textContent === 'Activation settings');
            await page.waitForTimeout(500);
            await page.screenshot({ path: `${OUT}/${layout}-settings.png` });
            const parts = await page.evaluate(() => ({
                editor: !!document.getElementById('world_popup')?.getClientRects().length && getComputedStyle(document.getElementById('world_popup')).display !== 'none',
                depth: !!document.getElementById('world_info_depth')?.closest('.inline-drawer-content')?.getClientRects().length,
            }));
            if (parts.editor || !parts.depth) throw new Error(JSON.stringify(parts));
            await back(page, phone);
        });

        await step('Global lorebooks opens the lorebook picker', async () => {
            await page.evaluate(tapRow, 'Global lorebooks');
            await waitFor(page, 'the picker', () => !!document.querySelector('#pt-sheet.pt-sheet-open .pt-panel'));
            // After the sheet's slide-in, so screenshots compare cleanly.
            await page.waitForTimeout(600);
            await page.screenshot({ path: `${OUT}/${layout}-active.png` });
            await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
            await waitFor(page, 'picker closed', () => !document.getElementById('pt-sheet'));
        });

        await step('deleting the open lorebook goes back to the Lorebooks page, without its row', async () => {
            await page.evaluate(tapRow, BOOK);
            await waitFor(page, 'the lorebook page', name => document.querySelector('.pt-ab-title')?.textContent === name, BOOK);
            await page.evaluate(async name => (await import('/scripts/world-info.js')).deleteWorldInfo(name), BOOK);
            await home(page);
            await waitFor(page, 'the row gone', name => ![...document.querySelectorAll('#pt-page .pt-list-row-title')].some(node => node.textContent === name), BOOK);
        });

        await step('Lorebook interface set to Off (or the other layout) uses SillyTavern\'s own World Info (issue #16)', async () => {
            const otherLayout = phone ? 'desktop' : 'phone';
            for (const mode of ['off', otherLayout]) {
                // Start from another place so tapping Lorebooks opens it fresh.
                await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-settings"]').click());
                await waitFor(page, 'Settings before lorebook check', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
                await page.evaluate(value => {
                    const select = document.getElementById('pt_lorebook_ui');
                    select.value = value;
                    select.dispatchEvent(new Event('change', { bubbles: true }));
                }, mode);
                await waitFor(page, `lorebook UI off (${mode})`, () => !document.documentElement.classList.contains('pt-lore-ui'));
                await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-lorebooks"]').click());
                await waitFor(page, 'vanilla World Info opened', () => document.documentElement.dataset.ptPage === 'WI-SP-button' && !document.documentElement.dataset.ptWi);
                await page.waitForTimeout(350);
                if (mode === 'off') await page.screenshot({ path: `${OUT}/${layout}-vanilla-lorebook.png` });
                const vanilla = await page.evaluate(() => ({
                    loreUi: document.documentElement.classList.contains('pt-lore-ui'),
                    loreCards: document.documentElement.classList.contains('pt-lorecards'),
                    dataWi: document.documentElement.dataset.ptWi ?? '',
                    top: !!document.getElementById('wiTopBlock') && getComputedStyle(document.getElementById('wiTopBlock')).display !== 'none',
                    select: !!document.getElementById('world_editor_select') && !document.getElementById('world_editor_select').classList.contains('pt-native-hidden'),
                    backHidden: getComputedStyle(document.querySelector('.pt-ab-back')).display === 'none',
                }));
                if (vanilla.loreUi || vanilla.loreCards || vanilla.dataWi || !vanilla.top || !vanilla.select || !vanilla.backHidden) {
                    throw new Error(`${mode}: ${JSON.stringify(vanilla)}`);
                }
            }
            // Put it back to both and confirm Pocket Tavern's Lorebooks page returns.
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-settings"]').click());
            await waitFor(page, 'Settings before restore', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
            await page.evaluate(() => {
                const select = document.getElementById('pt_lorebook_ui');
                select.value = 'both';
                select.dispatchEvent(new Event('change', { bubbles: true }));
            });
            await waitFor(page, 'lorebook UI back on', () => document.documentElement.classList.contains('pt-lore-ui'));
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-lorebooks"]').click());
            await home(page);
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        await page.evaluate(async name => {
            SillyTavern.getContext().extensionSettings.mobileUI.lorePages = true;
            SillyTavern.getContext().saveSettingsDebounced();
            const select = document.getElementById('pt_lorebook_ui');
            if (select && select.value !== 'both') {
                select.value = 'both';
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
            if (SillyTavern.getContext().getWorldInfoNames().includes(name)) await (await import('/scripts/world-info.js')).deleteWorldInfo(name);
        }, BOOK).catch(() => {});
        await page.waitForTimeout(1500);
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
