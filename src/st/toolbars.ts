// Rows of unlabelled SillyTavern icon buttons become one calm row (DESIGN.md → Components → Labelled toolbar):
// the main action or two as labelled buttons, everything else named in a ⋯ menu. Used for the Connection
// Profile row on the API page, a lorebook's page, the prompt list, Formatting's four template pickers and Quick Reply's set editor. Every button presses
// SillyTavern's own hidden button; nothing of SillyTavern's is moved. SillyTavern's buttons are hidden by CSS
// keyed on `.pt-tb-managed` (styles/st/ai.css, styles/st/lorebooks.css, styles/st/formatting.css), so turning off
// removes our row and shows them again.
import { h, mark } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { currentPageId } from '../shell/pages.ts';
import { isFloatingWindowOpen } from '../shell/windows.ts';
import { CONNECTION_PROFILE_BUTTONS, CONNECTION_PROFILES, LOREBOOK_BUTTONS, PROMPT_LIST, PROMPT_LIST_BUTTONS, PROMPT_LIST_FOOTER, QUICK_REPLY_BUTTONS, QUICK_REPLY_PAGE, QUICK_REPLY_SET, WORLD_INFO_DRAWER } from './selectors.ts';

import type { AppDeps } from '../core/deps.ts';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'MenuSheet' | 'actionRow' | 'active' | 'buzz' | 'closeSheet' | 'lorebookUiOn' | 'settings' | 'showSheet' | 'ui'> & { describeSettings: (root: HTMLElement) => void } = null!;

export function setupToolbars(supplied: typeof deps) {
    deps = supplied;
}

/** A target is an id, or a CSS selector when it starts with `[`. */
const find = (target: string) => (target.startsWith('[') ? document.querySelector(target) : document.getElementById(target));

/** A Formatting template's picker row (Context, Instruct, System prompt, Reasoning), keyed by SillyTavern's preset kind. */
function templateToolbar(kind: string): Toolbar {
    const select = () => document.querySelector(`select[data-preset-manager-for="${kind}"]`);
    const button = (action: string) => `[data-preset-manager-${action}="${kind}"]`;
    return {
        key: `template-${kind}`,
        on: () => deps.settings().touchSizing,
        host: () => select()?.parentElement,
        // The icons' own row goes as a whole: it holds only them and their file input.
        marks: () => [select()?.nextElementSibling],
        title: 'Template options',
        pills: [
            [button('update'), 'save', 'Save', true],
            [button('new'), 'file-plus', 'Save as'],
        ],
        menu: [
            [
                [button('rename'), 'pencil', 'Rename template'],
                [button('import'), 'file-import', 'Import template'],
                [button('export'), 'file-export', 'Export template'],
                [button('restore'), 'reset', 'Restore default'],
            ],
            [[button('delete'), 'trash', 'Delete template', '', true]],
        ],
    };
}

/** A ⋯ menu row: target, icon, label, note, danger. */
type MenuRow = [string, string, string, string?, boolean?];
/** A pill: target, icon, label, primary. */
type Pill = [string, string, string, boolean?];
type Toolbar = {
    key: string;
    on: () => unknown;
    host: () => Element | null | undefined;
    marks: () => (Element | null | undefined)[];
    title: string;
    pills: Pill[];
    menu: MenuRow[][];
};

/**
 * Each toolbar: `host()` is the node our row goes after, `marks()` the nodes that get `.pt-tb-managed` (CSS
 * hides their icon buttons), `pills` the labelled buttons, `menu` the ⋯ menu's groups (the last row of the
 * last group may be danger). Ids are SillyTavern's buttons.
 */
const TOOLBARS: Toolbar[] = [
    {
        key: 'profile',
        on: () => deps.settings().touchSizing,
        host: () => find(CONNECTION_PROFILES)?.parentElement,
        marks: () => [find(CONNECTION_PROFILES)?.parentElement],
        title: 'Profile options',
        pills: [
            [CONNECTION_PROFILE_BUTTONS.update, 'save', 'Save'],
            [CONNECTION_PROFILE_BUTTONS.create, 'file-plus', 'New'],
        ],
        menu: [
            [
                [CONNECTION_PROFILE_BUTTONS.view, 'info', 'Details', 'What this profile sets'],
                [CONNECTION_PROFILE_BUTTONS.edit, 'pencil', 'Edit', 'Its name and what it saves'],
                [CONNECTION_PROFILE_BUTTONS.reload, 'refresh', 'Load again', 'Put its settings back'],
            ],
            [[CONNECTION_PROFILE_BUTTONS.remove, 'trash', 'Delete profile', '', true]],
        ],
    },
    {
        key: 'lorebook',
        on: () => deps.lorebookUiOn(),
        host: () => find(LOREBOOK_BUTTONS.rename)?.parentElement,
        marks: () => [document.querySelector(WORLD_INFO_DRAWER), find(LOREBOOK_BUTTONS.rename)?.parentElement],
        title: 'Lorebook options',
        pills: [[LOREBOOK_BUTTONS.newEntry, 'plus', 'New entry', true]],
        menu: [
            [
                [LOREBOOK_BUTTONS.openAll, 'chevron-down', 'Open all entries'],
                [LOREBOOK_BUTTONS.closeAll, 'chevron-up', 'Close all entries'],
                [LOREBOOK_BUTTONS.fillTitles, 'type', 'Fill empty titles', 'Uses each entry\'s keywords'],
                [LOREBOOK_BUTTONS.applySort, 'sort', 'Save this order', 'The current sorting becomes each entry\'s Order'],
                [LOREBOOK_BUTTONS.refresh, 'refresh', 'Reload entries'],
            ],
            [
                [LOREBOOK_BUTTONS.rename, 'pencil', 'Rename lorebook'],
                [LOREBOOK_BUTTONS.duplicate, 'copy', 'Duplicate lorebook'],
                [LOREBOOK_BUTTONS.exportBook, 'file-export', 'Export lorebook'],
            ],
            [[LOREBOOK_BUTTONS.remove, 'trash', 'Delete lorebook', '', true]],
        ],
    },
    {
        // The prompt list (Presets → Prompts): the picker of prompts not in the list, then what can be done with it.
        key: 'prompts',
        on: () => deps.settings().touchSizing,
        host: () => document.querySelector(PROMPT_LIST_FOOTER),
        marks: () => [document.querySelector(PROMPT_LIST_FOOTER)],
        title: 'Prompt list options',
        pills: [
            [PROMPT_LIST_BUTTONS.insert, 'plus', 'Add to list'],
            [PROMPT_LIST_BUTTONS.create, 'file-plus', 'New prompt'],
        ],
        menu: [
            [
                [PROMPT_LIST_BUTTONS.importList, 'file-import', 'Import prompt list'],
                [PROMPT_LIST_BUTTONS.exportList, 'file-export', 'Export prompt list'],
                [PROMPT_LIST_BUTTONS.reset, 'reset', 'Reset prompt list', 'Back to SillyTavern\'s order for this character'],
            ],
            [[PROMPT_LIST_BUTTONS.remove, 'trash', 'Delete the picked prompt', '', true]],
        ],
    },
    ...['context', 'instruct', 'sysprompt', 'reasoning'].map(templateToolbar),
    {
        // Quick Reply's set editor: the set picker, then New set and ⋯ (its header row, `.qr--head`).
        key: 'quick-reply',
        on: () => deps.settings().touchSizing,
        host: () => find(QUICK_REPLY_SET)?.closest('.qr--head'),
        marks: () => [find(QUICK_REPLY_SET)?.parentElement],
        title: 'Set options',
        pills: [[QUICK_REPLY_BUTTONS.create, 'plus', 'New set', true]],
        menu: [
            [
                [QUICK_REPLY_BUTTONS.rename, 'pencil', 'Rename set'],
                [QUICK_REPLY_BUTTONS.duplicate, 'copy', 'Duplicate set'],
                [QUICK_REPLY_BUTTONS.importSet, 'file-import', 'Import set'],
                [QUICK_REPLY_BUTTONS.exportSet, 'file-export', 'Export set'],
            ],
            [[QUICK_REPLY_BUTTONS.remove, 'trash', 'Delete set', '', true]],
        ],
    },
];

/** What is drawn again on its own, taking our row with it: SillyTavern's prompt list and Quick Reply's page. The row goes back before the next frame. */
const REDRAWN: { page: string; find: () => HTMLElement | null; subtree: boolean; observer: MutationObserver | null; target: HTMLElement | null; timer: number }[] = [
    { page: 'ai-config-button', find: () => document.getElementById(PROMPT_LIST), subtree: true, observer: null, target: null, timer: 0 },
    { page: 'extensions-settings-button', find: () => document.querySelector(QUICK_REPLY_PAGE), subtree: false, observer: null, target: null, timer: 0 },
];

function watchRedrawn() {
    for (const watch of REDRAWN) {
        const target = watch.find();
        if (watch.target === target) continue;
        watch.observer?.disconnect();
        watch.target = target;
        const again = safe('a redrawn page', () => {
            if (!deps.active() || !target) return;
            // Its switches and their notes were drawn again too.
            if (!watch.subtree) deps.describeSettings(target);
            syncToolbars();
        });
        watch.observer = target && new MutationObserver(safe('a redrawn page', () => {
            window.clearTimeout(watch.timer);
            if (currentPageId() === watch.page || isFloatingWindowOpen(watch.page)) again();
            // Out of sight they are drawn many times for one chat: once at the end is enough.
            else watch.timer = window.setTimeout(again, 300);
        }));
        watch.observer?.observe(target!, { childList: true, subtree: watch.subtree });
    }
}

export function teardownToolbars() {
    for (const watch of REDRAWN) {
        window.clearTimeout(watch.timer);
        watch.observer?.disconnect();
        watch.observer = watch.target = null;
    }
    document.querySelectorAll('.pt-tb').forEach(node => node.remove());
    document.querySelectorAll('.pt-tb-managed').forEach(node => node.classList.remove('pt-tb-managed'));
}

function openMenu(spec: Toolbar, anchor: HTMLElement) {
    const row = ([id, icon, label, note = '', danger = false]: MenuRow) => {
        const target = find(id);
        if (!target) return null;
        return deps.actionRow(deps.ui(icon, 'pt-menu-row-icon'), label, note, () => {
            deps.closeSheet(true);
            target.click();
        }, danger);
    };
    deps.showSheet(new deps.MenuSheet({
        title: t(spec.title),
        anchor,
        fill: body => {
            for (const group of spec.menu) {
                const rows = group.map(row).filter(Boolean);
                if (rows.length) body.append(h('div', { class: 'pt-menu-list' }, rows));
            }
        },
    }));
}

function build(spec: Toolbar, host: Element) {
    const pill = ([id, icon, label, primary = false]: Pill) => {
        const target = find(id);
        if (!target) return null;
        return h('button', {
            type: 'button',
            class: `pt-preset-act pt-focus pt-press${primary ? ' pt-preset-act--primary' : ''}`,
            onclick: () => {
                deps.buzz(6);
                target.click();
            },
        }, [deps.ui(icon), h('span', { text: label })]);
    };
    const more = h('button', {
        type: 'button',
        class: 'pt-preset-act pt-tb-more pt-focus pt-press',
        'aria-label': spec.title,
        title: spec.title,
        onclick: () => {
            deps.buzz(6);
            openMenu(spec, more);
        },
    }, [deps.ui('ellipsis')]);
    host.after(h('div', { class: `pt-preset-actions pt-tb pt-tb--${spec.key}` }, [...spec.pills.map(pill), more].filter(Boolean)));
    for (const node of spec.marks()) mark(node, 'pt-tb-managed');
}

/** Builds each toolbar whose SillyTavern row exists; cheap when they are already there. */
export function syncToolbars() {
    if (!deps?.active()) {
        teardownToolbars();
        return;
    }
    watchRedrawn();
    for (const spec of TOOLBARS) {
        const host = spec.host();
        const mine = document.querySelector(`.pt-tb--${spec.key}`);
        if (!spec.on() || !host) {
            if (mine) {
                mine.remove();
                for (const node of spec.marks()) node?.classList.remove('pt-tb-managed');
            }
            continue;
        }
        if (mine && host.nextElementSibling === mine) continue;
        mine?.remove();
        build(spec, host);
    }
}
