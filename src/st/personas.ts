// The Personas page (DESIGN.md → Personas): SillyTavern's persona screen with two tabs (All personas, Edit name),
// picture cards with In use and the default's crown, the list's tools in one row with ⋯, and the current
// persona's picture beside its name. Styles in styles/st/personas.css. Nothing of SillyTavern's moves.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { PERSONA_LIST } from './selectors.ts';
import { createOffered, improveOffered } from '../features/create-options.ts';
import type { AppDeps } from '../core/deps.ts';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'MenuSheet' | 'active' | 'closeSheet' | 'context' | 'openCreate' | 'openImprove' | 'settings' | 'showSheet' | 'ui' | 'updatePersonaButton'> = null!;

export function setupPersonas(supplied: typeof deps) {
    deps = supplied;
}

const ui = (...args: Parameters<typeof deps.ui>) => deps.ui(...args);
const showSheet = (...args: Parameters<typeof deps.showSheet>) => deps.showSheet(...args);
const closeSheet = (immediate: boolean | undefined) => deps.closeSheet(immediate);
/** The observer that follows the list and the name. */
const persona = { observer: null as MutationObserver | null, onCardPick: null as ((event: Event) => void) | null, listEl: null as HTMLElement | null, skipLock: false };

/** The current persona's tools get a short label under their icon, like a character card's. */
const PERSONA_TOOLS = [
    ['#persona_rename_button', 'Rename'],
    ['#sync_name_button', 'Sync name'],
    ['#persona_lore_button', 'Lore'],
    ['#persona_set_image_button', 'Picture'],
    ['#persona_duplicate_button', 'Duplicate'],
    ['#persona_delete_button', 'Delete'],
];

export function syncPersonaTabs() {
    const block = document.getElementById('persona-management-block');
    let bar = document.getElementById('pt_persona_tabs');
    const want = deps.active() && deps.settings().touchSizing && block;
    // With the new character pages on, personas look like them: picture cards and a card with labeled tools.
    const look = !!(want && deps.settings().charPage);
    document.documentElement.classList.toggle('pt-personapage', look);
    for (const [selector, label] of PERSONA_TOOLS) {
        const button = document.querySelector(selector);
        const tag = button?.querySelector(':scope > .pt-btn-label');
        if (look && button && !tag) button.append(h('span', { class: 'pt-btn-label', text: label }));
        else if (!look) tag?.remove();
    }
    if (!look) document.querySelectorAll('#user_avatar_block :is(.pt-default-badge, .pt-in-use, .pt-persona-edit-btn)').forEach(node => node.remove());
    syncPersonaTools(!!want);
    if (!want) {
        bar?.remove();
        document.querySelectorAll('#user_avatar_block .pt-persona-edit-btn').forEach(node => node.remove());
        document.querySelectorAll('#persona_controls :is(.pt-persona-face, .pt-persona-edit-title)').forEach(node => node.remove());
        block?.classList.remove('pt-persona-split', 'pt-persona-edit');
        persona.observer?.disconnect();
        persona.observer = null;
        if (persona.listEl && persona.onCardPick) persona.listEl.removeEventListener('click', persona.onCardPick);
        persona.listEl = null;
        persona.onCardPick = null;
        return;
    }
    if (!bar) {
        const tab = (mode: string, label: string) => h('button', {
            type: 'button',
            role: 'tab',
            class: 'pt-segment pt-seg pt-focus',
            'data-mode': mode,
            onclick: () => {
                block.classList.toggle('pt-persona-edit', mode === 'edit');
                updatePersonaTabs();
                block.closest('.drawer-content')?.scrollTo?.({ top: 0 });
            },
        }, [h('span', { class: 'pt-seg-text', text: label })]);
        bar = h('div', { id: 'pt_persona_tabs', class: 'pt-segments pt-persona-tabs', role: 'tablist' }, [
            tab('list', 'All personas'),
            tab('edit', 'Edit current'),
        ]);
        block.before(bar);
        block.classList.add('pt-persona-split');
        // The list re-renders when you pick someone, and the name changes with it.
        persona.observer = new MutationObserver(safe('personas', updatePersonaTabs));
        const name = document.getElementById('your_name');
        const list = document.getElementById('user_avatar_block');
        if (name) persona.observer.observe(name, { childList: true, characterData: true, subtree: true });
        if (list) {
            persona.observer.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
            // Picking a persona card while in a chat keeps that persona locked to the chat.
            persona.onCardPick = safe('personas', event => {
                if (persona.skipLock) {
                    persona.skipLock = false;
                    return;
                }
                if (!deps.active() || (event.target as Element).closest('.pt-persona-edit-btn')) return;
                const card = (event.target as Element).closest('.avatar-container[data-avatar-id]');
                if (!card) return;
                const context = deps.context();
                if (context.getCurrentChatId?.() === undefined) return;
                window.setTimeout(safe('personas', async () => {
                    const mod = await import('/scripts/personas.js').catch(() => null);
                    if (typeof mod?.setPersonaLockState === 'function' && deps.context().getCurrentChatId?.() !== undefined) {
                        await mod.setPersonaLockState(true, 'chat');
                        await deps.context().saveMetadata?.();
                    }
                    deps.updatePersonaButton?.();
                }), 120);
            });
            persona.listEl = list;
            list.addEventListener('click', persona.onCardPick);
        }
    }
    updatePersonaTabs();
}

/**
 * The persona list's tools in one row (DESIGN.md → Personas): ⋯ holds Usage stats, Backup, Restore and Grid view
 * (SillyTavern's own buttons, pressed hidden), and the page controls show only when there is more than one page.
 */
function syncPersonaTools(want: boolean) {
    let more = document.getElementById('pt_persona_more');
    const grid = document.getElementById('persona_grid_toggle');
    if (!want || !grid) {
        more?.remove();
        document.getElementById('persona_pagination_container')?.classList.remove('pt-one-page');
        return;
    }
    if (!more) {
        more = h('button', { type: 'button', id: 'pt_persona_more', class: 'pt-icon-button pt-focus pt-press', 'aria-label': 'More actions', title: 'More actions', onclick: () => openPersonaTools(more) }, [ui('ellipsis', 'pt-icon-button-icon')]);
        grid.after(more);
    }
    markPersonaPages();
}

/** Page controls only when the personas do not fit on one page. */
function markPersonaPages() {
    const pages = document.getElementById('persona_pagination_container');
    if (!pages) return;
    const total = Object.keys(deps.context().powerUserSettings?.personas ?? {}).length;
    const perPage = Number(pages.querySelector('select')?.value) || Infinity;
    pages.classList.toggle('pt-one-page', total <= perPage);
}

function openPersonaTools(anchor: HTMLElement | null) {
    const press = (selector: string) => () => {
        closeSheet(true);
        document.querySelector(selector)?.click();
    };
    const gridOn = !!document.querySelector('#user_avatar_block.gridView');
    const using = document.querySelector(`${PERSONA_LIST} .avatar-container.selected`)?.dataset.avatarId;
    showSheet(new deps.MenuSheet({
        title: t('Personas'),
        anchor,
        fill: body => body.append(listGroup({ rows: [
            createOffered() ? listRow({ title: 'Create with help', subtitle: 'Your idea, drafted part by part', icon: 'sprout', end: 'none', onClick: () => {
                closeSheet(true);
                deps.openCreate('persona');
            } }) : null,
            using && improveOffered() ? listRow({ title: 'Improve with help', subtitle: 'The persona you use now, made better', icon: 'sprout', end: 'none', onClick: () => {
                closeSheet(true);
                deps.openImprove('persona', using);
            } }) : null,
            listRow({ title: 'Usage stats', subtitle: 'How much each persona has written', icon: 'chart', end: 'none', onClick: press('#persona-management-button .user_stats_button') }),
            listRow({ title: 'Backup', subtitle: 'Save every persona to a file', icon: 'file-export', end: 'none', onClick: press('#personas_backup') }),
            listRow({ title: 'Restore', subtitle: 'Bring personas back from a backup file', icon: 'file-import', end: 'none', onClick: press('#personas_restore') }),
            listRow({ title: gridOn ? 'List view' : 'Grid view', subtitle: 'How the personas are shown', icon: gridOn ? 'list' : 'grid', end: 'none', onClick: press('#persona_grid_toggle') }),
        ] })),
    }));
}

function updatePersonaTabs() {
    const block = document.getElementById('persona-management-block');
    const bar = document.getElementById('pt_persona_tabs');
    if (!block || !bar) return;
    markPersonaPages();
    const editing = block.classList.contains('pt-persona-edit');
    const name = document.getElementById('your_name')?.textContent?.trim();
    for (const button of bar.querySelectorAll('.pt-seg')) {
        const on = (button.dataset.mode === 'edit') === editing;
        button.classList.toggle('pt-seg-on', on);
        button.setAttribute('aria-selected', String(on));
        if (button.dataset.mode === 'edit') {
            const label = name && name !== '[Persona Name]' ? t('Edit {name}', { name }) : t('Edit current');
            const text = button.querySelector('.pt-seg-text')!;
            if (text.textContent !== label) text.textContent = label;
        }
    }
    // Picture cards: a crown on your default persona (SillyTavern only rings its picture in gold).
    if (document.documentElement.classList.contains('pt-personapage')) {
        for (const card of document.querySelectorAll('#user_avatar_block .avatar-container')) {
            // The persona in use says so.
            const inUse = card.querySelector(':scope > .pt-in-use');
            if (card.classList.contains('selected') && !inUse) card.append(h('span', { class: 'pt-in-use', text: 'In use' }));
            else if (!card.classList.contains('selected')) inUse?.remove();
            const badge = card.querySelector(':scope > .pt-default-badge');
            const isDefault = card.classList.contains('default_persona');
            if (isDefault && !badge) card.append(h('span', { class: 'pt-default-badge', title: t('Default persona'), 'aria-label': t('Default persona') }, [ui('crown')]));
            else if (!isDefault && badge) badge.remove();
            // Direct Edit action on every persona card: selects the persona if needed and opens its editor.
            if (!card.querySelector(':scope > .pt-persona-edit-btn')) {
                const editBtn = h('button', {
                    type: 'button',
                    class: 'pt-persona-edit-btn pt-focus pt-press',
                    'aria-label': t('Edit persona'),
                    title: t('Edit persona'),
                    onclick: event => {
                        event.stopPropagation();
                        if (!card.classList.contains('selected')) {
                            persona.skipLock = true;
                            card.click();
                            window.setTimeout(() => { persona.skipLock = false; }, 0);
                        }
                        window.setTimeout(safe('personas', () => {
                            block.classList.add('pt-persona-edit');
                            updatePersonaTabs();
                            block.closest('.drawer-content')?.scrollTo?.({ top: 0 });
                        }), 40);
                    },
                }, [ui('pencil')]);
                card.append(editBtn);
            }
        }
    }
    // The current persona's picture next to its name (fall back to thumbnail URL if filtered/paginated out).
    const controls = document.getElementById('persona_controls');
    const selectedSrc = document.querySelector('#user_avatar_block .avatar-container.selected img')?.getAttribute('src');
    const fallbackAvatar = globalThis.user_avatar;
    const src = selectedSrc || (fallbackAvatar ? `/thumbnail?type=persona&file=${encodeURIComponent(fallbackAvatar)}` : '');
    if (controls) {
        let face = controls.querySelector('.pt-persona-face');
        if (!face) {
            face = h('span', { class: 'pt-persona-face', 'aria-hidden': 'true' }, [h('img', { alt: '' })]);
            controls.prepend(face);
        }
        const img = face.querySelector('img')!;
        face.hidden = !src;
        if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
        // Its optional title (Rename → Persona Title) under the name, in full.
        const avatarId = document.querySelector('#user_avatar_block .avatar-container.selected')?.dataset.avatarId || fallbackAvatar;
        const title = String(deps.context().powerUserSettings?.persona_descriptions?.[avatarId as string]?.title ?? '').trim();
        const nameEl = document.getElementById('your_name');
        let titleEl = controls.querySelector('.pt-persona-edit-title');
        if (title && nameEl) {
            if (!titleEl) titleEl = h('div', { class: 'pt-persona-edit-title', dir: 'auto' });
            if (titleEl.previousElementSibling !== nameEl) nameEl.after(titleEl);
            if (titleEl.textContent !== title) titleEl.textContent = title;
        } else {
            titleEl?.remove();
        }
    }
    deps.updatePersonaButton?.();
}
