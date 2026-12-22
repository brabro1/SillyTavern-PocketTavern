// The Memory tab of the Story page (DESIGN.md → Playing along): what waits for a yes, what is kept, and changing it where it
// stands. Every action comes from the shell. Styles in styles/views/play.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button, iconButton } from '../ui/button.ts';
import { formField, textField } from '../ui/field.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import type { MemoryKind } from '../features/look-prompts.ts';
import type { Memory, MemoryStore, Waiting } from '../features/memory.ts';

export type MemoryActions = {
    store: () => MemoryStore;
    /** How many messages the chat has. */
    count: () => number;
    /** The look running now. */
    run: { busy: boolean; memory: boolean; from: number; to: number; total: number };
    /** Reads on, or with `all` from the first message. */
    look: (all?: boolean) => void;
    stop: () => void;
    keep: (id?: string) => void;
    drop: (id?: string) => void;
    save: (item: { id?: string; kind: MemoryKind; name: string; text: string }) => void;
    remove: (id: string) => void;
    /** Shows the message it came from. */
    goTo: (mesId: number) => void;
    bring: () => void;
    /** Whether it looks by itself, in words, and the choice. */
    when: () => string;
    pickWhen: () => void;
};

const GROUPS: [MemoryKind, string][] = [['people', 'People'], ['promises', 'Promises and secrets'], ['events', 'What happened']];

/** The one being changed: its id ('' for a new one) and its words so far. Kept while the page is drawn again. */
const editing: { chat: string; id: string | null; kind: MemoryKind; name: string; text: string } = { chat: '', id: null, kind: 'people', name: '', text: '' };
export const editingMemory = (chat: string) => editing.id !== null && editing.chat === chat;

export function memoryTab(actions: MemoryActions, chat: string, redraw: () => void): Node[] {
    if (editing.chat !== chat) Object.assign(editing, { chat, id: null });
    const { items, waiting, from, upTo } = actions.store();
    const total = actions.count();
    const open = (item: Partial<Memory>) => {
        Object.assign(editing, { id: item.id ?? '', kind: item.kind ?? 'people', name: item.name ?? '', text: item.text ?? '' });
        redraw();
        document.querySelector<HTMLElement>('.pt-memory-edit textarea')?.focus();
    };
    const close = () => {
        editing.id = null;
        redraw();
    };

    const editor = (item: Memory | null) => {
        const name = formField({ label: 'Name', control: textField({ value: editing.name, onInput: value => { editing.name = value; } }) });
        name.hidden = editing.kind !== 'people';
        return h('div', { class: 'pt-memory-edit' }, [
            segments({
                label: 'What kind it is',
                options: [{ value: 'people', label: 'Person' }, { value: 'promises', label: 'Promise' }, { value: 'events', label: 'Event' }],
                value: editing.kind,
                onChange: value => {
                    editing.kind = value as MemoryKind;
                    name.hidden = value !== 'people';
                },
            }),
            name,
            formField({ label: 'What to remember', control: textField({ value: editing.text, multiline: true, onInput: value => { editing.text = value; } }) }),
            h('div', { class: 'pt-story-actions' }, [
                button({ label: 'Save', kind: 'primary', onClick: () => {
                    const { id, kind, name: who, text } = editing;
                    if (!text.trim()) return;
                    editing.id = null;
                    actions.save({ ...(id ? { id } : {}), kind, name: kind === 'people' ? who.trim() : '', text: text.trim() });
                } }),
                button({ label: 'Cancel', onClick: close }),
                item && !waiting.some(other => other.id === item.id) ? button({ label: 'Delete', kind: 'danger', onClick: () => {
                    editing.id = null;
                    actions.remove(item.id);
                } }) : null,
                item && item.at > 0 && item.at <= total ? button({ label: 'Show the message', icon: 'chat', onClick: () => actions.goTo(item.at - 1) }) : null,
            ].filter(Boolean) as HTMLElement[]),
        ]);
    };

    const words = (item: Memory, note: string) => h('span', { class: 'pt-list-row-text' }, [
        item.name ? h('span', { class: 'pt-list-row-title', dir: 'auto', raw: item.name }) : null,
        h('span', { class: 'pt-memory-text', dir: 'auto', raw: item.text }),
        note ? h('span', { class: 'pt-list-row-subtitle', raw: note }) : null,
    ]);
    const source = (item: Memory) => (item.at > 0 && !item.mine ? t('Message {n}', { n: item.at }) : item.mine ? t('Yours') : '');
    const row = (item: Memory) => (editing.id === item.id ? editor(item)
        : h('button', { type: 'button', class: 'pt-list-row pt-memory-row pt-focus', onclick: () => open(item) }, [words(item, source(item))]));
    const waitingRow = (item: Waiting) => {
        if (editing.id === item.id) return editor(item);
        const old = item.replaces ? items.find(other => other.id === item.replaces) : null;
        return h('div', { class: 'pt-list-row pt-list-row--object pt-memory-row' }, [
            h('button', { type: 'button', class: 'pt-list-row-main pt-focus', onclick: () => open(item) }, [
                words(item, old ? t('Instead of: {text}', { text: old.text }) : source(item)),
            ]),
            iconButton({ icon: 'check', label: 'Keep', onClick: () => actions.keep(item.id) }),
            iconButton({ icon: 'x', label: "Don't keep", onClick: () => actions.drop(item.id) }),
        ]);
    };

    const out: Node[] = [];
    const busy = actions.run.busy && actions.run.memory;
    if (waiting.length) {
        const group = listGroup({ rows: waiting.map(waitingRow) });
        group.classList.add('pt-memory-waiting');
        group.prepend(h('div', { class: 'pt-list-header', raw: waiting.length === 1 ? t('1 new thing to remember') : t('{count} new things to remember', { count: waiting.length }) }));
        group.append(h('div', { class: 'pt-story-actions' }, [
            button({ label: waiting.length === 1 ? 'Keep it' : 'Keep them all', kind: 'primary', icon: 'check', onClick: () => actions.keep() }),
            button({ label: waiting.length === 1 ? "Don't keep it" : 'Keep none', onClick: () => actions.drop() }),
        ]));
        out.push(group);
    }
    for (const [kind, header] of GROUPS) {
        const own = items.filter(item => item.kind === kind);
        if (own.length) out.push(listGroup({ header, rows: own.map(row) }));
    }
    if (editing.id === '') out.push(h('section', { class: 'pt-list-section' }, [h('div', { class: 'pt-list-header', text: 'Something to remember' }), editor(null)]));

    const left = total - upTo;
    const state = busy ? t('Reading messages {from} to {to} of {total}…', { from: actions.run.from, to: actions.run.to, total: actions.run.total })
        : !upTo ? t('The AI reads this chat and picks what must not be forgotten: people, promises, secrets, turning points. You decide what stays, and every reply is reminded of it.')
        : from > 0 ? t('Read from message {from} on.', { from: from + 1 })
        : left > 1 ? t('{count} messages since the last look', { count: left })
        : left === 1 ? t('1 message since the last look') : t('Everything here has been read.');
    const empty = !items.length && !waiting.length && !upTo;
    out.push(h('section', { class: 'pt-list-section' }, [
        h('p', { class: 'pt-story-state', role: 'status', raw: state }),
        h('div', { class: 'pt-story-actions' }, [
            busy ? button({ label: 'Stop', icon: 'x', onClick: actions.stop })
                : button({ label: empty ? 'Look through this chat' : 'Look for more', kind: empty ? 'primary' : 'secondary', icon: 'brain', disabled: !total, onClick: () => actions.look() }),
            !busy && !empty && from > 0 ? button({ label: 'Read it from the start', onClick: () => actions.look(true) }) : null,
        ].filter(Boolean) as HTMLElement[]),
    ]));
    out.push(listGroup({ rows: [
        listRow({ title: 'Write one yourself', icon: 'pencil', onClick: () => open({}) }),
        listRow({ title: 'Bring from another chat', icon: 'file-import', onClick: actions.bring }),
        listRow({ title: 'When the AI reads along', subtitle: 'Each time is one more request to your AI.', icon: 'activity', end: 'picker', value: actions.when(), onClick: actions.pickWhen }),
    ] }));
    return out;
}
