// The assistant on the AI's pages (DESIGN.md → The assistant → On the AI's pages): what is connected, and the settings of the page
// it was opened from, so it can say what they do and which one to change. Never a key or an address.
import { forAi } from '../create-prompts.ts';
import { weigh } from '../story-text.ts';
import { MARKS, TALK } from './answer.ts';
import { appTold, lookUp, setChange, unsetChange } from './app.ts';
import { latest } from './ask-book.ts';
import type { App } from './app.ts';
import type { Handler } from './topic.ts';

const TOLD = `You help someone with the AI that plays their roleplay in SillyTavern: how it is connected, which model and preset, how it chooses its words, and how the prompt is put together. They are not an expert. Say what a setting does by what they would notice in the replies, in plain words, without terms you do not explain.
When the replies are not right, find the likely cause in what you see before you propose anything, and change one or two settings at most, by a step they would notice and not to an extreme. Say when nothing looks wrong, and when the cause is more likely the character, the chat or the model itself than a setting.
A changed setting of the preset holds until another preset is chosen; Save on the Presets page keeps it. You never see keys or addresses and must not ask for them.
Answer briefly, in the language you are spoken to.`;

/** `page` is where it was opened: its drawer and its title, when it is one of the AI's. */
export const repliesTopic = (app: () => App | null, setup: () => string, page: () => { id: string; title: string }): Handler => ({
    session: async asked => {
        const knows = app();
        const systemPrompt = forAi([TOLD, asked.talk ? TALK : '', appTold(knows, asked.talk), MARKS, asked.mind].filter(Boolean).join('\n\n'));
        const how = setup();
        const { id, title } = page();
        let room = asked.room - weigh(systemPrompt) - weigh(asked.words) - weigh(how) - 200;
        const before = latest(asked.said.map(turn => `${turn.you ? 'Them' : 'You'}: ${turn.text}`), room * 0.2);
        const story = latest(asked.chat, room * 0.25);
        for (const line of [...before, ...story]) room -= weigh(line) + 2;
        const looked = knows && lookUp(knows, room);
        const shown = looked ? await looked.page(id, room * 0.6) : [];
        const prompt = (last: boolean) => [
            `<setup>\n${how}\n</setup>`,
            shown.length ? `<page name="${title}">\nThe page they came from, with its settings as they are now:\n${shown.join('\n')}\n</page>` : '',
            story.length ? `<chat>\nThe latest messages of the open chat:\n${story.join('\n')}\n</chat>` : '',
            before.length ? `What was said before:\n${before.join('\n\n')}` : '',
            looked?.lines.length ? `<app>\nWhat you looked up:\n${looked.lines.join('\n')}\n</app>` : '',
            `They say now:\n${asked.words}`,
            last && looked?.count() ? 'Answer now, with what you have.' : '',
        ].filter(Boolean).join('\n\n');
        return {
            macros: '',
            question: last => ({ systemPrompt, prompt: forAi(prompt(last)) }),
            more: async got => (looked && got.finds.length && await looked.find(got.finds) ? looked.count() : 0),
            change: block => (looked && (block.op === 'set' || block.op === 'show') ? looked.change(block) : null),
        };
    },
    take: async change => (change.op === 'set' ? setChange(app(), change) : ''),
    back: async change => (change.op === 'set' ? unsetChange(app(), change) : ''),
});
