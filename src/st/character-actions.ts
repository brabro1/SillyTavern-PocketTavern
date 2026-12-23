// Everything on a character's card works without opening that character's chat (DESIGN.md → Character editor →
// Editing without opening the chat). SillyTavern runs most of these on the open chat's character; here each one
// is given the character it is for, through SillyTavern's own functions and endpoints, the same calls its
// handlers make. Nothing points SillyTavern's current character elsewhere, so the open chat never saves into
// the wrong folder. Used by src/st/characters.ts for a card that is only previewed.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';

import type { AppDeps } from '../core/deps.ts';
/** User data in SillyTavern's confirm question, which it reads as HTML (toasts it escapes itself): written as text. */
const plain = (value: string) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[ch]);

const LOG = '[Pocket Tavern]';

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'MenuSheet' | 'context' | 'listGroup' | 'listRow' | 'showSheet'> & {
    pickLorebook: (chid: number | string | null) => void;
    refresh: (chid: number | string) => void;
    renamed: (chid: number | string) => void;
    /** The previewed card stays open while SillyTavern reloads its list. */
    holdPreview: (on: boolean) => void;
    savePreview: () => Promise<void>;
} = null!;

export function setupCharacterActions(supplied: typeof deps) {
    deps = supplied;
}

const ctx = () => deps.context();
const toast = () => globalThis.toastr;

/**
 * The More... picker's actions that work on any character, by the option's id. The rest (the chat's settings
 * overrides, extensions' own items such as the Gallery) belong to the open chat, so a previewed card leaves them out.
 */
export const DIRECT_MORE: Record<string, (chid: string | number) => unknown> = {
    renameCharButton: (chid: string | number) => renameCharacter(chid),
    convert_to_persona: async chid => (await import('/scripts/personas.js')).convertCharacterToPersona(Number(chid)),
    set_character_world: chid => deps.pickLorebook(chid),
    import_character_info: (chid: string | number) => importCardLore(chid),
    character_source: chid => openSource(chid),
    replace_update: (chid: string | number) => replaceCharacter(chid),
    import_tags: async (chid: string | number) => {
        const tags = await import('/scripts/tags.js');
        await tags.importTags(ctx().characters[chid as number], { importSetting: tags.tag_import_setting.ASK });
        tags.applyTagsOnCharacterSelect?.(chid);
    },
    set_as_assistant: async chid => (await import('/scripts/welcome-screen.js')).assignCharacterAsAssistant(Number(chid)),
};

/** The character's index after SillyTavern reloads its list (indices can move; the file name does not). */
const indexOf = (avatar: string) => ctx().characters.findIndex(character => character.avatar === avatar);

/**
 * Rename, as SillyTavern's renameCharacter does it, minus selecting the character afterwards (which would open
 * its chat): its rename endpoint, then the places that keep the old file name (tags, the extra lorebooks and the
 * Author's Note bound to the character, group members), CHARACTER_RENAMED for extensions, and on request the
 * name in past chats.
 */
async function renameCharacter(chid: string | number) {
    const context = ctx();
    const character = context.characters[chid as number];
    if (!character) return;
    // Unsaved edits on the card go to the character under its old name first.
    await deps.savePreview();
    const oldAvatar = character.avatar;
    const next = String(await context.callGenericPopup(t('New name'), context.POPUP_TYPE.INPUT, character.name) || '').trim();
    if (!next || next === character.name) {
        deps.refresh(String(chid));
        return;
    }
    const response = await fetch('/api/characters/rename', {
        method: 'POST',
        headers: context.getRequestHeaders(),
        body: JSON.stringify({ avatar_url: oldAvatar, new_name: next }),
    });
    if (!response.ok) {
        toast()?.error(t('Could not rename the character.'));
        deps.refresh(String(chid));
        return;
    }
    const newAvatar = (await response.json()).avatar;
    const [st, tags, world, groups, utils] = await Promise.all([
        import('/script.js'),
        import('/scripts/tags.js'),
        import('/scripts/world-info.js'),
        import('/scripts/group-chats.js'),
        import('/scripts/utils.js'),
    ]);
    const oldKey = utils.getCharaFilename(null, { manualAvatarKey: oldAvatar });
    const newKey = utils.getCharaFilename(null, { manualAvatarKey: newAvatar });
    tags.renameTagKey(oldAvatar, newAvatar);
    const charLore = world.world_info.charLore?.find(entry => entry.name === oldKey);
    if (charLore) charLore.name = newKey!;
    const charNote = context.extensionSettings.note?.chara?.find(entry => entry.name === oldKey);
    if (charNote) charNote.name = newKey!;
    context.saveSettingsDebounced();
    await context.eventSource.emit(context.eventTypes.CHARACTER_RENAMED, oldAvatar, newAvatar);
    // Reloads the list; SillyTavern keeps the open chat's character by its file name. Until the card shows again the
    // previewed one matches no character, which must not close it.
    deps.holdPreview(true);
    // Read before the list reloads: TauriTavern selects the open chat's character again then, and makes it this one.
    const opensAtStart = st.active_character === oldAvatar;
    try {
        await st.getCharacters();
    } catch (error) {
        deps.holdPreview(false);
        throw error;
    }
    // The character SillyTavern opens at start-up follows the new file name, as its own rename does.
    if (opensAtStart) {
        st.setActiveCharacter(newAvatar);
        context.saveSettingsDebounced();
    }
    await groups.renameGroupMember(oldAvatar, newAvatar, next).finally(() => deps.holdPreview(false));
    const index = indexOf(newAvatar);
    if (index < 0) return;
    deps.renamed(String(index));
    const pastChats = await context.Popup.show.confirm(
        t('Renamed to {name}', { name: plain(next) }),
        t('Past chats still use the old name in their messages. Change it there too?'),
    );
    if (pastChats === context.POPUP_RESULT.AFFIRMATIVE) await renamePastChats(index, oldAvatar, newAvatar, next);
    else toast()?.success(t('Renamed to {name}', { name: next }));
}

/** SillyTavern's renamePastChats for one character: each chat file read and saved through its chat endpoints. */
async function renamePastChats(index: number, oldAvatar: unknown, newAvatar: unknown, name: string) {
    const context = ctx();
    const headers = context.getRequestHeaders();
    const listed = await fetch('/api/characters/chats', { method: 'POST', headers, body: JSON.stringify({ avatar_url: newAvatar }) });
    const chats: { file_name?: string }[] = listed.ok ? Object.values(await listed.json()) : [];
    let failed = 0;
    for (const { file_name: fileName } of chats.filter(chat => chat?.file_name)) {
        const file = String(fileName).replace(/\.jsonl$/, '');
        try {
            const got = await fetch('/api/chats/get', {
                method: 'POST', headers, cache: 'no-cache',
                body: JSON.stringify({ ch_name: name, file_name: file, avatar_url: newAvatar }),
            });
            if (!got.ok) throw new Error(`HTTP ${got.status}`);
            const messages = await got.json();
            for (const message of messages) {
                if (message.is_user || message.is_system || message.extra?.type === 'narrator') continue;
                if (message.name !== undefined) message.name = name;
            }
            await context.eventSource.emit(context.eventTypes.CHARACTER_RENAMED_IN_PAST_CHAT, messages, oldAvatar, newAvatar);
            const saved = await fetch('/api/chats/save', {
                method: 'POST', headers, cache: 'no-cache',
                body: JSON.stringify({ ch_name: name, file_name: file, chat: messages, avatar_url: newAvatar }),
            });
            if (!saved.ok) throw new Error(`HTTP ${saved.status}`);
        } catch (error) {
            failed++;
            console.warn(LOG, `Could not rename ${name} in a past chat`, error);
        }
    }
    if (failed) toast()?.warning(t('Renamed, but {count} past chats kept the old name.', { count: failed }));
    else toast()?.success(t('Renamed to {name}, in past chats too.', { name }));
    deps.refresh(index);
}

/** The card's embedded lorebook, imported and linked to it (SillyTavern's importEmbeddedWorldInfo, for this card). */
async function importCardLore(chid: string | number) {
    const context = ctx();
    const character = context.characters[chid as number];
    const world = await import('/scripts/world-info.js');
    if (!character || !world.checkEmbeddedWorld(chid)) {
        toast()?.info(t('This card has no lorebook inside it.'));
        return;
    }
    const name = character.data?.character_book?.name || `${character.name}'s Lorebook`;
    const sure = await context.Popup.show.confirm(
        t('Import {name}?', { name: plain(name) }),
        world.world_names.includes(name) ? t('It replaces the lorebook with the same name.') : '',
    );
    if (!sure) return;
    await world.saveWorldInfo(name, world.convertCharacterBook(character.data!.character_book), true);
    await world.updateWorldInfoList();
    await context.writeExtensionField(Number(chid), 'world', name);
    world.setWorldInfoButtonClass(chid, true);
    toast()?.success(t('{book} is imported and linked to {name}.', { book: name, name: character.name }));
    deps.refresh(chid);
}

/** The link the card came from, after asking (SillyTavern's Link to Source). */
async function openSource(chid: string | number) {
    const st = await import('/script.js');
    const source = st.getCharacterSource(Number(chid));
    let url: URL | null = null;
    try {
        url = source ? new URL(source) : null;
    } catch {
        url = null;
    }
    if (!url || !/^https?:$/.test(url.protocol)) {
        toast()?.info(t("This character doesn't seem to have a source."));
        return;
    }
    const sure = await ctx().Popup.show.confirm(t('Open the source?'), t('It opens {host} in a new tab.', { host: plain(url.hostname) }));
    if (sure) window.open(url.href, '_blank', 'noopener');
}

/**
 * Replace the card from a file or its link, keeping its chats (SillyTavern's Replace / Update, for this card):
 * processDroppedFiles with the card's file name, or importFromExternalUrl with preserveFileName.
 */
async function replaceCharacter(chid: string | number) {
    const context = ctx();
    const character = context.characters[chid as number];
    if (!character) return;
    await deps.savePreview();
    const avatar = character.avatar;
    const st = await import('/script.js');
    const source = st.getCharacterSource(Number(chid));
    const FROM_URL = context.POPUP_RESULT.CUSTOM1;
    const FROM_FILE = context.POPUP_RESULT.CUSTOM2;
    const choice = await context.Popup.show.confirm(
        t('Replace {name}?', { name: plain(character.name) }),
        t('Choose a new card for this character. Chats, pictures and groups stay; changes made to the card here are lost.'),
        {
            okButton: false,
            customButtons: [
                { text: t('From a link'), result: FROM_URL, classes: ['popup-button-ok'] },
                { text: t('From a file'), result: FROM_FILE, classes: ['popup-button-ok'] },
            ],
            defaultResult: source ? FROM_URL : FROM_FILE,
        },
    );
    const done = () => {
        const index = indexOf(avatar);
        if (index >= 0) deps.refresh(String(index));
    };
    if (choice !== FROM_FILE && choice !== FROM_URL) {
        done();
        return;
    }
    if (choice === FROM_FILE) {
        const input = h('input', {
            type: 'file',
            accept: '.json,.png,.yaml,.yml,.charx,.byaf',
            hidden: true,
            onchange: async () => {
                const file = input.files?.[0];
                input.remove();
                if (!file) {
                    done();
                    return;
                }
                try {
                    await st.processDroppedFiles([file], new Map([[file, avatar]]));
                    done();
                } catch (error) {
                    console.warn(LOG, 'Could not replace the card', error);
                    toast()?.error(t('Could not replace the character.'));
                }
            },
        });
        document.body.append(input);
        input.click();
        return;
    }
    if (choice === FROM_URL) {
        const link = await context.Popup.show.input(t('Replace from a link'), t('The link to the new card.'), source || '');
        if (!link) {
            done();
            return;
        }
        const utils = await import('/scripts/utils.js');
        await utils.importFromExternalUrl(String(link), { preserveFileName: avatar });
        done();
    }
}

/**
 * Which personas are linked to this character (SillyTavern's Persona Connections, for this card): each
 * persona's `connections` in power_user.persona_descriptions, saved with SillyTavern's settings.
 */
export function pickPersonaLinks(chid: string | number) {
    const context = ctx();
    const character = context.characters[chid as number];
    const power = context.powerUserSettings;
    if (!character || !power) return;
    const linked = (pid: string) => (power.persona_descriptions?.[pid]?.connections ?? []).some(link => link.type === 'character' && link.id === character.avatar);
    const sheet = new deps.MenuSheet({
        title: t('Linked personas'),
        subtitle: t('Chosen for you when a chat with {name} opens', { name: character.name }),
        fill: body => {
            const personas = Object.entries(power.personas ?? {}).filter(([pid]) => power.persona_descriptions?.[pid]);
            if (!personas.length) {
                body.append(h('p', { class: 'pt-empty', text: 'Nothing to choose from here yet.' }));
                return;
            }
            body.append(deps.listGroup({
                rows: personas.map(([pid, name]) => {
                    const on = linked(pid);
                    return deps.listRow({
                        rawTitle: name,
                        icon: on ? 'check' : 'user',
                        end: 'none',
                        onClick: () => {
                            const entry = power.persona_descriptions![pid];
                            const others = (entry.connections ?? []).filter(link => !(link.type === 'character' && link.id === character.avatar));
                            entry.connections = on ? others : [...others, { type: 'character', id: character.avatar }];
                            context.saveSettingsDebounced();
                            sheet.refresh();
                        },
                    });
                }),
            }));
        },
    });
    deps.showSheet(sheet);
}

/** External media for this character: the global setting, always allowed or always blocked (SillyTavern's overrides). */
export function pickExternalMedia(chid: string | number | null) {
    const context = ctx();
    const character = context.characters[chid as number];
    const power = context.powerUserSettings;
    if (!character || !power) return;
    const id = character.avatar;
    const current = () => (power.external_media_allowed_overrides ?? []).includes(id) ? 'allow'
        : (power.external_media_forbidden_overrides ?? []).includes(id) ? 'block' : 'global';
    const set = (value: string) => {
        power.external_media_allowed_overrides = (power.external_media_allowed_overrides ?? []).filter(entry => entry !== id);
        power.external_media_forbidden_overrides = (power.external_media_forbidden_overrides ?? []).filter(entry => entry !== id);
        if (value === 'allow') power.external_media_allowed_overrides.push(id);
        if (value === 'block') power.external_media_forbidden_overrides.push(id);
        context.saveSettingsDebounced();
    };
    const sheet = new deps.MenuSheet({
        title: t('Pictures from the web'),
        rawSubtitle: character.name,
        fill: body => {
            const now = current();
            const row = (value: string, title: string, subtitle: string) => deps.listRow({
                title,
                subtitle,
                icon: now === value ? 'check' : 'image',
                end: 'none',
                onClick: () => {
                    set(value);
                    sheet.refresh();
                },
            });
            body.append(deps.listGroup({ rows: [
                row('global', 'Like every character', power.forbid_external_media ? 'Blocked now' : 'Allowed now'),
                row('allow', 'Always allow', ''),
                row('block', 'Always block', ''),
            ] }));
        },
    });
    deps.showSheet(sheet);
}
