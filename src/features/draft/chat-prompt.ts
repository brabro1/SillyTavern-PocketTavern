// The Draft helper's Chat Completion prompt (DESIGN.md → The chat → Message box → Draft helper → Big presets): the
// prompt SillyTavern assembled for Impersonate, with the preset fitted to a draft (src/features/draft/preset-filter.ts),
// the impersonation prompt and trailing prefills sorted out, and the note added as the last user turn.
import { draftContext as ctx, groupMembers, storyMessages } from './engine.ts';
import { filterPresetText } from './preset-filter.ts';
import type { DraftSettings, Roles } from './engine.ts';

/** One message of a Chat Completion prompt; `content` may be parts (pictures) instead of text. */
export type PromptMessage = { role: string; content: unknown; [key: string]: unknown };

/**
 * Takes the preset's impersonation prompt ("write as {{user}}, never as {{char}}") out of an assembled prompt and
 * returns it (or '' when it is not there).
 */
function stripImpersonationPrompt(messages: PromptMessage[]) {
    const c = ctx();
    const needle = String(c.substituteParams(String(c.chatCompletionSettings?.impersonation_prompt || ''))).trim();
    if (!needle) return '';
    let found = '';
    for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i];
        if (typeof m?.content !== 'string' || !m.content.includes(needle)) continue;
        found = needle;
        m.content = m.content.split(needle).join('').trim();
        if (!m.content) messages.splice(i, 1);
    }
    return found;
}

/** Text that SillyTavern puts inside the chat for this prompt (Author's Note, lorebook entries at a depth). */
function inChatInserts() {
    const prompts = ctx().extensionPrompts || {};
    return Object.values(prompts)
        .filter(p => p && Number(p.position) === 1 && typeof p.value === 'string' && p.value.trim())
        .map(p => (p.value as string).trim().slice(0, 200));
}

/** True for a message that holds lorebook or Author's Note text (kept whatever its size). */
const holdsStoryText = (content: string, inserts: string[]) => inserts.some(part => content.includes(part));

const contentOf = (message: PromptMessage | undefined) => (typeof message?.content === 'string' ? message.content : JSON.stringify(message?.content ?? ''));

/**
 * Where the chat history is in the prompt: from the first prompt message that holds one of the chat's messages to
 * just after the last one holding one of its last messages. Presets put their rules after it as system messages,
 * but many as user or assistant messages too. Without a match (macros or regex scripts changed the text), the
 * system messages at the very end count as "after the chat", and nothing as the chat.
 */
function chatRegion(messages: PromptMessage[]) {
    const all = storyMessages();
    const snippet = (m: StMessage) => String(m.mes).trim().slice(0, 80);
    const recent = all.slice(-3).map(snippet).filter(part => part.length >= 12);
    let end = -1;
    for (let i = messages.length - 1; i >= 0 && end < 0; i--) {
        if (recent.some(part => contentOf(messages[i]).includes(part))) end = i + 1;
    }
    if (end < 0) {
        end = messages.length;
        while (end > 0 && messages[end - 1]?.role === 'system') end--;
        return { start: end, end, recent };
    }
    const older = all.slice(-200).map(snippet).filter(part => part.length >= 12);
    let start = end - 1;
    for (let i = 0; i < end; i++) {
        const content = contentOf(messages[i]);
        if (older.some(part => content.includes(part))) {
            start = i;
            break;
        }
    }
    return { start, end, recent };
}

/** The story's own texts in this prompt (cards, persona, Author's Note, lorebook inserts): the filter never touches them. */
function storyTexts() {
    const c = ctx();
    const members = groupMembers();
    const ch = c.characterId !== undefined ? c.characters?.[c.characterId as number] : null;
    const cards = members.length ? members : ch ? [ch] : [];
    const texts = [
        ...cards.flatMap(x => [x.description, x.personality, x.scenario, x.mes_example, x.first_mes]),
        c.powerUserSettings?.persona_description,
        c.chatMetadata?.note_prompt,
        ...Object.values(c.extensionPrompts || {}).map(p => p?.value),
    ].filter(x => typeof x === 'string' && x.trim()) as string[];
    return texts.map(x => {
        try {
            return c.substituteParams(x);
        } catch {
            return x;
        }
    });
}

/**
 * Makes the preset fit a draft (src/features/draft/preset-filter.ts). With "Skip the preset's end-of-reply extras"
 * every preset message loses its extras and the rules that conflict with the person being written; the rest (prose,
 * voice, jailbreak, content rules) stays. "Preset rules after the chat": `smart` filters the messages after the chat
 * the same way even with that switch off, `drop` leaves them all out, `keep` leaves them as they are. The chat, and any
 * message holding lorebook or Author's Note text, are never changed.
 * @returns what was taken out, for the log
 */
function fitPreset(messages: PromptMessage[], r: Roles, s: DraftSettings): { removed: number; dropped: number } {
    const out = { removed: 0, dropped: 0 };
    const { start, end, recent } = chatRegion(messages);
    const inserts = [...inChatInserts(), ...recent];
    const story = storyTexts();
    const freeUser = r.mode !== 'char';
    for (let i = messages.length - 1; i >= 0; i--) {
        if (i >= start && i < end) continue; // the chat itself
        const after = i >= end;
        const message = messages[i];
        if (typeof message?.content !== 'string' || holdsStoryText(message.content, inserts)) continue;
        // Before the chat, only the preset's system prompts: example dialogue stays as written.
        if (!after && message.role !== 'system') continue;
        if (after && s.afterChat === 'drop') {
            messages.splice(i, 1);
            out.dropped++;
            continue;
        }
        if (!s.presetGuard && !(after && s.afterChat === 'smart')) continue;
        const fitted = filterPresetText(message.content, { user: r.user, freeUser, story });
        if (!fitted.removed) continue;
        out.removed += fitted.removed;
        if (/[\p{L}\p{N}]/u.test(fitted.text)) message.content = fitted.text;
        else {
            messages.splice(i, 1);
            out.dropped++;
        }
    }
    return out;
}

/**
 * Prepares a Chat Completion prompt array for the Draft helper across presets and strict-alternation models
 * (Claude, Gemini, DeepSeek-R1, Mistral, Gemma, Qwen, Llama, OpenAI):
 * 1. The preset's impersonation prompt ("write as {{user}}") moves into the note when writing as you (the preset's own
 *    way of writing your turn); writing as the character or the narrator, it goes.
 * 2. The preset is fitted to the draft (fitPreset).
 * 3. With the guard on, a trailing synthetic assistant prefill (such as "<think>" or "{{char}}:") that is not the
 *    character's last message goes, so it cannot hijack the speaker or trap the note.
 * 4. The note is merged into a trailing user message instead of making two user turns in a row (HTTP 400 on
 *    Mistral, Gemma, DeepSeek Reasoner and strict proxies).
 */
export function prepareChatPrompt(messages: PromptMessage[], note: string, r: Roles, s: DraftSettings) {
    // Writing as you, the preset's own way of writing your turn stays, as the start of the note (one user turn, not
    // two in a row). Writing as the character or the narrator, it would contradict the note.
    const impersonation = stripImpersonationPrompt(messages);
    if (impersonation && r.mode === 'user') note = `${impersonation}\n\n${note}`;
    const fitted = fitPreset(messages, r, s);
    if (s.presetGuard) {
        const lastBot = storyMessages().filter(m => !m.is_user).pop();
        const lastBotText = String(lastBot?.mes || '').trim();
        while (messages.length && messages[messages.length - 1]?.role === 'assistant') {
            const tail = String(messages[messages.length - 1]?.content || '').trim();
            // Keep genuine chat history messages; strip synthetic trailing prefills (short starters, <think>, char:).
            if (lastBotText && tail && (lastBotText.includes(tail.slice(0, 80)) || tail.includes(lastBotText.slice(0, 80)))) break;
            messages.pop();
        }
    }
    const last = messages[messages.length - 1];
    // SillyTavern's "send if empty" stand-in ("...") is no message of the player's: the note takes its place.
    const filler = String(ctx().chatCompletionSettings?.send_if_empty || '').trim();
    if (last?.role === 'user' && typeof last.content === 'string') {
        last.content = last.content.trim() && last.content.trim() !== filler ? `${last.content.trimEnd()}\n\n${note}` : note;
    } else {
        messages.push({ role: 'user', content: note });
    }
    return fitted;
}
