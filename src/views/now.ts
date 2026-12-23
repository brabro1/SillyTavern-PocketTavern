// Right now (DESIGN.md → Playing along): the strip at the top of the chat, and its sheet, where every line can be put right.
// Styles in styles/views/play.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { CHAT, CHAT_SHELL } from '../st/selectors.ts';
import { button, setBusy } from '../ui/button.ts';
import { formField, textField } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import type { Scene } from '../features/look-prompts.ts';

let strip: HTMLButtonElement | null = null;

const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** The two lines of the strip. */
export function nowLines(scene: Scene, people: boolean): [string, string] {
    const first = [scene.where, scene.when].filter(Boolean).map(capital).join(' · ');
    const second = people ? [scene.people.map(person => person.name).join(', '), scene.you ? t('you are {how}', { how: scene.you }) : ''].filter(Boolean).join(' · ') : '';
    return first ? [first, second] : [second, ''];
}

/** Shows the strip with these lines, or takes it away. The chat keeps its place. */
export function showNow(lines: [string, string] | null, onOpen: () => void) {
    if (!lines?.[0] && !strip) return;
    const root = document.documentElement;
    const chat = document.querySelector(CHAT);
    const [first, second] = lines ?? ['', ''];
    const [before, read] = [chat?.scrollHeight ?? 0, chat?.scrollTop ?? 0];
    if (!first) {
        strip?.remove();
        strip = null;
    } else {
        if (!strip?.isConnected) {
            strip = h('button', { type: 'button', id: 'pt-now', class: 'pt-now pt-focus', onclick: safe('Right now', onOpen) });
            document.querySelector(CHAT_SHELL)?.append(strip);
        }
        strip.setAttribute('aria-label', `${t('Right now')}: ${first}. ${second}`);
        strip.replaceChildren(svgIcon('map-pin', 'pt-now-icon'), h('span', { class: 'pt-now-text' }, [
            h('span', { class: 'pt-now-first', dir: 'auto', raw: first }),
            second ? h('span', { class: 'pt-now-second', dir: 'auto', raw: second }) : null,
        ]));
    }
    root.classList.toggle('pt-now-on', !!first);
    root.classList.toggle('pt-now-two', !!second);
    if (chat && read > 0) chat.scrollTop = read + chat.scrollHeight - before;
}

export type NowActions = {
    scene: () => (Scene & { at: number }) | null;
    /** The player's name, and the others in the chat. */
    you: string;
    others: string[];
    /** The look running now, for this. */
    busy: () => boolean;
    look: () => void;
    stop: () => void;
    save: (scene: Scene) => void;
    clear: () => void;
    /** Messages since it was written, and whether the AI is still told. */
    age: () => { messages: number; fresh: boolean; told: boolean };
    shows: () => { people: boolean; carry: boolean; between: boolean };
    when: () => string;
    pickWhen: () => void;
};

/** What the sheet holds. */
export function nowSheet(body: HTMLElement, actions: NowActions) {
    const scene = actions.scene();
    const busy = actions.busy();
    const shows = actions.shows();
    const again = button({ label: scene ? 'Look again' : 'Look at the chat', kind: 'primary', icon: 'map-pin', onClick: actions.look });
    setBusy(again, busy);
    const buttons = h('div', { class: 'pt-story-actions' }, [
        again,
        busy ? button({ label: 'Stop', icon: 'x', onClick: actions.stop }) : null,
        !busy && scene ? button({ label: 'Clear', onClick: actions.clear }) : null,
    ].filter(Boolean) as HTMLElement[]);
    const when = listGroup({ rows: [listRow({ title: 'When the AI reads along', subtitle: 'Each time is one more request to your AI.', end: 'picker', value: actions.when(), onClick: actions.pickWhen })] });
    if (!scene) {
        body.append(h('div', { class: 'pt-now-sheet' }, [
            h('p', { class: 'pt-story-state', raw: busy ? t('Reading the last messages…') : t('Where everyone is, what time it is, who wears or carries what. It shows at the top of the chat, and every reply is reminded of it.') }),
            buttons,
            when,
        ]));
        return;
    }
    const change = (patch: Partial<Scene>) => actions.save({ ...actions.scene()!, ...patch });
    const field = (label: string, value: string, onChange: (value: string) => void, raw = false) => {
        const wrap = formField({ label: raw ? '' : label, control: textField({ value, onChange: text => onChange(text.trim()) }) });
        const name = wrap.querySelector('.pt-form-label');
        // A character's name is shown as it is.
        if (raw && name) name.textContent = label;
        return wrap;
    };
    const { messages, fresh, told } = actions.age();
    const state = busy ? t('Reading the last messages…') : [
        messages === 0 ? t('Up to date') : messages === 1 ? t('1 message ago') : t('{count} messages ago', { count: messages }),
        told && !fresh ? t('The AI is no longer told. Look again to go on.') : '',
    ].filter(Boolean).join('. ');
    // Whoever is in the chat can be written about, too.
    const people = [...scene.people, ...actions.others.filter(name => !scene.people.some(person => person.name.includes(name) || name.includes(person.name))).map(name => ({ name, doing: '' }))];
    body.append(h('div', { class: 'pt-now-sheet' }, [
        h('p', { class: 'pt-story-state', role: 'status', raw: state }),
        buttons,
        field('Where', scene.where, where => change({ where })),
        field('When', scene.when, when => change({ when })),
        ...(shows.people ? [
            ...people.map(person => field(person.name, person.doing, doing => {
                const now = actions.scene()!.people;
                change({ people: now.some(other => other.name === person.name) ? now.map(other => (other.name === person.name ? { ...other, doing } : other)) : [...now, { name: person.name, doing }] });
            }, true)),
            field('You are', scene.you, you => change({ you })),
        ] : []),
        ...(shows.carry ? [field('You carry', scene.carry, carry => change({ carry }))] : []),
        ...(shows.between ? [field('Between you', scene.between, between => change({ between }))] : []),
        when,
    ]));
}
