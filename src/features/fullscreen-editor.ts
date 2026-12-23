// Universal full-screen text editor for SillyTavern's "Expand the editor" (.editor_maximize) buttons:
// replaces SillyTavern's plain modal popup with a clean Pocket Tavern distraction-free editor that
// live-syncs every edit straight back to SillyTavern's own field.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { shieldFromDrawerAutoClose } from '../st/drawers.ts';
import { TAURITAVERN_EXPAND } from '../compat/tauritavern.ts';
import { EDITOR_MAXIMIZE } from '../st/selectors.ts';
import { safe } from '../core/lifecycle.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'fullscreen-editor';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, '$j' | 'active' | 'buzz' | 'scheduleHistorySync' | 'settings' | 'ui'> = null!;

export function setupFullscreenEditor(supplied: typeof deps) {
    deps = supplied;
}

/**
 * The field being edited: a textarea or input, or a contenteditable element. Typed as a textarea so
 * its value, placeholder and readOnly can be read; on a contenteditable element they read undefined.
 */
type EditorSource = HTMLTextAreaElement;

const state = {
    overlay: null as HTMLElement | null,
    textarea: null as HTMLTextAreaElement | null,
    counter: null as HTMLElement | null,
    source: null as EditorSource | null,
    contentEditable: false,
    returnFocus: null as HTMLElement | null,
};

export function fullscreenEditorOpen() {
    return !!state.overlay?.isConnected;
}

/** Finds a clear human title for the source field from its label, heading or placeholder. */
function fieldTitle(source: EditorSource, trigger: Element | null) {
    const clean = (text: string | null) => String(text ?? '').replace(/\s+/g, ' ').trim();
    if (source.id) {
        const linked = document.querySelector(`label[for="${CSS.escape(source.id)}"]`);
        if (linked) {
            const label = clean(linked.textContent);
            if (label && label.length <= 60) return label;
        }
    }
    const row = trigger?.parentElement;
    if (row) {
        const clone = row.cloneNode(true) as HTMLElement;
        clone.querySelectorAll('.editor_maximize, .menu_button, button, i, .fa-solid, .fa-regular, .pt-skip, .pt-help, small').forEach(node => node.remove());
        const text = clean(clone.textContent);
        if (text && text.length <= 60) return text;
    }
    const prev = source.previousElementSibling;
    if (prev && prev.matches('label, h4, h5, span, b, strong')) {
        const text = clean(prev.textContent);
        if (text && text.length <= 60) return text;
    }
    const hint = clean(source.getAttribute('aria-label') || source.getAttribute('placeholder'));
    if (hint && hint.length <= 48) return hint;
    return t('Edit text');
}

function updateCounter() {
    if (!state.counter || !state.textarea) return;
    const text = state.textarea.value;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    state.counter.textContent = t('{words} words · {chars} chars', { words, chars: text.length });
}

function syncToSource(triggerChange = false) {
    const { source, textarea, contentEditable } = state;
    if (!source || !textarea) return;
    const $source = deps.$j()(source);
    if (contentEditable) {
        source.innerText = textarea.value;
        $source.trigger('input');
        if (triggerChange) $source.trigger('change');
    } else {
        $source.val(textarea.value).trigger('input');
        if (triggerChange) $source.trigger('change');
    }
}

export function closeFullscreenEditor() {
    if (!state.overlay) return false;
    syncToSource(true);
    const focusBack = state.returnFocus;
    state.overlay.remove();
    state.overlay = null;
    state.textarea = null;
    state.counter = null;
    state.source = null;
    state.contentEditable = false;
    state.returnFocus = null;
    document.documentElement.classList.remove('pt-fs-editor-open');
    deps?.scheduleHistorySync?.();
    if (focusBack?.isConnected) {
        try { focusBack.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    return true;
}

export function openFullscreenEditor(source: EditorSource | null, trigger: HTMLElement | null = null) {
    if (!deps?.active() || !source) return false;
    closeFullscreenEditor();

    const contentEditable = source.matches('[contenteditable]');
    const withTab = trigger?.hasAttribute('data-tab') || source.classList.contains('monospace');
    const title = fieldTitle(source, trigger);

    const textarea = h('textarea', {
        class: 'pt-fs-textarea',
        'aria-label': title,
        spellcheck: source.getAttribute('spellcheck') ?? 'true',
    });
    if (source.id) textarea.dataset.for = source.id;
    if (source.dataset.macros !== undefined) {
        textarea.dataset.macros = source.dataset.macros;
        textarea.dataset.macrosAutocomplete = 'always';
        textarea.dataset.macrosAutocompleteStyle = 'expanded';
    }
    if (source.classList.contains('monospace')) textarea.classList.add('monospace');
    if (source.classList.contains('mdHotkeys')) textarea.classList.add('mdHotkeys');
    if (source.placeholder) textarea.placeholder = source.placeholder;
    if (source.readOnly) textarea.readOnly = true;
    if (source.dir) textarea.dir = source.dir;
    textarea.value = String(contentEditable ? source.innerText : (source.value ?? ''));

    textarea.addEventListener('input', safe(SOURCE, () => {
        syncToSource(false);
        updateCounter();
    }));

    if (withTab) {
        textarea.addEventListener('keydown', safe(SOURCE, event => {
            if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.altKey) return;
            event.preventDefault();
            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;
            textarea.value = `${textarea.value.slice(0, start)}\t${textarea.value.slice(end)}`;
            textarea.selectionStart = textarea.selectionEnd = start + 1;
            syncToSource(false);
            updateCounter();
        }));
    }

    const backBtn = h('button', {
        type: 'button',
        class: 'pt-fs-close pt-focus pt-press',
        'aria-label': t('Close'),
        onclick: () => {
            deps.buzz(6);
            closeFullscreenEditor();
        },
    }, [deps.ui('arrow-left')]);

    const counter = h('span', { class: 'pt-fs-count' });
    const doneBtn = h('button', {
        type: 'button',
        class: 'pt-fs-done pt-focus pt-press',
        onclick: () => {
            deps.buzz(6);
            closeFullscreenEditor();
        },
    }, [h('span', { text: 'Done' })]);

    const header = h('div', { class: 'pt-fs-head' }, [
        backBtn,
        h('div', { class: 'pt-fs-title', role: 'heading', 'aria-level': '1', raw: title }),
        counter,
        doneBtn,
    ]);

    const body = h('div', { class: 'pt-fs-body' }, [textarea]);
    const overlay = h('div', {
        id: 'pt-fs-editor',
        class: 'pt-fs-editor',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': title,
        'data-pt': '1',
    }, [header, body]);
    // Keep SillyTavern's drawer auto-close from shutting the underlying drawer when tapping inside the editor on phones.
    shieldFromDrawerAutoClose(overlay);

    state.overlay = overlay;
    state.textarea = textarea;
    state.counter = counter;
    state.source = source;
    state.contentEditable = contentEditable;
    state.returnFocus = trigger || source;

    updateCounter();
    document.body.append(overlay);
    document.documentElement.classList.add('pt-fs-editor-open');
    deps.scheduleHistorySync();

    requestAnimationFrame(safe(SOURCE, () => {
        if (state.textarea !== textarea) return;
        textarea.focus();
        const end = textarea.value.length;
        try { textarea.setSelectionRange(end, end); } catch { /* ignore */ }
    }));
    return true;
}

/** Capture-phase handler for SillyTavern's .editor_maximize buttons. */
export function onEditorMaximizeClick(event: MouseEvent) {
    if (!deps?.active() || !deps.settings().touchSizing) return;
    const trigger = (event.target as Element).closest?.<HTMLElement>(`${EDITOR_MAXIMIZE}, ${TAURITAVERN_EXPAND}`);
    // Inside one of SillyTavern's popups ours would open behind it; SillyTavern's own opens on top.
    if (!trigger || trigger.closest('dialog')) return;
    const broId = trigger.matches(TAURITAVERN_EXPAND) ? 'send_textarea' : trigger.getAttribute('data-for');
    const source = broId ? document.getElementById<EditorSource>(broId) : null;
    if (!source) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    deps.buzz(6);
    openFullscreenEditor(source, trigger);
}
