// The Draft helper's result bar (DESIGN.md → The chat → Message box → Draft helper), right above the message box:
// ‹ 2/3 › (earlier results), Keep, Regenerate, Refine, Discard. While a request runs it says "Writing…" with Cancel.
// Styles in styles/views/draft.css. Every press goes to `onAction` (src/features/draft/draft.js).
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';
import { t } from '../core/i18n.ts';
import { MESSAGE_FORM, SEND_FORM } from '../st/selectors.ts';
import { svgIcon } from '../ui/icons.ts';

/** What a press on the bar asks for. */
export type DraftAction = 'prev' | 'next' | 'keep' | 'regenerate' | 'refine' | 'discard' | 'cancel';

/** The Draft helper's result bar. */
export function draftBar({ onAction }: { onAction: (action: DraftAction) => void }): {
    /** Shows result `index` of `count`, and its length in words. */
    show: (at: { index: number; count: number; wordCount?: number }) => void;
    hide: () => void;
    /** "Writing…" (or `label`) with Cancel, while a request runs. */
    working: (on: boolean, label?: string) => void;
    destroy: () => void;
} {
    const pill = (action: DraftAction, label: string, icon: string, extra = '') => h('button', {
        type: 'button', class: `pt-draft-btn pt-focus pt-press ${extra}`, 'data-action': action, onclick: () => onAction(action),
    }, [svgIcon(icon, 'pt-draft-btn-icon'), h('span', { text: label })]);
    const prev = h('button', { type: 'button', class: 'pt-draft-nav pt-focus pt-press', 'data-action': 'prev', 'aria-label': 'Previous result', title: 'Previous result', onclick: () => onAction('prev') }, [svgIcon('chevron-left')]);
    const next = h('button', { type: 'button', class: 'pt-draft-nav pt-focus pt-press', 'data-action': 'next', 'aria-label': 'Next result', title: 'Next result', onclick: () => onAction('next') }, [svgIcon('chevron-right')]);
    const count = h('span', { class: 'pt-draft-count', 'aria-live': 'polite' });
    const nav = h('div', { class: 'pt-draft-history' }, [prev, count, next]);
    const wordsEl = h('span', { class: 'pt-draft-words', hidden: true });
    const actions = h('div', { class: 'pt-draft-actions' }, [
        nav,
        pill('keep', 'Keep', 'check', 'pt-draft-btn--keep'),
        pill('regenerate', 'Regenerate', 'refresh'),
        pill('refine', 'Refine', 'sliders'),
        pill('discard', 'Discard', 'x'),
        wordsEl,
    ]);
    const busyText = h('span', { class: 'pt-draft-busy-text', text: 'Writing…' });
    const busy = h('div', { class: 'pt-draft-busy', role: 'status', 'aria-live': 'polite' }, [
        h('span', { class: 'pt-draft-dots', 'aria-hidden': 'true' }, [h('span'), h('span'), h('span')]),
        busyText,
        pill('cancel', 'Cancel', 'stop'),
    ]);
    const el = h('div', { id: 'pt-draft-bar', class: 'pt-draft-bar', role: 'toolbar', 'aria-label': t('Draft helper'), hidden: true }, [actions, busy]);
    let showing = false;

    const place = () => {
        if (el.isConnected) return;
        const form = document.querySelector(MESSAGE_FORM);
        const row = document.querySelector(SEND_FORM);
        if (row?.parentElement) row.before(el);
        else form?.append(el);
    };
    const open = () => {
        place();
        el.hidden = false;
        document.documentElement.classList.add('pt-draft-open');
        // The rise starts on the next frame, after it is in the layout.
        requestAnimationFrame(safe('the Draft helper', () => el.classList.add('pt-draft-bar--in')));
    };

    return {
        show({ index, count: total, wordCount = 0 }) {
            showing = true;
            el.classList.remove('pt-draft-bar--busy');
            nav.hidden = total < 2;
            count.textContent = `${index + 1}/${total}`;
            prev.disabled = index <= 0;
            next.disabled = index >= total - 1;
            wordsEl.hidden = wordCount <= 0;
            if (wordCount > 0) wordsEl.textContent = t('{n} words', { n: wordCount });
            open();
        },
        hide() {
            showing = false;
            el.classList.remove('pt-draft-bar--in', 'pt-draft-bar--busy');
            el.hidden = true;
            document.documentElement.classList.remove('pt-draft-open');
        },
        working(on, label) {
            if (on) {
                if (label) busyText.textContent = label;
                el.classList.add('pt-draft-bar--busy');
                open();
            } else {
                el.classList.remove('pt-draft-bar--busy');
                if (!showing) {
                    el.classList.remove('pt-draft-bar--in');
                    el.hidden = true;
                    document.documentElement.classList.remove('pt-draft-open');
                }
            }
        },
        destroy() {
            document.documentElement.classList.remove('pt-draft-open');
            el.remove();
        },
    };
}
