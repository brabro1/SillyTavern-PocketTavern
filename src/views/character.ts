// A character's page (DESIGN.md → Key screens → Character page): picture and name with ★ and ⋯, a short
// about, Chat · New chat · Edit, and every chat with them. Nothing changes until you pick something. On a
// phone it is a page pushed over Characters; on desktop it fills the panel beside the chat. Every action
// comes from the shell, which runs SillyTavern's own controls and functions.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { avatar } from '../ui/avatar.ts';
import { button, iconButton } from '../ui/button.ts';
import { chatRow, chatTitle, formatPreview, parseChatTime } from '../ui/chat-row.ts';
import { emptyState } from '../ui/feedback.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { tag } from '../ui/tag.ts';
import { searchBox } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';
import type { PageSpec } from '../shell/page.ts';
import type { RecentChat } from '../ui/chat-row.ts';

/** More chats than this get a filter field (DESIGN.md). */
const FILTER_FROM = 8;

const normalize = (text: string) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** What the character page shows. Names, notes and tags are user data. */
export type CharacterInfo = {
    name: string;
    /** The avatar's URL. */
    picture: string;
    /** Creator's note or description, plain text. */
    about: string;
    favorite: boolean;
    /** The file id of their latest chat. */
    latest?: string;
    /** Who made the card, or ''. */
    creator: string;
    /** The lorebook linked to them, or ''. */
    lorebook: string;
    tags: { id: string; name: string }[];
};

/** A character's page; every action is supplied by the shell. */
export function characterPage(actions: {
    /** The character this page shows. */
    character: () => CharacterInfo | null;
    /** Their chats from SillyTavern, newest first. */
    chats: () => Promise<RecentChat[]>;
    /** This chat is the one open right now. */
    isOpen: (fileId: string) => boolean;
    /** Opens their latest chat, or this one. */
    chat: (fileId: string | null) => void;
    newChat: () => void;
    edit: () => void;
    /** Toggles ★. */
    favorite: () => void;
    /** Export, Duplicate, Lorebooks, Pictures from the web, Delete. */
    menu: (button: HTMLElement) => void;
    /** Their lorebook's page in Lorebooks. */
    openLorebook: (name: string) => void;
    /** Link a lorebook to them. */
    pickLorebook: () => void;
    /** Characters, showing only this tag. */
    showTag: (id: string) => void;
}): PageSpec {
    return {
        title: 'Character',
        long: '',
        icon: 'user',
        /** The header shows the character's own name, never translated. */
        rawTitle: () => actions.character()?.name ?? '',
        render: body => {
            const who = actions.character();
            if (!who) {
                body.append(emptyState({ icon: 'user', text: 'This character is no longer here.' }));
                return;
            }

            // Who they are: picture, name with ★ and ⋯, and a few words about them.
            const star = iconButton({ icon: 'star', label: who.favorite ? 'Remove from favourites' : 'Add to favourites', onClick: actions.favorite });
            star.classList.toggle('pt-character-star--on', who.favorite);
            star.classList.add('pt-character-star');
            star.setAttribute('aria-pressed', String(who.favorite));
            const more = iconButton({ icon: 'ellipsis', label: 'More actions', onClick: event => actions.menu(event.currentTarget as HTMLElement) });
            const name = h('div', { class: 'pt-character-name', role: 'heading', 'aria-level': '2', raw: who.name, dir: 'auto' });
            // Their picture, blurred and faded, as a soft wash of colour behind the top.
            const backdrop = who.picture ? h('div', { class: 'pt-character-backdrop', 'aria-hidden': 'true' }, [h('img', { src: who.picture, alt: '', decoding: 'async' })]) : null;
            const hero = h('div', { class: 'pt-character-hero' }, [
                backdrop,
                avatar({ name: who.name, src: who.picture, size: 96 }),
                h('div', { class: 'pt-character-head' }, [
                    h('div', { class: 'pt-character-title' }, [name, star, more]),
                    who.creator ? h('div', { class: 'pt-character-creator', dir: 'auto', raw: t('by {name}', { name: who.creator }) }) : null,
                ]),
            ]);
            body.append(hero);
            if (who.about) {
                const about = h('p', { class: 'pt-character-about', dir: 'auto' });
                who.about.split('\n').forEach((line, i) => {
                    if (i) about.append(h('br'));
                    if (line) about.append(formatPreview(line));
                });
                const toggle = h('button', { type: 'button', class: 'pt-character-more pt-focus', text: 'More' });
                toggle.addEventListener('click', () => {
                    const open = about.classList.toggle('pt-character-about--open');
                    toggle.textContent = t(open ? 'Less' : 'More');
                });
                body.append(h('div', { class: 'pt-character-about-box' }, [about, toggle]));
                // "More" only when the text is really cut.
                requestAnimationFrame(safe('character page', () => { toggle.hidden = about.scrollHeight <= about.clientHeight + 1; }));
            }

            // What to do.
            body.append(h('div', { class: 'pt-character-actions' }, [
                button({ label: 'Chat', kind: 'primary', icon: 'chat', onClick: () => actions.chat(null) }),
                button({ label: 'New chat', icon: 'chat-plus', onClick: actions.newChat }),
                button({ label: 'Edit', icon: 'pencil', onClick: actions.edit }),
            ]));

            // What they are connected to: their lorebook (opens it in Lorebooks) and their tags (each opens
            // Characters showing only that tag).
            const links = [listRow({
                title: 'Lorebook',
                icon: 'book',
                end: 'picker',
                value: who.lorebook || t('None'),
                onClick: () => (who.lorebook ? actions.openLorebook(who.lorebook) : actions.pickLorebook()),
            })];
            body.append(listGroup({ rows: links }));
            if (who.tags.length) {
                body.append(h('section', { class: 'pt-character-tags' }, [
                    h('div', { class: 'pt-list-header', text: 'Tags' }),
                    h('div', { class: 'pt-character-tag-row' }, who.tags.map(item => tag({ rawLabel: item.name, onClick: () => actions.showTag(item.id) }))),
                ]));
            }

            // Every chat with them, newest first.
            const list = h('div', { class: 'pt-chats-rows' });
            const section = h('section', { class: 'pt-chats-section' }, [h('div', { class: 'pt-list-header', text: 'Chats' }), list]);
            body.append(section);
            list.append(h('p', { class: 'pt-chats-note', text: 'Loading chats…' }));
            let query = '';
            let chats: RecentChat[] = [];
            const draw = () => {
                const words = normalize(query).split(/\s+/).filter(Boolean);
                const shown = chats.filter(chat => !words.length || words.every(word => normalize(`${chatTitle(chat.file_name).text} ${chat.mes ?? ''}`).includes(word)));
                list.replaceChildren(...(shown.length ? shown.map(chat => {
                    const fileId = String(chat.file_id ?? chat.file_name).replace(/\.jsonl$/i, '');
                    return chatRow({
                        who: chatTitle(chat.file_name).text,
                        picture: svgIcon('chats', 'pt-character-chat-icon'),
                        fileName: '',
                        preview: chat.mes ?? '',
                        count: Number(chat.chat_items),
                        time: parseChatTime(chat.last_mes),
                        open: actions.isOpen(fileId),
                        onOpen: () => actions.chat(fileId),
                    });
                }) : [h('p', { class: 'pt-chats-note', text: chats.length ? 'Nothing matches that.' : 'No chats yet. Chat starts the first one.' })]));
            };
            actions.chats().then(found => {
                chats = found;
                if (chats.length > FILTER_FROM) {
                    section.insertBefore(searchBox({ placeholder: 'Filter chats', onSearch: value => { query = value; draw(); } }), list);
                }
                draw();
            }).catch(() => {
                list.replaceChildren(h('p', { class: 'pt-chats-note', text: 'Could not load the chats.' }));
            });
        },
    };
}
