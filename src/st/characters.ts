// SillyTavern's Characters screens while Pocket Tavern is on (DESIGN.md → Cards → Character card, Key screens →
// Character page and editor): the list as picture cards with labelled tools
// strip; a character's page before their chat; their card in the editor (tabs, Chat and Recent chats, Export)
// without opening their chat. SillyTavern's own nodes are marked, restyled (styles/st/characters.css) and
// pressed, never moved. The page itself is src/views/character.ts.
// Moved here from the 2.x app (M3); every callback it hands out goes through safe()
// (src/core/lifecycle.ts).
import { h } from '../core/dom.ts';
import { shieldFromDrawerAutoClose } from './drawers.ts';
import { t } from '../core/i18n.ts';
import { refreshOwnPage } from '../shell/page.ts';
import { isFloatingWindowOpen } from '../shell/windows.ts';
import { chatTitleNode, messageCount, parseChatTime, previewBubble } from '../ui/chat-row.ts';
import { CHARACTER_MORE, PAGER_WORDS, START_NEW_CHAT } from './selectors.ts';
import { openFilterSheet, removeListTop, setupCharacterList, syncFilterBar, syncListTop, unwatchCardMenu, watchCardMenu } from './character-list.ts';
import { selectingCharacters, setupCharacterSelect, startSelecting, stopSelecting } from './character-select.ts';
import { filterField } from '../ui/filter.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { openLorebook } from './lorebooks.ts';
import { safe } from '../core/lifecycle.ts';
import { DIRECT_MORE, pickExternalMedia, pickPersonaLinks, setupCharacterActions } from './character-actions.ts';

import { withPeople } from '../features/create-options.ts';
import type { AppDeps } from '../core/deps.ts';
import type { SheetLike } from '../shell/sheet.ts';
import type { RecentChat } from '../ui/chat-row.ts';
const SOURCE = 'characters';

const LOG = '[Pocket Tavern]';

/**
 * What start-up hands over (src/core/wiring.ts) (set once by setupCharacters()).
 */
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'MenuSheet' | 'active' | 'buzz' | 'closePages' | 'closeSheet' | 'context' | 'currentPageId' | 'currentSheet' | 'isShown' | 'isWide' | 'openCreate' | 'openAssistant' | 'openPage' | 'pickFromSelect' | 'settings' | 'shell' | 'showSheet' | 'ui' | 'wireOnce'> = null!;

export function setupCharacters(supplied: typeof deps) {
    deps = supplied;
    setupCharacterList({
        context: () => deps.context(),
        settings: () => deps.settings(),
        isWide: () => deps.isWide(),
        showSheet: instance => deps.showSheet(instance),
        closeSheet: immediate => deps.closeSheet(immediate),
        menuSheet: options => new deps.MenuSheet(options),
        openCharacterPage: (chid: string | number) => openCharacterPage(chid),
        openCharacterChat: (chid: string | number | null) => openCharacterChatFor(chid),
        cardMenu: (chid: string | number | null, anchor?: HTMLElement | null) => openCardMenu(chid, anchor),
        closePages: () => deps.closePages(),
    });
    setupCharacterSelect({
        active: () => deps.active(),
        context: () => deps.context(),
        settings: () => deps.settings(),
        showSheet: instance => deps.showSheet(instance),
        closeSheet: immediate => deps.closeSheet(immediate),
        menuSheet: options => new deps.MenuSheet(options),
        changed: () => {
            if (deps.active()) syncListTop();
            setTimeout(safe(SOURCE, () => deps.shell()?.update()), 0);
        },
        leaveCard: () => endCardPeek({ flush: false }),
    });
    setupCharacterActions({
        context: () => deps.context(),
        MenuSheet: deps.MenuSheet,
        showSheet: instance => deps.showSheet(instance),
        listGroup,
        listRow,
        pickLorebook: (chid: string | number | null) => pickPeekedLorebook(chid),
        savePreview: () => savePreview(),
        renamed: chid => showCharacterAgain(chid),
        holdPreview: on => { chars.peekHeld = on; },
        refresh: chid => showCharacterAgain(chid),
    });
}

/**
 * After a change that reloads SillyTavern's character list (rename, replace, a card's lorebook), the card or
 * page shows that character again: list positions can move, so it is found by the index given.
 */
function showCharacterAgain(chid: string | number | null) {
    const editing = (currentPageId() === 'rightNavHolder' || isFloatingWindowOpen('rightNavHolder')) && isShown(document.getElementById('rm_ch_create_block'));
    if (characterTarget.chid !== null) characterTarget.chid = String(chid);
    if (editing && !isCurrentCharacter(chid)) editCharacter(chid, { fromPage: characterTarget.editFromPage });
    else if (currentPageId() === 'pt-character' || isFloatingWindowOpen('pt-character')) refreshOwnPage();
}

const ctx = () => deps.context();
const isWide = () => deps.isWide();
const ui = (...args: Parameters<typeof deps.ui>) => deps.ui(...args);
const wireOnce = (...args: Parameters<typeof deps.wireOnce>) => deps.wireOnce(...args);
const showSheet = (instance: SheetLike) => deps.showSheet(instance);
const closeSheet = (immediate: boolean | undefined) => deps.closeSheet(immediate);
const isShown = (element: Element | null) => deps.isShown(element);
const currentPageId = () => deps.currentPageId();
const openPage = (id: string | null | undefined) => deps.openPage(id);
const closePages = () => deps.closePages();
const buzz = (ms: number | undefined) => deps.buzz(ms);
const pickFromSelect = (...args: Parameters<typeof deps.pickFromSelect>) => deps.pickFromSelect(...args);
// -- characters page: labeled card tools, tabs, the list's toolbar

const CARD_TOOLS = [
    ['#favorite_button', 'Favorite'],
    ['#advanced_div', 'Advanced'],
    ['#world_button', 'Lore'],
    ['.chat_lorebook_button', 'Chat lore'],
    ['#char_connections_button', 'Personas'],
    ['#export_button', 'Export'],
    ['#dupe_button', 'Duplicate'],
    ['#delete_button', 'Delete'],
    ['#create_button_label', 'Create'],
];
/** The group page's tools (issue #44), labelled like the card's. Back is the header's ‹, so SillyTavern's is hidden. */
const GROUP_TOOLS = [
    ['#rm_group_scenario', 'Overrides'],
    ['#group_favorite_button', 'Favorite'],
    ['#group_open_media_overrides', 'Media'],
    ['#rm_group_restore_avatar', 'Picture'],
    ['#rm_group_submit', 'Create'],
    ['#rm_group_delete', 'Delete'],
];
// DESIGN.md → Character editor: Description, Greetings, Details. SillyTavern's Advanced definitions (personality,
// scenario, examples, prompt overrides) stay in its own popup, opened by the labelled Advanced button.
const CARD_TABS = [['desc', 'Description'], ['greet', 'Greetings'], ['notes', 'Details']];
/** Icons for the More... picker's actions, by the option's id; anything an update adds gets the puzzle icon. */
const MORE_ICONS: Record<string, string> = {
    renameCharButton: 'pencil',
    convert_to_persona: 'user',
    set_character_world: 'book',
    import_character_info: 'file-import',
    set_chat_character_settings: 'sliders',
    character_source: 'link',
    replace_update: 'refresh',
    import_tags: 'tag',
    set_as_assistant: 'home',
};
const chars = {
    listObserver: null as MutationObserver | null,
    listTimer: 0,
    tab: 'desc',
    passTap: false,
    /** The character whose card is shown without its chat being open. */
    peek: null as { chid: string; avatar: string | undefined } | null,
    peekDirty: false,
    /** SillyTavern is reloading its list under the previewed card (a rename): the card stays until that is done. */
    peekHeld: false,
    /** SillyTavern's /script.js, once loaded. */
    st: null as typeof import('/script.js') | null,
};

/**
 * Export on a character card: SillyTavern opens a tiny PNG / JSON list next to the button, which
 * on the card's tool grid overlapped the buttons around it (Kahvana's feedback). It is a sheet
 * (a dialog on a computer) instead; picking a format clicks SillyTavern's own choice.
 */
export function onExportClick(event: Event) {
    if (!deps.active() || !deps.settings().touchSizing || !deps.settings().charPage) return;
    if (!(event.target as Element).closest?.('#export_button')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const pick = (format: string) => {
        closeSheet(true);
        if (peekedChid() !== null) {
            exportCardCharacter(format);
            return;
        }
        document.querySelector(`#export_format_popup .export_format[data-format="${format}"]`)?.click();
    };
    const row = (format: string, iconName: string, note: string) => h('button', { type: 'button', class: 'pt-menu-row', onclick: () => pick(format) }, [
        ui(iconName, 'pt-menu-row-icon'),
        h('span', { class: 'pt-row-text' }, [h('span', { raw: format.toUpperCase() }), h('small', { text: note })]),
    ]);
    showSheet(new deps.MenuSheet({
        title: t('Export character'),
        fill: body => body.append(h('div', { class: 'pt-menu-list' }, [
            row('png', 'image', 'A picture card with everything inside. Most apps can open it.'),
            row('json', 'file-text', "The character's details as a text file."),
        ])),
    }));
}

// -- characters page: a character's sheet before its chat

/**
 * Tapping a character in the list opens their page (src/views/character.ts): pushed over the list on a
 * phone, in the panel on a computer. Nothing changes until you pick something. Groups and
 * the favourite star keep SillyTavern's own behaviour.
 */
export function onCharacterTap(event: Event) {
    if (!deps.active() || !deps.settings().touchSizing || !deps.settings().charPage || !deps.settings().charPreview || chars.passTap) return;
    const entry = (event.target as Element).closest?.('#rm_print_characters_block .character_select');
    if (!entry || (event.target as Element).closest('.ch_fav_icon, .tag')) return;
    if (selectingCharacters()) return;
    const chid = Number(entry.dataset.chid);
    if (!Number.isInteger(chid) || !ctx().characters?.[chid as number]) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    buzz(6);
    openCharacterPage(chid);
}

/** Short-lived cache (6 s) so reopening a character page renders its chats immediately. */
const charChatsCache = new Map();

export async function fetchCharacterChats(avatar: string) {
    const cached = charChatsCache.get(avatar);
    if (cached && Date.now() - cached.at < 6000) return cached.list;
    const response = await fetch('/api/characters/chats', {
        method: 'POST',
        headers: ctx().getRequestHeaders(),
        body: JSON.stringify({ avatar_url: avatar }),
    });
    if (!response.ok) return [];
    const data = await response.json();
    if (!data || typeof data !== 'object' || data.error) return [];
    const list = (Object.values(data) as RecentChat[])
        .filter(chat => chat?.file_name)
        .sort((a, b) => parseChatTime(b.last_mes) - parseChatTime(a.last_mes));
    charChatsCache.set(avatar, { at: Date.now(), list });
    if (charChatsCache.size > 20) charChatsCache.delete(charChatsCache.keys().next().value);
    return list;
}

export function clearCharacterChatsCache() {
    charChatsCache.clear();
}

/** Runs `then` once SillyTavern has switched chats (or after a while, if it never says so). */
function afterChatChange(then: () => void) {
    const context = ctx();
    const eventName = context.eventTypes?.CHAT_CHANGED;
    let done = false;
    const once = safe(SOURCE, () => {
        if (done) return;
        done = true;
        if (eventName) context.eventSource?.removeListener?.(eventName, once);
        requestAnimationFrame(safe(SOURCE, then));
    });
    if (eventName) context.eventSource?.on?.(eventName, once);
    setTimeout(once, 2500);
}

/**
 * Edit a character's card without opening their chat. The card is SillyTavern's own form, filled
 * the way SillyTavern fills it for a group member it shows without their chat
 * (select_selected_character); the chat you are in, and SillyTavern's current character, stay as
 * they are. Fields, the picture, Favorite, Advanced and alternate greetings save to this
 * character (SillyTavern saves the form). Export downloads this character's file. The buttons
 * that in SillyTavern act on the character whose chat is open (Delete, Duplicate, Lore, Chat lore,
 * Personas, tags, Ext. Media, More…) open their chat first, then do their job: only those, and
 * Chat, open it.
 */
export async function editCharacter(chid: string | number | null, { fromPage = false, open = null as (() => void) | null } = {}) {
    closeSheet(true);
    if (deps.shell()) deps.shell()!.jumpAt = 0;
    const context = ctx();
    endCardPeek();
    characterTarget.editFromPage = !!fromPage;
    if (!context.groupId && context.characterId !== undefined && String(context.characterId) === String(chid)) {
        // Show the already-open character's editor card without reloading the open chat.
        try {
            const st = await import('/script.js');
            if (typeof st.select_selected_character === 'function') {
                await st.unshallowCharacter?.(chid!);
                st.select_selected_character(chid!);
                const tags = await import('/scripts/tags.js').catch(() => null);
                tags?.applyTagsOnCharacterSelect?.(chid);
                open?.();
                syncCharacterPage();
                deps.shell()?.update();
                return;
            }
        } catch { /* fall through */ }
        await context.selectCharacterById(String(chid));
        open?.();
        return;
    }
    try {
        const st = await import('/script.js');
        if (typeof st.select_selected_character !== 'function') throw new Error('select_selected_character is missing');
        chars.st = st;
        await st.unshallowCharacter?.(chid!);
        st.select_selected_character(chid!);
        const tags = await import('/scripts/tags.js').catch(() => null);
        tags?.applyTagsOnCharacterSelect?.(chid);
        chars.peek = { chid: String(chid), avatar: context.characters[chid as number]?.avatar };
        chars.peekDirty = false;
        document.documentElement.classList.add('pt-card-peek');
        const mark = (event: Event) => {
            if (!chars.peek) return;
            chars.peekDirty = true;
            // SillyTavern's own input listener skips saveCharacterDebounced on #character_name_pole during edit.
            if ((event.target as Element | null)?.id === 'character_name_pole' && !isShown(document.getElementById('name_div'))) {
                chars.st?.saveCharacterDebounced?.();
            }
        };
        const form = document.getElementById('form_create');
        if (form) {
            wireOnce(form, 'input', mark);
            wireOnce(form, 'change', mark);
        }
        // Advanced fields (personality, scenario, creator notes, examples, etc.) live in #character_popup with form="form_create".
        const adv = document.getElementById('character_popup');
        if (adv) {
            wireOnce(adv, 'input', mark);
            wireOnce(adv, 'change', mark);
        }
        const fav = document.getElementById('favorite_button');
        if (fav) wireOnce(fav, 'click', () => { if (chars.peek) chars.peekDirty = true; });
        // The form is ready: only now does the page show, so it never shows the list first.
        open?.();
        syncCharacterPage();
        deps.shell()?.update();
    } catch (error) {
        // An older or newer SillyTavern without these: open the card the usual way.
        console.warn(LOG, 'Could not open the card on its own', error);
        endCardPeek();
        await context.selectCharacterById(String(chid));
        open?.();
    }
}

/** The character whose card is open without their chat, or null. Checked live, never trusted. */
function peekedChid() {
    const peek = chars.peek;
    if (!peek) return null;
    const context = ctx();
    const character = context.characters?.[peek.chid as unknown as number];
    const shownAvatar = document.getElementById<HTMLInputElement>('avatar_url_pole')?.value;
    if (!character || character.avatar !== peek.avatar || shownAvatar !== peek.avatar) return null;
    if (!context.groupId && String(context.characterId) === peek.chid) return null;
    return peek.chid;
}

/**
 * Ends the card-only view. Flushes any unsaved form edit to the peeked character BEFORE putting
 * SillyTavern's form back on the character whose chat is open, so quick Back taps never lose edits.
 * Resolves once the edit is saved (callers that change the character next wait for it).
 */
export function endCardPeek({ flush = true } = {}): Promise<void> {
    const had = !!chars.peek;
    const shouldFlush = flush && had && chars.peekDirty && peekedChid() !== null;
    chars.peek = null;
    chars.peekDirty = false;
    document.documentElement.classList.remove('pt-card-peek');
    if (!had) return Promise.resolve();
    const context = ctx();
    const restore = (st: typeof import('/script.js')) => {
        if (!context.groupId && context.characterId !== undefined) {
            st.select_selected_character?.(context.characterId as number, { switchMenu: false });
        }
        if (currentPageId() === 'pt-character' || isFloatingWindowOpen('pt-character')) refreshOwnPage();
    };
    if (shouldFlush && typeof chars.st?.createOrEditCharacter === 'function') {
        // Starts synchronously so FormData is captured before anything resets #form_create.
        // Pass CustomEvent('newChat') so SillyTavern never regenerates the open chat's first message.
        return Promise.resolve(chars.st.createOrEditCharacter(new CustomEvent('newChat')))
            .catch(error => console.warn(LOG, 'Could not flush peeked character edit', error))
            .finally(() => restore(chars.st!));
    }
    if (chars.st) {
        restore(chars.st);
        return Promise.resolve();
    }
    return import('/script.js').then(restore).catch(() => {});
}

/** Saves the previewed card's unsaved edits to it, staying on the card (before a rename or a replace). */
export async function savePreview() {
    if (!chars.peekDirty || peekedChid() === null || typeof chars.st?.createOrEditCharacter !== 'function') return;
    chars.peekDirty = false;
    try {
        await chars.st.createOrEditCharacter(new CustomEvent('newChat'));
    } catch (error) {
        console.warn(LOG, 'Could not save the previewed card', error);
    }
}

/** Called as pages change: leaving the card (or another card opening) ends the card-only view. */
export function checkCardPeek() {
    if (!chars.peek || chars.peekHeld) return;
    const editorShown = (currentPageId() === 'rightNavHolder' || isFloatingWindowOpen('rightNavHolder')) && isShown(document.getElementById('rm_ch_create_block'));
    if (!editorShown || !peekedChid()) endCardPeek();
}

/** Opens this character's chat (the list tap: on a phone the page closes into it unless asked not to). */
export function openCharacterChatFor(chid: string | number | null, { stay = false, fileId = null as string | null, then = null as (() => void) | null } = {}) {
    const context = ctx();
    endCardPeek();
    if (deps.shell()) deps.shell()!.jumpAt = stay || isWide() ? 0 : Date.now();
    const finish = async () => {
        try {
            if (fileId && ctx().getCurrentChatId?.() !== fileId) await ctx().openCharacterChat(fileId);
        } catch (error) {
            console.warn(LOG, 'Could not open that chat', error);
        }
        if (!stay && !isWide()) closePages();
        then?.();
    };
    if (!context.groupId && String(context.characterId) === String(chid)) {
        finish();
        return;
    }
    afterChatChange(finish);
    context.selectCharacterById(String(chid));
}

/** Card controls SillyTavern runs on the open chat's character; on a previewed card each acts on that card instead. */
const CARD_NEEDS_CHAT = '#delete_button, #dupe_button, #world_button, #char_connections_button, #tagInput, #character_open_media_overrides, #char-management-dropdown';

/** On a previewed card, a control SillyTavern would run on the open chat's character acts on this card instead. */
export function onCardPeekPress(event: Event) {
    if (!deps.active() || !chars.peek) return;
    const target = (event.target as Element).closest?.(CARD_NEEDS_CHAT);
    if (!target || !target.closest('#rm_ch_create_block')) return;
    const chid = peekedChid();
    if (chid === null) return;
    // A dropdown opens (and a text box takes the focus) on the press, before any click: those are
    // caught on pointerdown, buttons on click.
    const isSelect = target.matches('select, input');
    event.preventDefault();
    event.stopImmediatePropagation();
    if ((event.type === 'pointerdown') !== isSelect) return;
    // Each works on this character directly, through SillyTavern's own functions, so its chat stays shut.
    if (target.matches('#char_connections_button')) pickPersonaLinks(chid);
    else if (target.matches('#character_open_media_overrides')) pickExternalMedia(chid);
    else if (target.matches('#char-management-dropdown')) openMoreSheet(target as HTMLSelectElement, document.getElementById('pt_char_more'));
    else {
        const action = target.matches('#dupe_button') ? 'duplicate'
            : target.matches('#delete_button') ? 'delete'
            : target.matches('#tagInput') ? 'tags'
            : 'lorebook';
        actOnCharacter(action, chid);
    }
}

/**
 * Duplicate, Delete, Lorebook and Tags for any character, without opening its chat (the card-only view and the
 * character page's ⋯): SillyTavern's own duplicateCharacter (it asks itself), deleteCharacter (after a
 * question), writeExtensionField and tags.js helpers.
 */
async function actOnCharacter(what: 'duplicate' | 'delete' | 'lorebook' | 'tags', chid: string | number | null) {
    const context = ctx();
    const character = context.characters?.[chid as number];
    if (!character) return;
    if (what === 'lorebook') {
        pickPeekedLorebook(chid);
        return;
    }
    if (what === 'tags') {
        pickPeekedTags(chid);
        return;
    }
    const st = await import('/script.js');
    if (what === 'duplicate') {
        await st.duplicateCharacter({ avatar: character.avatar });
        return;
    }
    // As an element of text: SillyTavern's popup reads a string as HTML, and a character's name is user data.
    const sure = await context.callGenericPopup(h('div', { raw: t('Delete {name}? Their chats are deleted too. This cannot be undone.', { name: character.name }) }), context.POPUP_TYPE.CONFIRM);
    if (!sure) return;
    endCardPeek({ flush: false });
    await st.deleteCharacter(character.avatar, { deleteChats: true });
    // Back to the list: the character is gone.
    document.getElementById('rm_button_characters')?.click();
    if (currentPageId() === 'pt-character') openPage('rightNavHolder');
}

/** The character's lorebook, picked without opening their chat (the character page's Lorebook row). */
export function pickCharacterLorebook(chid: string | number | null) {
    pickPeekedLorebook(chid);
}

/**
 * ★ for any character, without opening its chat: SillyTavern's own favourite toggle, then this one character again.
 * (getCharacters would ask the server for every character there is.)
 */
export async function favoriteCharacter(chid: string | number | null) {
    const avatar = ctx().characters?.[chid as number]?.avatar;
    if (!avatar) return;
    const [{ CharacterContextMenu }, st] = await Promise.all([import('/scripts/BulkEditOverlay.js'), import('/script.js')]);
    try {
        await CharacterContextMenu.favorite(Number(chid));
    } catch (error) {
        // Saved, but SillyTavern then marks the character's row in its list, which has none for one on another page of it.
        console.debug('[Pocket Tavern]', error);
    }
    if (typeof st.getOneCharacter === 'function' && typeof st.printCharactersDebounced === 'function') {
        await st.getOneCharacter(avatar);
        // Its editor holds the old ★ and would save it back.
        if (!ctx().groupId && String(ctx().characterId) === String(chid)) st.select_selected_character(Number(chid), { switchMenu: false });
        st.printCharactersDebounced();
    } else await ctx().getCharacters();
    if (currentPageId() === 'pt-character' || isFloatingWindowOpen('pt-character')) refreshOwnPage();
}

/** The character's lorebook, picked from every lorebook and saved on the character (SillyTavern's writeExtensionField). */
async function pickPeekedLorebook(chid: string | number | null) {
    const context = ctx();
    const character = context.characters?.[chid as number];
    if (!character) return;
    let names: string[] = [];
    try {
        names = (await import('/scripts/world-info.js')).world_names ?? [];
    } catch {
        names = [];
    }
    const current = character.data?.extensions?.world ?? '';
    const choose = async (name: unknown) => {
        closeSheet(true);
        const saved = context.writeExtensionField(Number(chid), 'world', name);
        // The character has it at once; the page does not wait for the server.
        if (currentPageId() === 'pt-character' || isFloatingWindowOpen('pt-character')) refreshOwnPage();
        await saved;
        document.getElementById('world_button')?.classList.toggle('world_set', !!name);
        globalThis.toastr?.success(name ? t('{name} now uses this lorebook.', { name: character.name }) : t('{name} has no lorebook now.', { name: character.name }), '', { timeOut: 2500 });
    };
    showSheet(new deps.MenuSheet({
        title: t('Lorebook'),
        subtitle: t('Linked to {name} and exported with the card', { name: character.name }),
        fill: body => {
            if (names.length > 8) body.append(filterField(body, 'Filter lorebooks'));
            if (current && names.includes(current)) {
                body.append(listGroup({ rows: [listRow({ title: 'Open the lorebook', icon: 'book', onClick: () => {
                    closeSheet(true);
                    openLorebook(current);
                } })] }));
            }
            body.append(listGroup({ rows: [
                listRow({ title: 'None', icon: current ? 'x' : 'check', end: 'none', onClick: () => choose('') }),
                ...names.map((name: string) => listRow({ rawTitle: name, icon: name === current ? 'check' : 'book', end: 'none', onClick: () => choose(name) })),
            ] }));
        },
    }));
}

/** Toggle any tag on a character without opening its chat (uses SillyTavern's tags.js). */
async function pickPeekedTags(chid: string | number | null) {
    const context = ctx();
    const character = context.characters?.[chid as number];
    if (!character) return;
    const tagsMod = await import('/scripts/tags.js').catch(() => null);
    const allTags = Array.isArray(context.tags) ? context.tags : [];
    const sheet = new deps.MenuSheet({
        title: t('Tags'),
        rawSubtitle: character.name,
        fill: body => {
            const currentIds = new Set(context.tagMap?.[character.avatar] ?? []);
            if (!allTags.length) {
                body.append(h('p', { class: 'pt-empty', text: 'Nothing to choose from here yet.' }));
                return;
            }
            body.append(listGroup({
                rows: allTags.map(tag => {
                    const has = currentIds.has(tag.id);
                    return listRow({
                        rawTitle: tag.name,
                        icon: has ? 'check' : 'tag',
                        end: 'none',
                        onClick: () => {
                            if (has) tagsMod?.removeTagFromEntity?.(tag, character.avatar);
                            else tagsMod?.addTagsToEntity?.(tag, character.avatar);
                            tagsMod?.applyTagsOnCharacterSelect?.(chid);
                            context.saveSettingsDebounced?.();
                            sheet.refresh();
                        },
                    });
                }),
            }));
        },
    });
    showSheet(sheet);
}

/** Export on the card-only view: SillyTavern's export, for this character. */
async function exportCardCharacter(format: string) {
    const chid = peekedChid();
    return chid === null ? false : exportCharacterFile(chid, format);
}

/** SillyTavern's own export endpoint, for one character: downloads its PNG or JSON. */
async function exportCharacterFile(chid: string | number | null, format: string) {
    const character = ctx().characters[chid as number];
    if (!character) return false;
    try {
        const response = await fetch('/api/characters/export', {
            method: 'POST',
            headers: ctx().getRequestHeaders(),
            body: JSON.stringify({ format, avatar_url: character.avatar }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = character.avatar.replace(/\.png$/i, `.${format}`);
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(safe(SOURCE, () => URL.revokeObjectURL(url)), 2000);
    } catch (error) {
        console.warn(LOG, 'Export failed', error);
        globalThis.toastr?.error(t('Could not export the character.'));
    }
    return true;
}

/** On the card: Chat (continue), New chat (start fresh) and Recent chats (pick one). */
function buildCardGo() {
    const openChat = h('button', {
        type: 'button',
        class: 'pt-card-go-btn pt-card-go-chat',
        onclick: () => {
            buzz(6);
            const chid = peekedChid() ?? ctx().characterId;
            if (chid !== undefined && chid !== null) openCharacterChatFor(chid);
        },
    }, [ui('chat'), h('span', { text: 'Chat' })]);
    const newChat = h('button', {
        type: 'button',
        class: 'pt-card-go-btn pt-card-go-new',
        onclick: () => {
            buzz(6);
            const chid = peekedChid() ?? ctx().characterId;
            if (chid !== undefined && chid !== null) openCharacterChatFor(chid, { then: () => document.querySelector(START_NEW_CHAT)?.click() });
        },
    }, [ui('chat-plus'), h('span', { text: 'New chat' })]);
    const recent = h('button', {
        type: 'button',
        class: 'pt-card-go-btn',
        onclick: () => {
            buzz(6);
            openCardChats();
        },
    }, [ui('history'), h('span', { text: 'Recent chats' })]);
    return h('div', { id: 'pt_card_go', class: 'pt-card-go' }, [openChat, newChat, recent]);
}

/** The card's character's chats, newest first; picking one keeps you in it. */
function openCardChats() {
    const context = ctx();
    const chid = peekedChid() ?? context.characterId;
    const character = context.characters?.[chid as number];
    if (!character) return;
    const state = { chats: null as RecentChat[] | null };
    const instance = new deps.MenuSheet({
        title: 'Recent chats',
        fill: body => {
            if (!state.chats) {
                body.append(h('p', { class: 'pt-menu-foot', text: 'Loading chats…' }));
                return;
            }
            if (!state.chats.length) {
                body.append(h('p', { class: 'pt-menu-foot', text: 'No chats yet.' }));
                return;
            }
            const list = h('div', { class: 'pt-cs-chats' });
            for (const chat of state.chats.slice(0, 20)) {
                const fileId = String(chat.file_id ?? chat.file_name).replace(/\.jsonl$/i, '');
                const ts = parseChatTime(chat.last_mes);
                const when = ts ? new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
                const line = h('span', { class: 'pt-rc-line' }, [chatTitleNode('b', 'pt-rc-title', fileId), h('small', { class: 'pt-rc-when', raw: when })]);
                if (String(ctx().characterId) === String(chid) && ctx().getCurrentChatId?.() === fileId) line.append(h('span', { class: 'pt-rc-now', text: 'Open now' }));
                const meta = h('small', { class: 'pt-rc-meta' });
                const count = Number(chat.chat_items);
                if (Number.isFinite(count)) meta.append(h('span', { text: messageCount(count) }));
                list.append(h('button', {
                    type: 'button',
                    class: 'pt-rc pt-cs-chat',
                    onclick: () => {
                        buzz(6);
                        closeSheet(true);
                        openCharacterChatFor(chid!, { fileId });
                    },
                }, [h('span', { class: 'pt-rc-body' }, [line, previewBubble(chat.mes ?? ''), meta])]));
            }
            body.append(list);
        },
    });
    // The character's name is shown as it is.
    instance.subtitle.textContent = character.name;
    showSheet(instance);
    fetchCharacterChats(character.avatar).catch(() => []).then(chats => {
        state.chats = chats;
        if (deps.currentSheet() === instance && !instance.closing) instance.refresh();
    });
}

export function aboutCharacter(character: StCharacter) {
    const context = ctx();
    const raw = character.data?.creator_notes || character.creatorcomment || character.description || '';
    // Keep its line breaks (the page shows each paragraph on its own line), drop markup.
    let text = String(raw)
        .replace(/<br\s*\/?>|<\/(?:p|div|li|h\d)>/gi, '\n')
        .replace(/<[^>]*>/g, ' ')
        .replace(/[^\S\n]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    try {
        if (text && typeof context.substituteParams === 'function') text = context.substituteParams(text, { name2Override: character.name });
    } catch {
        // Keep the text as written.
    }
    return text;
}

/** The character the character page shows (src/views/character.ts), plus where Back returns. */
export const characterTarget = { chid: null as string | null, from: 'characters', editFromPage: false };

export function openCharacterPage(chid: string | number, { from = 'characters' } = {}) {
    characterTarget.chid = String(chid);
    characterTarget.from = from;
    characterTarget.editFromPage = false;
    if (currentPageId() === 'pt-character') refreshOwnPage();
    else openPage('pt-character');
    if (isFloatingWindowOpen('pt-character')) refreshOwnPage();
}

export function targetCharacter() {
    const chid = characterTarget.chid;
    return chid === null ? null : ctx().characters?.[chid as unknown as number] ?? null;
}

export function isCurrentCharacter(chid: string | number | null) {
    const context = ctx();
    return !context.groupId && context.characterId !== undefined && String(context.characterId) === String(chid);
}

/** Name of the character currently being edited in SillyTavern's character card editor. */
export function editingCharacterName() {
    return document.getElementById<HTMLInputElement>('character_name_pole')?.value?.trim() || '';
}

/** The page's ⋯: Export, Duplicate, Lorebooks, Pictures from the web, then Delete in red. */
export function openCharacterMenu(anchor: HTMLElement) {
    const chid = characterTarget.chid;
    const character = targetCharacter();
    if (!character) return;
    const row = (icon: string, title: string, run: () => void, danger = false) => {
        const node = listRow({ title, icon, end: 'none', onClick: () => {
            closeSheet(true);
            run();
        } });
        if (danger) node.classList.add('pt-list-row--danger');
        return node;
    };
    const instance = new deps.MenuSheet({
        title: 'Character',
        anchor,
        fill: body => {
            body.append(listGroup({ rows: [
                withPeople() ? row('bot', 'Ask the assistant', () => void deps.openAssistant({ kind: 'character', id: character.avatar })) : null,
                row('file-export', 'Export', () => openExportSheet(chid)),
                row('copy', 'Duplicate', () => actOnCharacter('duplicate', chid)),
                row('book', 'Lorebooks', () => actOnCharacter('lorebook', chid)),
                row('image', 'Pictures from the web', () => pickExternalMedia(chid)),
            ] }));
            body.append(listGroup({ rows: [row('trash', 'Delete', () => actOnCharacter('delete', chid), true)] }));
        },
    });
    // The character's name is shown as it is.
    instance.title.textContent = character.name;
    instance.title.dir = 'auto';
    showSheet(instance);
}

/**
 * A card's menu in the list (a long press or right click; DESIGN.md → Characters list): the same things as
 * the character's page and its ⋯, so the list leads straight to chats, the editor and lorebooks.
 */
function openCardMenu(chid: string | number | null, anchor: HTMLElement | null = null) {
    const character = ctx().characters?.[chid as number];
    if (!character) return;
    const favorite = character.fav === true || character.fav === 'true';
    const row = (iconName: string, title: string, run: () => void, danger = false) => {
        const node = listRow({ title, icon: iconName, end: 'none', onClick: () => {
            closeSheet(true);
            run();
        } });
        if (danger) node.classList.add('pt-list-row--danger');
        return node;
    };
    const instance = new deps.MenuSheet({
        title: 'Character',
        anchor,
        fill: body => {
            body.append(listGroup({ rows: [
                row('user', 'Open their page', () => openCharacterPage(chid!)),
                row('chat', 'Chat', () => openCharacterChatFor(chid)),
                row('chat-plus', 'New chat', () => openCharacterChatFor(chid, { then: () => document.querySelector(START_NEW_CHAT)?.click() })),
                row('pencil', 'Edit', () => {
                    characterTarget.chid = String(chid);
                    characterTarget.from = 'characters';
                    editCharacter(chid, { fromPage: false });
                }),
                withPeople() ? row('bot', 'Ask the assistant', () => void deps.openAssistant({ kind: 'character', id: character.avatar })) : null,
            ] }));
            body.append(listGroup({ rows: [
                row('star', favorite ? 'Remove from favourites' : 'Add to favourites', () => favoriteCharacter(chid)),
                row('book', 'Lorebook', () => actOnCharacter('lorebook', chid)),
                row('copy', 'Duplicate', () => actOnCharacter('duplicate', chid)),
                row('file-export', 'Export', () => openExportSheet(chid)),
                row('check', 'Select several', () => startSelecting(chid)),
            ] }));
            body.append(listGroup({ rows: [row('trash', 'Delete', () => actOnCharacter('delete', chid), true)] }));
        },
    });
    // The character's name is shown as it is.
    instance.title.textContent = character.name;
    instance.title.dir = 'auto';
    showSheet(instance);
}

/** Export: PNG or JSON, through SillyTavern's own export, for this character. */
function openExportSheet(chid: string | number | null) {
    const pick = (format: string) => {
        closeSheet(true);
        exportCharacterFile(chid, format);
    };
    showSheet(new deps.MenuSheet({
        title: t('Export character'),
        fill: body => body.append(listGroup({ rows: [
            listRow({ rawTitle: 'PNG', subtitle: 'A picture card with everything inside. Most apps can open it.', icon: 'file-image', end: 'none', onClick: () => pick('png') }),
            listRow({ rawTitle: 'JSON', subtitle: "The character's details as a text file.", icon: 'file-text', end: 'none', onClick: () => pick('json') }),
        ] })),
    }));
}

export function syncCharacterPage() {
    const form = document.getElementById('form_create');
    const want = deps.active() && deps.settings().touchSizing && deps.settings().charPage;
    document.documentElement.classList.toggle('pt-charpage', !!want);
    if (!want) {
        window.clearTimeout(chars.listTimer);
        chars.listTimer = 0;
        restoreCharToolbar();
        document.getElementById('rm_characters_block')?.classList.remove('pt-one-page');
        document.querySelectorAll('.pt-btn-label, #pt_card_tabs, .pt-hero-name, #pt_card_go, #pt_char_more').forEach(node => node.remove());
        stopSelecting();
        removeListTop();
        unwatchCardMenu();
        endCardPeek();
        form?.classList.remove('pt-ctab-desc', 'pt-ctab-greet', 'pt-ctab-notes');
        chars.listObserver?.disconnect();
        chars.listObserver = null;
        return;
    }
    buildCharToolbar();
    updateCharPaging();
    for (const [selector, label] of GROUP_TOOLS) {
        const button = document.querySelector(`#GroupFavDelOkBack > ${selector}`);
        if (button && !button.querySelector('.pt-btn-label')) button.append(h('span', { class: 'pt-btn-label', text: label }));
    }
    if (!form) return;

    // Each card tool gets a short label under its icon.
    for (const [selector, label] of CARD_TOOLS) {
        const button = form.querySelector(selector);
        if (button && !button.querySelector('.pt-btn-label')) button.append(h('span', { class: 'pt-btn-label', text: label }));
    }


    // SillyTavern's More... picker becomes a labelled button whose sheet names each action with an icon.
    const more = document.getElementById(CHARACTER_MORE);
    if (more && !document.getElementById('pt_char_more')) {
        more.after(h('button', {
            id: 'pt_char_more',
            type: 'button',
            class: 'pt-char-more pt-focus pt-press',
            onclick: event => {
                buzz(6);
                openMoreSheet(more as HTMLSelectElement, event.currentTarget);
            },
        }, [ui('ellipsis'), h('span', { class: 'pt-btn-label', text: 'More' })]));
    }

    // The name, big, under the avatar.
    const avatarLabel = document.getElementById('avatar_div_div');
    let heroName = form.querySelector('.pt-hero-name');
    if (avatarLabel && !heroName) {
        heroName = h('div', { class: 'pt-hero-name' });
        avatarLabel.after(heroName);
    }
    if (heroName) {
        const creating = isShown(document.getElementById('name_div'));
        heroName.hidden = creating;
        heroName.textContent = document.getElementById<HTMLInputElement>('character_name_pole')?.value?.trim() || '';
        // Chat and Recent chats, while editing a character (not a new one, not a group member). A character opened
        // from Characters while a group chat is open is not a member edit: its buttons act on that character.
        let go = document.getElementById('pt_card_go');
        if (!go) {
            go = buildCardGo();
            heroName.after(go);
        }
        go.hidden = creating || (!!ctx().groupId && (peekedChid() ?? null) === null);
    }

    // Description, first message and notes on tabs instead of one long scroll.
    if (!document.getElementById('pt_card_tabs')) {
        const bar = h('div', { id: 'pt_card_tabs', class: 'pt-segments pt-card-tabs', role: 'tablist' },
            CARD_TABS.map(([key, label]) => h('button', {
                type: 'button',
                role: 'tab',
                class: 'pt-segment pt-seg pt-focus',
                'data-tab': key,
                onclick: () => setCardTab(key),
            }, [label])));
        const anchor = document.getElementById('spoiler_free_desc') ?? document.getElementById('descriptionWrapper');
        anchor?.before(bar);
    }
    setCardTab(chars.tab, false);

    // The list re-renders on search, sort and paging: its top and toolbar follow each time.
    if (!chars.listObserver) {
        const list = document.getElementById('rm_print_characters_block');
        if (list) {
            chars.listObserver = new MutationObserver(safe(SOURCE, () => {
                // SillyTavern emptied the list: Favorites is back before the browser draws, so nothing jumps.
                syncListTop();
                window.clearTimeout(chars.listTimer);
                chars.listTimer = window.setTimeout(safe(SOURCE, () => {
                    watchCardMenu();
                    updateCharPaging();
                    updateCharToolbar();
                }), 150);
            }));
            chars.listObserver.observe(list, { childList: true });
        }
    }
    syncListTop();
    watchCardMenu();
}

/** The More... picker's actions as a sheet; choosing one picks SillyTavern's option, which runs it. */
function openMoreSheet(select: HTMLSelectElement, anchor: HTMLElement | null) {
    // SillyTavern runs these on the open chat's character. A previewed card gets the ones Pocket Tavern can run on
    // it directly; the chat's own settings and extensions' items wait for its chat.
    const chid = chars.peek ? peekedChid() : null;
    const options = [...select.options].filter(option => !option.disabled && option.id && (chid === null || DIRECT_MORE[option.id]));
    showSheet(new deps.MenuSheet({
        title: t('More actions'),
        anchor,
        fill: body => {
            // SillyTavern's own words (already in the user's language), so `raw`, not t().
            body.append(h('div', { class: 'pt-menu-list' }, options.map(option => h('button', {
                type: 'button',
                class: 'pt-menu-row pt-action-row',
                onclick: () => {
                    closeSheet(true);
                    if (chid !== null) {
                        DIRECT_MORE[option.id](chid);
                        return;
                    }
                    select.selectedIndex = option.index;
                    select.dispatchEvent(new Event('change', { bubbles: true }));
                },
            }, [
                ui(MORE_ICONS[option.id] ?? 'puzzle', 'pt-menu-row-icon'),
                h('span', { class: 'pt-row-text' }, [h('span', { raw: option.textContent.trim() })]),
            ]))));
        },
    }));
}

/**
 * One tidy row above the character list: search, sort, grid/list and a ＋ menu
 * with everything SillyTavern spreads over several rows of small buttons.
 * SillyTavern's own buttons stay in the page (hidden) and do the actual work.
 */
function buildCharToolbar() {
    const top = document.getElementById('charListFixedTop');
    const search = document.getElementById('character_search_bar');
    if (!top || !search) return;
    let bar = document.getElementById('pt_char_toolbar');
    if (!bar) {
        const button = (iconName: string, label: string, onclick: () => void, extra = '') => h('button', {
            type: 'button', class: `pt-ctool ${extra}`, 'aria-label': label, title: label, onclick,
        }, [ui(iconName)]);
        bar = h('div', { id: 'pt_char_toolbar', class: 'pt-char-toolbar' }, [
            h('div', { class: 'pt-ctool-search' }),
            button('filter', 'Filter', () => openFilterSheet(), 'pt-ctool-filter'),
            button('sort', 'Sort and view', () => openSortSheet(), 'pt-ctool-sort'),
            button('plus', 'Add and more', () => openCharActions(), 'pt-ctool-add'),
        ]);
        shieldFromDrawerAutoClose(bar);
        top.prepend(bar);
    }
    // SillyTavern's search box moves into the row (it goes back when Pocket Tavern is turned off).
    const slot = bar.querySelector('.pt-ctool-search');
    if (search.parentElement !== slot) {
        // Where it was, so turning off puts it back in the same place, not at the end of the form.
        charSearchHome.parent = search.parentElement;
        charSearchHome.next = search.nextSibling;
        slot!.append(search);
    }
    updateCharToolbar();
}

const charSearchHome = { parent: null as Node | null, next: null as Node | null };

function updateCharToolbar() {
    const bar = document.getElementById('pt_char_toolbar');
    if (!bar) return;
    const sort = document.getElementById<HTMLSelectElement>('character_sort_order');
    const sortButton = bar.querySelector('.pt-ctool-sort');
    if (sort && sortButton) sortButton.title = `${t('Sort and view')}: ${sort.selectedOptions[0]?.textContent.trim() ?? ''}`;
    syncFilterBar();
}

function restoreCharToolbar() {
    const search = document.getElementById('character_search_bar');
    const form = document.getElementById('form_character_search_form');
    const { parent, next } = charSearchHome;
    if (search && parent?.isConnected && search.parentElement !== parent) parent.insertBefore(search, next?.parentNode === parent ? next : null);
    else if (search && form && !form.contains(search)) form.append(search);
    charSearchHome.parent = charSearchHome.next = null;
    document.getElementById('pt_char_toolbar')?.remove();
}

/** Sort and view: Grid or List (SillyTavern's own toggle), every sort order SillyTavern offers, and the page size. */
function openSortSheet() {
    const select = document.getElementById<HTMLSelectElement>('character_sort_order');
    if (!select) return;
    const grid = document.body.classList.contains('charListGrid');
    const done = () => setTimeout(safe(SOURCE, () => {
        updateCharToolbar();
        syncListTop();
    }), 300);
    const choice = (title: string, iconName: string, on: boolean, run: () => void, raw = false) => {
        const node = listRow({
            ...(raw ? { rawTitle: title } : { title }), icon: on ? 'check' : iconName, end: 'none',
            onClick: () => {
                closeSheet(true);
                run();
                done();
            },
        });
        node.classList.toggle('pt-choice-on', on);
        return node;
    };
    const options = Array.from(select.options).filter(option => !option.hidden && option.value !== 'Search');
    showSheet(new deps.MenuSheet({
        title: t('Sort and view'),
        fill: body => {
            body.append(listGroup({ header: 'Show as', rows: [
                choice('Grid', 'grid', grid, () => { if (!grid) document.getElementById('charListGridToggle')?.click(); }),
                choice('List', 'list', !grid, () => { if (grid) document.getElementById('charListGridToggle')?.click(); }),
            ] }));
            // SillyTavern's own option names (already in the person's language).
            body.append(listGroup({ header: 'Sort by', rows: options.map(option => choice(option.textContent.trim(), 'sort', option.value === select.value, () => pickFromSelect(select, option.value), true)) }));
            // How many characters one page of the list holds: SillyTavern's own choice, from beside its page arrows.
            const size = document.querySelector<HTMLSelectElement>('#rm_print_characters_pagination select');
            if (size) {
                body.append(listGroup({ header: 'Characters on one page', rows: [...size.options].map(option => choice(option.value, 'users', option.value === size.value, () => pickFromSelect(size, option.value), true)) }));
            }
        },
    }));
}

/** Every button from SillyTavern's toolbar (and extensions that add one), with its name. */
function openCharActions() {
    const buttons = Array.from(document.querySelectorAll('#rm_button_bar > .menu_button, #rm_buttons_container > .menu_button'))
        .filter(button => button.style.display !== 'none' && !button.classList.contains('displayNone'));
    const nameOf = (button: HTMLElement) => {
        const known = {
            rm_button_create: 'New character',
            character_import_button: 'Import from a file',
            external_import_button: 'Import from a link',
            rm_button_group_chats: 'New group chat',
        }[button.id];
        return known ? t(known) : (button.getAttribute('title') || '').split('\n')[0].trim() || t('Action');
    };
    showSheet(new deps.MenuSheet({
        title: t('Characters'),
        subtitle: t('Add characters, groups and more'),
        fill: body => {
            const rows = buttons.map(button => {
                const faClass = Array.from(button.classList).find(name => name.startsWith('fa-') && !['fa-solid', 'fa-regular', 'fa-fw'].includes(name));
                return h('button', {
                    type: 'button',
                    class: 'pt-menu-row',
                    onclick: () => {
                        closeSheet(true);
                        button.click();
                    },
                }, [faClass ? ui(faClass, 'pt-menu-row-icon') : ui('plus', 'pt-menu-row-icon'), h('span', { text: nameOf(button) })]);
            });
            rows.push(h('button', {
                type: 'button',
                class: 'pt-menu-row',
                onclick: () => {
                    closeSheet(true);
                    startSelecting();
                },
            }, [ui('check', 'pt-menu-row-icon'), h('span', { text: 'Select several' })]));
            if (withPeople()) rows.unshift(h('button', {
                type: 'button',
                class: 'pt-menu-row',
                onclick: () => {
                    closeSheet(true);
                    deps.openCreate('character');
                },
            }, [ui('bot', 'pt-menu-row-icon'), h('span', { text: 'Make with the assistant' })]));
            body.append(h('div', { class: 'pt-menu-list' }, rows));
        },
    }));
}

/** Paging controls only matter when there is more than one page. */
function updateCharPaging() {
    if (!deps.active() || !deps.settings().touchSizing || !deps.settings().charPage) return;
    const holder = document.getElementById('rm_characters_block');
    if (!holder) return;
    const box = document.getElementById('rm_print_characters_pagination');
    // SillyTavern shows no page numbers here, only ‹ › and "1-25 .. 40", so look at those.
    const can = (selector: string) => {
        const item = box?.querySelector(selector);
        return !!item && !item.classList.contains('disabled');
    };
    const numbers = (box?.querySelector(PAGER_WORDS)?.textContent ?? '').match(/\d+/g)?.map(Number) ?? [];
    const many = (box?.querySelectorAll('li.paginationjs-page').length as number) > 1
        || can('.paginationjs-prev') || can('.paginationjs-next')
        || (numbers.length >= 3 && numbers[1] < numbers[2]);
    holder.classList.toggle('pt-one-page', !many);
}

function setCardTab(key: string, scroll = true) {
    chars.tab = key;
    const form = document.getElementById('form_create');
    if (!form) return;
    for (const [name] of CARD_TABS) form.classList.toggle(`pt-ctab-${name}`, name === key);
    for (const button of document.querySelectorAll('#pt_card_tabs .pt-seg')) {
        const on = button.dataset.tab === key;
        button.classList.toggle('pt-seg-on', on);
        button.setAttribute('aria-selected', String(on));
    }
    if (scroll) document.getElementById('pt_card_tabs')?.scrollIntoView({ block: 'nearest' });
}
