// Every setting there is, Pocket Tavern's own and SillyTavern's (DESIGN.md → The assistant → On its first page it also knows the
// app): for Search settings, Search everything and the assistant. Pocket Tavern's pages are drawn out of sight and read, so what
// is found is what they show, and setting one presses the control people press.
import { settingsFor } from '../features/assistant/app.ts';
import { knowsApp } from '../features/create-options.ts';
import { pageSpec, refreshOwnPage } from '../shell/page.ts';
import { comeBackFrom, currentPageId, drawerById, openPage, pageInfo } from '../shell/pages.ts';
import { pageSettingOf, SEARCH_PAGES, settingItemsInTurns } from '../st/setting-items.ts';
import { flashRow, revealSetting } from '../st/settings.ts';
import { sameValue, settingsOn } from '../ui/setting-read.ts';
import { showTool, shownTool } from '../views/story-settings.ts';
import { h } from './dom.ts';
import { t } from './i18n.ts';
import { safe } from './lifecycle.ts';
import { normalizeText } from './state.ts';
import type { AppSetting, Side } from '../features/assistant/app.ts';
import type { SettingItem } from '../st/setting-search.ts';
import type { PageSetting } from '../ui/setting-read.ts';
import type { StoryTool } from '../views/story-settings.ts';

const SOURCE = 'setting map';
const ASSISTANT = 'pt-assistant';
type Page = { id: string; /** The page its row is on. */ under?: string; tool?: StoryTool; /** Only the page itself: what is on it is people's own, or private. */ closed?: boolean };
const PAGES: Page[] = [
    { id: 'pt-appearance' }, { id: 'pt-bars', under: 'pt-appearance' }, { id: 'pt-display' }, { id: 'pt-interface' }, { id: 'pt-pocket' }, { id: 'pt-create-settings', under: 'pt-pocket' }, { id: 'pt-draft', under: 'pt-pocket' },
    ...(['story', 'memory', 'now', 'next', 'texts', 'scene'] as StoryTool[]).map(tool => ({ id: 'pt-story-tool', under: 'pt-story-settings', tool })),
    { id: 'pt-lore-settings', under: 'pt-pocket' }, { id: 'pt-voice', under: 'pt-pocket' }, { id: 'pt-about' }, { id: 'pt-css', closed: true }, { id: 'pt-sync', under: 'pt-pocket', closed: true },
];
/** SillyTavern's pages, which have places of their own besides their settings. */
const PLACES = [...SEARCH_PAGES, 'persona-management-button', 'backgrounds-button'];

const turn = () => new Promise(resolve => setTimeout(resolve, 0));
const keyOf = (page: string, { section, label }: { section: string; label: string }) => [page, section, label].join('|');
const pageKey = ({ id, tool }: Page) => (tool ? `${id}:${tool}` : id);

function draw({ id, tool }: Page) {
    const was = shownTool();
    if (tool) showTool(tool);
    const spec = pageSpec(id)!;
    const body = h('div', { class: 'pt-page-body' });
    try {
        spec.render(body);
        return body;
    } finally {
        showTool(was);
    }
}
const titleOf = (page: Page) => {
    const was = shownTool();
    if (page.tool) showTool(page.tool);
    const spec = pageSpec(page.id)!;
    const title = spec.rawTitle?.() ?? t(spec.title);
    showTool(was);
    return title;
};

/** Where a page is, from Settings on. */
const wayTo = ({ under }: Page) => [t('Settings'), ...(under === 'pt-story-settings' ? [t('Pocket Tavern')] : []), ...(under ? [t(pageSpec(under)!.title)] : [])];
const path = (...parts: string[]) => parts.filter(Boolean).join(' › ');

/** Goes to a page; from the assistant, Back returns to it. */
function goTo(id: string, tool?: StoryTool) {
    if (currentPageId() === ASSISTANT) comeBackFrom(id, ASSISTANT);
    const same = currentPageId() === id && tool && shownTool() !== tool;
    if (tool) showTool(tool);
    if (same) refreshOwnPage();
    else openPage(id);
}
function showOwn(page: Page, key?: string) {
    goTo(page.id, page.tool);
    if (!key) return;
    setTimeout(safe(SOURCE, () => {
        const body = document.querySelector<HTMLElement>(`.pt-page[data-page="${page.id}"] .pt-page-body`) ?? document.querySelector<HTMLElement>('#pt-page .pt-page-body');
        const found = body && settingsOn(body).find(one => keyOf(pageKey(page), one) === key);
        if (found) flashRow(found.el);
    }), 300);
}

const ownSetting = (page: Page, one: PageSetting): AppSetting => {
    const key = keyOf(pageKey(page), one);
    return { ...one, key, path: path(...wayTo(page), titleOf(page), one.section), show: () => showOwn(page, key) };
};

/** Pocket Tavern's own settings, and its settings pages. */
export async function ownSettings(): Promise<AppSetting[]> {
    const found: AppSetting[] = [];
    for (const page of PAGES) {
        if (!pageSpec(page.id)) continue;
        found.push({ key: pageKey(page), kind: 'page', label: titleOf(page), section: '', hint: t(pageSpec(page.id)!.long ?? ''), path: path(...wayTo(page)), value: () => '', show: () => showOwn(page) });
        if (page.closed) continue;
        found.push(...settingsOn(draw(page)).map(one => ownSetting(page, one)));
        // Each page is a few milliseconds of work: the screen gets its turn in between.
        await turn();
    }
    return found;
}

async function theirs(): Promise<AppSetting[]> {
    const found: AppSetting[] = [];
    for (const id of PLACES) {
        const root = document.querySelector<HTMLElement>(`#${id} > .drawer-content`);
        if (!root) continue;
        const title = t(pageInfo(drawerById(id)!).title);
        found.push({ key: id, kind: 'page', label: title, section: '', hint: '', path: '', value: () => '', show: () => goTo(id) });
        if (!SEARCH_PAGES.includes(id)) continue;
        for (const item of await settingItemsInTurns(root)) {
            const from = () => (currentPageId() === ASSISTANT ? ASSISTANT : 'pt-settings');
            found.push({ ...pageSettingOf(item, id), key: keyOf(id, item), path: path(id === 'user-settings-button' ? t('Settings') : '', title, item.section), show: () => {
                const back = from();
                if (back === ASSISTANT) comeBackFrom(id, ASSISTANT);
                revealSetting(item.row, id, back);
            } });
        }
    }
    return found;
}

/** For Search settings and Search everything: Pocket Tavern's own, as SillyTavern's are found there. */
export const ownSettingItems = async (): Promise<SettingItem[]> => (await ownSettings()).map(one => {
    // People search in Settings: that they are there goes without saying.
    const section = one.path.split(' › ').slice(1).join(' › ');
    return { row: document.documentElement, label: one.label, section, search: normalizeText(`${one.label} ${section} ${one.hint}`), show: one.show };
});

async function settingsLike(key: string) {
    const [id, tool] = key.split('|')[0].split(':');
    const page = PAGES.find(one => one.id === id && one.tool === (tool as StoryTool | undefined));
    if (page) return settingsOn(draw(page)).map(one => ownSetting(page, one));
    const root = document.querySelector<HTMLElement>(`#${id} > .drawer-content`);
    return root ? (await settingItemsInTurns(root)).map(item => ({ ...pageSettingOf(item, id), key: keyOf(id, item), path: '', show: () => {} })) : [];
}

const find = async (key: string) => (await settingsLike(key)).find(one => one.key === key);

/** How long a setting may take to show its new value: a theme waits for its movement. */
const WAIT = 1500;

/** Sets one, and says what else on its page changed with it. Null when it is gone or did not take. */
export async function setSetting(key: string, value: string): Promise<Side[] | null> {
    const page = await settingsLike(key);
    const one = page.find(item => item.key === key);
    if (!one?.set) return null;
    const before = new Map(page.filter(item => item.set).map(item => [item.key, item.value()]));
    await one.set(value);
    for (let waited = 0; ; waited += 100) {
        const now = await settingsLike(key);
        if (sameValue(now.find(item => item.key === key)?.value() ?? '', value)) {
            return now.filter(item => item.key !== key && item.set && before.has(item.key) && before.get(item.key) !== item.value()).map(item => ({ key: item.key, was: before.get(item.key)!, to: item.value() }));
        }
        if (waited >= WAIT) return null;
        await new Promise(resolve => setTimeout(resolve, 100));
    }
}
export const settingNow = async (key: string) => (await find(key))?.value() ?? null;

export async function showSetting(key: string) {
    const all = [...await ownSettings(), ...await theirs()];
    const one = all.find(item => item.key === key);
    one?.show();
    return !!one;
}

/** The guide people read, as it is in Pocket Tavern's folder. */
let guide: Promise<string> | null = null;
const readGuide = async () => {
    const { EXTENSION_ROOT } = await import('./root.ts');
    const answer = await fetch(new URL('docs/guide.md', EXTENSION_ROOT));
    return answer.ok ? answer.text() : '';
};

/** The settings that match a few words in the field of the assistant's first page; read once while it is used. */
let read: { at: number; all: Promise<AppSetting[]> } | null = null;
export async function appSearch(words: string) {
    if (!knowsApp()) return [];
    if (!read || Date.now() - read.at > 5000) read = { at: Date.now(), all: Promise.all([ownSettings(), theirs()]).then(lists => lists.flat()) };
    return settingsFor(await read.all, words);
}

/** What the assistant knows of the app, or null when it is not to. */
export const appToKnow = () => (knowsApp() ? {
    settings: async () => [...await ownSettings(), ...await theirs()],
    guide: () => (guide ??= readGuide().catch(() => '')),
    now: settingNow,
    set: setSetting,
    language: () => document.documentElement.lang || navigator.language,
} : null);
