// What happens next (DESIGN.md → Playing along): the sheet with ideas for what you do and what the story does. Every action comes
// from the shell. Styles in styles/views/play.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { button, setBusy } from '../ui/button.ts';
import { textField } from '../ui/field.ts';
import { segments } from '../ui/segments.ts';
import { tag } from '../ui/tag.ts';
import type { Idea, Ideas } from '../features/play-prompts.ts';

type Side = 'you' | 'story';
/** What the sheet shows: kept while it is drawn again, and the side for the next time. */
const view: { side: Side; wish: string } = { side: 'you', wish: '' };

export type NextActions = {
    ideas: () => Ideas | null;
    busy: () => '' | 'ideas' | 'words';
    count: number;
    think: () => void;
    stop: () => void;
    /** What you do: the words for the message box. */
    choose: (idea: Idea) => void;
    /** What the story does, with the next reply. */
    push: (wish: string) => void;
    /** Your own idea of what you do, put in words. */
    write: (wish: string) => void;
    pushes: { label: string; wish: string }[];
    redraw: () => void;
};

export function nextSheet(body: HTMLElement, actions: NextActions) {
    const { side } = view;
    const busy = actions.busy();
    const ideas = actions.ideas()?.[side] ?? [];
    const row = (idea: Idea) => h('button', { type: 'button', class: 'pt-list-row pt-idea pt-focus', disabled: !!busy, onclick: () => (side === 'you' ? actions.choose(idea) : actions.push(`${idea.title}: ${idea.what}`)) }, [
        h('span', { class: 'pt-list-row-text' }, [
            h('span', { class: 'pt-list-row-title', dir: 'auto', raw: idea.title }),
            idea.what ? h('span', { class: 'pt-memory-text pt-idea-what', dir: 'auto', raw: idea.what }) : null,
        ]),
    ]);
    const waiting = () => h('div', { class: 'pt-idea pt-idea--waiting', 'aria-hidden': 'true' }, [h('span'), h('span')]);
    const go = () => {
        const wish = view.wish.trim();
        if (!wish || busy) return;
        if (side === 'you') return actions.write(wish);
        view.wish = '';
        actions.push(wish);
    };
    const field = textField({ value: view.wish, placeholder: side === 'you' ? 'Say what you want to do…' : 'Say what should happen…', onInput: value => { view.wish = value; }, onEnter: go });
    field.setAttribute('aria-label', t(side === 'you' ? 'Say what you want to do…' : 'Say what should happen…'));
    const send = button({ label: side === 'you' ? 'Write it' : 'Go', kind: 'primary', onClick: go });
    setBusy(send, busy === 'words');
    const more = button({ label: ideas.length ? 'Other ideas' : 'Give me ideas', icon: 'refresh', kind: ideas.length ? 'secondary' : 'primary', onClick: actions.think });
    body.append(h('div', { class: 'pt-next' }, [
        segments({
            label: 'Who does something',
            options: [{ value: 'you', label: 'I do' }, { value: 'story', label: 'The story does' }],
            value: side,
            onChange: value => {
                view.side = value as Side;
                actions.redraw();
            },
        }),
        busy === 'ideas' ? h('div', { class: 'pt-list-group', role: 'status', 'aria-label': 'Thinking of ideas…' }, Array.from({ length: actions.count }, waiting))
            : ideas.length ? h('div', { class: 'pt-list-group' }, ideas.map(row))
            : h('p', { class: 'pt-story-state', text: side === 'you' ? 'Ideas for what you could do or say, made from this story. What you choose goes in the message box, for you to change.' : 'Ideas for what could happen to you. What you choose happens in the next reply.' }),
        h('div', { class: 'pt-story-actions' }, [busy === 'ideas' ? button({ label: 'Stop', icon: 'x', onClick: actions.stop }) : more]),
        side === 'story' ? h('div', { class: 'pt-next-pushes', role: 'group', 'aria-label': 'Or push the story' }, [
            h('div', { class: 'pt-list-header', text: 'Or push the story' }),
            h('div', { class: 'pt-next-chips' }, actions.pushes.map(push => tag({ label: push.label, onClick: () => actions.push(push.wish) }))),
        ]) : null,
        h('div', { class: 'pt-next-wish' }, [field, send]),
    ]));
}

/** The words of your own idea arrived: the field is empty again. */
export function wishDone() {
    view.wish = '';
}
