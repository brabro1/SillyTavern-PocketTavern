// Pocket Tavern's parts of SillyTavern's message box (DESIGN.md → Message box): your persona as a chip at the start,
// the tabs arrow, `+` and the context ring at the end beside Send, the box's height kept for the chat (and, docked
// on desktop, the bar's surface), and Guided Generations' button. SillyTavern's own box and buttons stay in place.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { endInputHistoryBrowse } from '../compat/input-history.ts';
import { syncGuided } from '../compat/guided-generations.ts';
import { openContextSheet, renderMeter } from '../features/context-ring.ts';
import { CHAT, SEND_FORM_RIGHT } from '../st/selectors.ts';
import { safe } from '../core/lifecycle.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'message box';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'buzz' | 'context' | 'settings' | 'shell' | 'ui' | 'buildMicButton' | 'buildPlusButton' | 'currentPersona' | 'openPersonaChooser' | 'syncTabsButton' | 'teardownVoice'> = null!;

export function setupMessageBox(supplied: typeof deps) {
    deps = supplied;
}

/**
 * The message box is one floating rounded box: the text on top, and a row of
 * tools along its bottom. Pocket Tavern adds two things to that row: your
 * persona (picture and name, tap to switch) and a ring that fills as the
 * context fills (tap it for what is in there).
 */
/** SillyTavern's personas module, or null when it could not load. */
type PersonasModule = typeof import('/scripts/personas.js');

export const composer = {
    persona: null as HTMLButtonElement | null,
    ring: null as HTMLElement | null,
    plus: null as HTMLElement | null,
    mic: null as HTMLElement | null,
    tabs: null as HTMLButtonElement | null,
    personas: null as Promise<PersonasModule | null> | null,
    formObserver: null as ResizeObserver | null,
    dockBar: null as HTMLElement | null,
    formStyle: null as HTMLStyleElement | null,
};

/** Elements that read --pt-form-h (non-inheriting @property so typing never restyles #chat's messages). */
const FORM_HEIGHT_TARGETS = [CHAT, '.pt-jump', '.pt-typing-pill', '#pt-format-bar', '.pt-scene-panel'].map(target => `html.pt-chat ${target}`).join(', ');

function setFormHeightVar(height: number | null) {
    if (height === null) {
        composer.formStyle?.remove();
        composer.formStyle = null;
        return;
    }
    if (!composer.formStyle || !composer.formStyle.isConnected) {
        composer.formStyle?.remove();
        composer.formStyle = h('style', { id: 'pt-form-h-var' });
        composer.formStyle.textContent = `${FORM_HEIGHT_TARGETS} { --pt-form-h: 84px; }`;
        document.head.append(composer.formStyle);
    }
    const rule = composer.formStyle.sheet?.cssRules[0] as CSSStyleRule | undefined;
    const next = `${height}px`;
    if (rule && rule.style.getPropertyValue('--pt-form-h') !== next) rule.style.setProperty('--pt-form-h', next);
}

/** SillyTavern's personas module, loaded once; it knows the current persona. */
export function loadPersonasModule() {
    composer.personas ??= import('/scripts/personas.js').catch(() => null);
    return composer.personas;
}

export function personaName(avatar: string | number) {
    return deps.context().powerUserSettings?.personas?.[avatar] || deps.context().name1 || '';
}

export function personaPicture(avatar: string | number | boolean) {
    return avatar ? `/thumbnail?type=persona&file=${encodeURIComponent(avatar)}` : 'img/user-default.png';
}

export async function updatePersonaButton() {
    const button = composer.persona;
    if (!button) return;
    const module = await loadPersonasModule();
    const avatar = module?.user_avatar || deps.currentPersona();
    const name = personaName(avatar);
    const img = button.querySelector('img')!;
    const src = personaPicture(avatar);
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    // Set as plain text: a persona's name is never translated.
    button.querySelector('.pt-persona-name')!.textContent = name;
    button.setAttribute('aria-label', name ? t('You are {name}. Tap to switch persona.', { name }) : t('Switch persona'));
}

function buildContextRing() {
    const ring = h('button', {
        type: 'button',
        class: 'pt-ctx-ring pt-ctx-empty',
        onclick: event => {
            deps.buzz(6);
            openContextSheet(event.currentTarget);
        },
    }, [h('span', { class: 'pt-ctx-num', 'aria-hidden': 'true' })]);
    ring.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="pt-ctx-track" cx="18" cy="18" r="15"/><circle class="pt-ctx-fill" cx="18" cy="18" r="15" pathLength="100"/></svg>');
    return ring;
}

/**
 * The message box floats over the chat, so the chat scrolls behind it. Its
 * height (it grows as you type) is kept in --pt-form-h: the chat leaves that
 * much room at the bottom, and the jump button sits just above it.
 */
function watchFormHeight(on: boolean) {
    const sheld = document.getElementById('sheld');
    const form = document.getElementById('form_sheld');
    if (!on || !sheld || !form || !('ResizeObserver' in window)) {
        composer.formObserver?.disconnect();
        composer.formObserver = null;
        sheld?.style.removeProperty('--pt-form-h');
        setFormHeightVar(null);
        composer.dockBar?.remove();
        composer.dockBar = null;
        return;
    }
    // Docked on desktop: the bar's surface along the bottom of the whole chat area. SillyTavern's chat column
    // clips anything reaching out of it, so the surface is a layer of its own behind the column, as tall as
    // the box (styles/views/docked.css → Docked on desktop; only shown there).
    if (!composer.dockBar || !composer.dockBar.isConnected) {
        composer.dockBar?.remove();
        composer.dockBar = h('div', { id: 'pt_dock_bar', class: 'pt-dock-bar', 'aria-hidden': 'true', hidden: true });
        document.body.append(composer.dockBar);
    }
    if (composer.formObserver) return;
    let last = -1;
    composer.formObserver = new ResizeObserver(safe(SOURCE, () => {
        const height = Math.round(form.offsetHeight);
        if (height === last) return;
        const chat = document.querySelector(CHAT);
        // Stay at the newest message when the box grows or shrinks.
        const atBottom = chat && chat.scrollHeight - chat.scrollTop - chat.clientHeight < 40;
        last = height;
        // Written on the next frame, outside the size notification (Safari warned about a loop otherwise).
        requestAnimationFrame(safe(SOURCE, () => {
            setFormHeightVar(height);
            if (composer.dockBar) {
                composer.dockBar.style.setProperty('height', `${height}px`);
                // No box (no chat open, or a page over it): no bar.
                composer.dockBar.hidden = !height;
            }
            if (atBottom) chat.scrollTo(0, chat.scrollHeight);
        }));
    }));
    composer.formObserver.observe(form);
}

export function syncComposer() {
    const left = document.getElementById('leftSendForm');
    const right = document.querySelector(SEND_FORM_RIGHT);
    const want = deps.active() && deps.settings().chatStyle && left && right;
    watchFormHeight(!!want);
    if (!want || !deps.settings().contextMeter) {
        composer.ring?.remove();
        composer.ring = null;
    }
    if (!want || !deps.settings().appShell || !deps.settings().hideTabsInChat) {
        composer.tabs?.remove();
        composer.tabs = null;
    }
    if (!want || deps.settings().personaButton === false) {
        composer.persona?.remove();
        composer.persona = null;
    }
    if (!want || !deps.settings().voiceInput) {
        composer.mic?.remove();
        composer.mic = null;
        deps.teardownVoice?.();
    }
    if (!want) {
        composer.plus?.remove();
        composer.plus = null;
        endInputHistoryBrowse();
        syncGuided();
        return;
    }
    if (deps.settings().personaButton !== false && (!composer.persona || !composer.persona.isConnected)) {
        composer.persona?.remove();
        composer.persona = h('button', {
            type: 'button',
            class: 'pt-persona-chip',
            title: 'Switch persona',
            onclick: () => {
                deps.buzz(6);
                deps.openPersonaChooser();
            },
        }, [h('img', { class: 'pt-persona-img', alt: '' }), h('span', { class: 'pt-persona-name' })]);
        left.prepend(composer.persona);
    }
    if (deps.settings().appShell && deps.settings().hideTabsInChat) {
        if (!composer.tabs || !composer.tabs.isConnected) {
            composer.tabs?.remove();
            composer.tabs = h('button', {
                type: 'button',
                class: 'pt-tabs-btn',
                'aria-controls': 'pt-tabbar',
                onclick: () => {
                    deps.buzz(6);
                    deps.shell()?.toggleTabs();
                },
            }, [deps.ui('chevron-up')]);
        }
        if (left.firstElementChild !== composer.tabs) left.prepend(composer.tabs);
        deps.syncTabsButton();
    }
    if (deps.settings().contextMeter && (!composer.ring || !composer.ring.isConnected)) {
        composer.ring?.remove();
        composer.ring = buildContextRing();
        right.prepend(composer.ring);
    }
    // + and mic sit before the ring: persona, the field, +, mic, the ring, Send (DESIGN.md → Message box).
    if (deps.settings().voiceInput && deps.buildMicButton) {
        if (!composer.mic || !composer.mic.isConnected) composer.mic = deps.buildMicButton();
        const micBefore = composer.ring?.parentElement === right ? composer.ring : right.firstElementChild;
        if (composer.mic.nextElementSibling !== micBefore || composer.mic.parentElement !== right) right.insertBefore(composer.mic, micBefore);
    }
    if (!composer.plus || !composer.plus.isConnected) composer.plus = deps.buildPlusButton();
    const plusBefore = composer.mic?.parentElement === right
        ? composer.mic
        : (composer.ring?.parentElement === right ? composer.ring : right.firstElementChild);
    if (composer.plus.nextElementSibling !== plusBefore || composer.plus.parentElement !== right) right.insertBefore(composer.plus, plusBefore);
    updatePersonaButton();
    renderMeter();
    syncGuided();
}
