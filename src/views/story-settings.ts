// Settings → Pocket Tavern → Story and Scene view (DESIGN.md → Story, Scene view).
import { h } from '../core/dom.ts';
import { button } from '../ui/button.ts';
import { filterField } from '../ui/filter.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { settingGroups } from '../ui/setting-fields.ts';
import type { PageSpec } from '../shell/page.ts';
import type { SettingActions, SettingSection } from '../ui/setting-fields.ts';
import type { SceneOptions, StoryOptions } from '../features/story-options.ts';

type Half<S> = SettingActions<S> & { sections: SettingSection<S>[]; enabled: () => boolean; setEnabled: (on: boolean) => void };

export function storySettingsPage(actions: { story: Half<StoryOptions>; scene: Half<SceneOptions>; reset: () => void }): PageSpec {
    return {
        title: 'Story and Scene view',
        long: 'The recap, moments and map of a chat, and chats as scenes',
        icon: 'book-open',
        render: body => {
            const { story, scene } = actions;
            body.append(
                filterField(body),
                listGroup({ rows: [
                    listRow({ title: 'Story', subtitle: "In a chat's ⋯: a recap, saved moments and a map of its paths.", end: 'toggle', checked: story.enabled(), onToggle: story.setEnabled }),
                    listRow({ title: 'Scene view', subtitle: "In a chat's ⋯: the story a few lines at a time, with the character on screen.", end: 'toggle', checked: scene.enabled(), onToggle: scene.setEnabled }),
                ] }),
                ...settingGroups(story.sections, story),
                ...settingGroups(scene.sections, scene),
                h('div', { class: 'pt-draft-buttons' }, [button({ label: 'Reset to defaults', icon: 'reset', onClick: actions.reset })]),
            );
        },
    };
}
