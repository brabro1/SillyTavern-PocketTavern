// Sheets (DESIGN.md → Components → Sheet, dialog, popover): one at a time, from the bottom on a phone and as a popover
// beside the button that opened it on desktop; Back, ✕, a swipe down or a tap outside closes it, and the focus goes
// back where it was.
import { h } from '../core/dom.ts';
import { currentLang } from '../core/i18n.ts';
import { fitToViewport, overlayHead, placePopover, syncToasts, wireOverlay } from './overlay.ts';
import { safe } from '../core/lifecycle.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'sheet';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'compactBelow' | 'isWide' | 'scheduleHistorySync'> = null!;

export function setupSheet(supplied: typeof deps) {
    deps = supplied;
}

/** What showSheet() opens: a MenuSheet, or another sheet built the same way (the lorebook picker's). */
export interface SheetLike {
    dialog: HTMLDialogElement;
    panel: HTMLElement;
    anchor?: Element | null;
    closing: boolean;
    /** Where the focus goes back to when it closes. */
    returnFocus?: HTMLElement | null;
    /** The lorebook picker a picker's sheet belongs to; null for a MenuSheet. */
    picker: unknown;
    refresh(): void;
}

export class MenuSheet implements SheetLike {
    declare body: HTMLElement;
    declare head: HTMLElement;
    declare title: HTMLElement;
    declare subtitle: HTMLElement;
    declare text: HTMLElement;
    declare panel: HTMLElement;
    declare dialog: HTMLDialogElement;
    declare returnFocus?: HTMLElement | null;
    declare fill: (body: HTMLElement) => void;
    declare closing: boolean;
    declare anchor: Element | null;
    declare picker: null;
    /**
     *        anchor: the button that opened it; on desktop the sheet is then a popover beside it
     *        rawTitle, rawSubtitle: user data (a name, a message) shown as it is, in place of title and subtitle
     */
    constructor({ title = '', subtitle, rawTitle, rawSubtitle, anchor, fill }: { title?: string; subtitle?: string; rawTitle?: string; rawSubtitle?: string; anchor?: Element | null; fill: (body: HTMLElement) => void; }) {
        this.picker = null;
        this.anchor = anchor ?? null;
        this.closing = false;
        this.fill = fill;
        this.dialog = h('dialog', { id: 'pt-sheet', class: 'pt-sheet pt-menu-sheet', 'aria-label': rawTitle === undefined ? title : false });
        if (rawTitle !== undefined) this.dialog.setAttribute('aria-label', rawTitle);
        this.panel = h('div', { class: 'pt-panel', tabindex: '-1' });
        Object.assign(this, overlayHead({ title, subtitle, rawTitle, rawSubtitle, onClose: () => closeSheet() }));
        this.body = h('div', { class: 'pt-menu-body' });
        this.panel.append(this.head, this.body);
        this.dialog.append(this.panel);
        wireOverlay({ dialog: this.dialog, panel: this.panel, dragAreas: [this.head, this.body], onClose: () => closeSheet() });
        this.refresh();
    }

    /**
     * Fills the sheet again (a row was toggled). Focus stays inside it: on the same row when there is one, else
     * the panel. Focus left on a removed row falls to the page, and Escape then reached SillyTavern's page-wide
     * Escape hotkey, which closed the page under the sheet too.
     */
    refresh() {
        const scroll = this.body.scrollTop;
        const focused = this.body.contains(document.activeElement) ? document.activeElement : null;
        const controls = () => [...this.body.querySelectorAll('button, [tabindex]:not([tabindex="-1"]), input, select, textarea')];
        const index = focused ? controls().indexOf(focused as HTMLElement) : -1;
        this.body.replaceChildren();
        this.fill(this.body);
        this.body.scrollTop = scroll;
        if (!focused) return;
        const again = controls()[index] ?? this.panel;
        again.focus({ preventScroll: true });
    }
}

/** The sheet open now, or null. */
let sheet: SheetLike | null = null;
/** Focus target preserved across a single frame when one sheet closes immediately to open a follow-up sheet. */
let chainedReturnFocus: HTMLElement | null = null;
let chainedFocusTimer = 0;
/** Last clicked element (capture phase), so sidebar sheets dock reliably even on Safari or unanchored clicks. */
let originTarget: Element | null = null;
let originTimer = 0;

export function noteSheetOrigin(event: Event) {
    originTarget = event.target instanceof Element ? event.target : null;
    window.clearTimeout(originTimer);
    originTimer = window.setTimeout(safe(SOURCE, () => { originTarget = null; }), 0);
}

export function currentSheet() {
    return sheet;
}

export function showSheet(instance: SheetLike) {
    window.clearTimeout(chainedFocusTimer);
    const activeEl = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const previousFocus = sheet ? sheet.returnFocus : (activeEl ?? (chainedReturnFocus?.isConnected ? chainedReturnFocus : null));
    chainedReturnFocus = null;
    if (sheet) closeSheet(true);
    // Clean up any fading-out sheet so there is never a duplicate #pt-sheet ID.
    for (const stale of document.querySelectorAll<HTMLDialogElement>('dialog#pt-sheet')) {
        if (stale.open) stale.close();
        stale.remove();
    }
    sheet = instance;
    sheet.returnFocus = previousFocus;
    // The viewport follower runs all the time Pocket Tavern is on (see applyState);
    // here the new sheet only needs to know whether the screen is short.
    sheet.dialog.classList.toggle('pt-compact', (window.visualViewport?.height ?? window.innerHeight) < deps.compactBelow);
    // The language of its labels, so long words (a tile name on a narrow phone) break with a hyphen.
    sheet.dialog.lang = currentLang();
    fitToViewport(sheet.dialog, deps.compactBelow);
    // On desktop, sheets triggered from inside an open sidebar panel dock cleanly inside the sidebar
    // column instead of floating over and dimming the chat. Chat & composer sheets stay over the chat.
    const triggerEl = sheet.anchor?.isConnected ? sheet.anchor : (originTarget?.isConnected ? originTarget : previousFocus);
    originTarget = null;
    const inSidebar = deps.isWide()
        && document.documentElement.classList.contains('pt-page-open')
        && !document.documentElement.classList.contains('pt-panel-full')
        && !!triggerEl?.closest?.('#pt-page, #top-settings-holder .drawer-content.openDrawer, #pt-appbar.pt-ab-page .pt-ab-main');
    sheet.dialog.classList.toggle('pt-sheet-sidebar', inSidebar);
    if (!inSidebar && sheet.anchor?.isConnected && deps.isWide()) placePopover(sheet.dialog, sheet.anchor);
    document.body.append(sheet.dialog);
    sheet.dialog.showModal();
    syncToasts();
    // Opening focuses the first field; make sure that did not scroll the sheet.
    sheet.dialog.scrollTop = 0;
    requestAnimationFrame(safe(SOURCE, () => sheet?.dialog.classList.add('pt-sheet-open')));
    sheet.panel.focus({ preventScroll: true });
    deps.scheduleHistorySync();
}

export function closeSheet(immediate = false) {
    const current = sheet;
    if (!current || current.closing) return;
    current.closing = true;
    sheet = null;
    const finish = () => {
        if (current.dialog.open) current.dialog.close();
        // Before removing it: the toast container may be inside and must go back to the page.
        syncToasts();
        current.dialog.remove();
        if (!sheet && current.returnFocus?.isConnected && document.activeElement === document.body) {
            if (immediate) {
                // Keep the original trigger focus available if a follow-up sheet opens on the next frame;
                // otherwise restore focus to the trigger once this turn settles.
                chainedReturnFocus = current.returnFocus;
                window.clearTimeout(chainedFocusTimer);
                chainedFocusTimer = window.setTimeout(safe(SOURCE, () => {
                    const target = chainedReturnFocus;
                    chainedReturnFocus = null;
                    if (!sheet && target?.isConnected && document.activeElement === document.body) {
                        target.focus({ preventScroll: true });
                    }
                }), 50);
            } else {
                current.returnFocus!.focus({ preventScroll: true });
            }
        }
    };
    if (immediate) {
        finish();
    } else {
        // Taps during the fade-out must not hit rows of a sheet that is already closing.
        current.dialog.style.pointerEvents = 'none';
        // New toasts during the fade-out go to the page, not into a dialog about to be removed.
        current.dialog.setAttribute('closing', '');
        syncToasts();
        current.dialog.classList.remove('pt-sheet-open');
        setTimeout(safe(SOURCE, finish), 230);
    }
    deps.scheduleHistorySync();
}
