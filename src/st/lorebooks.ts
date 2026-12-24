// Lorebooks while Pocket Tavern is on (DESIGN.md → Key screens → Lorebooks): the lorebook picker and its sheet
// (also used for long dropdowns), the Lorebooks shortcut under +, what the Lorebooks page (src/views/lorebooks.ts)
// reads and opens, the World Info page as a lorebook's page or as Activation settings, and entry cards with
// keyword chips. SillyTavern's nodes are marked, restyled (styles/st/lorebooks.css) and pressed, never moved.
// Moved here from the 2.x app (M5); every callback it hands out goes through safe()
// (src/core/lifecycle.ts).
import { t } from '../core/i18n.ts';
import { h, mark } from '../core/dom.ts';
import { overlayHead, wireOverlay } from '../shell/overlay.ts';
import { bookWaiting, flushBook, refreshNativeEditor } from '../features/lore/book.ts';
import { refreshOwnPage } from '../shell/page.ts';
import { isFloatingWindowOpen, syncFloatingWindowHeaders } from '../shell/windows.ts';
import { LOREBOOK_PAGE } from '../views/lorebooks.ts';
import { CHARACTER_LORE_BUTTON, CHAT_LORE_BUTTON, PERSONA_LORE_BUTTON } from './selectors.ts';
import { safe } from '../core/lifecycle.ts';

import type { AppDeps } from '../core/deps.ts';
import type { SheetLike } from '../shell/sheet.ts';
const SOURCE = 'lorebooks';

/**
 * What start-up hands over (src/core/wiring.ts) (set once by setupLorebookScreens()).
 */
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: { lorePagesOn: () => boolean; openLorePage: (name: string) => unknown; loreListChanged: () => void } & Pick<AppDeps, '$j' | 'active' | 'closeSheet' | 'ctx' | 'currentPageId' | 'highlight' | 'icon' | 'lorebookUiOn' | 'normalizeText' | 'openPage' | 'scheduleHistorySync' | 'settings' | 'sheet' | 'shell' | 'showSheet' | 'syncEditorState' | 'wireOnce'> = null!;

export function setupLorebookScreens(supplied: typeof deps) {
    deps = supplied;
}

const $j = (...args: Parameters<typeof deps.$j>) => deps.$j(...args);
const closeSheet = (...args: Parameters<typeof deps.closeSheet>) => deps.closeSheet(...args);
const ctx = (...args: Parameters<typeof deps.ctx>) => deps.ctx(...args);
const currentPageId = (...args: Parameters<typeof deps.currentPageId>) => deps.currentPageId(...args);
const highlight = (...args: Parameters<typeof deps.highlight>) => deps.highlight(...args);
const icon = (...args: Parameters<typeof deps.icon>) => deps.icon(...args);
const normalizeText = (...args: Parameters<typeof deps.normalizeText>) => deps.normalizeText(...args);
const openPage = (...args: Parameters<typeof deps.openPage>) => deps.openPage(...args);
const scheduleHistorySync = (...args: Parameters<typeof deps.scheduleHistorySync>) => deps.scheduleHistorySync(...args);
const showSheet = (...args: Parameters<typeof deps.showSheet>) => deps.showSheet(...args);
const syncEditorState = (...args: Parameters<typeof deps.syncEditorState>) => deps.syncEditorState(...args);
const wireOnce = (...args: Parameters<typeof deps.wireOnce>) => deps.wireOnce(...args);

/** How a picker reads: its select, single or multi, words, and whether it shows badges or a clear button. */
type PickerConfig = {
    selector: string;
    kind: string;
    title: string;
    subtitle: string;
    emptyLabel?: string;
    buttonLabel?: string;
    editable?: boolean;
    badges?: boolean;
    noneLabel?: string;
    context?: string;
    clearable?: boolean;
    placeholder?: string;
    searchLabel?: string;
    noun?: string;
};

/** Selects that get the lorebook picker. `kind` mirrors the underlying control. */
const LOREBOOK_TARGETS: PickerConfig[] = [
    {
        selector: '#world_info',
        kind: 'multi',
        title: 'Global lorebooks',
        subtitle: 'Global: applies to every chat',
        emptyLabel: 'No lorebooks active',
        buttonLabel: 'Choose lorebooks',
        editable: true,
        badges: true,
    },
    {
        selector: '.character_world_info_selector',
        kind: 'single',
        title: 'Primary lorebook',
        subtitle: 'Linked to this character and exported with the card',
        noneLabel: 'None',
        context: 'character',
        clearable: true,
    },
    {
        selector: '.character_extra_world_info_selector',
        kind: 'multi',
        title: 'Additional lorebooks',
        subtitle: 'Linked to this character, not exported with the card',
        emptyLabel: 'No additional lorebooks',
        buttonLabel: 'Choose lorebooks',
        context: 'character',
    },
    {
        selector: '.chat_world_info_selector',
        kind: 'single',
        title: 'Chat lorebook',
        subtitle: 'Bound to this chat only',
        noneLabel: 'None',
        clearable: true,
    },
    {
        selector: '.persona_world_info_selector',
        kind: 'single',
        title: 'Persona lorebook',
        subtitle: 'Linked to your active persona',
        noneLabel: 'None',
        clearable: true,
    },
    {
        selector: '#world_editor_select',
        kind: 'single',
        title: 'Open lorebook',
        subtitle: 'Pick a lorebook to view and edit',
        noneLabel: 'Close editor',
        placeholder: 'Pick a lorebook to edit',
    },
];

const LONG_SELECT_MIN_OPTIONS = 14;
const LONG_SELECT_EXCLUDE = '.pt-native-hidden, .template_element select, #pt-sheet select, .select2-hidden-accessible, select[multiple]';
const pickers: Map<HTMLSelectElement, Picker> = new Map();
let scanTimer = 0;
let domObserver: MutationObserver | null = null;
// ------------------------------------------------------------ picker model

/** One option of the select. */
type Item = { index: number; value: string; text: string; selected: boolean; isNone: boolean };
/** The books the chat and the character use, for the badges in the global list. */
type BadgeContext = { chatBook: unknown; charBook: unknown };

class Picker {
    declare onChange: () => void;
    declare optionObserver: MutationObserver | null;
    declare root: HTMLElement | null;
    declare isLong: boolean;
    declare multi: boolean;
    declare config: PickerConfig;
    declare select: HTMLSelectElement;
    constructor(select: HTMLSelectElement, config: PickerConfig) {
        this.select = select;
        this.config = config;
        this.multi = config.kind === 'multi';
        this.isLong = config.selector === '*';
        this.root = null;
        this.optionObserver = null;
        this.onChange = () => this.render();
        this.build();
    }

    build() {
        const { select } = this;
        this.root = h('div', { class: `pt-picker ${this.multi ? 'pt-picker-multi' : 'pt-picker-single'}`, 'data-pt': '1' });
        const anchor = select.nextElementSibling?.classList.contains('select2') ? select.nextElementSibling : select;
        anchor.after(this.root);
        mark(select, 'pt-native-hidden');
        $j()(select).on('change.pt', safe(SOURCE, this.onChange));
        this.optionObserver = new MutationObserver(safe(SOURCE, () => this.render()));
        this.optionObserver!.observe(select, { childList: true, subtree: true, characterData: true });
        this.render();
    }

    destroy() {
        $j()(this.select).off('change.pt', this.onChange);
        this.optionObserver?.disconnect();
        this.root?.remove();
        this.select.classList.remove('pt-native-hidden');
        if (deps.sheet()?.picker === this) closeSheet();
    }

    items(): Item[] {
        return Array.from(this.select.options).map((option, index) => {
            const isNone = option.value === '';
            return {
                index,
                value: option.value,
                text: this.cleanText(option, isNone),
                selected: option.selected,
                isNone,
            };
        }).filter(item => !(this.multi && item.isNone));
    }

    cleanText(option: HTMLOptionElement, isNone: boolean) {
        const raw = (option.textContent ?? '').trim();
        if (!isNone) return raw;
        return this.config.noneLabel ?? (raw.replace(/^[-–—\s]+|[-–—\s]+$/g, '') || 'None');
    }

    get title() {
        const scope = this.select.closest('.character_world');
        const name = scope?.querySelector('.character_name')?.textContent?.trim();
        const base = t(this.config.title);
        return name && this.config.context === 'character' ? `${base} · ${name}` : base;
    }

    selectedItems() {
        return this.items().filter(item => item.selected && !item.isNone);
    }

    realBookCount() {
        return this.items().filter(item => !item.isNone).length;
    }

    /** Applies a selection through the original control. */
    commit(index: number, selected: boolean) {
        const option = this.select.options[index];
        if (!option) return;
        if (this.multi) {
            option.selected = selected;
        } else {
            this.select.selectedIndex = index;
        }
        this.select.dispatchEvent(new Event('change', { bubbles: true }));
    }

    clearAll() {
        let changed = false;
        for (const option of this.select.options) {
            if (option.selected) {
                option.selected = false;
                changed = true;
            }
        }
        if (changed) this.select.dispatchEvent(new Event('change', { bubbles: true }));
    }

    render() {
        if (!this.root) return;
        const root = this.root;
        root.replaceChildren();
        const items = this.items();
        const selected = items.filter(item => item.selected && !item.isNone);
        const total = items.filter(item => !item.isNone).length;

        if (this.multi) {
            root.append(this.renderChips(selected));
            const open = h('button', {
                type: 'button',
                class: 'pt-open menu_button',
                onclick: () => openSheet(this),
            }, [
                icon('fa-book-atlas'),
                h('span', { class: 'pt-open-label', text: this.config.buttonLabel ?? 'Choose' }),
                h('span', { class: 'pt-count', text: total ? `${selected.length}/${total}` : '0' }),
            ]);
            root.append(open);
        } else {
            const current = selected[0] ?? null;
            const hasValue = !!current;
            const button = h('button', {
                type: 'button',
                class: `pt-single text_pole ${hasValue ? '' : 'pt-single-empty'}`,
                'aria-haspopup': 'dialog',
                onclick: () => openSheet(this),
            }, [
                h('span', {
                    class: 'pt-single-label',
                    ...(hasValue ? { raw: current.text } : { text: this.config.placeholder ?? this.config.noneLabel ?? 'None' }),
                }),
                icon('fa-chevron-down pt-chevron'),
            ]);
            root.append(button);
            if (hasValue && this.config.clearable && items.some(item => item.isNone)) {
                root.append(h('button', {
                    type: 'button',
                    class: 'pt-clear menu_button',
                    'aria-label': t('Remove {name}', { name: current.text }),
                    title: 'Remove',
                    onclick: () => {
                        const none = items.find(item => item.isNone);
                        if (none) this.commit(none.index, true);
                    },
                }, [icon('fa-xmark')]));
            }
        }
        if (deps.sheet()?.picker === this) deps.sheet()!.refresh();
    }

    renderChips(selected: Item[]) {
        const wrap = h('div', { class: 'pt-chips' });
        if (!selected.length) {
            wrap.append(h('span', { class: 'pt-chips-empty', text: this.config.emptyLabel ?? 'Nothing selected' }));
            return wrap;
        }
        const visible = selected.slice(0, 8);
        for (const item of visible) {
            wrap.append(h('span', { class: 'pt-chip' }, [
                h('span', { class: 'pt-chip-text', raw: item.text }),
                h('button', {
                    type: 'button',
                    class: 'pt-chip-x',
                    'aria-label': t('Remove {name}', { name: item.text }),
                    onclick: () => this.commit(item.index, false),
                }, [icon('fa-xmark')]),
            ]));
        }
        if (selected.length > visible.length) {
            wrap.append(h('button', {
                type: 'button',
                class: 'pt-chip pt-chip-more',
                onclick: () => openSheet(this, { filter: 'selected' }),
                text: t('+{count} more', { count: selected.length - visible.length }),
            }));
        }
        return wrap;
    }
}


class Sheet implements SheetLike {
    declare head: HTMLElement;
    declare title: HTMLElement;
    declare controls: HTMLElement;
    declare hint: HTMLElement;
    declare status: HTMLElement;
    declare list: HTMLElement;
    declare tools: HTMLElement;
    declare searchBox: HTMLElement;
    declare clearSearch: HTMLElement;
    declare input: HTMLInputElement;
    declare panel: HTMLElement;
    declare dialog: HTMLDialogElement;
    declare closing: boolean;
    declare filter: string;
    declare query: string;
    declare picker: Picker;
    constructor(picker: Picker, options: { filter?: 'all' | 'selected'; } = {}) {
        this.picker = picker;
        this.query = '';
        this.filter = options.filter ?? 'all';
        this.closing = false;
        this.build();
    }

    build() {
        const { picker } = this;
        this.dialog = h('dialog', { id: 'pt-sheet', class: 'pt-sheet', 'aria-label': picker.title });
        this.panel = h('div', { class: 'pt-panel', tabindex: '-1' });
        if (picker.items().length > 6) this.panel.classList.add('pt-panel-fixed');

        Object.assign(this, overlayHead({ title: picker.title, subtitle: picker.config.subtitle, onClose: () => closeSheet() }));

        this.input = h('input', {
            type: 'search',
            class: 'pt-search-input text_pole',
            placeholder: picker.config.searchLabel ?? 'Search lorebooks',
            enterkeyhint: 'search',
            autocomplete: 'off',
            autocapitalize: 'off',
            spellcheck: 'false',
            'aria-label': picker.config.searchLabel ?? 'Search lorebooks',
        });
        this.input.addEventListener('input', safe(SOURCE, () => {
            this.query = this.input.value;
            this.renderList(true);
        }));
        this.input.addEventListener('keydown', safe(SOURCE, event => {
            if (event.key === 'Enter' && !event.isComposing) {
                event.preventDefault();
                this.input.blur();
            }
        }));
        this.clearSearch = h('button', {
            type: 'button',
            class: 'pt-search-clear',
            'aria-label': 'Clear search',
            // Keeps the field's focus as it was (on a phone a closed keyboard stays closed).
            onpointerdown: event => event.preventDefault(),
            onclick: () => {
                this.input.value = '';
                this.query = '';
                this.renderList(true);
                if (!document.documentElement.classList.contains('pt-phone')) this.input.focus();
            },
        }, [icon('fa-xmark')]);
        this.searchBox = h('div', { class: 'pt-search' }, [icon('fa-magnifying-glass pt-search-icon'), this.input, this.clearSearch]);

        this.tools = h('div', { class: 'pt-tools' });
        this.list = h('ul', { class: 'pt-list', role: 'listbox', 'aria-multiselectable': picker.multi ? 'true' : 'false' });
        this.status = h('p', { class: 'pt-status', role: 'status', 'aria-live': 'polite' });
        this.hint = h('p', { class: 'pt-hint', text: picker.multi ? 'Each choice is saved right away.' : picker.config.noun ? 'Choose one.' : 'Choose a lorebook.' });

        this.controls = h('div', { class: 'pt-controls' }, [this.searchBox, this.tools]);
        this.panel.append(this.head, this.controls, this.list, h('div', { class: 'pt-foot' }, [this.status, this.hint]));
        this.dialog.append(this.panel);

        wireOverlay({ dialog: this.dialog, panel: this.panel, dragAreas: [this.head, this.list], onClose: () => closeSheet() });
        this.list.addEventListener('click', safe(SOURCE, event => this.onListClick(event)));
        this.renderTools();
        this.renderList(true);
    }

    onListClick(event: PointerEvent) {
        const row = (event.target as Element).closest('.pt-row');
        if (!row) return;
        const index = Number(row.dataset.index);
        const { picker } = this;
        if ((event.target as Element).closest('.pt-edit')) {
            this.openInEditor(index);
            return;
        }
        const option = picker.select.options[index];
        if (!option) return;
        if (picker.multi) {
            picker.commit(index, !option.selected);
        } else {
            const already = option.selected;
            row.classList.add('pt-row-flash');
            if (!already) picker.commit(index, true);
            else this.refresh();
            setTimeout(safe(SOURCE, () => closeSheet()), 160);
        }
    }

    openInEditor(index: number) {
        const name = this.picker.select.options[index]?.textContent?.trim();
        const editor = document.querySelector<HTMLSelectElement>('#world_editor_select');
        if (!editor || !name) return;
        const target = Array.from(editor.options).find(option => option.textContent.trim() === name);
        if (!target) return;
        closeSheet();
        editor.value = target.value;
        editor.dispatchEvent(new Event('change', { bubbles: true }));
        // Opened from the wand menu the drawer is closed; show it so the book is visible.
        wiPage.mode = 'book';
        openPage(LOREBOOK_PAGE);
        document.querySelector('#WorldInfo')?.scrollTo?.({ top: 0 });
    }

    renderTools(cachedItems: Item[] | null = null) {
        const { picker } = this;
        this.tools.replaceChildren();
        if (!picker.multi) return;
        const real = (cachedItems ?? picker.items()).filter(item => !item.isNone);
        const selectedCount = real.filter(item => item.selected).length;
        const seg = (id: 'all' | 'selected', label: string, count: number) => h('button', {
            type: 'button',
            class: `pt-segment pt-seg pt-focus ${this.filter === id ? 'pt-seg-on' : ''}`,
            'aria-pressed': String(this.filter === id),
            onclick: () => {
                this.filter = id;
                this.renderTools();
                this.renderList(true);
            },
        }, [t(label), h('span', { class: 'pt-seg-count', raw: String(count) })]);
        this.tools.append(
            h('div', { class: 'pt-segments pt-pick-filter', role: 'group' }, [
                seg('all', 'All', real.length),
                seg('selected', 'Selected', selectedCount),
            ]),
            h('button', {
                type: 'button',
                class: 'pt-clear-all menu_button',
                disabled: selectedCount === 0,
                onclick: () => {
                    picker.clearAll();
                },
            }, [icon('fa-eraser'), t('Clear all')]),
        );
    }

    /** Re-reads the underlying control and updates rows in place. */
    refresh() {
        this.title.textContent = this.picker.title;
        const all = this.picker.items();
        this.renderTools(all);
        this.renderList(false, all);
    }

    badgesFor(item: Item, badgeCtx: BadgeContext | null) {
        if (!this.picker.config.badges || !badgeCtx) return [];
        const badges: string[] = [];
        if (badgeCtx.charBook && badgeCtx.charBook === item.text) badges.push('Character');
        if (badgeCtx.chatBook && badgeCtx.chatBook === item.text) badges.push('Chat');
        return badges;
    }

    renderList(resetScroll: boolean, cachedItems: Item[] | null = null) {
        const { picker } = this;
        const previousScroll = this.list.scrollTop;
        const all = cachedItems ?? picker.items();
        const q = normalizeText(this.query.trim());
        let rows = all.filter(item => !q || normalizeText(item.text).includes(q));
        if (picker.multi && this.filter === 'selected') rows = rows.filter(item => item.selected);

        let badgeCtx: BadgeContext | null = null;
        if (picker.config.badges) {
            try {
                const context = ctx();
                const character = context.characters?.[context.characterId as number];
                badgeCtx = {
                    chatBook: context.chatMetadata?.world_info ?? null,
                    charBook: character?.data?.extensions?.world ?? null,
                };
            } catch {
                // Badges are decorative; ignore context lookup failures.
            }
        }

        this.clearSearch.hidden = !this.query;
        this.list.replaceChildren();

        for (const item of rows) {
            const badges = this.badgesFor(item, badgeCtx);
            const mark = h('span', { class: 'pt-mark', 'aria-hidden': 'true' }, [icon(picker.multi ? 'fa-check' : 'fa-circle')]);
            const name = h('span', { class: `pt-name ${item.isNone ? 'pt-name-none' : ''}` }, item.isNone ? [document.createTextNode(t(item.text))] : highlight(item.text, this.query));
            const main = h('span', { class: 'pt-main' }, [
                name,
                badges.length ? h('span', { class: 'pt-badges' }, badges.map(text => h('span', { class: 'pt-badge', text }))) : null,
            ]);
            const rowButton = h('button', {
                type: 'button',
                class: 'pt-row-btn',
                role: 'option',
                'aria-selected': String(item.selected),
            }, [mark, main]);
            const li = h('li', {
                role: 'presentation',
                class: `pt-row ${item.selected ? 'pt-row-on' : ''} ${item.isNone ? 'pt-row-none' : ''}`,
                'data-index': String(item.index),
            }, [rowButton]);
            if (picker.config.editable && !item.isNone) {
                li.append(h('button', {
                    type: 'button',
                    class: 'pt-edit',
                    title: 'Open in lorebook editor',
                    'aria-label': t('Open {name} in the lorebook editor', { name: item.text }),
                }, [icon('fa-pen-to-square')]));
            }
            this.list.append(li);
        }

        const realItems = all.filter(item => !item.isNone);
        const selectedItems = realItems.filter(item => item.selected);
        const realRows = rows.filter(item => !item.isNone).length;
        if (!realRows) {
            const total = realItems.length;
            let message = 'Nothing matches your search.';
            if (!total) message = picker.config.noun ? 'No options available.' : 'No lorebooks found yet. Create one from the Lorebooks page.';
            else if (!q && this.filter === 'selected') message = 'Nothing selected yet.';
            this.list.append(h('li', { class: 'pt-empty', text: message }));
        }

        const total = realItems.length;
        const selectedCount = selectedItems.length;
        const chosen = selectedItems[0];
        this.status.textContent = picker.multi
            ? t('{count} of {total} selected', { count: selectedCount, total })
            : (chosen ? t('Selected: {name}', { name: chosen.text }) : t('Nothing selected'));

        if (resetScroll) this.list.scrollTop = 0;
        else this.list.scrollTop = previousScroll;
        const firstSelected = this.list.querySelector('.pt-row-on:not(.pt-row-none)');
        if (resetScroll && !q && firstSelected && !picker.multi) {
            requestAnimationFrame(safe(SOURCE, () => firstSelected.scrollIntoView({ block: 'center' })));
        }
    }
}

/** A sheet with arbitrary content: the "More" menu. */
function openSheet(picker: Picker, options = {}) {
    showSheet(new Sheet(picker, options));
}

// -------------------------------------------------- long single selects

/**
 * Optional: any big single-choice dropdown (presets, themes, models…) gets the
 * same searchable sheet. Off by default because the native Android list is fine
 * for short menus and some extensions manage their own selects.
 */
function labelForSelect(select: HTMLElement) {
    const clean = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
    const explicit = select.id ? document.querySelector(`label[for="${CSS.escape(select.id)}"]`) : null;
    const direct = clean(select.getAttribute('aria-label')) || clean(explicit?.textContent);
    if (direct) return direct;
    // Nearest short heading-like element right before the control, a few levels up.
    let node: HTMLElement | null = select;
    for (let depth = 0; depth < 3 && node && node !== document.body; depth++, node = node.parentElement) {
        const previous = node.previousElementSibling;
        const text = clean(previous?.textContent);
        if (previous && text && text.length <= 60 && !previous.querySelector('select, input, textarea')) return text;
    }
    const fromId = (select.id || '').replace(/_?select$/, '').replace(/[_-]+/g, ' ').trim();
    return fromId ? fromId.charAt(0).toUpperCase() + fromId.slice(1) : 'Choose an option';
}

function longSelectConfig(select: HTMLElement): PickerConfig {
    const label = labelForSelect(select);
    return {
        selector: '*',
        kind: 'single',
        title: label,
        subtitle: '',
        noneLabel: 'None',
        searchLabel: 'Search',
        noun: 'option',
    };
}

// ------------------------------------------------------------------ scan

function matchTarget(select: HTMLSelectElement) {
    if (select.closest('.template_element, #character_world_template, #pt-sheet')) return null;
    for (const target of LOREBOOK_TARGETS) {
        if (select.matches(target.selector)) return target;
    }
    return null;
}

export function scan() {
    scanTimer = 0;
    const loreUi = deps.lorebookUiOn();
    for (const [select, picker] of pickers) {
        const inWorldInfo = !picker.isLong && !!select.closest('#WorldInfo');
        const wanted = picker.isLong ? deps.settings().longSelects : (deps.settings().lorebookPicker && (!inWorldInfo || loreUi));
        if (!select.isConnected || !deps.active() || !wanted) {
            picker.destroy();
            pickers.delete(select);
        }
    }
    if (!deps.active()) return;

    if (deps.settings().lorebookPicker) {
        const selector = LOREBOOK_TARGETS.map(target => target.selector).join(',');
        for (const select of document.querySelectorAll<HTMLSelectElement>(selector)) {
            if (pickers.has(select) || !(select instanceof HTMLSelectElement)) continue;
            if (!loreUi && select.closest('#WorldInfo')) continue;
            const target = matchTarget(select);
            if (target) pickers.set(select, new Picker(select, target));
        }
    }

    if (deps.settings().longSelects) {
        for (const select of document.querySelectorAll<HTMLSelectElement>('select:not([multiple])')) {
            if (pickers.has(select) || select.matches(LONG_SELECT_EXCLUDE)) continue;
            if (select.closest('#pt-sheet, .pt-settings') || select.options.length < LONG_SELECT_MIN_OPTIONS) continue;
            pickers.set(select, new Picker(select, longSelectConfig(select)));
        }
    }
}

function scheduleScan() {
    if (scanTimer) return;
    scanTimer = window.setTimeout(safe(SOURCE, scan), 120);
}

export function startObserver() {
    if (domObserver) return;
    const baseSelector = LOREBOOK_TARGETS.map(target => target.selector).join(',');
    let wasEditing = !!document.getElementById('curEditTextarea');
    let chatEl = document.getElementById('chat');
    domObserver = new MutationObserver(safe(SOURCE, records => {
        if (!chatEl || !chatEl.isConnected) chatEl = document.getElementById('chat');
        // Fast O(1) path during reply streaming: every streamed token mutates inside #chat.
        // Only check for message-editor changes if the editor was open or a textarea was added.
        let anyOutsideChat = false;
        let maybeEditor = wasEditing;
        for (const record of records) {
            if (!chatEl || !chatEl.contains(record.target)) {
                anyOutsideChat = true;
                break;
            }
            if (!maybeEditor && record.addedNodes.length) {
                for (const node of record.addedNodes as NodeListOf<Element>) {
                    if (node.nodeType === 1 && (node.id === 'curEditTextarea' || node.classList?.contains('edit_textarea') || node.querySelector?.('#curEditTextarea'))) {
                        maybeEditor = true;
                        break;
                    }
                }
            }
        }
        if (!anyOutsideChat) {
            if (maybeEditor) {
                const nowEditing = !!document.getElementById('curEditTextarea');
                if (nowEditing !== wasEditing) {
                    wasEditing = nowEditing;
                    syncEditorState();
                }
            }
            return;
        }
        const selector = deps.settings().longSelects ? `${baseSelector},select` : baseSelector;
        let rescan = false;
        let layers = false;
        const nowEditing = !!document.getElementById('curEditTextarea');
        const editorChanged = nowEditing !== wasEditing;
        wasEditing = nowEditing;
        for (const record of records) {
            if (record.target === document.body) layers = true;
            // Inside the chat (a streaming reply changes it on every token) skip heavy subtree scans.
            const inChat = !!chatEl && chatEl.contains(record.target);
            if (inChat || rescan) continue;
            for (const node of record.addedNodes as NodeListOf<Element>) {
                if (node.nodeType !== 1 || node.closest?.('#chat')) continue;
                if (node.matches?.(selector) || node.querySelector?.(selector)) {
                    rescan = true;
                    break;
                }
            }
            if (!rescan && deps.settings().longSelects && record.target instanceof HTMLSelectElement && record.addedNodes.length && !pickers.has(record.target)) {
                rescan = true;
            }
            if (!rescan && record.removedNodes.length && pickers.size) {
                for (const select of pickers.keys()) {
                    if (!select.isConnected) {
                        rescan = true;
                        break;
                    }
                }
            }
        }
        if (rescan) scheduleScan();
        // SillyTavern popups are <dialog>s appended to and removed from <body>.
        if (layers) scheduleHistorySync();
        if (editorChanged) syncEditorState();
    }));
    domObserver.observe(document.body, { childList: true, subtree: true });
}

export function stopObserver() {
    domObserver?.disconnect();
    domObserver = null;
    window.clearTimeout(scanTimer);
    scanTimer = 0;
}

// ------------------------------------------------------------- wand entry

export function syncWandShortcut() {
    const existing = document.getElementById('pt_wand_container');
    const want = deps.active() && deps.settings().wandShortcut && deps.settings().lorebookPicker;
    if (!want) {
        if (existing) {
            existing.remove();
            // The wand is shown for our item; SillyTavern hides it when it has no items of its own.
            const wand = document.getElementById('extensionsMenuButton');
            if (wand && wandDisplay.saved) wand.style.display = wandDisplay.value;
            wandDisplay.saved = false;
        }
        return;
    }
    if (existing) return;
    const menu = document.getElementById('extensionsMenu');
    if (!menu) return;
    const item = h('div', {
        id: 'pt_wand_lorebooks',
        class: 'list-group-item flex-container flexGap5 interactable',
        tabindex: '0',
        role: 'button',
        title: 'Choose which lorebooks are active in all chats',
        onclick: () => {
            const select = document.querySelector<HTMLSelectElement>('#world_info');
            const picker = select && pickers.get(select);
            // SillyTavern closes the wand menu itself when a menu item is clicked.
            if (picker) openSheet(picker);
            else openPage(LOREBOOK_PAGE);
        },
        onkeydown: event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                event.currentTarget.click();
            }
        },
    }, [h('div', { class: 'fa-solid fa-book-atlas extensionsMenuExtensionButton' }), h('span', { text: 'Lorebooks' })]);
    menu.append(h('div', { id: 'pt_wand_container', class: 'extension_container' }, [item]));
    const button = document.getElementById('extensionsMenuButton');
    if (button) {
        wandDisplay.value = button.style.display;
        wandDisplay.saved = true;
        button.style.display = '';
    }
}

const wandDisplay = { saved: false, value: '' };

/** A lorebook's page: Pocket Tavern's own, or SillyTavern's editor when those are off (DESIGN.md → Lorebooks). */
export function openLorebook(name: string) {
    if (deps.lorePagesOn()) void deps.openLorePage(name);
    else openNativeLorebook(name);
}

/** SillyTavern's editor, showing that one lorebook. */
export function openNativeLorebook(name: string) {
    // What was just written is saved first, so the editor never shows it as it was.
    if (bookWaiting()) {
        const go = safe(SOURCE, () => openNativeLorebook(name));
        void flushBook().then(go, go);
        return;
    }
    const select = document.getElementById<HTMLSelectElement>('world_editor_select');
    const option = Array.from(select?.options ?? []).find(item => item.textContent.trim() === name);
    if (name && select && !option) {
        globalThis.toastr?.warning?.(t('That lorebook was not found.'), t('Lorebooks'));
        return;
    }
    closeLoreEntry();
    lore.filter = 'all';
    if (select && option && select.value !== option.value) {
        select.value = option.value;
        $j()(select).trigger('change');
    }
    wiPage.mode = 'book';
    wiPage.native = true;
    void refreshNativeEditor();
    openPage(LOREBOOK_PAGE);
    deps.shell()?.render(currentPageId());
    syncFloatingWindowHeaders();
}

// -- the Lorebooks place (src/views/lorebooks.ts)

/** Which part of SillyTavern's World Info page shows: one lorebook's editor, or the activation settings. */
export const wiPage = { mode: 'book', native: false, observer: null as MutationObserver | null, timer: 0, swap: 0 };

/** The lorebook SillyTavern's editor shows, or '' (user data). */
export function editedLorebook() {
    const select = document.getElementById<HTMLSelectElement>('world_editor_select');
    return select && select.value !== '' ? (select.selectedOptions[0]?.textContent?.trim() ?? '') : '';
}

/** SillyTavern's editor was opened from Pocket Tavern's page of the same lorebook: Back returns there. */
export const nativeLorebookOverPage = () => wiPage.native && wiPage.mode === 'book' && deps.lorePagesOn() && !!editedLorebook();

/** Cached reference to SillyTavern's world-info module so charLore can be read synchronously. */
let wiMod: typeof import('/scripts/world-info.js') | null = null;
function loadWiModule() {
    if (wiMod) return;
    import('/scripts/world-info.js').then(mod => { wiMod = mod; }).catch(() => {});
}

export function lorebookList() {
    const on = new Set(Array.from(document.getElementById<HTMLSelectElement>('world_info')?.selectedOptions ?? []).map(option => option.textContent.trim()));
    return Array.from(document.getElementById<HTMLSelectElement>('world_editor_select')?.options ?? [])
        .filter(option => option.value !== '')
        .map(option => ({ name: option.textContent.trim(), active: on.has(option.textContent.trim()) }));
}

/**
 * Every lorebook active in the current chat, across all four SillyTavern scopes:
 * Global, Character (primary + additional), Chat, and Persona.
 */
export function activeLorebookScopes() {
    loadWiModule();
    const context = ctx();
    const global = Array.from(document.getElementById<HTMLSelectElement>('world_info')?.selectedOptions ?? [])
        .map(option => option.textContent.trim())
        .filter(Boolean);

    const character: string[] = [];
    const hasChar = !context.groupId && context.characterId !== undefined && !!context.characters?.[context.characterId as number];
    if (hasChar) {
        const charObj = context.characters[context.characterId as number];
        const primary = String(charObj?.data?.extensions?.world ?? '').trim();
        if (primary) character.push(primary);
        const baseName = String(charObj?.avatar ?? '').replace(/\.[^.]+$/, '');
        const extra = wiMod?.world_info?.charLore?.find?.(entry => entry?.name === baseName)?.extraBooks;
        if (Array.isArray(extra)) {
            for (const name of extra) {
                const clean = String(name ?? '').trim();
                if (clean && !character.includes(clean)) character.push(clean);
            }
        }
    }

    const rawChat = context.chatMetadata?.world_info;
    const chat = Array.isArray(rawChat)
        ? rawChat.map(name => String(name ?? '').trim()).filter(Boolean)
        : (typeof rawChat === 'string' && rawChat.trim() ? [rawChat.trim()] : []);

    const personaName = String(context.powerUserSettings?.persona_description_lorebook ?? '').trim();
    const persona = personaName ? [personaName] : [];

    const all = [...new Set([...global, ...character, ...chat, ...persona])];
    return { global, character, chat, persona, all, hasChar };
}

/** Opens SillyTavern's own picker/dialog for a lorebook scope (Global, Character, Chat, or Persona). */
export function openLorebookScope(scope: string) {
    if (scope === 'global') {
        pickActiveLorebooks();
        return;
    }
    const $ = $j();
    const event = $.Event('click', { shiftKey: true });
    if (scope === 'character') $(CHARACTER_LORE_BUTTON).trigger(event);
    else if (scope === 'chat') $(CHAT_LORE_BUTTON).first().trigger(event);
    else if (scope === 'persona') $(PERSONA_LORE_BUTTON).trigger(event);
}

/** html[data-pt-wi] says which part of World Info shows (styles/st/lorebooks.css); off on every other page or when Pocket Tavern's Lorebook UI is off. */
export function syncLorebookMode(pageId: string | null) {
    const root = document.documentElement;
    const wiVisible = pageId === LOREBOOK_PAGE || isFloatingWindowOpen(LOREBOOK_PAGE);
    if (!wiVisible || !deps.lorebookUiOn()) {
        if (rawOpenLoreEntry()) closeLoreEntry();
        wiPage.mode = 'book';
        wiPage.native = false;
        delete root.dataset.ptWi;
        root.classList.remove('pt-wi-book', 'pt-entry-editing');
        return;
    }
    if (wiPage.mode === 'settings') {
        if (rawOpenLoreEntry()) closeLoreEntry();
        root.classList.remove('pt-entry-editing');
    }
    // SillyTavern or another extension opened its own editor: Pocket Tavern's page for that lorebook takes its place.
    if (pageId === LOREBOOK_PAGE && wiPage.mode === 'book' && !wiPage.native && deps.lorePagesOn()) {
        window.clearTimeout(wiPage.swap);
        wiPage.swap = window.setTimeout(safe(SOURCE, () => {
            if (currentPageId() !== LOREBOOK_PAGE || wiPage.native || wiPage.mode !== 'book') return;
            const name = editedLorebook();
            if (name) openLorebook(name);
            else openPage('pt-lorebooks');
        }), 60);
    }
    root.dataset.ptWi = wiPage.mode;
    root.classList.toggle('pt-wi-book', !!editedLorebook());
}

export function openLorebookSettings() {
    closeLoreEntry();
    wiPage.mode = 'settings';
    openPage(LOREBOOK_PAGE);
    deps.shell()?.render(currentPageId());
    syncFloatingWindowHeaders();
    // The settings are folded away in SillyTavern ("Click to expand"): unfold them.
    const fold = document.querySelector('#wiTopBlock .inline-drawer');
    const content = fold?.querySelector('.inline-drawer-content');
    if (content && getComputedStyle(content).display === 'none') fold!.querySelector('.inline-drawer-toggle')?.click();
}

/** Active lorebooks: the lorebook picker, or SillyTavern's own list when the Easy lorebook picker is off. */
export function pickActiveLorebooks() {
    const picker = pickers.get(document.getElementById<HTMLSelectElement>('world_info')!);
    if (picker) openSheet(picker);
    else openLorebookSettings();
}

/**
 * Keeps the Lorebooks page and a lorebook's header in step with SillyTavern: a lorebook made, renamed or
 * deleted, or the active ones changed. Deleting the open lorebook goes back to the Lorebooks page.
 */
function onLorebooksChanged() {
    window.clearTimeout(wiPage.timer);
    wiPage.timer = window.setTimeout(safe(SOURCE, () => {
        if (!deps.active()) return;
        deps.loreListChanged();
        const page = currentPageId();
        if (page === 'pt-lorebooks' || isFloatingWindowOpen('pt-lorebooks')) refreshOwnPage();
        if ((page === LOREBOOK_PAGE || isFloatingWindowOpen(LOREBOOK_PAGE)) && deps.lorebookUiOn()) {
            if (wiPage.mode === 'book' && !editedLorebook()) {
                if (page === LOREBOOK_PAGE) openPage('pt-lorebooks');
            } else {
                deps.shell()?.render(page);
                syncFloatingWindowHeaders();
            }
        }
    }), 120);
}

export function watchLorebooks() {
    loadWiModule();
    const $ = $j();
    $(document).off('.ptLore');
    wiPage.observer?.disconnect();
    wiPage.observer = null;
    window.clearTimeout(wiPage.timer);
    if (!deps.active()) return;
    $(document).on('change.ptLore', '#world_editor_select, #world_info', onLorebooksChanged);
    const select = document.getElementById<HTMLSelectElement>('world_editor_select');
    if (select) {
        wiPage.observer = new MutationObserver(onLorebooksChanged);
        wiPage.observer.observe(select, { childList: true, subtree: true, characterData: true });
    }
}

// -- lorebooks: scannable entry cards, quick filters, structured tabbed editor

export const lore = { observer: null as MutationObserver | null, timer: 0, edited: false, filter: 'all', pageKey: '' };

/** Snapshot of every entry in the open lorebook, from its data (closed entries have no form in the DOM). */
/** What the book's data says about one entry (refreshLoreData). */
type LoreInfo = {
    key: string[];
    content: string;
    disable: boolean;
    constant: boolean;
    vectorized: boolean;
    position: number;
    depth: number;
    order: number;
    probability: number;
    sticky: number;
    group: string;
};
/** Entries per filter: all, active, constant, disabled. */
type LoreCounts = Record<string, number>;
let loreData = { name: '', byUid: new Map<string, LoreInfo>() };

const STATE_ORDER = ['normal', 'constant', 'vectorized'];
const STATE_LABELS: Record<string, string> = { normal: 'Triggered', constant: 'Constant', vectorized: 'Vectorized' };
const POSITION_LABELS: Record<string, string> = {
    '0': '↑Char',
    '1': '↓Char',
    '2': '↑AN',
    '3': '↓AN',
    '4': '@Depth',
    '5': '↑EM',
    '6': '↓EM',
    '7': 'Outlet',
};
const ENTRY_TABS = [
    ['content', 'Content'],
    ['triggers', 'Triggers'],
    ['placement', 'Placement'],
    ['advanced', 'Advanced'],
];

async function refreshLoreData() {
    const name = document.getElementById<HTMLSelectElement>('world_editor_select')?.selectedOptions[0]?.textContent?.trim();
    if (!name) return;
    try {
        const data = await ctx().loadWorldInfo?.(name);
        const byUid = new Map<string, LoreInfo>();
        for (const entry of Object.values(data?.entries ?? {})) {
            byUid.set(String(entry.uid), {
                key: Array.isArray(entry.key) ? entry.key : [],
                content: typeof entry.content === 'string' ? entry.content : '',
                disable: !!entry.disable,
                constant: !!entry.constant,
                vectorized: !!entry.vectorized,
                position: entry.position ?? 0,
                depth: entry.depth ?? 4,
                order: entry.order ?? 100,
                probability: entry.probability ?? 100,
                sticky: Number(entry.sticky) || 0,
                group: typeof entry.group === 'string' ? entry.group.trim() : '',
            });
        }
        loreData = { name, byUid };
    } catch {
        // Keep what we had.
    }
}

function entryKeys(entry: HTMLElement, info: LoreInfo | null): string[] {
    // An open entry has its form, with both fields: a tag picker (computers) and a plain text box (phones, or
    // SillyTavern's "plain text keys" option). Only the one in use is filled; the other stays hidden and empty.
    const select = entry.querySelector('select[name="key"]');
    if (select?.classList.contains('select2-hidden-accessible')) return Array.from(select.selectedOptions).map(option => option.textContent.trim()).filter(Boolean);
    const field = entry.querySelector('textarea[name="key"]');
    if (field) return field.value.split(',').map((key: string) => key.trim()).filter(Boolean);
    // A closed entry has no form, so use the book's data.
    return (info?.key ?? []).map(key => String(key).trim()).filter(Boolean);
}

function entryState(entry: HTMLElement, info: LoreInfo | null) {
    const val = entry.querySelector('select[name="entryStateSelector"]')?.value;
    if (val === 'constant' || val === 'normal' || val === 'vectorized') return val;
    if (info?.constant) return 'constant';
    if (info?.vectorized) return 'vectorized';
    return 'normal';
}

function entryDisabled(entry: HTMLElement, info: LoreInfo | null) {
    const toggle = entry.querySelector('.inline-drawer-header > .world_entry_thin_controls > .killSwitch');
    if (toggle) return toggle.classList.contains('fa-toggle-off');
    return !!info?.disable;
}

function entryMetaSummary(entry: HTMLElement, info: LoreInfo | null, contentText: string) {
    const posSelect = entry.querySelector('.WIEnteryHeaderControls select[name="position"]');
    const posVal = posSelect ? posSelect.value : String(info?.position ?? 0);
    const depthInput = entry.querySelector('.WIEnteryHeaderControls input[name="depth"]');
    const depth = depthInput?.value !== '' && depthInput?.value !== undefined ? depthInput.value : String(info?.depth ?? 4);
    const orderInput = entry.querySelector('.WIEnteryHeaderControls input[name="order"]');
    const order = orderInput?.value !== '' && orderInput?.value !== undefined ? orderInput.value : String(info?.order ?? 100);
    const probInput = entry.querySelector('.WIEnteryHeaderControls input[name="probability"]');
    const prob = probInput?.value !== '' && probInput?.value !== undefined ? Number(probInput.value) : Number(info?.probability ?? 100);

    const posLabel = posVal === '4' ? `@D ${depth}` : (POSITION_LABELS[posVal] ?? posSelect?.selectedOptions?.[0]?.textContent?.trim() ?? '↑Char');
    const parts = [posLabel, `#${order}`];
    if (!Number.isNaN(prob) && prob < 100) parts.push(`${prob}%`);
    const trimmed = contentText.trim();
    if (trimmed) parts.push(`~${Math.max(1, Math.round(trimmed.length / 4))} tok`);
    if ((info?.sticky as number) > 0) parts.push(`Sticky ${info!.sticky}`);
    if (info?.group) parts.push(info.group);
    return parts;
}

function cycleEntryState(entry: HTMLElement) {
    const select = entry.querySelector('select[name="entryStateSelector"]');
    if (!select) return;
    const current = STATE_ORDER.includes(select.value) ? select.value : 'normal';
    const next = STATE_ORDER[(STATE_ORDER.indexOf(current) + 1) % STATE_ORDER.length];
    select.value = next;
    $j()(select).trigger('change');
}

function syncEntryTabs(entry: HTMLElement, header: HTMLElement, open: boolean) {
    let tabs = header.querySelector(':scope > .pt-entry-tabs');
    if (!open) {
        tabs?.remove();
        delete entry.dataset.ptEtab;
        return;
    }
    if (!entry.dataset.ptEtab) entry.dataset.ptEtab = 'content';
    const activeTab = entry.dataset.ptEtab;
    if (!tabs) {
        tabs = h('div', { class: 'pt-segments pt-entry-tabs', role: 'tablist', 'aria-label': t('Entry sections') });
        for (const [id, label] of ENTRY_TABS) {
            tabs.append(h('button', {
                type: 'button',
                role: 'tab',
                class: 'pt-segment pt-etab pt-focus',
                'data-etab': id,
                'aria-selected': String(activeTab === id),
                onclick: event => {
                    event.preventDefault();
                    event.stopPropagation();
                    entry.dataset.ptEtab = id;
                    for (const btn of tabs!.querySelectorAll('.pt-etab')) {
                        const on = btn.dataset.etab === id;
                        btn.classList.toggle('pt-etab--on', on);
                        btn.setAttribute('aria-selected', String(on));
                    }
                    entry.scrollTop = 0;
                },
            }, [h('span', { text: label })]));
        }
        header.append(tabs);
    }
    for (const btn of tabs.querySelectorAll('.pt-etab')) {
        const on = btn.dataset.etab === activeTab;
        btn.classList.toggle('pt-etab--on', on);
        btn.setAttribute('aria-selected', String(on));
    }
    // Mark SillyTavern's unnamed section rows inside the opened form (never moves DOM nodes).
    const edit = entry.querySelector('.world_entry_edit');
    if (edit) {
        for (const child of edit.children) {
            if (child.querySelector('input[name="group"]')) child.classList.add('pt-wi-timing');
            else if (child.querySelector('select[name="characterFilter"]')) child.classList.add('pt-wi-filters');
            else if (child.classList.contains('inline-drawer')) child.classList.add('pt-wi-sources');
        }
    }
}

function syncFilterBar(list: HTMLElement, counts: LoreCounts, totalTokens: number, pageCounts = counts) {
    const popup = document.getElementById('world_popup');
    if (!popup || !list) return;
    let bar = document.getElementById('pt-lore-filter');
    if (!counts.all) {
        bar?.remove();
        delete list.dataset.ptFilter;
        return;
    }
    if (!bar) {
        bar = h('div', { id: 'pt-lore-filter', class: 'pt-lore-filter', role: 'toolbar', 'aria-label': t('Filter entries') });
        list.before(bar);
    }
    const items: [string, string, number][] = [
        ['all', 'All', counts.all],
        ['active', 'Enabled', counts.active],
        ['constant', 'Constant', counts.constant],
        ['disabled', 'Disabled', counts.disabled],
    ];
    if (lore.filter !== 'all' && !counts[lore.filter]) lore.filter = 'all';
    list.dataset.ptFilter = lore.filter;
    // The filter works on the page shown: say so when its entries are all on other pages.
    const elsewhere = lore.filter !== 'all' && !pageCounts[lore.filter];
    const signature = `${lore.filter}|${items.map(i => i[2]).join(',')}|${totalTokens}|${elsewhere}`;
    if (bar.dataset.sig === signature) return;
    bar.dataset.sig = signature;
    const pills = h('div', { class: 'pt-lore-filter-pills' }, items.map(([id, label, count]) => h('button', {
        type: 'button',
        class: `pt-lore-chip pt-focus pt-press ${lore.filter === id ? 'pt-lore-chip--on' : ''}`,
        'data-filter': id,
        'aria-pressed': String(lore.filter === id),
        onclick: () => {
            lore.filter = id;
            list.dataset.ptFilter = id;
            bar.dataset.sig = '';
            syncFilterBar(list, counts, totalTokens, pageCounts);
        },
    }, [h('span', { text: label }), h('span', { class: 'pt-lore-chip-count', raw: String(count) })])));
    const summary = totalTokens > 0
        ? h('span', { class: 'pt-lore-summary', raw: `~${totalTokens.toLocaleString()} tok` })
        : null;
    const note = elsewhere ? h('span', { class: 'pt-lore-summary pt-lore-elsewhere', text: 'These entries are on another page.' }) : null;
    bar.replaceChildren(pills, ...(summary ? [summary] : []), ...(note ? [note] : []));
}

async function decorateEntries(forceRefresh = false) {
    if (!deps.active() || !deps.settings().touchSizing || !deps.settings().loreCards || !deps.lorebookUiOn()) return;
    const list = document.getElementById('world_popup_entries_list');
    if (!list) return;
    const currentBook = document.getElementById<HTMLSelectElement>('world_editor_select')?.selectedOptions[0]?.textContent?.trim() ?? '';
    // SillyTavern replaces an entry's form when it is edited, and removes the form when the entry closes.
    // So after an entry was open, read the book again once its form is gone, or previews and chips show stale data.
    const closedSinceEdit = lore.edited && !list.querySelector('.world_entry [name="key"]');
    if (currentBook && loreData.name && loreData.name !== currentBook) {
        lore.filter = 'all';
    }
    // Entries added, deleted or paged since: the book is read again, so the counts cover all of it.
    const pageKey = `${currentBook}|${[...list.querySelectorAll('.world_entry')].map(entry => entry.getAttribute('uid')).join(',')}`;
    const pageChanged = pageKey !== lore.pageKey;
    lore.pageKey = pageKey;
    if (forceRefresh || closedSinceEdit || pageChanged || (currentBook && loreData.name !== currentBook)) {
        lore.edited = false;
        await refreshLoreData();
        if (!deps.active() || !deps.settings().touchSizing || !deps.settings().loreCards || !deps.lorebookUiOn()) return;
    }
    const counts: LoreCounts = { all: 0, active: 0, constant: 0, disabled: 0 };
    let totalTokens = 0;
    const onPage = new Set();
    const entries = [...list.querySelectorAll('.world_entry')];
    // An entry's arrow says at once whether it is open, in SillyTavern and in TauriTavern, whose closed entry stays drawn
    // until its own animation ends. Nothing here asks the browser for the page's styles in the middle of an entry opening.
    const opened = new Set(entries.filter(entry =>
        entry.querySelector('.world_entry_form > .inline-drawer > .inline-drawer-header .inline-drawer-icon')?.classList.contains('up')));
    for (const entry of entries) {
        const drawerHeader = entry.querySelector('.world_entry_form > .inline-drawer > .inline-drawer-header');
        const header = drawerHeader?.querySelector(':scope > .world_entry_thin_controls');
        if (!header || !drawerHeader) continue;
        const uid = String(entry.getAttribute('uid') ?? '');
        const info = loreData.byUid.get(uid) ?? null;
        const state = entryState(entry, info);
        const disabled = entryDisabled(entry, info);
        const contentText = entry.querySelector('textarea[name="content"]')?.value ?? info?.content ?? '';

        entry.dataset.ptState = state;
        entry.dataset.ptDisabled = disabled ? '1' : '0';
        onPage.add(uid);
        counts.all++;
        if (disabled) counts.disabled++;
        else {
            counts.active++;
            if (state === 'constant') counts.constant++;
            if (contentText.trim()) totalTokens += Math.max(1, Math.round(contentText.trim().length / 4));
        }

        // Strategy pill button (clean semantic replacement for the emoji dropdown; cycles SillyTavern's select).
        let stateBtn = header.querySelector(':scope > .pt-entry-state');
        if (!stateBtn) {
            stateBtn = h('button', {
                type: 'button',
                class: 'pt-entry-state pt-focus pt-press',
                title: 'Switch entry strategy',
                onclick: event => {
                    event.preventDefault();
                    event.stopPropagation();
                    cycleEntryState(entry);
                },
            });
            header.append(stateBtn);
        }
        if (stateBtn.dataset.state !== state) {
            stateBtn.dataset.state = state;
            stateBtn.setAttribute('aria-label', `${t(STATE_LABELS[state])}: ${t('Switch entry strategy')}`);
            stateBtn.replaceChildren(h('span', { class: 'pt-state-dot', 'aria-hidden': 'true' }), h('span', { text: STATE_LABELS[state] }));
        }

        // Content snippet preview (closed cards only; hidden via CSS while open).
        let preview = header.querySelector(':scope > .pt-entry-preview');
        if (!preview) {
            preview = h('div', { class: 'pt-entry-preview' });
            header.append(preview);
        }
        const snippet = contentText.replace(/\s+/g, ' ').trim().slice(0, 180);
        if (preview.dataset.sig !== snippet) {
            preview.dataset.sig = snippet;
            preview.textContent = snippet;
            preview.hidden = !snippet;
        }

        // Keyword chips (closed cards only; hidden via CSS while open).
        let chips = header.querySelector(':scope > .pt-entry-keys');
        if (!chips) {
            chips = h('div', { class: 'pt-entry-keys' });
            header.append(chips);
        }
        const keys = entryKeys(entry, info);
        const signature = keys.join('\u0001');
        if (chips.dataset.keys !== signature) {
            chips.dataset.keys = signature;
            chips.replaceChildren(...keys.slice(0, 6).map(key => h('span', { class: 'pt-key-chip', raw: key })),
                ...(keys.length > 6 ? [h('span', { class: 'pt-key-chip pt-key-more', raw: `+${keys.length - 6}` })] : []));
            chips.hidden = !keys.length;
        }

        // Compact metadata summary strip (closed cards only; replaces bulky 4-column inputs).
        let meta = header.querySelector(':scope > .pt-entry-meta');
        if (!meta) {
            meta = h('div', { class: 'pt-entry-meta' });
            header.append(meta);
        }
        const metaParts = entryMetaSummary(entry, info, contentText);
        const metaSig = metaParts.join('\u0001');
        if (meta.dataset.sig !== metaSig) {
            meta.dataset.sig = metaSig;
            meta.replaceChildren(...metaParts.map(part => h('span', { class: 'pt-entry-meta-item', raw: part })));
        }

        const open = opened.has(entry);
        if (entry.classList.contains('pt-entry-open') !== open) {
            entry.classList.toggle('pt-entry-open', open);
            scheduleHistorySync();
        }
        syncEntryTabs(entry, drawerHeader, open);
    }
    // SillyTavern shows one page of entries at a time: the strip counts the whole lorebook (the entries on this
    // page as they are on screen, the rest as saved), so "All" never reads 25 for a book of 30.
    const pageCounts = { ...counts };
    if (loreData.name === currentBook) {
        for (const [uid, info] of loreData.byUid) {
            if (onPage.has(uid)) continue;
            counts.all++;
            if (info.disable) counts.disabled++;
            else {
                counts.active++;
                if (info.constant) counts.constant++;
                if (info.content.trim()) totalTokens += Math.max(1, Math.round(info.content.trim().length / 4));
            }
        }
    }
    syncFilterBar(list, counts, totalTokens, pageCounts);
    const anyOpen = !!list.querySelector('.world_entry.pt-entry-open');
    if (anyOpen) lore.edited = true;
    const wasEditing = document.documentElement.classList.contains('pt-entry-editing');
    document.documentElement.classList.toggle('pt-entry-editing', anyOpen);
    // Keep the top app bar and any floating Lorebooks window in step when entering or leaving an entry editor (issue #28).
    if (wasEditing !== anyOpen) {
        deps.shell()?.update();
        syncFloatingWindowHeaders();
    }
}

/** Ends SillyTavern's jQuery slideToggle() animation immediately so entry cards never flash or animate with motion off (issue #29). */
function finishEntrySlide(entry: HTMLElement) {
    const content = entry?.querySelector('.world_entry_form > .inline-drawer > .inline-drawer-content');
    if (content) $j?.()?.(content)?.stop?.(true, true);
}

function rawOpenLoreEntry() {
    return document.querySelector('#world_popup_entries_list .world_entry.pt-entry-open');
}

export function openLoreEntry() {
    if (!deps?.lorebookUiOn?.() || (currentPageId() !== LOREBOOK_PAGE && !isFloatingWindowOpen(LOREBOOK_PAGE)) || wiPage.mode !== 'book') return null;
    return rawOpenLoreEntry();
}

export function closeLoreEntry() {
    const entry = rawOpenLoreEntry();
    if (!entry) {
        document.documentElement.classList.remove('pt-entry-editing');
        return;
    }
    entry.querySelector('.world_entry_thin_controls > .inline-drawer-toggle')?.click();
    finishEntrySlide(entry);
    entry.classList.remove('pt-entry-open');
    decorateEntries(false);
    // Reading the book again takes a moment; the list, its title and its move do not wait for it.
    if (document.documentElement.classList.contains('pt-entry-editing')) {
        document.documentElement.classList.remove('pt-entry-editing');
        deps.shell()?.update();
        syncFloatingWindowHeaders();
    }
    setTimeout(safe(SOURCE, () => {
        finishEntrySlide(entry);
        decorateEntries(false);
    }), 50);
}

export function syncLoreEntries() {
    const list = document.getElementById('world_popup_entries_list');
    const want = deps.active() && deps.settings().touchSizing && deps.settings().loreCards && deps.lorebookUiOn();
    document.documentElement.classList.toggle('pt-lorecards', !!want);
    if (!want) {
        window.clearTimeout(lore.timer);
        lore.timer = 0;
        lore.observer?.disconnect();
        lore.observer = null;
        lore.edited = false;
        lore.filter = 'all';
        lore.pageKey = '';
        document.getElementById('pt-lore-filter')?.remove();
        if (list) delete list.dataset.ptFilter;
        document.querySelectorAll('.pt-entry-keys, .pt-entry-preview, .pt-entry-meta, .pt-entry-state, .pt-entry-tabs').forEach(node => node.remove());
        document.querySelectorAll('.world_entry').forEach(node => {
            node.classList.remove('pt-entry-open');
            delete node.dataset.ptState;
            delete node.dataset.ptDisabled;
            delete node.dataset.ptEtab;
        });
        document.querySelectorAll('.pt-wi-timing, .pt-wi-filters, .pt-wi-sources').forEach(node => node.classList.remove('pt-wi-timing', 'pt-wi-filters', 'pt-wi-sources'));
        document.documentElement.classList.remove('pt-entry-editing');
        return;
    }
    if (list && !lore.observer) {
        lore.observer = new MutationObserver(safe(SOURCE, records => {
            if (records.every(record => (record.target as Element).closest?.('.pt-entry-keys, .pt-entry-preview, .pt-entry-meta, .pt-entry-state, .pt-entry-tabs'))) return;
            // Stop jQuery's 200ms slideToggle() on entry drawers immediately so cards snap cleanly into the editor (issue #29).
            let drawerToggle = false;
            for (const record of records) {
                const target = record.target as Element;
                if (target?.classList?.contains('inline-drawer-content') && target.closest?.('.world_entry')) {
                    $j?.()?.(target)?.stop?.(true, true);
                    drawerToggle = true;
                }
            }
            window.clearTimeout(lore.timer);
            // An entry that opens becomes its page before the browser draws: it is never seen unrolled in the list first.
            if (drawerToggle) decorateEntries(false);
            else lore.timer = window.setTimeout(safe(SOURCE, () => decorateEntries(false)), 80);
        }));
        lore.observer.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
        wireOnce(list, 'input', event => {
            // Entry cards may have been switched off since (the observer goes with them).
            if (!lore.observer) return;
            if ((event.target as Element).matches?.('textarea[name="comment"]')) {
                if (openLoreEntry()) deps.shell()?.render(currentPageId());
                return;
            }
            if ((event.target as Element).matches?.('textarea[name="key"], textarea[name="content"], input[name="order"], input[name="depth"], input[name="probability"]')) {
                window.clearTimeout(lore.timer);
                lore.timer = window.setTimeout(safe(SOURCE, () => decorateEntries(false)), 300);
            }
        });
        wireOnce(list, 'change', event => {
            if (lore.observer && (event.target as Element).matches?.('select[name="entryStateSelector"], select[name="position"]')) {
                window.clearTimeout(lore.timer);
                lore.timer = window.setTimeout(safe(SOURCE, () => decorateEntries(false)), 80);
            }
        });
        // Tapping anywhere on a closed entry card (outside its toggle, title field or state pill) opens it.
        wireOnce(list, 'click', event => {
            if (!lore.observer) return;
            const entry = (event.target as Element).closest?.('.world_entry:not(.pt-entry-open)');
            if (!entry) return;
            if ((event.target as Element).closest?.('.killSwitch, textarea, input, select, button, .inline-drawer-toggle, i.menu_button, .drag-handle')) return;
            entry.querySelector('.world_entry_thin_controls > .inline-drawer-toggle')?.click();
            finishEntrySlide(entry);
            decorateEntries(false);
        });
    }
    decorateEntries(true);
}
