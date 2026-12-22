// Create (DESIGN.md → Create), the way in: which kind, something new or one you have, the idea and what goes with it. What is
// made or improved then shows as its parts (create-parts.ts, the other half of this page). Styles in styles/views/create.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { avatar } from '../ui/avatar.ts';
import { button } from '../ui/button.ts';
import { emptyState } from '../ui/feedback.ts';
import { formField, searchBox, textField } from '../ui/field.ts';
import { fold } from '../ui/fold.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import { tag } from '../ui/tag.ts';
import { addField, bar, chips, partTitle, partsView, section } from './create-parts.ts';
import type { PartsActions } from './create-parts.ts';
import type { PageSpec } from '../shell/page.ts';
import type { Kind, Length, Making, Part } from '../features/create.ts';

/** One people have, as a row: a character, a persona, a lorebook or an entry. */
export type Have = { id: string; name: string; src?: string; note: string; unsaved: boolean };

export type CreateActions = PartsActions & {
    feels: string[];
    making: (kind: Kind) => Making;
    /** The open chat's character's name, or '' (user data). */
    openName: () => string;
    /** The name of the character whose world it shares, or ''. */
    likeName: (item: Making) => string;
    pickLike: (item: Making, done: () => void) => void;
    getIdeas: (kind: Kind, item: Making) => Promise<string[]>;
    startOver: (kind: Kind, keepIdea?: boolean) => void;
    /** The open chat's character's own lorebook, or ''. */
    ownBook: () => string;
    /** What people have of this kind; for lore the lorebooks, or with `book` its entries. */
    have: (kind: Kind, book?: string) => Promise<Have[]>;
    /** Opens one to improve, or null when it is gone. */
    improve: (kind: Kind, id: string, book?: string) => Promise<Making | null>;
    normalize: (text: string) => string;
    /** The steps back inside the page may have changed. */
    onDepth: () => void;
};

/**
 * What shows: the kind, whether it is something new, the one that is being improved, and the lorebook its entries are listed of.
 * `direct`: it was opened from its own page or menu, so Back leaves Create.
 */
const view: { kind: Kind; from: 'new' | 'have'; item: Making | null; book: string; direct: boolean } = { kind: 'character', from: 'new', item: null, book: '', direct: false };
/** Draws the page that is open; an answer can come long after the page was drawn. */
let redraw = () => {};
let update: (part: Part | null) => void = () => {};
/** Ideas that came back and were not picked yet, by kind. */
const ideas: Partial<Record<Kind, string[]>> = {};

/** Something new of this kind shows when the page opens next. */
export function showKind(kind: Kind) {
    Object.assign(view, { kind, from: 'new', item: null, book: '', direct: false });
}

/** One people have shows when the page opens next. */
export function showImproving(kind: Kind, item: Making) {
    Object.assign(view, { kind, from: 'have', item, book: item.book, direct: true });
}

/** How many steps back there are inside the page: from one to the list it was picked from, from entries to the lorebooks. */
export const createDepth = () => (view.from === 'have' && !view.direct ? Number(!!view.item) + Number(!!view.book) : 0);

/** One step back inside the page. False when there is nowhere further back. */
export function backInCreate() {
    if (!createDepth()) return false;
    if (view.item) view.item = null;
    else view.book = '';
    redraw();
    return true;
}

/** Draws what the AI changed: a part, or all that is not being typed in. */
export const updateCreate = (part: Part | null) => update(part);
export const redrawCreate = () => redraw();

const IDEA_HINTS: Record<Kind, string> = {
    character: 'A grumpy lighthouse keeper who talks to the gulls and hides that they miss company',
    persona: 'A retired duelist with a bad knee and good stories',
    lore: 'The old lighthouse, dark for three nights now',
};
const TIES = ['Stranger', 'Friend', 'Rival', 'Partner', 'Family', 'Enemy'];
const FILTER_FROM = 8;

export function createPage(actions: CreateActions): PageSpec {
    const ideaStep = (item: Making, draw: () => void): Node[] => {
        const { kind } = view;
        const set = (change: Partial<Making>) => {
            Object.assign(item, change);
            actions.keep();
        };
        const busy = actions.run.item === item;
        const idea = textField({ value: item.idea, placeholder: IDEA_HINTS[kind], multiline: true, onInput: value => set({ idea: value }) });
        idea.classList.add('pt-create-idea');
        const found = ideas[kind];
        const suggestions = h('div', { class: 'pt-create-ideas' }, [
            busy
                ? h('div', { class: 'pt-create-wait' }, [h('p', { class: 'pt-create-state', role: 'status', text: 'Thinking of ideas…' }), button({ label: 'Stop', icon: 'stop', onClick: actions.stop })])
                : chips(tag({ label: found ? 'Three others' : 'Give me ideas', onClick: async () => {
                    const got = await actions.getIdeas(kind, item);
                    if (got.length) ideas[kind] = got;
                    redraw();
                } })),
            found && !busy ? listGroup({ rows: found.map(text => {
                const row = listRow({ rawTitle: text, icon: 'bulb', end: 'none', onClick: () => {
                    set({ idea: text });
                    delete ideas[kind];
                    draw();
                } });
                row.classList.add('pt-create-idea-row');
                return row;
            }) }) : null,
        ]);
        const own = item.feel.filter(feel => !actions.feels.includes(feel));
        const flip = (feel: string) => {
            set({ feel: item.feel.includes(feel) ? item.feel.filter(other => other !== feel) : [...item.feel, feel] });
            draw();
        };
        const near = kind === 'character' ? '' : actions.openName();
        const begin = (helped: boolean) => {
            const parts = actions.parts(kind, item);
            set({ started: true, open: parts[0] });
            delete ideas[kind];
            if (kind === 'lore' && !item.book && !item.newBook) set({ book: actions.ownBook() });
            draw();
            if (helped) actions.write(kind, item, actions.toDraft(kind, item));
        };
        const has = item.name.trim() || Object.values(item.texts).some(text => text?.trim());
        const wanted = actions.parts(kind, item).filter(part => part !== 'who');
        return [
            h('div', { class: 'pt-create-block' }, [formField({ label: 'Your idea', control: idea }), suggestions]),
            section('Feel', chips(
                ...actions.feels.map(feel => tag({ label: feel, selected: item.feel.includes(feel), onClick: () => flip(feel) })),
                ...own.map(feel => tag({ rawLabel: feel, onRemove: () => flip(feel) })),
            ), addField('Your own word', value => {
                const words = value.split(/[,，、]/).map(word => word.trim()).filter(word => word && !item.feel.includes(word));
                set({ feel: [...item.feel, ...words] });
                draw();
            })),
            section('Length', segments({
                label: 'Length',
                options: [{ value: 'short', label: 'Short' }, { value: 'medium', label: 'Medium' }, { value: 'detailed', label: 'Detailed' }],
                value: item.length,
                onChange: value => set({ length: value as Length }),
            })),
            near ? listGroup({ rows: [listRow({
                title: t('Fit it to {name}', { name: near }),
                subtitle: 'Uses their card and your story so far',
                end: 'toggle',
                checked: item.fit,
                onToggle: on => set({ fit: on }),
            })] }) : null,
            moreChoices(item, wanted, set, draw),
            has
                ? bar(button({ label: 'Start over', onClick: () => {
                    actions.startOver(kind, true);
                    draw();
                } }), button({ label: 'Go on', kind: 'primary', onClick: () => {
                    set({ started: true });
                    draw();
                } }))
                : bar(button({ label: 'Write it myself', disabled: busy, onClick: () => begin(false) }), button({ label: 'Draft it', kind: 'primary', icon: 'sprout', disabled: busy, onClick: () => begin(true) })),
        ].filter(node => node !== null);
    };

    /** The fold stays as it was while its choices redraw the page. */
    let foldOpen = false;
    const moreChoices = (item: Making, wanted: Part[], set: (change: Partial<Making>) => void, draw: () => void) => {
        const { kind } = view;
        const like = actions.likeName(item);
        const content = [
            ...(kind === 'character' ? [
                section('Who they are to you', chips(...TIES.map(tie => tag({ label: tie, selected: item.tie === tie, onClick: () => {
                    set({ tie: item.tie === tie ? '' : tie });
                    draw();
                } }))), textField({ value: TIES.includes(item.tie) ? '' : item.tie, placeholder: 'Or in your words: owes you money', onInput: value => set({ tie: value }) })),
                section('How the story is told', segments({
                    label: 'How the story is told',
                    options: [{ value: '', label: 'Any' }, { value: 'third', label: 'She / he' }, { value: 'first', label: 'I' }, { value: 'second', label: 'You' }],
                    value: item.told,
                    onChange: value => set({ told: value as Making['told'] }),
                }), segments({
                    label: 'Tense',
                    options: [{ value: '', label: 'Any' }, { value: 'present', label: 'Present' }, { value: 'past', label: 'Past' }],
                    value: item.tense,
                    onChange: value => set({ tense: value as Making['tense'] }),
                })),
            ] : []),
            listGroup({ rows: [listRow({ title: 'Same world as', icon: 'globe', end: 'picker', value: like || t('Nobody'), onClick: () => actions.pickLike(item, draw) })] }),
            formField({ label: 'Always mind', control: textField({ value: item.mind, placeholder: 'No magic. They never lie. Set in 1920.', multiline: true, onInput: value => set({ mind: value }) }) }),
            formField({ label: 'Language', control: textField({ value: item.language, placeholder: 'The same as your idea', onInput: value => set({ language: value }) }) }),
            ...(wanted.length > 1 ? [section('Parts to write', chips(...wanted.map(part => tag({ label: partTitle(part), selected: !item.skip.includes(part), onClick: () => {
                set({ skip: item.skip.includes(part) ? item.skip.filter(other => other !== part) : [...item.skip, part] });
                draw();
            } }))))] : []),
        ];
        const node = fold({ label: 'More choices', content, open: foldOpen });
        node.querySelector('.pt-fold-head')!.addEventListener('click', event => {
            foldOpen = (event.currentTarget as Element).getAttribute('aria-expanded') === 'true';
        });
        return node;
    };

    /** The ones people have, to pick from. */
    const haveStep = (draw: () => void): Node[] => {
        const { kind, book } = view;
        const list = h('div', { class: 'pt-create-have' });
        void actions.have(kind, book).then(all => {
            if (!list.isConnected || view.kind !== kind || view.book !== book) return;
            if (!all.length) {
                list.append(emptyState({ icon: kind === 'lore' ? 'book' : 'users', text: book ? 'This lorebook has no entries yet' : 'Nothing here yet' }));
                return;
            }
            const rows = all.map(one => {
                const row = listRow({
                    rawTitle: one.name || t('Untitled'),
                    ...(kind === 'lore' ? { icon: book ? 'file-text' : 'book' } : { start: avatar({ name: one.name, src: one.src }) }),
                    end: 'nav',
                    onClick: async () => {
                        if (kind === 'lore' && !book) {
                            view.book = one.id;
                            return draw();
                        }
                        const item = await actions.improve(kind, one.id, book);
                        if (!item) return void globalThis.toastr?.warning(t('It is no longer there.'));
                        view.item = item;
                        draw();
                    },
                });
                const note = one.unsaved ? h('span', { class: 'pt-list-row-subtitle pt-create-unsaved', text: 'Not saved yet' }) : one.note ? h('span', { class: 'pt-list-row-subtitle pt-create-line', dir: 'auto', raw: one.note }) : null;
                if (note) row.querySelector('.pt-list-row-text')!.append(note);
                row.dataset.search = actions.normalize(one.name);
                return row;
            });
            if (rows.length > FILTER_FROM) {
                list.append(searchBox({ placeholder: book ? 'Search entries' : kind === 'character' ? 'Search characters' : kind === 'persona' ? 'Search personas' : 'Search lorebooks', onSearch: query => {
                    const words = actions.normalize(query).split(/\s+/).filter(Boolean);
                    for (const row of rows) row.hidden = !words.every(word => row.dataset.search!.includes(word));
                } }));
            }
            list.append(listGroup({ rows }));
        });
        return [
            ...(book ? [h('div', { class: 'pt-create-crumb' }, [button({ label: 'All lorebooks', kind: 'quiet', icon: 'chevron-left', onClick: () => backInCreate() }), h('span', { class: 'pt-create-crumb-name', dir: 'auto', raw: book })])] : []),
            list,
        ];
    };

    return {
        title: 'Create',
        icon: 'sprout',
        render: body => {
            const part = h('div', { class: 'pt-create' });
            const top = h('div', { class: 'pt-create-top' });
            let was: unknown = null;
            const draw = () => {
                const item = view.from === 'new' ? actions.making(view.kind) : view.item;
                top.replaceChildren(
                    segments({
                        label: 'Create',
                        options: [{ value: 'character', label: 'Character' }, { value: 'persona', label: 'Persona' }, { value: 'lore', label: 'Lore' }],
                        value: view.kind,
                        onChange: value => {
                            Object.assign(view, { kind: value, item: null, book: '', direct: false });
                            draw();
                        },
                    }),
                    segments({
                        label: 'Start from',
                        options: [{ value: 'new', label: 'Something new' }, { value: 'have', label: 'One you have' }],
                        value: view.from,
                        onChange: value => {
                            Object.assign(view, { from: value, item: null, book: '', direct: false });
                            draw();
                        },
                    }),
                );
                update = () => redraw();
                actions.onDepth();
                if (!item) part.replaceChildren(...haveStep(draw));
                else if (!item.started) part.replaceChildren(...ideaStep(item, draw));
                else {
                    const parts = partsView(view.kind, item, actions, () => redraw());
                    part.replaceChildren(...parts.nodes);
                    update = changed => { if (part.isConnected) parts.update(changed); };
                }
                // Another step starts at its top.
                const now = item?.started ? item : `${view.kind} ${view.from} ${view.book}`;
                if (was && was !== now) top.closest('.pt-page-body')?.scrollTo(0, 0);
                was = now;
            };
            redraw = () => { if (part.isConnected) draw(); };
            draw();
            body.append(top, part);
        },
    };
}
