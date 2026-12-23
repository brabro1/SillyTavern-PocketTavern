// The assistant's page: what its buttons do, and opening it about something (DESIGN.md → The assistant).
import { wordDiff } from '../features/word-diff.ts';
import { plainLine } from '../features/story-text.ts';
import { createOptions, setCreateOption } from '../features/create-options.ts';
import { keepMaking, making, started, startOver as makeAnew, unsaved } from '../features/create.ts';
import { cardOf, partNow, partShown, partWritten, readCard } from '../features/assistant/cards.ts';
import { HOME, keyOf } from '../features/assistant/topic.ts';
import { askAgain, assistantBusy, assistantDepth, assistantRun, saved, sendToAssistant, setTopic, setupAssistant, startOver, stopAssistant, takeBack, takeChange, talkOf, topicNow } from '../features/assistant/talk.ts';
import { allEntries, entryOf, loadBook, loreWorld, openBook } from '../features/lore/book.ts';
import { nameOf } from '../features/lore/order.ts';
import { openCreate, openCreateSettings, openImprove, pickOne } from '../shell/create-page.ts';
import { scheduleHistorySync } from '../shell/history.ts';
import { definePage, refreshOwnPage } from '../shell/page.ts';
import { cameFrom, currentPageId } from '../shell/pages.ts';
import { closeSheet, MenuSheet, showSheet } from '../shell/sheet.ts';
import { isFloatingWindowOpen, syncFloatingWindowHeaders } from '../shell/windows.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { askAbout, assistantPage, redrawAssistant } from '../views/assistant.ts';
import { lookAt } from '../views/lorebook.ts';
import { personaPicture } from '../views/message-box.ts';
import { appSearch, appToKnow, showSetting } from './setting-map.ts';
import { t } from './i18n.ts';
import { safe } from './lifecycle.ts';
import { ctx } from './state.ts';
import type { Why } from '../features/assistant/ask-book.ts';
import type { Change, Topic, Turn } from '../features/assistant/topic.ts';
import type { Kind } from '../features/create.ts';

const SOURCE = 'assistant';
export const ASSISTANT = 'pt-assistant';
/** How many of the latest messages it reads when it reads the chat. */
const MESSAGES = 30;

const WHY: Record<Why, [string, string]> = {
    about: ['You asked about it', 'circle-check'],
    asked: ['It asked for it, or changed it before', 'bot'],
    said: ['Your words name it', 'key'],
    chat: ['The chat names it', 'chats'],
    all: ['The whole lorebook fits', 'book'],
};

function openReadings(turn: Turn, open: (uid: number) => void) {
    const reading = turn.reading!;
    const row = (uid: number, note?: string, icon = 'note') => {
        const entry = entryOf(uid);
        return entry && listRow({ rawTitle: nameOf(entry) || t('No name'), subtitle: note, icon, onClick: () => {
            closeSheet(true);
            open(uid);
        } });
    };
    showSheet(new MenuSheet({ title: t('What it read'), fill: body => {
        body.append(listGroup({ header: 'Whole', rows: reading.whole.map(({ uid, why }) => row(uid, ...WHY[why])) }));
        if (reading.listed.length) body.append(listGroup({ header: 'Only the name and how it begins', rows: reading.listed.slice(0, 100).map(uid => row(uid)) }));
    } }));
}

const warn = (wrong: string) => void globalThis.toastr?.warning?.(t(wrong), t('Assistant'));

/** From the pages of a lorebook, which may be in a window; given as they are defined. */
let lore: {
    go: (id: string) => void;
    openEntry: (uid: number) => void;
    run: (work: () => Promise<unknown>) => void;
    /** A page of the open lorebook is showing. */
    showing: () => boolean;
} = null!;

const kindOf = (topic: Topic) => topic.kind as 'character' | 'persona';
const topicOf = (kind: Kind, id: string): Topic => ({ kind: kind === 'lore' ? 'book' : kind, id });
const nameOfTopic = (topic: Topic) => (topic.kind === 'home' ? '' : topic.kind === 'book' ? topic.id : cardOf(topic)?.name ?? '');

/** Reads what it is about. False when that is gone. */
async function load(topic: Topic) {
    if (topic.kind === 'home') return true;
    if (topic.kind !== 'book') return !!await readCard(topic);
    if (openBook() === topic.id) return true;
    if (!await loadBook(topic.id)) return false;
    lookAt(topic.id);
    return true;
}

export type AssistantOpening = { uids?: number[]; words?: string; home?: boolean };

/** Opens the assistant about something people have, or its first page. `home`: Back returns to its first page. */
export const openAssistant = safe(SOURCE, async (topic: Topic, { uids, words, home = false }: AssistantOpening = {}) => {
    // Nothing to wait for keeps the press: a page then opens in the window it was pressed in.
    if (topic.kind !== 'home' && (topic.kind !== 'book' || openBook() !== topic.id) && !await load(topic)) return warn('It is no longer there.');
    setTopic(topic, home);
    askAbout(keyOf(topic), { uids, words });
    const from = currentPageId();
    if (from === ASSISTANT || isFloatingWindowOpen(ASSISTANT)) {
        refreshOwnPage();
        syncFloatingWindowHeaders();
        scheduleHistorySync();
    }
    if (from === ASSISTANT) return;
    cameFrom(ASSISTANT, from);
    lore.go(ASSISTANT);
});

/** Whether what the page is about is there; reads it when it is not, and draws the page again. */
function ready() {
    const topic = topicNow();
    if (topic.kind === 'home' || (topic.kind === 'book' ? openBook() === topic.id : cardOf(topic))) return true;
    // Another lorebook was opened beside it: it goes along.
    if (topic.kind === 'book' && openBook() && lore.showing()) {
        setTopic(topicOf('lore', openBook()));
        return true;
    }
    setTimeout(safe(SOURCE, async () => {
        if (!await load(topic)) setTopic(HOME);
        refreshOwnPage();
    }));
    return false;
}

async function take(changes: Change[]) {
    let wrong = '';
    for (const change of changes) wrong = await takeChange(change) || wrong;
    if (wrong) warn(wrong);
    redrawAssistant();
}

/** Something new from an idea of the assistant's, on the guided page. */
async function makeFrom(change: Change) {
    const kind = change.kind!;
    if (change.state !== 'taken') {
        if (started(making(kind)) && !await ctx().Popup.show.confirm(t('Start over with this idea?'), t('You have one that is not finished. It goes.'))) return;
        makeAnew(kind);
        const item = making(kind);
        const topic = topicNow();
        Object.assign(item, { idea: change.content, ...(topic.kind === 'character' ? { like: topic.id } : {}) });
        keepMaking();
        change.state = 'taken';
        saved();
    }
    openCreate(kind);
}

const unfinished = () => (['character', 'persona', 'lore'] as Kind[]).flatMap(kind => {
    const item = making(kind);
    return [
        ...(started(item) ? [{ kind, name: item.name.trim() || item.newBook.trim() || item.idea.trim().slice(0, 80), isNew: true, picture: item.picture, open: () => openCreate(kind) }] : []),
        ...unsaved(kind).map(one => ({ kind, name: one.name, isNew: false, picture: kind === 'persona' ? personaPicture(one.of) : ctx().getThumbnailUrl('avatar', one.of), open: () => openImprove(kindOf(topicOf(kind, one.of)), one.of) })),
    ];
});

/** Lorebooks' pages give what only they can do. */
export function defineAssistant(supplied: typeof lore) {
    lore = supplied;
    setupAssistant({
        context: ctx,
        chat: () => (ctx().chat ?? []).filter(message => !message.is_system).slice(-MESSAGES).map(plainLine).filter(Boolean),
        card: () => {
            const context = ctx();
            const character = context.characters[Number(context.characterId)];
            return character ? [`Name: ${character.name}`, character.description, character.personality, character.scenario].map(text => String(text ?? '').trim()).filter(Boolean).join('\n').slice(0, 8000) : '';
        },
        has: () => ({
            character: ctx().characters.map(({ avatar, name }) => ({ id: avatar, name })),
            persona: Object.entries(ctx().powerUserSettings.personas).map(([id, name]) => ({ id, name })),
            lore: (loreWorld()?.world_names ?? []).map(name => ({ id: name, name })),
        }),
        app: appToKnow,
        onChange: redrawAssistant,
    });
    const now = () => keyOf(topicNow());
    definePage(ASSISTANT, assistantPage({
        about: () => ({ kind: topicNow().kind, name: nameOfTopic(topicNow()), key: now() }),
        ready,
        renew: () => {
            const topic = topicNow();
            if (topic.kind === 'character' || topic.kind === 'persona') lore.run(async () => {
                await readCard(topic);
                redrawAssistant();
            });
        },
        turns: () => talkOf(now()),
        now: () => ({ busy: assistantRun.key === now(), elsewhere: assistantBusy(), reads: assistantRun.reads, failed: assistantRun.failed === now() }),
        entry: uid => (uid === undefined || topicNow().kind !== 'book' ? null : entryOf(uid)),
        partNow: change => partNow(topicNow(), change),
        shown: text => partShown(topicNow(), text),
        written: text => partWritten(topicNow(), text),
        empty: () => !allEntries().length,
        story: () => !!ctx().chat?.length && !!ctx().getCurrentChatId(),
        options: createOptions,
        setOption: setCreateOption,
        send: sendToAssistant,
        again: askAgain,
        stop: stopAssistant,
        take: changes => lore.run(() => take(changes)),
        back: change => lore.run(async () => {
            const wrong = await takeBack(change);
            if (wrong) warn(wrong);
            redrawAssistant();
        }),
        make: change => lore.run(() => makeFrom(change)),
        open: change => void openAssistant(topicOf(change.kind!, change.target!), { home: true, words: talkOf(now()).findLast(turn => turn.you)?.text }),
        showSetting: change => lore.run(async () => { if (!await showSetting(change.target!)) warn('It is no longer there.'); }),
        findSettings: appSearch,
        keep: saved,
        openEntry: lore.openEntry,
        diff: wordDiff,
        readings: turn => openReadings(turn, lore.openEntry),
        startOver: () => lore.run(async () => {
            const key = now();
            if (!talkOf(key).length || !await ctx().Popup.show.confirm(t('Start over?'), t('What was said here goes. What you accepted stays.'))) return;
            if (assistantRun.key === key) stopAssistant();
            startOver(key);
            redrawAssistant();
        }),
        home: () => (topicNow().kind === 'home' || assistantDepth() ? null : () => void openAssistant(HOME)),
        settings: () => openCreateSettings(),
        makeNew: openCreate,
        pick: kind => pickOne(kind, id => void openAssistant(topicOf(kind, id), { home: true })),
        unfinished,
        byPart: () => {
            const topic = topicNow();
            void openImprove(kindOf(topic), topic.id);
        },
    }));
}
