// The Draft helper (DESIGN.md → The chat → Message box → Draft helper), on a phone and on desktop: the + menu's Write
// group, "Writing as" switching while the menu stays open, Enhance my draft through SillyTavern's Impersonate with a
// canned model reply (reasoning and a tracker cleaned away), the result bar with Regenerate, ‹ and Discard, the
// settings page, and turning the switch off taking everything away. The model is never called: the test page
// answers SillyTavern's own generate request. It switches the API back afterwards. Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/draft.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8000';
const OUT = 'results/draft';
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

const waitFor = (page, label, fn, arg, timeout = 10000) => page.waitForFunction(fn, arg, { timeout }).catch(async () => {
    const state = await page.evaluate(() => ({ box: document.querySelector('#send_textarea')?.value, bar: document.getElementById('pt-draft-bar')?.className, sheet: !!document.getElementById('pt-sheet') }));
    throw new Error(`${label}: ${JSON.stringify(state)}`);
});
const box = page => page.evaluate(() => document.querySelector('#send_textarea').value);
const sheetRow = text => [...document.querySelectorAll('#pt-sheet .pt-list-row')].find(row => row.textContent.includes(text))?.click();

const REPLIES = [
    '<think>plan the wave</think>I raise a hand in a small wave. "Hi there. Mind if I sit here?"\n<tracker>mood: calm</tracker>',
    'I wave again, a little shyer this time. "Hello."',
];

for (const layout of ['phone', 'desktop']) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => { if (/Mobile-UI|PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message); });
    // SillyTavern's own request to the model, answered here as a stream.
    const sent = [];
    await page.route('**/api/backends/chat-completions/generate', async route => {
        sent.push(route.request().postData() || '');
        const reply = REPLIES[Math.min(sent.length - 1, REPLIES.length - 1)];
        const body = reply.match(/.{1,12}/gs).map(piece => `data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`).join('') + 'data: [DONE]\n\n';
        await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body });
    });
    console.log(`${layout}:`);
    let api = null;
    let saved = null;
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(5000);
        await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
        api = await page.evaluate(() => document.getElementById('main_api').value);
        saved = await page.evaluate(() => JSON.stringify(SillyTavern.getContext().extensionSettings.mobileUI.draft ?? null));
        await page.evaluate(() => { const select = document.getElementById('main_api'); select.value = 'openai'; jQuery(select).trigger('change'); });
        await page.waitForTimeout(800);
        // Test page only: as if connected (the request never leaves the page).
        await page.evaluate(async () => (await import('/script.js')).setOnlineStatus('Connected'));
        await page.evaluate(async () => { const c = SillyTavern.getContext(); await c.selectCharacterById(String(c.characters.findIndex(x => x.name === 'Seraphina'))); });
        await page.waitForTimeout(2500);
        await page.locator('#send_textarea').fill('i wave and say hi');

        await step('+ starts with Write: Enhance my draft, Write for me, Continue my draft, Writing as', async () => {
            await page.locator('.pt-plus-btn').click();
            await waitFor(page, 'the + menu', () => !!document.querySelector('#pt-sheet .pt-list-header'));
            const groups = await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-list-section')].map(section => [section.querySelector('.pt-list-header')?.textContent, [...section.querySelectorAll('.pt-list-row-title')].map(node => node.textContent)]));
            if (groups[0]?.[0] !== 'Write' || groups[0][1].slice(0, 3).join('|') !== 'Enhance my draft|Write for me|Continue my draft' || !/^Writing as: /.test(groups[0][1][3])) throw new Error(JSON.stringify(groups));
            await page.screenshot({ path: `${OUT}/${layout}-menu.png` });
        });

        await step('"Writing as" moves to the next choice and the menu stays open', async () => {
            const name = () => page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-list-row-title')].find(node => /^Writing as/.test(node.textContent))?.textContent);
            const first = await name();
            await page.evaluate(sheetRow, 'Writing as');
            await page.waitForTimeout(250);
            const second = await name();
            if (!second || second === first || !await page.evaluate(() => !!document.getElementById('pt-sheet'))) throw new Error(`${first} → ${second}`);
            // Round to the start again (you → character → narrator).
            for (let i = 0; i < 2; i++) {
                await page.evaluate(sheetRow, 'Writing as');
                await page.waitForTimeout(200);
            }
            if (await name() !== first) throw new Error(`did not come back to ${first}`);
        });

        await step('Enhance my draft goes through Impersonate with the note, shows one busy status without character typing pill, and cleans the result', async () => {
            // Observe the live busy state while the first stream runs: no character typing pill,
            // no duplicate "Writing…" in the textarea placeholder, and RP formatting bar stepped aside.
            await page.evaluate(() => {
                window.__ptDraftObs = { sawBusy: false, sawCharTyping: false, sawDupPlaceholder: false, sawFormatBar: false, busyText: '' };
                const check = () => {
                    const bar = document.getElementById('pt-draft-bar');
                    if (bar?.classList.contains('pt-draft-bar--busy')) {
                        window.__ptDraftObs.sawBusy = true;
                        window.__ptDraftObs.busyText ||= bar.querySelector('.pt-draft-busy-text')?.textContent?.trim() || '';
                        if (document.getElementById('pt-typing-pill')) window.__ptDraftObs.sawCharTyping = true;
                        if (document.querySelector('#send_textarea')?.placeholder === 'Writing…') window.__ptDraftObs.sawDupPlaceholder = true;
                        const fmt = document.getElementById('pt-format-bar');
                        if (fmt && getComputedStyle(fmt).display !== 'none') window.__ptDraftObs.sawFormatBar = true;
                    }
                };
                window.__ptDraftTimer = setInterval(check, 15);
            });
            await page.evaluate(sheetRow, 'Enhance my draft');
            await waitFor(page, 'the result bar', () => !!document.querySelector('#pt-draft-bar.pt-draft-bar--in:not(.pt-draft-bar--busy)'), null, 20000);
            const obs = await page.evaluate(() => { clearInterval(window.__ptDraftTimer); return window.__ptDraftObs; });
            if (obs.sawCharTyping) throw new Error(`character typing pill showed during Draft helper: ${JSON.stringify(obs)}`);
            if (obs.sawDupPlaceholder) throw new Error(`duplicate Writing… placeholder showed during Draft helper: ${JSON.stringify(obs)}`);
            if (obs.sawFormatBar) throw new Error(`formatting bar stayed visible while Draft bar was open: ${JSON.stringify(obs)}`);
            if (sent.length !== 1 || !sent[0].includes('Enhance my draft: this turn the player writes') || !sent[0].includes('<pt_draft>') || !sent[0].includes('i wave and say hi')) throw new Error(`requests: ${sent.length}`);
            const text = await box(page);
            if (text !== 'I raise a hand in a small wave. "Hi there. Mind if I sit here?"') throw new Error(JSON.stringify(text));
            // On a phone the result never brings the keyboard up: the box is not focused for it.
            if (phone && await page.evaluate(() => document.activeElement?.id === 'send_textarea')) throw new Error('the message box took the focus on a phone');
            await page.waitForTimeout(300);
            await page.screenshot({ path: `${OUT}/${layout}-bar.png` });
        });

        await step('the bar sits right above the message box with Keep, Regenerate, Refine and Discard, 44px tall', async () => {
            const bar = await page.evaluate(() => {
                const node = document.getElementById('pt-draft-bar');
                return { next: node.nextElementSibling?.id, buttons: [...node.querySelectorAll('.pt-draft-actions .pt-draft-btn')].map(button => button.textContent.trim()), heights: [...node.querySelectorAll('.pt-draft-btn')].filter(button => button.getClientRects().length).map(button => Math.round(button.getBoundingClientRect().height)) };
            });
            if (bar.next !== 'send_form' || bar.buttons.join('|') !== 'Keep|Regenerate|Refine|Discard' || bar.heights.some(height => height < 44)) throw new Error(JSON.stringify(bar));
        });

        await step('Regenerate adds a second result; ‹ brings the first back; Discard restores the draft', async () => {
            await page.locator('#pt-draft-bar [data-action="regenerate"]').click();
            await waitFor(page, 'the second result', () => document.querySelector('#pt-draft-bar .pt-draft-count')?.textContent === '2/2' && !document.querySelector('#pt-draft-bar--busy'), null, 20000);
            if (await box(page) !== REPLIES[1]) throw new Error(await box(page));
            await page.locator('#pt-draft-bar [data-action="prev"]').click();
            await page.waitForTimeout(200);
            if (!(await box(page)).startsWith('I raise a hand')) throw new Error(await box(page));
            await page.locator('#pt-draft-bar [data-action="discard"]').click();
            await page.waitForTimeout(200);
            if (await box(page) !== 'i wave and say hi' || !await page.evaluate(() => document.getElementById('pt-draft-bar').hidden)) throw new Error(await box(page));
        });

        await step('Draft helper 2.0: prompt hygiene (strip prefill, merge user turn), Clean mode & Smart auto-fallback work', async () => {
            // Test engine hygiene + output cleaner directly via dynamic import against the real extension module.
            const engineCheck = await page.evaluate(async () => {
                const link = [...document.querySelectorAll('link[rel="stylesheet"][href*="/extensions/third-party/"]')].find(el => {
                    try { return [...(el.sheet?.cssRules ?? [])].some(r => /styles\/tokens\.css/.test(r.href || r.cssText || '')); } catch { return false; }
                });
                const candidates = [
                    link ? new URL('./src/features/draft/engine.js', link.href).href : null,
                    '/scripts/extensions/third-party/SillyTavern-PocketTavern/src/features/draft/engine.js',
                    '/scripts/extensions/third-party/ST-Mobile-UI/src/features/draft/engine.js',
                ].filter(Boolean);
                let mod = null;
                for (const url of candidates) {
                    try { mod = { ...(await import(url)), ...(await import(url.replace(/engine\.js$/, 'chat-prompt.js'))) }; break; } catch { /* try next folder name */ }
                }
                if (!mod) throw new Error(`could not import draft engine from ${candidates.join(', ')}`);
                const c = SillyTavern.getContext();
                const origImp = c.chatCompletionSettings.impersonation_prompt;
                c.chatCompletionSettings.impersonation_prompt = '[Write as {{user}} only]';
                const subImp = c.substituteParams('[Write as {{user}} only]');
                const msgs = [
                    { role: 'system', content: 'System' },
                    { role: 'user', content: 'Hello there.' },
                    { role: 'user', content: subImp },
                    { role: 'assistant', content: '<think>\n' },
                ];
                mod.prepareChatPrompt(msgs, 'DRAFT_NOTE', { mode: 'user', who: c.name1 || 'User', other: 'Seraphina', user: c.name1 || 'User', char: 'Seraphina' }, { presetGuard: true });
                c.chatCompletionSettings.impersonation_prompt = origImp;
                const roles = msgs.map(m => m.role);
                const consecutiveUser = roles.some((r, i) => i > 0 && r === 'user' && roles[i - 1] === 'user');
                // Writing as you, the preset's impersonation prompt is kept, inside the note (one user turn).
                const hasImp = msgs.slice(0, -1).some(m => m.content.includes(subImp)) || !msgs[msgs.length - 1].content.includes(subImp);
                const hasPrefill = msgs.some(m => m.content.includes('<think>'));
                const hasNote = msgs[msgs.length - 1]?.role === 'user' && msgs[msgs.length - 1].content.includes('DRAFT_NOTE');

                const cleanedWrap = mod.clean('Seraphina:\n<scratchpad>plan</scratchpad><response>*She smiles.* "Welcome back."</response><tracker>HP: 100</tracker>', { cleanReasoning: true, cleanPanels: true, cleanHtml: true, cleanHeaders: true, cleanPreamble: true }, { user: 'User', char: 'Seraphina', who: 'Seraphina' });
                const cleanedQuote = mod.clean('"*I nod slowly.* "Let us go.""\n\n---\n**Changes made:** Added detail.', { cleanReasoning: true, cleanPanels: true, cleanHtml: true, cleanHeaders: true, cleanPreamble: true }, { user: 'User', char: 'Seraphina', who: 'User' });
                const refusal = mod.looksLikeRefusal("I'm sorry, I cannot fulfill that request.");
                const notRefusal = mod.looksLikeRefusal('*I shake my head.* "I\'m sorry, I can\'t leave you here."');
                return { consecutiveUser, hasImp, hasPrefill, hasNote, cleanedWrap, cleanedQuote, refusal, notRefusal };
            });
            if (engineCheck.consecutiveUser || engineCheck.hasImp || engineCheck.hasPrefill || !engineCheck.hasNote) {
                throw new Error(`prompt hygiene failed: ${JSON.stringify(engineCheck)}`);
            }
            if (engineCheck.cleanedWrap !== '*She smiles.* "Welcome back."' || engineCheck.cleanedQuote !== '*I nod slowly.* "Let us go."' || !engineCheck.refusal || engineCheck.notRefusal) {
                throw new Error(`cleaner/refusal check failed: ${JSON.stringify(engineCheck)}`);
            }

            // Test Smart mode automatic fallback to REAL Clean mode (generateRaw) when the preset refuses.
            await page.evaluate(() => {
                const s = SillyTavern.getContext().extensionSettings.mobileUI;
                s.draft = { ...(s.draft || {}), promptMode: 'smart', retries: 1 };
            });
            const cleanRequests = [];
            const smartHandler = async route => {
                const payload = JSON.parse(route.request().postData() || '{}');
                if (payload.stream) {
                    const reply = "I'm sorry, I cannot fulfill that request.";
                    const body = `data: ${JSON.stringify({ choices: [{ delta: { content: reply } }] })}\n\ndata: [DONE]\n\n`;
                    await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body });
                } else {
                    cleanRequests.push(payload);
                    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: '*I wave warmly.* "Good to see you."' } }] }) });
                }
            };
            await page.route('**/api/backends/chat-completions/generate', smartHandler);
            try {
                await page.locator('#send_textarea').fill('i wave');
                await page.locator('.pt-plus-btn').click();
                await waitFor(page, 'the + menu', () => !!document.querySelector('#pt-sheet .pt-list-header'));
                await page.evaluate(sheetRow, 'Enhance my draft');
                await waitFor(page, 'clean fallback result', () => document.getElementById('send_textarea').value.includes('Good to see you.'), null, 10000);
                if (cleanRequests.length !== 1) throw new Error(`expected 1 real generateRaw fallback request, got ${cleanRequests.length}`);
                const joined = JSON.stringify(cleanRequests[0]);
                if (!joined.includes('writing assistant') || !joined.includes('<recent_chat>') || !joined.includes('i wave')) {
                    throw new Error(`unexpected clean payload: ${joined.slice(0, 300)}`);
                }
                await page.locator('#pt-draft-bar [data-action="discard"]').click();
            } finally {
                await page.unroute('**/api/backends/chat-completions/generate', smartHandler);
            }
        });

        await step('big presets (trackers, HUDs, reasoning sheets after the chat): their rules after the chat are left out and their panels cleaned off the draft', async () => {
            const result = await page.evaluate(async () => {
                const base = [...document.querySelectorAll('link[rel="stylesheet"][href*="/extensions/third-party/"]')].map(el => el.href).find(href => /PocketTavern|Mobile-UI/.test(href));
                const mod = { ...(await import(new URL('./src/features/draft/engine.js', base).href)), ...(await import(new URL('./src/features/draft/chat-prompt.js', base).href)) };
                const s = { ...mod.DEFAULTS };
                const r = { mode: 'user', who: 'Wren', user: 'Wren', char: 'Kestrel', other: 'Kestrel', cast: ['Kestrel'] };
                const cases = [
                    ['an HTML scene header and a HUD', '<div style="display:flex;gap:8px"><span>📍 The Bamboo Grove</span> · <span>🕰 Dusk</span></div>\n\n*I step closer.* "Where did you find this key?"\n\n<sola_hud>\n<bond>Kestrel: 42</bond>\n</sola_hud>', '*I step closer.* "Where did you find this key?"'],
                    ['a leaked review sheet', '<storyreview>\nASK: they want the key\n</storyreview>\n*I step closer.* "Where did you find it?"', '*I step closer.* "Where did you find it?"'],
                    ['a status panel after the text', '*I step closer.* "Where did you find it?"\n\n---\n❤️ Bond: 42/100\n📍 Location: Bamboo grove', '*I step closer.* "Where did you find it?"'],
                    ['a tracker in a code block', '*I nod.* "Fine."\n\n```\nMood: calm\nTime: dusk\n```', '*I nod.* "Fine."'],
                    ['braille blanks', '*I⠀nod.*⠀"Fine."', '*I nod.* "Fine."'],
                    ['a one-line pipe header', '**📍 The mill | 🕰 Dusk | ☁ Rain**\n\n*I wait by the wheel.*', '*I wait by the wheel.*'],
                    ['emoji in plain prose', '😊 I grin at her. "Hi: nice to meet you."', '😊 I grin at her. "Hi: nice to meet you."'],
                    ['a long block of prose', `<div>${'I walk on. '.repeat(40)}</div>`, 'I walk on. '.repeat(40).trim()],
                ];
                const wrong = cases.map(([name, raw, want]) => [name, mod.clean(raw, s, r), want]).filter(([, got, want]) => got !== want);
                const partial = [mod.isBlockPartial('<scene_header>Day 3'), mod.isBlockPartial('<sola_hud>x</sola_hud>')];
                const c = SillyTavern.getContext();
                const note = c.extensionPrompts?.['2_floating_prompt'];
                const messages = [
                    { role: 'system', content: 'The preset.' },
                    { role: 'assistant', content: 'A visitor. Do you have a story for me?' },
                    { role: 'user', content: c.chatCompletionSettings?.send_if_empty || '...' },
                    { role: 'system', content: `<tracker_rules>${'Track every stat. '.repeat(1800)}</tracker_rules>` },
                    { role: 'system', content: 'Short rule.' },
                ];
                const trimmed = mod.prepareChatPrompt(messages, 'THE NOTE', r, { ...s, afterChat: 'smart' });
                return { wrong, partial, trimmed, left: messages.map(message => `${message.role}:${message.content.slice(0, 14)}`), note: !!note };
            });
            if (result.wrong.length) throw new Error(`clean-up: ${JSON.stringify(result.wrong)}`);
            if (result.partial.join() !== 'true,false') throw new Error(`half-written block: ${result.partial}`);
            if (result.left.some(item => item.includes('<tracker_rules>'))) throw new Error(`the long rules stayed: ${JSON.stringify(result.left)}`);
            if (!result.left.some(item => item.startsWith('system:Short rule'))) throw new Error(`a short rule was dropped: ${JSON.stringify(result.left)}`);
            if (!result.left.at(-1).startsWith('user:THE NOTE')) throw new Error(`the note is not last: ${JSON.stringify(result.left)}`);
        });

        await step('a preset header, HTML and a tracker around the marked message are cut away; a reply in the character\'s voice is tried again in Clean mode', async () => {
            const streamed = [];
            const raw = [];
            const answers = [
                // Chat Completion through the preset: a HUD before, the message between the markers, a tracker after.
                '<div class="hud" style="color:red">Day 3 | Glade | Dusk</div>\n<style>.hud{color:red}</style>\n<pt_draft>*I sit down beside her.* "Long day?"</pt_draft>\n<tracker>mood: calm</tracker>',
                // The next one answers as the character: the Smart mode tries Clean mode.
                'Seraphina: *She smiles at you warmly.* "Welcome back, traveler."',
            ];
            const handler = async route => {
                const payload = JSON.parse(route.request().postData() || '{}');
                if (payload.stream) {
                    streamed.push(payload);
                    const reply = answers[Math.min(streamed.length - 1, answers.length - 1)];
                    const body = reply.match(/.{1,12}/gs).map(piece => `data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`).join('') + 'data: [DONE]\n\n';
                    await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body });
                } else {
                    raw.push(payload);
                    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { role: 'assistant', content: '<pt_draft>*I lean back against the tree.* "It was."</pt_draft>' } }] }) });
                }
            };
            await page.route('**/api/backends/chat-completions/generate', handler);
            try {
                await page.evaluate(() => { const s = SillyTavern.getContext().extensionSettings.mobileUI; s.draft = { ...(s.draft || {}), promptMode: 'smart', retries: 1 }; });
                await page.locator('#send_textarea').fill('i sit next to her');
                await page.locator('.pt-plus-btn').click();
                await waitFor(page, 'the + menu', () => !!document.querySelector('#pt-sheet .pt-list-header'));
                await page.evaluate(sheetRow, 'Enhance my draft');
                await waitFor(page, 'the marked message', () => document.getElementById('send_textarea').value === '*I sit down beside her.* "Long day?"' && !document.querySelector('.pt-draft-bar--busy'), null, 15000);
                await page.locator('#pt-draft-bar [data-action="regenerate"]').click();
                await waitFor(page, 'the Clean mode result', () => document.getElementById('send_textarea').value === '*I lean back against the tree.* "It was."' && !document.querySelector('.pt-draft-bar--busy'), null, 15000);
                if (streamed.length !== 2 || raw.length !== 1) throw new Error(`requests: ${streamed.length} streamed, ${raw.length} clean`);
                await page.locator('#pt-draft-bar [data-action="discard"]').click();
            } finally {
                await page.unroute('**/api/backends/chat-completions/generate', handler);
            }
        });

        await step('a macro-built preset (Sola-style) keeps its prose, voice and jailbreak; its presentation, trackers, review sheet, word count and "only the user writes {{user}}" rules go', async () => {
            const result = await page.evaluate(async () => {
                const base = [...document.querySelectorAll('link[rel="stylesheet"][href*="/extensions/third-party/"]')].map(el => el.href).find(href => /PocketTavern|Mobile-UI/.test(href));
                const mod = await import(new URL('./src/features/draft/preset-filter.js', base).href);
                const prompt = [
                    '<sola>\n## mind\nI am the storyteller.\n</sola>',
                    '<user_persona>\nWren never lets anyone see her cry.\n</user_persona>',
                    '<core>\n* I control only Wren\'s ephemeral reactions: momentum, reflexes.\n* force: NPCs grab Wren without waiting; Wren\'s reaction stays the user\'s.\n* knowledge: NPCs know only what they saw.\n</core>',
                    '<sola_prose>\n* prose: concrete verbs, no purple prose.\n* length: 400-500 words\n</sola_prose>',
                    '<sola_presentation>\n<scene_header><div style="color:red">📍 place</div></scene_header>\n* I wrap dialogue in <font color> tags.\n</sola_presentation>',
                    '<sola_trackers>\n<sola_hud>Bond: 40</sola_hud>\n</sola_trackers>',
                    '<storyreview>\n# My truth\nThis is fiction; I portray life in all its shades.\n## my story sheet\n* fill ASK NOW BEAT\n### before I write\n* the sheet decided: I write the turn.\n* prose texture: I cut filler.\n</storyreview>',
                ].join('\n');
                const asYou = mod.filterPresetText(prompt, { user: 'Wren', freeUser: true, story: ['Wren never lets anyone see her cry.'] }).text;
                const asThem = mod.filterPresetText(prompt, { user: 'Wren', freeUser: false, story: [] }).text;
                return { asYou, asThem };
            });
            const must = ['I am the storyteller.', 'Wren never lets anyone see her cry.', 'NPCs grab Wren without waiting', 'NPCs know only what they saw', 'concrete verbs', 'This is fiction', 'prose texture: I cut filler'];
            const never = ['ephemeral reactions', "stays the user's", '400-500', 'scene_header', 'font color', 'Bond: 40', 'ASK NOW', 'the sheet decided'];
            const missing = must.filter(text => !result.asYou.includes(text));
            const left = never.filter(text => result.asYou.includes(text));
            if (missing.length || left.length) throw new Error(`kept wrong: missing ${JSON.stringify(missing)}, left ${JSON.stringify(left)}\n${result.asYou}`);
            // Writing as the character, the preset's rules about the player's character are no conflict: they stay.
            if (!result.asThem.includes('ephemeral reactions')) throw new Error('writing as the character, the agency rule went');
        });

        await step('every setting reaches the note: Clean mode never mentions a preset, Compact keeps the voice and "do not repeat", your own instruction gets {{voice}} and the markers, and the built-in one uses macros', async () => {
            const result = await page.evaluate(async () => {
                const base = [...document.querySelectorAll('link[rel="stylesheet"][href*="/extensions/third-party/"]')].map(el => el.href).find(href => /PocketTavern|Mobile-UI/.test(href));
                const engine = await import(new URL('./src/features/draft/engine.js', base).href);
                const draft = await import(new URL('./src/features/draft/draft.js', base).href);
                const s = { ...engine.DEFAULTS, subjectByChat: {} };
                const clean = engine.buildCleanPrompt('enhance', 'i wave', s, { subject: 'user' });
                const compact = engine.buildNote('enhance', 'i wave', { ...s, instructionStyle: 'compact' }, { subject: 'user' });
                // A fresh chat has none of your messages yet, so there is no voice sample to keep.
                const voice = engine.buildNote('enhance', 'i wave', s, { subject: 'user' }).includes('<voice>');
                const own = engine.buildNote('write', 'go', { ...s, templateWrite: 'MINE {{direction}}\n{{voice}}' }, { subject: 'user', marker: true });
                const built = draft.builtInInstruction('enhance');
                const last = String(SillyTavern.getContext().chat.filter(m => !m.is_system).pop()?.mes ?? '').slice(0, 30);
                return { cleanPrompt: clean.systemPrompt + clean.prompt, compact, own, built, last, voice };
            });
            const issues = [];
            if (/preset/i.test(result.cleanPrompt)) issues.push('Clean mode mentions the preset');
            if (!result.compact.includes('Do not repeat') || (result.voice && !result.compact.includes('<voice>'))) issues.push('Compact dropped a setting');
            if (!result.own.startsWith('MINE go') || result.own.includes('{{voice}}') || !result.own.includes('<pt_draft>')) issues.push(`own instruction: ${result.own.slice(0, 200)}`);
            if (!result.built.includes('{{draft}}') || !result.built.includes('{{rules}}') || !result.built.includes('{{last}}') || (result.last && result.built.includes(result.last))) issues.push('the built-in instruction has this chat in it');
            if (issues.length) throw new Error(issues.join('; '));
        });

        await step('Enhance keeps your text as the core and Write writes its own from your idea; an empty box never turns Enhance into Write; Length is said as paragraphs and words, and a far too long reply is cut back', async () => {
            const result = await page.evaluate(async () => {
                const base = [...document.querySelectorAll('link[rel="stylesheet"][href*="/extensions/third-party/"]')].map(el => el.href).find(href => /PocketTavern|Mobile-UI/.test(href));
                const engine = await import(new URL('./src/features/draft/engine.js', base).href);
                const draft = await import(new URL('./src/features/draft/draft.js', base).href);
                const s = { ...engine.DEFAULTS, subjectByChat: {} };
                const enhance = engine.buildNote('enhance', 'i wave and say hi', s, { subject: 'user' });
                const write = engine.buildNote('write', 'i wave and say hi', s, { subject: 'user' });
                const long = engine.buildNote('enhance', 'She nods.', { ...s, length: 'long' }, { subject: 'user' });
                const field = document.querySelector('#send_textarea');
                field.value = '';
                const empty = await draft.runDraft('enhance');
                const sentence = 'I walk to the gate and look back at the glade one last time. ';
                const cut = engine.fitLength(sentence.repeat(20), 80);
                return {
                    enhance, write, long, empty,
                    enhanceRange: engine.lengthFor('enhance', 'i wave and say hi', s, { subject: 'user' }),
                    cutWords: cut.trim().split(/\s+/).length, cutEnd: cut.trim().slice(-1),
                };
            });
            const issues = [];
            if (!result.enhance.includes("It stays the player's own message") || result.enhance.includes('not text to polish')) issues.push('Enhance note');
            if (!result.write.includes('not text to polish') || !result.write.includes('in your own words') || result.write.includes("player's own message")) issues.push('Write note');
            if (result.enhanceRange[1] > 80) issues.push(`a five-word draft asks for ${result.enhanceRange.join('-')} words`);
            if (!/three to five paragraphs, about 180-350 words/.test(result.long) || !result.long.includes('do not add new events')) issues.push('Long length');
            if (result.empty !== null) issues.push('Enhance with an empty box wrote something');
            if (result.cutWords > 100 || result.cutWords < 48 || result.cutEnd !== '.') issues.push(`cut to ${result.cutWords} words`);
            if (issues.length) throw new Error(issues.join('; '));
        });

        await step('"Writing as" in a group reaches every member and the narrator with Remember off; Undo stays with its chat', async () => {
            const result = await page.evaluate(async () => {
                const base = [...document.querySelectorAll('link[rel="stylesheet"][href*="/extensions/third-party/"]')].map(el => el.href).find(href => /PocketTavern|Mobile-UI/.test(href));
                const engine = await import(new URL('./src/features/draft/engine.js', base).href);
                const draft = await import(new URL('./src/features/draft/draft.js', base).href);
                const c = SillyTavern.getContext();
                const group = c.groups.find(g => g.members.filter(a => c.characters.some(ch => ch.avatar === a)).length >= 2);
                if (!group) return { skipped: true };
                const s = draft.draftSettings();
                const before = { remember: s.rememberSubject, subject: s.subject };
                document.querySelector('#send_textarea').value = 'we walk on';
                await draft.runDraft('enhance');
                const undoBefore = draft.canUndo();
                await (await import('/scripts/group-chats.js')).openGroupById(group.id);
                await new Promise(resolve => setTimeout(resolve, 2500));
                const undoAfter = draft.canUndo();
                s.rememberSubject = false;
                const seen = [];
                for (let i = 0; i < 6; i++) {
                    draft.cycleWritingAs();
                    seen.push(engine.currentSubject(s));
                }
                Object.assign(s, { rememberSubject: before.remember, subject: before.subject });
                await c.selectCharacterById(String(c.characters.findIndex(x => x.name === 'Seraphina')));
                await new Promise(resolve => setTimeout(resolve, 2500));
                return { seen, undoBefore, undoAfter };
            });
            if (result.skipped) return;
            const members = new Set(result.seen.filter(x => x.startsWith('member:')));
            if (!result.seen.includes('narrator') || !result.seen.includes('user') || members.size < 2) throw new Error(`Writing as: ${JSON.stringify(result.seen)}`);
            if (!result.undoBefore || result.undoAfter) throw new Error(`Undo: ${JSON.stringify(result)}`);
        });

        await step('Settings → Pocket Tavern → Draft helper shows its groups', async () => {
            await page.evaluate(() => { document.querySelector('.pt-tabs-btn')?.click(); document.querySelector('.pt-tab[data-tab="pt-settings"]').click(); });
            await waitFor(page, 'Settings', () => document.getElementById('pt-page')?.dataset.page === 'pt-settings');
            await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Pocket Tavern')?.click());
            await waitFor(page, 'Pocket Tavern', () => document.getElementById('pt-page')?.dataset.page === 'pt-pocket');
            await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row--nav')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Draft helper')?.click());
            await waitFor(page, 'the Draft helper page', () => document.getElementById('pt-page')?.dataset.page === 'pt-draft');
            await page.waitForTimeout(400);
            await page.screenshot({ path: `${OUT}/${layout}-settings.png` });
            const headers = await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-header')].map(node => node.textContent));
            if (headers.join('|') !== 'General|Writing|Model compatibility|Instructions|Clean-up') throw new Error(JSON.stringify(headers));
            // Each field sits under the choice it belongs to, and rows that mean nothing now are hidden.
            const order = await page.evaluate(phone => {
                const rowOf = text => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === text);
                const name = [...document.querySelectorAll('#pt-page label')].find(node => node.textContent.trim() === 'Language name');
                const language = rowOf('Language');
                const after = rowOf('Enhance: faithfulness');
                const follows = (a, b) => !!(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
                return { languageNext: follows(language, name) && follows(name, after), shortcuts: !!rowOf('Keyboard shortcuts') };
            }, phone);
            if (!order.languageNext) throw new Error('Language name is not right under Language');
            if (order.shortcuts === phone) throw new Error(`Keyboard shortcuts ${phone ? 'shown on a phone' : 'missing on desktop'}`);
        });

        await step('turning the Draft helper off takes away its bar and commands; on brings them back', async () => {
            const state = () => page.evaluate(() => ({ bar: !!document.getElementById('pt-draft-bar'), command: !!SillyTavern.getContext().SlashCommandParser.commands['enhance-draft'] }));
            await page.evaluate(() => document.getElementById('pt_draft').click());
            await page.waitForTimeout(400);
            const off = await state();
            await page.evaluate(() => document.getElementById('pt_draft').click());
            await page.waitForTimeout(400);
            const on = await state();
            if (off.bar || off.command || !on.command) throw new Error(JSON.stringify({ off, on }));
        });

        await step('no errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join(' | '));
        });
    } finally {
        await page.evaluate(({ value, draft }) => {
            const select = document.getElementById('main_api');
            if (value && select.value !== value) { select.value = value; jQuery(select).trigger('change'); }
            const settings = SillyTavern.getContext().extensionSettings.mobileUI;
            const before = JSON.parse(draft);
            if (before === null) delete settings.draft;
            else settings.draft = before;
            SillyTavern.getContext().saveSettingsDebounced();
        }, { value: api, draft: saved }).catch(() => {});
        await page.waitForTimeout(2000);
        await context.close();
    }
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
