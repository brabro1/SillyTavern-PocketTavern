// Create (DESIGN.md → Create): an idea in your words, then each part of a character, a persona or a lorebook entry to
// keep, change or ask for again. Nothing is saved before the last button. Styles in styles/views/create.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button, iconButton } from '../ui/button.ts';
import { formField, setFieldError, textField } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import { tag } from '../ui/tag.ts';
import type { PageSpec } from '../shell/page.ts';
import type { Kind, Length, Making, Part, Scope } from '../features/create.ts';

export type CreateActions = {
    parts: Record<Kind, Part[]>;
    feels: string[];
    making: (kind: Kind) => Making;
    /** Remembers it as it is now. */
    keep: () => void;
    startOver: (kind: Kind, keepIdea?: boolean) => void;
    /** A text as people read it, and back. */
    shown: (kind: Kind, text: string) => string;
    written: (kind: Kind, text: string) => string;
    run: { busy: Kind | null };
    write: (kind: Kind, part: Part, change: string, onChange: () => void) => void;
    stop: () => void;
    /** The open chat's character's name, or '' (user data). */
    openName: () => string;
    /** The names of the characters picked for an entry's scope. */
    whoNames: (avatars: string[]) => string[];
    pickWho: (item: Making, done: () => void) => void;
    /** The open chat's character's own lorebook, or ''. */
    ownBook: () => string;
    pickBook: (item: Making, done: () => void) => void;
    /** Saves it through SillyTavern and shows what was made. */
    save: (kind: Kind) => Promise<void>;
};

/** Which of the three shows. */
const view: { kind: Kind } = { kind: 'character' };
/** Draws the page that is open again; an answer can come long after the page was drawn. */
let redraw = () => {};

export function showKind(kind: Kind) {
    view.kind = kind;
}

const PART_TITLES: Record<Part, string> = { who: 'Who they are', personality: 'Personality', talk: 'How they talk', first: 'First message', persona: 'Who you are', lore: 'What is true about it' };
const PART_HINTS: Record<Part, string> = {
    who: 'Age, looks, what they do, where they come from',
    personality: 'How they treat people, what they want, what they hide',
    talk: 'A few example lines. Start each with a name and a colon.',
    first: 'The message that opens the story',
    persona: 'Looks, manner, what they are good and bad at',
    lore: 'The facts, as someone writing the story should know them',
};
const IDEA_HINTS: Record<Kind, string> = {
    character: 'A grumpy lighthouse keeper who talks to the gulls and hides that they miss company',
    persona: 'A retired duelist with a bad knee and good stories',
    lore: 'The old lighthouse, dark for three nights now',
};
const SAVE_LABELS: Record<Kind, string> = { character: 'Create character', persona: 'Save persona', lore: 'Save entry' };

const section = (title: string, ...inside: (Node | null)[]) => h('section', { class: 'pt-list-section' }, [h('div', { class: 'pt-list-header', text: title }), ...inside]);

export function createPage(actions: CreateActions): PageSpec {
    /** A step in the list of parts: done, waiting, or the idea it started from. */
    const step = (title: string, note: string, done: boolean, onClick: () => void) => {
        const row = listRow({ title, icon: done ? 'circle-check' : 'circle', end: 'none', onClick });
        row.classList.add('pt-create-step', done ? 'pt-create-step--done' : 'pt-create-step--next');
        if (note) row.querySelector('.pt-list-row-text')?.append(h('span', { class: 'pt-list-row-subtitle', dir: 'auto', raw: note }));
        if (!done) (row as HTMLButtonElement).disabled = true;
        return row;
    };
    const brief = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 120);
    const bar = (...buttons: HTMLElement[]) => h('div', { class: 'pt-create-bar' }, buttons);

    const ideaStep = (item: Making, draw: () => void): Node[] => {
        const { kind } = view;
        const idea = textField({ value: item.idea, placeholder: IDEA_HINTS[kind], multiline: true, onInput: value => {
            item.idea = value;
            actions.keep();
        } });
        const feels = h('div', { class: 'pt-create-chips' }, actions.feels.map(feel => tag({
            label: feel,
            selected: item.feel.includes(feel),
            onClick: () => {
                item.feel = item.feel.includes(feel) ? item.feel.filter(other => other !== feel) : [...item.feel, feel];
                actions.keep();
                draw();
            },
        })));
        const near = kind === 'character' ? '' : actions.openName();
        const begin = (helped: boolean) => {
            Object.assign(item, { started: true, helped, at: 0 });
            if (kind === 'lore' && !item.book && !item.newBook) item.book = actions.ownBook();
            actions.keep();
            draw();
            if (helped) actions.write(kind, actions.parts[kind][0], '', () => redraw());
        };
        const has = item.name.trim() || Object.values(item.texts).some(text => text?.trim());
        return [
            formField({ label: 'Your idea', control: idea }),
            section('Feel', feels),
            section('Length', segments({
                label: 'Length',
                options: [{ value: 'short', label: 'Short' }, { value: 'medium', label: 'Medium' }, { value: 'detailed', label: 'Detailed' }],
                value: item.length,
                onChange: value => {
                    item.length = value as Length;
                    actions.keep();
                },
            })),
            near ? listGroup({ rows: [listRow({
                title: t('Fit it to {name}', { name: near }),
                subtitle: 'Uses their card and your story so far',
                end: 'toggle',
                checked: item.fit,
                onToggle: on => {
                    item.fit = on;
                    actions.keep();
                },
            })] }) : null,
            has
                ? bar(button({ label: 'Start over', onClick: () => {
                    actions.startOver(kind, true);
                    draw();
                } }), button({ label: 'Go on', kind: 'primary', onClick: () => {
                    item.started = true;
                    actions.keep();
                    draw();
                } }))
                : bar(button({ label: 'Write it myself', onClick: () => begin(false) }), button({ label: 'Draft it', kind: 'primary', onClick: () => begin(true) })),
        ].filter(node => node !== null);
    };

    /** The part you are on: its fields, and what the AI can do with them. */
    const openPart = (item: Making, part: Part, busy: boolean, onText: () => void): Node[] => {
        const { kind } = view;
        const text = item.texts[part] ?? '';
        const out: Node[] = [];
        const tools = h('div', { class: 'pt-create-tools' });
        const area = textField({ value: actions.shown(kind, text), placeholder: PART_HINTS[part], multiline: true, onInput: value => {
            const had = !!item.texts[part]?.trim();
            item.texts[part] = actions.written(kind, value);
            actions.keep();
            if (had === !!value.trim()) return;
            // The first words, or none left: what the AI can do with them changes.
            fillTools();
            onText();
        } });
        area.classList.add('pt-create-text');
        const named = part === 'who' || part === 'persona' || part === 'lore';
        if (named) {
            const name = textField({ value: item.name, onInput: value => {
                item.name = value;
                // The text says the name wherever SillyTavern will put it.
                area.value = actions.shown(kind, item.texts[part] ?? '');
                setFieldError(field, '');
                actions.keep();
            } });
            const field = formField({ label: 'Name', control: name });
            field.classList.add('pt-create-name');
            out.push(field);
            name.disabled = busy;
        }
        if (part === 'persona') {
            const title = textField({ value: item.title, placeholder: 'Retired duelist', onInput: value => {
                item.title = value;
                actions.keep();
            } });
            title.disabled = busy;
            out.push(formField({ label: 'Title', control: title, help: 'Only you see it, beside the name' }));
        }
        out.push(formField({ label: PART_TITLES[part], control: area }));
        area.disabled = busy;

        const again = (change: string) => actions.write(kind, part, change, () => redraw());
        const send = () => { if (change.value.trim()) again(change.value.trim()); };
        const change = textField({ placeholder: 'Say what to change', onEnter: send });
        change.setAttribute('aria-label', t('Say what to change'));
        const fillTools = () => {
            const now = item.texts[part] ?? '';
            if (busy) {
                tools.replaceChildren(h('div', { class: 'pt-create-chips' }, [
                    h('p', { class: 'pt-create-state', role: 'status', text: 'Writing…' }),
                    button({ label: 'Stop', icon: 'x', onClick: actions.stop }),
                ]));
            } else if (!now.trim()) {
                tools.replaceChildren(h('div', { class: 'pt-create-chips' }, [tag({ label: 'Draft it', onClick: () => again('') })]));
            } else {
                const undo = item.before?.part === part ? item.before.text : null;
                tools.replaceChildren(h('div', { class: 'pt-create-chips' }, [
                    tag({ label: 'Again', onClick: () => again('') }),
                    tag({ label: 'Shorter', onClick: () => again('Make it shorter, about half as long. Keep what matters most.') }),
                    tag({ label: 'More detail', onClick: () => again('Add more concrete detail, about half as long again.') }),
                    undo !== null ? tag({ label: 'Undo', onClick: () => {
                        item.before = { part, text: item.texts[part] ?? '' };
                        item.texts[part] = undo;
                        actions.keep();
                        redraw();
                    } }) : null,
                ]), h('div', { class: 'pt-create-change' }, [change, iconButton({ icon: 'send', label: 'Change it', onClick: send })]));
            }
        };
        fillTools();
        out.push(tools);
        return out;
    };

    /** An entry's own choices: what brings it up, where it goes and who it is for. */
    const loreChoices = (item: Making): Node[] => {
        const put = () => {
            const words = add.value.split(/[,，、]/).map(word => word.trim()).filter(word => word && !item.keys.includes(word));
            if (!words.length) return;
            item.keys.push(...words);
            actions.keep();
            redraw();
            document.querySelector('.pt-create-add input')?.focus();
        };
        const add = textField({ placeholder: 'Add a word', onEnter: put });
        add.setAttribute('aria-label', t('Add a word'));
        const names = actions.whoNames(item.who);
        return [
            section('Comes up when someone says',
                item.keys.length ? h('div', { class: 'pt-create-chips' }, item.keys.map(key => tag({ rawLabel: key, onRemove: () => {
                    item.keys = item.keys.filter(other => other !== key);
                    actions.keep();
                    redraw();
                } }))) : null,
                h('div', { class: 'pt-create-change pt-create-add' }, [add, iconButton({ icon: 'plus', label: 'Add', onClick: put })])),
            section('Who can use it',
                segments({
                    label: 'Who can use it',
                    options: [{ value: 'all', label: 'Everyone' }, { value: 'only', label: 'Only some' }, { value: 'not', label: 'All but some' }],
                    value: item.scope,
                    onChange: value => {
                        item.scope = value as Scope;
                        actions.keep();
                        redraw();
                    },
                }),
                item.scope !== 'all' ? listGroup({ rows: [listRow({ title: item.scope === 'only' ? 'Only for' : 'Never for', icon: 'users', end: 'picker', value: names.length ? names.join(', ') : t('Choose characters'), onClick: () => actions.pickWho(item, () => redraw()) })] }) : null),
            listGroup({ rows: [listRow({ title: 'Lorebook', icon: 'book', end: 'picker', value: item.book || t('New lorebook'), onClick: () => actions.pickBook(item, () => redraw()) })] }),
            ...(item.book ? [] : [formField({ label: 'Name of the new lorebook', control: textField({ value: item.newBook, onInput: value => {
                item.newBook = value;
                actions.keep();
            } }) })]),
        ];
    };

    const partsStep = (item: Making, draw: () => void): Node[] => {
        const { kind } = view;
        const parts = actions.parts[kind];
        const at = Math.min(item.at, parts.length - 1);
        const part = parts[at];
        const last = at === parts.length - 1;
        const busy = actions.run.busy === kind;
        const go = (to: number) => {
            if (busy) return;
            item.at = to;
            actions.keep();
            draw();
            if (item.helped && !item.texts[parts[to]]?.trim()) actions.write(kind, parts[to], '', () => redraw());
        };
        const main = button({ label: '', kind: 'primary', disabled: busy, onClick: async () => {
            if (!last) return go(at + 1);
            // What it cannot be made without: a name, words that bring it up, somewhere to go.
            const missing = !item.name.trim() ? 'Give it a name first.' : kind === 'lore' && !item.keys.length ? 'Add a word that brings it up.' : kind === 'lore' && !item.book && !item.newBook.trim() ? 'Give the new lorebook a name.' : '';
            if (missing) return void globalThis.toastr?.warning(t(missing));
            main.disabled = true;
            try {
                await actions.save(kind);
            } finally {
                main.disabled = false;
            }
        } });
        const label = main.querySelector('.pt-button-label')!;
        const relabel = () => {
            const skip = !last && !item.texts[part]?.trim();
            label.textContent = t(last ? SAVE_LABELS[kind] : skip ? 'Skip' : 'Keep');
            main.classList.toggle('pt-button--primary', !skip);
            main.classList.toggle('pt-button--secondary', skip);
        };
        relabel();
        const rowFor = (name: Part, i: number) => {
            const text = brief(actions.shown(kind, item.texts[name] ?? ''));
            const called = name === 'who' ? item.name.trim() : '';
            return step(PART_TITLES[name], called && !text.startsWith(called) ? `${called}. ${text}` : text, !!text || i < at, () => go(i));
        };
        const before = [
            step('Your idea', brief(item.idea) || t('Anything'), true, () => {
                if (busy) return;
                item.started = false;
                actions.keep();
                draw();
            }),
            ...parts.slice(0, at).map(rowFor),
        ];
        const after = parts.slice(at + 1).map((name, i) => rowFor(name, at + 1 + i));
        return [
            listGroup({ rows: before }),
            h('section', { class: 'pt-create-part' }, openPart(item, part, busy, relabel)),
            ...(kind === 'lore' ? loreChoices(item) : []),
            ...(after.length ? [listGroup({ rows: after })] : []),
            bar(main),
        ];
    };

    return {
        title: 'Create',
        icon: 'sprout',
        render: body => {
            const part = h('div', { class: 'pt-create' });
            const draw = () => {
                const item = actions.making(view.kind);
                part.replaceChildren(...(item.started ? partsStep(item, draw) : ideaStep(item, draw)));
            };
            redraw = () => { if (part.isConnected) draw(); };
            const tabs = segments({
                label: 'Create',
                options: [{ value: 'character', label: 'Character' }, { value: 'persona', label: 'Persona' }, { value: 'lore', label: 'Lore' }],
                value: view.kind,
                onChange: value => {
                    view.kind = value as Kind;
                    draw();
                },
            });
            draw();
            body.append(tabs, part);
        },
    };
}
