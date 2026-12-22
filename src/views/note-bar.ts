// One line above the message box for something that came by itself and waits for you (DESIGN.md → Playing along → Memory).
// Styles in styles/views/play.css.
import { h } from '../core/dom.ts';
import { SEND_FORM } from '../st/selectors.ts';
import { iconButton } from '../ui/button.ts';
import { svgIcon } from '../ui/icons.ts';

let bar: HTMLElement | null = null;

/** Shows the line, or takes it away. The labels are translated; `text` is shown as it is. */
export function showNote(note: { text: string; icon: string; actions: { label: string; main?: boolean; onClick: () => void }[]; onClose: () => void } | null) {
    bar?.remove();
    bar = null;
    if (!note) return;
    bar = h('div', { id: 'pt-note-bar', class: 'pt-note-bar', role: 'status' }, [
        svgIcon(note.icon, 'pt-note-icon'),
        h('span', { class: 'pt-note-text', raw: note.text }),
        ...note.actions.map(action => h('button', { type: 'button', class: `pt-note-button${action.main ? ' pt-note-button--main' : ''} pt-focus pt-press`, onclick: action.onClick }, [h('span', { text: action.label })])),
        iconButton({ icon: 'x', label: 'Not now', onClick: note.onClose }),
    ]);
    document.querySelector(SEND_FORM)?.before(bar);
}
