// Settings → Pocket Tavern → Draft helper (DESIGN.md → The chat → Message box → Draft helper): its settings in
// groups (General, Writing, Model compatibility, Instructions, Clean-up), then Preview the note and Reset. The
// fields come from the engine's schema (src/features/draft/engine.js); every change is saved at once.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button } from '../ui/button.ts';
import { formField, textField } from '../ui/field.ts';
import { filterField } from '../ui/filter.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { numberRow } from '../ui/number.ts';
import type { PageSpec } from '../shell/page.ts';

/**
 * @param actions supplied by the shell
 * @param actions.sections the schema's groups
 * @param actions.settings the Draft helper's settings
 * @param actions.set saves one setting
 * @param actions.profiles connection profile names
 * @param actions.builtIn the built-in instruction, for a custom-instruction field
 * @param actions.preview shows what it would send now
 * @param actions.reset every setting back to its default
 * @param actions.standalone the Draft Enhancer extension itself is on
 * @param actions.enabled the Draft helper switch
 * @returns */
export function draftSettingsPage(actions: { sections: [string, object[]][]; settings: () => Record<string, any>; set: (key: string, value: any) => void; pick: (o: { title: string; options: { value: string; label: string; }[]; current: string; onPick: (value: string) => void; }) => void; profiles: () => Promise<string[]>; builtIn: (kind: string) => string; preview: () => void; reset: () => void; standalone: () => boolean; enabled: () => boolean; setEnabled: (on: boolean) => void; }): PageSpec {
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
            const shown: object[][] = [];
            const syncShown = () => {
                for (const [field, node] of shown) node.hidden = !field.showIf(actions.settings());
            };
            const save = (field, value) => {
                actions.set(field.key, value);
                syncShown();
            };
            const desktop = document.documentElement.classList.contains('pt-desktop');
            for (const [title, fields] of actions.sections) {
                // In the schema's order, so a field sits right under the choice it belongs to (Language → Language
                // name): switches and pickers go into a list, text fields into a block, each run of them in one.
                let header = title;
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
function fieldNode(field, value, onChange, actions) {
    if (field.type === 'bool') {
        return listRow({ title: field.label, subtitle: field.hint, end: 'toggle', checked: !!value, onToggle: onChange });
    }
    if (field.type === 'number') {
        const row = numberRow({ label: field.label, hint: field.hint, value: Number(value), min: field.min, max: field.max, step: field.step, onChange });
        row.classList.add('pt-list-row');
        return row;
    }
    if (field.type === 'select' || field.type === 'profile') {
        const label = current => {
            if (field.type === 'profile') return current || t('Same as the chat');
            const option = field.options.find(([v]) => v === current);
            // The row shows the short name; the choices keep the explanation in brackets.
            return option ? t(option[1]).replace(/\s*[(（].*$/, '') : current;
        };
        let current = value;
        const row = listRow({ title: field.label, subtitle: field.hint, end: 'picker', value: label(current), onClick: async () => {
            const options = field.type === 'profile'
                ? [{ value: '', label: t('Same as the chat') }, ...(await actions.profiles()).map(name => ({ value: name, label: name }))]
                : field.options.map(([v, text]) => ({ value: v, label: t(text) }));
            if (field.type === 'profile' && current && !options.some(o => o.value === current)) options.push({ value: current, label: current });
            actions.pick({ title: t(field.label), options, current, onPick: picked => {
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
            control.value = actions.builtIn(field.fill);
            control.dispatchEvent(new Event('input', { bubbles: true }));
            onChange(control.value);
        } }));
    }
    return wrap;
}
