// The lorebook assistant (DESIGN.md → Lorebooks → The assistant): a talk about the open lorebook, where every change it proposes is
// a card to accept or refuse. The page is drawn once; what is said changes only the thread, so the field keeps your words and the
// keyboard. Styles in styles/views/lore-assistant.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { button, iconButton } from '../ui/button.ts';
import { formField, textField } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';
import { tag } from '../ui/tag.ts';
import { listOf } from '../features/lore/assistant-answer.ts';
import { changedFields } from '../features/lore/assistant.ts';
import { folderOf } from '../features/lore/book.ts';
import { COLUMNS, valuesOf } from '../features/lore/fields.ts';
import { nameOf } from '../features/lore/order.ts';
import type { Change, Turn } from '../features/lore/assistant.ts';
import type { LoreEntry } from '../features/lore/book.ts';
import type { LoreOptions } from '../features/lore/options.ts';
import type { DiffPiece } from '../features/word-diff.ts';
import type { PageSpec } from '../shell/page.ts';

const SOURCE = 'lore-assistant';

export type AssistantActions = {
    book: () => string;
    ready: () => boolean;
    turns: () => Turn[];
    /** Whether it is writing, how many entries it asked to read, and whether the last answer never came. */
    now: () => { busy: boolean; elsewhere: boolean; reads: number; failed: boolean };
    entry: (uid: number | undefined) => LoreEntry | null;
    /** How many entries there are, and whether a story is open to read. */
    count: () => number;
    story: () => boolean;
    options: () => LoreOptions;
    setOption: <K extends keyof LoreOptions>(key: K, value: LoreOptions[K]) => void;
    send: (words: string, about: number[]) => boolean;
    again: () => void;
    stop: () => void;
    take: (changes: Change[]) => void;
    back: (change: Change) => void;
    /** Writes down what was refused or edited. */
    keep: () => void;
    openEntry: (uid: number) => void;
    diff: (before: string, after: string) => DiffPiece[];
    /** What an answer had read. */
    readings: (turn: Turn) => void;
    startOver: () => void;
    settings: () => void;
};

/** The words in the field and the entries they are about, kept while the lorebook is open. */
const view = { book: '', words: '', about: [] as number[], editing: null as Change | null, open: new WeakSet<Change>() };
let draw: (() => void) | null = null;
export const redrawAssistant = () => draw?.();
/** The page opens about these entries. */
export function askAbout(book: string, uids: number[]) {
    if (view.book !== book) Object.assign(view, { book, words: '', editing: null });
    view.about = uids;
}

const STARTS: [string, string][] = [
    ['What is missing', 'Look at the whole lorebook. What is missing that a story in it would need? Propose the three most useful new entries.'],
    ['What does not fit together', 'Read the entries and tell me which ones contradict each other or say the same thing twice, and propose how to fix them.'],
    ['Better keywords', 'Go through the keywords. Propose better ones where they are missing, too common, or not what people would really type.'],
    ['Make long ones shorter', 'Find the entries that say too much for what they give, and propose shorter texts that keep every fact.'],
    ['Put them in folders', 'Propose a folder for every entry, with a few clear folder names.'],
];
const FIRST_STARTS: [string, string][] = [
    ['Start with an overview', 'Write one entry that is always used: an overview of this world in a few sentences. Ask me first what kind of world it is, if you cannot tell.'],
    ['From the open chat', 'Read the story in the chat and propose entries for the places, people and things in it that will matter again.'],
];

const OPS: Record<Change['op'], [string, string]> = { new: ['New entry', 'plus'], change: ['Change', 'pencil'], delete: ['Delete', 'trash'] };

/** Bold and lists of an answer, as text nodes: nothing it writes becomes markup. */
function wordsOf(text: string) {
    return text.split(/\n{2,}/).filter(Boolean).map(block => h('p', { class: 'pt-assist-words', dir: 'auto' }, block.split('\n').flatMap((line, i) => {
        const clean = line.replace(/^#{1,6}\s+/, '').replace(/^\s*[-*]\s+/, '• ');
        const parts = clean.split(/\*\*([^*]+)\*\*/).map((part, at) => (at % 2 ? h('strong', { raw: part }) : document.createTextNode(part)));
        return i ? [h('br'), ...parts] : parts;
    })));
}

const pieces = (list: DiffPiece[]) => list.map(piece => (piece.kind === 'same' ? h('span', { raw: piece.text }) : h(piece.kind === 'out' ? 'del' : 'ins', { raw: piece.text })));

/** What a change says, field by field: the old crossed out, the new marked. */
function whatChanges(change: Change, actions: AssistantActions) {
    const now = actions.entry(change.uid);
    const was = { ...(now ?? {}), ...(change.state === 'taken' ? change.before : {}) } as LoreEntry;
    const isNew = change.op === 'new';
    const line = (label: string, before: string, after: string) => h('p', { class: 'pt-assist-field', dir: 'auto' }, [
        h('span', { class: 'pt-assist-label', text: label }), before ? h('del', { raw: before }) : null, before && after ? ' ' : null, h(isNew ? 'span' : 'ins', { raw: after }),
    ]);
    const lines: (Node | null)[] = [];
    if (change.op === 'delete') return [h('p', { class: 'pt-assist-text', dir: 'auto', raw: (now ?? change.before)?.content?.trim() ?? '' })];
    if (!isNew && change.title !== undefined && change.title !== was.comment) lines.push(line('Name', was.comment ?? '', change.title));
    const keys = (label: string, before: string[] = [], after?: string[]) => {
        if (!after || (!isNew && before.join() === after.join())) return;
        const gone = before.filter(key => !after.includes(key));
        lines.push(h('p', { class: 'pt-assist-field', dir: 'auto' }, [
            h('span', { class: 'pt-assist-label', text: label }),
            ...[...after.map(key => h(isNew || before.includes(key) ? 'span' : 'ins', { raw: key })), ...gone.map(key => h('del', { raw: key }))].flatMap((node, i) => (i ? [', ', node] : [node])),
        ]));
    };
    keys('Keywords', was.key, change.keys);
    keys('Second keywords', was.keysecondary, change.second);
    const folder = was.uid === undefined ? '' : folderOf(was);
    if (change.folder !== undefined && change.folder !== folder) lines.push(line('Folder', folder, change.folder || t('None')));
    for (const [key, value] of Object.entries(change.set)) {
        const column = COLUMNS.find(one => one.key === key);
        const shown = (one: unknown) => (key === 'on' ? t(one ? 'Yes' : 'No') : column?.options ? t(column.options.find(([id]) => id === one)?.[1] ?? '') : String(one ?? ''));
        const before = isNew || !now ? undefined : valuesOf(was)[key as keyof typeof change.set];
        if (before !== value) lines.push(line(key === 'on' ? 'On' : column?.label ?? key, before === undefined ? '' : shown(before), shown(value)));
    }
    if (change.content !== undefined && (isNew || change.content !== was.content)) lines.push(h('p', { class: 'pt-assist-text', dir: 'auto' }, isNew ? [change.content] : pieces(actions.diff(was.content ?? '', change.content))));
    return lines;
}

function editForm(change: Change, actions: AssistantActions, redraw: () => void) {
    const next = { title: change.title, keys: change.keys?.join(', '), content: change.content };
    return h('div', { class: 'pt-assist-edit' }, [
        next.title !== undefined ? formField({ label: 'Name', control: textField({ value: next.title, onInput: value => { next.title = value; } }) }) : null,
        next.keys !== undefined ? formField({ label: 'Keywords', control: textField({ value: next.keys, onInput: value => { next.keys = value; } }) }) : null,
        next.content !== undefined ? formField({ label: 'What the AI reads', control: textField({ value: next.content, multiline: true, onInput: value => { next.content = value; } }) }) : null,
        h('div', { class: 'pt-assist-acts' }, [
            button({ label: 'Done', kind: 'primary', onClick: () => {
                if (next.title?.trim()) change.title = next.title.trim();
                if (next.keys !== undefined) change.keys = listOf(next.keys);
                if (next.content?.trim()) change.content = next.content;
                if (change.op === 'new') change.name = change.title!;
                view.editing = null;
                actions.keep();
                redraw();
            } }),
            button({ label: 'Cancel', kind: 'quiet', onClick: () => {
                view.editing = null;
                redraw();
            } }),
        ]),
    ]);
}

function card(change: Change, actions: AssistantActions, redraw: () => void) {
    const [label, icon] = OPS[change.op];
    const editing = view.editing === change;
    const body = h('div', { class: 'pt-assist-body' }, editing ? [editForm(change, actions, redraw)] : whatChanges(change, actions));
    const uid = change.op === 'new' ? change.made : change.uid;
    const note = (text: string, warn = false) => h('p', { class: `pt-assist-note${warn ? ' pt-lore-warn' : ''}`, text });
    const entry = change.op === 'new' ? null : actions.entry(change.uid);
    const lost = !change.why && change.op !== 'new' && change.state === 'open' && !entry;
    const done = !change.why && change.op === 'change' && change.state === 'open' && !!entry && !Object.keys(changedFields(change, entry)).length;
    const refuse = (state: Change['state']) => {
        change.state = state;
        actions.keep();
        redraw();
    };
    const acts = editing || lost || done ? [] : change.why ? [] : change.state === 'open' || change.state === 'back' ? [
        button({ label: change.op === 'delete' ? 'Delete entry' : 'Accept', kind: change.op === 'delete' ? 'danger' : 'secondary', icon: change.op === 'delete' ? 'trash' : 'check', onClick: () => actions.take([change]) }),
        change.state === 'open' ? button({ label: 'No', kind: 'quiet', onClick: () => refuse('refused') }) : null,
        change.op === 'delete' ? null : button({ label: 'Edit', kind: 'quiet', onClick: () => {
            view.editing = change;
            redraw();
        } }),
    ] : change.state === 'taken' ? [
        button({ label: 'Undo', kind: 'quiet', icon: 'undo', onClick: () => actions.back(change) }),
        change.op !== 'delete' && actions.entry(uid) ? button({ label: 'Open it', kind: 'quiet', onClick: () => actions.openEntry(uid!) }) : null,
    ] : [button({ label: 'Decide again', kind: 'quiet', onClick: () => refuse('open') })];
    const node = h('article', { class: 'pt-assist-card', 'data-state': change.why || lost ? 'wrong' : change.state }, [
        h('div', { class: 'pt-assist-head' }, [
            svgIcon(change.state === 'taken' ? 'check' : icon, 'pt-assist-icon'),
            h('span', { class: 'pt-assist-name' }, [h('bdi', { raw: change.name })]),
            h('span', { class: 'pt-assist-state', text: change.state === 'taken' ? 'Accepted' : change.state === 'refused' ? 'Refused' : change.state === 'back' ? 'Undone' : label }),
        ]),
        change.state === 'refused' ? null : body,
        change.why ? note(change.why, true) : lost ? note('This entry is no longer there.', true) : done ? note('The entry says this already.') : change.state !== 'open' ? null
            : change.op === 'change' && change.heavy ? note('This takes away much of the text.', true) : change.twin ? note('There is an entry with this name already.', true) : null,
        acts.length ? h('div', { class: 'pt-assist-acts' }, acts) : null,
    ]);
    // A long text is folded; one press shows it whole.
    if (!editing && !view.open.has(change)) {
        requestAnimationFrame(safe(SOURCE, () => {
            if (!body.isConnected || body.scrollHeight <= body.clientHeight + 24) return;
            body.classList.add('pt-assist-body--cut');
            body.after(button({ label: 'Show all', kind: 'quiet', onClick: () => {
                view.open.add(change);
                redraw();
            } }));
        }));
    } else body.classList.add('pt-assist-body--whole');
    return node;
}

/** The changes that can be accepted together: not those that take much away, nor one being edited. */
export const together = (turn: Turn) => (turn.changes ?? []).filter(change => change.state === 'open' && !change.why && !change.heavy && !change.twin && view.editing !== change);

export function loreAssistantPage(actions: AssistantActions): PageSpec {
    return {
        title: 'Assistant',
        icon: 'bot',
        render: body => {
            draw = null;
            if (!actions.ready()) return;
            if (view.book !== actions.book()) Object.assign(view, { book: actions.book(), words: '', about: [], editing: null });
            const list = h('div', { class: 'pt-assist-list', role: 'log', 'aria-live': 'polite' });
            const bar = h('div', { class: 'pt-assist-bar' });
            const toEnd = () => { body.scrollTop = body.scrollHeight; };

            const says = (words: string) => {
                if (actions.send(words, view.about)) return true;
                return false;
            };
            const start = () => {
                const none = !actions.count();
                const starts = none ? FIRST_STARTS.filter(([label]) => label !== 'From the open chat' || actions.story()) : STARTS;
                return h('div', { class: 'pt-assist-start' }, [
                    svgIcon('bot', 'pt-assist-big'),
                    h('p', { class: 'pt-story-state', text: 'Ask for new entries, better ones, or a tidier lorebook. Nothing changes until you accept it.' }),
                    h('div', { class: 'pt-assist-starts' }, starts.map(([label, words]) => button({ label, onClick: () => {
                        if (label === 'From the open chat') actions.setOption('chat', true);
                        says(t(words));
                    } }))),
                    h('p', { class: 'pt-choice-note', text: 'It asks your AI only when you send it something.' }),
                ]);
            };

            const drawList = () => {
                const turns = actions.turns();
                const { busy, reads, failed } = actions.now();
                const rows: Node[] = turns.length ? [] : [start()];
                turns.forEach((turn, i) => {
                    if (turn.you) {
                        const about = (turn.about ?? []).map(uid => nameOf(actions.entry(uid) ?? { comment: '', key: [] } as unknown as LoreEntry)).filter(Boolean).join(', ');
                        rows.push(h('div', { class: 'pt-assist-me' }, [
                            about ? h('span', { class: 'pt-assist-about', dir: 'auto', raw: about }) : null,
                            h('div', { class: 'pt-text pt-text--me', dir: 'auto', raw: turn.text }),
                        ]));
                        return;
                    }
                    const last = i === turns.length - 1 && !busy;
                    const open = together(turn);
                    rows.push(h('div', { class: 'pt-assist-turn' }, [
                        ...wordsOf(turn.text),
                        ...(turn.changes ?? []).map(change => card(change, actions, redraw)),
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
                        h('div', { class: 'pt-assist-foot' }, [
                            turn.reading ? h('button', { type: 'button', class: 'pt-assist-read pt-focus', onclick: () => actions.readings(turn) }, [t('Read {count} of {all} entries', { count: turn.reading.whole.length, all: turn.reading.whole.length + turn.reading.listed.length + turn.reading.left })]) : null,
                            last ? iconButton({ icon: 'refresh', label: 'Answer again', onClick: actions.again }) : null,
                        ]),
                    ]));
                });
                if (busy) {
                    rows.push(h('div', { class: 'pt-assist-wait', role: 'status' }, [
                        h('div', { class: 'pt-text pt-text--typing', 'aria-hidden': 'true' }, [h('span'), h('span'), h('span')]),
                        h('span', { class: 'pt-assist-note', text: reads ? t('Reading {count} more entries', { count: reads }) : 'Writing' }),
                    ]));
                } else if (failed || (turns.at(-1)?.you)) {
                    rows.push(h('div', { class: 'pt-assist-mend' }, [
                        failed ? h('p', { class: 'pt-assist-note pt-lore-warn', text: 'No answer came. Check the connection and try again.' }) : null,
                        button({ label: 'Try again', icon: 'refresh', onClick: actions.again }),
                    ]));
                }
                list.replaceChildren(...rows);
            };

            const field = textField({ value: view.words, multiline: true, placeholder: 'Ask about this lorebook', onInput: value => { view.words = value; } }) as HTMLTextAreaElement;
            field.rows = 1;
            field.setAttribute('aria-label', t('Ask about this lorebook'));
            const submit = () => {
                if (!says(view.words)) return;
                view.words = '';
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
                const about = view.about.filter(uid => actions.entry(uid));
                chips.replaceChildren(
                    ...(about.length > 3
                        ? [tag({ rawLabel: t('{count} entries', { count: about.length }), onRemove: () => { view.about = []; drawBar(); } })]
                        : about.map(uid => tag({ rawLabel: nameOf(actions.entry(uid)!) || t('No name'), onRemove: () => { view.about = view.about.filter(one => one !== uid); drawBar(); } }))),
                    tag({ label: 'Only talk', selected: options.talk, onClick: flip('talk') }),
                    ...(actions.story() ? [tag({ label: 'Read the chat', selected: options.chat, onClick: flip('chat') }), tag({ label: 'Read the character', selected: options.card, onClick: flip('card') })] : []),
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
                const turns = list.childElementCount;
                const top = body.scrollTop;
                drawList();
                drawBar();
                // A new answer shows from its start: its words first, then the changes.
                const latest = list.lastElementChild as HTMLElement | null;
                if (atEnd && list.childElementCount !== turns && latest?.classList.contains('pt-assist-turn')) latest.scrollIntoView({ block: 'start' });
                else if (atEnd && (actions.now().busy || latest?.classList.contains('pt-assist-mend'))) toEnd();
                else body.scrollTop = top;
            };
            bar.append(chips, h('div', { class: 'pt-assist-write' }, [field, act]));
            body.append(h('div', { class: 'pt-assist-top' }, [
                h('span', { class: 'pt-assist-book' }, [h('bdi', { raw: actions.book() })]),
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
