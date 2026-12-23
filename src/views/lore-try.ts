// Try it (DESIGN.md → Lorebooks → Try it): which entries of a lorebook the open chat, or a text you write, brings in, and why.
// No AI is asked.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { textField } from '../ui/field.ts';
import { fold } from '../ui/fold.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { segments } from '../ui/segments.ts';
import { tryText } from '../features/lore/match.ts';
import { nameOf, tokensOf } from '../features/lore/order.ts';
import type { LoreEntry } from '../features/lore/book.ts';
import type { Fired, Quiet } from '../features/lore/match.ts';
import type { PageSpec } from '../shell/page.ts';

const tried = { from: 'text', text: '' };

const WHY: Record<Quiet['why'], string> = {
    off: 'It is off',
    nokeys: 'It has no keywords',
    nomatch: 'None of its keywords was found',
    second: 'Its second keywords do not fit',
    meaning: 'Only by meaning, which shows in a real reply',
    later: 'Only other entries bring it in',
};

function because({ entry, keys, by }: Fired) {
    const why = entry.constant ? t('Always used') : by ? t('{keys}, in the entry {name}', { keys: keys.join(', '), name: nameOf(by) }) : keys.join(', ');
    const maybe = [
        entry.useProbability !== false && entry.probability < 100 ? t('{count}% of the time', { count: entry.probability }) : '',
        entry.group ? t('if it wins in {name}', { name: entry.group }) : '',
        entry.delay ? t('from message {count} on', { count: entry.delay }) : '',
    ].filter(Boolean);
    return [why, ...maybe].join(' · ');
}

export function loreTryPage(actions: { all: () => LoreEntry[]; ready: () => boolean; messages: () => string[]; openEntry: (uid: number) => void }): PageSpec {
    const page: PageSpec = {
        title: 'Try it',
        long: 'Which entries a text brings in',
        icon: 'flask',
        render: body => {
            if (!actions.ready()) return;
            const messages = actions.messages();
            const from = messages.length ? tried.from : 'text';
            const result = h('div', { class: 'pt-lore-tab', 'aria-live': 'polite' });
            const show = () => {
                const read = from === 'chat' ? messages : [tried.text];
                if (from === 'text' && !tried.text.trim()) {
                    result.replaceChildren(h('p', { class: 'pt-choice-note', text: 'Write something above, as you or a character would say it.' }));
                    return;
                }
                const { fired, quiet } = tryText(actions.all(), read);
                const row = (entry: LoreEntry, note: string, icon: string) => listRow({ rawTitle: nameOf(entry) || t('No name'), rawSubtitle: note, icon, onClick: () => actions.openEntry(entry.uid) });
                const tokens = fired.reduce((sum, { entry }) => sum + tokensOf(entry.content), 0);
                result.replaceChildren(
                    fired.length
                        ? listGroup({ header: t('{count} used, about {tokens} tokens', { count: fired.length, tokens }), rows: fired.map(item => row(item.entry, because(item), item.by ? 'link' : item.entry.constant ? 'pin' : 'key')) })
                        : h('p', { class: 'pt-choice-note', text: 'It brings in nothing.' }),
                    ...(quiet.length ? [fold({ label: t('{count} not used', { count: quiet.length }), content: [listGroup({ rows: quiet.map(({ entry, why }) => row(entry, t(WHY[why]), 'minus')) })] })] : []),
                );
            };
            if (messages.length) {
                body.append(segments({ label: t('What to try'), value: from, options: [{ value: 'text', label: 'A text' }, { value: 'chat', label: 'The open chat' }], onChange: value => {
                    tried.from = value;
                    body.replaceChildren();
                    page.render(body);
                } }));
            }
            if (from === 'text') {
                const field = textField({ value: tried.text, multiline: true, placeholder: 'We walk to the old mill.', onInput: value => {
                    tried.text = value;
                    show();
                } });
                field.setAttribute('aria-label', t('A text to try'));
                body.append(field);
            }
            show();
            body.append(result, h('p', { class: 'pt-choice-note', text: 'This follows the keywords and your Activation settings. Your AI is not asked.' }));
        },
    };
    return page;
}
