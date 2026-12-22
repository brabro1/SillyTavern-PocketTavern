// Fields (DESIGN.md → Components → Fields): text fields, text areas and the search field, each with an
// optional label, help and error. Styles in styles/components/field.css.
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';
import { svgIcon } from './icons.ts';

let next = 0;
const uid = (prefix: string) => `${prefix}-${++next}`;

/**
 * A labelled field: label above (phone) or beside (desktop, `inline`), the control, then help or an error.
 * @param options.label (translated)
 * @param options.control the input, text area, switch, picker or value pill
 * @param [options.help] two lines at most, then "More" (translated)
 * @param [options.inline] short controls sit beside their label on desktop
 */
export function formField({ label, control, help, inline = false }: { label: string; control: HTMLElement; help?: string; inline?: boolean; }) {
    const id = control.id || uid('pt-field');
    control.id = id;
    const helpId = help ? `${id}-help` : null;
    if (helpId) control.setAttribute('aria-describedby', helpId);
    const errorId = `${id}-error`;
    return h('div', { class: `pt-form-field${inline ? ' pt-form-field--inline' : ''}`, 'data-error-id': errorId }, [
        h('label', { class: 'pt-form-label', for: id, text: label }),
        control,
        help ? helpText(help, helpId) : null,
        h('div', { class: 'pt-form-error', id: errorId, role: 'alert', hidden: true }),
    ]);
}

/** Shows or clears an error under a field made by formField(): danger text and a danger border. */
export function setFieldError(field: HTMLElement, message: string | null | undefined) {
    const error = field.querySelector('.pt-form-error')!;
    const control = field.querySelector('.pt-text-field');
    error.textContent = message ?? '';
    error.hidden = !message;
    field.classList.toggle('pt-form-field--error', !!message);
    if (control) {
        if (message) {
            control.setAttribute('aria-invalid', 'true');
            control.setAttribute('aria-errormessage', error.id);
        } else {
            control.removeAttribute('aria-invalid');
            control.removeAttribute('aria-errormessage');
        }
    }
}

/** Help text clamped to two lines, with "More" when it is longer. */
export function helpText(text: string, id: string | null) {
    const body = h('span', { class: 'pt-help-text', text });
    const more = h('button', { type: 'button', class: 'pt-help-more pt-focus', text: 'More', hidden: true, onclick: () => {
        wrap.classList.add('pt-help-block--open');
        more.hidden = true;
    } });
    const wrap = h('div', { class: 'pt-help-block', id }, [body, more]);
    // Only once it is on screen can its height be measured.
    requestAnimationFrame(safe('help text', () => {
        if (body.scrollHeight > body.clientHeight + 1) more.hidden = false;
    }));
    return wrap;
}

/**
 * A text field or, with `multiline`, a text area that grows with its text up to 40% of the window.
 * @param [options.value] may be user data; set as is
 * @param [options.placeholder] (translated)
 * @param [options.onChange] when the field is left with a new value
 * @param [options.onEnter] Enter in a one-line field
 */
export function textField({ value = '', placeholder, multiline = false, inputmode, onInput, onChange, onEnter }: { value?: string; placeholder?: string; multiline?: boolean; inputmode?: string; onInput?: (value: string) => void; onChange?: (value: string) => void; onEnter?: () => void; }) {
    const control = h(multiline ? 'textarea' : 'input', {
        class: `pt-text-field${multiline ? ' pt-text-field--area' : ''} pt-focus`,
        placeholder,
        inputmode,
        type: multiline ? undefined : 'text',
        rows: multiline ? 3 : undefined,
        dir: 'auto',
    });
    control.value = value;
    const grow = () => {
        if (!multiline) return;
        control.style.height = 'auto';
        control.style.height = `${Math.min(control.scrollHeight + 2, window.innerHeight * 0.4)}px`;
    };
    control.addEventListener('input', () => {
        grow();
        onInput?.(control.value);
    });
    if (onChange) control.addEventListener('change', () => onChange(control.value));
    if (onEnter) {
        control.enterKeyHint = 'send';
        control.addEventListener('keydown', event => {
            if ((event as KeyboardEvent).key === 'Enter' && !(event as KeyboardEvent).isComposing) onEnter();
        });
    }
    if (multiline) requestAnimationFrame(safe('text area', grow));
    return control;
}

/**
 * The search field: a leading search icon, and ✕ to clear once there is text. Calls `onSearch`
 * as you type, at most every 150ms.
 * @param options.placeholder (translated)
 */
export function searchBox({ placeholder, onSearch }: { placeholder: string; onSearch: (query: string) => void; }) {
    let timer = 0;
    const input = h('input', { type: 'search', class: 'pt-search-box-input pt-focus', placeholder, 'aria-label': placeholder, enterkeyhint: 'search', dir: 'auto' });
    const clear = h('button', { type: 'button', class: 'pt-icon-button pt-search-box-clear pt-focus', 'aria-label': 'Clear', title: 'Clear', hidden: true }, [svgIcon('x', 'pt-icon-button-icon')]);
    const run = () => {
        clear.hidden = !input.value;
        window.clearTimeout(timer);
        timer = window.setTimeout(safe('search', () => onSearch(input.value.trim())), 150);
    };
    input.addEventListener('input', run);
    // Escape clears the text first, then lets go of the field, so the next Escape goes back.
    input.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        if (input.value) {
            input.value = '';
            run();
        } else input.blur();
    });
    // ✕ keeps the field's focus as it was: typing on stays possible, and on a phone a closed keyboard stays closed.
    clear.addEventListener('pointerdown', event => event.preventDefault());
    clear.addEventListener('click', () => {
        input.value = '';
        run();
        if (!document.documentElement.classList.contains('pt-phone')) input.focus();
    });
    return h('div', { class: 'pt-search-box' }, [svgIcon('search', 'pt-search-box-icon'), input, clear]);
}
