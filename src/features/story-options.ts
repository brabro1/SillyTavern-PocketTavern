// The settings of the Story page and Scene view (DESIGN.md → Story, Scene view → Its settings). Kept in Pocket Tavern's
// settings under `story` and `scene`.
import { defaultsOf } from '../ui/setting-fields.ts';
import type { SettingSection } from '../ui/setting-fields.ts';
import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'settings'> & { save: () => void } = null!;

export function setupStoryOptions(supplied: typeof deps) {
    deps = supplied;
}

export type StoryOptions = { recapLength: 'short' | 'medium' | 'long'; recapLanguage: string; recapNotes: string; moments: boolean; map: boolean; numbers: boolean };
export type SceneOptions = { button: boolean; every: boolean; lines: 'few' | 'normal' | 'many'; size: 'small' | 'normal' | 'large'; back: 'chat' | 'picture' | 'plain'; others: boolean };

export const STORY_SECTIONS: SettingSection<StoryOptions>[] = [
    ['The recap', [
        { key: 'recapLength', type: 'select', def: 'medium', label: 'Length', options: [['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']], hint: 'How much the recap tells.' },
        { key: 'recapLanguage', type: 'text', def: '', label: 'Language', placeholder: 'The same as the chat', hint: 'What the recap is written in.' },
        { key: 'recapNotes', type: 'area', def: '', label: 'Your notes for the recap', placeholder: 'Keep track of who owes whom.', hint: 'Goes with every recap.' },
    ]],
    ['On the page', [
        { key: 'moments', type: 'bool', def: true, label: 'Moments', hint: 'The messages you saved, and Save moment in the message menu.' },
        { key: 'map', type: 'bool', def: true, label: 'Map', hint: 'Every path this story took.' },
        { key: 'numbers', type: 'bool', def: true, label: 'In numbers', hint: 'Words, reading time and who wrote how much.' },
    ]],
];
export const SCENE_SECTIONS: SettingSection<SceneOptions>[] = [
    ['How a scene shows', [
        { key: 'every', type: 'bool', def: false, label: 'Open every chat as a scene', hint: 'A chat you turn back into a chat stays one.' },
        { key: 'button', type: 'bool', def: true, label: 'Button in the header', hint: "Between scene and chat, for chats that were a scene. The chat's ⋯ always has it." },
        { key: 'lines', type: 'select', def: 'normal', label: 'How much at a time', options: [['few', 'A line or two'], ['normal', 'A few lines'], ['many', 'A whole paragraph']], hint: 'How much of a message shows before you go on.' },
        { key: 'size', type: 'select', def: 'normal', label: 'Text size', options: [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], hint: 'Of the words in a scene.' },
        { key: 'back', type: 'select', def: 'chat', label: 'Behind the character', options: [['chat', "The chat's background"], ['picture', 'Their own picture, out of focus'], ['plain', 'Nothing']], hint: 'What the character stands in front of.' },
        { key: 'others', type: 'bool', def: true, label: 'Others beside them', hint: 'In a group on a computer, those who spoke lately stand beside the one who speaks.' },
    ]],
];
const STORY = defaultsOf(STORY_SECTIONS) as StoryOptions;
const SCENE = defaultsOf(SCENE_SECTIONS) as SceneOptions;

export const storyOptions = (): StoryOptions => ({ ...STORY, ...(deps?.settings()?.story as Partial<StoryOptions> | undefined) });
export const sceneOptions = (): SceneOptions => ({ ...SCENE, ...(deps?.settings()?.scene as Partial<SceneOptions> | undefined) });

export function setStoryOption(which: 'story' | 'scene', key: string, value: unknown) {
    deps.settings()[which] = { ...(deps.settings()[which] as object | undefined), [key]: value };
    deps.save();
}

export function resetStoryOptions() {
    deps.settings().story = {};
    deps.settings().scene = {};
    deps.save();
}

export const storyOffered = () => deps?.settings()?.storyPage !== false;
/** Whether messages can be saved as moments. */
export const momentsOffered = () => storyOffered() && storyOptions().moments;
export const sceneOffered = () => deps?.settings()?.sceneView !== false;
