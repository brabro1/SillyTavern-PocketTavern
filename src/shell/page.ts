// Pocket Tavern's own pages (AI, Settings, …): one at a time, in the same place as SillyTavern's pages
// (DESIGN.md → Navigation): between the bars on a phone, in the panel beside the rail on desktop.
// The app shell (src/shell/app-shell.js) owns headers, and src/shell/history.js owns Back; they treat an open page here like an open drawer.
// Styles in styles/components/page.css.
import { h } from '../core/dom.ts';
import { safe } from '../core/lifecycle.ts';
import { currentLang, isRtl } from '../core/i18n.ts';
import { shieldFromDrawerAutoClose } from '../st/drawers.ts';

/** One of Pocket Tavern's own pages: its title, its longer name and icon in lists, and what fills its body. */
export type PageSpec = { title: string; long?: string; icon: string; render: (body: HTMLElement) => void; rawTitle?: () => string };
const pages: Map<string, PageSpec> = new Map();
let open: { id: string; el: HTMLElement; body: HTMLElement; } | null = null;
let listener = () => {};
let refreshHook: (() => void) | null = null;

/** Registers an optional hook run alongside refreshOwnPage() (e.g. desktop floating own-page windows). */
export function onOwnPageRefresh(fn: () => void) {
    refreshHook = fn;
}

/** Registers a page. Its `render` fills the page's body; it runs every time the page opens. */
export function definePage(id: string, spec: PageSpec) {
    pages.set(id, spec);
}

export function isOwnPage(id: string | null | undefined) {
    return pages.has(id as string);
}

export function pageSpec(id: string | null | undefined): PageSpec | null {
    return pages.get(id as string) ?? null;
}

export function currentOwnPage() {
    return open?.id ?? null;
}

/** Called after a page opens or closes (the shell updates its header, tabs and history). */
export function onPageChange(callback: () => void) {
    listener = callback;
}

/** How long a fresh page's quick fade runs. */
const ENTER_MS = 180;

export function openOwnPage(id: string | null | undefined) {
    const spec = pages.get(id!);
    if (!spec || open?.id === id) return;
    const lang = currentLang();
    const dir = isRtl() ? 'rtl' : 'ltr';
    // Reuse the mounted #pt-page in place when navigating between Pocket Tavern pages:
    // zero document.body churn and zero background flash between screens.
    if (open?.el?.isConnected) {
        open.id = id!;
        open.el.dataset.page = id!;
        open.el.setAttribute('aria-label', spec.title);
        open.el.setAttribute('lang', lang);
        open.el.setAttribute('dir', dir);
        open.el.classList.remove('pt-page--fresh');
        open.body.replaceChildren();
        open.body.scrollTop = 0;
        spec.render(open.body);
        listener();
        return;
    }
    const body = h('div', { class: 'pt-page-body' });
    // The language of its labels, and right-to-left for Arabic (DESIGN.md → Layouts).
    const el = h('section', { id: 'pt-page', class: 'pt-page pt-page--fresh', 'data-page': id, 'aria-label': spec.title, lang, dir }, [body]);
    shieldFromDrawerAutoClose(el);
    spec.render(body);
    window.setTimeout(safe('a page', () => el.classList.remove('pt-page--fresh')), ENTER_MS);
    document.body.append(el);
    open = { id: id!, el, body };
    listener();
}

/** Closes the open page. `quiet` skips the change callback (when another page opens straight after). */
export function closeOwnPage(quiet = false) {
    if (!open) return;
    open.el.remove();
    open = null;
    if (!quiet) listener();
}

/** Draws the open page again in place (after something it shows changed). */
export function refreshOwnPage() {
    refreshHook?.();
    if (!open) return;
    const top = open.body.scrollTop;
    open.body.replaceChildren();
    pages.get(open.id)!.render(open.body);
    open.body.scrollTop = top;
}

/** Tapping the place you are on scrolls its page back to the top. */
export function scrollOwnPageToTop() {
    open?.body.scrollTo({ top: 0, behavior: 'smooth' });
}
