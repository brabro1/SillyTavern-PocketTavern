// What helps while you play (DESIGN.md → Playing along), wired: what each part needs, the Texts page, SillyTavern's events, and
// turning it on and off with Pocket Tavern.
import { t } from './i18n.ts';
import { active, ctx, isWide, saveSettings, settings } from './state.ts';
import { safe } from './lifecycle.ts';
import { makeWay } from '../features/ask.ts';
import { setupKnownStory } from '../features/known-story.ts';
import { dontLook, look, lookRun, lookSoon, setupLook, stopLook } from '../features/look.ts';
import { bringMemories, dropWaiting, keepWaiting, memoryOf, removeMemory, rewindMemory, setupMemory, writeMemory } from '../features/memory.ts';
import { setupNext } from '../features/next.ts';
import { setupNow } from '../features/now.ts';
import { clearNotes, putNotes, setupPlay } from '../features/play.ts';
import { setupPlayOptions } from '../features/play-options.ts';
import { chatsThatRemember } from '../features/story.ts';
import { jumpToMessage } from '../features/message-pins.ts';
import { letThemWrite, sendText, setupTexts, stopTyping, threadWith, typing } from '../features/texts.ts';
import { openChoiceSheet } from '../shell/choice-sheet.ts';
import { definePage } from '../shell/page.ts';
import { closePages } from '../shell/pages.ts';
import { clearPlay, friendsHere, onPlayRefresh, openTextMenu, openThreadMenu, pickWhen, refreshNowSheet, setupPlayScreens, syncPlay, whenWords } from '../shell/play.ts';
import { memoryTab } from '../views/memory.ts';
import { redrawTexts, textsPage } from '../views/texts.ts';
import type { MemoryActions } from '../views/memory.ts';

const SOURCE = 'playing along';

export function setupPlaying({ refreshStory, openToolSettings }: { refreshStory: () => void; openToolSettings: (part: 'texts') => void }) {
    const redraw = () => {
        if (!active) return;
        syncPlay();
        refreshStory();
        refreshNowSheet();
    };
    setupPlayOptions({ settings: () => settings, save: saveSettings });
    setupMemory({ context: ctx });
    setupNow({ context: ctx });
    setupKnownStory({ context: ctx });
    setupPlay({ active: () => active, context: ctx });
    setupLook({ active: () => active, context: ctx, onChange: redraw });
    setupNext({ context: ctx });
    setupTexts({ context: ctx, onChange: redrawTexts });
    setupPlayScreens({ active: () => active, context: ctx, openToolSettings });
    onPlayRefresh(redraw);

    definePage('pt-texts', textsPage({
        chat: () => ctx().getCurrentChatId() ?? '',
        friends: friendsHere,
        thread: threadWith,
        typing: () => typing.who,
        knows: () => ctx().chat?.length ?? 0,
        send: sendText,
        first: avatar => void letThemWrite(avatar),
        menu: (friend, index, anchor) => openTextMenu(friend, index, anchor, redrawTexts),
        more: (friend, anchor) => openThreadMenu(friend, anchor, redrawTexts),
    }));

    const then = (work: Promise<unknown>) => void work.then(redraw);
    memoryActions = {
        store: memoryOf,
        count: () => ctx().chat?.length ?? 0,
        run: lookRun,
        look: all => void look({ memory: true, now: false, all }),
        stop: stopLook,
        keep: id => then(keepWaiting(id)),
        drop: id => then(dropWaiting(id)),
        save: item => then(writeMemory(item)),
        remove: id => then(removeMemory(id)),
        goTo: mesId => {
            if (!isWide()) closePages();
            void jumpToMessage(mesId);
        },
        bring: () => void bring(redraw),
        when: () => whenWords('memory'),
        pickWhen: () => pickWhen('memory', refreshStory),
    };
    listen(redraw);
}

let memoryActions: MemoryActions = null!;
/** Draws the Memory tab of the Story page. */
export const drawMemoryTab = (chat: string, redraw: () => void) => memoryTab(memoryActions, chat, redraw);

/** Another chat's memories, chosen from those that have some. */
async function bring(redraw: () => void) {
    try {
        const chats = await chatsThatRemember();
        if (!chats.length) return void globalThis.toastr?.info(t('No other chat here remembers anything yet.'));
        openChoiceSheet({
            title: t('Bring from another chat'),
            options: chats.map((chat, i) => ({ value: String(i), label: chat.title, note: chat.items.length === 1 ? t('1 memory') : t('{count} memories', { count: chat.items.length }) })),
            onPick: value => void bringMemories(chats[Number(value)].items).then(count => {
                globalThis.toastr?.success(count === 1 ? t('1 memory came along') : count ? t('{count} memories came along', { count }) : t('This chat already knows all of it.'));
                redraw();
            }),
        });
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Memory: the other chats could not be read.', error);
        globalThis.toastr?.error(t('Could not load the chats.'));
    }
}

function listen(redraw: () => void) {
    const { eventSource, event_types } = ctx();
    const on = (name: string, run: (...args: any[]) => void) => { // reason: each SillyTavern event has its own arguments
        if (event_types[name]) eventSource?.on?.(event_types[name], safe(SOURCE, run));
    };
    on('GENERATION_STARTED', (_type, _options, dryRun) => {
        if (!active) return;
        if (!dryRun) {
            makeWay();
            dontLook();
        }
        putNotes();
    });
    on('GENERATION_ENDED', () => { if (active) lookSoon(); });
    let chat: string | undefined;
    on('CHAT_CHANGED', () => {
        const now = ctx().getCurrentChatId();
        if (now !== chat) {
            chat = now;
            dontLook();
            stopLook();
            stopTyping();
        }
        redraw();
        redrawTexts();
    });
    // What came from a message goes with it. SillyTavern saves the chat itself after these.
    on('MESSAGE_DELETED', () => { if (active && rewindMemory(ctx().chat?.length ?? 0)) redraw(); });
    on('MESSAGE_SWIPED', id => { if (active && rewindMemory(Number(id))) redraw(); });
    for (const name of ['MESSAGE_SENT', 'MESSAGE_RECEIVED']) on(name, () => { if (active) refreshNowSheet(); });
}

/** Follows Pocket Tavern being on or off, and its switches. */
export function syncPlaying() {
    if (active) return syncPlay();
    dontLook();
    stopLook();
    stopTyping();
    clearPlay();
    if (globalThis.SillyTavern && settings) clearNotes();
}

