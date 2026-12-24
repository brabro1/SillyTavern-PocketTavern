// The settings pages of what 4.0 brought (DESIGN.md → Settings inventory): the assistant, and the Story tools, each with
// what it reads and saves.
import { profileNames } from '../features/draft/draft.ts';
import { AVOID, CREATE_SECTIONS, createOptions, resetCreateOptions, setCreateOption, setPartOption } from '../features/create-options.ts';
import { builtInCraft, builtInTask, builtInWords } from '../features/create-prompts.ts';
import { startAsSet } from '../features/create.ts';
import { resetStoryOptions, SCENE_SECTIONS, sceneOptions, setStoryOption, STORY_SECTIONS, storyOptions } from '../features/story-options.ts';
import { PLAY_SECTIONS, PLAY_SWITCHES, playOptions, resetPlayOptions, setPlayOption } from '../features/play-options.ts';
import { syncPlay } from '../shell/play.ts';
import { syncScene } from '../features/scene.ts';
import { currentShell } from '../shell/app-shell.ts';
import { openChoiceSheet } from '../shell/choice-sheet.ts';
import { definePage, refreshOwnPage } from '../shell/page.ts';
import { openPage } from '../shell/pages.ts';
import { createPartPage, createSettingsPage } from '../views/create-settings.ts';
import { showTool, storySettingsPage, storyToolPage } from '../views/story-settings.ts';
import type { StoryTool, Tool } from '../views/story-settings.ts';
import { HOME } from '../features/assistant/topic.ts';
import { openAssistant } from './assistant.ts';
import { t } from './i18n.ts';
import { settings } from './state.ts';

const said = (name: string) => globalThis.toastr?.success?.(t('Settings reset'), t(name), { timeOut: 1500 });

const SWITCH_OF = { story: 'storyPage', scene: 'sceneView', ...PLAY_SWITCHES } as const;
const TOOL_NAMES: Record<StoryTool, string> = { story: 'Story', memory: 'Memory', now: 'Right now', next: 'What happens next', texts: 'Texts', scene: 'Scene view' };

/** `flip` turns one of them on or off, as its switch on the Pocket Tavern page does. */
export function defineOptionPages(flip: (key: 'createHelp' | (typeof SWITCH_OF)[StoryTool]) => void) {
    const create = {
        sections: CREATE_SECTIONS,
        settings: createOptions,
        set: (key: string, value: unknown) => {
            setCreateOption(key, value);
            currentShell()?.update();
            startAsSet();
        },
        pick: openChoiceSheet,
        profiles: profileNames,
        builtIn: () => AVOID.join('\n'),
        enabled: () => !!settings.createHelp,
        setEnabled: () => flip('createHelp'),
        setPart: setPartOption,
        builtInTask: (which: string) => (which === 'craft' ? builtInCraft() : builtInTask(which as Parameters<typeof builtInTask>[0])),
        builtInWords: (part: Parameters<typeof builtInTask>[0]) => builtInWords(part, createOptions().length),
        openPart: () => openPage('pt-create-part'),
        open: () => void openAssistant(HOME),
        refresh: refreshOwnPage,
        reset: () => {
            resetCreateOptions();
            currentShell()?.update();
            startAsSet();
            refreshOwnPage();
            said('Assistant');
        },
    };
    definePage('pt-create-settings', createSettingsPage(create));
    definePage('pt-create-part', createPartPage(create));
    const sceneChanged = () => {
        syncScene();
        currentShell()?.syncSceneControls();
    };
    /** What a change shows at once. */
    const changed = (id: StoryTool) => (id === 'scene' ? sceneChanged() : id === 'now' || id === 'memory' ? syncPlay() : undefined);
    const tool = (id: StoryTool): Tool => {
        const own = id === 'story' || id === 'scene';
        return {
            sections: (id === 'story' ? STORY_SECTIONS : id === 'scene' ? SCENE_SECTIONS : PLAY_SECTIONS[id]) as unknown as Tool['sections'],
            settings: () => (id === 'story' ? storyOptions() : id === 'scene' ? sceneOptions() : playOptions(id)) as Record<string, unknown>,
            set: (key, value) => {
                if (own) setStoryOption(id, key, value);
                else setPlayOption(id, key, value);
                changed(id);
            },
            pick: openChoiceSheet,
            profiles: profileNames,
            enabled: () => !!settings[SWITCH_OF[id]],
            setEnabled: () => {
                flip(SWITCH_OF[id]);
                changed(id);
            },
            reset: () => {
                if (own) resetStoryOptions(id);
                else resetPlayOptions(id);
                changed(id);
                refreshOwnPage();
                said(TOOL_NAMES[id]);
            },
        };
    };
    definePage('pt-story-settings', storySettingsPage({ tool, openTool: () => openPage('pt-story-tool') }));
    definePage('pt-story-tool', storyToolPage({ tool, refresh: refreshOwnPage }));
}

/** Opens one tool's settings, from the tool itself. */
export function openToolSettings(id: StoryTool) {
    showTool(id);
    openPage('pt-story-tool');
}
