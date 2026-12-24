// Adds a name to the Supporters list in README.md, or takes one off. Run by .github/workflows/supporters.yml:
//   NAME="Ada" [REMOVE=true] node .github/supporters/list.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const START = '<!-- supporters:start -->';
const END = '<!-- supporters:end -->';
const NOBODY = '- *Your name could be the first one here.*';

/** A name as plain text: people type it themselves on Ko-fi, so nothing in it may become a link, a mention, a picture or HTML. */
export function plainName(name) {
    const text = String(name ?? '').normalize('NFKC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim();
    if (/:\/\/|www\.|\.(com|net|org|io|gg|xyz|ru|me)\b/i.test(text) || /^(ko-?fi supporter|anonymous|somebody|someone)$/i.test(text)) return '';
    return [...text.replace(/[<>[\]()`|*_~#@!\\&{}]/g, '').replace(/ +/g, ' ').trim()].slice(0, 40).join('').trim();
}

/** The README with the name added (at the end, once) or removed. */
export function changeList(readme, name, remove = false) {
    const from = readme.indexOf(START), to = readme.indexOf(END);
    if (from < 0 || to < from) throw new Error('README.md has no Supporters list.');
    const clean = plainName(name);
    if (!clean) return readme;
    const same = other => other.toLowerCase() === clean.toLowerCase();
    let names = readme.slice(from + START.length, to).split('\n').filter(line => line.startsWith('- ') && line !== NOBODY).map(line => line.slice(2).trim());
    if (remove) names = names.filter(other => !same(other));
    else if (!names.some(same)) names.push(clean);
    return `${readme.slice(0, from + START.length)}\n${names.length ? names.map(one => `- ${one}`).join('\n') : NOBODY}\n${readme.slice(to)}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const file = new URL('../../README.md', import.meta.url);
    const before = await readFile(file, 'utf8');
    const after = changeList(before, process.env.NAME, process.env.REMOVE === 'true');
    if (after !== before) await writeFile(file, after);
    console.log(after === before ? 'Nothing to change.' : 'The list has changed.');
}
