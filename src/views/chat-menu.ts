// The chat's ⋯ menu (DESIGN.md → Key screens → The chat; Where everything lives): everything about the
// open chat in one place. Each row runs SillyTavern's own control or function, passed in by the shell.
import { listGroup, listRow } from '../ui/list.ts';

/**
 * @param actions supplied by the shell; a missing action leaves its row out
 * @param actions.search Search in this chat
 * @param actions.story open the Story page
 * @param actions.now Where everyone is and how they are
 * @param actions.text write to the character outside the scene
 * @param actions.scene show the chat as a scene, or as a chat again
 *        SillyTavern's own items for this chat that it shows right now (checkpoint, branch, group)
 * @param actions.chatFiles every saved chat with this character: export, rename or delete
 * @param actions.deleteMessages pick messages to delete (SillyTavern's own mode)
 */
export function chatMenu(actions: { search: () => void; story: (() => void) | null; now: (() => void) | null; text: { label: string; run: () => void } | null; scene: (() => void) | null; inScene: boolean; focus?: (() => void) | null; focused?: boolean; translate: (() => void) | null; rename: () => void; chatItems: { label: string; subtitle?: string; icon: string; run: () => void; }[]; chatFiles: () => void; deleteMessages: (() => void) | null; }): HTMLElement[] {
    const groups = [
        listGroup({ rows: [
            listRow({ title: 'Search this chat', icon: 'search', end: 'none', onClick: actions.search }),
            ...(actions.story ? [listRow({ title: 'Story', subtitle: 'Recap, memory, moments and every path you tried', icon: 'book-open', end: 'none', onClick: actions.story })] : []),
            ...(actions.now ? [listRow({ title: 'Right now', subtitle: 'Where everyone is and how they are', icon: 'map-pin', end: 'none', onClick: actions.now })] : []),
            ...(actions.text ? [listRow({ rawTitle: actions.text.label, subtitle: 'Messages on the phone, outside the scene', icon: 'texting', end: 'none', onClick: actions.text.run })] : []),
            ...(actions.scene ? [actions.inScene
                ? listRow({ title: 'Show as chat', icon: 'message-text', end: 'none', onClick: actions.scene })
                : listRow({ title: 'Scene view', subtitle: 'The story a few lines at a time, with the character on screen', icon: 'clapperboard', end: 'none', onClick: actions.scene })] : []),
            ...(actions.focus ? [listRow({ title: actions.focused ? 'Exit focus mode' : 'Focus mode', icon: actions.focused ? 'minimize' : 'maximize', end: 'none', onClick: actions.focus })] : []),
            ...(actions.translate ? [listRow({ title: 'Translate chat', icon: 'languages', end: 'none', onClick: actions.translate })] : []),
            listRow({ title: 'Rename', icon: 'pencil', end: 'none', onClick: actions.rename }),
            ...actions.chatItems.map(item => listRow({ title: item.label, subtitle: item.subtitle, icon: item.icon, end: 'none', onClick: item.run })),
            listRow({ title: 'Chat files', subtitle: 'Every saved chat with this character: export or delete them', icon: 'history', end: 'none', onClick: actions.chatFiles }),
        ] }),
    ];
    // Destructive items come last, after a separator, in danger red (DESIGN.md → Menus).
    if (actions.deleteMessages) {
        const remove = listRow({ title: 'Delete messages', subtitle: 'Pick messages to remove', icon: 'trash', end: 'none', onClick: actions.deleteMessages });
        remove.classList.add('pt-list-row--danger');
        groups.push(listGroup({ rows: [remove] }));
    }
    return groups;
}
