// The settings of the lorebook pages (DESIGN.md → Lorebooks → Settings). Kept in Pocket Tavern's settings under `lore`; whether
// the pages are used at all is the switch `lorePages`.
import { defaultsOf } from '../../ui/setting-fields.ts';
import { PLACES } from './fields.ts';
import { LORE_SORTS } from './order.ts';
import type { SettingSection } from '../../ui/setting-fields.ts';
import type { AppDeps } from '../../core/deps.ts';
import type { LoreValues } from './fields.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'settings' | 'lorebookUiOn'> & { save: () => void } = null!;

export function setupLoreOptions(supplied: typeof deps) {
    deps = supplied;
}

export type LoreOptions = {
    advanced: boolean; preview: boolean; keys: boolean; sort: string; use: string; place: string; order: number;
    /** What Advanced editing remembers: list or table, its columns, closed folders, and which folder a lorebook is in. */
    view: 'list' | 'table'; columns: string[]; closed: string[]; books: Record<string, string>;
};

export const LORE_SECTIONS: SettingSection<LoreOptions>[] = [
    ['Editing', [
        { key: 'advanced', type: 'bool', def: false, label: 'Advanced editing', hint: 'Every choice of an entry in tabs, a table of all entries, folders, and changing many at once.' },
    ]],
    ['The list of entries', [
        { key: 'preview', type: 'bool', def: true, label: 'Show what they say', hint: 'The first lines under each name.' },
        { key: 'keys', type: 'bool', def: true, label: 'Show their keywords', hint: 'What brings each one in.' },
        { key: 'sort', type: 'select', def: 'custom', label: 'Sorted by', options: LORE_SORTS, hint: 'How a lorebook opens.' },
    ]],
    ['New entries', [
        { key: 'use', type: 'select', def: 'keys', label: 'Used', options: [['keys', 'When a keyword is said'], ['always', 'Always']], hint: '' },
        { key: 'place', type: 'select', def: '0', label: 'Where they go', options: PLACES.filter(([id]) => id !== '7'), hint: '' },
        { key: 'order', type: 'number', def: 100, label: 'Order', hint: 'Of two in the same place, the higher number comes later and counts more.' },
    ]],
];
const DEFAULTS: LoreOptions = { ...(defaultsOf(LORE_SECTIONS) as LoreOptions), view: 'list', columns: ['use', 'place', 'depth', 'order', 'chance'], closed: [], books: {} };

export const loreOptions = (): LoreOptions => ({ ...DEFAULTS, ...(deps?.settings()?.lore as Partial<LoreOptions> | undefined) });

export function setLoreOption<K extends keyof LoreOptions>(key: K, value: LoreOptions[K]) {
    deps.settings().lore = { ...(deps.settings().lore as object | undefined), [key]: value };
    deps.save();
}

/** Puts the choices back; which folder a lorebook is in stays. */
export function resetLoreOptions() {
    const { books } = loreOptions();
    deps.settings().lore = Object.keys(books).length ? { books } : {};
    deps.save();
}

/** Whether a lorebook opens in Pocket Tavern's own pages. */
export const lorePagesOn = () => deps?.settings()?.lorePages !== false && deps.lorebookUiOn();

/** What a new entry starts with. */
export const newEntryValues = (): Pick<LoreValues, 'use' | 'place' | 'order'> => {
    const { use, place, order } = loreOptions();
    return { use, place, order };
};
