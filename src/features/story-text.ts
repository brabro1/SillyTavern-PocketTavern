// Reading a chat for the AI (the recap, Memory, Right now, texts): a message as one plain line, about how many tokens a text
// takes, and how much of a chat one request can hold.
type Limits = Pick<SillyTavernContext, 'mainApi' | 'maxContext' | 'chatCompletionSettings'>;

/** A message's words without its markup. */
export const plainWords = (message: StMessage) => String(message.mes ?? '').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();

export function plainLine(message: StMessage) {
    const words = plainWords(message);
    return words ? `${message.name}: ${words}` : '';
}

/** About how many tokens a text is: other scripts take more of them per letter than English does. */
export function weigh(text: string) {
    let other = 0;
    for (const letter of text) if (letter.charCodeAt(0) > 0x2ff) other++;
    return other + (text.length - other) / 3.6;
}

/** How much of the chat one request can hold, when the answer needs `answer` tokens. */
export function roomFor(context: Limits, answer: number) {
    const limit = context.mainApi === 'openai' ? Number(context.chatCompletionSettings?.openai_max_context) : Number(context.maxContext);
    return Math.min(16000, Math.max(1200, ((limit || 4096) - answer - 500) * 0.75));
}
