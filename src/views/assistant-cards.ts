// The cards of the assistant (DESIGN.md → The assistant → A change is a card): what a change would do, and the buttons that
// accept, refuse, edit or take it back.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { button } from '../ui/button.ts';
import { formField, textField } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';
import { listOf } from '../features/assistant/answer.ts';
import { changedFields } from '../features/assistant/entries.ts';
import { folderOf } from '../features/lore/book.ts';
import { COLUMNS, valuesOf } from '../features/lore/fields.ts';
import type { Change, Turn } from '../features/assistant/topic.ts';
import type { Kind } from '../features/create.ts';
import type { LoreEntry } from '../features/lore/book.ts';
import type { DiffPiece } from '../features/word-diff.ts';

const SOURCE = 'assistant';

export type CardActions = {
    entry: (uid: number | undefined) => LoreEntry | null;
    /** The text a change of a character or persona is about, as it is now; null when it is gone. */
    partNow: (change: Change) => string | null;
    /** A text of theirs as people read it, and back. */
    shown: (text: string) => string;
    written: (text: string) => string;
    take: (changes: Change[]) => void;
    back: (change: Change) => void;
    /** Starts something new with its idea, or goes to one they have. */
    make: (change: Change) => void;
    open: (change: Change) => void;
    /** Goes to a setting, marked for a moment. */
    showSetting: (change: Change) => void;
    /** Writes down what was refused or edited. */
    keep: () => void;
    openEntry: (uid: number) => void;
    diff: (before: string, after: string) => DiffPiece[];
};

/** The one that is being edited, and those shown whole. */
export const cardView = { editing: null as Change | null, open: new WeakSet<Change>() };

const OPS: Record<Change['op'], [string, string]> = { new: ['New entry', 'plus'], change: ['Change', 'pencil'], delete: ['Delete', 'trash'], make: ['New', 'plus'], open: ['Open', 'arrow-right'], set: ['Setting', 'settings'], show: ['Where it is', 'settings'] };
const KIND_NAMES: Record<Kind, [string, string]> = { character: ['New character', 'Character'], persona: ['New persona', 'Persona'], lore: ['New lorebook', 'Lorebook'] };

const pieces = (list: DiffPiece[]) => list.map(piece => (piece.kind === 'same' ? h('span', { raw: piece.text }) : h(piece.kind === 'out' ? 'del' : 'ins', { raw: piece.text })));

/** The text of a character's or persona's part. */
function partChange(change: Change, actions: CardActions) {
    const was = actions.shown((change.state === 'taken' ? change.before?.content : actions.partNow(change) ?? change.target) ?? '');
    const text = actions.shown(change.content ?? '');
    return h('p', { class: 'pt-assist-text', dir: 'auto' }, change.op === 'new' ? [text] : change.op === 'delete' ? [was] : pieces(actions.diff(was, text)));
}

/** What a change says, field by field: the old crossed out, the new marked. */
function whatChanges(change: Change, actions: CardActions) {
    if (change.op === 'make') return [h('p', { class: 'pt-assist-text', dir: 'auto', raw: change.content ?? '' })];
    if (change.op === 'open') return [];
    if (change.op === 'set' || change.op === 'show') {
        const shown = (value = '') => (change.onOff ? t(value === 'on' ? 'On' : 'Off') : value);
        return [
            change.where ? h('p', { class: 'pt-assist-where', dir: 'auto', raw: change.where }) : null,
            change.to !== undefined && !change.same ? h('p', { class: 'pt-assist-field', dir: 'auto' }, [change.was ? h('del', { raw: shown(change.was) }) : null, change.was ? ' ' : null, h('ins', { raw: shown(change.to) })]) : null,
        ];
    }
    if (change.part) return [partChange(change, actions)];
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

function editForm(change: Change, actions: CardActions, redraw: () => void) {
    const next = { title: change.title, keys: change.keys?.join(', '), content: change.part ? actions.shown(change.content ?? '') : change.content };
    return h('div', { class: 'pt-assist-edit' }, [
        next.title !== undefined ? formField({ label: 'Name', control: textField({ value: next.title, onInput: value => { next.title = value; } }) }) : null,
        next.keys !== undefined ? formField({ label: 'Keywords', control: textField({ value: next.keys, onInput: value => { next.keys = value; } }) }) : null,
        next.content !== undefined ? formField({ label: change.part ? change.name : change.op === 'make' ? 'The idea' : 'What the AI reads', control: textField({ value: next.content, multiline: true, onInput: value => { next.content = value; } }) }) : null,
        h('div', { class: 'pt-assist-acts' }, [
            button({ label: 'Done', kind: 'primary', onClick: () => {
                if (next.title?.trim()) change.title = next.title.trim();
                if (next.keys !== undefined) change.keys = listOf(next.keys);
                if (next.content?.trim()) change.content = change.part ? actions.written(next.content) : next.content;
                if (change.op === 'new' && change.title) change.name = change.title;
                cardView.editing = null;
                actions.keep();
                redraw();
            } }),
            button({ label: 'Cancel', kind: 'quiet', onClick: () => {
                cardView.editing = null;
                redraw();
            } }),
        ]),
    ]);
}

/** What stands in the way of a change, and whether that stops it. */
function hint(change: Change, actions: CardActions): { text: string; stops: boolean; quiet?: boolean } | null {
    if (change.why) return { text: change.why, stops: true };
    if (change.same && change.state === 'open') return { text: 'It is set this way already.', stops: true, quiet: true };
    if (change.op === 'set' || change.op === 'show') return null;
    if (change.state !== 'open' || change.op === 'make' || change.op === 'open') return null;
    if (change.op !== 'new') {
        const entry = change.part ? null : actions.entry(change.uid);
        const now = change.part ? actions.partNow(change) : null;
        if (change.part ? now === null : !entry) return { text: change.part ? 'It is no longer there.' : 'This entry is no longer there.', stops: true };
        if (change.op === 'change' && (change.part ? now === change.content : !Object.keys(changedFields(change, entry)).length)) return { text: change.part ? 'It says this already.' : 'The entry says this already.', stops: true, quiet: true };
        if (change.op === 'change' && change.heavy) return { text: 'This takes away much of the text.', stops: false };
    }
    return change.twin ? { text: 'There is an entry with this name already.', stops: false } : null;
}

const STATES: Partial<Record<Change['state'], string>> = { taken: 'Accepted', refused: 'Refused', back: 'Undone' };

export function changeCard(change: Change, actions: CardActions, redraw: () => void) {
    const [label, icon] = OPS[change.op];
    const { op, state } = change;
    const goes = op === 'make' || op === 'open' || op === 'show';
    const show = () => button({ label: 'Show it', kind: op === 'show' ? 'secondary' : 'quiet', onClick: () => actions.showSetting(change) });
    const editing = cardView.editing === change;
    const body = h('div', { class: 'pt-assist-body' }, editing ? [editForm(change, actions, redraw)] : whatChanges(change, actions));
    const uid = op === 'new' ? change.made : change.uid;
    const note = hint(change, actions);
    const turnTo = (next: Change['state']) => () => {
        change.state = next;
        actions.keep();
        redraw();
    };
    const no = () => button({ label: 'No', kind: 'quiet', onClick: turnTo('refused') });
    const edit = () => button({ label: 'Edit', kind: 'quiet', onClick: () => {
        cardView.editing = change;
        redraw();
    } });
    const acts = editing || (note?.stops && !change.target) ? []
        : op === 'show' || (op === 'set' && note?.stops) ? [show()]
        : state === 'refused' ? [button({ label: 'Decide again', kind: 'quiet', onClick: turnTo('open') })]
            : op === 'open' ? [button({ label: 'Go on there', kind: 'secondary', icon, onClick: () => actions.open(change) })]
                : op === 'make' ? [button({ label: state === 'taken' ? 'Go on with it' : 'Start with this', kind: 'secondary', icon: 'arrow-right', onClick: () => actions.make(change) }), ...(state === 'open' ? [no(), edit()] : [])]
                    : state === 'taken' ? [
                        button({ label: 'Undo', kind: 'quiet', icon: 'undo', onClick: () => actions.back(change) }),
                        op === 'set' ? show() : op !== 'delete' && actions.entry(uid) ? button({ label: 'Open it', kind: 'quiet', onClick: () => actions.openEntry(uid!) }) : null,
                    ] : [
                        op === 'delete' ? button({ label: change.part ? 'Delete' : 'Delete entry', kind: 'danger', icon: 'trash', onClick: () => actions.take([change]) }) : button({ label: 'Accept', kind: 'secondary', icon: 'check', onClick: () => actions.take([change]) }),
                        state === 'open' ? no() : null,
                        op === 'delete' ? null : op === 'set' ? show() : edit(),
                    ];
    const kind = change.kind && KIND_NAMES[change.kind];
    const node = h('article', { class: 'pt-assist-card', 'data-state': note?.stops ? 'wrong' : goes ? 'open' : state }, [
        h('div', { class: 'pt-assist-head' }, [
            svgIcon(state === 'taken' && !goes ? 'check' : icon, 'pt-assist-icon'),
            // Names people gave stay as they are; Pocket Tavern's own are translated.
            h('span', { class: 'pt-assist-name' }, [op === 'make' ? t(kind![0]) : change.part && !note?.stops ? t(change.name) : h('bdi', { raw: change.name })]),
            h('span', { class: 'pt-assist-state', text: goes ? (state === 'refused' ? STATES.refused! : op === 'open' ? kind![1] : op === 'show' ? label : state === 'taken' ? 'Started' : '') : STATES[state] ?? (change.part && op === 'new' ? 'New' : label) }),
        ]),
        state === 'refused' || !body.childElementCount ? null : body,
        note ? h('p', { class: `pt-assist-note${note.quiet ? '' : ' pt-lore-warn'}`, text: note.text }) : null,
        acts.length ? h('div', { class: 'pt-assist-acts' }, acts) : null,
    ]);
    // A long text is folded; one press shows it whole.
    if (!editing && !cardView.open.has(change)) {
        requestAnimationFrame(safe(SOURCE, () => {
            if (!body.isConnected || body.scrollHeight <= body.clientHeight + 24) return;
            body.classList.add('pt-assist-body--cut');
            body.after(button({ label: 'Show all', kind: 'quiet', onClick: () => {
                cardView.open.add(change);
                redraw();
            } }));
        }));
    } else body.classList.add('pt-assist-body--whole');
    return node;
}

/** The changes that can be accepted together: not those that take much away or lead somewhere else, nor one being edited. */
export const together = (turn: Turn) => (turn.changes ?? []).filter(change => change.state === 'open' && !change.why && !change.heavy && !change.twin && change.op !== 'make' && change.op !== 'open' && change.op !== 'show' && !change.same && cardView.editing !== change);
