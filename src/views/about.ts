// Settings → About (DESIGN.md → Settings inventory): the version, What's new, updates, installing as an
// app, and where to read more or report a problem.
import { h } from '../core/dom.ts';
import { listGroup, listRow } from '../ui/list.ts';
import type { PageSpec } from '../shell/page.ts';

const REPO = 'https://github.com/brabro1/SillyTavern-PocketTavern';

/**
 * @param actions supplied by the shell
 * @param actions.updatePocketTavern shows its progress in the row's value
 * @param actions.sillyTavernUpdates null where the app around SillyTavern updates it (TauriTavern)
 * @param actions.installApp null once it is installed, and where it is an app already
 * @param actions.openLink opens a page in a new tab
 */
export function aboutPage(actions: { version: string; openFirstStart: () => void; openWhatsNew: () => void; updatePocketTavern: (row: HTMLElement) => void; olderVersions: () => void; sillyTavernUpdates: () => ((() => void) | null); installApp: () => ((() => void) | null); openLink: (url: string) => void; }): PageSpec {
    return {
        title: 'About',
        long: 'Version, updates and help',
        icon: 'info',
        render: (body: HTMLElement) => {
            body.append(h('div', { class: 'pt-about-head' }, [
                h('div', { class: 'pt-about-name', role: 'heading', 'aria-level': '2', text: 'Pocket Tavern' }),
                h('div', { class: 'pt-about-version', raw: `v${actions.version}` }),
            ]));
            const update = listRow({ title: 'Update Pocket Tavern', subtitle: 'Check for and install the latest version', icon: 'update', end: 'picker', value: `v${actions.version}`, onClick: () => actions.updatePocketTavern(update) });
            const updates = actions.sillyTavernUpdates();
            const install = actions.installApp();
            body.append(listGroup({ header: 'Updates', rows: [
                listRow({ title: "What's new", subtitle: 'Recent changes and new features', icon: 'star', onClick: actions.openWhatsNew }),
                update,
                listRow({ title: 'Older versions', subtitle: 'Use Pocket Tavern as it was', icon: 'history', onClick: actions.olderVersions }),
                updates ? listRow({ title: 'SillyTavern updates', subtitle: 'Check your SillyTavern version and how to update', icon: 'update', onClick: updates }) : null,
                install ? listRow({ title: 'Install as an app', subtitle: 'Opens full screen from your home screen.', icon: 'app-install', onClick: install }) : null,
            ].filter(Boolean) }));
            body.append(listGroup({ header: 'Help', rows: [
                listRow({ title: 'First steps', subtitle: 'Your AI, who you are, and someone to talk to', icon: 'footsteps', onClick: () => actions.openFirstStart() }),
                listRow({ title: 'Guide', subtitle: 'How to use Pocket Tavern', icon: 'signpost', end: 'none', onClick: () => actions.openLink(`${REPO}/blob/main/docs/guide.md`) }),
                listRow({ title: 'GitHub', subtitle: 'Code, releases and notes', icon: 'external', end: 'none', onClick: () => actions.openLink(REPO) }),
                listRow({ title: 'Report a problem', subtitle: 'Opens a new issue on GitHub', icon: 'flag', end: 'none', onClick: () => actions.openLink(`${REPO}/issues/new/choose`) }),
            ] }));
        },
    };
}
