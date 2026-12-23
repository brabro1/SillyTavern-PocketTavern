// Settings pages made from a list of fields (DESIGN.md → Settings inventory): the Draft helper, the assistant, the
// Story tools. A switch, a choice and a number are rows; words are fields. Every change is saved at once.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button } from './button.ts';
import { formField, textField } from './field.ts';
import { listGroup, listRow, offers } from './list.ts';
import { numberRow } from './number.ts';

/** One setting: its kind, its value when nobody changed it, and its words. */
export type SettingField<S> = {
    key: keyof S;
    type: 'select' | 'bool' | 'number' | 'text' | 'area' | 'profile';
    def: string | number | boolean;
    label: string;
    hint: string;
    options?: string[][];
    min?: number;
    max?: number;
    step?: number;
    placeholder?: string;
    /** A built-in text the field can be filled with, by its name. */
    fill?: string;
    showIf?: (s: S) => boolean;
    /** Shown only in this layout. */
    layout?: string;
};
export type SettingSection<S> = [string, SettingField<S>[]];

/** What the fields read and do; supplied by the page. */
export type SettingActions<S> = {
    settings: () => S;
    set: (key: string, value: unknown) => void;
    pick: (o: { title: string; options: { value: string; label: string }[]; current: string; onPick: (value: string) => void }) => void;
    /** Connection profile names. */
    profiles?: () => Promise<string[]>;
    /** The built-in text for a field with `fill`. */
    builtIn?: (name: string) => string;
};

/** The defaults of a list of sections, by key. */
export const defaultsOf = <S>(sections: SettingSection<S>[]) => Object.fromEntries(sections.flatMap(([, fields]) => fields.map(field => [field.key, field.def]))) as Partial<S>;

/** The sections as groups, a field right under the choice it belongs to. */
export function settingGroups<S>(sections: SettingSection<S>[], actions: SettingActions<S>): HTMLElement[] {
    const out: HTMLElement[] = [];
    const shown: [SettingField<S>, HTMLElement][] = [];
    const syncShown = () => {
        for (const [field, node] of shown) node.hidden = !field.showIf!(actions.settings());
        // A block whose fields are all away leaves no gap.
        for (const block of out) if (block.matches('.pt-draft-fields')) block.hidden = ![...block.children].some(child => !(child as HTMLElement).hidden);
    };
    const desktop = document.documentElement.classList.contains('pt-desktop');
    for (const [title, fields] of sections) {
        // Switches and pickers go into a list, text fields into a block, each run of them in one.
        let header: string | undefined = title;
        let run: HTMLElement[] = [];
        let runIsList = true;
        const flush = () => {
            if (!run.length) return;
            out.push(runIsList
                ? listGroup({ header, rows: run })
                : h('section', { class: 'pt-list-section pt-draft-fields' }, [header ? h('div', { class: 'pt-list-header', text: header }) : null, ...run]));
            header = undefined;
            run = [];
        };
        for (const field of fields) {
            if (field.layout === 'desktop' && !desktop) continue;
            const node = fieldNode(field, actions.settings()[field.key], value => {
                actions.set(field.key as string, value);
                syncShown();
            }, actions);
            if (field.showIf) shown.push([field, node]);
            const isList = field.type !== 'area' && field.type !== 'text';
            if (isList !== runIsList) flush();
            runIsList = isList;
            run.push(node);
        }
        flush();
    }
    syncShown();
    return out;
}

/** One setting as a row (switch, picker, number) or a field (text, text area). */
export function fieldNode<S>(field: SettingField<S>, value: unknown, onChange: (value: unknown) => void, actions: Pick<SettingActions<S>, 'pick' | 'profiles' | 'builtIn'>): HTMLElement {
    if (field.type === 'bool') {
        return listRow({ title: field.label, subtitle: field.hint, end: 'toggle', checked: !!value, onToggle: onChange });
    }
    if (field.type === 'number') {
        const row = numberRow({ label: field.label, hint: field.hint, value: Number(value), min: field.min, max: field.max, step: field.step, onChange });
        row.classList.add('pt-list-row');
        return row;
    }
    if (field.type === 'select' || field.type === 'profile') {
        const label = (current: string) => {
            if (field.type === 'profile') return current || t('Same as the chat');
            const option = field.options!.find(([v]) => v === current);
            // The row shows the short name; the choices keep the explanation in brackets.
            return option ? t(option[1]).replace(/\s*[(（].*$/, '') : current;
        };
        let current = value as string;
        const choices = async () => {
            const options = field.type === 'profile'
                ? [{ value: '', label: t('Same as the chat') }, ...(await actions.profiles?.() ?? []).map(name => ({ value: name, label: name }))]
                : field.options!.map(([v, text]) => ({ value: v, label: t(text) }));
            if (field.type === 'profile' && current && !options.some(o => o.value === current)) options.push({ value: current, label: current });
            return { title: t(field.label), options, current, onPick: (picked: string) => {
                current = picked;
                const shownValue = row.querySelector('.pt-list-row-value');
                if (shownValue) shownValue.textContent = label(picked);
                onChange(picked);
            } };
        };
        const row = listRow({ title: field.label, subtitle: field.hint, end: 'picker', value: label(current), onClick: async () => actions.pick(await choices()) });
        return offers(row, choices);
    }
    const control = textField({ value: String(value ?? ''), placeholder: field.placeholder, multiline: field.type === 'area', onChange });
    const wrap = formField({ label: field.label, control, help: field.hint });
    if (field.fill) {
        wrap.append(button({ label: 'Insert the built-in instruction', icon: 'file-plus', onClick: () => {
            control.value = actions.builtIn!(field.fill!);
            control.dispatchEvent(new Event('input', { bubbles: true }));
            onChange(control.value);
        } }));
    }
    return wrap;
}
