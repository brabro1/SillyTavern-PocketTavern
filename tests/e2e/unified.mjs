// One look everywhere (DESIGN.md → One look): with a theme, font, corners and edges nobody would pick by accident, every
// place, page, tab and sheet on a phone and on desktop must follow them, SillyTavern's own screens too. What does
// not belong to the theme (a colour, a font, a corner) or moves in another way than the app does, fails, with the
// element's name. Puts every setting back. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/unified.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/unified';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
let failed = 0;

const LOOK = {
    theme: 'custom:one-look', corners: 22, edges: 'lines', depth: 'flat', uiFont: 'serif', chatLook: 'quiet', uiStyle: 'quiet', motion: 'full',
    accentColor: '', adaptiveAccent: false, themeBackdrop: true,
};
const THEME = {
    id: 'custom:one-look', name: 'One look', mode: 'light', bg: '#ffe9a8', raised: '#fff6da', elevated: '#ffdc7a', text: '#3a0050', muted: '#7a3b8f',
    quote: '#a0005a', accent: '#c2006e', backdrop: '#ffe9a8', user: 'rgba(194,0,110,.12)', bot: 'rgba(58,0,80,.06)',
};

/** Pictures, colour samples and other things whose colour is the user's or the picture's, not the theme's. */
const NOT_THEMED = [
    'img', '.avatar', '.pt-avatar', '.bg_example', '.bg_example *', '.pt-swatch', '.pt-theme-card *', '.pt-quick-tag-dot', '.pt-filter-dot', '.tag', '.ch_fav_icon', '.pt-hero-card *',
    '.online_status_indicator', 'toolcool-color-picker', '.pt-pick-card *', '#shadow_select_chat_popup', '.gg-version-badge',
].join(',');
/** Where the reading font or a code font belongs, or a glyph is drawn with an icon or emoji font. */
const OTHER_FONTS = '#send_textarea, .edit_textarea, .monospace, code, pre, textarea[data-macros], [class*="fa-"], .switch_input_type_icon, .pt-code, .pt-user-css *, [style*="font-family"], .drag-handle, .bg_example *, .paginationjs a';
/** Moves that are the app's own: the page move, and the few keyframes in styles/shell/motion.css. */
const OWN_MOVES = /^(pt-(fade|up|down|pulse|spin|send-press|stop-pulse|win-pulse|ctx-grow|sync-slide)|fa-spin|hide-scroll)$/;

/** Everything on the screen that does not follow the theme. */
const strangers = ({ notThemed, otherFonts }) => {
    const root = getComputedStyle(document.documentElement);
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    canvas.canvas.width = canvas.canvas.height = 1;
    const rgba = value => {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = '#000';
        canvas.fillStyle = value;
        canvas.fillRect(0, 0, 1, 1);
        return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const names = ['bg', 'surface', 'surface-elevated', 'field', 'text-primary', 'text-secondary', 'text-muted', 'accent', 'accent-soft', 'on-accent', 'danger', 'ok', 'warn', 'info', 'on-danger', 'line', 'divider', 'switch-off', 'card-user', 'card-bot'];
    const palette = names.map(name => root.getPropertyValue(`--pt-${name}`).trim()).filter(Boolean).map(rgba);
    const quote = rgba(root.getPropertyValue('--SmartThemeQuoteColor').trim());
    const near = value => {
        const [r, g, b, a] = rgba(value);
        if (a < 40) return true;
        return [...palette, quote].some(p => Math.hypot(p[0] - r, p[1] - g, p[2] - b) < 22);
    };
    // The theme's colours mixed with each other are the theme's too (a soft fill, a disabled label).
    const mixed = value => {
        const [r, g, b] = rgba(value);
        return palette.some((p, i) => palette.slice(i + 1).some(q => {
            const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
            const len = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
            if (!len) return false;
            const at = Math.max(0, Math.min(1, ((r - p[0]) * d[0] + (g - p[1]) * d[1] + (b - p[2]) * d[2]) / len));
            return Math.hypot(p[0] + d[0] * at - r, p[1] + d[1] * at - g, p[2] + d[2] * at - b) < 14;
        }));
    };
    // SillyTavern adds a last ", sans-serif" to a few of its own rules: the same font.
    const family = el => getComputedStyle(el).fontFamily.replace(/(, sans-serif)+$/, '');
    const font = family(document.querySelector('.pt-tab'));
    const corners = ['--pt-radius', '--pt-radius-sm', '--pt-radius-xs'].map(name => parseFloat(root.getPropertyValue(name)));
    const label = el => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${[...el.classList].slice(0, 3).map(name => `.${name}`).join('')}`;
    const out = new Set();
    for (const el of document.querySelectorAll('body *')) {
        if (el.closest('#chat') || /^(SCRIPT|STYLE|OPTION|OPTGROUP|BR|SVG|PATH)$/i.test(el.tagName)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8 || rect.bottom < 0 || rect.top > innerHeight || rect.right <= 0 || rect.left >= innerWidth) continue;
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const style = getComputedStyle(el);
        const themed = !el.matches(notThemed) && !el.closest('.pt-avatar, .avatar');
        if (themed && !near(style.backgroundColor) && !mixed(style.backgroundColor)) out.add(`background ${style.backgroundColor} on ${label(el)}`);
        const words = [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim());
        if (words && themed && !near(style.color) && !mixed(style.color)) out.add(`text ${style.color} on ${label(el)}`);
        if (words && family(el) !== font && !el.closest(otherFonts)) out.add(`font ${style.fontFamily.slice(0, 40)} on ${label(el)}`);
        if (rect.height >= 30 && el.matches('button, .menu_button, input:not([type=checkbox], [type=range], [type=radio], [type=color]), textarea, select') && (rgba(style.backgroundColor)[3] > 40 || parseFloat(style.borderTopWidth))) {
            const corner = parseFloat(style.borderTopLeftRadius);
            const round = style.borderTopLeftRadius.includes('%') || corner >= Math.min(rect.width, rect.height) / 2 - 1;
            if (!round && corner && !corners.some(value => Math.abs(value - corner) < 1.5) && corner !== corners[0] + 4) out.add(`corner ${style.borderTopLeftRadius} on ${label(el)}`);
            if (!corner && !el.matches('[class*="pt-tab"], .pt-menu-row, .pt-list-row, .pt-hero-card')) out.add(`square corner on ${label(el)}`);
        }
    }
    // Nothing runs off the side of its page, however far down it is (a setting's explanation once started in the
    // last column and ended outside). What scrolls sideways on purpose is left out.
    for (const page of document.querySelectorAll('#pt-page, #pt-home, #top-settings-holder .drawer-content.openDrawer, #pt-appbar, dialog[open] .pt-panel')) {
        const box = page.getBoundingClientRect();
        if (box.width < 100) continue;
        for (const el of page.querySelectorAll('*')) {
            if (!(el.matches('button, input, textarea, select, .menu_button') || [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim()))) continue;
            const rect = el.getBoundingClientRect();
            if (rect.width < 8 || rect.height < 8 || (rect.left >= box.left - 1 && rect.right <= box.right + 1)) continue;
            if (/^(OPTION|OPTGROUP|SCRIPT|STYLE)$/.test(el.tagName) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
            let cut = false;
            for (let up = el.parentElement; up && up !== page && !cut; up = up.parentElement) cut = up.scrollWidth > up.clientWidth + 1 && getComputedStyle(up).overflowX !== 'visible' && !up.matches('.scrollableInner, .pt-page-body');
            if (!cut) out.add(`off the side by ${Math.round(Math.max(rect.right - box.right, box.left - rect.left))}px: ${label(el)}`);
        }
    }
    return [...out];
};

async function walk(layout) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const wait = ms => page.waitForTimeout(ms);
    const lines = [];
    // Every animation that starts on something the size of a page or a card, by name.
    await page.addInitScript(() => {
        window.__moves = [];
        document.addEventListener('animationstart', event => {
            const rect = event.target.getBoundingClientRect?.();
            if (rect && rect.width * rect.height > 40000) window.__moves.push(event.animationName);
        }, true);
    });
    const ready = async () => {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForFunction(() => document.querySelector('.pt-tab'));
        await wait(2500);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        await wait(300);
    };
    const step = async (name, go) => {
        try {
            await page.evaluate(() => { window.__moves.length = 0; });
            await go();
            await wait(700);
            const moves = [...new Set(await page.evaluate(() => window.__moves))].filter(move => !OWN_MOVES.test(move));
            const found = [...await page.evaluate(strangers, { notThemed: NOT_THEMED, otherFonts: OTHER_FONTS }), ...moves.map(move => `animation ${move}`)];
            await page.screenshot({ path: `${OUT}/${layout}-${name.toLowerCase().replace(/\W+/g, '-')}.png` });
            if (found.length) throw new Error(found.slice(0, 6).join('\n      '));
            lines.push(`  ✓ ${name}`);
        } catch (error) {
            failed++;
            lines.push(`  ✗ ${name}\n      ${String(error?.message ?? error).split('\n').slice(0, 6).join('\n')}`);
        }
    };
    const tab = async id => {
        await page.evaluate(want => { if (document.documentElement.dataset.ptPage !== want) document.querySelector(`.pt-tab[data-tab="${want}"]`)?.click(); }, id);
        await wait(500);
    };
    // A place's own list: its tab, and the tab again when it came back on one of its pages.
    const root = async id => {
        await tab(id);
        if (phone && await page.evaluate(want => document.documentElement.dataset.ptPage !== want, id)) await tab(id);
        // On desktop the tab of the place you are in closes its panel: once more opens it at its root.
        if (!phone && await page.evaluate(want => document.documentElement.dataset.ptPage !== want, id)) await tab(id);
        for (let i = 0; i < 3 && await page.evaluate(want => document.getElementById('pt-page')?.dataset.page !== want, id); i++) {
            await page.evaluate(() => document.querySelector('#pt-appbar .pt-ab-back')?.click());
            await wait(500);
        }
        await wait(200);
    };
    const row = async title => {
        const there = await page.evaluate(text => {
            const found = [...document.querySelectorAll('#pt-page .pt-list-row')].find(item => item.querySelector('.pt-list-row-title')?.textContent === text);
            found?.click();
            return !!found;
        }, title);
        if (!there) throw new Error(`no row ${title}`);
        await wait(400);
    };

    await ready();
    const saved = await page.evaluate(({ look, theme }) => {
        const settings = SillyTavern.getContext().extensionSettings.mobileUI;
        const was = Object.fromEntries([...Object.keys(look), 'customThemes'].map(key => [key, settings[key]]));
        Object.assign(settings, look, { customThemes: [...(settings.customThemes ?? []), theme] });
        SillyTavern.getContext().saveSettingsDebounced();
        return was;
    }, { look: LOOK, theme: THEME });
    try {
        await wait(2000);
        await ready();
        await step('Start', async () => {});
        await step('Chats', () => tab('chat'));
        await step('Characters', () => tab('rightNavHolder'));
        await step('A character', () => page.evaluate(() => document.querySelector('#rm_print_characters_block .character_select')?.click()));
        await step('Their card', () => page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-character-actions .pt-button')].at(-1)?.click()));
        await step('Lorebooks', () => root('pt-lorebooks'));
        const lore = options => page.evaluate(options => { SillyTavern.getContext().extensionSettings.mobileUI.lore = options; }, options);
        await step('A lorebook', () => row('Eldoria'));
        // The second one: the first may be an entry that is always on, which has no keywords part.
        await step('An entry', () => page.locator('#pt-page .pt-lore-row-main').nth(1).click());
        await step('An entry, a part', () => page.locator('#pt-page [data-part="keys"]').click());
        await step('The assistant', async () => {
            // A talk as it is kept: one change of each kind, open, accepted and refused.
            await page.evaluate(() => localStorage.setItem('pt_talks', JSON.stringify({ 'book:Eldoria': [
                { you: true, text: 'What is missing?', about: [] },
                { you: false, text: 'The forest has **no ruler**.', reading: { whole: [{ uid: 0, why: 'all' }], listed: [], left: 0 }, cut: true, changes: [
                    { op: 'new', name: 'The Salt Court', title: 'The Salt Court', keys: ['salt court'], content: 'Nine judges.', set: {}, state: 'open' },
                    { op: 'new', name: 'The Eel Wives', title: 'The Eel Wives', keys: ['eel'], content: 'Forty women.', set: {}, state: 'open' },
                    { op: 'change', uid: 0, name: 'First', keys: ['one', 'two'], content: 'Another text.', set: { order: 120 }, state: 'open', heavy: true },
                    { op: 'delete', uid: 0, name: 'First', set: {}, state: 'refused' },
                ] },
            ] })));
            await root('pt-lorebooks');
            await row('Eldoria');
            await page.locator('#pt-page [aria-label="Assistant"]').click();
            await page.locator('.pt-assist-card').first().waitFor();
        });
        await lore({ advanced: true, view: 'table' });
        await step('A lorebook as a table', async () => { await root('pt-lorebooks'); await row('Eldoria'); });
        await step('An entry, Advanced editing', async () => {
            await page.locator('#pt-page .pt-lore-cell-name').first().click();
            await page.locator('#pt-page .pt-segment', { hasText: 'When' }).first().click();
        });
        await lore({});
        if (phone) {
            await step('AI', () => root('pt-ai'));
            for (const title of ['Connection settings', 'Presets & samplers', 'Prompts', 'Formatting']) await step(title, async () => { await root('pt-ai'); await row(title); });
        } else {
            for (const [name, id] of [['Presets', 'ai-config-button'], ['API', 'sys-settings-button'], ['Personas', 'persona-management-button'], ['Formatting', 'advanced-formatting-button'], ['Backgrounds', 'backgrounds-button']]) await step(name, () => tab(id));
        }
        for (const kind of ['Character', 'Persona', 'Lorebook']) {
            await step(`Create, ${kind}`, async () => {
                await root('pt-lorebooks');
                await row('Make with the assistant');
                await page.locator('#pt-page .pt-segment', { hasText: kind }).click();
            });
            await step(`Create, ${kind}, a part`, () => page.locator('#pt-page .pt-create-bar .pt-button').first().click());
        }
        await step('Settings', () => root('pt-settings'));
        for (const title of ['Appearance', 'Messages', 'Interface', 'Pocket Tavern', 'About', 'Look', 'Display', 'Chat', 'Characters', 'Sounds and more', ...(phone ? ['Personas', 'Extensions'] : [])]) await step(`Settings, ${title}`, async () => { await root('pt-settings'); await row(title); });
        await page.evaluate(async () => {
            const context = SillyTavern.getContext();
            await context.selectCharacterById(String(context.characters.length - 1));
        });
        await wait(1500);
        await step('A chat', () => page.evaluate(small => { if (document.documentElement.dataset.ptPage) document.querySelector(small ? '.pt-tab[data-tab="chat"]' : '.pt-tab-on')?.click(); }, phone));
        for (const [name, button] of [['The chat menu', '.pt-ab-menu'], ['Reply and tools', '.pt-plus-btn'], ['Who you are', '.pt-persona-chip']]) {
            await step(name, () => page.evaluate(sel => [...document.querySelectorAll(sel)].find(item => item.checkVisibility())?.click(), button));
            await page.keyboard.press('Escape');
            await wait(400);
        }
        const scene = async name => {
            await page.evaluate(() => [...document.querySelectorAll('.pt-ab-menu')].find(item => item.checkVisibility())?.click());
            await wait(500);
            await page.locator('#pt-sheet .pt-list-row', { hasText: name }).click();
            await wait(900);
        };
        await step('A chat as a scene', () => scene('Scene view'));
        await scene('Show as chat');
        await step('Story', async () => {
            await page.evaluate(() => [...document.querySelectorAll('.pt-ab-menu')].find(item => item.checkVisibility())?.click());
            await wait(500);
            await page.locator('#pt-sheet .pt-list-row', { hasText: /^Story/ }).click();
        });
        for (const part of ['Moments', 'Map']) await step(`Story, ${part}`, () => page.locator('#pt-page .pt-segment', { hasText: part }).click());
    } finally {
        await page.evaluate(was => {
            Object.assign(SillyTavern.getContext().extensionSettings.mobileUI, was);
            SillyTavern.getContext().saveSettingsDebounced();
        }, saved).catch(() => {});
        await wait(2000);
        await context.close();
    }
    return `${layout}:\n${lines.join('\n')}`;
}

// One after the other: both change the same settings on the same SillyTavern.
for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) console.log(await walk(layout));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
