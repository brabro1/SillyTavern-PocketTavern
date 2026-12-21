// Retakes the README screenshots in docs/screenshots. Run it whenever the look
// changes, then redraw the banner (docs/brand/banner.html) the same way.
// Needs a running SillyTavern with Pocket Tavern installed and only test data
// (never your own chats): the test instance has the Seraphina demo chat and
// sample lorebooks.
//   ST_URL=http://127.0.0.1:8000 CHROME_CHANNEL=chrome node screenshots.mjs [name ...]
// With names, only those screenshots are taken. prompt-editor.jpg switches the
// API to Chat Completion for a moment (its prompt list lives there) and back.
import { chromium, devices } from 'playwright';
import { fileURLToPath } from 'node:url';

const ST_URL = process.env.ST_URL ?? 'http://127.0.0.1:8000';
const OUT = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
const only = new Set(process.argv.slice(2));
const want = name => !only.size || only.has(name);

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
const context = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
// Extensions installed on the test copy for compatibility testing (Guided Generations,
// a quick reply set) stay out of the README pictures.
const hideTestExtensions = () => {
    const hide = () => {
        const style = document.createElement('style');
        style.textContent = '#gg-action-button-container, #qr--bar, .stih--history, .openai-tab-buttons { display: none !important; } .openai-tab-content { display: block !important; }';
        document.head.append(style);
    };
    if (document.head) hide();
    else document.addEventListener('DOMContentLoaded', hide);
};
await context.addInitScript(hideTestExtensions);
const page = await context.newPage();

const until = (fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout });
const settle = async (ms = 700) => {
    await page.waitForTimeout(ms);
    await page.evaluate(() => document.getAnimations().forEach(animation => { try { animation.finish(); } catch { /* ignore */ } }));
    await page.waitForTimeout(150);
};
const shot = async name => {
    await settle();
    await page.screenshot({ path: `${OUT}${name}.jpg`, type: 'jpeg', quality: 85 });
    console.log(`  ✓ ${name}.jpg`);
};
const closeSheet = async () => {
    await page.evaluate(() => document.querySelector('#pt-sheet .pt-overlay-close')?.click());
    await until(() => !document.getElementById('pt-sheet'));
    await settle(300);
};
const tab = async id => {
    await page.evaluate(want => document.querySelector(`.pt-tab[data-tab="${want}"]`).click(), id);
    if (id === 'chat') await until(() => !document.documentElement.dataset.ptPage);
    else {
        // A place reopens the page you left it on: ‹ goes back to the place's root.
        await until(() => !!document.documentElement.dataset.ptPage);
        for (let i = 0; i < 4 && await page.evaluate(want => document.documentElement.dataset.ptPage !== want, id); i++) {
            await page.evaluate(() => document.querySelector('#pt-appbar .pt-ab-back')?.click());
            await page.waitForTimeout(500);
        }
        await until(want => document.documentElement.dataset.ptPage === want, id);
    }
    await settle();
};
const openThemes = async () => {
    await tab('pt-settings');
    await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Appearance')?.click());
    await until(() => !!document.querySelector('#pt-page .pt-theme-card'));
    await settle();
};
/** Leaves Settings → Appearance for the chat. */
const leaveThemes = async () => {
    await page.evaluate(() => document.querySelector('.pt-tab[data-tab="chat"]').click());
    await settle();
};
const setTheme = async theme => {
    await openThemes();
    await page.locator(`#pt-page .pt-theme-card[data-theme="${theme}"]`).click();
    await settle(1000);
    await leaveThemes();
};
/** AI → Presets & samplers (SillyTavern's preset page). */
const openSamplers = async () => {
    await tab('pt-ai');
    await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Presets & samplers')?.click());
    await until(() => document.documentElement.dataset.ptPage === 'ai-config-button');
    await settle();
};
/** Settings → Messages (the chat look, text size, avatars, names, message box). */
const openMessages = async () => {
    await tab('pt-settings');
    await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Messages')?.click());
    await until(() => !!document.querySelector('#pt-page .pt-segments[aria-label="Chat look"]'));
    await settle();
};
const setLook = async label => {
    await openMessages();
    await page.locator('#pt-page .pt-segments[aria-label="Chat look"] .pt-segment', { hasText: label }).click();
    await settle();
    await leaveThemes();
};
const setPref = async (id, value) => {
    await page.evaluate(([selectId, choice]) => {
        const select = document.getElementById(selectId);
        select.value = choice;
        select.dispatchEvent(new Event('change'));
    }, [id, value]);
    await settle(400);
    await page.evaluate(() => document.getElementById('chat').scrollTo(0, 1e9));
};
const compactShot = async name => {
    await setPref('pt_size', 'compact');
    await setPref('pt_composer', 'docked');
    await shot(name);
    await setPref('pt_size', 'auto');
    await setPref('pt_composer', 'floating');
};
const openDemoChat = async () => {
    await page.evaluate(async () => {
        const context = SillyTavern.getContext();
        const index = context.characters.findIndex(character => character.name === 'Seraphina');
        if (index < 0) throw new Error('The Seraphina demo character is missing');
        if (String(context.characterId) !== String(index)) await context.selectCharacterById(String(index));
    });
    await until(() => document.querySelectorAll('#chat .mes').length > 1);
    await page.evaluate(() => document.getElementById('chat').scrollTo(0, 1e9));
    await settle(1200);
};

console.log(`Taking screenshots from ${ST_URL}\n`);
await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
await until(() => document.documentElement.classList.contains('pt-on'), null, 90000);
// The test copy has no AI connected; the pictures show a connected app, as SillyTavern's own status reports it.
const connect = target => target.evaluate(async () => (await import('/script.js')).setOnlineStatus('Mistral-Nemo-12B'));
await connect(page);
await page.waitForTimeout(3000);
await page.evaluate(() => document.querySelectorAll('dialog.popup[open] .popup-button-cancel').forEach(button => button.click()));
if (await page.locator('#pt-sheet').count()) await closeSheet();

// Guided Generations' button stays out of the pictures too (put back at the end).
const guideButtonWasOn = await page.evaluate(() => {
    // Input History's buttons are switched off the way its own settings do it, so the text keeps its room.
    document.querySelectorAll('.stih--buttons').forEach(buttons => buttons.classList.add('stih--hidden'));
    const toggle = document.getElementById('pt_ggbutton');
    if (!toggle?.checked) return false;
    toggle.click();
    return true;
});

// A known starting point: Pocket Tavern's default theme (Pocket) and the Cards look. The theme in use is put back at the end.
const themeBefore = await page.evaluate(() => SillyTavern.getContext().extensionSettings.mobileUI.theme);
await setTheme('pocket');
await setLook('Cards');
await openDemoChat();

// The test copy never really replies, so give the last reply a sample prompt
// record, the kind SillyTavern keeps after each reply. It only lives in this page.
await page.evaluate(async () => {
    const context = SillyTavern.getContext();
    const module = await import('/scripts/itemized-prompts.js');
    const character = context.characters[context.characterId];
    const chat = context.chat;
    const last = chat.map((message, index) => (message.is_user ? -1 : index)).filter(index => index >= 0).pop();
    const history = chat.map(message => `${message.name}: ${message.mes}`).join('\n').repeat(6);
    const lore = 'Eldoria is an old forest kingdom where the oaks remember every traveler. The glade is warded and only opens for those who need healing. '.repeat(14);
    const story = [character.description, character.personality, character.scenario].join('\n');
    module.itemizedPrompts.push({
        mesId: last, main_api: context.mainApi, charDescription: character.description, charPersonality: character.personality,
        scenarioText: character.scenario, userPersona: 'A tired traveler who got lost in the storm.', worldInfoString: lore,
        storyString: `${story}\n${lore}`, examplesString: character.mes_example || '', mesSendString: history,
        finalPrompt: [story, lore, character.mes_example, history].join('\n'),
        this_max_context: Number(context.maxContext) - Number(document.getElementById('amount_gen')?.value || 0), padding: 64,
        instruction: '', promptBias: '', allAnchors: '', summarizeString: '', authorsNoteString: '', smartContextString: '',
        beforeScenarioAnchor: '', afterScenarioAnchor: '', zeroDepthAnchor: '', chatInjects: '', chatVectorsString: '',
        dataBankVectorsString: '', presetName: 'Default', messagesCount: chat.length * 6, examplesCount: 2, rawPrompt: '',
    });
    chat[last].extra = { ...(chat[last].extra ?? {}), model: 'Mistral-Nemo-12B', api: context.mainApi };
});
// Opening the Context page reads the record and fills the ring.
await page.locator('.pt-ctx-ring').click();
await until(() => document.querySelector('#pt-sheet .pt-ctx-list'));
if (want('context')) await shot('context');
await closeSheet();

if (want('chat')) await shot('chat');

if (want('tabs-shown')) {
    await page.locator('.pt-tabs-btn').click();
    await until(() => !document.documentElement.classList.contains('pt-tabs-tucked'));
    await shot('tabs-shown');
    await page.locator('.pt-tabs-btn').click();
    await until(() => document.documentElement.classList.contains('pt-tabs-tucked'));
}

if (want('compact')) await compactShot('compact');

if (want('bubbles')) {
    await setLook('Bubbles');
    await shot('bubbles');
    await setLook('Cards');
}

if (want('translate')) {
    // The chat's ⋯ → Translate chat → Spanish; afterwards the same sheet shows the original again.
    const openTranslate = async () => {
        await page.locator('#pt-appbar .pt-ab-menu').click();
        await page.evaluate(() => [...document.querySelectorAll('#pt-sheet .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === "Translate chat")?.click());
    };
    await openTranslate();
    await page.locator('#pt-sheet .pt-choice', { hasText: /^Spanish$/ }).first().click();
    await until(() => SillyTavern.getContext().chat.some(message => message.extra?.pt_lang === 'es'), null, 30000);
    await page.waitForTimeout(2600);
    await page.evaluate(() => document.getElementById('chat').scrollTo(0, 1e9));
    await shot('translate');
    await openTranslate();
    await page.locator('#pt-sheet .pt-menu-row', { hasText: 'Show original' }).click();
    await until(() => !SillyTavern.getContext().chat.some(message => message.extra?.display_text));
    await settle(2200);
}

if (want('editor')) {
    await page.evaluate(() => [...document.querySelectorAll('#chat .mes:not([is_user="true"]) .mes_edit')].pop()?.click());
    await until(() => document.documentElement.classList.contains('pt-editing'));
    await shot('editor');
    await page.evaluate(() => document.querySelector('#chat .mes:has(#curEditTextarea) .mes_edit_cancel')?.click());
    await until(() => !document.documentElement.classList.contains('pt-editing'));
    await settle(1200);
}

if (want('card')) {
    // The name in the chat's header opens the character's page; Edit there opens their card.
    await page.evaluate(() => document.querySelector('.pt-ab-who').click());
    await settle();
    await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-character-actions .pt-button')].find(button => button.textContent.trim() === 'Edit')?.click());
    await until(() => document.documentElement.dataset.ptPage === 'rightNavHolder' && document.getElementById('pt_card_tabs'));
    await shot('card');
    await tab('chat');
}

if (want('characters')) {
    await tab('rightNavHolder');
    await page.evaluate(() => document.getElementById('rm_button_characters')?.click());
    await until(() => document.querySelector('#rm_print_characters_block .character_select'));
    await page.evaluate(() => document.querySelector('#rm_characters_block')?.scrollTo(0, 0));
    await shot('characters');
    await tab('chat');
}

if (want('character-page')) {
    await tab('rightNavHolder');
    await page.evaluate(() => document.getElementById('rm_button_characters')?.click());
    await until(() => document.querySelector('#rm_print_characters_block .character_select'));
    await page.evaluate(() => [...document.querySelectorAll('#rm_print_characters_block .character_select')].find(row => row.querySelector('.ch_name')?.textContent.trim() === 'Seraphina')?.click());
    await until(() => document.getElementById('pt-page')?.dataset.page === 'pt-character' && !!document.querySelector('#pt-page .pt-chat-row'));
    await shot('character-page');
    await tab('chat');
}

if (want('history')) {
    await page.evaluate(() => document.getElementById('option_select_chat')?.click());
    await until(() => document.querySelector('#select_chat_div .select_chat_block.pt-rc .pt-bubble'));
    await shot('history');
    await page.evaluate(() => document.getElementById('select_chat_cross')?.click());
    await page.waitForTimeout(400);
}

if (want('notifications')) {
    await page.evaluate(() => {
        toastr.success('Chat saved.');
        toastr.info('Grayed-out options have no effect when Chat Completion API is used.');
        toastr.warning('The reply was cut short. Raise the response length to get the rest.', 'Reply cut short');
    });
    await page.waitForTimeout(700);
    await shot('notifications');
    await page.evaluate(() => toastr.clear());
    await page.waitForTimeout(500);
}

if (want('settings-place')) {
    await tab('pt-settings');
    await shot('settings-place');
    await tab('chat');
}

if (want('chat-options')) {
    await page.locator('.pt-plus-btn').tap();
    await until(() => !!document.querySelector('#pt-sheet .pt-list-header'));
    await shot('chat-options');
    await closeSheet();
}

if (want('settings') || want('settings-section')) {
    await page.evaluate(() => document.querySelector('#user-settings-button > .drawer-toggle')?.click());
    await until(() => document.querySelectorAll('.pt-set-home .pt-menu-row').length > 0);
    if (want('settings')) await shot('settings');
    await page.evaluate(() => [...document.querySelectorAll('.pt-set-home .pt-menu-row')].find(row => row.textContent.includes('Display'))?.click());
    await until(() => document.querySelector('.pt-ab-title')?.textContent === 'Display');
    if (want('settings-section')) await shot('settings-section');
    await tab('chat');
}

if (want('themes')) {
    await openThemes();
    await shot('themes');
    await leaveThemes();
}

if (want('lorebooks')) {
    await tab('pt-lorebooks');
    await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent === 'Global lorebooks')?.click());
    await until(() => document.getElementById('pt-sheet'));
    await shot('lorebooks');
    await closeSheet();
    await tab('chat');
}

if (want('lorebook-entries')) {
    await tab('pt-lorebooks');
    await page.evaluate(() => [...document.querySelectorAll('#pt-page .pt-list-row')].find(row => row.querySelector('.pt-list-row-title')?.textContent.trim() === 'Eldoria')?.click());
    await until(() => document.querySelectorAll('#world_popup_entries_list .world_entry').length > 0);
    await settle(1200);
    await page.evaluate(() => document.getElementById('world_popup_entries_list').scrollIntoView({ block: 'start' }));
    await page.evaluate(() => document.querySelector('#WorldInfo .drawer-content, #WorldInfo')?.scrollBy?.(0, -70));
    await shot('lorebook-entries');
    await tab('chat');
}

if (want('presets')) {
    await openSamplers();
    await shot('presets');
    await tab('chat');
}

if (want('prompt-editor')) {
    const api = await page.evaluate(() => document.getElementById('main_api').value);
    const setApi = want => page.evaluate(value => {
        const select = document.getElementById('main_api');
        if (select.value === value) return;
        select.value = value;
        select.dispatchEvent(new Event('change'));
    }, want);
    try {
        await setApi('openai');
        await page.waitForTimeout(800);
        await openSamplers();
        await until(() => document.querySelector('#completion_prompt_manager_list .prompt-manager-edit-action'));
        await page.evaluate(() => document.querySelector('#completion_prompt_manager_list .prompt-manager-edit-action').click());
        await until(() => document.documentElement.classList.contains('pt-prompt-editor'));
        await shot('prompt-editor');
        await page.evaluate(() => document.getElementById('completion_prompt_manager_popup_entry_form_close')?.click());
        await settle(400);
        await tab('chat');
    } finally {
        await setApi(api);
        // SillyTavern saves a second later.
        await page.waitForTimeout(2000);
    }
}

if (want('personas')) {
    await page.evaluate(() => document.querySelector('#persona-management-button > .drawer-toggle')?.click());
    await until(() => document.documentElement.dataset.ptPage === 'persona-management-button');
    await shot('personas');
    await tab('chat');
}

if (want('midnight')) {
    await setTheme('midnight');
    await openDemoChat();
    await shot('midnight');
}

if (want('light')) {
    await setTheme('paper');
    await openDemoChat();
    await shot('light');
}

if (want('compact-light')) {
    await setTheme('paper');
    await openDemoChat();
    await compactShot('compact-light');
}

if (want('glass')) {
    // Over a chat background: SillyTavern's Azure theme from Settings → Themes (solid bars, tinted cards).
    // The background and theme are put back afterwards.
    const before = await page.evaluate(() => decodeURIComponent((document.getElementById('bg1').style.backgroundImage.match(/backgrounds\/([^"')]+)/) ?? [])[1] ?? ''));
    const avatar = await page.evaluate(() => document.getElementById('avatar_style').value);
    // From Your theme: picking a background over a Pocket Tavern theme would turn its own background off.
    await setTheme('st');
    const backdrop = await page.evaluate(() => SillyTavern.getContext().extensionSettings.mobileUI.themeBackdrop);
    await page.evaluate(() => [...document.querySelectorAll('#bg_menu_content .bg_example')].find(e => e.getAttribute('bgfile') === 'landscape beach day.png')?.click());
    await openThemes();
    await until(() => !!document.querySelector('#pt-page .pt-theme-card[data-theme="st:Azure"]'), null, 15000);
    await page.locator('#pt-page .pt-theme-card[data-theme="st:Azure"]').click();
    await settle(1000);
    await leaveThemes();
    await openDemoChat();
    await until(() => document.documentElement.classList.contains('pt-glass'));
    await shot('glass');
    if (before) await page.evaluate(file => [...document.querySelectorAll('#bg_menu_content .bg_example')].find(e => e.getAttribute('bgfile') === file)?.click(), before);
    await page.evaluate(() => { delete SillyTavern.getContext().extensionSettings.mobileUI.stTheme; });
    // Azure set its avatar shape (Rectangle): back to what it was.
    await setPref('avatar_style', avatar);
    await page.evaluate(value => { SillyTavern.getContext().extensionSettings.mobileUI.themeBackdrop = value; SillyTavern.getContext().saveSettingsDebounced(); }, backdrop);
}

await setTheme('pocket');

if (want('recent')) {
    await page.locator('#pt-appbar .pt-ab-back').click();
    await until(() => SillyTavern.getContext().getCurrentChatId?.() === undefined);
    await page.evaluate(() => document.querySelector('.pt-tab[data-tab="chat"]').click());
    await until(() => document.querySelector(':is(#pt-home, #pt-page) .pt-chat-row'));
    await shot('recent');
}

if (want('before')) {
    await openDemoChat();
    await page.evaluate(() => document.getElementById('pt_enabled').click());
    await until(() => !document.documentElement.classList.contains('pt-on'));
    await page.evaluate(() => document.getElementById('chat').scrollTo(0, 1e9));
    await shot('before');
    await page.evaluate(() => document.getElementById('pt_enabled').click());
    await until(() => document.documentElement.classList.contains('pt-on'));
    // SillyTavern saves settings about a second later; the desktop picture loads a fresh page.
    await page.waitForTimeout(2500);
}

if (want('desktop')) {
    // The desktop layout: a computer, where Automatic turns Pocket Tavern on by itself.
    const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await desk.addInitScript(hideTestExtensions);
    const tabPage = await desk.newPage();
    await tabPage.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await tabPage.waitForFunction(() => document.documentElement.classList.contains('pt-desktop'), null, { timeout: 120000 });
    await tabPage.waitForTimeout(2500);
    await connect(tabPage);
    await tabPage.evaluate(() => {
        document.querySelector('#pt-sheet .pt-overlay-close')?.click();
        document.querySelectorAll('.stih--buttons').forEach(buttons => buttons.classList.add('stih--hidden'));
    });
    await tabPage.evaluate(async () => {
        const context = SillyTavern.getContext();
        await context.selectCharacterById(String(context.characters.findIndex(item => item.name === 'Seraphina')));
    });
    await tabPage.waitForTimeout(2000);
    await tabPage.evaluate(() => { document.querySelector('.pt-tab[data-tab="pt-settings"]').click(); });
    await tabPage.waitForTimeout(1200);
    await tabPage.evaluate(() => document.getElementById('chat').scrollTo(0, 1e9));
    await tabPage.evaluate(() => document.getAnimations().forEach(animation => { try { animation.finish(); } catch {} }));
    await tabPage.waitForTimeout(400);
    await tabPage.screenshot({ path: `${OUT}desktop.jpg`, type: 'jpeg', quality: 85 });
    console.log('  ✓ desktop.jpg');
    await desk.close();
}

if (want('banner')) {
    // The banner's screens (docs/brand/banner.html): a short exchange that starts cleanly
    // at the top. The phone shows the last three messages of the demo chat, the laptop
    // the first three, at 2x so they stay sharp in the 2560px banner.
    const BRAND = fileURLToPath(new URL('../docs/brand/', import.meta.url));
    // Messages are hidden inline: Pocket Tavern's own message rules outrank a stylesheet.
    const onlyMessages = (target, keep) => target.evaluate(ids => {
        document.querySelectorAll('#chat .mes').forEach(mes => {
            if (!ids.includes(Number(mes.getAttribute('mesid')))) mes.style.setProperty('display', 'none', 'important');
        });
        document.getElementById('chat').scrollTo(0, 0);
        document.querySelector('.pt-jump')?.style.setProperty('display', 'none', 'important');
    }, keep);
    await tab('chat');
    await page.evaluate(() => document.getElementById('chat').scrollTo(0, 1e9));
    const lastIds = await page.evaluate(() => [...document.querySelectorAll('#chat .mes')].slice(-3).map(mes => Number(mes.getAttribute('mesid'))));
    await onlyMessages(page, lastIds);
    await settle();
    await page.screenshot({ path: `${BRAND}shot-phone.jpg`, type: 'jpeg', quality: 92 });
    await page.evaluate(() => document.querySelectorAll('#chat .mes, .pt-jump').forEach(node => node.style.removeProperty('display')));
    console.log('  ✓ brand/shot-phone.jpg');

    const desk = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await desk.addInitScript(hideTestExtensions);
    const deskPage = await desk.newPage();
    await deskPage.goto(ST_URL, { waitUntil: 'domcontentloaded' });
    await deskPage.waitForFunction(() => document.documentElement.classList.contains('pt-desktop'), null, { timeout: 120000 });
    await deskPage.waitForTimeout(2500);
    await connect(deskPage);
    await deskPage.evaluate(async () => {
        document.querySelector('#pt-sheet .pt-overlay-close')?.click();
        document.querySelectorAll('.stih--buttons').forEach(buttons => buttons.classList.add('stih--hidden'));
        const context = SillyTavern.getContext();
        await context.selectCharacterById(String(context.characters.findIndex(item => item.name === 'Seraphina')));
    });
    await deskPage.waitForTimeout(2000);
    await onlyMessages(deskPage, [0, 1, 2]);
    await deskPage.evaluate(() => document.getAnimations().forEach(animation => { try { animation.finish(); } catch {} }));
    await deskPage.waitForTimeout(400);
    await deskPage.screenshot({ path: `${BRAND}shot-desktop.jpg`, type: 'jpeg', quality: 92 });
    console.log('  ✓ brand/shot-desktop.jpg');
    await desk.close();
}

if (guideButtonWasOn) {
    await page.evaluate(() => document.getElementById('pt_ggbutton')?.click());
    await page.waitForTimeout(2500);
}
if (themeBefore && themeBefore !== 'pocket') await setTheme(themeBefore);
await browser.close();
console.log('\nDone. Check the pictures, then run node brand.mjs to redraw the banner if chat, settings or characters changed.');
