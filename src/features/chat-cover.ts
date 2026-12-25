// The Picture first style's chat cover (DESIGN.md → Styles → Picture first): the open character's picture behind the
// top of the chat, under the header, fading into the page. One quiet layer outside #chat (SillyTavern empties #chat
// when a chat loads) that nothing can tap. Styles in styles/views/picture-first.css.
import { h } from '../core/dom.ts';
import { characterPicture } from './pictures.ts';

import type { AppDeps } from '../core/deps.ts';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context'> & { leaving: () => boolean } = null!;

export function setupChatCover(supplied: typeof deps) {
    deps = supplied;
}

/** The open character's own picture at its full size, or '' (a group, no picture, no chat). */
function coverPicture() {
    const context = deps.context();
    if (deps.leaving() || context.groupId || context.characterId === undefined || context.getCurrentChatId?.() === undefined) return '';
    const file = context.characters?.[context.characterId as number]?.avatar;
    return file && file !== 'none' ? characterPicture(file) : '';
}

/** Shows the cover for the open chat, changes it with the chat, or takes it away. Cheap when nothing changed. */
export function syncChatCover() {
    const root = document.documentElement;
    const src = deps?.active() && root.dataset.ptStyle === 'pictures' && !root.classList.contains('pt-glass') ? coverPicture() : '';
    const old = document.getElementById('pt-chat-cover');
    if (!src) {
        old?.remove();
        root.classList.remove('pt-cover');
        return;
    }
    root.classList.add('pt-cover');
    if (old?.dataset.src === src) return;
    const next = h('div', { id: 'pt-chat-cover', 'data-src': src, 'data-pt': '1', 'aria-hidden': 'true' }, [
        h('img', { src, alt: '', decoding: 'async' }),
    ]);
    if (old) old.replaceWith(next);
    else document.body.prepend(next);
}
