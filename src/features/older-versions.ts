// Going back to an older version, and forward again (DESIGN.md → Older versions). An older version is installed by
// SillyTavern as an extension of its own, beside this one. While it is there and on, this one steps aside: it draws nothing
// and only keeps the way back, on SillyTavern's Extensions page. So nothing of this version is touched, and turning the older
// one off or deleting it in Manage extensions brings this one back too.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { OLDER_NAME, OLDER_REPO } from '../core/versions.ts';
import { EXTENSIONS_BLOCKS } from '../st/selectors.ts';

const SOURCE = 'older versions';
const SETTINGS = 'mobileUI';
/** This version's settings, kept while an older one changes its own copy. */
const KEPT = 'mobileUI_newest';
const TOLD = 'pt_older_told';
const BLOCK = 'pt-older-version';

const context = () => globalThis.SillyTavern.getContext();
type Saved = Record<string, unknown>;
const saved = () => context().extensionSettings as unknown as Saved;

/** The older version that runs in place of this one, or ''. Set before anything starts (src/core/prelude.ts). */
export let olderVersion = '';

export async function findOlderVersion() {
    const { extensionNames, getExtensionManifest } = await import('/scripts/extensions.js');
    const off = saved()?.disabledExtensions;
    if (!Array.isArray(extensionNames) || !extensionNames.includes(OLDER_NAME) || (Array.isArray(off) && off.includes(OLDER_NAME))) return;
    olderVersion = String(getExtensionManifest?.(OLDER_NAME)?.version ?? '?');
}

const ask = (endpoint: string, body: Record<string, unknown>) => fetch(`/api/extensions/${endpoint}`, {
    method: 'POST',
    headers: context().getRequestHeaders(),
    body: JSON.stringify(body),
});
const FOLDER = OLDER_NAME.split('/').pop()!;

async function removeOlder() {
    // Asked first: deleting one that is not there is answered differently by SillyTavern and by TauriTavern.
    const list: unknown = await (await fetch('/api/extensions/discover')).json();
    if (Array.isArray(list) && !list.some((item: { name?: string } | null) => item?.name === OLDER_NAME)) return;
    const answer = await ask('delete', { extensionName: FOLDER, global: false });
    if (!answer.ok) throw new Error((await answer.text()) || answer.statusText);
}

const saveNow = async () => (await import('/script.js')).saveSettings();

/** Installs an older version and starts it. This version's settings are kept as they are for the way back. */
export async function goToVersion(version: string, reload: () => void) {
    await removeOlder();
    const answer = await ask('install', { url: OLDER_REPO, branch: version, global: false });
    if (!answer.ok) throw new Error((await answer.text()) || answer.statusText);
    const settings = saved();
    settings[KEPT] = structuredClone(settings[SETTINGS]);
    // Turned off in Manage extensions once, it would not start.
    if (Array.isArray(settings.disabledExtensions)) settings.disabledExtensions = settings.disabledExtensions.filter(name => name !== OLDER_NAME);
    await saveNow();
    sessionStorage.removeItem(TOLD);
    reload();
}

/** This version starts again after an older one: its settings are as they were. */
export function takeBackSettings() {
    const settings = saved();
    if (!settings[KEPT] || typeof settings[KEPT] !== 'object') return;
    settings[SETTINGS] = settings[KEPT];
    delete settings[KEPT];
    context().saveSettingsDebounced?.();
}

/** While an older version runs: the way back, in SillyTavern's own look, as this version's styles are off. */
export function stepAside(style: HTMLLinkElement) {
    style.disabled = true;
    const back = async (button: HTMLElement) => {
        button.classList.add('disabled');
        button.textContent = t('One moment…');
        try {
            await removeOlder();
            location.reload();
        } catch (error) {
            console.warn('[Pocket Tavern]', 'Could not go back to the newest version', error);
            globalThis.toastr?.error(String((error as Error | null)?.message ?? error).slice(0, 200), t('That did not work'));
            button.classList.remove('disabled');
            button.textContent = t('Back to the newest version');
        }
    };
    let note: ReturnType<typeof toastr.info> | undefined;
    const draw = () => {
        const list = document.querySelector(EXTENSIONS_BLOCKS);
        if (!list || document.getElementById(BLOCK)) return;
        const button = h('div', { class: 'menu_button menu_button_icon', role: 'button', tabindex: '0', text: 'Back to the newest version', onclick: event => { void back(event.currentTarget as HTMLElement); } });
        // The note that says where this is would lie over the button.
        const found = () => { if (note) globalThis.toastr?.clear(note, { force: true }); };
        list.prepend(h('div', { id: BLOCK, class: 'extension_container', onclick: found }, [
            // Some 3.x versions open an extension's page and fold it shut again, on newer SillyTaverns: never this one.
            h('style', { text: `#${BLOCK} .pt-ext-open > .inline-drawer-content { display: block !important; height: auto !important; }` }),
            h('div', { class: 'inline-drawer' }, [
                h('div', { class: 'inline-drawer-toggle inline-drawer-header' }, [
                    h('b', { text: 'Pocket Tavern version' }),
                    h('div', { class: 'inline-drawer-icon fa-solid fa-circle-chevron-down down' }),
                ]),
                h('div', { class: 'inline-drawer-content' }, [
                    h('p', { raw: t('You are using Pocket Tavern {version}, an older version.', { version: olderVersion }) }),
                    button,
                ]),
            ]),
        ]));
    };
    const { eventSource, event_types } = context();
    const ready = safe(SOURCE, () => {
        draw();
        if (sessionStorage.getItem(TOLD)) return;
        sessionStorage.setItem(TOLD, '1');
        note = globalThis.toastr?.info(t('To come back: Extensions → Pocket Tavern version.'), t('Pocket Tavern {version}', { version: olderVersion }), { timeOut: 12000 });
    });
    eventSource.on(event_types.APP_READY, ready);
}
