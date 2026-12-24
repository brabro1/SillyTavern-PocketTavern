// SillyTavern's AI screens while Pocket Tavern is on (DESIGN.md → Key screens → AI): the prompt editor (full
// screen, asks before it drops changes), the Presets page's Parameters and Prompts tabs and its trigger chips,
// and what the AI page (src/views/ai.ts) reads: the API, model and preset, through SillyTavern's own controls.
// SillyTavern's nodes are marked, restyled (styles/st/ai.css) and pressed, never moved.
// Moved here from the 2.x app (M4); every callback it hands out goes through safe()
// (src/core/lifecycle.ts).
import { h, mark } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { refreshOwnPage } from '../shell/page.ts';
import { chatCompletionTab, chatCompletionTabsShown } from '../compat/chat-completion-tabs.ts';
import { safe } from '../core/lifecycle.ts';
import { CONNECTION_PROFILE_BUTTONS, CONNECTION_PROFILES } from './selectors.ts';

import type { AppDeps } from '../core/deps.ts';
const SOURCE = 'ai';

/**
 * What start-up hands over (src/core/wiring.ts) (set once by setupAiScreens()).
 */
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'MenuSheet' | 'actionRow' | 'active' | 'buzz' | 'closeSheet' | 'context' | 'currentPageId' | 'inActiveSection' | 'isConnected' | 'openChoiceSheet' | 'openPage' | 'pickFromSelect' | 'settings' | 'shell' | 'showSheet' | 'ui'> = null!;

export function setupAiScreens(supplied: typeof deps) {
    deps = supplied;
}

const ctx = () => deps.context();
const ui = (...args: Parameters<typeof deps.ui>) => deps.ui(...args);
const showSheet = (...args: Parameters<typeof deps.showSheet>) => deps.showSheet(...args);
const closeSheet = (immediate?: boolean) => deps.closeSheet(immediate);
const currentPageId = () => deps.currentPageId();
const openPage = (id: string | null | undefined) => deps.openPage(id);
const buzz = (ms: number | undefined) => deps.buzz(ms);
const openChoiceSheet = (...args: Parameters<typeof deps.openChoiceSheet>) => deps.openChoiceSheet(...args);
const inActiveSection = (...args: Parameters<typeof deps.inActiveSection>) => deps.inActiveSection(...args);
const pickFromSelect = (...args: Parameters<typeof deps.pickFromSelect>) => deps.pickFromSelect(...args);
const actionRow = (...args: Parameters<typeof deps.actionRow>) => deps.actionRow(...args);
const isConnected = () => deps.isConnected();
/** SillyTavern's jQuery (its own change handlers listen through it). */
const $j = () => (globalThis as unknown as { jQuery: JQueryStatic }).jQuery;
// ------------------------------------------------------- prompt editor

const PROMPT_EDITOR = '#completion_prompt_manager_popup';

export function promptEditor() {
    return document.querySelector(PROMPT_EDITOR);
}

/**
 * 'edit', 'inspect' or null. SillyTavern shows it with jQuery's slideDown and hides
 * it with slideUp, so its inline display is the truth. (The computed value lags:
 * drawers fade their `display` out with a transition. The class is not reliable
 * either: SillyTavern's tap-outside handler can drop it on its own.) TauriTavern writes no display, only the class.
 */
export function promptEditorMode() {
    const popup = promptEditor();
    const shown = popup?.style.display;
    if (shown === 'none' || (!shown && !popup?.classList.contains('openDrawer'))) return null;
    return document.getElementById('completion_prompt_manager_popup_inspect')?.style.display === 'flex' ? 'inspect' : 'edit';
}

/** Open and not already sliding away (SillyTavern drops the class when it starts closing). */
export function promptEditorOpen() {
    const popup = promptEditor();
    if (!promptEditorMode()) return false;
    return popup!.classList.contains('openDrawer') || !$j()(popup!).is(':animated');
}

/**
 * SillyTavern unrolls the editor over 200ms, and empties it before it rolls it up again: an empty page stood there.
 * It ends at once, and the page moves like every other (src/shell/app-shell.ts → scene).
 */
export function finishPromptSlide() {
    const popup = promptEditor();
    if (popup && $j()(popup).is(':animated')) $j()(popup).stop(true, true);
}

/** Closes the prompt editor the way its own ✕ does, without saving. */
export function closePromptEditor() {
    const mode = promptEditorMode();
    if (!mode) return false;
    const button = mode === 'inspect'
        ? document.getElementById('completion_prompt_manager_popup_close_button')
        : document.getElementById('completion_prompt_manager_popup_entry_form_close');
    if (button) button.click();
    else $j()(PROMPT_EDITOR).slideUp(150).removeClass('openDrawer');
    return true;
}

/** What the edit form held when it opened, to tell whether leaving would lose changes. */
const promptEdit = { open: false, snapshot: '' };

function promptFormState() {
    const form = document.querySelector('#completion_prompt_manager_popup_edit .completion_prompt_manager_popup_entry_form');
    if (!form) return '';
    return JSON.stringify(Array.from(form.querySelectorAll<HTMLInputElement>('input, select, textarea:not(#pt_prompt_name)'), field => {
        if (field.type === 'checkbox' || field.type === 'radio') return field.checked;
        if (field.multiple) return Array.from((field as Element as HTMLSelectElement).selectedOptions, option => option.value).join('|');
        return field.value;
    }));
}

export function promptEditorDirty() {
    return promptEdit.open && promptEditorMode() === 'edit' && promptFormState() !== promptEdit.snapshot;
}

/**
 * Leaves the prompt editor (Back, Escape, another tab). With unsaved changes it
 * asks first: save, keep editing or discard. `then` runs once the editor is left.
 */
export function leavePromptEditor(then?: () => void) {
    if (!promptEditorDirty()) {
        closePromptEditor();
        then?.();
        return;
    }
    const name = document.getElementById<HTMLInputElement>('completion_prompt_manager_popup_entry_form_name')?.value?.trim();
    showSheet(new deps.MenuSheet({
        title: t('Leave without saving?'),
        ...(name ? { rawSubtitle: name } : { subtitle: t('New prompt') }),
        fill: body => body.append(h('div', { class: 'pt-menu-list' }, [
            actionRow(ui('save', 'pt-menu-row-icon'), t('Save'), t('Save the prompt, then go on.'), () => {
                closeSheet(true);
                // SillyTavern's Save also closes the editor.
                document.getElementById('completion_prompt_manager_popup_entry_form_save')?.click();
                then?.();
            }),
            actionRow(ui('pencil', 'pt-menu-row-icon'), t('Keep editing'), t('Stay in the editor.'), () => closeSheet()),
            actionRow(ui('trash', 'pt-menu-row-icon'), t('Discard changes'), t('Close the editor without saving.'), () => {
                closeSheet(true);
                closePromptEditor();
                then?.();
            }, true),
        ])),
    }));
}

export function promptFull() {
    return document.documentElement.classList.contains('pt-prompt-full');
}

/** Full screen: the prompt text gets the whole editor (and on a computer, the whole width). */
export function setPromptFull(on: boolean | undefined) {
    if (promptFull() === on) return;
    document.documentElement.classList.toggle('pt-prompt-full', on);
    syncPromptFullButton();
    // Its name is the title then: the field it is in steps aside.
    deps.shell()?.update();
    // A mouse goes straight to the text; on a phone the keyboard waits for a tap.
    if (on && matchMedia('(hover: hover) and (pointer: fine)').matches) {
        document.getElementById('completion_prompt_manager_popup_entry_form_prompt')?.focus({ preventScroll: true });
    }
}

function syncPromptFullButton() {
    const footer = document.querySelector('#completion_prompt_manager_popup_edit .completion_prompt_manager_popup_entry_form_footer');
    let button = document.getElementById('pt_prompt_full');
    if (!deps.active() || !deps.settings().appShell || !deps.settings().touchSizing || !footer) {
        button?.remove();
        document.documentElement.classList.remove('pt-prompt-full');
        return;
    }
    if (!button) {
        button = h('button', {
            type: 'button',
            id: 'pt_prompt_full',
            class: 'menu_button pt-prompt-full-btn',
            onclick: () => {
                buzz(6);
                setPromptFull(!promptFull());
            },
        });
        footer.insertBefore(button, document.getElementById('completion_prompt_manager_popup_entry_form_save'));
    }
    const on = promptFull();
    const label = t(on ? 'Exit full screen' : 'Full screen');
    if (button.dataset.on !== String(on)) {
        button.dataset.on = String(on);
        button.replaceChildren(ui(on ? 'minimize' : 'maximize'));
    }
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(on));
    button.title = label;
}

/** Runs when the editor opens or closes: remember what it opened with, and leave full screen when it closes. */
export function syncPromptEditorSession() {
    const mode = deps.active() ? promptEditorMode() : null;
    if (mode === 'edit' && !promptEdit.open) {
        promptEdit.open = true;
        promptEdit.snapshot = promptFormState();
    } else if (mode !== 'edit' && promptEdit.open) {
        promptEdit.open = false;
        promptEdit.snapshot = '';
    }
    if (mode !== 'edit') document.documentElement.classList.remove('pt-prompt-full');
    syncPromptFullButton();
}

/**
 * The prompt name is a one-line <input>, so long names get cut off on a phone.
 * Show a wrapping box over it that writes straight back into SillyTavern's input.
 */
export function syncPromptNameBox() {
    const input = document.getElementById<HTMLInputElement>('completion_prompt_manager_popup_entry_form_name');
    if (!input) return;
    let box = document.getElementById<HTMLTextAreaElement>('pt_prompt_name');
    const want = deps.active() && deps.settings().touchSizing;
    // Pocket Tavern writes the word on SillyTavern's Save (styles/st/ai.css), in the app's language.
    const save = document.getElementById('completion_prompt_manager_popup_entry_form_save');
    if (want) save?.setAttribute('data-pt-save', t('Save'));
    else save?.removeAttribute('data-pt-save');
    if (!want) {
        box?.remove();
        input.classList.remove('pt-native-hidden');
        return;
    }
    if (!box) {
        box = h('textarea', {
            id: 'pt_prompt_name',
            class: 'text_pole pt-prompt-name',
            rows: '1',
            'aria-label': 'Prompt name',
            enterkeyhint: 'done',
            autocomplete: 'off',
            spellcheck: 'false',
        });
        box.addEventListener('keydown', safe(SOURCE, event => {
            if (event.key === 'Enter' && !event.isComposing) {
                event.preventDefault();
                box!.blur();
            }
        }));
        box.addEventListener('input', safe(SOURCE, () => {
            const clean = box!.value.replace(/[\r\n]+/g, ' ');
            if (clean !== box!.value) box!.value = clean;
            input.value = clean;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            fitTextarea(box!);
            deps.shell()?.update();
        }));
        input.after(box);
        mark(input, 'pt-native-hidden');
    }
    if (document.activeElement !== box && box.value !== input.value) box.value = input.value;
    box.disabled = input.disabled;
    box.readOnly = input.readOnly;
    fitTextarea(box);
}

/** Grows a textarea with its text where the browser cannot do it in CSS. */
export function fitTextarea(box: HTMLElement) {
    if (CSS.supports?.('field-sizing', 'content') || !box.isConnected) return;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
}

// -- presets: prompt triggers as chips

// -- presets: unified modern tabs across ALL APIs (Chat Completion, Text Completion, NovelAI, KoboldAI, Horde)

/**
 * Splits every API's Presets page into clean, focused tabs without moving a single SillyTavern node:
 * - Chat Completion: Parameters | Prompts | Advanced (unless Chat Completion Tabs is active)
 * - Text Completion, KoboldAI, Horde: Core | Advanced
 * - NovelAI: Core | Order & Bias
 * Every block is tagged with data-pt-ptab-group and torn down cleanly on API switch or disable.
 */
export const presetTabs = { tab: 'params', api: '', bar: null as HTMLDivElement | null, marked: [] as HTMLElement[] };

const CORE_TG_SAMPLERS = new Set([
    'temp', 'top_k', 'top_p', 'typical_p', 'min_p', 'top_a', 'tfs',
    'rep_pen', 'rep_pen_range', 'rep_pen_slope', 'freq_pen', 'pres_pen',
]);
const CORE_KOBOLD_IDS = new Set([
    'temp', 'top_k', 'top_p', 'typical_p', 'min_p', 'top_a', 'tfs',
    'rep_pen', 'rep_pen_range', 'rep_pen_slope',
]);

function markPresetGroup(node: HTMLElement, group: string) {
    if (!node) return;
    node.dataset.ptPtabGroup = group;
    presetTabs.marked.push(node);
}

function markPresetHost(node: HTMLElement) {
    if (!node || node.classList.contains('pt-ptab-host')) return;
    mark(node, 'pt-ptab-host');
    presetTabs.marked.push(node);
}

function teardownPresetToolbars() {
    for (const node of document.querySelectorAll('.pt-preset-more, .pt-preset-actions, .pt-preset-link-badge')) node.remove();
    for (const block of document.querySelectorAll('.pt-preset-managed')) block.classList.remove('pt-preset-managed');
}

/**
 * Replaces the two scattered rows of unlabeled icon boxes in SillyTavern's preset header
 * (Chat Completion, Text Completion, NovelAI, KoboldAI) with one calm header + labelled
 * Save / Save as / Rename pills + a single ⋯ menu for Link, Import, Export, Restore & Delete.
 * Zero SillyTavern DOM nodes are moved: every button clicks SillyTavern's hidden control.
 */
function syncPresetToolbars() {
    const host = document.getElementById('respective-presets-block');
    if (!deps.active() || !deps.settings().touchSizing || !host) {
        teardownPresetToolbars();
        return;
    }
    for (const block of host.querySelectorAll(':scope > div')) {
        const header = block.querySelector('.title_restorable.standoutHeader');
        const pickerRow = block.querySelector('.flex-container.flexNoGap');
        const select = pickerRow?.querySelector('select[data-preset-manager-for]');
        if (!header || !pickerRow || !select) continue;
        mark(block, 'pt-preset-managed');
        if (block.querySelector('.pt-preset-actions')) continue;

        const saveBtn = block.querySelector('#update_oai_preset, [data-preset-manager-update]');
        const newBtn = block.querySelector('#new_oai_preset, [data-preset-manager-new]');
        const renameBtn = block.querySelector('[data-preset-manager-rename]');
        const restoreBtn = block.querySelector('[data-preset-manager-restore]');
        const importBtn = block.querySelector('#import_oai_preset, [data-preset-manager-import]');
        const exportBtn = block.querySelector('#export_oai_preset, [data-preset-manager-export]');
        const deleteBtn = block.querySelector('#delete_oai_preset, [data-preset-manager-delete]');
        const linkLabel = block.querySelector('label[for="bind_preset_to_connection"]');
        const linkInput = linkLabel?.querySelector<HTMLInputElement>('input[type="checkbox"]') ?? null;

        let linkBadge: HTMLElement | null = null;
        if (linkLabel && linkInput) {
            linkBadge = h('span', { class: 'pt-preset-link-badge', 'data-pt': '1', hidden: !linkInput.checked }, [
                ui('link'),
                h('span', { text: 'Linked' }),
            ]);
            const syncBadge = () => { if (linkBadge) linkBadge.hidden = !linkInput.checked; };
            linkInput.addEventListener('change', safe(SOURCE, syncBadge));
            header.append(linkBadge);
        }

        const hasMenu = !!(linkLabel || importBtn || exportBtn || restoreBtn || deleteBtn);
        if (hasMenu) {
            const moreBtn = h('button', {
                type: 'button',
                class: 'pt-preset-more pt-focus pt-press',
                'data-pt': '1',
                'aria-label': t('Preset options'),
                title: t('Preset options'),
                onclick: () => {
                    buzz(6);
                    showSheet(new deps.MenuSheet({
                        title: t('Preset options'),
                        anchor: moreBtn,
                        fill: body => {
                            const primary: HTMLButtonElement[] = [];
                            if (linkLabel && linkInput) {
                                primary.push(actionRow(
                                    ui('link', 'pt-menu-row-icon'),
                                    'Link to connection',
                                    linkInput.checked ? 'Linked to current connection' : 'Use this preset automatically with this connection',
                                    () => {
                                        closeSheet(true);
                                        linkLabel.click();
                                        if (linkBadge) linkBadge.hidden = !linkInput.checked;
                                    },
                                ));
                            }
                            if (importBtn) primary.push(actionRow(ui('file-import', 'pt-menu-row-icon'), 'Import preset', '', () => { closeSheet(true); importBtn.click(); }));
                            if (exportBtn) primary.push(actionRow(ui('file-export', 'pt-menu-row-icon'), 'Export preset', '', () => { closeSheet(true); exportBtn.click(); }));
                            if (restoreBtn) primary.push(actionRow(ui('reset', 'pt-menu-row-icon'), 'Restore default', '', () => { closeSheet(true); restoreBtn.click(); }));
                            if (primary.length) body.append(h('div', { class: 'pt-menu-list' }, primary));
                            if (deleteBtn) {
                                body.append(h('div', { class: 'pt-menu-list' }, [
                                    actionRow(ui('trash', 'pt-menu-row-icon'), 'Delete preset', '', () => { closeSheet(true); deleteBtn.click(); }, true),
                                ]));
                            }
                        },
                    }));
                },
            }, [ui('ellipsis')]);
            header.append(moreBtn);
        }

        const pill = (iconName: string, label: string, target: HTMLElement, primary = false) => h('button', {
            type: 'button',
            class: `pt-preset-act pt-focus pt-press${primary ? ' pt-preset-act--primary' : ''}`,
            onclick: () => {
                buzz(6);
                target.click();
            },
        }, [ui(iconName), h('span', { text: label })]);

        const actions: HTMLButtonElement[] = [];
        if (saveBtn) actions.push(pill('save', 'Save', saveBtn, true));
        if (newBtn) actions.push(pill('file-plus', 'Save as', newBtn));
        if (renameBtn) actions.push(pill('pencil', 'Rename', renameBtn));
        if (actions.length) {
            pickerRow.after(h('div', { class: 'pt-preset-actions', 'data-pt': '1' }, actions));
        }
    }
}

function teardownPresetTabs() {
    presetTabs.bar?.remove();
    presetTabs.bar = null;
    presetTabs.api = '';
    for (const node of presetTabs.marked) {
        delete node.dataset.ptPtabGroup;
        node.classList.remove('pt-ptab-host', 'pt-ptab-path', 'pt-ptab-prompts');
    }
    presetTabs.marked = [];
    const panel = document.getElementById('left-nav-panel');
    if (panel) delete panel.dataset.ptPtab;
    document.documentElement.classList.remove('pt-ptabs');
    if (!deps?.active?.() || !deps?.settings?.().touchSizing) teardownPresetToolbars();
}

export function setPresetTab(tab: string) {
    const valid = [...(presetTabs.bar?.children ?? [])].map(button => button.id.replace('pt_ptab_', ''));
    const next = valid.includes(tab) ? tab : (valid[0] || 'params');
    presetTabs.tab = next;
    const panel = document.getElementById('left-nav-panel');
    if (panel) panel.dataset.ptPtab = next;
    for (const button of presetTabs.bar?.children ?? []) {
        const on = button.id === `pt_ptab_${next}`;
        button.classList.toggle('pt-seg-on', on);
        button.setAttribute('aria-selected', String(on));
    }
}

/** Which preset tab owns a control inside #ai_response_configuration (for Find a setting). */
export function presetTabOf(node: Element) {
    const group = node?.closest?.('[data-pt-ptab-group]')?.dataset.ptPtabGroup;
    if (group) return group;
    if (node?.closest?.('.pt-ptab-prompts')) return 'prompts';
    return 'params';
}

function markOpenAiTabs(scope: HTMLElement): false | string[][] {
    const manager = document.getElementById('completion_prompt_manager');
    const openaiRanges = document.getElementById('range_block_openai');
    const openaiSettings = document.getElementById('openai_settings');
    if (!manager || !scope.contains(manager)) return false;
    if (openaiRanges) markPresetGroup(openaiRanges, 'params');
    const promptBlock = manager.closest('.range-block') ?? manager;
    mark(promptBlock, 'pt-ptab-prompts');
    markPresetGroup(promptBlock, 'prompts');
    // Walk up from the prompt manager block to #openai_settings, marking siblings as Advanced.
    for (let node: HTMLElement | null = promptBlock; node && node !== scope; node = node.parentElement) {
        const parent: HTMLElement | null = node.parentElement;
        if (!parent || parent === scope) break;
        markPresetHost(parent);
        if (openaiSettings && (parent === openaiSettings || openaiSettings.contains(parent))) {
            for (const sibling of parent.children) {
                if (sibling === node || sibling.dataset.ptPtabGroup || sibling.classList.contains('pt-ptab-host')) continue;
                markPresetGroup(sibling, 'advanced');
            }
        }
    }
    return [
        ['params', 'Parameters', 'sliders'],
        ['prompts', 'Prompts', 'note'],
        ['advanced', 'Advanced', 'settings'],
    ];
}

function markTextGenTabs(scope: HTMLElement): false | string[][] {
    const common = document.getElementById('common-gen-settings-block');
    const root = document.getElementById('textgenerationwebui_api-settings');
    if (!root || !scope.contains(root)) return false;
    if (common) markPresetGroup(common, 'params');
    const grid = [...root.children].find(child => child.classList.contains('gap10h5v'));
    if (!grid) return false;
    markPresetHost(root);
    markPresetHost(grid);
    for (const child of root.children) {
        if (child === grid) continue;
        markPresetGroup(child, 'params');
    }
    let advancedCount = 0;
    for (const item of grid.children) {
        const sampler = (item.dataset.tgSamplers || '').trim();
        if (sampler && CORE_TG_SAMPLERS.has(sampler)) {
            markPresetGroup(item, 'params');
        } else {
            markPresetGroup(item, 'advanced');
            advancedCount++;
        }
    }
    if (!advancedCount) return false;
    return [
        ['params', 'Core', 'sliders'],
        ['advanced', 'Advanced', 'settings'],
    ];
}

function markKoboldTabs(scope: HTMLElement): false | string[][] {
    const common = document.getElementById('common-gen-settings-block');
    const root = document.getElementById('kobold_api-settings');
    if (!root || !scope.contains(root)) return false;
    if (common) markPresetGroup(common, 'params');
    const grid = [...root.children].find(child => child.classList.contains('gap10h5v'));
    if (!grid) return false;
    markPresetHost(root);
    markPresetHost(grid);
    let advancedCount = 0;
    for (const item of grid.children) {
        const slider = item.querySelector('input[type="range"]');
        if (slider && CORE_KOBOLD_IDS.has(slider.id)) {
            markPresetGroup(item, 'params');
        } else {
            markPresetGroup(item, 'advanced');
            advancedCount++;
        }
    }
    if (!advancedCount) return false;
    return [
        ['params', 'Core', 'sliders'],
        ['advanced', 'Advanced', 'settings'],
    ];
}

function markNovelTabs(scope: HTMLElement): false | string[][] {
    const common = document.getElementById('common-gen-settings-block');
    const ranges = document.getElementById('range_block_novel');
    const settings = document.getElementById('novel_api-settings');
    if (!ranges || !scope.contains(ranges)) return false;
    if (common) markPresetGroup(common, 'params');
    markPresetHost(ranges);
    for (const item of ranges.children) {
        if (item.querySelector('#nai_preamble_textarea, #nai_banned_tokens, #logit_bias_novel')) {
            markPresetGroup(item, 'advanced');
        } else {
            markPresetGroup(item, 'params');
        }
    }
    if (settings) markPresetGroup(settings, 'advanced');
    return [
        ['params', 'Core', 'sliders'],
        ['advanced', 'Order & Bias', 'list'],
    ];
}

export function syncPresetTabs() {
    syncPresetToolbars();
    const scope = document.getElementById('ai_response_configuration');
    const presetsBlock = scope?.querySelector(':scope > #respective-presets-block');
    const api = document.getElementById<HTMLSelectElement>('main_api')?.value || '';
    const want = deps.active() && deps.settings().touchSizing && !!presetsBlock
        && !(api === 'openai' && chatCompletionTabsShown());
    if (!want) {
        if (presetTabs.bar || presetTabs.marked.length) teardownPresetTabs();
        return;
    }
    if (presetTabs.bar?.isConnected && presetTabs.api === api) {
        setPresetTab(presetTabs.tab);
        document.documentElement.classList.add('pt-ptabs');
        return;
    }
    teardownPresetTabs();
    let specs: false | string[][] = false;
    if (api === 'openai') specs = markOpenAiTabs(scope!);
    else if (api === 'textgenerationwebui') specs = markTextGenTabs(scope!);
    else if (api === 'kobold' || api === 'koboldhorde') specs = markKoboldTabs(scope!);
    else if (api === 'novel') specs = markNovelTabs(scope!);
    if (!specs) {
        teardownPresetTabs();
        return;
    }
    presetTabs.api = api;
    presetTabs.bar = h('div', { class: 'pt-segments pt-ptabs', role: 'tablist', 'aria-label': 'Presets', 'data-pt': '1' },
        specs.map(([id, label]) => h('button', {
            type: 'button', id: `pt_ptab_${id}`, class: 'pt-segment pt-seg pt-focus', role: 'tab', onclick: () => setPresetTab(id),
        }, [h('span', { text: label })])));
    presetsBlock!.after(presetTabs.bar);
    setPresetTab(specs.some(([id]) => id === presetTabs.tab) ? presetTabs.tab : 'params');
    document.documentElement.classList.add('pt-ptabs');
}

export function syncTriggerChips() {
    const select = document.getElementById<HTMLSelectElement>('completion_prompt_manager_popup_entry_form_injection_trigger');
    if (!select) return;
    let chips = document.getElementById('pt_trigger_chips');
    const want = deps.active() && deps.settings().touchSizing;
    if (!want) {
        chips?.remove();
        select.classList.remove('pt-native-hidden');
        return;
    }
    if (!chips) {
        chips = h('div', { id: 'pt_trigger_chips', class: 'pt-trigger-chips', role: 'group', 'aria-label': 'Triggers' });
        chips.addEventListener('click', safe(SOURCE, event => {
            const chip = (event.target as Element).closest('.pt-trigger-chip');
            if (!chip) return;
            const option = Array.from(select.options).find(item => item.value === chip.dataset.value);
            if (!option) return;
            option.selected = !option.selected;
            $j()(select).trigger('change');
            buzz(6);
            syncTriggerChips();
        }));
        select.after(chips);
        mark(select, 'pt-native-hidden');
    }
    const none = !Array.from(select.options).some(option => option.selected);
    chips.replaceChildren(...Array.from(select.options).map(option => h('button', {
        type: 'button',
        class: `pt-trigger-chip ${option.selected ? 'pt-trigger-on' : ''}`,
        'data-value': option.value,
        'aria-pressed': String(option.selected),
    }, [option.textContent.trim()])), h('small', { class: 'pt-trigger-note', text: none ? t('None picked: used for every kind of reply.') : '' }));
}

// -- the AI page (src/views/ai.ts): what SillyTavern is connected to, read from its own controls

/** The preset dropdown for each API (SillyTavern keeps one per API). */
const PRESET_SELECTS: Record<string, string> = {
    openai: '#settings_preset_openai',
    kobold: '#settings_preset',
    koboldhorde: '#settings_preset',
    novel: '#settings_preset_novel',
    textgenerationwebui: '#settings_preset_textgenerationwebui',
};

const selectedText = (select: HTMLSelectElement | null) => (select?.selectedOptions?.[0]?.textContent ?? '').trim();

/** The model dropdown SillyTavern shows for the current API, on its connection page. */
function currentModelSelect() {
    const block = document.getElementById('rm_api_block');
    if (!block) return null;
    return Array.from(block.querySelectorAll<HTMLSelectElement>('select[id^="model_"], select[id$="_model"], select[id*="model_select"]'))
        .filter(select => !select.multiple && inActiveSection(select, block) && select.options.length > 1)[0] ?? null;
}

export function aiStatus() {
    const context = ctx();
    const api = selectedText(document.getElementById<HTMLSelectElement>('main_api'));
    const source = context.mainApi === 'openai' ? selectedText(document.getElementById<HTMLSelectElement>('chat_completion_source')) : '';
    const status = String(context.onlineStatus ?? '');
    // SillyTavern's own status text is the model's name once connected (or a plain "Connected").
    const model = selectedText(currentModelSelect()) || (isConnected() && !/^(connected|no_connection)$/i.test(status) ? status : '');
    // SillyTavern's own Connect button for this API, when it shows one.
    const block = document.getElementById('rm_api_block');
    const connectButton = block ? [...block.querySelectorAll('[id^="api_button"]')].find(node => inActiveSection(node, block)) : null;
    return {
        connected: isConnected(),
        api: [api, source].filter(Boolean).join(' · '),
        model,
        connect: connectButton ? () => connectButton.click() : null,
    };
}

/** One quick row: a SillyTavern dropdown's current choice, and a sheet of its choices. */
function selectRow(title: string, select: HTMLSelectElement | null, { onRepick, allowEmpty = false }: { onRepick?: () => void; allowEmpty?: boolean } = {}) {
    if (!select || select.options.length < 2) return null;
    return {
        title,
        value: selectedText(select),
        pick: () => openChoiceSheet({
            title: t(title),
            options: [...select.options].filter(option => !option.disabled && (allowEmpty || option.value !== '')).map(option => ({ value: option.value, label: option.textContent.trim() })),
            current: select.value,
            allowRepick: !!onRepick,
            onPick: (value: string) => {
                if (value === select.value && onRepick) onRepick();
                else pickFromSelect(select, value);
                refreshAiPage();
                if (select.id === CONNECTION_PROFILES) refreshWhenProfileSettles(select);
            },
        }),
    };
}

/**
 * SillyTavern 1.20 applies a connection profile first and only then counts it as chosen. When that fails it puts the
 * picker back without an event, so the AI page looks again once the picker and the chosen profile agree.
 */
function refreshWhenProfileSettles(select: HTMLSelectElement, tries = 60) {
    const chosen = ctx().extensionSettings.connectionManager?.selectedProfile ?? '';
    if (select.value === chosen || !tries) {
        refreshAiPage();
        return;
    }
    window.setTimeout(safe(SOURCE, () => {
        if (deps.active()) refreshWhenProfileSettles(select, tries - 1);
    }), 500);
}

export function aiQuickRows() {
    return [
        selectRow('Connection profile', document.getElementById<HTMLSelectElement>(CONNECTION_PROFILES), {
            allowEmpty: true,
            onRepick: () => document.getElementById(CONNECTION_PROFILE_BUTTONS.reload)?.click(),
        }),
        selectRow('Model', currentModelSelect()),
        selectRow('Preset', document.querySelector<HTMLSelectElement>(PRESET_SELECTS[ctx().mainApi] ?? '#none')),
    ].filter(Boolean);
}

/** Finds the active range input for a quick sampler on the AI page (reads and writes SillyTavern's own input). */
function samplerInput(ids: string[]) {
    const scope = document.getElementById('ai_response_configuration');
    for (const id of ids) {
        const el = document.getElementById<HTMLInputElement>(id);
        if (!el || el.disabled) continue;
        if (scope?.contains(el) && !inActiveSection(el, scope)) continue;
        const min = Number(el.min);
        const max = Number(el.max);
        const value = Number(el.value);
        if (Number.isFinite(min) && Number.isFinite(max) && max > min && Number.isFinite(value)) return el;
    }
    return null;
}

/** Live quick samplers on the AI page (Temperature, Response length, Context size), bound to SillyTavern's controls. */
export function aiQuickSliders() {
    const openai = ctx().mainApi === 'openai';
    const specs = [
        { label: 'Temperature', hint: 'Controls how creative or predictable replies are.', ids: openai ? ['temp_openai'] : ['temp_kobold', 'temp_novel', 'temp_textgenerationwebui', 'temp'], fallbackStep: 0.05 },
        { label: 'Response length', hint: 'Maximum tokens the AI can write in a single reply.', ids: openai ? ['openai_max_tokens'] : ['amount_gen'], fallbackStep: 16 },
        { label: 'Context size', hint: 'Maximum tokens of chat history and prompts sent to the AI.', ids: openai ? ['openai_max_context'] : ['max_context'], fallbackStep: 256 },
    ];
    const out = [];
    for (const spec of specs) {
        const input = samplerInput(spec.ids);
        if (!input) continue;
        const step = Number(input.step) > 0 ? Number(input.step) : spec.fallbackStep;
        out.push({
            label: spec.label,
            hint: spec.hint,
            value: Number(input.value),
            min: Number(input.min),
            max: Number(input.max),
            step,
            onChange: (next: number) => {
                $j()(input).val(String(next)).trigger('input').trigger('change');
            },
        });
    }
    return out;
}

/** SillyTavern's Presets page on its Parameters or Prompts tab (Pocket Tavern's, or Chat Completion Tabs'). */
export function openPresetsOn(tab: string) {
    presetTabs.tab = tab;
    if (presetTabs.bar?.isConnected) setPresetTab(tab);
    openPage('ai-config-button');
    setTimeout(safe(SOURCE, () => {
        const ours = document.getElementById(`pt_ptab_${tab}`);
        if (ours) {
            if (presetTabs.tab !== tab) ours.click();
            return;
        }
        const theirs = chatCompletionTab(tab);
        if (theirs) theirs.click();
        else if (tab === 'prompts') document.getElementById('completion_prompt_manager')?.scrollIntoView({ block: 'start' });
    }), 400);
}

/** Whether there is a list of prompts to turn on and off: SillyTavern has one for Chat Completion only. */
export const promptsOffered = () => ctx().mainApi === 'openai';

/** Drawn again when what it shows changes (another API, model, preset or profile, the connection). */
let refreshTimer = 0;
export function refreshAiPage() {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(safe(SOURCE, () => {
        if (deps.active() && currentPageId() === 'pt-ai') refreshOwnPage();
    }), 250);
}
