// Pocket Tavern's own pages (AI, Settings, …): one at a time, in the same place as SillyTavern's pages
// (DESIGN.md → Navigation): between the bars on a phone, in the panel beside the rail on desktop.
// The app shell (src/shell/app-shell.ts) owns headers, and src/shell/history.ts owns Back; they treat an open page here like an open drawer.
// Styles in styles/components/page.css.
import { h } from '../core/dom.ts';
import { currentLang, isRtl } from '../core/i18n.ts';
import { glides } from './moves.ts';
import { shieldFromDrawerAutoClose } from '../st/drawers.ts';

/** One of Pocket Tavern's own pages: its title, its longer name and icon in lists, and what fills its body. */
export type PageSpec = { title: string; long?: string; icon: string; render: (body: HTMLElement) => void; rawTitle?: () => string };
const pages: Map<string, PageSpec> = new Map();
/** `top` is how far it is scrolled. Asking the page itself makes the browser lay everything out first. */
let open: { id: string; el: HTMLElement; body: HTMLElement; top: number } | null = null;
/** Chats in the chat's place on desktop, while no chat is open: the main screen, not a page (DESIGN.md → Chats). */
let home: { el: HTMLElement; body: HTMLElement; top: number } | null = null;
let listener = () => {};
let refreshHook: (() => void) | null = null;

/** Keeps `top` as the page is scrolled. */
function followScroll(page: { body: HTMLElement; top: number }) {
    page.body.addEventListener('scroll', () => {
        page.top = page.body.scrollTop;
    }, { passive: true });
}

/** Draws a page again where it was scrolled to. */
function drawAgain(page: { body: HTMLElement; top: number }, spec: PageSpec) {
    const { top } = page;
    page.body.replaceChildren();
    spec.render(page.body);
    if (top) page.body.scrollTop = top;
}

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
        open.body.replaceChildren();
        if (open.top) open.body.scrollTop = 0;
        open.top = 0;
        spec.render(open.body);
        listener();
        return;
    }
    const body = h('div', { class: 'pt-page-body' });
    // The language of its labels, and right-to-left for Arabic (DESIGN.md → Layouts).
    const el = h('section', { id: 'pt-page', class: 'pt-page', 'data-page': id, 'aria-label': spec.title, lang, dir }, [body]);
    shieldFromDrawerAutoClose(el);
    spec.render(body);
    document.body.append(el);
    open = { id: id!, el, body, top: 0 };
    followScroll(open);
    listener();
}

/** The page that closed last, until its panel has slid away (src/shell/moves.ts → leave). */
let closed: { page: HTMLElement; top: number } | null = null;

export function closedPage() {
    const last = closed;
    closed = null;
    return last;
}

/** Closes the open page. `quiet` skips the change callback (when another page opens straight after). */
export function closeOwnPage(quiet = false) {
    if (!open) return;
    // Out of the document it forgets how far it was scrolled.
    closed = !quiet && glides() ? { page: open.el, top: open.top } : null;
    open.el.remove();
    open = null;
    if (!quiet) listener();
}

/** Draws the open page again in place (after something it shows changed). */
export function refreshOwnPage() {
    refreshHook?.();
    refreshHomeScreen();
    if (!open) return;
    drawAgain(open, pages.get(open.id)!);
}

/** Tapping the place you are on scrolls its page back to the top. */
export function scrollOwnPageToTop() {
    open?.body.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Shows or removes the main screen: the page with this id, drawn in the chat's place with its title. Pages open
 * beside it as they do beside a chat, so it never counts as an open page.
 */
export function syncHomeScreen(id: string | null) {
    const spec = id ? pages.get(id) : null;
    if (!spec) {
        home?.el.remove();
        home = null;
        return;
    }
    if (home?.el.isConnected) return;
    const body = h('div', { class: 'pt-page-body' });
    const el = h('section', { id: 'pt-home', class: 'pt-home', 'data-page': id, 'aria-label': spec.title, lang: currentLang(), dir: isRtl() ? 'rtl' : 'ltr' }, [
        h('div', { class: 'pt-home-title', role: 'heading', 'aria-level': '1', text: spec.title }),
        body,
    ]);
    shieldFromDrawerAutoClose(el);
    // Before it is drawn: what is in it asks whether this is the main screen.
    home = { el, body, top: 0 };
    followScroll(home);
    spec.render(body);
    document.body.append(el);
}

/** Draws the main screen again in place. */
export function refreshHomeScreen() {
    if (!home) return;
    drawAgain(home, pages.get(home.el.dataset.page!)!);
}

export function homeScreenOpen() {
    return !!home;
}

export function scrollHomeToTop() {
    home?.body.scrollTo({ top: 0, behavior: 'smooth' });
}
