// The second look at what the AI wrote in Create (DESIGN.md → The assistant → Making something): what can be found without asking anybody.
// Each fault is an instruction for the rewrite that follows. The checks of wording know English; the rest any language.
import type { Base } from './create-options.ts';

export type Look = {
    base: Base;
    /** The words and phrases to avoid; `*` stands for a few words. */
    avoid: string[];
    /** About how many words were asked for. */
    words: number;
    /** How many headings its layout has, or 0. */
    headings: number;
    /** Never a fault, though it is on the list: its own name. */
    name: string;
    /** [USER] is told as "you". */
    second: boolean;
};

/** How long a text is in words; writing without spaces counts about two letters for one. */
export function lengthOf(text: string) {
    const letters = text.match(/[\u3040-\u30ff\u3400-\u9fff]/g)?.length ?? 0;
    return Math.round(letters / 1.8) + (text.replace(/[\u3040-\u30ff\u3400-\u9fff]/g, ' ').match(/[\p{L}\p{N}][^\s]*/gu)?.length ?? 0);
}

const pattern = (phrase: string) => new RegExp(`(?:^|[^\\p{L}])(${phrase.trim().split('*').map(piece => piece.replace(/[.?+^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]")).join('[^.!?\\n]{0,24}?')})(?=[^\\p{L}]|$)`, 'iu');

/** The avoided words that are in the text, as they stand there. */
export function wornIn(text: string, avoid: string[], name = '') {
    const own = name.toLowerCase();
    return avoid.filter(phrase => phrase.replace(/[*\s]/g, '') && !(own && own.includes(phrase.toLowerCase())))
        .map(phrase => pattern(phrase).exec(text)?.[1]).filter(found => found !== undefined);
}

const DOES = 'feels?|thinks?|says?|asks?|replies|reply|answers?|nods?|smiles?|smirks?|laughs?|blush(?:es)?|gasps?|sighs?|steps?|walks?|turns?|reach(?:es)?|realizes?|realises?|remembers?|wonders?|decides?|want(?:s|ed)?|know(?:s)?|can(?:not|\'t|’t)? (?:help|feel|see|hear)|find (?:yourself|themselves)|finds? (?:yourself|themselves)';
const QUIET = /["“”«»][^"“”«»]*["“”«»]/g;

/** What is wrong with a text, as instructions; empty when nothing is. `text` has [CHAR] and [USER] in it. */
export function faultsOf(text: string, { base, avoid, words, headings, name, second }: Look): string[] {
    const faults: string[] = [];
    const opening = base === 'first' || base === 'opening';
    const length = lengthOf(text);
    const worn = wornIn(text, avoid, name).slice(0, 8);
    if (worn.length) faults.push(`These are worn-out: ${worn.map(piece => `"${piece}"`).join(', ')}. Put something exact in the place of each, or cut it.`);
    if ((text.match(/\bnot (?:just |only |merely )?[^.,;!?\n]{2,40}[,;—–-]+ ?(?:but|it['’]s|it is|they['’]re)\b/gi) ?? []).length > 1) faults.push('"Not this, but that" is said again and again. Say what is, once.');
    if (opening || base === 'scenario') {
        // What [USER] does belongs to the player; what is said in quotes is only talk about it.
        const told = text.replace(QUIET, ' ');
        const acts = new RegExp(`(?:\\[USER\\]${second ? '|\\byou' : ''}) (?:\\w+ly )?(?:${DOES})\\b`, 'i').exec(told)?.[0];
        if (acts) faults.push(`"${acts}" decides for [USER]. Tell the same moment through what [CHAR] sees or does, with [CHAR] or a thing as the subject, and leave what [USER] does, thinks and feels open.`);
    }
    if (opening && /(?:what (?:do|will|would) you (?:do|say)|wait(?:s|ed|ing) for (?:your|[^.\n]{0,20}['’]s) (?:answer|reply|response|move))[^\n]{0,30}\s*$/i.test(text.trim())) {
        faults.push('It ends by asking for an answer. End on something [CHAR] does that makes an answer needed.');
    }
    if (opening && !/["“”«»「『]/.test(text)) faults.push('[CHAR] never speaks. Give them at least two lines of speech in their own way of talking.');
    if (base === 'talk') {
        const lines = text.split('\n').filter(line => /^\W*\[CHAR\]\W*[:：]/i.test(line)).length;
        if (lines < 3) faults.push(`There ${lines === 1 ? 'is only one line' : `are only ${lines} lines`} of [CHAR]. Write three or four exchanges, each line starting with "[USER]: " or "[CHAR]: ".`);
    }
    if (headings > 2) {
        const have = text.split('\n').filter(line => /^[\s*#-]*[^\s:：][^:：\n.!?]{0,48}[:：]/.test(line)).length;
        if (have < headings - 1) faults.push('Sections are missing.');
    }
    if (length < words * 0.5) faults.push(`It is thin: ${length} words where about ${words} are needed. Fill in what is missing from the list, with exact detail.`);
    else if (length > words * 1.9 + 20) faults.push(`It is far too long: ${length} words where about ${words} are enough. Keep what matters in play and cut the rest.`);
    return faults;
}
