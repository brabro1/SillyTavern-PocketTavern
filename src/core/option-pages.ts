// The settings pages of what 4.0 brought (DESIGN.md → Settings inventory): Create with help, and Story and Scene view, each with
// what it reads and saves.
import { profileNames } from '../features/draft/draft.ts';
import { AVOID, CREATE_SECTIONS, createOptions, resetCreateOptions, setCreateOption, setPartOption } from '../features/create-options.ts';
import { builtInCraft, builtInTask, builtInWords } from '../features/create-prompts.ts';
import { startAsSet } from '../features/create.ts';
import { resetStoryOptions, SCENE_SECTIONS, sceneOptions, setStoryOption, STORY_SECTIONS, storyOptions } from '../features/story-options.ts';
import { syncScene } from '../features/scene.ts';
import { currentShell } from '../shell/app-shell.ts';
import { openChoiceSheet } from '../shell/choice-sheet.ts';
import { definePage, refreshOwnPage } from '../shell/page.ts';
import { openPage } from '../shell/pages.ts';
import { createPartPage, createSettingsPage } from '../views/create-settings.ts';
import { storySettingsPage } from '../views/story-settings.ts';
import { t } from './i18n.ts';
import { settings } from './state.ts';

const said = (name: string) => globalThis.toastr?.success?.(t('Settings reset'), t(name), { timeOut: 1500 });

/** `flip` turns one of the three on or off, as its switch on the Pocket Tavern page does. */
export function defineOptionPages(flip: (key: 'createHelp' | 'storyPage' | 'sceneView') => void) {
    const create = {
        sections: CREATE_SECTIONS,
        settings: createOptions,
        set: (key: string, value: unknown) => {
            setCreateOption(key, value);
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
        refresh: refreshOwnPage,
        reset: () => {
            resetCreateOptions();
            startAsSet();
            refreshOwnPage();
            said('Create with help');
        },
    };
    definePage('pt-create-settings', createSettingsPage(create));
    definePage('pt-create-part', createPartPage(create));
    const sceneChanged = () => {
        syncScene();
        currentShell()?.syncSceneControls();
    };
    definePage('pt-story-settings', storySettingsPage({
        story: { sections: STORY_SECTIONS, settings: storyOptions, set: (key, value) => setStoryOption('story', key, value), pick: openChoiceSheet, enabled: () => !!settings.storyPage, setEnabled: () => flip('storyPage') },
        scene: {
            sections: SCENE_SECTIONS, settings: sceneOptions, pick: openChoiceSheet, enabled: () => !!settings.sceneView, setEnabled: () => flip('sceneView'),
            set: (key, value) => {
                setStoryOption('scene', key, value);
                sceneChanged();
            },
        },
        reset: () => {
            resetStoryOptions();
            sceneChanged();
            refreshOwnPage();
            said('Story and Scene view');
        },
    }));
}
