// Texts (DESIGN.md → Playing along): messages with a character on the phone. The page is drawn once; what is written changes only
// the thread, so the field keeps your words and the keyboard. Every action comes from the shell. Styles in styles/views/play.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { avatar } from '../ui/avatar.ts';
import { iconButton } from '../ui/button.ts';
import { button } from '../ui/button.ts';
import { emptyState } from '../ui/feedback.ts';
import { textField } from '../ui/field.ts';
import { tag } from '../ui/tag.ts';
import type { PageSpec } from '../shell/page.ts';
import type { Text } from '../features/play-prompts.ts';

export type Friend = { avatar: string; name: string; picture: string };
export type TextsActions = {
    chat: () => string;
    /** Who can be written to. */
    friends: () => Friend[];
    thread: (avatar: string) => Text[];
    typing: () => string;
    /** How many messages of the story they know. */
    knows: () => number;
    send: (avatar: string, words: string) => Promise<boolean>;
    first: (avatar: string) => void;
    /** The menu of one text. */
    menu: (friend: Friend, index: number, anchor: HTMLElement) => void;
    /** The menu of the whole thread. */
    more: (friend: Friend, anchor: HTMLElement) => void;
};

/** Who is written to, and the words in the field, kept while the chat is open. */
const view = { chat: '', who: '', words: '' };
let draw: (() => void) | null = null;

/** Something was written, or someone started or stopped typing. */
export const redrawTexts = () => draw?.();

/** Another day, or an hour of silence, gets the time above it. */
const GAP = 60 * 60 * 1000;
function timeOf(at: number) {
    const date = new Date(at);
    const today = new Date().toDateString() === date.toDateString();
    return date.toLocaleString(document.documentElement.lang || undefined, today ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function textsPage(actions: TextsActions): PageSpec {
    return {
        title: 'Texts',
        icon: 'texting',
        render: body => {
            draw = null;
            const chat = actions.chat();
            const friends = chat ? actions.friends() : [];
            if (!friends.length) {
                body.append(emptyState({ icon: 'texting', text: 'Open a chat to write to its character.' }));
                return;
            }
            if (view.chat !== chat) Object.assign(view, { chat, who: '', words: '' });
            if (!friends.some(friend => friend.avatar === view.who)) view.who = friends[0].avatar;
            const friend = () => friends.find(item => item.avatar === view.who)!;

            const top = h('div', { class: 'pt-texts-top' });
            const list = h('div', { class: 'pt-texts-list', role: 'log', 'aria-live': 'polite' });
            const toEnd = () => { body.scrollTop = body.scrollHeight; };

            const drawTop = () => {
                const now = friend();
                const more = iconButton({ icon: 'ellipsis', label: 'More actions', onClick: () => actions.more(now, more) });
                top.replaceChildren(
                    ...(friends.length > 1 ? [h('div', { class: 'pt-next-chips', role: 'group', 'aria-label': 'Who to write to' }, friends.map(item => tag({ rawLabel: item.name, selected: item.avatar === view.who, onClick: () => {
                        view.who = item.avatar;
                        drawTop();
                        drawList();
                        requestAnimationFrame(safe('texts', toEnd));
                    } })))] : []),
                    h('div', { class: 'pt-texts-who' }, [
                        avatar({ name: now.name, src: now.picture, size: 56 }),
                        h('span', { class: 'pt-list-row-text' }, [
                            h('span', { class: 'pt-list-row-title', dir: 'auto', raw: now.name }),
                            h('span', { class: 'pt-list-row-subtitle', raw: actions.knows() ? t('Knows your story up to message {n}', { n: actions.knows() }) : t('Your story has not started yet') }),
                        ]),
                        more,
                    ]),
                );
            };

            const drawList = () => {
                const now = friend();
                const thread = actions.thread(now.avatar);
                const writing = actions.typing() === now.avatar;
                const rows: Node[] = [];
                thread.forEach((text, i) => {
                    const before = thread[i - 1];
                    if (!before || text.at - before.at > GAP) rows.push(h('div', { class: 'pt-texts-time', raw: timeOf(text.at) }));
                    const last = thread[i + 1]?.me !== text.me;
                    const bubble: HTMLElement = h('button', { type: 'button', class: `pt-text${text.me ? ' pt-text--me' : ''}${last ? ' pt-text--last' : ''} pt-focus`, dir: 'auto', raw: text.text, onclick: () => actions.menu(now, i, bubble) });
                    rows.push(bubble);
                });
                if (writing) rows.push(h('div', { class: 'pt-text pt-text--typing', role: 'status', 'aria-label': t('{name} is typing…', { name: now.name }) }, [h('span'), h('span'), h('span')]));
                else if (!thread.length) {
                    rows.push(h('div', { class: 'pt-texts-empty' }, [
                        h('p', { class: 'pt-story-state', raw: t('Write to {name} outside the scene. They know your story, and in the story they know what you wrote here.', { name: now.name }) }),
                        button({ label: 'Let them write first', icon: 'texting', onClick: () => actions.first(now.avatar) }),
                    ]));
                } else if (thread[thread.length - 1].me) rows.push(h('div', { class: 'pt-texts-empty' }, [button({ label: 'Wait for an answer', onClick: () => actions.first(now.avatar) })]));
                list.replaceChildren(...rows);
            };

            const field = textField({ value: view.words, placeholder: 'Message', onInput: value => { view.words = value; }, onEnter: () => submit() });
            field.setAttribute('aria-label', t('Message'));
            const submit = async () => {
                const words = view.words;
                if (!words.trim() || !await actions.send(view.who, words)) return;
                view.words = '';
                field.value = '';
            };
            const bar = h('div', { class: 'pt-texts-bar' }, [field, iconButton({ icon: 'send', label: 'Send', onClick: () => void submit() })]);
            // The keyboard stays up between one text and the next.
            bar.lastElementChild!.addEventListener('mousedown', event => event.preventDefault());
            drawTop();
            drawList();
            body.append(top, list, bar);
            requestAnimationFrame(safe('texts', toEnd));
            draw = () => {
                if (!body.isConnected || actions.chat() !== view.chat) return;
                const atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 120;
                drawTop();
                drawList();
                if (atEnd) toEnd();
            };
        },
    };
}

/** Opens on this one the next time the page is drawn. */
export function writeTo(chat: string, avatarId: string) {
    if (view.chat !== chat) Object.assign(view, { chat, words: '' });
    view.who = avatarId;
}
