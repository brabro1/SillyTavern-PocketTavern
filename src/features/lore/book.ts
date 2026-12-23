// The lorebook people have open in Pocket Tavern's own pages (DESIGN.md → Lorebooks). SillyTavern loads and saves it, makes,
// copies, moves and deletes its entries. Each change is kept as a step and played onto a fresh copy when it is saved, so what
// another extension saved meanwhile is never written over.
import { safe } from '../../core/lifecycle.ts';
import type { LoreData, LoreEntry } from '/scripts/world-info.js';

export type { LoreEntry } from '/scripts/world-info.js';

const SOURCE = 'lorebook';
/** Typing is saved once it pauses this long. */
const PAUSE = 700;

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: {
    /** Something else changed the open lorebook, or it was loaded. */
    changed: () => void;
} = null!;

export function setupLoreBook(supplied: typeof deps) {
    deps = supplied;
}

type World = typeof import('/scripts/world-info.js');
let world: World | null = null;
/** SillyTavern's lorebook functions, once loaded. */
export const loreWorld = () => world;

let open: { name: string; data: LoreData } | null = null;
let steps: { book: string; run: (data: LoreData) => void }[] = [];
let timer = 0;
/** What this file saved itself, so hearing of it changes nothing. */
const ours = new WeakSet<object>();
/** Lorebooks whose entries SillyTavern's own editor still shows as they were. */
const stale = new Set<string>();

export const openBook = () => open?.name ?? '';
export const entryOf = (uid: string | number): LoreEntry | null => open?.data.entries[uid] ?? null;
export const allEntries = (): LoreEntry[] => (open ? Object.values(open.data.entries).filter(entry => entry && typeof entry === 'object') : []);

/** Entries from other apps may lack fields: the pages can count on these. */
function complete(data: LoreData) {
    for (const [uid, entry] of Object.entries(data.entries)) {
        if (!entry || typeof entry !== 'object') continue;
        entry.uid ??= Number(uid);
        if (!Array.isArray(entry.key)) entry.key = [];
        if (!Array.isArray(entry.keysecondary)) entry.keysecondary = [];
        entry.comment ??= '';
        entry.content ??= '';
        entry.displayIndex ??= entry.uid;
        entry.order ??= 100;
        entry.position ??= 0;
        entry.probability ??= 100;
        entry.depth ??= 4;
        entry.selectiveLogic ??= 0;
        if (!Array.isArray(entry.triggers)) entry.triggers = [];
    }
    return data;
}

/** Opens a lorebook. False when SillyTavern does not have it. */
export async function loadBook(name: string): Promise<boolean> {
    await flushBook();
    world ??= await import('/scripts/world-info.js');
    const data = await world.loadWorldInfo(name);
    if (!data?.entries) return false;
    open = { name, data: complete(data) };
    return true;
}

export function forgetBook() {
    void flushBook();
    open = null;
}

/** One at a time: a save that starts while another runs would work on what was there before it. */
let turn: Promise<unknown> = Promise.resolve();
let running = 0;
function inTurn<T>(run: () => Promise<T>): Promise<T> {
    running += 1;
    const mine = turn.then(run).finally(() => {
        running -= 1;
    });
    turn = mine.catch(() => {});
    return mine;
}

/** Whether something is still on its way to the lorebook's file. */
export const bookWaiting = () => steps.length > 0 || running > 0;

/** Saves what is waiting. */
export const flushBook = () => inTurn(saveSteps);

async function saveSteps() {
    window.clearTimeout(timer);
    timer = 0;
    while (steps.length) {
        const book = steps[0].book;
        const run = steps.filter(step => step.book === book);
        steps = steps.filter(step => step.book !== book);
        const data = await world!.loadWorldInfo(book);
        // Deleted meanwhile: there is nothing to save it in.
        if (!data?.entries || !world!.world_names.includes(book)) continue;
        for (const step of run) step.run(data);
        stale.add(book);
        ours.add(data);
        await world!.saveWorldInfo(book, data, true);
    }
}

const flushSoon = safe(SOURCE, () => void flushBook().catch(error => {
    console.warn('[Pocket Tavern]', 'A lorebook could not be saved.', error);
}));

/** Does it to the open lorebook at once, and to the saved one in a moment. */
function step(run: (data: LoreData) => void, wait: number) {
    if (!open) return;
    run(open.data);
    steps.push({ book: open.name, run });
    window.clearTimeout(timer);
    timer = window.setTimeout(flushSoon, wait);
}

/** Where the character card a lorebook came from keeps the fields SillyTavern's own list leaves out. */
const CARD_PATHS: Record<string, string> = { group: 'extensions.group', outletName: 'extensions.outlet_name', characterFilter: 'character_filter' };

function write(data: LoreData, uid: string | number, fields: Partial<LoreEntry>) {
    const entry = data.entries[uid];
    if (!entry) return;
    for (const [field, value] of Object.entries(fields)) {
        entry[field] = structuredClone(value);
        const card = (path: string, kept: unknown) => world!.setWIOriginalDataValue(data, entry.uid, path, kept);
        if (field === 'disable') card('enabled', !value);
        else if (field === 'position') {
            card('position', value === 0 ? 'before_char' : 'after_char');
            card('extensions.position', value);
        } else {
            const path = CARD_PATHS[field] ?? world!.originalWIDataKeyMap[field];
            if (path) card(path, structuredClone(value));
        }
    }
}

/** Changes fields of one entry or many. `typing` waits for a pause before it saves. */
export function changeEntries(uids: (string | number)[], fields: Partial<LoreEntry> | ((entry: LoreEntry) => Partial<LoreEntry>), typing = false) {
    step(data => {
        for (const uid of uids) if (data.entries[uid]) write(data, uid, typeof fields === 'function' ? fields(data.entries[uid]) : fields);
    }, typing ? PAUSE : 60);
}

export const changeEntry = (uid: string | number, fields: Partial<LoreEntry>, typing = false) => changeEntries([uid], fields, typing);

/** Loads the open lorebook again after SillyTavern changed it itself. */
async function reread() {
    if (!open) return;
    const data = await world!.loadWorldInfo(open.name);
    if (data?.entries) open.data = complete(data);
}

/** Changes the saved lorebook now: entries made, copied or deleted. */
const now = <T>(run: (data: LoreData, world: World) => T | Promise<T>) => inTurn(() => saveNow(run));

async function saveNow<T>(run: (data: LoreData, world: World) => T | Promise<T>): Promise<T | null> {
    if (!open) return null;
    await saveSteps();
    const { name } = open;
    const data = await world!.loadWorldInfo(name);
    if (!data?.entries) return null;
    const result = await run(complete(data), world!);
    stale.add(name);
    ours.add(data);
    await world!.saveWorldInfo(name, data, true);
    await reread();
    return result;
}

/** After everything there is, in Your order. */
const last = (data: LoreData) => Object.values(data.entries).reduce((most, entry) => Math.max(most, entry.displayIndex ?? -1), -1) + 1;

export const addEntry = (fields: Partial<LoreEntry>) => now((data, { createWorldInfoEntry }) => {
    const index = last(data);
    const entry = createWorldInfoEntry(open!.name, data);
    if (entry) Object.assign(entry, { addMemo: true, displayIndex: index }, structuredClone(fields));
    return entry?.uid ?? null;
});

export const copyEntry = (uid: string | number) => now((data, { duplicateWorldInfoEntry }) => {
    const index = last(data);
    const entry = duplicateWorldInfoEntry(data, uid);
    if (entry) entry.displayIndex = index;
    return entry?.uid ?? null;
});

/** Deletes entries; the pages have asked. */
export const removeEntries = (uids: (string | number)[]) => now(async (data, { deleteWorldInfoEntry, deleteWIOriginalDataValue }) => {
    for (const uid of uids) if (await deleteWorldInfoEntry(data, uid, { silent: true })) deleteWIOriginalDataValue(data, uid);
    return true;
});

/** Puts entries in another lorebook. Returns how many arrived. */
export const sendEntries = (uids: (string | number)[], target: string, keep: boolean) => inTurn(async () => {
    await saveSteps();
    if (!open) return 0;
    let sent = 0;
    for (const uid of uids) if (await world!.moveWorldInfoEntry(open.name, target, uid, { deleteOriginal: !keep })) sent += 1;
    await reread();
    return sent;
});

/** Numbers every entry as listed: `order` for what the AI reads last, `displayIndex` for the list. */
export function numberEntries(uids: number[], field: 'displayIndex' | 'order', from = 0, gap = 1) {
    const at = new Map(uids.map((uid, index) => [uid, Math.max(0, from + index * gap)]));
    changeEntries(uids, entry => ({ [field]: at.get(entry.uid) ?? entry[field] }));
}

/* -- Folders: a name kept in the entry itself, so it goes where the lorebook goes ---------------------- */

const OWN = 'pocket_tavern';
export const folderOf = (entry: LoreEntry) => String((entry.extensions?.[OWN] as { folder?: string } | undefined)?.folder ?? '');
export const folderNames = () => [...new Set(allEntries().map(folderOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function folderField(entry: Partial<LoreEntry>, folder: string): Partial<LoreEntry> {
    const name = folder.trim();
    const { [OWN]: _own, ...rest } = entry.extensions ?? {};
    return { extensions: name ? { ...rest, [OWN]: { folder: name } } : rest };
}

export function putInFolder(uids: (string | number)[], folder: string) {
    changeEntries(uids, entry => folderField(entry, folder));
}

/* -- Staying in step with SillyTavern ------------------------------------------------------------------ */

/** Someone else saved a lorebook. Not waited for: SillyTavern may be saving in the middle of a turn. */
export const loreSaved = safe(SOURCE, (name: string, data?: object) => {
    if (!open || name !== open.name || (data && ours.has(data))) return;
    void inTurn(async () => {
        if (open?.name !== name) return;
        await reread();
        // Ours that are still waiting go on top again.
        for (const waiting of steps) if (waiting.book === open.name) waiting.run(open.data);
        deps.changed();
    }).catch(error => console.warn('[Pocket Tavern]', 'A lorebook could not be read again.', error));
});

/** Has SillyTavern's own editor read a lorebook again before anyone sees it: it keeps a copy, and saving that would undo ours. */
export async function refreshNativeEditor() {
    await flushBook();
    for (const name of stale) world?.reloadEditor(name);
    stale.clear();
}
