// Desktop multitasking floating windows (DESIGN.md → Desktop navigation → Floating windows):
// drag any rail tab or open sidebar header out onto the canvas (or click Pop out) to run
// multiple tabs at once as movable, resizable, collapsible floating windows alongside the
// chat and sidebar. Zero SillyTavern DOM nodes are ever moved: ST drawers stay in their
// parent inside #top-settings-holder and render in-place via .pt-win-drawer.
// Clicking sub-pages, lorebooks, entries, settings sections, extensions, characters, or prompts
// inside a floating window navigates seamlessly right inside THAT window with its own Back button.
import { assistantDepth, backToHome } from '../features/assistant/talk.ts';
import { h } from '../core/dom.ts';
import { currentLang, isRtl, t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { shieldFromDrawerAutoClose } from '../st/drawers.ts';
import { PROMPT_MANAGER_POPUP } from '../st/selectors.ts';
import { FORMATTING_PAGE, pickTauriTavernAgent, TT_AGENT } from '../compat/tauritavern.ts';
import { LOREBOOK_PAGE } from '../views/lorebooks.ts';
import { isOwnPage, pageSpec } from './page.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'floating-windows';
const STORAGE_KEY = 'pt_win_layout';
const HEADER_H = 44;
const MIN_W = 320;
const MIN_H = 260;
const DEFAULT_W = 420;
const DEFAULT_H = 560;
const SNAP_LEFT_X = 116;
const SNAP_RIGHT_MARGIN = 36;
const BASE_Z = 4050;
const MAX_Z_OFFSET = 140;
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'characterCardShown' | 'closeLoreEntry' | 'closeOwnPage' | 'closePages' | 'currentPageId' | 'drawerById' | 'editedLorebook' | 'editingCharacterName' | 'extensionDrawers' | 'isWide' | 'leavePromptEditor' | 'lorebookUiOn' | 'openLoreEntry' | 'openPage' | 'pageInfo' | 'pageSections' | 'placeOf' | 'promptEditorMode' | 'promptEditorOpen' | 'settings' | 'ui'> & {
    decorateDrawer: (pageId: string, drawer: HTMLElement) => void;
    exitCharacterEditor: () => void;
    refreshShell: () => void;
    syncRailBadges: () => void;
    wiMode: () => string;
} = null!;

/** Keyed by root window id (resolved pageId when opened). */
const wins: Map<string, FloatingWin> = new Map();
/** Monotonic stacking counter for active z-order. */
let zOrder = 0;
/** Id of the currently focused window, or null. */
let focusedId: string | null = null;
/** Active floating window that originated the current user click (for universal in-window navigation). */
let clickSourceWin: FloatingWin | null = null;
let clickSourceAt = 0;
/** Timestamp of last completed drag on a rail tab or sidebar header, to suppress trailing click. */
let lastDragEndedAt = 0;
/** Viewport resize listener reference. */
let resizeHandler: (() => void) | null = null;
/** Shared drop/snap preview element during drags. */
let snapGuide: HTMLElement | null = null;
/** Shared drag ghost pill during tab/sidebar tear-off. */
let dragGhost: HTMLElement | null = null;

/** A place on screen, in pixels. */
type Rect = { x: number; y: number; w: number; h: number };

/** A desktop floating window. */
type FloatingWin = Rect & {
    /** Unique window key (the resolved page id when opened). */
    id: string;
    /** The page shown now (an own page or a SillyTavern drawer). */
    currentPageId: string;
    /** The desktop rail tab it belongs to (placeOf). */
    tabId: string;
    kind: 'own' | 'st';
    /** Pocket Tavern's window frame (.pt-win). */
    frame: HTMLElement;
    /** The title bar you drag (.pt-win-bar). */
    bar: HTMLElement;
    /** Back, for pages, sections and editors inside it. */
    backBtn: HTMLButtonElement;
    iconEl: HTMLElement;
    titleEl: HTMLElement;
    collapseBtn: HTMLButtonElement;
    /** The body for Pocket Tavern's own pages. */
    ownBody: HTMLElement | null;
    /** SillyTavern's .drawer (never moved). */
    stDrawer: HTMLElement | null;
    /** SillyTavern's .drawer-content (never moved). */
    stContent: HTMLElement | null;
    stFocusListener: (() => void) | null;
    stClickListener: ((event: Event) => void) | null;
    /** The pages opened before, inside this window. */
    history: string[];
    collapsed: boolean;
    z: number;
};

export function setupFloatingWindows(supplied: typeof deps) {
    deps = supplied;
}

/** True right after a tear-off drag ended so a rail tab's trailing click does not also toggle the sidebar. */
export function wasRecentWindowDrag() {
    return Date.now() - lastDragEndedAt < 250;
}

/** Resolves a rail tab id (e.g. 'chat', 'pt-lorebooks', 'pt-extensions') to the real page/drawer id. */
function resolveWindowPageId(id: string) {
    if (!id) return null;
    if (id === 'chat') return 'pt-chats';
    if (id === 'pt-lorebooks' && deps && !deps.lorebookUiOn()) return LOREBOOK_PAGE;
    if (id === 'pt-extensions' && deps && !deps.extensionDrawers().length) return 'extensions-settings-button';
    return id;
}

function railRight() {
    return Math.round(document.getElementById('pt-tabbar')?.getBoundingClientRect().right ?? 88);
}

function loadSavedLayouts() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

function saveWindowLayout(id: string, rect: Rect) {
    try {
        const all = loadSavedLayouts();
        all[id] = { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.w), h: Math.round(rect.h) };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch { /* ignore private-mode storage failures */ }
}

function clampRect(rect: Rect): Rect {
    const minX = railRight() + 8;
    const maxW = Math.max(MIN_W, window.innerWidth - minX - 12);
    const maxH = Math.max(MIN_H, window.innerHeight - 16);
    const w = Math.min(maxW, Math.max(MIN_W, Math.round(rect.w)));
    const h = Math.min(maxH, Math.max(MIN_H, Math.round(rect.h)));
    const x = Math.min(Math.max(minX, Math.round(rect.x)), Math.max(minX, window.innerWidth - Math.min(w, 160)));
    const y = Math.min(Math.max(8, Math.round(rect.y)), Math.max(8, window.innerHeight - HEADER_H - 8));
    return { x, y, w, h };
}

function defaultRectFor(id: string, dropPoint: { x: number; y: number } | null = null) {
    const saved: Rect | undefined = loadSavedLayouts()[id];
    const w = saved?.w ?? Math.min(DEFAULT_W, Math.max(MIN_W, Math.round(window.innerWidth * 0.30)));
    const h = saved?.h ?? Math.min(DEFAULT_H, Math.max(MIN_H, Math.round(window.innerHeight * 0.72)));
    if (dropPoint) {
        return clampRect({ x: dropPoint.x - Math.round(w * 0.35), y: dropPoint.y - 22, w, h });
    }
    if (saved) {
        return clampRect(saved);
    }
    // Smart cascade along the right side of the chat so newly popped windows never hide each other.
    const count = wins.size;
    const baseRight = window.innerWidth - w - 24;
    const x = Math.max(railRight() + 24, baseRight - (count % 4) * 32);
    const y = 60 + (count % 5) * 28;
    return clampRect({ x, y, w, h });
}

function rightSnapRect(w = DEFAULT_W) {
    const clampedW = Math.min(Math.max(MIN_W, w), Math.max(MIN_W, Math.round(window.innerWidth * 0.36)));
    return clampRect({
        x: window.innerWidth - clampedW - 12,
        y: 60,
        w: clampedW,
        h: window.innerHeight - 72,
    });
}

function syncPromptPopupToWin(win: FloatingWin | null) {
    const popup = document.querySelector(PROMPT_MANAGER_POPUP);
    if (!popup) return;
    const active = !!win && win.currentPageId === 'ai-config-button' && !!deps?.promptEditorOpen?.();
    popup.classList.toggle('pt-win-prompt', active);
    popup.classList.toggle('pt-win-collapsed', active && win.collapsed);
    if (active) {
        popup.style.setProperty('--pt-wx', `${win.x + 1}px`);
        popup.style.setProperty('--pt-wy', `${win.y + HEADER_H}px`);
        popup.style.setProperty('--pt-ww', `${Math.max(0, win.w - 2)}px`);
        popup.style.setProperty('--pt-wh', `${Math.max(0, win.h - HEADER_H - 1)}px`);
        popup.style.setProperty('--pt-wz', String(win.z));
    } else {
        for (const prop of ['--pt-wx', '--pt-wy', '--pt-ww', '--pt-wh', '--pt-wz']) {
            popup.style.removeProperty(prop);
        }
    }
}

function applyWinGeometry(win: FloatingWin) {
    const rect = clampRect({ x: win.x, y: win.y, w: win.w, h: win.h });
    win.x = rect.x;
    win.y = rect.y;
    win.w = rect.w;
    win.h = rect.h;
    const drawnH = win.collapsed ? HEADER_H : win.h;
    win.frame.style.setProperty('--pt-wx', `${win.x}px`);
    win.frame.style.setProperty('--pt-wy', `${win.y}px`);
    win.frame.style.setProperty('--pt-ww', `${win.w}px`);
    win.frame.style.setProperty('--pt-wh', `${drawnH}px`);
    win.frame.style.setProperty('--pt-wz', String(win.z));
    win.frame.classList.toggle('pt-win--collapsed', win.collapsed);

    if (win.stContent) {
        win.stContent.style.setProperty('--pt-wx', `${win.x + 1}px`);
        win.stContent.style.setProperty('--pt-wy', `${win.y + HEADER_H}px`);
        win.stContent.style.setProperty('--pt-ww', `${Math.max(0, win.w - 2)}px`);
        win.stContent.style.setProperty('--pt-wh', `${Math.max(0, win.h - HEADER_H - 1)}px`);
        win.stContent.style.setProperty('--pt-wz', String(win.z));
        win.stContent.classList.toggle('pt-win-collapsed', win.collapsed);
    }
    if (win.currentPageId === 'ai-config-button') syncPromptPopupToWin(win);
}

function normalizeZOrder() {
    const ordered = [...wins.values()].sort((a, b) => a.z - b.z);
    zOrder = 0;
    for (const win of ordered) {
        zOrder += 3;
        win.z = BASE_Z + zOrder;
        applyWinGeometry(win);
    }
}

function syncDocumentClass() {
    document.documentElement.classList.toggle('pt-has-wins', wins.size > 0);
    deps?.syncRailBadges?.();
}

function markClickSource(win: FloatingWin) {
    clickSourceWin = win;
    clickSourceAt = Date.now();
}

function activeClickSourceWin() {
    if (!clickSourceWin || !wins.has(clickSourceWin.id)) return null;
    // Keep the click origin alive briefly (160ms) for async handlers (e.g. openSillyTavernSection / editCharacter).
    if (Date.now() - clickSourceAt > 160) {
        clickSourceWin = null;
        return null;
    }
    return clickSourceWin;
}

function resolveWindowHeader(win: FloatingWin) {
    const pageId = win.currentPageId;
    if (isOwnPage(pageId)) {
        const spec = pageSpec(pageId);
        const title = typeof spec?.rawTitle === 'function' ? spec.rawTitle() : t(spec?.title ?? '');
        return { title, icon: spec?.icon ?? 'sliders', canBack: win.history.length > 0 || (win.currentPageId === 'pt-assistant' && assistantDepth() > 0) };
    }
    const drawer = deps?.drawerById?.(pageId);
    const info = drawer ? deps.pageInfo(drawer) : { title: 'Window', icon: 'app-window' };
    let title = t(info.title);
    let icon = info.icon || 'sliders';
    let innerDeep = false;

    if (pageId === LOREBOOK_PAGE && deps?.lorebookUiOn?.()) {
        const entry = deps.openLoreEntry?.();
        if (entry) {
            title = entry.querySelector<HTMLTextAreaElement>('textarea[name="comment"]')?.value?.trim() || t('Edit entry');
            innerDeep = true;
        } else if (deps.wiMode?.() === 'settings') {
            title = t('Activation settings');
        } else if (deps.editedLorebook?.()) {
            title = deps.editedLorebook();
        }
    } else if (pageId === 'ai-config-button' && deps?.promptEditorOpen?.()) {
        const mode = deps.promptEditorMode?.();
        title = mode === 'inspect' ? t('Prompt list') : t('Edit prompt');
        innerDeep = true;
    } else if (pageId === 'rightNavHolder' && deps?.characterCardShown?.()) {
        const name = deps.editingCharacterName?.();
        if (name) title = name;
        innerDeep = true;
    } else {
        const section = deps?.pageSections?.(pageId)?.current?.();
        if (section) {
            title = section.raw ? section.title : t(section.title);
            icon = section.icon || icon;
            innerDeep = true;
        }
    }
    return { title, icon, canBack: innerDeep || win.history.length > 0 };
}

function updateWinHeader(win: FloatingWin) {
    const { title, icon, canBack } = resolveWindowHeader(win);
    if (win.titleEl.textContent !== title) win.titleEl.textContent = title;
    if (win.iconEl.dataset.icon !== icon) {
        win.iconEl.dataset.icon = icon;
        win.iconEl.replaceChildren(deps.ui(icon));
    }
    win.backBtn.hidden = !canBack;
    const collapsedStr = String(win.collapsed);
    if (win.collapseBtn.dataset.collapsed !== collapsedStr) {
        win.collapseBtn.dataset.collapsed = collapsedStr;
        const collapseLabel = t(win.collapsed ? 'Expand window' : 'Collapse window');
        win.collapseBtn.replaceChildren(deps.ui(win.collapsed ? 'chevron-down' : 'chevron-up'));
        win.collapseBtn.setAttribute('aria-label', collapseLabel);
        win.collapseBtn.title = collapseLabel;
        win.collapseBtn.setAttribute('aria-expanded', String(!win.collapsed));
    }
    if (win.currentPageId === 'ai-config-button') syncPromptPopupToWin(win);
}

/** Keeps every floating window's titlebar, Back button, and inner Prompt editor synced with live ST state. */
export function syncFloatingWindowHeaders() {
    let hasPresetsWin = false;
    for (const win of wins.values()) {
        if (win.currentPageId === 'ai-config-button') hasPresetsWin = true;
        updateWinHeader(win);
    }
    if (!hasPresetsWin) syncPromptPopupToWin(null);
}

function ensureOwnBody(win: FloatingWin) {
    if (win.ownBody) return win.ownBody;
    win.ownBody = h('div', { class: 'pt-win-body' });
    win.ownBody.addEventListener('click', safe(SOURCE, () => markClickSource(win)), true);
    win.bar.after(win.ownBody);
    return win.ownBody;
}

function renderOwnWinBody(win: FloatingWin) {
    if (win.kind !== 'own') return;
    const body = ensureOwnBody(win);
    const spec = pageSpec(win.currentPageId);
    if (!spec) return;
    const prevTop = body.scrollTop;
    body.replaceChildren();
    spec.render(body);
    body.scrollTop = Math.min(prevTop, body.scrollHeight);
    updateWinHeader(win);
}

function detachStDrawer(win: FloatingWin) {
    if (!win.stContent) return;
    if (win.currentPageId === 'ai-config-button') syncPromptPopupToWin(null);
    if (win.currentPageId === LOREBOOK_PAGE) deps?.closeLoreEntry?.();
    if (win.stFocusListener) win.stContent.removeEventListener('pointerdown', win.stFocusListener, true);
    if (win.stClickListener) win.stContent.removeEventListener('click', win.stClickListener, true);
    win.stContent.classList.remove('pt-win-drawer', 'pt-win-drawer--active', 'pt-win-collapsed');
    for (const prop of ['--pt-wx', '--pt-wy', '--pt-ww', '--pt-wh', '--pt-wz']) {
        win.stContent.style.removeProperty(prop);
    }
    win.stDrawer = null;
    win.stContent = null;
    win.stFocusListener = null;
    win.stClickListener = null;
}

function attachStDrawer(win: FloatingWin, pageId: string, drawer: HTMLElement, stContent: HTMLElement) {
    // If this drawer is currently open in the docked sidebar, close it there cleanly first.
    if (deps.currentPageId() === pageId) {
        deps.closePages();
        deps.refreshShell?.();
    } else if (stContent.classList.contains('openDrawer')) {
        drawer.querySelector(':scope > .drawer-toggle')?.click();
    }
    win.stDrawer = drawer;
    win.stContent = stContent;
    stContent.classList.add('pt-win-drawer');
    stContent.classList.toggle('pt-win-drawer--active', focusedId === win.id);
    win.stFocusListener = safe(SOURCE, () => focusFloatingWindow(win.id));
    win.stClickListener = safe(SOURCE, () => {
        markClickSource(win);
        window.setTimeout(safe(SOURCE, () => {
            if (wins.has(win.id)) updateWinHeader(win);
        }), 80);
    });
    stContent.addEventListener('pointerdown', win.stFocusListener, true);
    stContent.addEventListener('click', win.stClickListener, true);
    deps.decorateDrawer?.(pageId, drawer);
}

/** Navigates a floating window in-place between ANY Pocket Tavern own page and SillyTavern drawer. */
function navigateWindow(win: FloatingWin, nextId: string, { pushHistory = true } = {}) {
    if (!win || !wins.has(win.id) || !nextId) return false;
    // TauriTavern's agent only draws in its own open page, never in a window.
    if (nextId === TT_AGENT) return false;
    if (nextId === FORMATTING_PAGE) pickTauriTavernAgent(nextId);
    if (win.currentPageId === nextId) {
        updateWinHeader(win);
        focusFloatingWindow(win.id);
        return true;
    }
    // If another floating window already owns nextId, focus that window instead of stealing its drawer.
    for (const other of wins.values()) {
        if (other.id !== win.id && (other.currentPageId === nextId || other.id === nextId)) {
            focusFloatingWindow(other.id, { uncollapse: true, pulse: true });
            return true;
        }
    }

    const own = isOwnPage(nextId);
    const drawer = own ? null : deps.drawerById(nextId);
    const stContent = drawer?.querySelector(':scope > .drawer-content') ?? null;
    if (!own && !stContent) return false;

    if (pushHistory && win.currentPageId) {
        win.history.push(win.currentPageId);
    }

    detachStDrawer(win);
    win.currentPageId = nextId;
    win.frame.dataset.ptWinPage = nextId;

    if (own) {
        win.kind = 'own';
        win.frame.classList.remove('pt-win--st');
        win.frame.classList.add('pt-win--own');
        const body = ensureOwnBody(win);
        body.hidden = false;
        body.scrollTop = 0;
        renderOwnWinBody(win);
    } else {
        win.kind = 'st';
        win.frame.classList.remove('pt-win--own');
        win.frame.classList.add('pt-win--st');
        if (win.ownBody) win.ownBody.hidden = true;
        attachStDrawer(win, nextId, drawer!, stContent!);
    }

    applyWinGeometry(win);
    updateWinHeader(win);
    focusFloatingWindow(win.id);
    return true;
}

/** Handles clicks inside ANY floating window that trigger openPage(nextId) (own pages AND ST drawers!). */
export function handlePageOpenInWindow(nextId: string | null | undefined) {
    const win = activeClickSourceWin();
    if (!win) return false;
    return navigateWindow(win, nextId!, { pushHistory: true });
}

/** Kept from the press on: a page that opens after something loaded still opens in the window it was pressed in. */
export function pressedWindow(): (nextId: string) => boolean {
    const win = activeClickSourceWin();
    return nextId => !!win && navigateWindow(win, nextId);
}

/** Opens a page in the window that shows one of `from`. Going to the page it came from counts as Back. */
export function openInWindowOf(from: string[], nextId: string) {
    const win = [...wins.values()].find(one => from.includes(one.currentPageId));
    if (!win) return false;
    if (win.history.at(-1) !== nextId) return navigateWindow(win, nextId);
    win.history.pop();
    return navigateWindow(win, nextId, { pushHistory: false });
}

function handleWinBack(win: FloatingWin) {
    const pageId = win.currentPageId;
    // The assistant about one thing, opened from its first page.
    if (pageId === 'pt-assistant' && backToHome()) {
        renderOwnWinBody(win);
        updateWinHeader(win);
        return;
    }
    // 1. Prompt editor inside floating Presets.
    if (pageId === 'ai-config-button' && deps?.promptEditorOpen?.()) {
        deps.leavePromptEditor?.();
        window.setTimeout(safe(SOURCE, () => updateWinHeader(win)), 80);
        return;
    }
    // 2. Lorebook entry editor inside floating Lorebooks.
    if (pageId === LOREBOOK_PAGE && deps?.openLoreEntry?.()) {
        deps.closeLoreEntry?.();
        updateWinHeader(win);
        return;
    }
    // 3. Character editor inside floating Characters.
    if (pageId === 'rightNavHolder' && deps?.characterCardShown?.()) {
        deps.exitCharacterEditor?.();
        if (win.history[win.history.length - 1] === 'pt-character') {
            const prev = win.history.pop();
            navigateWindow(win, prev!, { pushHistory: false });
        } else {
            window.setTimeout(safe(SOURCE, () => updateWinHeader(win)), 80);
        }
        return;
    }
    // 4. Open section inside SillyTavern Settings / Formatting / Extensions.
    const nav = deps?.pageSections?.(pageId);
    if (nav?.current?.()) {
        if (pageId === 'user-settings-button' && win.history.length > 0) {
            nav.reset();
            const prev = win.history.pop();
            navigateWindow(win, prev!, { pushHistory: false });
            return;
        }
        nav.close();
        updateWinHeader(win);
        return;
    }
    // 5. Pop floating window's own history stack (e.g. Lorebook -> Lorebooks, Appearance -> Settings).
    if (win.history.length > 0) {
        const prev = win.history.pop();
        navigateWindow(win, prev!, { pushHistory: false });
    }
}

/** Brings a floating window to the top of the stack (and optionally un-collapses it). */
export function focusFloatingWindow(id: string | null | undefined, { uncollapse = false, pulse = false } = {}) {
    const win = wins.get(id!) ?? floatingWindowByTab(id);
    if (!win) return false;
    if (uncollapse && win.collapsed) win.collapsed = false;
    zOrder += 3;
    if (zOrder > MAX_Z_OFFSET) normalizeZOrder();
    else {
        win.z = BASE_Z + zOrder;
        applyWinGeometry(win);
    }
    focusedId = win.id;
    for (const candidate of wins.values()) {
        const isTop = candidate.id === win.id;
        candidate.frame.classList.toggle('pt-win--active', isTop);
        candidate.stContent?.classList.toggle('pt-win-drawer--active', isTop);
    }
    updateWinHeader(win);
    if (pulse) {
        win.frame.classList.remove('pt-win--pulse');
        void win.frame.offsetWidth;
        win.frame.classList.add('pt-win--pulse');
        window.setTimeout(safe(SOURCE, () => win.frame.classList.remove('pt-win--pulse')), 360);
    }
    return true;
}

export function isFloatingWindowOpen(id: string | null | undefined) {
    const resolved = resolveWindowPageId(id!);
    if (wins.has(id!) || (resolved && wins.has(resolved))) return true;
    for (const win of wins.values()) {
        if (win.currentPageId === id || (resolved && win.currentPageId === resolved) || win.tabId === id) return true;
    }
    return false;
}

function floatingWindowByTab(tabId: string | null | undefined) {
    for (const win of wins.values()) {
        if (win.tabId === tabId || win.id === tabId || win.currentPageId === tabId) return win;
    }
    return null;
}

export function floatingTabIds() {
    const set = new Set();
    for (const win of wins.values()) {
        set.add(win.tabId);
        const curTab = deps?.placeOf?.(win.currentPageId);
        if (curTab) set.add(curTab);
    }
    return set;
}

/** Re-renders open Pocket Tavern own-page windows in place (e.g. after theme/setting updates). */
export function refreshFloatingOwnWindows() {
    for (const win of wins.values()) {
        if (win.kind === 'own' && win.frame.isConnected) renderOwnWinBody(win);
    }
}

function showSnapGuide(mode: string | null, rect: Rect | null = null) {
    if (!snapGuide) {
        snapGuide = h('div', { class: 'pt-win-snap-guide', 'data-pt': '1', 'aria-hidden': 'true' });
        document.body.append(snapGuide);
    }
    if (!mode) {
        snapGuide.hidden = true;
        return;
    }
    snapGuide.hidden = false;
    snapGuide.dataset.mode = mode;
    let r = rect;
    if (mode === 'dock-left') {
        r = { x: railRight() + 4, y: 8, w: Math.min(380, Math.round(window.innerWidth * 0.28)), h: window.innerHeight - 16 };
        snapGuide.textContent = t('Dock to sidebar');
    } else if (mode === 'snap-right') {
        r = rightSnapRect();
        snapGuide.textContent = t('Snap to right');
    } else {
        snapGuide.textContent = '';
    }
    snapGuide.style.left = `${r!.x}px`;
    snapGuide.style.top = `${r!.y}px`;
    snapGuide.style.width = `${r!.w}px`;
    snapGuide.style.height = `${r!.h}px`;
}

function hideSnapGuide() {
    if (snapGuide) snapGuide.hidden = true;
}

function showDragGhost(x: number, y: number, label: string, iconName: string) {
    if (!dragGhost) {
        dragGhost = h('div', { class: 'pt-win-ghost', 'data-pt': '1', 'aria-hidden': 'true' });
        document.body.append(dragGhost);
    }
    dragGhost.hidden = false;
    dragGhost.replaceChildren(
        h('span', { class: 'pt-win-ghost-icon' }, [deps.ui(iconName || 'sliders')]),
        h('span', { class: 'pt-win-ghost-title', raw: label }),
        h('span', { class: 'pt-win-ghost-hint', text: 'Drop to open window' }),
    );
    moveDragGhost(x, y);
}

function moveDragGhost(x: number, y: number) {
    if (!dragGhost) return;
    dragGhost.style.transform = `translate3d(${Math.round(x + 14)}px, ${Math.round(y - 18)}px, 0)`;
}

function hideDragGhost() {
    if (dragGhost) dragGhost.hidden = true;
}

/** Opens (or focuses) a desktop floating window for any rail tab, Pocket Tavern page, or SillyTavern drawer. */
export function openFloatingWindow(rawId: string, opts: { snap?: 'right'; dropPoint?: { x: number; y: number } | null } = {}) {
    if (!deps?.active?.() || !deps?.isWide?.()) return null;
    const id = resolveWindowPageId(rawId);
    if (!id || id === TT_AGENT) return null;
    pickTauriTavernAgent(id);

    // Already open as a floating window? Focus, un-collapse, and reposition if dropped somewhere new.
    const existing = wins.get(id) ?? [...wins.values()].find(w => w.currentPageId === id);
    if (existing) {
        if (opts.snap === 'right') {
            Object.assign(existing, rightSnapRect(existing.w));
            saveWindowLayout(existing.id, existing);
        } else if (opts.dropPoint) {
            const next = clampRect({ x: opts.dropPoint.x - Math.round(existing.w * 0.35), y: opts.dropPoint.y - 22, w: existing.w, h: existing.h });
            Object.assign(existing, next);
            saveWindowLayout(existing.id, existing);
        }
        focusFloatingWindow(existing.id, { uncollapse: true, pulse: true });
        return existing;
    }

    const own = isOwnPage(id);
    const drawer = own ? null : deps.drawerById(id);
    const stContent = drawer?.querySelector(':scope > .drawer-content') ?? null;
    if (!own && !stContent) return null;

    // If this page is currently open in the docked sidebar, close the docked sidebar AND refresh the top bar
    // immediately so no leftover sidebar header lingers on the left!
    if (deps.currentPageId() === id) {
        if (own) deps.closeOwnPage(false);
        else deps.closePages();
        deps.refreshShell?.();
    } else if (stContent?.classList.contains('openDrawer')) {
        drawer!.querySelector(':scope > .drawer-toggle')?.click();
        deps.refreshShell?.();
    }

    const tabId = deps.placeOf(id);
    // If popped out from a nested sub-page (e.g. Lorebook editor, Settings -> Appearance), seed history with its root place.
    const initialHistory: string[] = [];
    if (tabId && tabId !== id && (isOwnPage(tabId) || deps.drawerById(tabId))) {
        if (tabId === 'pt-lorebooks' && !deps.lorebookUiOn()) {
            // World Info itself is the root when Lorebook UI is off.
        } else if (tabId === 'pt-extensions' && !deps.extensionDrawers().length) {
            // Extensions itself is the root.
        } else {
            initialHistory.push(tabId);
        }
    }

    const rect = opts.snap === 'right' ? rightSnapRect() : defaultRectFor(id, opts.dropPoint);

    const backBtn = h('button', {
        type: 'button',
        class: 'pt-win-btn pt-win-back pt-focus',
        'aria-label': t('Back'),
        title: t('Back'),
        hidden: true,
        onclick: () => handleWinBack(win),
    }, [deps.ui('arrow-left')]);

    const iconEl = h('span', { class: 'pt-win-icon', 'aria-hidden': 'true' });
    const titleEl = h('span', { class: 'pt-win-title' });

    const collapseBtn = h('button', {
        type: 'button',
        class: 'pt-win-btn pt-win-collapse pt-focus',
        'aria-label': t('Collapse window'),
        title: t('Collapse window'),
        'aria-expanded': 'true',
        onclick: () => {
            win.collapsed = !win.collapsed;
            applyWinGeometry(win);
            updateWinHeader(win);
        },
    }, [deps.ui('chevron-up')]);

    const dockBtn = h('button', {
        type: 'button',
        class: 'pt-win-btn pt-win-dock pt-focus',
        'aria-label': t('Dock to sidebar'),
        title: t('Dock to sidebar'),
        onclick: () => dockFloatingWindow(win.id),
    }, [deps.ui('panel-left')]);

    const closeBtn = h('button', {
        type: 'button',
        class: 'pt-win-btn pt-win-close pt-focus',
        'aria-label': t('Close'),
        title: t('Close'),
        onclick: () => closeFloatingWindow(win.id),
    }, [deps.ui('x')]);

    const bar = h('header', { class: 'pt-win-bar' }, [
        backBtn,
        iconEl,
        titleEl,
        h('div', { class: 'pt-win-controls' }, [collapseBtn, dockBtn, closeBtn]),
    ]);

    const ownBody = own ? h('div', { class: 'pt-win-body' }) : null;

    const resizeHandles = ['e', 's', 'w', 'se', 'sw'].map(dir => {
        const handle = h('div', { class: `pt-win-resize pt-win-resize--${dir}`, 'data-dir': dir, 'aria-hidden': 'true' });
        wireResize(handle, () => win, dir);
        return handle;
    });

    const frame = h('section', {
        class: `pt-win pt-win--${own ? 'own' : 'st'} pt-win--enter`,
        role: 'region',
        'data-pt': '1',
        'data-pt-win': id,
        'data-pt-win-page': id,
        lang: currentLang(),
        dir: isRtl() ? 'rtl' : 'ltr',
    }, [bar, ownBody, ...resizeHandles]);

    shieldFromDrawerAutoClose(frame);
    const win: FloatingWin = {
        id,
        currentPageId: id,
        tabId,
        kind: own ? 'own' : 'st',
        frame,
        bar,
        backBtn,
        iconEl,
        titleEl,
        collapseBtn,
        ownBody,
        stDrawer: null,
        stContent: null,
        stFocusListener: null,
        stClickListener: null,
        history: initialHistory,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        collapsed: false,
        z: BASE_Z,
    };

    frame.addEventListener('pointerdown', safe(SOURCE, () => focusFloatingWindow(win.id)), true);

    if (own && ownBody) {
        ownBody.addEventListener('click', safe(SOURCE, () => markClickSource(win)), true);
        renderOwnWinBody(win);
    } else if (stContent && drawer) {
        attachStDrawer(win, id, drawer, stContent);
    }

    wireTitlebarDrag(bar, win);
    bar.addEventListener('dblclick', safe(SOURCE, event => {
        if ((event.target as Element).closest('button')) return;
        win.collapsed = !win.collapsed;
        applyWinGeometry(win);
        updateWinHeader(win);
    }));

    wins.set(id, win);
    document.body.append(frame);
    updateWinHeader(win);
    focusFloatingWindow(id);
    syncDocumentClass();
    window.setTimeout(safe(SOURCE, () => frame.classList.remove('pt-win--enter')), 200);
    return win;
}

/** Closes one floating window and restores its SillyTavern drawer cleanly (never moving DOM nodes). */
export function closeFloatingWindow(id: string) {
    const win = wins.get(id) ?? [...wins.values()].find(w => w.currentPageId === id);
    if (!win) return false;
    wins.delete(win.id);
    detachStDrawer(win);
    win.frame.remove();
    if (focusedId === win.id) {
        const next = [...wins.values()].sort((a, b) => b.z - a.z)[0];
        focusedId = next?.id ?? null;
        if (next) focusFloatingWindow(next.id);
    }
    syncDocumentClass();
    return true;
}

/** Closes the topmost floating window (for Escape key). */
export function closeTopFloatingWindow() {
    if (!wins.size) return false;
    const top = (focusedId && wins.get(focusedId)) || [...wins.values()].sort((a, b) => b.z - a.z)[0];
    return top ? closeFloatingWindow(top.id) : false;
}

/** Snaps a floating window back into the docked left sidebar. */
function dockFloatingWindow(id: string) {
    const win = wins.get(id);
    if (!win) return false;
    const targetPage = win.currentPageId;
    clickSourceWin = null;
    closeFloatingWindow(win.id);
    deps?.openPage?.(targetPage);
    return true;
}

function wireTitlebarDrag(bar: HTMLElement, win: FloatingWin) {
    bar.addEventListener('pointerdown', safe(SOURCE, event => {
        if (event.button !== 0 || (event.target as Element).closest('button')) return;
        event.preventDefault();
        focusFloatingWindow(win.id);
        const startX = event.clientX;
        const startY = event.clientY;
        const origX = win.x;
        const origY = win.y;
        let snapMode: string | null = null;
        let raf = 0;
        let lastX = startX;
        let lastY = startY;

        document.documentElement.classList.add('pt-win-dragging');
        const paint = safe(SOURCE, () => {
            raf = 0;
            win.x = origX + (lastX - startX);
            win.y = origY + (lastY - startY);
            applyWinGeometry(win);
            if (lastX < SNAP_LEFT_X) {
                snapMode = 'dock-left';
                showSnapGuide('dock-left');
            } else if (lastX > window.innerWidth - SNAP_RIGHT_MARGIN) {
                snapMode = 'snap-right';
                showSnapGuide('snap-right');
            } else {
                snapMode = null;
                hideSnapGuide();
            }
        });

        const onMove = safe(SOURCE, e => {
            lastX = e.clientX;
            lastY = e.clientY;
            if (!raf) raf = requestAnimationFrame(paint);
        });
        const onUp = safe(SOURCE, () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            if (raf) cancelAnimationFrame(raf);
            document.documentElement.classList.remove('pt-win-dragging');
            hideSnapGuide();
            if (!wins.has(win.id)) return;
            if (snapMode === 'dock-left') {
                dockFloatingWindow(win.id);
                return;
            }
            if (snapMode === 'snap-right') {
                Object.assign(win, rightSnapRect(win.w));
                applyWinGeometry(win);
            }
            saveWindowLayout(win.id, win);
        });

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    }));
}

function wireResize(handle: HTMLElement, getWin: () => FloatingWin | null, dir: string) {
    handle.addEventListener('pointerdown', safe(SOURCE, event => {
        if (event.button !== 0) return;
        const win = getWin();
        if (!win || win.collapsed) return;
        event.preventDefault();
        event.stopPropagation();
        focusFloatingWindow(win.id);

        const startX = event.clientX;
        const startY = event.clientY;
        const orig = { x: win.x, y: win.y, w: win.w, h: win.h };
        const minX = railRight() + 8;
        let raf = 0;
        let curX = startX;
        let curY = startY;

        document.documentElement.classList.add('pt-win-dragging');
        const paint = safe(SOURCE, () => {
            raf = 0;
            const dx = curX - startX;
            const dy = curY - startY;
            let { x, y, w, h } = orig;
            if (dir.includes('e')) w = Math.max(MIN_W, orig.w + dx);
            if (dir.includes('s')) h = Math.max(MIN_H, orig.h + dy);
            if (dir.includes('w')) {
                const nextW = Math.max(MIN_W, orig.w - dx);
                const maxShift = orig.x - minX;
                const shift = Math.min(maxShift, nextW - orig.w);
                w = orig.w + shift;
                x = orig.x - shift;
            }
            win.x = x;
            win.y = y;
            win.w = w;
            win.h = h;
            applyWinGeometry(win);
        });

        const onMove = safe(SOURCE, e => {
            curX = e.clientX;
            curY = e.clientY;
            if (!raf) raf = requestAnimationFrame(paint);
        });
        const onUp = safe(SOURCE, () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            if (raf) cancelAnimationFrame(raf);
            document.documentElement.classList.remove('pt-win-dragging');
            if (wins.has(win.id)) saveWindowLayout(win.id, win);
        });

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    }));
}

/** Enables dragging a desktop rail tab outward onto the canvas to open it in a floating window. */
export function attachRailTabDrag(button: HTMLElement, tabId: string, label: string, iconName: string) {
    button.addEventListener('pointerdown', safe(SOURCE, event => {
        if (event.button !== 0 || !deps?.active?.() || !deps?.isWide?.()) return;
        const startX = event.clientX;
        const startY = event.clientY;
        let dragging = false;
        let snapMode: string | null = null;

        const onMove = safe(SOURCE, e => {
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!dragging) {
                if (Math.hypot(dx, dy) < 16) return;
                dragging = true;
                document.documentElement.classList.add('pt-win-dragging');
                showDragGhost(e.clientX, e.clientY, t(label), iconName);
            }
            moveDragGhost(e.clientX, e.clientY);
            const rEdge = railRight();
            if (e.clientX > window.innerWidth - SNAP_RIGHT_MARGIN) {
                snapMode = 'snap-right';
                showSnapGuide('snap-right');
            } else if (e.clientX > rEdge + 12) {
                snapMode = 'float';
                const preview = defaultRectFor(resolveWindowPageId(tabId)!, { x: e.clientX, y: e.clientY });
                showSnapGuide('float', preview);
            } else {
                snapMode = null;
                hideSnapGuide();
            }
        });

        const onUp = safe(SOURCE, e => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            if (!dragging) return;
            lastDragEndedAt = Date.now();
            document.documentElement.classList.remove('pt-win-dragging');
            hideDragGhost();
            hideSnapGuide();
            if (snapMode === 'snap-right') {
                openFloatingWindow(tabId, { snap: 'right' });
            } else if (snapMode === 'float') {
                openFloatingWindow(tabId, { dropPoint: { x: e.clientX, y: e.clientY } });
            }
        });

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    }));
}

/** Enables dragging an open desktop sidebar's header bar out onto the canvas to pop it into a window. */
export function attachSidebarHeaderDrag(headerEl: HTMLElement, getPageId: () => string | null) {
    headerEl.addEventListener('pointerdown', safe(SOURCE, event => {
        if (event.button !== 0 || !deps?.active?.() || !deps?.isWide?.()) return;
        const pageId = getPageId();
        if (!pageId) return;
        const btn = (event.target as Element).closest('button');
        if (btn && !btn.classList.contains('pt-ab-who')) return;
        const startX = event.clientX;
        const startY = event.clientY;
        let dragging = false;
        let snapMode: string | null = null;
        const spec = isOwnPage(pageId) ? pageSpec(pageId) : null;
        const drawer = spec ? null : deps.drawerById(pageId);
        const info = drawer ? deps.pageInfo(drawer) : null;
        const title = spec ? (typeof spec.rawTitle === 'function' ? spec.rawTitle() : t(spec.title)) : t(info?.title ?? 'Window');
        const icon = spec?.icon ?? info?.icon ?? 'sliders';

        const onMove = safe(SOURCE, e => {
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!dragging) {
                if (Math.hypot(dx, dy) < 20) return;
                dragging = true;
                document.documentElement.classList.add('pt-win-dragging');
                showDragGhost(e.clientX, e.clientY, title, icon);
            }
            moveDragGhost(e.clientX, e.clientY);
            if (e.clientX > window.innerWidth - SNAP_RIGHT_MARGIN) {
                snapMode = 'snap-right';
                showSnapGuide('snap-right');
            } else if (e.clientX > railRight() + 12) {
                snapMode = 'float';
                const preview = defaultRectFor(pageId, { x: e.clientX, y: e.clientY });
                showSnapGuide('float', preview);
            } else {
                snapMode = null;
                hideSnapGuide();
            }
        });

        const onUp = safe(SOURCE, e => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            if (!dragging) return;
            lastDragEndedAt = Date.now();
            document.documentElement.classList.remove('pt-win-dragging');
            hideDragGhost();
            hideSnapGuide();
            if (snapMode === 'snap-right') {
                openFloatingWindow(pageId, { snap: 'right' });
            } else if (snapMode === 'float') {
                openFloatingWindow(pageId, { dropPoint: { x: e.clientX, y: e.clientY } });
            }
        });

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    }));
}

/** Keeps floating windows clamped on viewport resize, or tears them down on phone / deactivation. */
export function syncFloatingWindows() {
    const want = !!deps?.active?.() && !!deps?.settings?.().appShell && !!deps?.isWide?.();
    if (!want) {
        teardownFloatingWindows();
        return;
    }
    if (!resizeHandler) {
        resizeHandler = safe(SOURCE, () => {
            for (const win of wins.values()) applyWinGeometry(win);
        });
        window.addEventListener('resize', resizeHandler);
    }
}

export function teardownFloatingWindows() {
    if (resizeHandler) {
        window.removeEventListener('resize', resizeHandler);
        resizeHandler = null;
    }
    for (const id of [...wins.keys()]) closeFloatingWindow(id);
    syncPromptPopupToWin(null);
    snapGuide?.remove();
    snapGuide = null;
    dragGhost?.remove();
    dragGhost = null;
    focusedId = null;
    clickSourceWin = null;
    document.documentElement.classList.remove('pt-has-wins', 'pt-win-dragging');
}
