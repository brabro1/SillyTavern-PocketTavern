// What Create's page can do (src/views/create.ts), from the parts that do it: src/features/create*.ts, its sheets, and the pages
// that open once something is saved.
import { stopCreate, checkOver, createRun, emptyParts, getIdeas, makePlan, partsToDraft, partsToImprove, tryOut, watchCreate, writeParts, writePiece } from '../features/create-ai.ts';
import { createOptions } from '../features/create-options.ts';
import { CHANGES } from '../features/create-prompts.ts';
import { save, tokensOf } from '../features/create-save.ts';
import { addEntry, addOpening, changes, comparedWith, FEELS, forget, keepMaking, making, openCharacter, partChanged, partsOf, PLAN, putBack, removeEntry, removeOpening, showVersion, shown, startOver, typed, written } from '../features/create.ts';
import { wordDiff } from '../features/word-diff.ts';
import { openCreateSettings, pickBook, pickLike, pickWho, pictureMenu } from '../shell/create-page.ts';
import { openPage } from '../shell/pages.ts';
import { openCharacterPage } from '../st/characters.ts';
import { lorebookList, openLorebook } from '../st/lorebooks.ts';
import { showKind, updateCreate } from '../views/create.ts';
import { personaPicture } from '../views/message-box.ts';
import { t } from './i18n.ts';
import { ctx } from './state.ts';
import type { Kind, Making } from '../features/create.ts';
import type { CreateActions } from '../views/create.ts';

const nameOf = (avatar: string) => ctx().characters.find(character => character.avatar === avatar)?.name;
async function saveAndShow(kind: Kind, item: Making, asNew: boolean) {
    try {
        const isNew = !item.of;
        const made = await save(kind, item, asNew);
        // SillyTavern has said why it was not made; what was written is still here.
        if (!made) return;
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

export function createActions(): CreateActions {
    watchCreate(updateCreate);
    return {
        parts: partsOf,
        toDraft: partsToDraft,
        options: createOptions,
        openSettings: () => openCreateSettings(),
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
        confirm: async question => !!(await ctx().Popup.show.confirm(question, '')),
        save: saveAndShow,
    };
}
