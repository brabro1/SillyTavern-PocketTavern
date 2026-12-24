// Your bar themes, saved (DESIGN.md → Bar themes): the list in `settings.customBars`, the one in use in `settings.bars`, and their
// pictures, which SillyTavern saves under user/images/pocket-tavern/.
import { t } from './i18n.ts';
import { saveSettings, settings } from './state.ts';
import { applyAppearance } from '../themes/appearance.ts';
import { findBars } from '../themes/bar-apply.ts';
import { barsForFile, barsFromData } from '../themes/bar-files.ts';
import { barsOf, newBarId } from '../themes/bars.ts';
import type { BarTheme } from '../themes/bars.ts';

const FOLDER = 'pocket-tavern';

export const yours = () => barsOf(settings.customBars);
export const inUse = () => findBars(settings.bars, settings.customBars);
export const edited = () => (settings.bars.startsWith('bars:') ? inUse() : null);

/** The bar theme in use, by name. */
export const barsName = () => { const theme = inUse(); return !theme ? '' : theme.id.startsWith('bars:') ? theme.name : t(theme.name); };

export const savePicture = async (base64: string, extension: string) => {
    const { saveBase64AsFile } = await import('/scripts/utils.js');
    return saveBase64AsFile(base64, FOLDER, `bars-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, extension);
};

export function store(list: BarTheme[], use = settings.bars) {
    settings.customBars = list;
    settings.bars = use;
    saveSettings();
    applyAppearance();
}
export function add(theme: BarTheme) {
    const mine = { ...theme, id: newBarId() };
    store([...yours(), mine], mine.id);
}

/** Pictures no theme of yours shows any more are deleted from SillyTavern. */
export async function dropPictures(of: BarTheme) {
    const files = (theme: BarTheme) => theme.layers.flatMap(layer => [layer.src, layer.still ?? '']);
    const kept = new Set(yours().flatMap(files));
    const gone = files(of).filter(src => src.replace(/^\//, '').startsWith(`user/images/${FOLDER}/`) && !kept.has(src));
    if (!gone.length) return;
    const { deleteMediaFromServer } = await import('/scripts/chats.js');
    for (const src of gone) await deleteMediaFromServer(src, true);
}

/** Yours, each as a file holds it, for the file with your whole look. */
export const barsInLook = () => Promise.all(yours().map(barsForFile));

/** Adds those of a file with someone's whole look, without putting one on. Answers how many. */
export async function addBarsOfLook(list: unknown): Promise<number> {
    const found: BarTheme[] = [];
    for (const one of (Array.isArray(list) ? list : []).slice(0, 50)) found.push({ ...await barsFromData(one, savePicture), id: newBarId() });
    if (found.length) store([...yours(), ...found]);
    return found.length;
}
