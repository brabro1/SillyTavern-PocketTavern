// The first start's screen (DESIGN.md → First start): a dialog that fills the window, shown once where nobody has set SillyTavern
// up yet, and again from Settings → About and AI. What it does goes through SillyTavern (src/st/connect.ts).
import { h } from '../core/dom.ts';
import { currentLang, isRtl, t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { EXTENSION_ROOT } from '../core/root.ts';
import { savePersona } from '../features/create-save.ts';
import { createOffered } from '../features/create-options.ts';
import { fullAddress, PROVIDERS } from '../features/providers.ts';
import { aiReady, connectToHorde, connectToProgram, connectWithKey, findPrograms, isUntouched, knowsProvider } from '../st/connect.ts';
import { IMPORT_FILE_BUTTON, IMPORT_LINK_BUTTON } from '../st/selectors.ts';
import { backInStart, fillStart, meet, startAgain, startDepth } from '../views/first-start.ts';
import { openChoiceSheet } from './choice-sheet.ts';
import { croppedPicture } from './crop-picture.ts';
import { syncToasts } from './overlay.ts';
import type { AppDeps } from '../core/deps.ts';
import type { StartActions } from '../views/first-start.ts';

const SOURCE = 'first start';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context' | 'settings' | 'saveSettings' | 'scheduleHistorySync' | 'openCreate'> & {
    ai: () => { api: string; model: string };
    aiRows: () => { title: string; value: string; pick: () => void }[];
    talkTo: (chid: string) => void;
} = null!;

export function setupFirstStart(supplied: typeof deps) {
    deps = supplied;
}

let dialog: HTMLDialogElement | null = null;
export const firstStartDialog = () => dialog;
/** How many times Back goes before it is closed (src/shell/history.ts). */
export const firstStartDepth = () => (dialog ? 1 + startDepth() : 0);

/** Characters there before one is brought in, to know the new one. */
let before = new Set<string>();

const characters = () => deps.context().characters.filter(character => character.avatar && character.avatar !== 'none');

/** The field that asks for a file stays referenced while the file picker is open, or Safari forgets it. */
let field: HTMLInputElement | null = null;

const ACTIONS: StartActions = {
    ai: () => {
        const { api } = deps.ai();
        return { connected: aiReady(), name: api, rows: deps.aiRows().filter(row => row.title === 'Model') };
    },
    knows: knowsProvider,
    moved: () => deps.scheduleHistorySync(),
    pickProvider: (now, done) => openChoiceSheet({
        title: t('Whose key it is'),
        options: PROVIDERS.filter(item => knowsProvider(item.id)).map(item => ({ value: item.id, label: item.name })),
        current: now,
        onPick: done,
    }),
    // What SillyTavern says about it would cover the steps, and the page says it already.
    connectKey: async (id, key) => {
        const answer = await connectWithKey(id, key);
        globalThis.toastr?.clear();
        return answer;
    },
    findPrograms,
    connectProgram: connectToProgram,
    fullAddress,
    connectHorde: connectToHorde,
    openSite: url => { window.open(url, '_blank', 'noopener'); },
    me: async () => {
        const { user_avatar: avatar } = await import('/scripts/personas.js');
        const context = deps.context();
        return { avatar, name: context.name1, about: context.powerUserSettings.persona_descriptions?.[avatar]?.description ?? '', picture: context.getThumbnailUrl('persona', avatar) };
    },
    choosePicture: done => {
        field = h('input', { type: 'file', accept: 'image/*', onchange: async () => {
            const file = field?.files?.[0];
            field = null;
            if (!file) return;
            try {
                const picture = await croppedPicture(deps.context(), file);
                if (picture) done(picture);
            } catch (error) {
                console.warn('[Pocket Tavern]', 'First start: could not read the picture.', error);
                globalThis.toastr?.error(t('That picture could not be opened.'));
            }
        } });
        field.click();
    },
    // A picture that was only shown, not chosen, is already SillyTavern's.
    saveMe: async me => {
        await savePersona(me.avatar, { ...me, picture: me.picture.startsWith('data:') ? me.picture : '' });
        globalThis.toastr?.clear();
    },
    people: () => characters().map(({ avatar, name }) => ({ avatar, name, picture: deps.context().getThumbnailUrl('avatar', avatar) })),
    get make() {
        return createOffered() ? () => {
            closeFirstStart();
            deps.openCreate('character');
        } : null;
    },
    bring: from => {
        before = new Set(characters().map(({ avatar }) => avatar));
        document.querySelector(from === 'file' ? IMPORT_FILE_BUTTON : IMPORT_LINK_BUTTON)?.click();
    },
    talk: avatar => {
        const chid = deps.context().characters.findIndex(character => character.avatar === avatar);
        closeFirstStart();
        if (chid >= 0) deps.talkTo(String(chid));
    },
    close: () => closeFirstStart(),
};

function draw() {
    const panel = dialog?.querySelector<HTMLElement>('.pt-start-panel');
    if (panel) fillStart(panel, ACTIONS, new URL('assets/icon.svg', EXTENSION_ROOT).href);
}

/** Draws it again when something it shows changed, unless someone is typing in it. */
export function refreshFirstStart() {
    if (!dialog || (document.activeElement instanceof HTMLElement && dialog.contains(document.activeElement) && document.activeElement.matches('input, textarea'))) return;
    const added = before.size ? characters().find(({ avatar }) => !before.has(avatar)) : null;
    if (added) {
        meet(added.avatar);
        before = new Set();
    }
    draw();
}

export function openFirstStart() {
    if (dialog || !deps.active()) return;
    startAgain();
    globalThis.toastr?.clear();
    dialog = h('dialog', { id: 'pt-start', class: 'pt-start', 'aria-label': "Let's get you talking", lang: currentLang(), dir: isRtl() ? 'rtl' : null, oncancel: event => {
        // The browser's own dialogs inside (a picker that was cancelled) are not this one's.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        backFromStart();
    }, onclose: event => { if (event.target === dialog) closeFirstStart(); } }, [h('div', { class: 'pt-start-panel', tabindex: '-1' })]);
    document.body.append(dialog);
    dialog.showModal();
    draw();
    dialog.querySelector<HTMLElement>('.pt-start-panel')?.focus({ preventScroll: true });
    syncToasts();
    deps.scheduleHistorySync();
}

/** Back and Escape: a step back inside it, then out of it. */
export function backFromStart() {
    if (backInStart()) {
        draw();
        deps.scheduleHistorySync();
    }
    else closeFirstStart();
}

export function closeFirstStart() {
    if (!dialog) return;
    dropFirstStart();
    deps.settings().firstStartSeen = true;
    deps.saveSettings();
    deps.scheduleHistorySync();
}

/** Takes it off the page (Pocket Tavern turning off). */
export function dropFirstStart() {
    if (!dialog) return;
    const closing = dialog;
    dialog = null;
    startAgain();
    if (closing.open) closing.close();
    syncToasts();
    closing.remove();
}

/** Shown by itself once, only where Pocket Tavern is new and SillyTavern was never set up. */
export const offerFirstStart = safe(SOURCE, async () => {
    const settings = deps.settings();
    if (!deps.active() || settings.firstStartSeen || settings.lastSeenVersion || !await isUntouched()) return false;
    openFirstStart();
    return !!dialog;
});
