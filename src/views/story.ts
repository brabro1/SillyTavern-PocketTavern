// The Story page (DESIGN.md → Story): where you were (Recap), what you saved (Moments) and every path you tried (Map),
// for the open chat. Every action comes from the shell. Styles in styles/views/story.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button, iconButton, setBusy } from '../ui/button.ts';
import { emptyState } from '../ui/feedback.ts';
import { textField } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import type { PageSpec } from '../shell/page.ts';
import type { Pin } from '../features/message-pins.ts';
import type { Recap, StoryNumbers, StoryPath } from '../features/story.ts';

type Tab = 'recap' | 'memory' | 'moments' | 'map';

/** Moments shown under the recap; the rest are on their own tab. */
const LATEST = 3;

export type StoryActions = {
    /** The open chat's id, or '' when none is open. */
    chat: () => string;
    /** How many messages it has. */
    count: () => number;
    recap: () => Recap | null;
    /** The recap being written right now. */
    run: { busy: boolean; from: number; to: number; total: number };
    write: () => void;
    stop: () => void;
    save: (text: string, upTo: number) => void;
    moments: () => Pin[];
    /** Shows the message in the chat. */
    goTo: (mesId: number) => void;
    forget: (mesId: number) => void;
    map: () => Promise<StoryPath | null>;
    openPath: (file: string) => void;
    newPath: () => void;
    numbers: () => StoryNumbers | null;
    /** What people want on the page. */
    options: () => { memory: boolean; moments: boolean; map: boolean; numbers: boolean };
    /** Draws the Memory tab (src/views/memory.ts). */
    memoryTab: (chat: string, redraw: () => void) => Node[];
};

/** What the page is showing: kept while the same chat is open, so drawing it again never loses your place or your words. */
const view: { chat: string; tab: Tab; draft: string | null } = { chat: '', tab: 'recap', draft: null };

/** Someone is writing in the recap: the page is not drawn again under them. */
export const editingRecap = (chat: string) => view.draft !== null && view.chat === chat;

/** Opens on this tab the next time the page is drawn. */
export function showStoryTab(tab: Tab) {
    view.tab = tab;
}

export function storyPage(actions: StoryActions): PageSpec {
    const momentRow = (pin: Pin) => h('div', { class: 'pt-list-row pt-list-row--object' }, [
        h('button', { type: 'button', class: 'pt-list-row-main pt-focus', onclick: () => actions.goTo(pin.mesId) }, [
            svgIcon('bookmark', 'pt-list-row-icon'),
            h('span', { class: 'pt-list-row-text' }, [
                h('span', { class: 'pt-list-row-title pt-story-quote', dir: 'auto', raw: pin.preview || '…' }),
                h('span', { class: 'pt-list-row-subtitle', raw: t('{name}, message {n}', { name: pin.name || t('Message'), n: pin.mesId + 1 }) }),
            ]),
        ]),
        iconButton({ icon: 'x', label: 'Remove from Moments', onClick: () => actions.forget(pin.mesId) }),
    ]);

    const recapTab = (redraw: () => void): Node[] => {
        const recap = actions.recap();
        const total = actions.count();
        const { run } = actions;
        const header = h('div', { class: 'pt-list-header', text: 'The story so far' });
        const out: Node[] = [];

        if (view.draft !== null) {
            const area = textField({ value: view.draft, multiline: true, onInput: value => { view.draft = value; } });
            area.setAttribute('aria-label', t('The story so far'));
            area.classList.add('pt-story-edit');
            const close = () => {
                view.draft = null;
                redraw();
            };
            out.push(h('section', { class: 'pt-list-section' }, [header, area, h('div', { class: 'pt-story-actions' }, [
                button({ label: 'Save', kind: 'primary', onClick: () => {
                    actions.save(view.draft ?? '', recap?.upTo ?? total);
                    close();
                } }),
                button({ label: 'Cancel', onClick: close }),
            ])]));
        } else if (recap || run.busy) {
            const fresh = recap ? total - recap.upTo : 0;
            const state = run.busy
                ? t('Reading messages {from} to {to} of {total}…', { from: run.from, to: run.to, total: run.total })
                : recap!.summarize ? t('Written by SillyTavern\'s Summarize')
                : fresh > 1 ? t('{count} messages since then', { count: fresh })
                : fresh === 1 ? t('1 message since then') : t('Up to date');
            const write = button({ label: recap && fresh < 1 ? 'Write again' : 'Update', icon: 'refresh', onClick: actions.write });
            setBusy(write, run.busy);
            out.push(h('section', { class: 'pt-list-section' }, [
                header,
                ...(recap?.text ?? '').split(/\n+/).filter(part => part.trim()).map(part => h('p', { class: 'pt-story-text', dir: 'auto', raw: part.trim() })),
                h('p', { class: 'pt-story-state', role: 'status', raw: state }),
                h('div', { class: 'pt-story-actions' }, [
                    write,
                    run.busy
                        ? button({ label: 'Stop', icon: 'x', onClick: actions.stop })
                        : button({ label: 'Edit', icon: 'pencil', onClick: () => {
                            view.draft = recap?.text ?? '';
                            redraw();
                        } }),
                ]),
            ]));
        } else {
            out.push(h('section', { class: 'pt-list-section' }, [
                header,
                h('p', { class: 'pt-story-state pt-story-intro', text: 'Been away for a while? The AI reads this chat and tells you where you were. The recap stays with the chat, and only you read it.' }),
                h('div', { class: 'pt-story-actions' }, [
                    button({ label: 'Write the recap', kind: 'primary', icon: 'book-open', disabled: !total, onClick: actions.write }),
                ]),
            ]));
        }

        const latest = actions.options().moments ? [...actions.moments()].reverse().slice(0, LATEST) : [];
        if (latest.length) out.push(listGroup({ header: 'Latest moments', rows: latest.map(momentRow) }));

        const numbers = actions.options().numbers ? actions.numbers() : null;
        if (numbers) {
            const row = (title: string, value: string) => listRow({ title, end: 'value', value });
            out.push(listGroup({ header: 'In numbers', rows: [
                row('Words', numbers.words.toLocaleString()),
                row('Reading time', t('~{n} min', { n: numbers.minutes })),
                row('Your messages', numbers.yours.toLocaleString()),
                row('Character replies', numbers.theirs.toLocaleString()),
                row('Average reply length', t('{n} words', { n: numbers.reply })),
                row('Written by you', `${numbers.share}%`),
            ] }));
        }
        return out;
    };

    const momentsTab = (): Node[] => {
        const pins = actions.moments();
        if (!pins.length) return [emptyState({ icon: 'bookmark', text: 'No moments yet. Open a message\'s ⋯ and choose Save moment to keep it here.' })];
        return [listGroup({ rows: pins.map(momentRow) })];
    };

    /** The tree, one row a path: lines from the paths around it first, then its dot and its words. */
    const pathRows = (path: StoryPath, lines: { on: boolean; line: boolean }[], last: boolean, wayBelow: boolean): HTMLElement[] => {
        const cells = lines.map(({ line, on }) => h('span', { class: `pt-path-cell${line ? ' pt-path-cell--line' : ''}${on ? ' pt-path-cell--on' : ''}` }));
        if (path.from || lines.length) {
            // The turn from the parent's line into this one, and the parent's line going on below it.
            cells.push(h('span', { class: `pt-path-cell pt-path-cell--turn${path.onWay ? ' pt-path-cell--turn-on' : ''}${last ? '' : ' pt-path-cell--line'}${wayBelow ? ' pt-path-cell--on' : ''}` }));
        }
        const count = path.count === 1 ? t('1 message') : t('{count} messages', { count: path.count });
        const more = path.paths.length > 0;
        const row = h('button', {
            type: 'button',
            class: `pt-path pt-focus${path.here ? ' pt-path--here' : ''}${path.onWay ? ' pt-path--on' : ''}`,
            ...(path.here ? { 'aria-current': 'true' } : {}),
            onclick: () => actions.openPath(path.file),
        }, [
            ...cells,
            h('span', { class: `pt-path-dot${more ? ' pt-path-dot--more' : ''}${more && path.paths.some(child => child.onWay) ? ' pt-path-dot--way' : ''}` }),
            h('span', { class: 'pt-list-row-text' }, [
                h('span', { class: 'pt-list-row-title', dir: 'auto', raw: path.title }),
                h('span', { class: 'pt-list-row-subtitle', raw: path.from ? `${t('From message {n}', { n: path.from })} · ${count}` : count }),
            ]),
            path.here ? h('span', { class: 'pt-path-here', text: 'You are here' }) : svgIcon('chevron-right', 'pt-list-row-chevron'),
        ]);
        const under = path.from || lines.length ? [...lines, { line: !last, on: wayBelow }] : lines;
        return [row, ...path.paths.flatMap((child, i) => pathRows(child, under, i === path.paths.length - 1, path.paths.slice(i + 1).some(later => later.onWay)))];
    };

    const mapTab = (): Node[] => {
        const box = h('div', { class: 'pt-paths' });
        const note = h('p', { class: 'pt-story-state', text: 'Loading chats…' });
        const asked = view.chat;
        actions.map().then(map => {
            if (!box.isConnected || asked !== actions.chat() || !map) return;
            box.append(...pathRows(map, [], true, false));
            note.textContent = t(map.paths.length ? 'Every path is a chat of its own. Open one to go on from there; the others stay as they are.' : 'One path so far. A new one copies the chat up to here, so you can try something else and come back.');
        }).catch(() => {
            note.textContent = t('Could not load the chats.');
        });
        return [h('section', { class: 'pt-list-section' }, [box, note, h('div', { class: 'pt-story-actions' }, [
            button({ label: 'New path from here', icon: 'git-branch', disabled: !actions.count(), onClick: actions.newPath }),
        ])])];
    };

    return {
        title: 'Story',
        icon: 'book-open',
        render: body => {
            const chat = actions.chat();
            if (chat !== view.chat) Object.assign(view, { chat, draft: null });
            if (!chat) {
                body.append(emptyState({ icon: 'book-open', text: 'Open a chat to see its story.' }));
                return;
            }
            const part = h('div', { class: 'pt-story-part' });
            const draw = () => part.replaceChildren(...(view.tab === 'recap' ? recapTab(draw) : view.tab === 'memory' ? actions.memoryTab(chat, draw) : view.tab === 'moments' ? momentsTab() : mapTab()));
            const { memory, moments, map } = actions.options();
            const options = [{ value: 'recap', label: 'Recap' }, ...(memory ? [{ value: 'memory', label: 'Memory' }] : []), ...(moments ? [{ value: 'moments', label: 'Moments' }] : []), ...(map ? [{ value: 'map', label: 'Map' }] : [])];
            if (!options.some(option => option.value === view.tab)) view.tab = 'recap';
            const tabs = options.length < 2 ? '' : segments({
                label: 'Story',
                options,
                value: view.tab,
                onChange: value => {
                    view.tab = value as Tab;
                    draw();
                },
            });
            draw();
            body.append(tabs, part);
        },
    };
}
