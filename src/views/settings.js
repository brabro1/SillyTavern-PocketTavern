// The Settings place (DESIGN.md → Key screens → Settings): flat depth-1 overview with Search settings,
// Pocket Tavern's own settings, and every SillyTavern settings section directly one click away.
// On phones, Personas and Extensions (and extension menus) live here too; desktop puts them on the rail.
import { h } from '../core/dom.js';
import { svgIcon } from '../ui/icons.js';
import { listGroup, listRow } from '../ui/list.js';

/** SillyTavern pages that belong to Settings (and any page another extension adds). */
export const SETTINGS_PAGES = ['user-settings-button', 'persona-management-button', 'backgrounds-button', 'extensions-settings-button'];

/** Pocket Tavern's own pages inside Settings: Back from them returns to Settings. */
export const SETTINGS_OWN_PAGES = ['pt-appearance', 'pt-display', 'pt-interface', 'pt-css', 'pt-pocket', 'pt-about', 'pt-draft', 'pt-sync', 'pt-voice', 'pt-theme-edit', 'pt-code'];

/** Pages opened from another settings page, and that page: Back returns there (the code editor's is set as it opens). */
export const SUB_PAGES = {
    'pt-draft': 'pt-pocket',
    'pt-sync': 'pt-pocket',
    'pt-voice': 'pt-pocket',
    'pt-theme-edit': 'pt-appearance',
    'pt-code': 'pt-css',
};

/**
 * @param {object} actions supplied by the shell
 * @param {(id: string) => void} actions.openPage opens one of SillyTavern's pages by its drawer id, or one of Pocket Tavern's
 * @param {(section: string) => void} [actions.openSection] opens one SillyTavern settings section directly at depth 1
 * @param {() => void} [actions.searchSettings] opens Find a setting for SillyTavern settings
 * @param {{ id: string, icon: string, title: string, note: string }[]} [actions.sillyTavernSections]
 * @param {() => boolean} [actions.desktop] true while the desktop direct rail is shown
 * @param {() => { id: string, title: string, icon: string }[]} actions.extensionPages pages other extensions added
 * @param {(name: string) => Node | undefined} [actions.iconFor] builds a 20px icon node for a drawer icon name
 * @param {() => boolean} [actions.separateExtensions] true while Extensions has its own navigation button (issue #18)
 * @param {() => string} actions.themeName the theme in use (may be a SillyTavern theme's own name)
 * @param {string} actions.version
 * @returns {import('../shell/page.js').PageSpec}
 */
export function settingsPage(actions) {
    return {
        title: 'Settings',
        long: '',
        icon: 'settings',
        render: body => {
            const desktop = !!actions.desktop?.();
            const separate = desktop || !!actions.separateExtensions?.();
            const others = separate ? [] : actions.extensionPages();
            const sections = actions.sillyTavernSections ?? [];

            if (actions.searchSettings) {
                body.append(h('button', {
                    type: 'button',
                    class: 'pt-search-field',
                    onclick: () => actions.searchSettings(),
                }, [svgIcon('search'), h('span', { text: 'Search settings' })]));
            }

            const pocketRows = [
                listRow({ title: 'Appearance', subtitle: 'Themes, your own themes, accent and background', icon: 'palette', end: 'picker', value: actions.themeName(), onClick: () => actions.openPage('pt-appearance') }),
                listRow({ title: 'Messages', subtitle: 'Chat look, text, avatars and names', icon: 'message-text', onClick: () => actions.openPage('pt-display') }),
                listRow({ title: 'Interface', subtitle: 'Layout, shape, font and motion', icon: 'layout', onClick: () => actions.openPage('pt-interface') }),
                listRow({ title: 'Your CSS', subtitle: "Your own style rules and SillyTavern's Custom CSS", icon: 'code', onClick: () => actions.openPage('pt-css') }),
                listRow({ title: 'Pocket Tavern', subtitle: 'Where it runs, tools and how it behaves', icon: 'pocket', onClick: () => actions.openPage('pt-pocket') }),
                listRow({ title: 'About', subtitle: 'Version, updates and help', icon: 'info', end: 'picker', value: `v${actions.version}`, onClick: () => actions.openPage('pt-about') }),
            ];
            body.append(listGroup({ header: 'Pocket Tavern', rows: pocketRows }));

            if (!desktop) {
                const phoneRows = [
                    listRow({ title: 'Personas', subtitle: 'Who you are in the chat', icon: 'smile', onClick: () => actions.openPage('persona-management-button') }),
                ];
                if (!separate) {
                    phoneRows.push(listRow({ title: 'Extensions', subtitle: 'Extensions and add-ons', icon: 'puzzle', onClick: () => actions.openPage('extensions-settings-button') }));
                }
                body.append(listGroup({ rows: phoneRows }));
            }

            if (sections.length && actions.openSection) {
                body.append(listGroup({
                    header: 'SillyTavern',
                    // Custom CSS is on Your CSS, beside Pocket Tavern's own (DESIGN.md → Settings inventory).
                    rows: sections.filter(section => section.id !== 'css').map(section => listRow({
                        title: section.title,
                        subtitle: section.note,
                        icon: section.icon,
                        onClick: () => actions.openSection(section.id),
                    })),
                }));
            } else {
                body.append(listGroup({ rows: [
                    listRow({ title: 'SillyTavern', subtitle: 'Its own settings, by section', icon: 'tavern', onClick: () => actions.openPage('user-settings-button') }),
                ] }));
            }

            if (others.length) {
                body.append(listGroup({
                    header: 'Extension menus',
                    rows: others.map(page => listRow({
                        rawTitle: page.title,
                        icon: 'puzzle',
                        start: actions.iconFor?.(page.icon),
                        onClick: () => actions.openPage(page.id),
                    })),
                }));
            }
        },
    };
}

/**
 * The optional Extensions place (when Settings → Pocket Tavern → Extensions button is on; issue #18):
 * groups third-party extension menus first, then All extensions (SillyTavern's Extensions screen).
 * @param {object} actions
 * @param {(id: string) => void} actions.openPage
 * @param {() => { id: string, title: string, icon: string }[]} actions.extensionPages
 * @param {(name: string) => Node | undefined} [actions.iconFor]
 * @returns {import('../shell/page.js').PageSpec}
 */
export function extensionsPage(actions) {
    return {
        title: 'Extensions',
        long: 'Extensions and add-ons',
        icon: 'puzzle',
        render: body => {
            const others = actions.extensionPages();
            if (others.length) {
                body.append(listGroup({
                    header: 'Extension menus',
                    rows: others.map(page => listRow({
                        rawTitle: page.title,
                        icon: 'puzzle',
                        start: actions.iconFor?.(page.icon),
                        onClick: () => actions.openPage(page.id),
                    })),
                }));
            }
            body.append(listGroup({ rows: [
                listRow({ title: 'All extensions', subtitle: 'Manage extensions and their settings', icon: 'puzzle', onClick: () => actions.openPage('extensions-settings-button') }),
            ] }));
        },
    };
}
