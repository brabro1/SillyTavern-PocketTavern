// The assistant (DESIGN.md → The assistant): a talk about a lorebook, a character or a persona, where every change it proposes is a
// card to accept or refuse (assistant-cards.ts); and its first page, the way to something new and to what people have. The page is
// drawn once; what is said changes only the thread, so the field keeps your words and the keyboard. Styles in
// styles/views/assistant.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { avatar } from '../ui/avatar.ts';
import { button, iconButton } from '../ui/button.ts';
import { textField } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { tag } from '../ui/tag.ts';
import { cardView, changeCard, together } from './assistant-cards.ts';
import { nameOf } from '../features/lore/order.ts';
import type { CardActions } from './assistant-cards.ts';
import type { AppSetting } from '../features/assistant/app.ts';
import type { Topic, Turn } from '../features/assistant/topic.ts';
import type { CreateOptions } from '../features/create-options.ts';
import type { Kind } from '../features/create.ts';
import type { LoreEntry } from '../features/lore/book.ts';
import type { PageSpec } from '../shell/page.ts';

const SOURCE = 'assistant';

/** Something started and not saved yet: a new one, or one they have with changes. */
type Unfinished = { kind: Kind; name: string; isNew: boolean; picture: string; open: () => void };
type AssistantActions = CardActions & {
    /** What the page is about: which kind, its name, and what its talk is kept under. */
    about: () => { kind: Topic['kind']; name: string; key: string; onPage: boolean };
    ready: () => boolean;
    /** Reads it again: it may have changed on another page. */
    renew: () => void;
    turns: () => Turn[];
    /** Whether it is writing, how many entries it asked to read, and whether the last answer never came. */
    now: () => { busy: boolean; elsewhere: boolean; reads: number; failed: boolean };
    /** Whether there is anything in it yet, and whether a story is open to read. */
    empty: () => boolean;
    story: () => boolean;
    options: () => CreateOptions;
    setOption: (key: 'talk' | 'chat' | 'card', value: boolean) => void;
    send: (words: string, about: number[]) => boolean;
    again: () => void;
    stop: () => void;
    /** What an answer had read. */
    readings: (turn: Turn) => void;
    /** Settings that match what is typed, without the AI. */
    findSettings: (words: string) => Promise<AppSetting[]>;
    startOver: () => void;
    /** To its first page, or null when Back goes there or it is this one. */
    home: () => (() => void) | null;
    settings: () => void;
    /** Talks about the open chat and about how the AI answers; null where they are not to be. */
    others: () => { chat: (() => void) | null; replies: (() => void) | null };
    /** Something new on the guided page, one they have to ask about, and the ones that are not finished. */
    makeNew: (kind: Kind) => void;
    pick: (kind: Kind) => void;
    unfinished: () => Unfinished[];
    /** The same character or persona on the guided page. */
    byPart: () => void;
};

/** The words in the field and the entries they are about, kept while it is about the same thing. */
const view = { key: '', words: '', about: [] as number[] };
let draw: (() => void) | null = null;
export const redrawAssistant = () => draw?.();
function lookAt(key: string) {
    if (view.key === key) return;
    Object.assign(view, { key, words: '', about: [] });
    cardView.editing = null;
}
/** The page opens about these entries, or with these words in its field. */
export function askAbout(key: string, { uids = [], words = '' }: { uids?: number[]; words?: string }) {
    lookAt(key);
    view.about = uids;
    if (words) view.words = words;
}

type Starts = [string, string][];
const FROM_CHAT = 'From the open chat';
/** These need the assistant to know the app. */
const EASIER = 'Make reading easier';
const TOUR = 'What can I do here?';
/** This one needs a page it was opened from. */
const THIS_PAGE = 'Explain this page';
const INTRO: Record<Topic['kind'], string> = {
    home: 'Ask for something new, about anything you have, or how something here works.',
    chat: 'Say what bothers you in the replies, or ask why one came out like this. It writes nothing in the chat.',
    replies: 'Ask what a setting does, or say what is wrong with the replies. Nothing changes until you accept it.',
    book: 'Ask for new entries, better ones, or a tidier lorebook. Nothing changes until you accept it.',
    character: 'Ask what is weak, or say what should be different. Nothing changes until you accept it.',
    persona: 'Ask what is weak, or say what should be different. Nothing changes until you accept it.',
};
const ASK: Record<Topic['kind'], string> = { home: 'Ask, or say what you want', chat: 'Ask about this chat', replies: 'Ask about the AI', book: 'Ask about this lorebook', character: 'Ask about this character', persona: 'Ask about this persona' };
const STARTS: Record<Topic['kind'], Starts> = {
    home: [
        ['Give me ideas', 'Give me five short ideas for characters that do not sound like the ones I have.'],
        [EASIER, 'Reading long chats is tiring for me. Look at the settings for how messages look, and propose the two or three changes that would help most.'],
        [TOUR, 'What can I do here that I may not know about? Look at the guide, tell me the five most useful things in one line each, and show me the first one.'],
        [FROM_CHAT, 'Read the story in the chat. Who or what in it is worth making into a character or a lorebook? Propose the best one.'],
    ],
    chat: [
        ['It speaks for me', 'The AI writes what I say, do or feel. Find out what makes it do that here, and propose how to stop it.'],
        ['Too long', 'The replies are too long for me. Find out why, and propose how to make them shorter.'],
        ['It repeats itself', 'The replies use the same words, moves or endings again and again. Show me which, and propose how to break it.'],
        ['Out of character', 'Compare the latest replies with who the character is. Where does it not fit, and what would bring them back?'],
        ['Why that last reply?', 'Look at the last reply. What in the character, the note, the chat or the settings made it come out like this?'],
    ],
    replies: [
        [THIS_PAGE, 'Explain this page to me: what the settings that matter most do, how they are set now, and which I can leave alone.'],
        ['Does it look right?', 'Look at how the AI is set up now. Does anything look wrong or odd for roleplay? Say so if it is fine.'],
        ['Too short', 'The replies are too short or get cut off. Find the likely cause and propose the change.'],
        ['More surprising', 'The replies are flat and predictable. Propose the change that would make them livelier without losing sense.'],
        ['It forgets things', 'The AI forgets what happened earlier. How much of the chat does it get now, and what would help?'],
    ],
    book: [
        ['What is missing', 'Look at the whole lorebook. What is missing that a story in it would need? Propose the three most useful new entries.'],
        ['What does not fit together', 'Read the entries and tell me which ones contradict each other or say the same thing twice, and propose how to fix them.'],
        ['Better keywords', 'Go through the keywords. Propose better ones where they are missing, too common, or not what people would really type.'],
        ['Make long ones shorter', 'Find the entries that say too much for what they give, and propose shorter texts that keep every fact.'],
        ['Put them in folders', 'Propose a folder for every entry, with a few clear folder names.'],
    ],
    character: [
        ['What is weak', 'Read everything. Tell me the three things that hold this character back the most, and propose how to fix them.'],
        ['More personality', 'Make the personality stronger: what they do in situations, what they hide, where their limits are, and how they talk. Keep who they are.'],
        ['Better first message', 'Propose a better first message: in the middle of a scene, with something to answer at the end.'],
        ['Another opening', 'Propose another opening in a very different scene.'],
        ['Shorter, same facts', 'Propose shorter texts for the parts the AI reads with every message, and keep every fact.'],
    ],
    persona: [
        ['What is weak', 'Read it. What would the other characters want to know that is missing, and what is too much? Propose a better text.'],
        ['Shorter, same facts', 'Propose a shorter text that keeps every fact.'],
        ['More to notice', 'Propose two or three things about me that others would notice and talk about, and work them in.'],
    ],
};
const EMPTY_BOOK: Starts = [
    ['Start with an overview', 'Write one entry that is always used: an overview of this world in a few sentences. Ask me first what kind of world it is, if you cannot tell.'],
    [FROM_CHAT, 'Read the story in the chat and propose entries for the places, people and things in it that will matter again.'],
];
const startsFor = (kind: Topic['kind'], actions: AssistantActions) => (kind === 'book' && actions.empty() ? EMPTY_BOOK : STARTS[kind]).filter(([label]) => (label !== FROM_CHAT || actions.story()) && ((label !== EASIER && label !== TOUR) || actions.options().app) && (label !== THIS_PAGE || actions.about().onPage));

const KINDS: [Kind, string, string][] = [['character', 'Character', 'user'], ['persona', 'Persona', 'smile'], ['lore', 'Lorebook', 'book']];

/** The ways on from here that need no words: over the talk, whatever was said. */
function ways(kind: Topic['kind'], actions: AssistantActions): Node[] {
    if (kind === 'book' || kind === 'chat' || kind === 'replies') return [];
    if (kind !== 'home') return [listGroup({ rows: [listRow({ title: 'Go through it part by part', subtitle: 'Every text with its versions, and the picture', icon: 'list', onClick: actions.byPart })] })];
    const waiting = actions.unfinished();
    const { chat, replies } = actions.others();
    return [
        h('section', { class: 'pt-list-section' }, [
            h('div', { class: 'pt-list-header', text: 'Make something new' }),
            h('div', { class: 'pt-assist-kinds' }, KINDS.map(([one, title, icon]) => h('button', { type: 'button', class: 'pt-assist-kind pt-focus pt-press', onclick: () => actions.makeNew(one) }, [svgIcon(icon, 'pt-assist-kind-icon'), h('span', { text: title })]))),
        ]),
        listGroup({ header: 'Work on one you have', rows: KINDS.map(([one, title, icon]) => listRow({ title, icon, onClick: () => actions.pick(one) })) }),
        ...(chat || replies ? [listGroup({ header: 'Better replies', rows: [
            chat ? listRow({ title: 'This chat', subtitle: 'Why the AI plays it like this, and what would help', icon: 'chat', onClick: chat }) : null,
            replies ? listRow({ title: 'How the AI answers', subtitle: 'The preset and the settings behind it', icon: 'sliders', onClick: replies }) : null,
        ].filter(Boolean) })] : []),
        ...(waiting.length ? [listGroup({ header: 'Not finished', rows: waiting.map(one => listRow({
            rawTitle: one.name || t('Untitled'),
            subtitle: one.isNew ? KINDS.find(([other]) => other === one.kind)![1] : 'Changes not saved',
            ...(one.picture ? { start: avatar({ name: one.name, src: one.picture }) } : { icon: KINDS.find(([other]) => other === one.kind)![2] }),
            onClick: one.open,
        })) })] : []),
    ];
}

/** Bold and lists of an answer, as text nodes: nothing it writes becomes markup. */
function wordsOf(text: string) {
    return text.split(/\n{2,}/).filter(Boolean).map(block => h('p', { class: 'pt-assist-words', dir: 'auto' }, block.split('\n').flatMap((line, i) => {
        const clean = line.replace(/^#{1,6}\s+/, '').replace(/^\s*[-*]\s+/, '• ');
        const parts = clean.split(/\*\*([^*]+)\*\*/).map((part, at) => (at % 2 ? h('strong', { raw: part }) : document.createTextNode(part)));
        return i ? [h('br'), ...parts] : parts;
    })));
}

export function assistantPage(actions: AssistantActions): PageSpec {
    return {
        title: 'Assistant',
        icon: 'bot',
        render: body => {
            draw = null;
            if (!actions.ready()) return;
            const about = actions.about();
            const home = actions.home();
            lookAt(about.key);
            actions.renew();
            const list = h('div', { class: 'pt-assist-list', role: 'log', 'aria-live': 'polite' });
            const bar = h('div', { class: 'pt-assist-bar' });
            const toEnd = () => { body.scrollTop = body.scrollHeight; };

            const says = (words: string) => {
                const sent = actions.send(words, view.about);
                // Whatever is above the talk, what was just said and its answer are looked at.
                if (sent) toEnd();
                return sent;
            };
            const start = () => h('div', { class: 'pt-assist-start' }, [
                svgIcon('bot', 'pt-assist-big'),
                h('p', { class: 'pt-story-state', text: INTRO[about.kind] }),
                h('div', { class: 'pt-assist-starts' }, startsFor(about.kind, actions).map(([label, words]) => button({ label, onClick: () => {
                    if (label === FROM_CHAT) actions.setOption('chat', true);
                    says(t(words));
                } }))),
                h('p', { class: 'pt-choice-note', text: 'It asks your AI only when you send it something.' }),
            ]);

            const drawList = () => {
                const turns = actions.turns();
                const { busy, reads, failed } = actions.now();
                const rows: Node[] = [...ways(about.kind, actions), ...(turns.length ? [] : [start()])];
                turns.forEach((turn, i) => {
                    if (turn.you) {
                        const those = (turn.about ?? []).map(uid => nameOf(actions.entry(uid) ?? { comment: '', key: [] } as unknown as LoreEntry)).filter(Boolean).join(', ');
                        rows.push(h('div', { class: 'pt-assist-me' }, [
                            those ? h('span', { class: 'pt-assist-about', dir: 'auto', raw: those }) : null,
                            h('div', { class: 'pt-text pt-text--me', dir: 'auto', raw: turn.text }),
                        ]));
                        return;
                    }
                    const last = i === turns.length - 1 && !busy;
                    const open = together(turn);
                    rows.push(h('div', { class: 'pt-assist-turn' }, [
                        ...wordsOf(turn.text),
                        ...(turn.changes ?? []).map(change => changeCard(change, actions, redraw)),
                        open.length > 1 ? h('div', { class: 'pt-assist-all' }, [
                            button({ label: t('Accept all {count}', { count: open.length }), kind: 'primary', icon: 'check', onClick: () => actions.take(open) }),
                            button({ label: 'Refuse all', kind: 'quiet', onClick: () => {
                                for (const change of open) change.state = 'refused';
                                actions.keep();
                                redraw();
                            } }),
                        ]) : null,
                        turn.cut || turn.broken ? h('div', { class: 'pt-assist-mend' }, [
                            h('p', { class: 'pt-assist-note pt-lore-warn', text: turn.cut ? 'The answer stopped too early.' : 'A part of the answer could not be read.' }),
                            last ? button({ label: turn.cut ? 'Go on' : 'Ask for it again', onClick: () => says(t(turn.cut ? 'Your answer stopped too early. Write only the changes that are still missing.' : 'Some of your changes were not written as told. Write only those again, each in its own block.')) }) : null,
                        ]) : null,
                        !turn.reading && !last ? null : h('div', { class: 'pt-assist-foot' }, [
                            turn.reading ? h('button', { type: 'button', class: 'pt-assist-read pt-focus', onclick: () => actions.readings(turn) }, [t('Read {count} of {all} entries', { count: turn.reading.whole.length, all: turn.reading.whole.length + turn.reading.listed.length + turn.reading.left })]) : null,
                            last ? iconButton({ icon: 'refresh', label: 'Answer again', onClick: actions.again }) : null,
                        ]),
                    ]));
                });
                if (busy) {
                    rows.push(h('div', { class: 'pt-assist-wait', role: 'status' }, [
                        h('div', { class: 'pt-text pt-text--typing', 'aria-hidden': 'true' }, [h('span'), h('span'), h('span')]),
                        h('span', { class: 'pt-assist-note', text: reads ? (about.kind !== 'book' ? t('Looking it up') : t('Reading {count} more entries', { count: reads })) : 'Writing' }),
                    ]));
                } else if (failed || (turns.at(-1)?.you)) {
                    rows.push(h('div', { class: 'pt-assist-mend' }, [
                        failed ? h('p', { class: 'pt-assist-note pt-lore-warn', text: 'No answer came. Check the connection and try again.' }) : null,
                        button({ label: 'Try again', icon: 'refresh', onClick: actions.again }),
                    ]));
                }
                list.replaceChildren(...rows);
            };

            const hits = h('div', { class: 'pt-assist-hits', hidden: true });
            let timer = 0;
            /** Settings by the words in the field, over it: finding one takes no AI. */
            const look = () => {
                if (about.kind !== 'home' && about.kind !== 'replies') return;
                clearTimeout(timer);
                timer = window.setTimeout(safe(SOURCE, async () => {
                    const words = view.words;
                    const found = words.trim() ? await actions.findSettings(words) : [];
                    if (words !== view.words || !hits.isConnected) return;
                    hits.replaceChildren(...(found.length ? [listGroup({ rows: found.map(one => listRow({ rawTitle: one.label, rawSubtitle: one.path, icon: 'settings', onClick: () => {
                        view.words = '';
                        one.show();
                    } })) })] : []));
                    hits.hidden = !found.length;
                }), 200);
            };
            const field = textField({ value: view.words, multiline: true, placeholder: ASK[about.kind], onInput: value => { view.words = value; look(); } }) as HTMLTextAreaElement;
            field.rows = 1;
            field.setAttribute('aria-label', t(ASK[about.kind]));
            const submit = () => {
                if (!says(view.words)) return;
                view.words = '';
                look();
                field.value = '';
                field.style.removeProperty('height');
            };
            field.addEventListener('keydown', event => {
                // On a phone Enter is a new line, as in a long message.
                if (event.key !== 'Enter' || event.isComposing || event.shiftKey || document.documentElement.classList.contains('pt-phone')) return;
                event.preventDefault();
                submit();
            });
            const chips = h('div', { class: 'pt-assist-chips' });
            const act = h('div', { class: 'pt-assist-send' });
            const drawBar = () => {
                const options = actions.options();
                const flip = (key: 'talk' | 'chat' | 'card') => () => {
                    actions.setOption(key, !actions.options()[key]);
                    drawBar();
                };
                const those = view.about.filter(uid => actions.entry(uid));
                chips.replaceChildren(
                    ...(those.length > 3
                        ? [tag({ rawLabel: t('{count} entries', { count: those.length }), onRemove: () => { view.about = []; drawBar(); } })]
                        : those.map(uid => tag({ rawLabel: nameOf(actions.entry(uid)!) || t('No name'), onRemove: () => { view.about = view.about.filter(one => one !== uid); drawBar(); } }))),
                    tag({ label: 'Only talk', selected: options.talk, onClick: flip('talk') }),
                    ...(actions.story() && about.kind !== 'chat' ? [tag({ label: 'Read the chat', selected: options.chat, onClick: flip('chat') }), ...(about.kind === 'character' || about.kind === 'replies' ? [] : [tag({ label: 'Read the character', selected: options.card, onClick: flip('card') })])] : []),
                );
                const { busy, elsewhere } = actions.now();
                const send = busy || elsewhere ? iconButton({ icon: 'stop', label: 'Stop', onClick: actions.stop }) : iconButton({ icon: 'send', label: 'Send', onClick: submit });
                // The keyboard stays up between one question and the next.
                send.addEventListener('mousedown', event => event.preventDefault());
                act.replaceChildren(send);
            };
            const redraw = () => {
                if (!body.isConnected) return;
                const atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 160;
                const waited = !!list.lastElementChild?.classList.contains('pt-assist-wait');
                const top = body.scrollTop;
                drawList();
                drawBar();
                // A new answer shows from its start: its words first, then the changes.
                const latest = list.lastElementChild as HTMLElement | null;
                if (atEnd && waited && latest?.classList.contains('pt-assist-turn')) latest.scrollIntoView({ block: 'start' });
                else if (atEnd && (actions.now().busy || latest?.classList.contains('pt-assist-mend'))) toEnd();
                else body.scrollTop = top;
            };
            bar.append(hits, chips, h('div', { class: 'pt-assist-write' }, [field, act]));
            // The first page has no name to show and starts with a heading: the buttons share its line.
            body.append(h('div', { class: `pt-assist-top${about.kind === 'home' ? ' pt-assist-top--first' : ''}` }, [
                h('span', { class: 'pt-assist-book' }, [h('bdi', { raw: about.name })]),
                home ? iconButton({ icon: 'home', label: 'First page', onClick: home }) : null,
                iconButton({ icon: 'square-pen', label: 'Start over', onClick: actions.startOver }),
                iconButton({ icon: 'settings', label: 'Assistant settings', onClick: actions.settings }),
            ]), list, bar);
            drawList();
            drawBar();
            if (actions.turns().length) requestAnimationFrame(safe(SOURCE, toEnd));
            draw = redraw;
        },
    };
}
