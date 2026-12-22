// The other half of Create (DESIGN.md → Create): the thing itself. Its picture and name, its parts as rows with one open at a
// time, what should be better, checking it over, trying it out, and the button that saves. Each piece draws itself again on its
// own, so an answer that arrives never takes the words you are typing.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { avatar } from '../ui/avatar.ts';
import { button, iconButton, setBusy } from '../ui/button.ts';
import { notice } from '../ui/feedback.ts';
import { formField, textField } from '../ui/field.ts';
import { fold } from '../ui/fold.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import { tag } from '../ui/tag.ts';
import type { Kind, Making, Part, Scope } from '../features/create.ts';
import type { Doing, Finding } from '../features/create-ai.ts';
import type { DiffPiece } from '../features/word-diff.ts';

type Said = { you: boolean; text: string };

export type PartsActions = {
    options: () => { ideas: boolean; check: boolean; tryOut: boolean; picture: boolean; improve: boolean; plan: boolean };
    parts: (kind: Kind, item: Making) => Part[];
    toDraft: (kind: Kind, item: Making) => Part[];
    toImprove: (kind: Kind, item: Making) => Part[];
    empty: (kind: Kind, item: Making) => Part[];
    /** Remembers it as it is now. */
    keep: () => void;
    typed: (item: Making, part: Part, text: string) => void;
    showVersion: (item: Making, part: Part, at: number) => void;
    comparedWith: (item: Making, part: Part) => string | null;
    diff: (before: string, after: string) => DiffPiece[];
    partChanged: (kind: Kind, item: Making, part: Part) => boolean;
    changes: (kind: Kind, item: Making) => string[];
    addOpening: (item: Making) => Part;
    removeOpening: (item: Making, part: Part) => void;
    /** Whether it is a whole new lorebook, not one entry. */
    isBook: (kind: Kind, item: Making) => boolean;
    addEntry: (item: Making) => Part;
    removeEntry: (item: Making, part: Part) => void;
    putBack: (item: Making) => void;
    startOver: (kind: Kind, keepIdea?: boolean) => void;
    /** A text as people read it, and back. */
    shown: (kind: Kind, item: Making, text: string) => string;
    written: (kind: Kind, item: Making, text: string) => string;
    run: { item: Making | null; doing: Doing | null; part: Part | null; at: number; of: number; again: boolean };
    changeWords: Record<string, string>;
    write: (kind: Kind, item: Making, parts: Part[], change?: string) => void;
    writePiece: (kind: Kind, item: Making, part: Part, change: string, piece: { from: number; to: number }) => void;
    check: (kind: Kind, item: Making) => Promise<Finding[] | null>;
    tryOut: (kind: Kind, item: Making, said: Said[]) => Promise<string | null>;
    stop: () => void;
    tokens: (kind: Kind, item: Making) => Promise<number>;
    /** The picture it has now, or ''. */
    pictureOf: (kind: Kind, item: Making) => string;
    pictureMenu: (kind: Kind, item: Making, anchor: HTMLElement) => void;
    /** The names of the characters picked for an entry's scope. */
    whoNames: (avatars: string[]) => string[];
    pickWho: (item: Making, done: () => void) => void;
    pickBook: (item: Making, done: () => void) => void;
    confirm: (question: string) => Promise<boolean>;
    /** Saves it through SillyTavern and shows what was made. */
    save: (kind: Kind, item: Making, asNew: boolean) => Promise<void>;
};

const TITLES: Record<string, string> = {
    who: 'Who they are', personality: 'Personality', scenario: 'What is always true', talk: 'How they talk', first: 'First message',
    note: 'Note for others', tags: 'Tags', persona: 'Who you are', lore: 'What is true about it',
};
const HINTS: Record<string, string> = {
    who: 'Age, looks, what they do, where they come from',
    personality: 'What they do when things happen, what they hide, how they talk',
    scenario: 'Where it takes place and what ties you together. The first message says how it begins.',
    talk: 'A few example lines. Start each with a name and a colon.',
    first: 'The message that opens the story',
    opening: 'Another way the story can open',
    note: 'What a story with them is like. The AI never reads it.',
    tags: 'Fantasy, mystery, slow burn',
    persona: 'What others can see or know. Keep secrets for the chat.',
    lore: 'The facts, as someone writing the story should know them',
};
const SAVE_LABELS: Record<Kind, string> = { character: 'Create character', persona: 'Save persona', lore: 'Save entry' };
const DOING: Record<Doing, string> = { plan: 'Making a plan…', write: 'Writing…', ideas: 'Thinking of ideas…', check: 'Reading it through…', try: 'They are answering…', picture: 'Drawing…' };
const TOOLS = ['Shorter', 'Longer', 'Livelier'];
const GOALS = ['All a good one has', 'Livelier', 'Clearer', 'More detail', 'Shorter', 'Fewer clichés', 'Fix mistakes'];

const isOpening = (part: Part) => part.startsWith('opening-');
const isEntry = (part: Part) => part.startsWith('entry-');
export const partTitle = (part: Part) => TITLES[part] ?? 'Another opening';

export const section = (title: string, ...inside: (Node | null)[]) => h('section', { class: 'pt-list-section' }, [h('div', { class: 'pt-list-header', text: title }), ...inside]);
export const chips = (...inside: (Node | null)[]) => h('div', { class: 'pt-create-chips' }, inside);
export const bar = (...inside: HTMLElement[]) => h('div', { class: 'pt-create-bar' }, inside);
/** The foot while the AI works: what it does, and the way to end it. */
export const waitBar = (label: string, stop: () => void) => bar(h('p', { class: 'pt-create-state', role: 'status', text: label }), button({ label: 'Stop', icon: 'stop', onClick: stop }));

/** A line whose words are added or sent with Enter or its button. */
export function addField(placeholder: string, onAdd: (value: string) => void, { icon = 'plus', label = 'Add', disabled = false } = {}) {
    const put = () => { if (field.value.trim() && !disabled) onAdd(field.value.trim()); };
    const field = textField({ placeholder, onEnter: put });
    field.setAttribute('aria-label', t(placeholder));
    const send = iconButton({ icon, label, onClick: put });
    field.disabled = send.disabled = disabled;
    return h('div', { class: 'pt-create-change' }, [field, send]);
}

const wordCount = (text: string) => {
    const count = (text.match(/\S+/g) ?? []).length;
    return count === 1 ? t('1 word') : t('{count} words', { count });
};

/** What an editor marked and what was said while trying it out: only while the app is open. */
const findings = new WeakMap<Making, Finding[]>();
const talks = new WeakMap<Making, Said[]>();
/** The part whose changes show in place of its text. */
const comparing = new WeakMap<Making, Part>();
/** The ones being tried out: the line to say something shows. */
const trying = new WeakSet<Making>();

export function partsView(kind: Kind, item: Making, actions: PartsActions, redraw: () => void): { nodes: Node[]; update: (part: Part | null) => void } {
    const running = () => actions.run.item === item;
    const writing = (part: Part) => running() && actions.run.doing === 'write' && actions.run.part === part;
    /** Something else is being asked: nothing new can be. */
    const busy = () => actions.run.doing !== null;

    const whole = actions.isBook(kind, item);
    /** A part as people read it; an entry goes by its own name. */
    const called = (part: Part) => (isEntry(part) ? item.entries[part]?.name.trim() || t('Untitled') : t(partTitle(part)));

    /* -- The pieces, each in a box of its own -- */
    type Slot = { box: HTMLElement; fill: () => (Node | null)[] };
    const slot = (name: string, fill: Slot['fill']): Slot => {
        const box = h('div', { class: `pt-create-slot pt-create-${name}` });
        return { box, fill };
    };
    const draw = (one: Slot) => {
        const inside = one.fill().filter(node => node !== null);
        one.box.replaceChildren(...inside);
        one.box.hidden = !inside.length;
    };

    let costTimer = 0;
    const cost = h('p', { class: 'pt-create-cost' });
    const count = () => {
        window.clearTimeout(costTimer);
        costTimer = window.setTimeout(safe('create', async () => {
            const tokens = await actions.tokens(kind, item).catch(() => 0);
            cost.textContent = tokens ? t('About {count} tokens in every message', { count: tokens }) : '';
        }), 400);
    };

    const head = slot('head', () => {
        const fields: Node[] = [];
        if (item.of) {
            fields.push(h('div', { class: 'pt-create-title', role: 'heading', 'aria-level': '2', dir: 'auto', raw: item.name || t('Untitled') }));
        } else if (whole && item.book) {
            fields.push(h('div', { class: 'pt-create-title', role: 'heading', 'aria-level': '2', dir: 'auto', raw: item.book }));
        } else if (whole) {
            const name = textField({ value: item.newBook, placeholder: 'Name of the new lorebook', onInput: value => {
                item.newBook = value;
                actions.keep();
            } });
            name.setAttribute('aria-label', t('Name of the new lorebook'));
            name.classList.add('pt-create-name');
            fields.push(name);
        } else {
            const name = textField({ value: item.name, placeholder: 'Name', onInput: value => {
                item.name = value;
                actions.keep();
                // The texts say the name wherever SillyTavern will put it.
                for (const part of actions.parts(kind, item)) drawPart(part);
            } });
            name.setAttribute('aria-label', t('Name'));
            name.classList.add('pt-create-name');
            fields.push(name);
        }
        if (kind === 'persona') {
            const title = textField({ value: item.title, placeholder: 'A title only you see', onInput: value => {
                item.title = value;
                actions.keep();
                draw(foot);
            } });
            title.setAttribute('aria-label', t('Title'));
            fields.push(title);
        }
        fields.push(cost);
        const face = kind === 'lore' || !(actions.options().picture || item.picture || actions.pictureOf(kind, item)) ? null : h('button', { type: 'button', class: 'pt-create-face pt-focus pt-press', 'aria-label': 'Picture', title: 'Picture', onclick: event => actions.pictureMenu(kind, item, event.currentTarget) }, [
            item.picture || actions.pictureOf(kind, item)
                ? avatar({ name: item.name || '?', src: item.picture || actions.pictureOf(kind, item), size: 96 })
                : h('span', { class: 'pt-avatar pt-avatar--96 pt-create-noface' }, [svgIcon('image-plus', 'pt-create-noface-icon')]),
        ]);
        return [face, h('div', { class: 'pt-create-names' }, fields)];
    });

    /* -- What should be better, for one you have -- */
    let onlySome = false;
    const goals = slot('goals', () => {
        if (!item.of) return [];
        const flip = (list: string[], one: string) => (list.includes(one) ? list.filter(other => other !== one) : [...list, one]);
        const set = (change: Partial<Making>) => {
            Object.assign(item, change);
            actions.keep();
            draw(goals);
        };
        const own = textField({ value: item.better, placeholder: 'Or say it: more jokes, less about the war', onInput: value => {
            item.better = value;
            actions.keep();
        }, onEnter: improve });
        own.setAttribute('aria-label', t('What should be better?'));
        const have = actions.parts(kind, item).filter(part => item.texts[part]?.trim());
        const openings = have.filter(isOpening);
        return [section('What should be better?',
            chips(...GOALS.map(goal => tag({ label: goal, selected: item.goals.includes(goal), onClick: () => set({ goals: flip(item.goals, goal) }) }))),
            own),
        have.length > 1 ? someParts(chips(
            ...have.filter(part => !isOpening(part)).map(part => tag({ label: partTitle(part), selected: !item.skip.includes(part), onClick: () => set({ skip: flip(item.skip, part) as Part[] }) })),
            openings.length ? tag({ label: 'Other openings', selected: openings.some(part => !item.skip.includes(part)), onClick: () => {
                const off = openings.some(part => !item.skip.includes(part));
                set({ skip: [...item.skip.filter(part => !isOpening(part)), ...(off ? openings : [])] });
            } }) : null)) : null,
        // The button at the foot improves it until there is something to save.
        actions.changes(kind, item).length ? button({ label: 'Improve it again', icon: 'sprout', disabled: busy(), onClick: improve }) : null];
    });
    /** Which parts, for those who want to say; the fold stays as it was while its choices draw it again. */
    function someParts(choices: HTMLElement) {
        const node = fold({ label: 'Only some parts', content: [choices], open: onlySome });
        node.querySelector('.pt-fold-head')!.addEventListener('click', () => { onlySome = !onlySome; });
        return node;
    }
    function improve() {
        const parts = actions.toImprove(kind, item);
        if (!parts.length) return void globalThis.toastr?.warning(t('Pick a part that has text first.'));
        const asked = [...item.goals.map(goal => actions.changeWords[goal]), item.better.trim()].filter(Boolean);
        actions.write(kind, item, parts, asked.join(' ') || actions.changeWords[GOALS[0]]);
    }

    /* -- The parts -- */
    const slots = new Map<Part, Slot>();
    const list = h('div', { class: 'pt-list-group pt-list-group--icon pt-create-parts' });

    const state = (part: Part) => {
        const has = !!item.texts[part]?.trim();
        if (writing(part)) return { icon: 'refresh', note: 'Writing…', cls: 'writing' };
        if (item.of && actions.partChanged(kind, item, part)) return { icon: 'circle-check', note: item.original?.texts[part]?.trim() ? 'Changed' : 'New', cls: 'changed' };
        return { icon: has ? 'circle-check' : 'circle', note: has ? wordCount(item.texts[part]!) : '', cls: has ? 'done' : 'empty' };
    };

    /** The row stays under the finger while the part above it closes. */
    const toggle = (part: Part, row: HTMLElement) => {
        const before = row.getBoundingClientRect().top;
        const was = item.open;
        item.open = was === part ? null : part;
        actions.keep();
        if (was) drawPart(was);
        drawPart(part);
        const scroller = list.closest('.pt-page-body');
        const now = slots.get(part)?.box.getBoundingClientRect().top;
        if (scroller && now !== undefined) scroller.scrollTop += now - before;
        slots.get(part)?.box.querySelector('button')?.focus({ preventScroll: true });
    };

    const partRow = (part: Part, isOpen: boolean) => {
        const now = state(part);
        const row = listRow({ rawTitle: called(part), icon: now.icon, end: 'none', onClick: event => toggle(part, event.currentTarget) });
        row.classList.add('pt-create-step', `pt-create-step--${now.cls}`);
        row.setAttribute('aria-expanded', String(isOpen));
        const brief = actions.shown(kind, item, (item.texts[part] ?? '').slice(0, 400)).replace(/<START>/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
        if (!isOpen && brief) row.querySelector('.pt-list-row-text')!.append(h('span', { class: 'pt-list-row-subtitle pt-create-line', dir: 'auto', raw: brief }));
        row.append(h('span', { class: 'pt-create-note', ...(now.cls === 'done' ? { raw: now.note } : { text: now.note }) }), svgIcon('chevron-down', 'pt-create-chevron'));
        return row;
    };

    const openPart = (part: Part): (Node | null)[] => {
        const busyHere = writing(part);
        const text = item.texts[part] ?? '';
        const versions = item.versions[part];
        const before = actions.comparedWith(item, part);
        const compare = comparing.get(item) === part && before !== null;
        /** The words selected in the text, as it shows. */
        let chosen: { from: number; to: number } | null = null;

        const area = textField({ value: actions.shown(kind, item, text), placeholder: HINTS[isOpening(part) ? 'opening' : isEntry(part) ? 'lore' : part], multiline: true, onInput: value => {
            const had = !!item.texts[part]?.trim();
            const hadVersions = item.versions[part]?.list.length;
            actions.typed(item, part, actions.written(kind, item, value));
            drawLine();
            // The first words, or none left: what the AI can do with them changes.
            if (had !== !!value.trim() || item.versions[part]?.list.length !== hadVersions) fillTools();
            draw(foot);
            draw(after);
            count();
        } });
        area.classList.add('pt-create-text');
        area.disabled = busyHere;
        area.setAttribute('aria-label', called(part));

        const line = h('div', { class: 'pt-create-versions' });
        const drawLine = () => {
            const now = item.versions[part];
            const many = now && now.list.length > 1;
            const step = (by: number) => {
                actions.showVersion(item, part, now!.at + by);
                redrawPart(part);
            };
            const previous = many ? iconButton({ icon: 'chevron-left', label: 'Earlier version', disabled: busyHere || now.at === 0, onClick: () => step(-1) }) : null;
            const next = many ? iconButton({ icon: 'chevron-right', label: 'Later version', disabled: busyHere || now.at === now.list.length - 1, onClick: () => step(1) }) : null;
            const old = actions.comparedWith(item, part);
            line.replaceChildren(...[
                previous,
                many ? h('span', { class: 'pt-create-at', raw: item.original?.texts[part]?.trim() && now.at === 0 ? t('As it was') : `${now.at + 1} / ${now.list.length}` }) : null,
                next,
                h('span', { class: 'pt-create-words', raw: wordCount(item.texts[part] ?? '') }),
                old !== null ? tag({ label: 'What changed', selected: compare, onClick: () => {
                    if (compare) comparing.delete(item);
                    else comparing.set(item, part);
                    redrawPart(part);
                } }) : null,
            ].filter(node => node !== null));
        };
        drawLine();

        const change = (what: string) => {
            if (busy()) return;
            comparing.delete(item);
            if (!chosen) return actions.write(kind, item, [part], what);
            // The text as it shows has names in it; the piece is found in the text as it is kept.
            const [a, b, c] = [area.value.slice(0, chosen.from), area.value.slice(chosen.from, chosen.to), area.value.slice(chosen.to)].map(piece => actions.written(kind, item, piece));
            item.texts[part] = a + b + c;
            actions.writePiece(kind, item, part, what, { from: a.length, to: a.length + b.length });
        };
        const tools = h('div', { class: 'pt-create-tools' });
        const picked = h('div', { class: 'pt-create-picked', hidden: true });
        const say = addField('Say what to change', change, { icon: 'send', label: 'Change it', disabled: busy() });
        const fillTools = () => {
            if (busyHere) return void tools.replaceChildren();
            if (!(item.texts[part] ?? '').trim()) return void tools.replaceChildren(chips(tag({ label: 'Draft it', onClick: () => { if (!busy()) actions.write(kind, item, [part]); } })));
            tools.replaceChildren(chips(
                chosen || item.of ? null : tag({ label: 'Again', onClick: () => { if (!busy()) actions.write(kind, item, [part]); } }),
                ...TOOLS.map(tool => tag({ label: tool, onClick: () => change(actions.changeWords[tool]) })),
            ), picked, say);
        };
        const choose = () => {
            const [from, to] = [area.selectionStart ?? 0, area.selectionEnd ?? 0];
            const now = to - from > 1 && area.value.slice(from, to).trim() ? { from, to } : null;
            if (now?.from === chosen?.from && now?.to === chosen?.to) return;
            const flips = !now !== !chosen;
            chosen = now;
            const some = now ? area.value.slice(now.from, now.to).replace(/\s+/g, ' ').trim() : '';
            picked.hidden = !now;
            picked.replaceChildren(h('span', { class: 'pt-create-picked-text', dir: 'auto', raw: t('Only these words: “{words}”', { words: some.length > 60 ? `${some.slice(0, 60)}…` : some }) }));
            if (flips) fillTools();
        };
        for (const type of ['select', 'keyup', 'pointerup', 'focus'] as const) area.addEventListener(type, safe('create', choose));

        const pieces = compare ? actions.diff(actions.shown(kind, item, before), actions.shown(kind, item, text)) : [];
        const compared = compare ? h('div', { class: 'pt-create-diff', dir: 'auto' }, pieces.map(piece => (piece.kind === 'same' ? h('span', { raw: piece.text }) : h(piece.kind === 'out' ? 'del' : 'ins', { raw: piece.text })))) : null;
        if (!compare) fillTools();
        return [h('div', { class: 'pt-create-part' }, [
            isEntry(part) ? entryHead(part) : null,
            compared ?? area,
            text.trim() || versions ? line : null,
            compare ? null : tools,
            isOpening(part) && !busyHere ? button({ label: 'Remove this opening', kind: 'quiet', icon: 'trash', onClick: () => {
                actions.removeOpening(item, part);
                redraw();
            } }) : null,
            isEntry(part) && !busyHere ? section('Comes up when someone says', ...keyChips(item.entries[part]!.keys, keys => {
                item.entries[part]!.keys = keys;
                actions.keep();
                redrawPart(part);
            }), button({ label: 'Remove this entry', kind: 'quiet', icon: 'trash', onClick: () => {
                actions.removeEntry(item, part);
                redraw();
            } })) : null,
        ])];
    };
    const entryHead = (part: Part) => {
        const name = textField({ value: item.entries[part]!.name, placeholder: 'Name', onInput: value => {
            item.entries[part]!.name = value;
            actions.keep();
            const title = slots.get(part)?.box.querySelector('.pt-list-row-title');
            if (title) title.textContent = called(part);
        } });
        name.setAttribute('aria-label', t('Name'));
        return name;
    };

    const single = kind !== 'character' && !whole;
    const drawPart = (part: Part) => {
        const one = slots.get(part);
        if (one) draw(one);
    };
    const redrawPart = (part: Part) => {
        drawPart(part);
        draw(foot);
        count();
    };
    for (const part of actions.parts(kind, item)) {
        const one = slot('piece', () => {
            const isOpen = single || item.open === part;
            return [single ? h('div', { class: 'pt-list-header', text: writing(part) ? 'Writing…' : partTitle(part) }) : partRow(part, isOpen), ...(isOpen ? openPart(part) : [])];
        });
        one.box.classList.toggle('pt-create-piece--single', single);
        slots.set(part, one);
        list.append(one.box);
    }
    if (single) list.classList.remove('pt-list-group', 'pt-list-group--icon');

    /* -- Under the parts -- */
    const after = slot('after', () => {
        const empty = actions.empty(kind, item);
        const some = actions.parts(kind, item).length > empty.length;
        return [!single ? chips(
            tag({ label: whole ? 'Another entry' : 'Another opening', onClick: () => {
                if (whole) item.open = actions.addEntry(item);
                else actions.addOpening(item);
                actions.keep();
                redraw();
            } }),
            some && empty.length ? tag({ label: 'Fill in the rest', onClick: () => { if (!busy()) actions.write(kind, item, actions.empty(kind, item)); } }) : null,
        ) : null];
    });

    const lore = slot('lore', () => (kind === 'lore' ? loreChoices(item, whole, actions, () => {
        draw(lore);
        if (whole) draw(head);
        draw(foot);
    }) : []));

    const main = (): Part => (kind === 'character' ? 'who' : kind);
    const last = slot('last', () => {
        const { check, tryOut } = actions.options();
        if (kind === 'lore' || !(check || tryOut) || !item.texts[main()]?.trim()) return [];
        const marked = findings.get(item);
        const said = talks.get(item) ?? [];
        const reply = async (text: string) => {
            if (busy()) return;
            const talk = [...said, { you: true, text }];
            talks.set(item, talk);
            const answer = await actions.tryOut(kind, item, talk);
            // Not answered: what you said goes too, so it can be said again.
            talks.set(item, answer ? [...talk, { you: false, text: answer }] : said);
            draw(last);
        };
        const them = kind === 'persona' ? t('Somebody you meet') : item.name.trim() || t('The character');
        const you = kind === 'persona' ? item.name.trim() || t('You') : t('You');
        const row = (title: string, subtitle: string, icon: string, onClick: () => void) => listRow({ title, subtitle, icon, end: 'none', onClick });
        const open = trying.has(item);
        const talk = row('Try them out', 'Say something and see how they answer. Nothing is kept.', 'chat', () => {
            if (open) trying.delete(item);
            else trying.add(item);
            draw(last);
            if (!open) last.box.querySelector<HTMLElement>('.pt-create-change input')?.focus();
        });
        talk.setAttribute('aria-expanded', String(open));
        talk.append(svgIcon('chevron-down', 'pt-create-chevron'));
        return [
            section('Before you save',
                h('div', { class: 'pt-list-group pt-list-group--icon' }, [
                    check ? row(marked ? 'Check again' : 'Check it over', 'Finds what is missing or does not fit', 'eye', async () => {
                        if (busy()) return;
                        const found = await actions.check(kind, item);
                        if (found) findings.set(item, found);
                        draw(last);
                    }) : null,
                    ...(marked ?? []).map(one => h('div', { class: 'pt-list-row pt-list-row--none pt-create-finding' }, [
                        h('span', { class: 'pt-list-row-text' }, [h('span', { class: 'pt-list-row-title', text: partTitle(one.part) }), h('span', { class: 'pt-list-row-subtitle', dir: 'auto', raw: one.wrong })]),
                        button({ label: 'Fix it', disabled: busy(), onClick: () => {
                            findings.set(item, marked!.filter(other => other !== one));
                            item.open = one.part;
                            actions.keep();
                            actions.write(kind, item, [one.part], `${one.change} (${one.wrong})`);
                        } }),
                    ])),
                    tryOut ? talk : null,
                ]),
                marked && !marked.length && !busy() ? notice({ status: 'ok', text: 'Nothing left to fix.' }) : null),
            open && tryOut ? h('div', { class: 'pt-create-tools' }, [
                said.length ? h('div', { class: 'pt-create-talk' }, said.map(line => h('div', { class: `pt-create-said${line.you ? ' pt-create-said--you' : ''}` }, [h('span', { class: 'pt-create-by', dir: 'auto', raw: line.you ? you : them }), h('p', { dir: 'auto', raw: line.text })]))) : null,
                addField('Say something to them', text => void reply(text), { icon: 'send', label: 'Send', disabled: busy() }),
                said.length && !busy() ? chips(tag({ label: 'Clear', onClick: () => {
                    talks.delete(item);
                    draw(last);
                } })) : null,
            ]) : null,
        ];
    });

    const undo = slot('undo', () => {
        if (busy()) return [];
        return [item.of
            ? actions.changes(kind, item).length ? button({ label: 'Put it back as it was', kind: 'quiet', icon: 'undo', onClick: async () => {
                if (!await actions.confirm(t('Drop every change you have not saved?'))) return;
                actions.putBack(item);
                findings.delete(item);
                redraw();
            } }) : null
            : button({ label: 'Start over', kind: 'quiet', icon: 'undo', onClick: async () => {
                if (!await actions.confirm(t('Drop what is written and go back to your idea?'))) return;
                actions.startOver(kind, true);
                redraw();
            } })];
    });

    const foot: Slot = { box: bar(), fill: () => {
        if (running() && actions.run.doing) {
            const { doing, part, at, of, again } = actions.run;
            const label = again && part ? t('Reading {part} again…', { part: called(part) }) : doing === 'write' && part && of > 1 ? t('{part}, {at} of {of}', { part: called(part), at, of }) : t(DOING[doing]);
            return [h('p', { class: 'pt-create-state', role: 'status', raw: label }), button({ label: 'Stop', icon: 'stop', onClick: actions.stop })];
        }
        const keep = (asNew: boolean) => async (event: MouseEvent) => {
            // What it cannot be made without: a name, words that bring it up, somewhere to go.
            const missing = whole ? !actions.parts(kind, item).some(part => item.texts[part]?.trim()) ? 'Write an entry first.' : !item.book && !item.newBook.trim() ? 'Give the new lorebook a name.' : '' : !item.of && !item.name.trim() ? 'Give it a name first.' : kind === 'lore' && !item.of && !item.keys.length ? 'Add a word that brings it up.' : kind === 'lore' && !item.book && !item.newBook.trim() ? 'Give the new lorebook a name.' : '';
            if (missing) return void globalThis.toastr?.warning(t(missing));
            const pressed = event.currentTarget as HTMLButtonElement;
            setBusy(pressed, true);
            try {
                await actions.save(kind, item, asNew);
            } finally {
                setBusy(pressed, false);
            }
        };
        if (!item.of) return [button({ label: whole ? 'Save lorebook' : SAVE_LABELS[kind], kind: 'primary', disabled: busy(), onClick: keep(false) })];
        if (!actions.changes(kind, item).length) return [button({ label: 'Improve it', kind: 'primary', icon: 'sprout', disabled: busy(), onClick: improve })];
        return [kind === 'lore' ? null : button({ label: 'Save as a new one', disabled: busy(), onClick: keep(true) }), button({ label: 'Save changes', kind: 'primary', disabled: busy(), onClick: keep(false) })];
    } };

    const all = [head, goals, ...slots.values(), after, lore, last, undo, foot];
    for (const one of all) draw(one);
    count();
    return {
        nodes: [head.box, goals.box, h('div', { class: 'pt-create-body' }, [list, after.box]), lore.box, last.box, undo.box, foot.box],
        update: part => {
            if (part) return redrawPart(part);
            const focused = document.activeElement;
            for (const one of [head, goals, ...slots.values(), after, lore, last, undo, foot]) {
                // Words that are being typed stay; that piece draws itself as they are.
                const typing = one !== foot && focused?.matches('input, textarea') && one.box.contains(focused) && !(focused as HTMLInputElement).disabled;
                if (!typing || one === last) draw(one);
            }
            count();
        },
    };
}

/** The words that bring an entry up, and a line to add more. */
function keyChips(keys: string[], set: (keys: string[]) => void) {
    const add = addField('Add a word', value => {
        set([...keys, ...value.split(/[,，、]/).map(word => word.trim()).filter(word => word && !keys.includes(word))]);
        document.querySelector<HTMLElement>('.pt-create-add input')?.focus();
    });
    add.classList.add('pt-create-add');
    return [keys.length ? chips(...keys.map(key => tag({ rawLabel: key, onRemove: () => set(keys.filter(other => other !== key)) }))) : null, add];
}

/** An entry's own choices: what brings it up, and for a new one or a whole lorebook who it is for and where it goes. */
function loreChoices(item: Making, whole: boolean, actions: PartsActions, draw: () => void): Node[] {
    const set = (change: Partial<Making>) => {
        Object.assign(item, change);
        actions.keep();
        draw();
    };
    const keys = whole ? [] : [section('Comes up when someone says', ...keyChips(item.keys, words => set({ keys: words })))];
    if (item.of) return keys;
    const names = actions.whoNames(item.who);
    return [
        ...keys,
        section('Who can use it',
            segments({
                label: 'Who can use it',
                options: [{ value: 'all', label: 'Everyone' }, { value: 'only', label: 'Only some' }, { value: 'not', label: 'All but some' }],
                value: item.scope,
                onChange: value => set({ scope: value as Scope }),
            }),
            item.scope !== 'all' ? listGroup({ rows: [listRow({ title: item.scope === 'only' ? 'Only for' : 'Never for', icon: 'users', end: 'picker', value: names.length ? names.join(', ') : t('Choose characters'), onClick: () => actions.pickWho(item, draw) })] }) : null),
        listGroup({ rows: [listRow({ title: 'Lorebook', icon: 'book', end: 'picker', value: item.book || t('New lorebook'), onClick: () => actions.pickBook(item, draw) })] }),
        ...(item.book || whole ? [] : [formField({ label: 'Name of the new lorebook', control: textField({ value: item.newBook, onInput: value => {
            item.newBook = value;
            actions.keep();
        } }) })]),
    ];
}
