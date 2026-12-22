// Cuts a message into the few lines Scene view shows at a time (DESIGN.md → Scene view). It works on copies of what
// SillyTavern already drew, so quotes, italics and what other extensions did to the text are kept as they are.

/** About how many letters one beat holds before the next sentence starts a new one. */
const FULL = 210;

const size = (node: Node) => (node.textContent ?? '').trim().length;

/** Sentences, each with its ending marks and the space after it. */
const sentences = (text: string) => text.match(/[^.!?…。！？]+[.!?…。！？]*["'”’»)*]*\s*|[.!?…。！？]+\s*/g) ?? [text];
const ends = (text: string) => /[.!?…。！？]["'”’»)*]*\s*$/.test(text);

/** A paragraph as one or more paragraphs, cut between sentences, never inside a quote or an italic part. */
function cut(paragraph: Element): Element[] {
    if (size(paragraph) <= FULL * 1.3) return [paragraph.cloneNode(true) as Element];
    const out: Element[] = [];
    let part = paragraph.cloneNode(false) as Element;
    const next = () => {
        if (size(part)) out.push(part);
        part = paragraph.cloneNode(false) as Element;
    };
    for (const node of paragraph.childNodes) {
        if (node.nodeName === 'BR') {
            if (size(part) > FULL / 2) next();
            else if (size(part)) part.append(node.cloneNode());
            continue;
        }
        const units = node.nodeType === Node.TEXT_NODE ? sentences(node.textContent ?? '').map(text => document.createTextNode(text)) : [node.cloneNode(true)];
        for (const unit of units) {
            // Full, and what is there ends a sentence: this one starts the next beat.
            if (size(part) + size(unit) > FULL && size(part) > FULL / 3 && ends(part.textContent ?? '')) next();
            part.append(unit);
        }
    }
    next();
    return out;
}

/** The message's beats: each a list of blocks to show together. */
export function beatsOf(text: Element): Element[][] {
    const beats: Element[][] = [];
    let open: Element[] | null = null;
    let used = 0;
    const add = (block: Element, joins: boolean) => {
        const length = size(block);
        if (open && joins && used + length <= FULL) {
            open.push(block);
            used += length;
        } else {
            open = [block];
            used = length;
            beats.push(open);
        }
        // A list, a picture or a table stands alone.
        if (!joins) open = null;
    };
    for (const node of text.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
            if (!node.textContent?.trim()) continue;
            const line = document.createElement('p');
            line.append(node.cloneNode());
            for (const part of cut(line)) add(part, true);
        } else if (node instanceof Element && node.nodeName !== 'HR') {
            if (node.nodeName === 'P') for (const part of cut(node)) add(part, true);
            else if (node.nodeName !== 'BR' && (size(node) || node.matches('img, video, audio') || node.querySelector('img, video, audio'))) add(node.cloneNode(true) as Element, /^(Q|EM|STRONG|SPAN|I|B)$/.test(node.nodeName));
        }
    }
    return beats;
}
