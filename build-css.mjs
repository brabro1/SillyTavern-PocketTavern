// Writes selectors the way browsers match them fastest (build.mjs runs it over every file in styles/).
//
// A browser files each rule under the id, class or tag its last part names, and tries only the rules filed under
// what an element has. `html.pt-on :is(#send_but, .pt-tab)` names nothing it can file, so it is tried on every
// element of the page, thousands of times each time the page is styled again. Here such a rule becomes one
// selector per choice, with exactly the same meaning and the same weight:
//
//   html.pt-on :where(#send_but):not(#_), html.pt-on :where(.pt-tab):not(#_)
//
// (:where() weighs nothing, and :not(#_), true for every element, puts back the weight :is() had.)

/** Splits at the top level, outside brackets and strings. */
function split(text, separator) {
    const parts = [];
    let depth = 0;
    let quote = '';
    let start = 0;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quote) {
            if (c === '\\') i++;
            else if (c === quote) quote = '';
        } else if (c === '"' || c === "'") quote = c;
        else if (c === '\\') i++;
        else if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth--;
        else if (!depth && c === separator) {
            parts.push(text.slice(start, i));
            start = i + 1;
        }
    }
    parts.push(text.slice(start));
    return parts.map(part => part.trim());
}

/** Where the last compound starts: after the last combinator at the top level. */
function lastCompound(selector) {
    let depth = 0;
    let quote = '';
    let at = 0;
    for (let i = 0; i < selector.length; i++) {
        const c = selector[i];
        if (quote) {
            if (c === '\\') i++;
            else if (c === quote) quote = '';
        } else if (c === '"' || c === "'") quote = c;
        else if (c === '\\') i++;
        else if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') depth--;
        else if (!depth && /[\s>+~]/.test(c)) at = i + 1;
    }
    return at;
}

/** The end of the bracket that opens at `open`. */
function closing(text, open) {
    let depth = 0;
    let quote = '';
    for (let i = open; i < text.length; i++) {
        const c = text[i];
        if (quote) {
            if (c === '\\') i++;
            else if (c === quote) quote = '';
        } else if (c === '"' || c === "'") quote = c;
        else if (c === '\\') i++;
        else if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') {
            depth--;
            if (!depth) return i;
        }
    }
    throw new Error(`A bracket is never closed: ${text}`);
}

const heavier = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const heaviest = list => list.map(weight).sort(heavier).at(-1);

/** A selector's weight (specificity): [ids, classes, tags]. */
export function weight(selector) {
    const sum = [0, 0, 0];
    const add = other => other.forEach((n, i) => { sum[i] += n; });
    for (let i = 0; i < selector.length;) {
        const rest = selector.slice(i);
        let match;
        if ((match = /^#(?:[\w-]|\\.|[^\x00-\x7f])+/.exec(rest))) sum[0]++;
        else if ((match = /^\.(?:[\w-]|\\.|[^\x00-\x7f])+/.exec(rest))) sum[1]++;
        else if (rest[0] === '[') {
            sum[1]++;
            i = closing(selector, i) + 1;
            continue;
        } else if ((match = /^::[\w-]+/.exec(rest)) || (match = /^:(?:before|after|first-line|first-letter)(?![\w-])/.exec(rest))) sum[2]++;
        else if ((match = /^:([\w-]+)/.exec(rest))) {
            const open = i + match[0].length;
            if (selector[open] === '(') {
                const end = closing(selector, open);
                const inside = selector.slice(open + 1, end);
                if (['is', 'not', 'has'].includes(match[1])) add(heaviest(split(inside, ',')));
                else if (match[1].startsWith('nth-')) {
                    sum[1]++;
                    if (/\sof\s/.test(inside)) add(heaviest(split(inside.split(/\sof\s/)[1], ',')));
                } else if (match[1] !== 'where') sum[1]++;
                i = end + 1;
                continue;
            }
            sum[1]++;
        } else if ((match = /^[a-zA-Z_][\w-]*/.exec(rest))) sum[2]++;
        i += match ? match[0].length : 1;
    }
    return sum;
}

/** A condition every element meets that weighs exactly this much. */
const ballast = ([ids, classes, tags]) => {
    const compound = `${tags ? '_' : ''}${'#_'.repeat(ids)}${'._'.repeat(classes)}`;
    // A compound can name only one tag.
    return `${compound ? `:not(${compound})` : ''}${':not(_)'.repeat(Math.max(0, tags - 1))}`;
};

/** One selector as the same selectors, each of which the browser can file. */
export function expand(selector) {
    const at = lastCompound(selector);
    const last = selector.slice(at);
    // Anything else already names a tag, an id or a class to file it under.
    if (!last.startsWith(':is(')) return [selector];
    const end = closing(last, 3);
    const choices = split(last.slice(4, end), ',');
    const after = last.slice(end + 1);
    if (choices.length < 2 || /[#.]/.test(after.replace(/\([^)]*\)/g, ''))) return [selector];
    const weights = choices.map(weight);
    const most = [...weights].sort(heavier).at(-1);
    const even = weights.every(w => !heavier(w, most));
    return choices.flatMap((choice, i) => {
        // Plain names, all as heavy: the name itself will do.
        if (even && /^[\w#.-]+$/.test(choice)) return [selector.slice(0, at) + choice + after];
        // Choices inside choices are written out too.
        const inner = expand(choice);
        return inner.map(one => `${selector.slice(0, at)}:where(${one})${ballast(most)}${after}`);
    });
}

/** The same stylesheet with every rule's selectors written out. Line breaks stay, so its map still fits. */
export function writeOutSelectors(css) {
    let out = '';
    let i = 0;
    const blocks = [];
    let prelude = '';
    const flush = () => {
        out += prelude;
        prelude = '';
    };
    while (i < css.length) {
        const c = css[i];
        if (css.startsWith('/*', i)) {
            const end = css.indexOf('*/', i + 2) + 2;
            prelude += css.slice(i, end);
            i = end;
        } else if (c === '"' || c === "'") {
            let end = i + 1;
            while (css[end] !== c) end += css[end] === '\\' ? 2 : 1;
            prelude += css.slice(i, end + 1);
            i = end + 1;
        } else if (c === '{') {
            const inRule = blocks.includes('rule') || blocks.includes('keep');
            const bare = prelude.replace(/\/\*[\s\S]*?\*\//g, '').trim();
            const kind = inRule ? 'keep' : bare.startsWith('@') ? (/^@(media|supports|container|layer)\b/.test(bare) ? 'group' : 'keep') : 'rule';
            if (kind === 'rule' && bare.includes(':is(')) {
                // Comments and blank lines before the selector stay where they are.
                const from = prelude.lastIndexOf('*/') + 2;
                const start = prelude.includes('*/') ? from : 0;
                const own = prelude.slice(start);
                const lead = own.match(/^\s*/)[0];
                const trail = own.match(/\s*$/)[0];
                const lines = own.trim().split('\n').length - 1;
                out += prelude.slice(0, start) + lead + split(own.trim(), ',').flatMap(expand).join(', ') + '\n'.repeat(lines) + trail;
                prelude = '';
            } else flush();
            out += '{';
            blocks.push(kind);
            i++;
        } else if (c === '}') {
            flush();
            out += '}';
            blocks.pop();
            i++;
        } else if (c === ';') {
            prelude += c;
            flush();
            i++;
        } else {
            prelude += c;
            i++;
        }
    }
    flush();
    return out;
}
