// What changed between two versions of a text, word by word (Create → What changed): the longest run of words both share is
// kept, the rest is taken out or put in.

export type DiffPiece = { kind: 'same' | 'out' | 'in'; text: string };

/** More word pairs than this are not compared one by one: the changed middle shows as taken out and put in whole. */
const MOST = 4_000_000;

export function wordDiff(before: string, after: string): DiffPiece[] {
    const a = before.match(/\s+|[^\s]+/g) ?? [];
    const b = after.match(/\s+|[^\s]+/g) ?? [];
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let end = 0;
    while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
    const x = a.slice(start, a.length - end);
    const y = b.slice(start, b.length - end);
    const pieces: DiffPiece[] = [];
    const add = (kind: DiffPiece['kind'], text: string) => {
        if (!text) return;
        const last = pieces.at(-1);
        if (last?.kind === kind) last.text += text;
        else pieces.push({ kind, text });
    };
    add('same', a.slice(0, start).join(''));
    if (x.length * y.length > MOST) {
        add('out', x.join(''));
        add('in', y.join(''));
    } else {
        const width = y.length + 1;
        const longest = new Uint32Array((x.length + 1) * width);
        for (let i = x.length - 1; i >= 0; i--) {
            for (let j = y.length - 1; j >= 0; j--) longest[i * width + j] = x[i] === y[j] ? longest[(i + 1) * width + j + 1] + 1 : Math.max(longest[(i + 1) * width + j], longest[i * width + j + 1]);
        }
        let i = 0;
        let j = 0;
        // Words taken out and put in side by side are gathered, so a rewritten line reads as one change.
        let out = '';
        let put = '';
        const flush = () => {
            add('out', out);
            add('in', put);
            out = put = '';
        };
        while (i < x.length || j < y.length) {
            if (i < x.length && j < y.length && x[i] === y[j]) {
                const between = /^\s+$/.test(x[i]) && (out || put);
                if (between) {
                    out += x[i];
                    put += y[j];
                } else {
                    flush();
                    add('same', x[i]);
                }
                i++;
                j++;
            } else if (j >= y.length || (i < x.length && longest[(i + 1) * width + j] >= longest[i * width + j + 1])) out += x[i++];
            else put += y[j++];
        }
        flush();
    }
    add('same', a.slice(a.length - end).join(''));
    return pieces;
}
