// The plan in Create (DESIGN.md → Create): what the AI decided about a character, a persona or a lorebook before it writes
// anything, for people to read and change. Also the line of steps over a new one. Styles in styles/views/create.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button } from '../ui/button.ts';
import { textField } from '../ui/field.ts';
import { tag } from '../ui/tag.ts';
import { addField, bar, chips, waitBar } from './create-parts.ts';
import type { PartsActions } from './create-parts.ts';
import type { Kind, Making, Part, PlanField } from '../features/create.ts';

export type PlanActions = PartsActions & {
    plan: Record<Exclude<Kind, 'lore'>, PlanField[]>;
    /** Makes the plan, or changes the one there is. Returns whether there is one. */
    makePlan: (kind: Kind, item: Making, change?: string) => Promise<boolean>;
};

const LABELS: Record<PlanField, string> = {
    concept: 'In a sentence', looks: 'Looks', past: 'What made them so', wants: 'What they want', fears: 'What they fear', hides: 'What they hide', clash: 'What does not fit together', own: 'A liking of their own', known: 'What others know',
    voice: 'How they talk', tie: 'You and them', start: 'How it begins', good: 'Good at', bad: 'Bad at', noticed: 'How they come across',
};
const STEP_NAMES: Record<Kind, string> = { character: 'Character', persona: 'Persona', lore: 'Lorebook' };

export const hasPlan = (kind: Kind, item: Making) => Object.keys(kind === 'lore' ? item.entries : item.plan).length > 0;
export const hasText = (kind: Kind, item: Making, actions: PartsActions) => actions.parts(kind, item).some(part => item.texts[part]?.trim());

/** Where you are with a new one, and the way back to what is done: the idea, the plan, the thing itself. */
export function stepsLine(kind: Kind, item: Making, actions: PartsActions, go: (step: Making['step']) => void) {
    const planned = kind === 'lore' ? actions.isBook(kind, item) : actions.options().plan || hasPlan(kind, item);
    const steps: { step: Making['step']; label: string; open: boolean }[] = [
        { step: 'idea', label: 'Idea', open: true },
        ...(planned ? [{ step: 'plan' as const, label: 'Plan', open: hasPlan(kind, item) }] : []),
        { step: 'card', label: kind === 'lore' && !planned ? 'Entry' : STEP_NAMES[kind], open: hasText(kind, item, actions) },
    ];
    return h('nav', { class: 'pt-create-steps', 'aria-label': 'Steps' }, steps.map(({ step, label, open }, i) => {
        const here = item.step === step;
        return h('button', { type: 'button', class: 'pt-create-goto pt-focus', 'aria-current': here ? 'step' : undefined, disabled: !here && !open, onclick: () => { if (!here) go(step); } }, [
            h('span', { class: 'pt-create-goto-number', raw: String(i + 1) }), h('span', { class: 'pt-create-goto-label', text: label }),
        ]);
    }));
}

type Before = Pick<Making, 'name' | 'title' | 'newBook' | 'plan' | 'entries' | 'texts' | 'versions'>;
/** The plan before this one, while the app is open: the next one may be worse. */
const before = new WeakMap<Making, Before>();
const copy = ({ name, title, newBook, plan, entries, texts, versions }: Making): Before => ({ name, title, newBook, plan, entries, texts, versions });

export function planView(kind: Kind, item: Making, actions: PlanActions, go: (step: Making['step']) => void, redraw: () => void): Node[] {
    const busy = actions.run.doing !== null;
    const mine = actions.run.item === item;
    const book = kind === 'lore';
    const line = (label: string, value: string, onInput: (value: string) => void, multiline = true) => {
        const field = textField({ value, multiline, onInput: words => {
            onInput(words);
            actions.keep();
        } });
        field.classList.add('pt-create-plan-text');
        field.setAttribute('aria-label', t(label));
        if (multiline) field.setAttribute('rows', '1');
        field.disabled = mine;
        return field;
    };
    const again = async (change?: string) => {
        if (busy) return;
        const old = copy(item);
        if (!await actions.makePlan(kind, item, change)) return;
        before.set(item, old);
        redraw();
    };
    const row = (label: string, field: HTMLElement) => h('div', { class: 'pt-create-plan-row' }, [h('div', { class: 'pt-create-plan-label', text: label }), field]);
    const rows = book
        ? (Object.keys(item.entries) as Part[]).map(part => {
            const entry = item.entries[part]!;
            return h('div', { class: 'pt-create-plan-row pt-create-plan-entry' }, [
                h('div', { class: 'pt-create-plan-top' }, [
                    line('Name', entry.name, value => { entry.name = value; }, false),
                    tag({ label: 'Remove', onClick: () => {
                        if (mine) return;
                        actions.removeEntry(item, part);
                        redraw();
                    } }),
                ]),
                line('What it is', entry.about, value => { entry.about = value; }),
                entry.always ? h('p', { class: 'pt-create-about', text: 'The overview: the AI always knows it.' }) : null,
            ]);
        })
        : [
            row('Name', line('Name', item.name, value => { item.name = value; }, false)),
            ...actions.plan[kind].map(field => row(LABELS[field], line(LABELS[field], actions.shown(kind, item, item.plan[field] ?? ''), value => { item.plan[field] = actions.written(kind, item, value); }))),
        ];
    const old = before.get(item);
    const written = hasText(kind, item, actions);
    const write = () => {
        const parts = actions.toDraft(kind, item);
        if (!parts.length) return void globalThis.toastr?.warning(t('Add an entry first.'));
        item.open = parts[0];
        go('card');
        actions.write(kind, item, parts);
    };
    return [
        h('p', { class: 'pt-create-lead', text: book ? 'These entries will be written. Change, add or remove any.' : 'Everything is written from this plan. Change any line you like.' }),
        h('div', { class: 'pt-create-plan' }, rows),
        h('div', { class: 'pt-create-tools' }, [
            chips(
                book ? tag({ label: 'Another entry', onClick: () => {
                    if (mine) return;
                    actions.addEntry(item);
                    redraw();
                } }) : null,
                tag({ label: 'A different plan', onClick: () => void again() }),
                old ? tag({ label: 'The plan before', onClick: () => {
                    if (mine) return;
                    before.set(item, copy(item));
                    Object.assign(item, old);
                    actions.keep();
                    redraw();
                } }) : null,
            ),
            addField('Say what to change', words => void again(words), { icon: 'send', label: 'Change it', disabled: busy }),
        ]),
        mine ? waitBar('Making a plan…', actions.stop)
            : written ? bar(button({ label: 'Write it again', disabled: busy, onClick: write }), button({ label: 'Go on', kind: 'primary', onClick: () => go('card') }))
                : bar(button({ label: book ? 'Write the entries' : 'Write it', kind: 'primary', icon: 'sprout', disabled: busy, onClick: write })),
    ];
}
