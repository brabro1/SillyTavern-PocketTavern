// Firefox's themes on addons.mozilla.org (DESIGN.md → Bar themes → Find themes): searched and downloaded from Mozilla by the
// browser itself, only once someone opens that page. Nothing about you or your SillyTavern goes along, just the words typed.
const HOME = 'https://addons.mozilla.org';
const PAGE = 24;

export type Found = { id: number; name: string; author: string; link: string; license: string; users: number; preview: string; file: string; size: number };
export type Shelf = 'recommended' | 'popular' | 'new' | 'animated' | 'nature' | 'scenery' | 'abstract' | 'seasonal' | 'music' | 'film-and-tv';

const words = (value: unknown): string => {
    if (typeof value === 'string') return value;
    const all = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    return String(all['en-US'] ?? Object.values(all).find(one => typeof one === 'string') ?? '');
};
const from = (value: unknown, host = HOME) => (typeof value === 'string' && value.startsWith(`${host}/`) ? value : '');

/** Mozilla's answer as a list; anything that is not a theme with a file is left out. */
export function readFound(answer: unknown): Found[] {
    const results = (answer as { results?: unknown[] } | null)?.results;
    return (Array.isArray(results) ? results : []).map(raw => {
        const one = raw as Record<string, any>; // reason: Mozilla's own shape, each part checked below
        const version = one.current_version ?? {};
        const preview = (Array.isArray(one.previews) ? one.previews : []).map((image: Record<string, unknown>) => from(image?.image_url)).find((link: string) => /\.(png|jpe?g|webp)(\?|$)/.test(link)) ?? '';
        return {
            id: Number(one.id),
            name: words(one.name).trim(),
            author: words(one.authors?.[0]?.name).trim(),
            link: from(one.url),
            license: words(version.license?.name).trim(),
            users: Number(one.average_daily_users) || 0,
            preview,
            file: from(version.file?.url),
            size: Number(version.file?.size) || 0,
        };
    }).filter(one => one.id && one.name && one.file);
}

/** One page of themes: those with these words, or a shelf. */
export async function findThemes({ query, shelf, page }: { query: string; shelf: Shelf; page: number }, signal: AbortSignal) {
    const ask = new URLSearchParams({ type: 'statictheme', page: String(page), page_size: String(PAGE), lang: 'en-US' });
    if (query) ask.set('q', query.slice(0, 100));
    else if (shelf === 'animated') ask.set('q', 'animated');
    else {
        ask.set('sort', shelf === 'new' ? 'created' : 'users');
        if (shelf === 'recommended') ask.set('promoted', 'recommended');
        else if (shelf !== 'popular' && shelf !== 'new') ask.set('category', shelf);
    }
    const answer = await fetch(`${HOME}/api/v5/addons/search/?${ask}`, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!answer.ok) throw new Error(`Mozilla answered ${answer.status}`);
    const data = await answer.json();
    return { themes: readFound(data), more: !!data?.next };
}

export async function downloadTheme(found: Found) {
    const answer = await fetch(found.file, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!answer.ok) throw new Error(`Mozilla answered ${answer.status}`);
    return answer.arrayBuffer();
}
