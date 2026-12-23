// SillyTavern loads extensions one after another: it asks for the next one's files only when the one before is
// running. Pocket Tavern comes first (manifest.json → loading_order) and asks for the files of all the others at
// once, so each is already there when its turn comes. Over Wi-Fi that is most of the wait. They still run in
// SillyTavern's order, one by one: this only fetches.
import { h } from './dom.ts';
import { EXTENSION_NAME } from './root.ts';

/** Starts fetching what the other enabled extensions need. Older SillyTaverns do not say which files those are. */
export async function preloadExtensions(disabled: readonly string[]) {
    const { extensionNames, getExtensionManifest } = await import('/scripts/extensions.js');
    if (!Array.isArray(extensionNames) || typeof getExtensionManifest !== 'function') return;
    for (const name of extensionNames) {
        if (disabled.includes(name) || name === EXTENSION_NAME) continue;
        const { js, css } = getExtensionManifest(name) ?? {};
        const files = [[js, { rel: 'modulepreload' }], [css, { rel: 'preload', as: 'style' }]] as const;
        for (const [file, kind] of files) {
            if (!file || document.querySelector(`[src="/scripts/extensions/${name}/${file}"]`)) continue;
            const link = h('link', { ...kind, href: `/scripts/extensions/${name}/${file}` });
            const done = () => link.remove();
            link.addEventListener('load', done);
            link.addEventListener('error', done);
            document.head.append(link);
        }
    }
}
