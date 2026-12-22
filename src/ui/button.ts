// Buttons (DESIGN.md → Components → Buttons): pills for labelled actions, round icon buttons for the
// icons everyone knows. Styles in styles/components/button.css.
import { h } from '../core/dom.ts';
import { svgIcon } from './icons.ts';

const KINDS = ['primary', 'secondary', 'quiet', 'danger', 'danger-filled'];

/**
 * A labelled pill button.
 * @param options.label Pocket Tavern's own words (translated)
 * @param [options.kind] primary is the one main action of a screen
 * @param [options.icon] a 20px leading icon from src/ui/icons.ts
 */
export function button({ label, kind = 'secondary', icon, onClick, disabled = false, type = 'button' }: { label: string; kind?: 'primary' | 'secondary' | 'quiet' | 'danger' | 'danger-filled'; icon?: string; onClick?: (event: MouseEvent) => void; disabled?: boolean; type?: 'button' | 'submit'; }) {
    const variant = KINDS.includes(kind) ? kind : 'secondary';
    return h('button', { type, class: `pt-button pt-button--${variant} pt-focus pt-press`, disabled, onclick: onClick }, [
        icon ? svgIcon(icon, 'pt-button-icon') : null,
        h('span', { class: 'pt-button-label', text: label }),
    ]);
}

/**
 * Shows that a button's action is running (DESIGN.md → Feedback → Waiting): a spinner replaces its
 * icon and it takes no presses until done.
 */
export function setBusy(buttonElement: HTMLButtonElement, busy: boolean) {
    buttonElement.classList.toggle('pt-button--busy', busy);
    buttonElement.setAttribute('aria-busy', String(busy));
    buttonElement.disabled = busy;
}

/**
 * A round icon-only button: 44px hit area, 20px icon. The label is read by screen readers.
 * @param options.label e.g. "Close" for ✕ (translated)
 */
export function iconButton({ icon, label, onClick, disabled = false }: { icon: string; label: string; onClick?: (event: MouseEvent) => void; disabled?: boolean; }) {
    return h('button', { type: 'button', class: 'pt-icon-button pt-focus pt-press', 'aria-label': label, title: label, disabled, onclick: onClick }, [
        svgIcon(icon, 'pt-icon-button-icon'),
    ]);
}
