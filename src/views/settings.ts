// The Settings place (DESIGN.md → Key screens → Settings): flat depth-1 overview with Search settings,
// Pocket Tavern's own settings, and every SillyTavern settings section directly one click away.
// On phones, Personas and Extensions (and extension menus) live here too; desktop puts them on the rail.
import { listGroup, listRow } from '../ui/list.ts';
import type { PageSpec } from '../shell/page.ts';

/** SillyTavern pages that belong to Settings (and any page another extension adds). */
export const SETTINGS_PAGES = ['user-settings-button', 'persona-management-button', 'backgrounds-button', 'extensions-settings-button'];

/** The open chat's own pages: no tab is lit for them, and Back returns to the chat. */
export const CHAT_PAGES = ['pt-story', 'pt-texts'];

/** The pages of one lorebook (src/core/lore-pages.ts). */
export const LORE_PAGES = ['pt-lorebook', 'pt-lore-entry', 'pt-lore-part', 'pt-lore-try'];

/** Pocket Tavern's own pages inside Settings: Back from them returns to Settings. */
export const SETTINGS_OWN_PAGES = ['pt-appearance', 'pt-display', 'pt-interface', 'pt-css', 'pt-pocket', 'pt-about', 'pt-versions', 'pt-draft', 'pt-create-settings', 'pt-create-part', 'pt-story-settings', 'pt-story-tool', 'pt-lore-settings', 'pt-sync', 'pt-voice', 'pt-theme-edit', 'pt-bars', 'pt-bars-edit', 'pt-bars-find', 'pt-code'];

/** Pages opened from another settings page, and that page: Back returns there (the code editor's and the assistant's are set as they open). */
export const SUB_PAGES: Record<string, string> = {
    'pt-versions': 'pt-about',
    'pt-draft': 'pt-pocket',
    'pt-create-settings': 'pt-pocket',
    'pt-create-part': 'pt-create-settings',
    'pt-story-settings': 'pt-pocket',
    'pt-story-tool': 'pt-story-settings',
    'pt-lore-settings': 'pt-pocket',
    'pt-lorebook': 'pt-lorebooks',
    'pt-lore-entry': 'pt-lorebook',
    'pt-lore-part': 'pt-lore-entry',
    'pt-lore-try': 'pt-lorebook',
    'pt-sync': 'pt-pocket',
    'pt-voice': 'pt-pocket',
    'pt-theme-edit': 'pt-appearance',
    'pt-bars': 'pt-appearance',
    'pt-bars-edit': 'pt-bars',
    'pt-bars-find': 'pt-bars',
    'pt-code': 'pt-css',
    'pt-create': 'pt-chats',
    'pt-assistant': 'pt-chats',
};

/**
 * @param actions supplied by the shell
 * @param actions.openPage opens one of SillyTavern's pages by its drawer id, or one of Pocket Tavern's
 * @param [actions.openSection] opens one SillyTavern settings section directly at depth 1
 * @param [actions.searchField] Search settings: a field whose results show in place
 * @param [actions.tauriTavern] opens TauriTavern's own settings; null outside it
 * @param [actions.desktop] true while the desktop direct rail is shown
 * @param actions.extensionPages pages other extensions added
 * @param [actions.iconFor] builds a 20px icon node for a drawer icon name
 * @param [actions.separateExtensions] true while Extensions has its own navigation button (issue #18)
 * @param actions.themeName the theme in use (may be a SillyTavern theme's own name)
 */
export function settingsPage(actions: { openPage: (id: string) => void; openSection?: (section: string) => void; searchField?: () => HTMLElement; sillyTavernSections?: { id: string; icon: string; title: string; note: string; }[]; tauriTavern?: () => (() => void) | null; desktop?: () => boolean; extensionPages: () => { id: string; title: string; icon: string; }[]; iconFor?: (name: string) => Node | undefined; separateExtensions?: () => boolean; themeName: () => string; version: string; }): PageSpec {
    return {
        title: 'Settings',
        long: '',
        icon: 'settings',
        render: body => {
            const desktop = !!actions.desktop?.();
            const separate = desktop || !!actions.separateExtensions?.();
            const others = separate ? [] : actions.extensionPages();
            const sections = actions.sillyTavernSections ?? [];

            // Typing searches at once: the results take the place of the rows below (no page or sheet opens first).
            if (actions.searchField) body.append(actions.searchField());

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
                        onClick: () => actions.openSection!(section.id),
                    })),
                }));
            } else {
                body.append(listGroup({ rows: [
                    listRow({ title: 'SillyTavern', subtitle: 'Its own settings, by section', icon: 'tavern', onClick: () => actions.openPage('user-settings-button') }),
                ] }));
            }

            const tauriTavern = actions.tauriTavern?.();
            if (tauriTavern) body.append(listGroup({ rows: [listRow({ rawTitle: 'TauriTavern', subtitle: 'Settings of the app itself: speed, backups and updates', icon: 'phone', onClick: tauriTavern })] }));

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
 */
export function extensionsPage(actions: { openPage: (id: string) => void; extensionPages: () => { id: string; title: string; icon: string; }[]; iconFor?: (name: string) => Node | undefined; }): PageSpec {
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
