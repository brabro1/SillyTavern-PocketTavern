// Makes an empty SillyTavern ready for the browser tests: its first questions answered, made-up people with chats
// (showcase.mjs), and Chat Completion as the kind of AI, which the prompt pages need, with room for long questions. Run it once, before the tests:
//   ST_URL=http://127.0.0.1:8000 CHROME_CHANNEL=chrome node ready.mjs
import { chromium } from 'playwright';
import { seed, skipFirstSteps } from './showcase.mjs';

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
const page = await browser.newPage();
await skipFirstSteps(page);
await page.goto(process.env.ST_URL ?? 'http://127.0.0.1:8000');
await page.waitForFunction(() => globalThis.SillyTavern?.getContext?.().characters.length, null, { timeout: 60000 });
await page.evaluate(() => jQuery('#main_api').val('openai').trigger('change'));
// A new SillyTavern gives the AI 4095 tokens, too few for everything the assistant can look up.
await page.evaluate(() => Object.assign(SillyTavern.getContext().chatCompletionSettings, { max_context_unlocked: true, openai_max_context: 32768 }));
// SillyTavern's word about the chosen persona covers the top of a phone just when a test wants to tap there.
await page.evaluate(() => { SillyTavern.getContext().powerUserSettings.persona_show_notifications = false; });
await seed(page);
await browser.close();
console.log('SillyTavern is ready for the tests.');
