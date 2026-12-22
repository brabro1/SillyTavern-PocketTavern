// What Create's page can do (src/views/create.ts), from the parts that do it: src/features/create*.ts, its sheets, and the pages
// that open once something is saved.
import { stopCreate, checkOver, createRun, emptyParts, getIdeas, makePlan, partsToDraft, partsToImprove, tryOut, watchCreate, writeParts, writePiece } from '../features/create-ai.ts';
import { createOptions } from '../features/create-options.ts';
import { CHANGES } from '../features/create-prompts.ts';
import { entriesOf, save, tokensOf } from '../features/create-save.ts';
import { addEntry, addOpening, changes, comparedWith, FEELS, forget, isBook, keepMaking, making, nextLike, openCharacter, partChanged, partsOf, PLAN, putBack, removeEntry, removeOpening, showVersion, shown, startOver, typed, unsaved, written } from '../features/create.ts';
import { wordDiff } from '../features/word-diff.ts';
import { lorebookNames } from '../shell/chats-home.ts';
import { openCreate, openCreateSettings, pickBook, pickLike, pickWho, pictureMenu, toImprove } from '../shell/create-page.ts';
import { scheduleHistorySync } from '../shell/history.ts';
import { openPage } from '../shell/pages.ts';
import { closeSheet, MenuSheet, showSheet } from '../shell/sheet.ts';
import { openCharacterPage } from '../st/characters.ts';
import { lorebookList, openLorebook } from '../st/lorebooks.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { redrawCreate, showKind, updateCreate } from '../views/create.ts';
import { personaPicture } from '../views/message-box.ts';
import { t } from './i18n.ts';
import { ctx } from './state.ts';
import type { Kind, Making } from '../features/create.ts';
import type { CreateActions, Have } from '../views/create.ts';

const nameOf = (avatar: string) => ctx().characters.find(character => character.avatar === avatar)?.name;
/** The start of a text on one line, with the names people read in place of SillyTavern's stand-ins. */
const brief = (text: unknown, char = '', user = ctx().name1) => String(text ?? '').slice(0, 400)
    .replace(/\{\{char\}\}/gi, macro => char || macro).replace(/\{\{user\}\}/gi, () => user).replace(/\s+/g, ' ').trim().slice(0, 120);

/** What people have, the ones with changes that are not saved first. */
async function have(kind: Kind, book = ''): Promise<Have[]> {
    const { characters, powerUserSettings, getThumbnailUrl } = ctx();
    const waiting = unsaved(kind);
    const list: Have[] = kind === 'character'
        ? characters.map(character => ({ id: character.avatar, name: character.name, src: getThumbnailUrl('avatar', character.avatar), note: brief(character.data?.creator_notes || character.data?.description, character.name), unsaved: false }))
        : kind === 'persona'
            ? Object.entries(powerUserSettings.personas).map(([id, name]) => {
                const about = powerUserSettings.persona_descriptions[id];
                return { id, name, src: personaPicture(id), note: brief(about?.title || about?.description, '', name), unsaved: false };
            })
            : book ? (await entriesOf(book)).map(entry => ({ id: entry.uid, name: entry.name, note: brief(entry.text), unsaved: false }))
                : (await lorebookNames()).map(name => ({ id: name, name, note: '', unsaved: false }));
    for (const one of list) one.unsaved = waiting.some(item => (kind !== 'lore' ? item.of === one.id : book ? item.book === book && item.of === one.id : item.book === one.id));
    // Entries keep SillyTavern's order; names go by the alphabet.
    if (!book) list.sort((a, b) => a.name.localeCompare(b.name));
    return [...list.filter(one => one.unsaved), ...list.filter(one => !one.unsaved)];
}

async function saveAndShow(kind: Kind, item: Making, asNew: boolean) {
    try {
        const isNew = !item.of;
        const whole = isBook(kind, item);
        const made = await save(kind, item, asNew);
        // SillyTavern has said why it was not made; what was written is still here.
        if (!made) return;
        if (isNew && kind === 'lore' && !whole) {
            nextLike(item, made);
            showKind('lore');
            redrawCreate();
            return entrySaved(item, made);
        }
        forget(kind, item);
        showKind(kind);
        // SillyTavern says so itself for a character.
        if (kind !== 'character') globalThis.toastr?.success(t(isNew || asNew ? 'Saved' : 'Changes saved'));
        if (kind === 'character') openCharacterPage(ctx().characters.findIndex(character => character.avatar === made));
        else if (kind === 'persona') openPage('persona-management-button');
        else openLorebook(made);
    } catch (error) {
        console.warn('[Pocket Tavern]', 'Create: could not save.', error);
        globalThis.toastr?.error(t('It could not be saved. What you wrote is still here.'));
    }
}

/** An entry is seldom the only one: the next, or its lorebook. */
function entrySaved(item: Making, book: string) {
    const row = (title: string, icon: string, run: () => void, subtitle?: string) => listRow({ title, subtitle, icon, end: 'none', onClick: () => {
        closeSheet(true);
        run();
    } });
    showSheet(new MenuSheet({
        title: t('Entry saved'),
        rawSubtitle: `${item.name.trim()} · ${book}`,
        fill: body => body.append(listGroup({ rows: [
            row('Another one like this', 'sprout', () => openCreate('lore'), 'Same lorebook and choices'),
            row('Open the lorebook', 'book', () => openLorebook(book)),
        ] })),
    }));
}

export function createActions(): CreateActions {
    watchCreate(updateCreate);
    return {
        parts: partsOf,
        toDraft: partsToDraft,
        options: createOptions,
        openSettings: () => openCreateSettings('pt-create'),
        toImprove: partsToImprove,
        empty: emptyParts,
        feels: FEELS,
        making,
        keep: keepMaking,
        startOver,
        typed,
        showVersion,
        comparedWith,
        diff: wordDiff,
        partChanged,
        changes,
        addOpening,
        removeOpening,
        isBook,
        addEntry: item => addEntry(item),
        removeEntry,
        plan: PLAN,
        makePlan,
        putBack,
        shown,
        written,
        run: createRun,
        changeWords: CHANGES,
        write: (kind, item, parts, change) => void writeParts(kind, item, parts, change),
        writePiece: (kind, item, part, change, piece) => void writePiece(kind, item, part, change, piece),
        check: checkOver,
        tryOut,
        getIdeas,
        stop: stopCreate,
        tokens: tokensOf,
        openName: () => openCharacter()?.name ?? '',
        likeName: item => nameOf(item.like) ?? '',
        pickLike,
        whoNames: avatars => avatars.map(nameOf).filter(name => name !== undefined),
        pickWho,
        ownBook: () => {
            const own = String(openCharacter()?.data?.extensions?.world ?? '');
            return lorebookList().some(book => book.name === own) ? own : '';
        },
        pickBook,
        pictureOf: (kind, item) => (!item.of || kind === 'lore' ? '' : kind === 'persona' ? personaPicture(item.of) : ctx().getThumbnailUrl('avatar', item.of)),
        pictureMenu,
        have,
        improve: toImprove,
        normalize: text => text.toLocaleLowerCase().normalize('NFKD').replace(/\p{M}/gu, ''),
        confirm: async question => !!(await ctx().Popup.show.confirm(question, '')),
        save: saveAndShow,
        onDepth: scheduleHistorySync,
    };
}
