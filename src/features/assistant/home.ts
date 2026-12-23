// The assistant without a topic (DESIGN.md → The assistant → Home): it knows what people have by name, starts something new,
// opens one they have to go on there, and helps with the app itself (app.ts).
import { forAi } from '../create-prompts.ts';
import { clean } from '../lore/order.ts';
import { weigh } from '../story-text.ts';
import { MAKE, MARKS, OPEN, TALK } from './answer.ts';
import { appTold, lookUp, setChange, unsetChange } from './app.ts';
import { latest } from './ask-book.ts';
import type { App } from './app.ts';
import type { Kind } from '../create.ts';
import type { Block } from './answer.ts';
import type { Change, Handler } from './topic.ts';

export type Has = Record<Kind, { id: string; name: string }[]>;

const TOLD = `You help someone with roleplay in SillyTavern: with its characters, with personas (who the player is) and with lorebooks (facts about a world the AI gets when their keywords are said). You can answer questions about writing them, start new ones, and open the ones they have.
Answer briefly, in the language you are spoken to. When an idea is thin, add to it what makes people want to know more; ask only when you cannot go on without an answer.`;

/** One they have, by its name, to go on there. */
export function openOne(all: Has, block: Block): Change {
    const change: Change = { op: 'open', name: block.title!, kind: block.kind, set: {}, state: 'open' };
    const found = all[block.kind!].find(one => clean(one.name) === clean(block.title!));
    return found ? { ...change, name: found.name, target: found.id } : { ...change, why: 'There is none with this name.' };
}

export const homeTopic = (has: () => Has, app: () => App | null): Handler => ({
    session: asked => {
        const all = has();
        const knows = app();
        const told = forAi([TOLD, asked.talk ? TALK : `${MAKE}\n\n${OPEN}`, appTold(knows, asked.talk), MARKS, asked.mind].filter(Boolean).join('\n\n'));
        let room = asked.room - weigh(told) - weigh(asked.words) - weigh(asked.card) - 200;
        const before = latest(asked.said.map(turn => `${turn.you ? 'Them' : 'You'}: ${turn.text}`), room * 0.4);
        const story = latest(asked.chat, room * 0.3);
        for (const line of [...before, ...story]) room -= weigh(line) + 2;
        // Only names: what is in them is read when one is opened.
        const list = (title: string, kind: Kind) => {
            const names = all[kind].map(one => one.name);
            const shown: string[] = [];
            let most = room / 3;
            for (const name of names) {
                most -= weigh(name) + 1;
                if (most < 0) break;
                shown.push(name);
            }
            return `${title}: ${shown.join('; ') || 'none'}${shown.length < names.length ? `; and ${names.length - shown.length} more` : ''}`;
        };
        const looked = knows && lookUp(knows, room * 0.6);
        const prompt = (last: boolean) => [
            [list('Characters', 'character'), list('Personas', 'persona'), list('Lorebooks', 'lore')].join('\n'),
            asked.card ? `<character>\nThe one in the open chat:\n${asked.card}\n</character>` : '',
            story.length ? `<chat>\nThe latest messages of the story:\n${story.join('\n')}\n</chat>` : '',
            before.length ? `What was said before:\n${before.join('\n\n')}` : '',
            looked?.lines.length ? `<app>\nWhat you looked up:\n${looked.lines.join('\n')}\n</app>` : '',
            `They say now:\n${asked.words}`,
            last && looked?.count() ? 'Answer now, with what you have.' : '',
        ].filter(Boolean).join('\n\n');
        return {
            macros: '',
            question: last => ({ systemPrompt: told, prompt: forAi(prompt(last)) }),
            more: async got => (looked && got.finds.length && await looked.find(got.finds) ? looked.count() : 0),
            change: block => {
                if (block.op === 'set' || block.op === 'show') return looked && looked.change(block);
                return block.op === 'open' ? openOne(all, block) : null;
            },
        };
    },
    take: async change => (change.op === 'set' ? setChange(app(), change) : ''),
    back: async change => (change.op === 'set' ? unsetChange(app(), change) : ''),
});
