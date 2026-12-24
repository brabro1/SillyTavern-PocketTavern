// TauriTavern (Darkatse/TauriTavern: SillyTavern as an app for phones and computers, issue #47). It loads Pocket Tavern as
// SillyTavern does. It updates itself, and its own settings sit behind a button at the end of SillyTavern's. What it draws and
// moves in its own way is put right in styles/compat/tauritavern.css, and chats listed without their origin in
// src/features/story.ts.
import { safe } from '../core/lifecycle.ts';
import { MAIN_API } from '../st/selectors.ts';

const SETTINGS_BUTTON = '#tauritavern_settings_button';

/** Whether Pocket Tavern runs inside TauriTavern. */
export const inTauriTavern = () => '__TAURITAVERN__' in window;

/** Opens TauriTavern's own settings, or null outside it. */
export function tauriTavernSettings(): (() => void) | null {
    if (!inTauriTavern() || !document.querySelector(SETTINGS_BUTTON)) return null;
    return () => document.querySelector(SETTINGS_BUTTON)?.click();
}

/** The corner of the message box that opens TauriTavern's own large editor. */
export const TAURITAVERN_EXPAND = '#send_textarea_expand';

/** What TauriTavern's Android app calls when Back is pressed: true when the page did something with it, false leaves the app. */
type BackHandler = () => boolean;
const host = () => window as unknown as { __TAURITAVERN_HANDLE_BACK__?: BackHandler };
let theirs: BackHandler | null = null;
let ours: BackHandler | null = null;

/**
 * Its Android app never tells the browser that Back was pressed. It asks this one function, which knows SillyTavern's screens
 * and closed the whole chat from any of Pocket Tavern's pages. While Pocket Tavern is on, `back` answers instead: true or
 * false, or null to leave it to TauriTavern (a dialog of its own). Put back when Pocket Tavern is turned off.
 */
export function followTauriTavernBack(back: (() => boolean | null) | null) {
    const at = host();
    if (!back) {
        // Someone else took it over since: theirs stays.
        if (theirs && at.__TAURITAVERN_HANDLE_BACK__ === ours) at.__TAURITAVERN_HANDLE_BACK__ = theirs;
        theirs = ours = null;
        return;
    }
    if (ours || typeof at.__TAURITAVERN_HANDLE_BACK__ !== 'function') return;
    const before = at.__TAURITAVERN_HANDLE_BACK__;
    theirs = before;
    const answer = safe('TauriTavern back', back) as () => boolean | null | undefined;
    ours = () => answer() ?? before();
    at.__TAURITAVERN_HANDLE_BACK__ = ours;
}

/** The status bar and the strip behind it are the app's: it paints them like the page when it is told that the page changed. */
export async function syncTauriTavernBars() {
    if (!inTauriTavern()) return;
    // The holder's class makes TauriTavern look again at the buttons it draws beside the page (styles/compat/tauritavern.css).
    document.getElementById('top-settings-holder')?.classList.toggle('pt-holder', document.documentElement.classList.contains('pt-on'));
    try {
        const { applyWindowBackdrop } = await import('/scripts/window-backdrop.js');
        applyWindowBackdrop();
    } catch { /* an older TauriTavern */ }
}

/**
 * Its "Panel Runtime" option (off at first) takes the inside of closed pages out of the document to save memory: the themes,
 * presets, lorebooks, backgrounds and extension settings that Pocket Tavern reads and sets from its own pages. The pages it
 * parks, with the panel of each. It also takes away the APIs you have not picked, which the first start connects to.
 */
const PARKED: Record<string, string> = {
    'panel:left-nav-panel': 'left-nav-panel',
    'panel:WorldInfo': 'WorldInfo',
    'panel:user-settings-block': 'user-settings-block',
    'panel:Backgrounds': 'Backgrounds',
    'tt:gate:rm_extensions_block:extension_containers': 'rm_extensions_block',
};
const API_GATE = 'tt:gate:rm_api_block:main_api:';
const APIS = ['openai', 'textgenerationwebui', 'koboldhorde', 'kobold', 'novel'];
interface PanelRuntime {
    register(slot: { id: string; initialVisible?: boolean }): void;
    setVisible(id: string, visible: boolean): void;
    reconcile(): void;
}
let release: (() => void) | null = null;

/** Keeps those pages in the document while Pocket Tavern is on, and hands them back to TauriTavern when it goes off. */
export function holdTauriTavernPanels(on: boolean) {
    if (!on) {
        release?.();
        release = null;
        return;
    }
    const runtime = (window as unknown as { __TAURITAVERN_PANEL_RUNTIME__?: PanelRuntime }).__TAURITAVERN_PANEL_RUNTIME__;
    if (release || typeof runtime?.setVisible !== 'function' || typeof runtime.register !== 'function') return;
    const { register, setVisible } = runtime;
    const held = (id: string) => Object.hasOwn(PARKED, id) || id.startsWith(API_GATE);
    /** A page TauriTavern has not registered yet (it does so once SillyTavern has started) is an error to it. */
    const show = (id: string, visible: boolean) => { try { setVisible(id, visible); } catch { /* not registered */ } };
    // Its own calls go through these two while Pocket Tavern is on.
    const ourRegister: typeof register = slot => register(held(slot.id) ? { ...slot, initialVisible: true } : slot);
    const ourSetVisible: typeof setVisible = (id, visible) => setVisible(id, visible || held(id));
    runtime.register = ourRegister;
    runtime.setVisible = ourSetVisible;
    for (const id of [...Object.keys(PARKED), ...APIS.map(api => API_GATE + api)]) show(id, true);
    runtime.reconcile();
    release = () => {
        if (runtime.register === ourRegister) runtime.register = register;
        if (runtime.setVisible === ourSetVisible) runtime.setVisible = setVisible;
        for (const [id, panel] of Object.entries(PARKED)) show(id, !!document.getElementById(panel)?.classList.contains('openDrawer'));
        const picked = document.querySelector<HTMLSelectElement>(MAIN_API)?.value;
        for (const api of APIS) show(API_GATE + api, api === picked);
        runtime.reconcile();
    };
}

/**
 * Its "Chat DOM Virtualization" option (off at first) keeps only the messages near the screen in the document, and has no Show
 * more. It brings any message itself: the message, or null outside this mode.
 */
export async function bringTauriTavernMessage(id: number): Promise<HTMLElement | null> {
    if (!inTauriTavern()) return null;
    const st = await import('/script.js') as unknown as { isBoundedChatSurfaceView?: () => boolean; jumpBoundedChatSurfaceToMessage?: (id: number) => HTMLElement | null };
    return st.isBoundedChatSurfaceView?.() ? st.jumpBoundedChatSurfaceToMessage?.(id) ?? null : null;
}

/** In that mode: only some of the chat's messages are on the page, with spacers for the rest. */
export const chatIsWindowed = (chat: HTMLElement) => inTauriTavern() && chat.getElementsByTagName('tt-chat-spacer').length > 0;

/**
 * Its agent (TauriTavern 2.5.1) lives inside SillyTavern's Formatting page and covers it: the page shows one or the other, and
 * the agent's own buttons change which. Pocket Tavern gives each a row and a page of its own (DESIGN.md → Key screens → AI):
 * TT_AGENT is the page's id while the agent shows, FORMATTING_PAGE while the formatting does.
 */
export const TT_AGENT = 'tt-agent';
export const FORMATTING_PAGE = 'advanced-formatting-button';
const AGENT_PANEL = 'AdvancedFormatting';
const agentButton = (name: 'advanced' | 'return') => document.querySelector(`#tt-assistant .ttia-${name}`);

/** Whether the agent is here: TauriTavern adds it a moment after the start, and older ones have none. */
export const hasTauriTavernAgent = () => !!agentButton('return');
export const tauriTavernAgentShown = () => hasTauriTavernAgent() && document.getElementById(AGENT_PANEL)?.dataset.ttAssistant === 'assistant';

/** Before one of the two pages opens: the agent or the formatting, by its own buttons. */
export function pickTauriTavernAgent(pageId: string | null | undefined) {
    if ((pageId !== TT_AGENT && pageId !== FORMATTING_PAGE) || !hasTauriTavernAgent()) return;
    const agent = pageId === TT_AGENT;
    if (agent !== tauriTavernAgentShown()) agentButton(agent ? 'return' : 'advanced')?.click();
}

let agentWatch: MutationObserver | null = null;
/** Calls `changed` when the agent arrives and when the page changes from one to the other. Null stops, with the page as TauriTavern starts it. */
export function watchTauriTavernAgent(changed: (() => void) | null) {
    if (!changed) {
        if (!agentWatch) return;
        agentWatch.disconnect();
        agentWatch = null;
        pickTauriTavernAgent(TT_AGENT);
        return;
    }
    const panel = document.getElementById(AGENT_PANEL);
    if (agentWatch || !panel || !inTauriTavern()) return;
    const state = () => (hasTauriTavernAgent() ? panel.dataset.ttAssistant : undefined);
    let before = state();
    const look = safe('TauriTavern agent', () => {
        const mount = document.getElementById('tt-assistant');
        // Its buttons are drawn a moment after its place is made.
        if (mount && !hasTauriTavernAgent()) agentWatch?.observe(mount, { childList: true });
        if (state() === before) return;
        before = state();
        changed();
    });
    agentWatch = new MutationObserver(look);
    agentWatch.observe(panel, { childList: true, attributes: true, attributeFilter: ['data-tt-assistant'] });
    look();
}
