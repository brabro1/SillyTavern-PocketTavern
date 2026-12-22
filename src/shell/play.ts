// What helps while you play, on screen (DESIGN.md → Playing along): the strip at the top of the chat, the line above the message
// box, and the sheets and page of Right now, What happens next and Texts. The work is done in src/features/.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { changeBox } from '../features/draft/draft.ts';
import { look, lookRun, othersHere, stopLook } from '../features/look.ts';
import { dropWaiting, keepWaiting, memoryOf } from '../features/memory.ts';
import { copyText } from '../features/message-menu.ts';
import { ideasHere, nextRun, stopThinking, thinkOfIdeas, writeWish } from '../features/next.ts';
import { isFresh, nowAge, nowOf, saveNow } from '../features/now.ts';
import { playOffered, playOptions, setPlayOption } from '../features/play-options.ts';
import { PUSHES, pushNote } from '../features/play-prompts.ts';
import { pushStory } from '../features/play.ts';
import { clearTexts, removeText, threadWith, writeAgain } from '../features/texts.ts';
import { MESSAGE_BOX, SEND_BUTTON } from '../st/selectors.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { nextSheet, wishDone } from '../views/next.ts';
import { showNote } from '../views/note-bar.ts';
import { nowLines, nowSheet, showNow } from '../views/now.ts';
import { showStoryTab } from '../views/story.ts';
import { writeTo } from '../views/texts.ts';
import { openChoiceSheet } from './choice-sheet.ts';
import { openPage } from './pages.ts';
import { closeSheet, currentSheet, MenuSheet, showSheet } from './sheet.ts';
import type { Friend } from '../views/texts.ts';
import type { Idea } from '../features/play-prompts.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context'> & { openToolSettings: (part: 'texts') => void } = null!;

export function setupPlayScreens(supplied: typeof deps) {
    deps = supplied;
}

/* -- When the AI reads along -- */

const WHEN: [string, string][] = [['ask', 'Only when I ask'], ['few', 'Every few messages'], ['reply', 'After every reply']];

/** How often it reads along, in words. */
export function whenWords(part: 'memory' | 'now') {
    const { when, every } = playOptions(part);
    return when === 'few' ? t('Every {count} messages', { count: every }) : t(WHEN.find(([value]) => value === when)?.[1] ?? '');
}

export function pickWhen(part: 'memory' | 'now', then: () => void) {
    openChoiceSheet({
        title: t('When the AI reads along'),
        subtitle: t('Each time is one more request to your AI.'),
        options: WHEN.map(([value, label]) => ({ value, label: t(label) })),
        current: playOptions(part).when,
        onPick: value => {
            setPlayOption(part, 'when', value);
            then();
        },
    });
}

/* -- Right now -- */

let nowOpen: MenuSheet | null = null;

export function openNow() {
    nowOpen = new MenuSheet({
        title: t('Right now'),
        anchor: document.getElementById('pt-now'),
        fill: body => nowSheet(body, {
            scene: nowOf,
            you: deps.context().name1,
            others: othersHere(),
            busy: () => lookRun.busy && lookRun.now,
            look: () => void look({ memory: false, now: true }),
            stop: stopLook,
            save: scene => void saveNow(scene).then(syncPlay),
            clear: () => void saveNow(null).then(() => { nowOpen?.refresh(); syncPlay(); }),
            age: () => {
                const now = nowOf();
                return { messages: now ? nowAge(now) : 0, fresh: !!now && isFresh(now), told: playOptions('now').tell };
            },
            shows: () => playOptions('now'),
            when: () => whenWords('now'),
            pickWhen: () => pickWhen('now', openNow),
        }),
    });
    showSheet(nowOpen);
}

/* -- The strip and the line above the message box -- */

/** What waits that was put aside with ✕, by chat: it does not come back until something newer is found. */
const aside = new Map<string, string>();

/** Shows what the open chat has to show, and takes the rest away. */
export function syncPlay() {
    const context = deps.context();
    const chat = deps.active() ? context.getCurrentChatId() : undefined;
    const now = chat && playOffered('now') && playOptions('now').line !== 'none' ? nowOf() : null;
    showNow(now ? nowLines(now, playOptions('now').line === 'both') : null, openNow);
    const waiting = chat && playOffered('memory') ? memoryOf().waiting : [];
    const newest = waiting[waiting.length - 1]?.id ?? '';
    if (!chat || !waiting.length || aside.get(chat) === newest) return showNote(null);
    const done = (work: Promise<void>) => void work.then(() => refresh());
    showNote({
        icon: 'brain',
        text: waiting.length === 1 ? t('1 new memory') : t('{count} new memories', { count: waiting.length }),
        actions: [
            { label: waiting.length === 1 ? 'Show it' : 'Show them', onClick: openMemory },
            { label: 'Keep', main: true, onClick: () => done(keepWaiting()) },
        ],
        onClose: () => {
            aside.set(chat, newest);
            syncPlay();
        },
    });
}

/** Draws again what shows the chat's memory or how things stand. Set by src/core/play.ts. */
let refresh: () => void = () => syncPlay();
export function onPlayRefresh(callback: () => void) {
    refresh = callback;
}

/** The Right now sheet follows a look that starts or ends, but never takes a field you are writing in. */
export function refreshNowSheet() {
    if (nowOpen && currentSheet() === nowOpen && !(document.activeElement instanceof HTMLInputElement && nowOpen.body.contains(document.activeElement))) nowOpen.refresh();
}

export function openMemory() {
    showStoryTab('memory');
    openPage('pt-story');
}

/** Takes both off the chat (Pocket Tavern turning off). */
export function clearPlay() {
    showNow(null, () => {});
    showNote(null);
    nowOpen = null;
}

/* -- What happens next -- */

/** Your words join what is already in the message box. */
function toBox(words: string) {
    const field = document.querySelector(MESSAGE_BOX);
    if (!field || !words) return;
    changeBox(field.value.trim() ? `${field.value.trimEnd()}\n${words}` : words);
    if (playOptions('next').choice === 'send') document.querySelector(SEND_BUTTON)?.click();
}

export function openNext(anchor: HTMLElement | null) {
    let sheet: MenuSheet | null = null;
    const redraw = () => { if (sheet && currentSheet() === sheet) sheet.refresh(); };
    const think = () => {
        void thinkOfIdeas().then(redraw);
        redraw();
    };
    sheet = new MenuSheet({
        title: t('What happens next'),
        anchor,
        fill: body => nextSheet(body, {
            ideas: ideasHere,
            busy: () => nextRun.busy,
            count: playOptions('next').count,
            think,
            stop: () => { stopThinking(); redraw(); },
            choose: (idea: Idea) => {
                closeSheet(true);
                toBox(idea.words || idea.what || idea.title);
            },
            push: wish => {
                closeSheet(true);
                void push(wish);
            },
            write: wish => {
                void writeWish(wish).then(words => {
                    if (words) {
                        wishDone();
                        if (sheet && currentSheet() === sheet) closeSheet(true);
                        toBox(words);
                    } else redraw();
                });
                redraw();
            },
            pushes: PUSHES,
            redraw,
        }),
    });
    showSheet(sheet);
    if (playOptions('next').auto && !ideasHere() && !nextRun.busy) think();
}

/** The next reply does this. What you were writing waits in the message box. */
async function push(wish: string) {
    const context = deps.context();
    if (context.onlineStatus === 'no_connection') return void globalThis.toastr?.warning(t('Connect to an AI first.'));
    const field = document.querySelector(MESSAGE_BOX);
    const put = (text: string) => {
        if (!field) return;
        field.value = text;
        field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    await pushStory(pushNote(context.name1, wish), {
        take: () => {
            const draft = field?.value ?? '';
            if (draft) put('');
            return draft;
        },
        put: draft => { if (field && !field.value) put(draft); },
    });
}

/* -- Texts -- */

/** Who can be written to: the character, or everyone in the group; whoever spoke last comes first. */
export function friendsHere(): Friend[] {
    const context = deps.context();
    const group = context.groupId ? context.groups.find(item => String(item.id) === String(context.groupId)) : null;
    const avatars = group ? group.members ?? [] : [context.characters[context.characterId as number]?.avatar];
    const last = [...context.chat ?? []].reverse().find(message => !message.is_user && !message.is_system)?.name;
    return avatars.map(avatar => context.characters.find(character => character.avatar === avatar))
        .filter(character => !!character)
        .map(character => ({ avatar: character.avatar, name: character.name, picture: context.getThumbnailUrl('avatar', character.avatar) }))
        .sort((a, b) => Number(b.name === last) - Number(a.name === last));
}

/** The row in the chat's ⋯. */
export function textLabel() {
    const friends = friendsHere();
    return friends.length === 1 ? t('Text {name}', { name: friends[0].name }) : t('Texts');
}

export function openTexts() {
    const [friend] = friendsHere();
    if (friend) writeTo(deps.context().getCurrentChatId() ?? '', friend.avatar);
    openPage('pt-texts');
}

/** One text's menu. */
export function openTextMenu(friend: Friend, index: number, anchor: HTMLElement, redraw: () => void) {
    const thread = threadWith(friend.avatar);
    const text = thread[index];
    if (!text) return;
    const last = !text.me && thread.slice(index).every(item => !item.me);
    const row = (title: string, icon: string, run: () => unknown) => listRow({ title, icon, end: 'none', onClick: () => {
        closeSheet(true);
        run();
    } });
    showSheet(new MenuSheet({ rawTitle: text.text, anchor, fill: body => {
        const remove = row('Delete', 'trash', () => void removeText(friend.avatar, index).then(redraw));
        remove.classList.add('pt-list-row--danger');
        body.append(
            listGroup({ rows: [row('Copy', 'copy', () => copyText(text.text)), ...(last ? [row('Another answer', 'refresh', () => writeAgain(friend.avatar))] : [])] }),
            listGroup({ rows: [remove] }),
        );
    } }));
}

/** The thread's menu. */
export function openThreadMenu(friend: Friend, anchor: HTMLElement, redraw: () => void) {
    showSheet(new MenuSheet({ rawTitle: friend.name, anchor, fill: body => {
        body.append(listGroup({ rows: [listRow({ title: 'How texts work', subtitle: 'Length, emoji, what everyone knows', icon: 'settings', end: 'none', onClick: () => {
            closeSheet(true);
            deps.openToolSettings('texts');
        } })] }));
        if (!threadWith(friend.avatar).length) return;
        const clear = listRow({ title: 'Delete all texts', icon: 'trash', end: 'none', onClick: () => {
            closeSheet(true);
            void ask(t('Delete all texts with {name}?', { name: friend.name })).then(yes => { if (yes) void clearTexts(friend.avatar).then(redraw); });
        } });
        clear.classList.add('pt-list-row--danger');
        body.append(listGroup({ rows: [clear] }));
    } }));
}

async function ask(question: string) {
    const context = deps.context();
    const answer = await context.callGenericPopup(h('div', { raw: question }), context.POPUP_TYPE.CONFIRM);
    return answer === context.POPUP_RESULT.AFFIRMATIVE || answer === true;
}

