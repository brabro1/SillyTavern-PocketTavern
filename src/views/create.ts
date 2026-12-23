// The assistant's guided page (DESIGN.md → The assistant → Making something), the way in: which kind, the idea and what goes with
// it. What is made, or one you have, then shows as its parts (create-parts.ts, the other half of this page). Styles in styles/views/create.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button } from '../ui/button.ts';
import { formField, textField } from '../ui/field.ts';
import { fold } from '../ui/fold.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import { tag } from '../ui/tag.ts';
import { partTitle } from '../features/create.ts';
import { addField, bar, chips, partsView, section, waitBar } from './create-parts.ts';
import { hasPlan, hasText, planView, stepsLine } from './create-plan.ts';
import type { PlanActions } from './create-plan.ts';
import type { PageSpec } from '../shell/page.ts';
import type { Kind, Length, Making, Part } from '../features/create.ts';

export type CreateActions = PlanActions & {
    /** What people want on the page (Settings → Pocket Tavern → Assistant). */
    openSettings: () => void;
    feels: string[];
    making: (kind: Kind) => Making;
    /** The open chat's character's name, or '' (user data). */
    openName: () => string;
    /** The name of the character whose world it shares, or ''. */
    likeName: (item: Making) => string;
    pickLike: (item: Making, done: () => void) => void;
    getIdeas: (kind: Kind, item: Making) => Promise<string[]>;
    /** The open chat's character's own lorebook, or ''. */
    ownBook: () => string;
};

/**
 * What shows: the kind, and the one that is being improved, or null for something new.
 */
const view: { kind: Kind; item: Making | null } = { kind: 'character', item: null };
/** Draws the page that is open; an answer can come long after the page was drawn. */
let redraw = () => {};
let update: (part: Part | null) => void = () => {};
/** Ideas that came back and were not picked yet, by kind. */
const ideas: Partial<Record<Kind, string[]>> = {};

/** Something new of this kind shows when the page opens next. */
export function showKind(kind: Kind) {
    Object.assign(view, { kind, item: null });
}

/** One people have shows when the page opens next. */
export function showImproving(kind: Kind, item: Making) {
    Object.assign(view, { kind, item });
}

/** Draws what the AI changed: a part, or all that is not being typed in. */
export const updateCreate = (part: Part | null) => update(part);
export const redrawCreate = () => redraw();

const IDEA_HINTS: Record<Kind, string> = {
    character: 'A grumpy lighthouse keeper who talks to the gulls and hides that they miss company',
    persona: 'A retired duelist with a bad knee and good stories',
    lore: 'A harbour town where the sea gives back what was thrown in',
};
const TIES = ['Stranger', 'Friend', 'Rival', 'Partner', 'Family', 'Enemy'];

export function createPage(actions: CreateActions): PageSpec {
    const ideaStep = (item: Making, draw: () => void): Node[] => {
        const { kind } = view;
        const set = (change: Partial<Making>) => {
            Object.assign(item, change);
            actions.keep();
        };
        const doing = actions.run.item === item ? actions.run.doing : null;
        const idea = textField({ value: item.idea, placeholder: IDEA_HINTS[kind], multiline: true, onInput: value => set({ idea: value }) });
        idea.classList.add('pt-create-idea');
        const found = ideas[kind];
        const suggestions = !actions.options().ideas ? null : h('div', { class: 'pt-create-ideas' }, [
            doing === 'ideas'
                ? h('div', { class: 'pt-create-wait' }, [h('p', { class: 'pt-create-state', role: 'status', text: 'Thinking of ideas…' }), button({ label: 'Stop', icon: 'stop', onClick: actions.stop })])
                : chips(tag({ label: found ? 'Three others' : 'Give me ideas', onClick: async () => {
                    const got = await actions.getIdeas(kind, item);
                    if (got.length) ideas[kind] = got;
                    redraw();
                } })),
            found && !doing ? listGroup({ rows: found.map(text => {
                const row = listRow({ rawTitle: text, icon: 'bulb', end: 'none', onClick: () => {
                    set({ idea: text });
                    delete ideas[kind];
                    draw();
                } });
                row.classList.add('pt-create-idea-row');
                return row;
            }) }) : null,
        ]);
        const near = kind === 'character' ? '' : actions.openName();
        const go = (step: Making['step']) => {
            set({ step });
            delete ideas[kind];
            draw();
        };
        const byHand = () => {
            if (kind === 'lore' && !hasPlan(kind, item)) actions.addEntry(item);
            set({ open: actions.parts(kind, item)[0] });
            go('card');
        };
        const direct = kind !== 'lore' && !actions.options().plan;
        const begin = async () => {
            // It is planned first, unless people want it straight away. A lorebook always is: the plan is its entries.
            if (direct) {
                byHand();
                return actions.write(kind, item, actions.toDraft(kind, item));
            }
            if (await actions.makePlan(kind, item)) {
                item.step = 'plan';
                actions.keep();
            }
            redraw();
        };
        const written = hasText(kind, item, actions);
        const planned = hasPlan(kind, item);
        const wanted = actions.parts(kind, item).filter(part => part !== 'who');
        return [
            h('div', { class: 'pt-create-block' }, [formField({ label: 'What is your idea?', help: 'A few words are enough. Notes or a whole text work too.', control: idea }), suggestions]),
            kind === 'lore' ? section('How much', segments({
                label: 'How much',
                options: [...new Set([6, 12, 20, item.count])].sort((a, b) => a - b).map(count => ({ value: String(count), rawLabel: t('{count} entries', { count }) })),
                value: String(item.count),
                onChange: value => {
                    set({ count: Number(value) });
                    draw();
                },
            })) : null,
            near ? listGroup({ rows: [listRow({
                title: t('Fit it to {name}', { name: near }),
                subtitle: 'Uses their card and your story so far',
                end: 'toggle',
                checked: item.fit,
                onToggle: on => set({ fit: on }),
            })] }) : null,
            moreChoices(item, wanted, set, draw),
            doing === 'plan' ? waitBar('Making a plan…', actions.stop)
                : written || planned || item.name.trim()
                    ? bar(button({ label: 'Start over', onClick: async () => {
                        if (written && !await actions.confirm(t('Drop what is written and go back to your idea?'))) return;
                        actions.startOver(kind, true);
                        draw();
                    } }), button({ label: 'Go on', kind: 'primary', onClick: () => go(written || !planned ? 'card' : 'plan') }))
                    : bar(button({ label: 'Write it myself', disabled: !!doing, onClick: byHand }), button({ label: direct ? 'Write it' : 'Make a plan', kind: 'primary', icon: 'bot', disabled: !!doing, onClick: () => void begin() })),
        ].filter(node => node !== null);
    };

    /** The fold stays as it was while its choices redraw the page. */
    let foldOpen = false;
    const moreChoices = (item: Making, wanted: Part[], set: (change: Partial<Making>) => void, draw: () => void) => {
        const { kind } = view;
        const like = actions.likeName(item);
        const own = item.feel.filter(feel => !actions.feels.includes(feel));
        const flip = (feel: string) => {
            set({ feel: item.feel.includes(feel) ? item.feel.filter(other => other !== feel) : [...item.feel, feel] });
            draw();
        };
        const content = [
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
            ...(kind === 'lore' ? [listGroup({ rows: [listRow({ title: 'Lorebook', icon: 'book', end: 'picker', value: item.book || t('New lorebook'), onClick: () => actions.pickBook(item, draw) })] })] : [section('Layout', segments({
                label: 'Layout',
                options: [{ value: 'sections', label: 'With headings' }, { value: 'prose', label: 'Running text' }],
                value: item.form,
                onChange: value => set({ form: value as Making['form'] }),
            }))]),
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
                    label: 'Past or present',
                    options: [{ value: '', label: 'Any' }, { value: 'present', label: 'Present' }, { value: 'past', label: 'Past' }],
                    value: item.tense,
                    onChange: value => set({ tense: value as Making['tense'] }),
                })),
            ] : []),
            listGroup({ rows: [listRow({ title: 'Same world as', icon: 'globe', end: 'picker', value: like || t('Nobody'), onClick: () => actions.pickLike(item, draw) })] }),
            formField({ label: 'Always mind', control: textField({ value: item.mind, placeholder: 'No magic. They never lie. Set in 1920.', multiline: true, onInput: value => set({ mind: value }) }) }),
            formField({ label: 'Language', control: textField({ value: item.language, placeholder: 'The same as your idea', onInput: value => set({ language: value }) }) }),
            ...(kind === 'character' ? [section('Parts to write', chips(...wanted.map(part => tag({ label: partTitle(part), selected: !item.skip.includes(part), onClick: () => {
                set({ skip: item.skip.includes(part) ? item.skip.filter(other => other !== part) : [...item.skip, part] });
                draw();
            } }))))] : []),
        ];
        content.push(button({ label: 'Change what new ones start with', kind: 'quiet', icon: 'settings', onClick: actions.openSettings }));
        const node = fold({ label: 'Feel, length and more', content, open: foldOpen });
        node.querySelector('.pt-fold-head')!.addEventListener('click', event => {
            foldOpen = (event.currentTarget as Element).getAttribute('aria-expanded') === 'true';
        });
        return node;
    };

    return {
        title: 'Make something new',
        rawTitle: () => t(view.item ? 'Make it better' : 'Make something new'),
        icon: 'bot',
        render: body => {
            const part = h('div', { class: 'pt-create' });
            const top = h('div', { class: 'pt-create-top' });
            let was: unknown = null;
            const draw = () => {
                const item = view.item ?? actions.making(view.kind);
                const go = (step: Making['step']) => {
                    item.step = step;
                    actions.keep();
                    draw();
                };
                const kinds = () => segments({
                    label: 'What to make',
                    options: [{ value: 'character', label: 'Character' }, { value: 'persona', label: 'Persona' }, { value: 'lore', label: 'Lorebook' }],
                    value: view.kind,
                    onChange: value => {
                        Object.assign(view, { kind: value, item: null });
                        draw();
                    },
                });
                // What it is gets chosen at the start; after that the steps show where you are.
                top.replaceChildren(...[
                    item.step === 'idea' ? kinds() : null,
                    !item.of ? stepsLine(view.kind, item, actions, go) : null,
                ].filter(node => node !== null));
                top.hidden = !top.children.length;
                update = () => redraw();
                if (item.step === 'idea') part.replaceChildren(...ideaStep(item, draw));
                else if (item.step === 'plan') part.replaceChildren(...planView(view.kind, item, actions, go, () => redraw()));
                else {
                    const parts = partsView(view.kind, item, actions, () => redraw());
                    part.replaceChildren(...parts.nodes);
                    update = changed => { if (part.isConnected) parts.update(changed); };
                }
                // Another step starts at its top.
                const now = item.step === 'card' ? item : `${view.kind} ${item.step}`;
                if (was && was !== now) top.closest('.pt-page-body')?.scrollTo(0, 0);
                was = now;
            };
            redraw = () => { if (part.isConnected) draw(); };
            draw();
            body.append(top, part);
        },
    };
}
