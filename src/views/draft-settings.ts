// Settings → Pocket Tavern → Draft helper (DESIGN.md → The chat → Message box → Draft helper): its settings in
// groups (General, Writing, Model compatibility, Instructions, Clean-up), then Preview the note and Reset. The
// fields come from the engine's schema (src/features/draft/engine.ts); every change is saved at once.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button } from '../ui/button.ts';
import { formField, textField } from '../ui/field.ts';
import { filterField } from '../ui/filter.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { numberRow } from '../ui/number.ts';
import type { PageSpec } from '../shell/page.ts';
import type { DraftField, DraftSettings } from '../features/draft/engine.ts';

/** What the Draft helper's settings page reads and does; supplied by the shell. */
type DraftSettingsActions = {
    /** The schema's groups. */
    sections: [string, DraftField[]][];
    /** The Draft helper's settings. */
    settings: () => DraftSettings;
    /** Saves one setting. */
    set: (key: string, value: unknown) => void;
    pick: (o: { title: string; options: { value: string; label: string }[]; current: string; onPick: (value: string) => void }) => void;
    /** Connection profile names. */
    profiles: () => Promise<string[]>;
    /** The built-in instruction, for a custom-instruction field. */
    builtIn: (kind: string) => string;
    /** Shows what it would send now. */
    preview: () => void;
    /** Every setting back to its default. */
    reset: () => void;
    /** The Draft Enhancer extension itself is on. */
    standalone: () => boolean;
    /** The Draft helper switch. */
    enabled: () => boolean;
    setEnabled: (on: boolean) => void;
};

/** Settings → Pocket Tavern → Draft helper. */
export function draftSettingsPage(actions: DraftSettingsActions): PageSpec {
    return {
        title: 'Draft helper',
        long: 'Enhance, write or continue your message',
        icon: 'wand',
        render: (body: HTMLElement) => {
            body.append(filterField(body));
            if (actions.standalone()) {
                body.append(h('p', { class: 'pt-choice-note pt-draft-note', text: "The Draft Enhancer extension is on, so Pocket Tavern's own Draft helper stays off. Turn that extension off in Extensions to use this one." }));
            }
            body.append(listGroup({ rows: [
                listRow({ title: 'Draft helper', subtitle: 'Enhance my draft, Write for me and Continue my draft in +.', end: 'toggle', checked: actions.enabled(), onToggle: actions.setEnabled }),
            ] }));

            const s = actions.settings();
            const shown: [DraftField, HTMLElement][] = [];
            const syncShown = () => {
                for (const [field, node] of shown) node.hidden = !field.showIf!(actions.settings());
            };
            const save = (field: DraftField, value: unknown) => {
                actions.set(field.key, value);
                syncShown();
            };
            const desktop = document.documentElement.classList.contains('pt-desktop');
            for (const [title, fields] of actions.sections) {
                // In the schema's order, so a field sits right under the choice it belongs to (Language → Language
                // name): switches and pickers go into a list, text fields into a block, each run of them in one.
                let header: string | undefined = title;
                let run: HTMLElement[] = [];
                let runIsList = true;
                const flush = () => {
                    if (!run.length) return;
                    body.append(runIsList
                        ? listGroup({ header, rows: run })
                        : h('section', { class: 'pt-list-section pt-draft-fields' }, [header ? h('div', { class: 'pt-list-header', text: header }) : null, ...run]));
                    header = undefined;
                    run = [];
                };
                for (const field of fields) {
                    if (field.layout === 'desktop' && !desktop) continue;
                    const node = fieldNode(field, s[field.key], value => save(field, value), actions);
                    if (field.showIf) shown.push([field, node]);
                    const isList = field.type !== 'area' && field.type !== 'text';
                    if (isList !== runIsList) flush();
                    runIsList = isList;
                    run.push(node);
                }
                flush();
            }
            syncShown();

            body.append(h('div', { class: 'pt-draft-buttons' }, [
                button({ label: 'Preview the note', icon: 'scan-text', onClick: actions.preview }),
                button({ label: 'Reset to defaults', icon: 'reset', onClick: actions.reset }),
            ]));
        },
    };
}

/** One setting as a row (switch, picker, number) or a field (text, text area). */
function fieldNode(field: DraftField, value: unknown, onChange: (value: unknown) => void, actions: DraftSettingsActions) {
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
        const row = listRow({ title: field.label, subtitle: field.hint, end: 'picker', value: label(current), onClick: async () => {
            const options = field.type === 'profile'
                ? [{ value: '', label: t('Same as the chat') }, ...(await actions.profiles()).map(name => ({ value: name, label: name }))]
                : field.options!.map(([v, text]) => ({ value: v, label: t(text) }));
            if (field.type === 'profile' && current && !options.some(o => o.value === current)) options.push({ value: current, label: current });
            actions.pick({ title: t(field.label), options, current, onPick: (picked: string) => {
                current = picked;
                const shownValue = row.querySelector('.pt-list-row-value');
                if (shownValue) shownValue.textContent = label(picked);
                onChange(picked);
            } });
        } });
        return row;
    }
    const control = textField({ value: String(value ?? ''), placeholder: field.placeholder, multiline: field.type === 'area', onChange });
    const wrap = formField({ label: field.label, control, help: field.hint });
    if (field.fill) {
        wrap.append(button({ label: 'Insert the built-in instruction', icon: 'file-plus', onClick: () => {
            control.value = actions.builtIn(field.fill!);
            control.dispatchEvent(new Event('input', { bubbles: true }));
            onChange(control.value);
        } }));
    }
    return wrap;
}
