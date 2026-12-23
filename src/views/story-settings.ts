// Settings → Pocket Tavern → Story tools (DESIGN.md → Playing along): what helps with an open chat as a list, and a page for each
// with its switch and its choices.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button } from '../ui/button.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { settingGroups } from '../ui/setting-fields.ts';
import type { PageSpec } from '../shell/page.ts';
import type { SettingActions, SettingSection } from '../ui/setting-fields.ts';

export type StoryTool = 'story' | 'memory' | 'now' | 'next' | 'texts' | 'scene';

/** One tool: its switch, its settings, and how to put them back. */
export type Tool = SettingActions<Record<string, unknown>> & {
    sections: SettingSection<Record<string, unknown>>[];
    enabled: () => boolean;
    setEnabled: (on: boolean) => void;
    reset: () => void;
};

const TOOLS: { id: StoryTool; title: string; subtitle: string; icon: string }[] = [
    { id: 'story', title: 'Story', subtitle: 'A recap, saved moments and a map of its paths', icon: 'book-open' },
    { id: 'memory', title: 'Memory', subtitle: 'What the AI must not forget, however long the chat gets', icon: 'brain' },
    { id: 'now', title: 'Right now', subtitle: 'Where everyone is and how they are, at the top of the chat', icon: 'map-pin' },
    { id: 'next', title: 'What happens next', subtitle: 'Ideas for what you do, or what the story does', icon: 'dices' },
    { id: 'texts', title: 'Texts', subtitle: 'Messages on the phone, outside the scene', icon: 'texting' },
    { id: 'scene', title: 'Scene view', subtitle: 'The story a few lines at a time, with the character on screen', icon: 'clapperboard' },
];

/** The one whose page is open. */
let open: StoryTool = 'story';
export function showTool(id: StoryTool) {
    open = id;
}
export const shownTool = () => open;

export function storySettingsPage(actions: { tool: (id: StoryTool) => Tool; openTool: () => void }): PageSpec {
    return {
        title: 'Story tools',
        long: 'Recap, memory, right now, ideas, texts, scenes',
        icon: 'book-open',
        render: body => {
            body.append(h('p', { class: 'pt-choice-note', text: 'None of these asks your AI by itself. It is asked when you press a button, or as often as you choose here.' }), listGroup({ rows: TOOLS.map(({ id, title, subtitle, icon }) => listRow({
                title, subtitle, icon, end: 'picker', value: t(actions.tool(id).enabled() ? 'On' : 'Off'),
                onClick: () => {
                    open = id;
                    actions.openTool();
                },
            })) }));
        },
    };
}

export function storyToolPage(actions: { tool: (id: StoryTool) => Tool; refresh: () => void }): PageSpec {
    const now = () => TOOLS.find(({ id }) => id === open)!;
    return {
        title: 'Story tools',
        rawTitle: () => t(now().title),
        icon: 'book-open',
        render: body => {
            const { id, title, subtitle } = now();
            const tool = actions.tool(id);
            body.append(listGroup({ rows: [listRow({ title, subtitle, end: 'toggle', checked: tool.enabled(), onToggle: on => {
                tool.setEnabled(on);
                actions.refresh();
            } })] }));
            if (!tool.enabled()) return;
            body.append(...settingGroups(tool.sections, tool), h('div', { class: 'pt-draft-buttons' }, [button({ label: 'Reset to defaults', icon: 'reset', onClick: tool.reset })]));
        },
    };
}
