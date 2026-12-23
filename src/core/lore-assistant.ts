// The lorebook assistant's page and what its buttons do (DESIGN.md → Lorebooks → The assistant).
import { wordDiff } from '../features/word-diff.ts';
import { plainLine } from '../features/story-text.ts';
import { TOLD } from '../features/lore/assistant-ask.ts';
import { askAgain, assistantBusy, assistantRun, saved, sendToAssistant, setupAssistant, startOver, stopAssistant, takeBack, takeChange, talkMoved, talkOf } from '../features/lore/assistant.ts';
import { allEntries, entryOf, openBook } from '../features/lore/book.ts';
import { loreOptions, setLoreOption } from '../features/lore/options.ts';
import { nameOf } from '../features/lore/order.ts';
import { definePage } from '../shell/page.ts';
import { closeSheet, MenuSheet, showSheet } from '../shell/sheet.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { askAbout, loreAssistantPage, redrawAssistant } from '../views/lore-assistant.ts';
import { t } from './i18n.ts';
import { ctx } from './state.ts';
import type { Why } from '../features/lore/assistant-ask.ts';
import type { Change, Turn } from '../features/lore/assistant.ts';

export { talkMoved };
export const ASSISTANT = 'pt-lore-assistant';
export const builtInAssistant = () => TOLD;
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

async function take(changes: Change[]) {
    let wrong = '';
    for (const change of changes) wrong = await takeChange(change) || wrong;
    if (wrong) globalThis.toastr?.warning?.(t(wrong), t('Assistant'));
    redrawAssistant();
}

/** `go` opens a page where the lorebook is; `ready` loads the lorebook when it is not there yet. */
export function defineAssistant({ go, ready, book, openEntry, openSettings, run }: { go: (id: string) => void; ready: () => boolean; book: () => string; openEntry: (uid: number) => void; openSettings: () => void; run: (work: () => Promise<unknown>) => void }) {
    setupAssistant({
        context: ctx,
        chat: () => (ctx().chat ?? []).filter(message => !message.is_system).slice(-MESSAGES).map(plainLine).filter(Boolean),
        card: () => {
            const context = ctx();
            const character = context.characters[Number(context.characterId)];
            return character ? [`Name: ${character.name}`, character.description, character.personality, character.scenario].map(text => String(text ?? '').trim()).filter(Boolean).join('\n').slice(0, 8000) : '';
        },
        onChange: redrawAssistant,
    });
    definePage(ASSISTANT, loreAssistantPage({
        book, ready,
        turns: () => talkOf(openBook()),
        now: () => ({ busy: assistantRun.book === openBook() && assistantBusy(), elsewhere: assistantBusy(), reads: assistantRun.reads, failed: assistantRun.failed === openBook() }),
        entry: uid => (uid === undefined ? null : entryOf(uid)),
        count: () => allEntries().length,
        story: () => !!ctx().chat?.length && !!ctx().getCurrentChatId(),
        options: loreOptions,
        setOption: setLoreOption,
        send: sendToAssistant,
        again: askAgain,
        stop: stopAssistant,
        take: changes => run(() => take(changes)),
        back: change => run(async () => {
            const wrong = await takeBack(change);
            if (wrong) globalThis.toastr?.warning?.(t(wrong), t('Assistant'));
            redrawAssistant();
        }),
        keep: saved,
        openEntry,
        diff: wordDiff,
        readings: turn => openReadings(turn, openEntry),
        startOver: () => run(async () => {
            if (!talkOf(openBook()).length || !await ctx().Popup.show.confirm(t('Start over?'), t('What was said here goes. The lorebook stays as it is.'))) return;
            if (assistantRun.book === openBook()) stopAssistant();
            startOver(openBook());
            redrawAssistant();
        }),
        settings: openSettings,
    }));
    return (uids: number[]) => {
        askAbout(openBook(), uids);
        go(ASSISTANT);
    };
}
