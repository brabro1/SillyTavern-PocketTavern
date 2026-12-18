// Voice input (DESIGN.md → The chat → Message box → Voice input) and compatibility fixes (#17, #20):
// Tests pure chat-context correction offline, then exercises the mic button, live voice bar, context-aware
// name restoration, AI context polish, Undo, Voice settings page, and WorldInfo Drawer / WorldInfo Info compat
// on both Phone (390x844) and Desktop (1440x900). Test SillyTavern only.
//   ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome node e2e/voice.mjs
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
import { applyLocalContextCorrection, applySpokenCommands, buildWhisperPrompt, extractChatContext } from '../../src/features/voice/context.ts';

const ST_URL = process.env.ST_URL || 'http://127.0.0.1:8123';
const OUT = 'results/voice';
mkdirSync(OUT, { recursive: true });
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

console.log('unit (context engine):');

await step('extractChatContext pulls character, persona, lorebook terms, and recent turns', async () => {
    const fakeCtx = {
        name1: 'Kaelen',
        characterId: 0,
        characters: [{
            name: 'Seraphina',
            scenario: 'At the Silver Observatory in Valdoria.',
            data: { character_book: { entries: [{ keys: ['Valdoria', 'Aetherium'], enabled: true }] } },
        }],
        chat: [
            { name: 'Seraphina', is_user: false, mes: '*She adjusts the brass telescope.* "Did you bring the Aetherium crystal, Kaelen?"' },
            { name: 'Kaelen', is_user: true, mes: '*I nod quietly.* "Right here."' },
        ],
    };
    const extracted = extractChatContext(fakeCtx);
    if (!extracted.charNames.includes('Seraphina')) throw new Error(`missing charName: ${JSON.stringify(extracted.charNames)}`);
    if (extracted.userName !== 'Kaelen') throw new Error(`wrong userName: ${extracted.userName}`);
    if (!extracted.loreTerms.includes('Aetherium')) throw new Error(`missing loreTerm: ${JSON.stringify(extracted.loreTerms)}`);
    if (!extracted.usesAsterisks) throw new Error('expected usesAsterisks=true');

    const prompt = buildWhisperPrompt(extracted, 'I step closer');
    if (!prompt.includes('Seraphina') || !prompt.includes('Aetherium') || !prompt.includes('Kaelen')) {
        throw new Error(`prompt missing context terms: ${prompt}`);
    }
});

await step('applyLocalContextCorrection fixes misheard fantasy/character names and spoken punctuation', async () => {
    const chatCtx = extractChatContext({
        name1: 'Kaelen',
        characterId: 0,
        characters: [{
            name: 'Seraphina',
            data: { character_book: { entries: [{ keys: ['Valdoria', 'Aetherium'], enabled: true }] } },
        }],
        chat: [{ name: 'Seraphina', is_user: false, mes: 'Welcome to Valdoria.' }],
    });
    const fixed1 = applyLocalContextCorrection('hey sara fina comma did you see the etheream in valdorya question mark', chatCtx);
    if (!fixed1.includes('Seraphina,')) throw new Error(`expected "Seraphina,", got: ${fixed1}`);
    if (!fixed1.includes('Valdoria?')) throw new Error(`expected "Valdoria?", got: ${fixed1}`);

    const fixed2 = applySpokenCommands('start action smiles warmly end action open quote hello world exclamation mark close quote');
    if (fixed2 !== '*smiles warmly* "hello world!"') throw new Error(`unexpected spoken commands output: ${fixed2}`);
});

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });

for (const layout of ['phone', 'desktop']) {
    const phone = layout === 'phone';
    const context = await browser.newContext(phone
        ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }
        : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => {
        if (/Mobile-UI|PocketTavern|\bpt-[a-z]/i.test(`${error.stack ?? ''} ${error.message}`)) errors.push(error.message);
    });

    // Install a clean SpeechRecognition mock before page scripts run so live dictation can be exercised deterministically.
    await page.addInitScript(() => {
        window.__mockRec = null;
        class MockSpeechRecognition {
            constructor() {
                this.continuous = false;
                this.interimResults = false;
                this.lang = 'en-US';
                this.onresult = null;
                this.onerror = null;
                this.onend = null;
                window.__mockRec = this;
            }
            start() { this.__started = true; }
            stop() { this.__stopped = true; setTimeout(() => this.onend?.(), 20); }
            abort() { this.__aborted = true; }
            __emit(text, isFinal) {
                const res = [{ transcript: text }];
                res.isFinal = !!isFinal;
                this.onresult?.({ resultIndex: 0, results: [res] });
            }
        }
        window.SpeechRecognition = MockSpeechRecognition;
        window.webkitSpeechRecognition = MockSpeechRecognition;
    });

    console.log(`${layout}:`);
    let savedVoiceInput = true;
    let savedVoiceCfg = {};
    let savedLoreUi = 'both';
    try {
        await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.documentElement.classList.contains('pt-on') && SillyTavern.getContext().characters.length, null, { timeout: 60000 });
        await page.waitForTimeout(2500);
        await page.evaluate(() => {
            document.querySelectorAll('dialog.popup[open] .popup-button-cancel').forEach(b => b.click());
            document.querySelector('#pt-sheet .pt-overlay-close')?.click();
        });

        // Remember current settings to restore in finally.
        const initState = await page.evaluate(() => {
            const s = SillyTavern.getContext().extensionSettings.mobileUI;
            return { voiceInput: s.voiceInput, voice: structuredClone(s.voice ?? {}), lorebookUi: s.lorebookUi ?? 'both' };
        });
        savedVoiceInput = initState.voiceInput;
        savedVoiceCfg = initState.voice;
        savedLoreUi = initState.lorebookUi;

        // Open Seraphina chat so we have a real character name & context.
        await page.evaluate(async () => {
            const ctx = SillyTavern.getContext();
            const idx = ctx.characters.findIndex(c => c.name === 'Seraphina');
            await ctx.selectCharacterById(String(idx >= 0 ? idx : 0));
        });
        await page.waitForFunction(() => document.querySelectorAll('#chat .mes').length >= 1, null, { timeout: 15000 });
        await page.waitForTimeout(600);

        await step('mic button sits in the message box with full touch size', async () => {
            const rect = await page.evaluate(() => {
                const btn = document.querySelector('#rightSendForm .pt-mic-btn');
                if (!btn) return null;
                const r = btn.getBoundingClientRect();
                return { w: Math.round(r.width), h: Math.round(r.height) };
            });
            if (!rect) throw new Error('missing .pt-mic-btn');
            const min = phone ? 44 : 36;
            if (rect.w < min || rect.h < min) throw new Error(`mic button too small: ${JSON.stringify(rect)}`);
        });

        await step('live dictation streams interim words, corrects character name from chat context, polishes with AI, and supports Undo', async () => {
            await page.evaluate(() => {
                const box = document.getElementById('send_textarea');
                box.value = 'Earlier note.';
                box.setSelectionRange(box.value.length, box.value.length);
                box.dispatchEvent(new Event('input', { bubbles: true }));
            });
            await page.locator('#rightSendForm .pt-mic-btn').click();
            await page.waitForFunction(() => !document.getElementById('pt-voice-bar')?.hidden && window.__mockRec?.__started, null, { timeout: 10000 });
            await page.evaluate(() => window.__mockRec.__emit('hello sara fina comma how are you question mark', false));
            await page.waitForTimeout(150);
            const interim = await page.locator('#pt-voice-bar .pt-voice-interim').textContent();
            if (!interim?.includes('sara fina')) throw new Error(`interim not shown: ${interim}`);
            await page.screenshot({ path: `${OUT}/${layout}-voice-listening.png` });

            // Finalize and stop.
            await page.evaluate(() => window.__mockRec.__emit('hello sara fina comma how are you question mark', true));
            await page.locator('#pt-voice-bar [data-action="stop"]').click();
            await page.waitForFunction(() => document.getElementById('pt-voice-bar')?.dataset.mode === 'result', null, { timeout: 10000 });
            const afterInsert = await page.evaluate(() => document.getElementById('send_textarea').value);
            if (!afterInsert.includes('Earlier note.') || !afterInsert.includes('Seraphina,')) {
                throw new Error(`expected context-corrected Seraphina insertion, got: ${JSON.stringify(afterInsert)}`);
            }
            await page.screenshot({ path: `${OUT}/${layout}-voice-result.png` });

            // Test one-tap AI context polish (spy on SillyTavern.getContext().generateRaw so no real API is needed).
            const polishArgs = await page.evaluate(async () => {
                const origGet = SillyTavern.getContext;
                let captured = null;
                SillyTavern.getContext = () => ({
                    ...origGet(),
                    generateRaw: async opts => {
                        captured = opts;
                        return '"Hello, Seraphina—how are you?"';
                    },
                });
                try {
                    document.querySelector('#pt-voice-bar [data-action="polish"]')?.click();
                    await new Promise(r => setTimeout(r, 200));
                    return { captured, value: document.getElementById('send_textarea').value };
                } finally {
                    SillyTavern.getContext = origGet;
                }
            });
            if (!polishArgs.captured?.prompt?.includes('Seraphina')) throw new Error('AI polish prompt missing character context');
            if (!polishArgs.value.includes('Hello, Seraphina')) throw new Error(`AI polish did not update box: ${polishArgs.value}`);

            // Test Undo restores exact original draft.
            await page.locator('#pt-voice-bar [data-action="undo"]').click();
            const afterUndo = await page.evaluate(() => document.getElementById('send_textarea').value);
            if (afterUndo !== 'Earlier note.') throw new Error(`Undo did not restore original draft: ${JSON.stringify(afterUndo)}`);
            await page.evaluate(() => {
                const box = document.getElementById('send_textarea');
                box.value = '';
                box.dispatchEvent(new Event('input', { bubbles: true }));
            });
        });

        await step('dictation keeps going when SillyTavern reloads the same chat', async () => {
            await page.evaluate(() => document.querySelector('#pt-voice-bar [data-action="close"], #pt-voice-bar [data-action="cancel"]')?.click());
            await page.waitForTimeout(200);
            await page.locator('#rightSendForm .pt-mic-btn').click();
            await page.waitForFunction(() => !document.getElementById('pt-voice-bar')?.hidden && window.__mockRec?.__started && !window.__mockRec.__aborted, null, { timeout: 10000 });
            const rec = await page.evaluate(async () => {
                const ctx = SillyTavern.getContext();
                await ctx.eventSource.emit(ctx.eventTypes.CHAT_CHANGED, ctx.getCurrentChatId());
                await new Promise(done => setTimeout(done, 200));
                return { aborted: !!window.__mockRec.__aborted, stopped: !!window.__mockRec.__stopped, barShown: !document.getElementById('pt-voice-bar')?.hidden };
            });
            await page.evaluate(() => document.querySelector('#pt-voice-bar [data-action="cancel"]')?.click());
            await page.waitForTimeout(200);
            if (rec.aborted || rec.stopped || !rec.barShown) throw new Error(`dictation was cancelled: ${JSON.stringify(rec)}`);
        });

        await step('Voice input settings page opens, configures Whisper presets, and switch removes mic cleanly', async () => {
            await page.evaluate(() => document.querySelector('.pt-tab[data-tab="pt-settings"]')?.click());
            await page.waitForFunction(() => document.querySelector('#pt-page')?.dataset.page === 'pt-settings');
            await page.locator('#pt-page .pt-list-row', { hasText: 'Pocket Tavern' }).click();
            await page.waitForFunction(() => document.querySelector('#pt-page')?.dataset.page === 'pt-pocket');
            await page.locator('#pt-page .pt-list-row', { hasText: 'Voice input' }).first().click();
            await page.waitForFunction(() => document.querySelector('#pt-page')?.dataset.page === 'pt-voice');

            await page.locator('#pt-page .pt-segment[data-value="whisper"]').click();
            await page.waitForSelector('#pt-page .pt-voice-presets');
            await page.locator('#pt-page .pt-voice-preset', { hasText: 'Groq' }).click();
            const modelVal = await page.evaluate(() => SillyTavern.getContext().extensionSettings.mobileUI.voice?.whisperModel);
            if (modelVal !== 'whisper-large-v3-turbo') throw new Error(`expected Groq model, got: ${modelVal}`);
            await page.screenshot({ path: `${OUT}/${layout}-voice-settings.png` });

            // Turn Voice input off and verify mic button disappears cleanly.
            await page.locator('#pt-page .pt-list-row', { hasText: 'Voice input' }).first().click();
            await page.waitForFunction(() => !document.querySelector('#rightSendForm .pt-mic-btn'));
            // Turn back on and reset to browser default.
            await page.locator('#pt-page .pt-list-row', { hasText: 'Voice input' }).first().click();
            await page.locator('#pt-page .pt-button', { hasText: 'Reset to defaults' }).click();
            await page.waitForFunction(() => !!document.querySelector('#rightSendForm .pt-mic-btn'));
        });

        await step('compat #17 (WorldInfo Info) & #20 (World Info Drawer) layout and stacking', async () => {
            // Issue #17: WorldInfo Info floating trigger stays fixed, touch-draggable, and above .pt-appbar (4010).
            const stwii = await page.evaluate(() => {
                const trigger = document.createElement('div');
                trigger.className = 'stwii--trigger';
                trigger.style.zIndex = '3010';
                document.body.append(trigger);
                const cs = getComputedStyle(trigger);
                const appbarZ = Number(getComputedStyle(document.getElementById('pt-appbar')).zIndex);
                const res = { pos: cs.position, z: Number(cs.zIndex), touch: cs.touchAction, appbarZ };
                trigger.remove();
                return res;
            });
            if (stwii.pos !== 'fixed' || stwii.z <= stwii.appbarZ || stwii.touch !== 'none') {
                throw new Error(`WorldInfo Info trigger stacking failed: ${JSON.stringify(stwii)}`);
            }

            // Issue #20: World Info Drawer with vanilla lorebook UI expands beside desktop rail (never squeezed to 400px).
            if (!phone) {
                const stwid = await page.evaluate(async () => {
                    const ctx = SillyTavern.getContext();
                    ctx.extensionSettings.mobileUI.lorebookUi = 'off';
                    document.documentElement.classList.remove('pt-lore-ui');
                    document.body.classList.add('stwid--');
                    const wi = document.getElementById('WorldInfo');
                    const hadOpen = wi.classList.contains('openDrawer');
                    wi.classList.add('openDrawer');
                    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
                    const r = wi.getBoundingClientRect();
                    const rail = document.getElementById('pt-tabbar').getBoundingClientRect().width;
                    if (!hadOpen) wi.classList.remove('openDrawer');
                    document.body.classList.remove('stwid--');
                    return { left: Math.round(r.left), width: Math.round(r.width), right: Math.round(r.right), rail: Math.round(rail), vw: window.innerWidth };
                });
                if (Math.abs(stwid.left - stwid.rail) > 2 || stwid.width < stwid.vw - stwid.rail - 20 || stwid.right > stwid.vw + 2) {
                    throw new Error(`World Info Drawer misaligned on desktop: ${JSON.stringify(stwid)}`);
                }
            }
        });

        await step('zero console errors from Pocket Tavern', async () => {
            if (errors.length) throw new Error(errors.join('; '));
        });
    } finally {
        await page.evaluate(({ voiceInput, voice, lorebookUi }) => {
            const ctx = SillyTavern.getContext();
            const s = ctx.extensionSettings.mobileUI;
            s.voiceInput = voiceInput;
            s.voice = voice;
            s.lorebookUi = lorebookUi;
            ctx.saveSettingsDebounced?.();
        }, { voiceInput: savedVoiceInput, voice: savedVoiceCfg, lorebookUi: savedLoreUi }).catch(() => {});
        await page.waitForTimeout(1500);
        await context.close();
    }
}

await browser.close();
if (failed) {
    console.error(`\n${failed} check(s) failed.`);
    process.exit(1);
}
console.log('\nAll voice & compat checks passed.');
