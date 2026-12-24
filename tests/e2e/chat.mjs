// The chat (DESIGN.md → Key screens → The chat), on a phone and on desktop: the header, messages and
// their actions, versions, thinking, long messages, code, Jump to latest, and the placeholders while a
// chat loads. It works in a throwaway chat with Seraphina, filled with test messages, and deletes that
// chat afterwards (through SillyTavern's own functions). Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/chat.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/chat';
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

/** A new chat with Seraphina, filled with messages like a real chat's. Returns what is needed to clean up. */
async function makeTestChat(page) {
    return page.evaluate(async () => {
        const context = SillyTavern.getContext();
        const id = context.characters.findIndex(character => character.name === 'Seraphina');
        if (String(context.characterId) !== String(id)) await context.selectCharacterById(String(id));
        await new Promise(resolve => setTimeout(resolve, 800));
        const before = context.getCurrentChatId();
        const script = await import('/script.js');
        await script.doNewChat();
        await new Promise(resolve => setTimeout(resolve, 800));
        const file = context.getCurrentChatId();
        const now = Date.now();
        const user = context.name1;
        const bot = context.characters[id].name;
        const message = (fields, minutes) => ({ name: fields.is_user ? user : bot, is_user: false, is_system: false, send_date: new Date(now - minutes * 60000).toISOString(), extra: {}, ...fields });
        const long = Array.from({ length: 70 }, (_, i) => `Line ${i + 1}: the road wound on through the hills, past farms and a mill by the river.`).join('\n');
        const messages = [
            message({ is_user: true, mes: long }, 9),
            message({ mes: 'Here is the map code:\n```js\nconst route = ' + JSON.stringify('north-'.repeat(60)) + ';\n```\n\n| Day | Miles |\n|---|---|\n| 1 | 12 |\n| 2 | 15 |' }, 8),
            message({ is_user: true, mes: 'What do you think?' }, 7),
            message({ mes: 'We should rest by the river tonight.', extra: { reasoning: 'They walked far today. The river is close and safe; suggest resting there.', reasoning_duration: 4200 } }, 6),
            message({ is_user: true, mes: 'Tell me a story.' }, 5),
            message({ mes: 'Version two of the story.', swipes: ['Version one of the story.', 'Version two of the story.', 'Version three of the story.'], swipe_id: 1, swipe_info: [{}, {}, {}] }, 4),
        ];
        for (const item of messages) {
            context.chat.push(item);
            context.addOneMessage(item);
        }
        await context.saveChat();
        // Drawn again by SillyTavern, as when the chat is opened.
        await context.reloadCurrentChat();
        return { id, before, file };
    });
}

async function removeTestChat(page, made) {
    if (!made?.file) return;
    await page.evaluate(async ({ id, before, file }) => {
        const context = SillyTavern.getContext();
        if (before && before !== file) await context.openCharacterChat(before);
        else await (await import('/script.js')).doNewChat();
        await new Promise(resolve => setTimeout(resolve, 800));
        await (await import('/script.js')).deleteCharacterChatByName(String(id), file);
    }, made);
}

for (const layout of (process.env.LAYOUT ? [process.env.LAYOUT] : ['phone', 'desktop'])) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/Mobile-UI|PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
    await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
    console.log(`${layout}:`);
    let made = null;
    try {
        made = await makeTestChat(page);
        await page.waitForFunction(() => document.querySelectorAll('#chat .mes').length >= 6);
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${OUT}/${layout}-chat.png` });

        await step('the header is ‹ (phone) or home (desktop), the name and ⋯; no connection state', async () => {
            const header = await page.evaluate(() => {
                const shown = selector => { const el = document.querySelector(`#pt-appbar ${selector}`); return !!el && !el.hidden && getComputedStyle(el).display !== 'none'; };
                return { back: shown('.pt-ab-back'), home: shown('.pt-ab-home'), menu: shown('.pt-ab-menu'), title: document.querySelector('.pt-ab-title')?.textContent, sub: document.querySelector('.pt-ab-sub')?.textContent ?? '' };
            });
            if (header.back !== phone || header.home !== !phone || !header.menu || header.title !== 'Seraphina' || header.sub) throw new Error(JSON.stringify(header));
        });

        await step('a message has its header, the text across the width, ✎ and ⋯', async () => {
            const mes = await page.evaluate(() => {
                // A reply: your own message is a bubble as wide as its words (Quiet).
                const node = [...document.querySelectorAll('#chat .mes')].findLast(item => item.getAttribute('is_user') !== 'true');
                const text = node.querySelector('.mes_text').getBoundingClientRect();
                const card = node.getBoundingClientRect();
                return { edit: !!node.querySelector('.mes_edit'), more: !!node.querySelector('.extraMesButtonsHint'), name: node.querySelector('.name_text')?.textContent.trim(), share: text.width / card.width };
            });
            if (!mes.edit || !mes.more || !mes.name || mes.share < 0.8) throw new Error(JSON.stringify(mes));
        });

        if (!phone) {
            await step('with a mouse, ✎ and ⋯ stay quiet until the message is hovered', async () => {
                await page.mouse.move(5, 450);
                await page.waitForTimeout(300);
                const quiet = await page.evaluate(() => Number(getComputedStyle([...document.querySelectorAll('#chat .mes')].at(-2).querySelector('.extraMesButtonsHint')).opacity));
                const spot = await page.evaluate(() => { const r = [...document.querySelectorAll('#chat .mes')].at(-2).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 20 }; });
                await page.mouse.move(spot.x, spot.y);
                await page.waitForTimeout(300);
                const shown = await page.evaluate(() => Number(getComputedStyle([...document.querySelectorAll('#chat .mes')].at(-2).querySelector('.extraMesButtonsHint')).opacity));
                const hovered = await page.evaluate(({ x, y }) => ({ over: document.elementFromPoint(x, y)?.closest('.mes')?.getAttribute('mesid'), want: [...document.querySelectorAll('#chat .mes')].at(-2).getAttribute('mesid'), hover: [...document.querySelectorAll('#chat .mes:hover')].map(n => n.getAttribute('mesid')) }), spot);
                if (!(quiet < 0.5) || !(shown > 0.6)) throw new Error(`opacity ${quiet} → ${shown} ${JSON.stringify(hovered)}`);
            });
        }

        await step('⋯ on a message opens its menu in groups: the message first, Delete last and alone, every icon one size', async () => {
            await page.evaluate(() => [...document.querySelectorAll('#chat .mes')].at(-2).querySelector('.extraMesButtonsHint').click());
            await page.waitForFunction(() => document.querySelectorAll('#pt-sheet .pt-menu-row, #pt-sheet .pt-list-row').length > 0, null, { timeout: 5000 });
            const menu = await page.evaluate(() => ({
                lists: [...document.querySelectorAll('#pt-sheet .pt-menu-list')].map(list => [...list.querySelectorAll('.pt-menu-row')].map(row => row.textContent.trim())),
                icons: [...new Set([...document.querySelectorAll('#pt-sheet .pt-menu-row-icon')].map(icon => Math.round(icon.getBoundingClientRect().width)))],
            }));
            await page.screenshot({ path: `${OUT}/${layout}-message-menu.png` });
            const first = menu.lists[0] ?? [];
            const last = menu.lists.at(-1) ?? [];
            if (!first.some(row => row.includes('Copy')) || !first.some(row => row.includes('Edit'))) throw new Error(`first group: ${JSON.stringify(menu.lists)}`);
            if (last.length !== 1 || last[0] !== 'Delete message') throw new Error(`Delete is not last and alone: ${JSON.stringify(menu.lists)}`);
            if (menu.icons.length !== 1) throw new Error(`icons of several sizes: ${JSON.stringify(menu.icons)}`);
            await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
            await page.waitForFunction(() => !document.getElementById('pt-sheet'));
        });

        await step('the last reply shows its versions: ‹, 2/3 and › as 32px buttons with a 44px tap; ‹ goes to 1/3', async () => {
            const versions = await page.evaluate(() => {
                const last = document.querySelector('#chat .mes.last_mes');
                const box = selector => { const el = last.querySelector(selector); if (!el || getComputedStyle(el).display === 'none') return null; const r = el.getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); };
                const tap = selector => { const el = last.querySelector(selector); const after = getComputedStyle(el, '::after'); const r = el.getBoundingClientRect(); return Math.round(Math.min(r.width, r.height) - 2 * Math.min(parseFloat(after.top) || 0, parseFloat(after.left) || 0)); };
                return { left: box('.swipe_left'), right: box('.swipe_right'), count: last.querySelector('.swipes-counter')?.textContent.replace(/[​\s]/g, ''), tapLeft: tap('.swipe_left') };
            });
            if (versions.left < 30 || versions.right < 30 || versions.count !== '2/3' || versions.tapLeft < 44) throw new Error(JSON.stringify(versions));
            await page.evaluate(() => document.querySelector('#chat .mes.last_mes .swipe_left').click());
            await page.waitForFunction(() => (document.querySelector('#chat .mes.last_mes .swipes-counter')?.textContent ?? '').replace(/[​\s]/g, '') === '1/3'
                && document.querySelector('#chat .mes.last_mes .mes_text')?.textContent.includes('Version one'), null, { timeout: 5000 });
        });

        await step('thinking is a closed box that opens with a tap; while thinking, its title breathes', async () => {
            const closed = await page.evaluate(() => {
                const box = [...document.querySelectorAll('#chat .mes .mes_reasoning_details')].find(box => box.textContent.includes('river is close'));
                return box ? !box.open : null;
            });
            if (closed !== true) throw new Error(`thinking box closed: ${closed}`);
            const seen = await page.evaluate(() => { const box = [...document.querySelectorAll('#chat .mes .mes_reasoning_details')].find(item => item.textContent.includes('river is close')); return { display: getComputedStyle(box).display, mes: box.closest('.mes').getAttribute('mesid'), height: Math.round(box.getBoundingClientRect().height) }; });
            if (seen.display === 'none' || !seen.height) throw new Error(`the thinking box is not shown: ${JSON.stringify(seen)}`);
            // A real tap, at the end of the row where the arrow is (the whole row opens it).
            const row = await page.evaluate(() => { const r = [...document.querySelectorAll('#chat .mes .mes_reasoning_details')].find(box => box.textContent.includes('river is close')).querySelector('.mes_reasoning_summary').getBoundingClientRect(); return { x: r.right - 12, y: r.top + r.height / 2 }; });
            await page.mouse.click(row.x, row.y);
            await page.waitForFunction(() => [...document.querySelectorAll('#chat .mes .mes_reasoning_details')].find(box => box.textContent.includes('river is close'))?.open, null, { timeout: 3000 });
            const breathing = await page.evaluate(() => {
                const box = [...document.querySelectorAll('#chat .mes .mes_reasoning_details')].find(box => box.textContent.includes('river is close'));
                box.dataset.state = 'thinking';
                const name = getComputedStyle(box.querySelector('.mes_reasoning_header_title')).animationName;
                delete box.dataset.state;
                return name;
            });
            if (!breathing || breathing === 'none') throw new Error('the title does not breathe while thinking');
            await page.mouse.click(row.x, row.y);
        });

        await step('a long older message folds with Show more; code and tables scroll inside themselves', async () => {
            const state = await page.evaluate(() => {
                const long = document.querySelector('#chat .mes.pt-long');
                const pre = document.querySelector('#chat .mes .mes_text pre');
                const table = document.querySelector('#chat .mes .mes_text table');
                return {
                    long: !!long,
                    more: !!long?.querySelector('.pt-more-btn'),
                    pre: pre ? { scroll: [pre, pre.querySelector('code')].some(el => el && el.scrollWidth > el.clientWidth + 1), overflow: getComputedStyle(pre).overflowX, wrap: getComputedStyle(pre.querySelector('code') ?? pre).whiteSpace, copy: !!pre.querySelector('.pt-code-copy') } : null,
                    table: table ? getComputedStyle(table).overflowX : null,
                    pageWide: document.scrollingElement.scrollWidth > window.innerWidth + 1,
                };
            });
            if (!state.long || !state.more) throw new Error(`fold: ${JSON.stringify(state)}`);
            if (!state.pre || state.pre.overflow !== 'auto' || !state.pre.scroll || !state.pre.copy || state.table !== 'auto' || state.pageWide) throw new Error(`code: ${JSON.stringify(state)}`);
            await page.evaluate(() => document.querySelector('#chat .mes.pt-long .pt-more-btn').click());
            await page.waitForFunction(() => document.querySelector('#chat .mes.pt-long')?.classList.contains('pt-long-open'));
            await page.evaluate(() => document.querySelector('#chat .mes.pt-long .pt-more-btn').click());
        });

        await step('Focus mode hides chrome cleanly and toggles off again; + shows quick-switch chips', async () => {
            await page.locator('.pt-plus-btn').click();
            await page.waitForFunction(() => !!document.querySelector('#pt-sheet .pt-plus-quick-chip'), null, { timeout: 5000 });
            await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
            await page.waitForFunction(() => !document.getElementById('pt-sheet'));
            if (phone) {
                await page.locator('#pt-appbar .pt-ab-menu').click();
                await page.waitForFunction(() => [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].some(n => n.textContent === 'Focus mode'));
                await page.locator('#pt-sheet .pt-list-row', { hasText: 'Focus mode' }).click();
                await page.waitForFunction(() => document.documentElement.classList.contains('pt-focus-mode') && getComputedStyle(document.getElementById('pt-focus-exit')).display !== 'none');
                await page.locator('#pt-focus-exit').click();
                await page.waitForFunction(() => !document.documentElement.classList.contains('pt-focus-mode'));
                // The top bar's own button: full screen, no top bar, no tabs; leaving full screen ends it.
                await page.locator('#pt-appbar .pt-ab-focus').click();
                await page.waitForFunction(() => document.documentElement.classList.contains('pt-focus-mode') && !!document.fullscreenElement
                    && getComputedStyle(document.getElementById('pt-appbar')).display === 'none' && getComputedStyle(document.getElementById('pt-tabbar')).display === 'none', null, { timeout: 5000 });
                await page.evaluate(() => document.exitFullscreen());
                await page.waitForFunction(() => !document.documentElement.classList.contains('pt-focus-mode') && !document.fullscreenElement, null, { timeout: 5000 });
            } else {
                await page.locator('#pt-appbar .pt-ab-focus').click();
                await page.waitForFunction(() => document.documentElement.classList.contains('pt-focus-mode') && getComputedStyle(document.getElementById('pt-tabbar')).display === 'none');
                await page.keyboard.press('Escape');
                await page.waitForFunction(() => !document.documentElement.classList.contains('pt-focus-mode'));
            }
        });

        await step('Jump to latest appears when you scroll up and takes you to the end', async () => {
            // The long message unfolded, so the chat is well taller than the screen.
            await page.evaluate(() => { const long = document.querySelector('#chat .mes.pt-long'); if (long && !long.classList.contains('pt-long-open')) long.querySelector('.pt-more-btn').click(); });
            await page.waitForTimeout(300);
            await page.evaluate(() => { const chat = document.getElementById('chat'); chat.scrollTop = 0; chat.dispatchEvent(new Event('scroll')); });
            await page.waitForFunction(() => document.querySelector('.pt-jump')?.classList.contains('pt-jump-on'), null, { timeout: 5000 });
            await page.screenshot({ path: `${OUT}/${layout}-jump.png` });
            await page.evaluate(() => document.querySelector('.pt-jump').click());
            await page.waitForFunction(() => { const chat = document.getElementById('chat'); return chat.scrollHeight - chat.scrollTop - chat.clientHeight < 40; }, null, { timeout: 5000 });
        });

        await step('the "Not connected" banner makes its room above the messages: the last one stays in view', async () => {
            const before = await page.evaluate(() => SillyTavern.getContext().onlineStatus);
            const banner = on => page.waitForFunction(want => document.documentElement.classList.contains('pt-banner-connection') === want, on, { timeout: 8000 });
            try {
                await page.evaluate(async () => (await import('/script.js')).setOnlineStatus('Valid'));
                await banner(false);
                await page.evaluate(() => { const chat = document.getElementById('chat'); chat.scrollTop = chat.scrollHeight; });
                await page.waitForTimeout(300);
                await page.evaluate(async () => (await import('/script.js')).setOnlineStatus('no_connection'));
                await banner(true);
                await page.waitForTimeout(300);
                const gap = await page.evaluate(() => { const chat = document.getElementById('chat'); return Math.round(chat.scrollHeight - chat.scrollTop - chat.clientHeight); });
                if (gap > 2) throw new Error(`the chat ends ${gap}px below the screen`);
            } finally {
                await page.evaluate(async status => (await import('/script.js')).setOnlineStatus(status), before);
            }
        });

        await step('a chat that takes a moment to load shows still placeholders outside #chat, above the message box, then fades them', async () => {
            // TauriTavern keeps its own record of #chat and stops when a test empties it by hand.
            if (await page.evaluate(() => '__TAURITAVERN__' in window)) return;
            await page.evaluate(() => { const chat = document.getElementById('chat'); window.__ptSaved = [...chat.children]; chat.replaceChildren(); });
            try {
                if (await page.evaluate(() => new Promise(resolve => setTimeout(() => resolve(!!document.querySelector('.pt-chat-loading')), 120)))) throw new Error('placeholders showed before 300ms');
                await page.waitForFunction(() => !!document.querySelector('body > .pt-chat-loading .pt-chat-loading-mes'), null, { timeout: 2000 });
                await page.screenshot({ path: `${OUT}/${layout}-loading.png` });
                const box = await page.evaluate(() => {
                    const layer = document.querySelector('.pt-chat-loading').getBoundingClientRect();
                    const form = document.getElementById('form_sheld').getBoundingClientRect();
                    return { bottom: Math.round(layer.bottom), formTop: Math.round(form.top) };
                });
                if (box.bottom > box.formTop + 1) throw new Error(`placeholders cover the message box: ${JSON.stringify(box)}`);
            } finally {
                await page.evaluate(() => document.getElementById('chat').append(...window.__ptSaved));
            }
            await page.waitForFunction(() => !document.querySelector('.pt-chat-loading'), null, { timeout: 2000 });
        });

        await step('deleting every message leaves an empty chat, without loading placeholders over it', async () => {
            await page.evaluate(async () => {
                const context = SillyTavern.getContext();
                window.__ptMessages = structuredClone(context.chat);
                while (context.chat.length) await context.deleteLastMessage();
            });
            try {
                await page.waitForTimeout(900);
                const left = await page.evaluate(() => ({ messages: document.querySelectorAll('#chat .mes').length, placeholders: !!document.querySelector('.pt-chat-loading') }));
                if (left.messages || left.placeholders) throw new Error(JSON.stringify(left));
            } finally {
                await page.evaluate(async () => {
                    const context = SillyTavern.getContext();
                    context.chat.splice(0, context.chat.length, ...window.__ptMessages);
                    await context.saveChat();
                    await context.reloadCurrentChat();
                });
                await page.waitForTimeout(500);
            }
        });

        await step('RP formatting bar appears when focusing the message box and wraps text cleanly', async () => {
            try {
                await page.locator('#send_textarea').click();
                await page.waitForFunction(() => {
                    const bar = document.getElementById('pt-format-bar');
                    return !!bar && !bar.hidden && bar.querySelectorAll('.pt-fmt-btn').length === 4;
                }, null, { timeout: 5000 });
                await page.locator('#pt-format-bar .pt-fmt-btn[data-fmt="italic"]').click();
                const val = await page.locator('#send_textarea').inputValue();
                if (val !== '**') throw new Error(`unexpected formatted value: ${JSON.stringify(val)}`);
            } finally {
                await page.evaluate(() => {
                    const box = document.getElementById('send_textarea');
                    if (box) { box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true })); box.blur(); }
                });
            }
        });

        await step('Save moment marks the message and lists it in Story → Moments; removing it there takes the mark off', async () => {
            try {
                await page.evaluate(() => document.querySelector('#chat .mes.last_mes .extraMesButtonsHint')?.click());
                await page.waitForFunction(() => !!document.querySelector('#pt-sheet.pt-sheet-open .pt-menu-row'), null, { timeout: 5000 });
                await page.locator('#pt-sheet .pt-menu-row', { hasText: 'Save moment' }).click();
                await page.waitForFunction(() => !!document.querySelector('#chat .mes.last_mes.pt-mes-pinned'), null, { timeout: 5000 });
                await page.locator('#pt-appbar .pt-ab-menu').click();
                await page.locator('#pt-sheet .pt-list-row', { hasText: /^Story/ }).click();
                await page.waitForFunction(() => document.documentElement.dataset.ptPage === 'pt-story', null, { timeout: 5000 });
                await page.locator('#pt-page .pt-segment', { hasText: 'Moments' }).click();
                await page.locator('#pt-page .pt-list-row .pt-icon-button').first().click();
                await page.waitForFunction(() => !document.querySelector('#chat .mes.pt-mes-pinned'), null, { timeout: 5000 });
                await page.locator('#pt-page .pt-segment', { hasText: 'Recap' }).click();
                await page.locator('#pt-appbar .pt-ab-back').click();
                await page.waitForFunction(() => !document.documentElement.dataset.ptPage, null, { timeout: 5000 });
            } finally {
                await page.evaluate(() => {
                    const s = SillyTavern.getContext().extensionSettings.mobileUI;
                    if (s?.pinnedMessages) { s.pinnedMessages = {}; SillyTavern.getContext().saveSettingsDebounced(); }
                    document.querySelector('#pt-sheet .pt-overlay-close')?.click();
                }).catch(() => {});
            }
        });

        await step('Delete messages selection mode hides edit buttons with zero overlap and shows a floating action bar', async () => {
            try {
                await page.evaluate(() => document.getElementById('option_delete_mes')?.click());
                await page.waitForFunction(() => document.documentElement.classList.contains('pt-del-mode'), null, { timeout: 5000 });
                await page.locator('#chat .mes .del_checkbox').last().click();
                await page.waitForTimeout(200);
                await page.screenshot({ path: `${OUT}/${layout}-delete-mode.png` });
                const state = await page.evaluate(() => {
                    const mes = document.querySelector('#chat .mes.last_mes');
                    const btns = mes?.querySelector('.mes_buttons');
                    const cb = mes?.querySelector('.del_checkbox');
                    const bar = document.getElementById('dialogue_del_mes');
                    const count = bar?.querySelector('.pt-del-count')?.textContent ?? '';
                    return {
                        btnsHidden: !btns || getComputedStyle(btns).display === 'none',
                        cbShown: !!cb && getComputedStyle(cb).display !== 'none',
                        barFlex: bar ? getComputedStyle(bar).display : '',
                        count,
                    };
                });
                if (!state.btnsHidden || !state.cbShown || state.barFlex !== 'flex' || !/selected/i.test(state.count)) {
                    throw new Error(JSON.stringify(state));
                }
            } finally {
                await page.evaluate(() => document.getElementById('dialogue_del_mes_cancel')?.click());
                await page.waitForFunction(() => !document.documentElement.classList.contains('pt-del-mode'), null, { timeout: 5000 }).catch(() => {});
            }
        });

        await step('Quiet: a reply is plain text on the page; your message is a bubble at the end side, without your picture or name', async () => {
            const before = await page.evaluate(() => {
                const old = document.documentElement.dataset.ptLook;
                document.documentElement.dataset.ptLook = 'quiet';
                return old;
            });
            // Moonlit Echoes, when it is installed, fades a message's colours over 0.8s.
            await page.waitForTimeout(1000);
            const look = await page.evaluate(old => {
                const all = [...document.querySelectorAll('#chat .mes')];
                const mine = all.findLast(mes => mes.getAttribute('is_user') === 'true');
                const reply = all.findLast(mes => mes.getAttribute('is_user') !== 'true');
                const chat = document.getElementById('chat').getBoundingClientRect();
                const bubble = mine.querySelector('.mes_text').getBoundingClientRect();
                const result = {
                    picture: getComputedStyle(mine.querySelector('.mesAvatarWrapper > .avatar')).display,
                    name: getComputedStyle(mine.querySelector('.name_text')).display,
                    atEnd: Math.round(chat.right - bubble.right),
                    fromStart: Math.round(bubble.left - chat.left),
                    timeRoom: Math.round(mine.querySelector('.mes_buttons').getBoundingClientRect().left - mine.querySelector('.timestamp').getBoundingClientRect().right),
                    replyFill: getComputedStyle(reply).backgroundColor,
                    replyShadow: getComputedStyle(reply).boxShadow,
                    replyName: getComputedStyle(reply.querySelector('.name_text')).display,
                };
                document.documentElement.dataset.ptLook = old;
                return result;
            }, before);
            if (look.picture !== 'none' || look.name !== 'none' || look.replyName === 'none') throw new Error(JSON.stringify(look));
            if (look.timeRoom < 0) throw new Error(`the time runs into the buttons: ${JSON.stringify(look)}`);
            if (look.atEnd > 120 || look.fromStart <= look.atEnd || look.replyFill !== 'rgba(0, 0, 0, 0)' || look.replyShadow !== 'none') throw new Error(JSON.stringify(look));
        });

        await step('Quiet, Bubbles, Flat and Editorial respect theme message colours, + quick chips wrap cleanly, and Whisper style is untouched (issues #22, #25, #33)', async () => {
            const prevLook = await page.evaluate(() => document.documentElement.dataset.ptLook || 'cards');
            try {
                // Issue #33: test custom user/bot tints across the looks (in Quiet only your bubble has a colour).
                for (const look of ['quiet', 'bubbles', 'flat', 'editorial']) {
                    const ok = await page.evaluate(mode => {
                        const root = document.documentElement;
                        root.dataset.ptLook = mode;
                        root.style.setProperty('--pt-card-user', 'rgb(18, 52, 86)');
                        root.style.setProperty('--pt-card-bot', 'rgb(24, 48, 36)');
                        const user = document.querySelector('#chat .mes[is_user="true"]');
                        const bot = document.querySelector('#chat .mes:not([is_user="true"])');
                        const uBg = user ? getComputedStyle(mode === 'quiet' ? user.querySelector('.mes_text') : user).backgroundColor : 'rgb(18, 52, 86)';
                        const bBg = bot ? getComputedStyle(bot).backgroundColor : 'rgb(24, 48, 36)';
                        root.style.removeProperty('--pt-card-user');
                        root.style.removeProperty('--pt-card-bot');
                        // The label of a new day has its room above the message in every look (it once lay on the message before it).
                        const first = document.querySelector('#chat > .mes');
                        const had = first.dataset.ptDay;
                        first.dataset.ptDay = 'Today';
                        const dayRoom = parseFloat(getComputedStyle(first).marginTop);
                        if (had === undefined) delete first.dataset.ptDay;
                        else first.dataset.ptDay = had;
                        return { mode, uBg, bBg, dayRoom };
                    }, look);
                    if (ok.uBg !== 'rgb(18, 52, 86)' || ok.bBg !== (look === 'quiet' ? 'rgba(0, 0, 0, 0)' : 'rgb(24, 48, 36)')) {
                        throw new Error(`theme tint ignored in ${look}: ${JSON.stringify(ok)}`);
                    }
                    if (ok.dayRoom < 32) throw new Error(`the day label has no room in ${look}: ${ok.dayRoom}px`);
                }
                // Issue #22: Whisper style (Moonlit Echoes) does not get day-divider ::before override.
                const whisperBefore = await page.evaluate(() => {
                    const mes = document.querySelector('#chat > .mes');
                    if (!mes) return 'none';
                    const prev = mes.dataset.ptDay;
                    mes.dataset.ptDay = 'Today';
                    document.body.classList.add('whisperstyle');
                    const content = getComputedStyle(mes, '::before').content;
                    document.body.classList.remove('whisperstyle');
                    if (prev === undefined) delete mes.dataset.ptDay;
                    else mes.dataset.ptDay = prev;
                    return content;
                });
                if (whisperBefore === '"Today"') throw new Error('day divider hijacked Moonlit Echoes whisperstyle ::before');

                // Issue #25: all quick-switch chips stay inside the + panel with zero horizontal clipping.
                await page.locator('.pt-plus-btn').click();
                await page.waitForFunction(() => !!document.querySelector('#pt-sheet.pt-sheet-open .pt-panel'), null, { timeout: 5000 });
                await page.waitForTimeout(300);
                const plusCheck = await page.evaluate(() => {
                    const panel = document.querySelector('#pt-sheet .pt-panel').getBoundingClientRect();
                    const chips = [...document.querySelectorAll('#pt-sheet .pt-plus-quick-chip')];
                    const clipped = chips.filter(el => el.getBoundingClientRect().right > panel.right + 1).length;
                    return { count: chips.length, clipped };
                });
                await page.screenshot({ path: `${OUT}/${layout}-plus-quick.png` });
                await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
                await page.waitForFunction(() => !document.getElementById('pt-sheet'), null, { timeout: 5000 });
                if (plusCheck.clipped > 0) throw new Error(`quick chips clipped in + panel: ${JSON.stringify(plusCheck)}`);
            } finally {
                await page.evaluate(look => {
                    document.documentElement.dataset.ptLook = look;
                    document.querySelector('#pt-sheet .pt-overlay-close')?.click();
                }, prevLook).catch(() => {});
            }
        });

        await step('desktop Focus mode spans full top bar (issue #36), context ring has no double %%, and + Lorebooks shows all scopes', async () => {
            if (!phone) {
                const focusBtn = page.locator('#pt-appbar .pt-ab-focus:visible').first();
                await focusBtn.click();
                await page.waitForFunction(() => document.documentElement.classList.contains('pt-focus-mode'), null, { timeout: 5000 });
                await page.waitForTimeout(200);
                const barRect = await page.evaluate(() => {
                    const rect = document.getElementById('pt-appbar').getBoundingClientRect();
                    return { left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width), vw: window.innerWidth };
                });
                await page.screenshot({ path: `${OUT}/desktop-focus-mode.png` });
                await focusBtn.click();
                await page.waitForFunction(() => !document.documentElement.classList.contains('pt-focus-mode'), null, { timeout: 5000 });
                if (barRect.left !== 0 || barRect.width < barRect.vw - 2) {
                    throw new Error(`Focus mode top bar cut off: ${JSON.stringify(barRect)}`);
                }
            }

            // Context ring big sheet must not render double %% (JS sets bare number, CSS ::after adds '%').
            const ctxInfo = await page.evaluate(async () => {
                const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => /SillyTavern-PocketTavern|ST-Mobile-UI/.test(el.href));
                const base = link ? new URL('.', link.href).href : `${location.origin}/scripts/extensions/third-party/ST-Mobile-UI/`;
                const mod = (await import(`${base}testing.js`)).contextRing;
                const prev = { used: mod.meter.used, max: mod.meter.max, breakdown: mod.meter.breakdown };
                mod.meter.used = 4600;
                mod.meter.max = 10000;
                mod.meter.breakdown = null;
                mod.openContextSheet();
                await new Promise(r => setTimeout(r, 250));
                const num = document.querySelector('#pt-sheet .pt-ctx-big .pt-ctx-num');
                const text = num?.textContent ?? '';
                const after = num ? getComputedStyle(num, '::after').content : '';
                document.querySelector('#pt-sheet .pt-overlay-close')?.click();
                mod.meter.used = prev.used;
                mod.meter.max = prev.max;
                mod.meter.breakdown = prev.breakdown;
                return { text, after };
            });
            await page.waitForFunction(() => !document.getElementById('pt-sheet'), null, { timeout: 5000 });
            if (ctxInfo.text !== '46' || !ctxInfo.after.includes('%')) {
                throw new Error(`context ring double/missing %: ${JSON.stringify(ctxInfo)}`);
            }

            // + Lorebooks pill reflects chat-bound lorebooks (not just global) and opens multi-scope sheet.
            const prevChatLore = await page.evaluate(() => {
                const meta = SillyTavern.getContext().chatMetadata;
                const prev = meta.world_info;
                meta.world_info = 'TestChatLore';
                return prev;
            });
            try {
                await page.locator('.pt-plus-btn').click();
                await page.waitForFunction(() => !!document.querySelector('#pt-sheet.pt-sheet-open .pt-panel'), null, { timeout: 5000 });
                await page.waitForTimeout(200);
                const chipText = await page.evaluate(() => {
                    const chip = [...document.querySelectorAll('#pt-sheet .pt-plus-quick-chip')].find(el => el.textContent.includes('Lorebooks'));
                    return chip?.textContent ?? '';
                });
                if (!chipText || chipText.includes('None')) throw new Error(`Lorebooks chip missed chat lorebook: ${chipText}`);
                await page.locator('#pt-sheet .pt-plus-quick-chip:has-text("Lorebooks")').click();
                await page.waitForFunction(() => {
                    const titles = [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(n => n.textContent);
                    return titles.includes('Global lorebooks') && titles.includes('Chat lorebook');
                }, null, { timeout: 5000 });
                const scopes = await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].map(n => n.textContent));
                if (!scopes.includes('Global lorebooks') || !scopes.includes('Character lorebooks') || !scopes.includes('Chat lorebook') || !scopes.includes('Persona lorebook')) {
                    throw new Error(`missing scopes in Lorebooks sheet: ${JSON.stringify(scopes)}`);
                }
                await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
                await page.waitForFunction(() => !document.getElementById('pt-sheet'), null, { timeout: 5000 });
            } finally {
                await page.evaluate(prev => {
                    const meta = SillyTavern.getContext().chatMetadata;
                    if (prev === undefined) delete meta.world_info;
                    else meta.world_info = prev;
                    document.querySelector('#pt-sheet .pt-overlay-close')?.click();
                }, prevChatLore).catch(() => {});
            }
        });

        await step('Short timestamps stay short after a swipe and after Continue, from the first moment', async () => {
            const seen = await page.evaluate(async () => {
                const script = await import('/script.js');
                const context = SillyTavern.getContext();
                const now = new Date().toISOString();
                const reply = { name: context.characters[context.characterId].name, is_user: false, is_system: false, send_date: now, extra: {}, mes: 'Second version.', swipes: ['First version.', 'Second version.'], swipe_id: 1, swipe_info: [{ send_date: now, extra: {} }, { send_date: now, extra: {} }] };
                context.chat.push(reply);
                context.addOneMessage(reply);
                await context.eventSource.emit(context.eventTypes.CHARACTER_MESSAGE_RENDERED, context.chat.length - 1, 'normal');
                await new Promise(done => setTimeout(done, 400));
                const id = context.chat.length - 1;
                const date = () => document.querySelector(`#chat .mes[mesid="${id}"] .ch_name .timestamp`);
                const frame = () => new Promise(done => requestAnimationFrame(done));
                const out = { before: date().textContent.trim(), full: date().dataset.ptFullTime ?? '', swiped: [], version: '', continued: '', other: '', otherFull: '' };
                // A real swipe back to the version before, looked at in every frame.
                document.querySelector(`#chat .mes[mesid="${id}"] .swipe_left`).click();
                for (let end = performance.now() + 1200; performance.now() < end;) {
                    await frame();
                    const text = date().textContent.trim();
                    if (out.swiped.at(-1) !== text) out.swiped.push(text);
                }
                out.version = context.chat[id].mes;
                // What SillyTavern does with the reply it has just continued: it draws the same message again.
                const other = new Date(Date.now() - 400 * 86400000).toISOString();
                script.addOneMessage(context.chat[id], { type: 'swipe', forceId: id });
                await frame();
                out.continued = date().textContent.trim();
                // A version written on another day shows its own day.
                context.chat[id].send_date = other;
                script.addOneMessage(context.chat[id], { type: 'swipe', forceId: id });
                await frame();
                out.otherFull = date().dataset.ptFullTime ?? '';
                out.other = date().textContent.trim();
                await script.deleteLastMessage();
                await context.saveChat();
                await context.reloadCurrentChat();
                await new Promise(done => setTimeout(done, 600));
                return out;
            });
            const long = text => !text || /\d{4}.*\d:\d\d/.test(text);
            if (!seen.full || seen.before === seen.full) throw new Error(`not short to begin with: ${JSON.stringify(seen)}`);
            if (seen.version !== 'First version.') throw new Error(`it did not swipe: ${JSON.stringify(seen)}`);
            if (seen.swiped.some(long) || long(seen.continued) || long(seen.other)) throw new Error(`the full date came back: ${JSON.stringify(seen)}`);
            if (seen.other === seen.continued || seen.otherFull === seen.full) throw new Error(`the date did not follow the message: ${JSON.stringify(seen)}`);
        });

        await step('Short timestamps toggle restores full timestamps (#39) and slash-command aborts never stick typing pill (#40)', async () => {
            // Issue #39: toggling Short timestamps (#pt_shortts) off immediately restores SillyTavern's full timestamp.
            const before = await page.evaluate(() => {
                const ts = document.querySelector('#chat .mes .ch_name .timestamp');
                return { text: ts?.textContent?.trim() ?? '', full: ts?.dataset?.ptFullTime ?? '' };
            });
            if (!before.text) throw new Error('no timestamp element found in chat');
            try {
                await page.evaluate(() => {
                    const cb = document.getElementById('pt_shortts');
                    if (!cb) throw new Error('missing #pt_shortts checkbox');
                    cb.checked = false;
                    cb.dispatchEvent(new Event('change', { bubbles: true }));
                });
                await page.waitForTimeout(200);
                const fullState = await page.evaluate(() => {
                    const ts = document.querySelector('#chat .mes .ch_name .timestamp');
                    return { text: ts?.textContent?.trim() ?? '', shortened: !!ts?.dataset?.ptTs };
                });
                if (fullState.shortened) throw new Error(`timestamp stayed shortened with compactTimestamps off: ${JSON.stringify(fullState)}`);
                if (before.full && fullState.text !== before.full) throw new Error(`expected full timestamp "${before.full}", got "${fullState.text}"`);
            } finally {
                await page.evaluate(() => {
                    const cb = document.getElementById('pt_shortts');
                    if (cb && !cb.checked) {
                        cb.checked = true;
                        cb.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
                await page.waitForTimeout(200);
            }

            // Issue #40: GENERATION_STARTED alone (e.g. /cleanallswipes aborting before generation) must NOT show #pt-typing-pill;
            // GENERATION_AFTER_COMMANDS shows it and GENERATION_ENDED clears it.
            const typingCheck = await page.evaluate(async () => {
                const { eventSource, eventTypes } = SillyTavern.getContext();
                await eventSource.emit(eventTypes.GENERATION_STARTED, 'normal', {}, false);
                const afterStartedOnly = !!document.getElementById('pt-typing-pill');
                await eventSource.emit(eventTypes.GENERATION_AFTER_COMMANDS, 'normal', {}, false);
                const afterCommands = !!document.getElementById('pt-typing-pill');
                await eventSource.emit(eventTypes.GENERATION_ENDED, 1);
                const afterEnded = !!document.getElementById('pt-typing-pill');
                return { afterStartedOnly, afterCommands, afterEnded };
            });
            if (typingCheck.afterStartedOnly || !typingCheck.afterCommands || typingCheck.afterEnded) {
                throw new Error(`typing pill lifecycle wrong: ${JSON.stringify(typingCheck)}`);
            }
        });

        await step('a reply names its model beside the character (short name, full name as its title); Model on replies turns it off', async () => {
            const setModel = model => page.evaluate(async value => {
                const { chat, eventSource, eventTypes } = SillyTavern.getContext();
                const id = chat.findLastIndex(message => !message.is_user && !message.is_system);
                if (id < 0) throw new Error('no reply in the chat');
                const extra = chat[id].extra ?? (chat[id].extra = {});
                const old = { model: extra.model, api: extra.api };
                if (value === null) {
                    if (old.model === undefined) delete extra.model;
                } else {
                    extra.model = value;
                    extra.api = 'openai';
                }
                await eventSource.emit(eventTypes.MESSAGE_EDITED, id);
                return { id, old };
            }, model);
            const read = id => page.evaluate(mesid => {
                const mes = document.querySelector(`#chat > .mes[mesid="${mesid}"]`);
                const label = mes?.querySelector('.ch_name .pt-model');
                const name = mes?.querySelector('.ch_name .name_text')?.getBoundingClientRect();
                const box = label?.getBoundingClientRect();
                const nameEl = mes?.querySelector('.ch_name .name_text');
                const time = mes?.querySelector('.ch_name .timestamp');
                return {
                    text: label?.textContent ?? '', title: label?.title ?? '', afterName: !!(box && name && (box.left >= name.right - 1 || box.top >= name.bottom - 1)),
                    // The label never cuts the name or the time ("Seraphi…", "11:43 / PM"); it shortens itself instead.
                    nameCut: !!nameEl && nameEl.scrollWidth > nameEl.clientWidth + 1,
                    timeCut: !!time && (time.scrollWidth > time.clientWidth + 1 || time.getClientRects().length > 1 || time.getBoundingClientRect().height > 24),
                };
            }, id);
            const { id, old } = await setModel('openrouter/anthropic/claude-sonnet-4-5-20250929');
            try {
                await page.waitForTimeout(250);
                const shown = await read(id);
                if (shown.text !== 'claude-sonnet-4-5') throw new Error(`model label reads "${shown.text}"`);
                if (!shown.title.includes('openrouter/anthropic/claude-sonnet-4-5-20250929')) throw new Error(`model label title is "${shown.title}"`);
                if (!shown.afterName) throw new Error('the model label is not after the name');
                if (shown.nameCut || shown.timeCut) throw new Error(`the model label cuts ${shown.nameCut ? 'the name' : 'the time'}`);
                await page.evaluate(() => {
                    const cb = document.getElementById('pt_modelnames');
                    if (!cb) throw new Error('missing #pt_modelnames switch');
                    cb.checked = false;
                    cb.dispatchEvent(new Event('change', { bubbles: true }));
                });
                await page.waitForTimeout(250);
                const off = await page.evaluate(() => ({ labels: document.querySelectorAll('#chat .pt-model').length, root: document.documentElement.classList.contains('pt-model-names') }));
                if (off.labels || off.root) throw new Error(`Model on replies off left ${JSON.stringify(off)}`);
            } finally {
                await page.evaluate(() => {
                    const cb = document.getElementById('pt_modelnames');
                    if (cb && !cb.checked) {
                        cb.checked = true;
                        cb.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
                await page.evaluate(async ({ mesid, previous }) => {
                    const { chat, eventSource, eventTypes } = SillyTavern.getContext();
                    const extra = chat[mesid].extra;
                    if (previous.model === undefined) delete extra.model; else extra.model = previous.model;
                    if (previous.api === undefined) delete extra.api; else extra.api = previous.api;
                    await eventSource.emit(eventTypes.MESSAGE_EDITED, mesid);
                }, { mesid: id, previous: old });
            }
        });

        await step('Phone hides scrollbars cleanly (#41) and desktop message editor never hides behind rail or sidebar (#42)', async () => {
            const scrollState = await page.evaluate(() => {
                const chat = document.getElementById('chat');
                const cs = getComputedStyle(chat);
                return {
                    scrollbarWidth: cs.scrollbarWidth,
                    overflowX: cs.overflowX,
                    gutter: chat.offsetWidth - chat.clientWidth,
                };
            });
            if (phone) {
                if (scrollState.scrollbarWidth !== 'none' || scrollState.overflowX !== 'hidden' || scrollState.gutter !== 0) {
                    throw new Error(`phone chat scrollbar still present: ${JSON.stringify(scrollState)}`);
                }
            } else {
                if (scrollState.scrollbarWidth === 'none') {
                    throw new Error(`desktop chat scrollbar was hidden: ${JSON.stringify(scrollState)}`);
                }
                // Issue #42: desktop message editor stays beside the left rail and any open left sidebar panel.
                const editBtn = page.locator('#chat .mes .mes_edit').last();
                await editBtn.click({ force: true });
                await page.waitForFunction(() => !!document.getElementById('curEditTextarea'), null, { timeout: 5000 });
                try {
                    const railCheck = await page.evaluate(() => {
                        const ed = document.querySelector('#chat .mes:has(#curEditTextarea)').getBoundingClientRect();
                        const rail = document.querySelector('.pt-tabbar').getBoundingClientRect();
                        return { edLeft: Math.round(ed.left), railRight: Math.round(rail.right), edRight: Math.round(ed.right), vw: window.innerWidth };
                    });
                    if (railCheck.edLeft < railCheck.railRight - 1) throw new Error(`editor covered by rail: ${JSON.stringify(railCheck)}`);
                    // Its buttons are in place from the first frame and line up with the text above them.
                    const buttons = await page.evaluate(() => {
                        const box = sel => document.querySelector(`#chat .mes:has(#curEditTextarea) ${sel}`).getBoundingClientRect();
                        const moving = [...document.querySelectorAll('#chat .mes:has(#curEditTextarea) .mes_edit_buttons, #chat .mes:has(#curEditTextarea) .mes_edit_buttons .menu_button')].filter(el => getComputedStyle(el).transitionProperty !== 'none' && parseFloat(getComputedStyle(el).transitionDuration)).length;
                        return { moving, left: Math.round(box('.mes_edit_cancel').left - box('#curEditTextarea').left), right: Math.round(box('.mes_edit_done').right - box('#curEditTextarea').right) };
                    });
                    if (buttons.moving || Math.abs(buttons.left) > 2 || Math.abs(buttons.right) > 2) throw new Error(`the editor's buttons: ${JSON.stringify(buttons)}`);

                    await page.locator('.pt-tab[data-tab="chat"]').click();
                    await page.waitForFunction(() => document.documentElement.dataset.ptPage === 'pt-chats', null, { timeout: 5000 });
                    await page.waitForTimeout(250);
                    await page.screenshot({ path: `${OUT}/desktop-editor-sidebar.png` });
                    const sideCheck = await page.evaluate(() => {
                        const ed = document.querySelector('#chat .mes:has(#curEditTextarea)').getBoundingClientRect();
                        const ta = document.getElementById('curEditTextarea').getBoundingClientRect();
                        const panel = document.getElementById('pt-page').getBoundingClientRect();
                        return {
                            edLeft: Math.round(ed.left),
                            taLeft: Math.round(ta.left),
                            panelRight: Math.round(panel.right),
                            edRight: Math.round(ed.right),
                            vw: window.innerWidth,
                        };
                    });
                    if (sideCheck.edLeft < sideCheck.panelRight - 1 || sideCheck.taLeft < sideCheck.panelRight - 1 || sideCheck.edRight > sideCheck.vw + 1) {
                        throw new Error(`editor covered by sidebar: ${JSON.stringify(sideCheck)}`);
                    }
                    await page.locator('.pt-tab[data-tab="chat"]').click();
                    await page.waitForFunction(() => !document.documentElement.dataset.ptPage, null, { timeout: 5000 });
                } finally {
                    await page.evaluate(() => document.querySelector('#chat .mes:has(#curEditTextarea) .mes_edit_cancel')?.click());
                    await page.waitForFunction(() => !document.getElementById('curEditTextarea'), null, { timeout: 5000 }).catch(() => {});
                }
            }
        });

        if (!phone) {
            await step('the chat moves with the panel beside it, both ways, and nothing stays behind', async () => {
                await page.evaluate(() => { if (document.documentElement.dataset.ptPage) document.querySelector('.pt-tab-on')?.click(); });
                await page.waitForTimeout(500);
                for (const way of ['open', 'close']) {
                    // Every frame of the move: the chat stands in the middle of the room the panel leaves it.
                    const frames = await page.evaluate(async () => {
                        const seen = [];
                        const rail = document.querySelector('.pt-tabbar').getBoundingClientRect().right;
                        document.querySelector('.pt-tab[data-tab="pt-lorebooks"]').click();
                        const start = performance.now();
                        while (performance.now() - start < 700) {
                            await new Promise(requestAnimationFrame);
                            const panel = document.querySelector('.pt-leaving') ?? (document.documentElement.dataset.ptPage ? document.getElementById('pt-page') : null);
                            const edge = panel?.getBoundingClientRect().right ?? rail;
                            const chat = document.getElementById('sheld').getBoundingClientRect();
                            seen.push({ left: Math.round(chat.left), off: Math.round((chat.left + chat.right - edge - innerWidth) / 2) });
                        }
                        return seen;
                    });
                    const lefts = new Set(frames.map(frame => frame.left));
                    const offs = frames.map(frame => frame.off);
                    if (lefts.size < 4) throw new Error(`${way}: the chat jumped (${[...lefts].join(', ')})`);
                    if (Math.max(...offs) - Math.min(...offs) > 4) throw new Error(`${way}: the chat is ${Math.min(...offs)} to ${Math.max(...offs)}px from the middle of its room`);
                }
                if (await page.locator('.pt-leaving').count()) throw new Error('the closed panel is still there');
            });
        }

        await step('the unsent message is kept even when SillyTavern reports the same chat again while you type', async () => {
            const result = await page.evaluate(async () => {
                const ctx = SillyTavern.getContext();
                const settings = ctx.extensionSettings.mobileUI;
                const was = settings.saveDrafts;
                settings.saveDrafts = true;
                const box = document.getElementById('send_textarea');
                const text = `PT draft check ${Date.now()}`;
                try {
                    box.value = text;
                    box.dispatchEvent(new Event('input', { bubbles: true }));
                    // Within the 400 ms before the draft is written, SillyTavern says the same chat changed.
                    await ctx.eventSource.emit(ctx.eventTypes.CHAT_CHANGED, ctx.getCurrentChatId());
                    await new Promise(done => setTimeout(done, 700));
                    const kept = Object.keys(localStorage).some(key => key.startsWith('pt_draft:') && localStorage.getItem(key) === text);
                    return { kept };
                } finally {
                    box.value = '';
                    box.dispatchEvent(new Event('input', { bubbles: true }));
                    await new Promise(done => setTimeout(done, 500));
                    settings.saveDrafts = was;
                }
            });
            if (!result.kept) throw new Error('the draft typed just before was not saved');
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        await removeTestChat(page, made).catch(error => console.log(`  (cleanup: ${error.message})`));
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
