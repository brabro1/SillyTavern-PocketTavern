// The bar themes that come with Pocket Tavern (DESIGN.md → Bar themes → Ready made). Their pictures are drawn here, from a few
// shapes and a fixed run of numbers, so they are the same everywhere and weigh nothing.
import type { BarLayer, BarTheme } from './bars.ts';

/** The same "random" numbers every time. */
function numbers(seed: number) {
    let state = seed;
    return (min = 0, max = 1) => {
        state = (state * 1664525 + 1013904223) % 4294967296;
        return min + (state / 4294967296) * (max - min);
    };
}
type Next = ReturnType<typeof numbers>;
const n = (value: number) => String(Math.round(value * 10) / 10);
const many = (count: number, draw: (index: number) => string) => Array.from({ length: count }, (_, index) => draw(index)).join('');

function picture(w: number, h: number, body: string, how: Partial<BarLayer> = {}): BarLayer {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
    return { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, w, h, align: 'left', tile: 'both', fill: false, scale: 1, y: 0, ...how };
}
/** A tile whose shapes near its edge are drawn on the other side too, so no seam shows. */
function around(size: number, reach: number, x: number, y: number, draw: (x: number, y: number) => string) {
    let out = '';
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
        if (x + dx > -reach && x + dx < size + reach && y + dy > -reach && y + dy < size + reach) out += draw(x + dx, y + dy);
    }
    return out;
}
/** Something scattered over a tile. */
const scatter = (size: number, seed: number, count: number, reach: number, draw: (x: number, y: number, next: Next) => string) => {
    const next = numbers(seed);
    return picture(size, size, many(count, () => {
        const [x, y] = [next(0, size), next(0, size)];
        // Drawn once, and moved: every copy of it is the same.
        const one = draw(0, 0, next);
        return around(size, reach, x, y, (ax, ay) => `<g transform="translate(${n(ax)} ${n(ay)})">${one}</g>`);
    }));
};

const star = (r: number, fill: string, o: number) => `<circle r="${n(r)}" fill="${fill}" opacity="${o.toFixed(2)}"/>`;
const spark = (r: number, fill: string) => `<path d="M0 ${n(-r)}Q0 0 ${n(r)} 0Q0 0 0 ${n(r)}Q0 0 ${n(-r)} 0Q0 0 0 ${n(-r)}Z" fill="${fill}"/>`;
const stars = (seed: number, count: number, tints: string[], size = 360) => scatter(size, seed, count, 6, (_x, _y, next) => star(next(0.4, 1.3), tints[Math.floor(next(0, tints.length))], next(0.35, 0.95)));
const sparks = (seed: number, count: number, tint: string, size = 420) => scatter(size, seed, count, 9, (_x, _y, next) => spark(next(3, 6.5), tint));

/** Rows of hills across a tile, darker as they come nearer. */
/** Ranges one before the other, down a whole window: the menu at its side shows them too. The last one runs to the end. */
function hills(seed: number, fills: string[], w = 960, h = 1600) {
    const next = numbers(seed);
    return fills.map((fill, row) => {
        const base = 14 + row * 44 + row * row * 5;
        const [a, b, shift] = [next(10, 24), next(5, 12), next(0, 6)];
        const at = (x: number) => base + Math.sin((x / w) * Math.PI * 4 + shift) * a + Math.sin((x / w) * Math.PI * 10 + shift * 2) * b;
        return `<path d="M0 ${n(at(0))}${many(48, index => `L${n(((index + 1) / 48) * w)} ${n(at(((index + 1) / 48) * w))}`)}V${h}H0Z" fill="${fill}"/>`;
    }).join('');
}

const petal = (size: number, fill: string, turn: number, o: number) => `<path transform="rotate(${n(turn)}) scale(${Math.round(size * 100) / 100})" d="M0-8C6-7 8-1 5 4C3 7 1 7 0 5C-1 7-3 7-5 4C-8-1-6-7 0-8Z" fill="${fill}" opacity="${o}"/>`;
const leaf = (size: number, fill: string, turn: number) => `<path transform="rotate(${n(turn)}) scale(${Math.round(size * 100) / 100})" d="M0-16C9-9 9 5 0 15C-9 5-9-9 0-16ZM0-12V20" fill="${fill}" stroke="#0004" stroke-width=".8"/>`;
const flake = (r: number, o: number) => `<g stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity="${o}">${many(3, index => `<g transform="rotate(${index * 60})"><path d="M0 ${n(-r)}V${n(r)}M${n(-r * 0.3)} ${n(-r * 0.85)}L0 ${n(-r * 0.55)}L${n(r * 0.3)} ${n(-r * 0.85)}M${n(-r * 0.3)} ${n(r * 0.85)}L0 ${n(r * 0.55)}L${n(r * 0.3)} ${n(r * 0.85)}" fill="none"/></g>`)}</g>`;

/** Lines of height, as on a map. */
function contours(stroke: string) {
    const size = 480;
    const rows = 18;
    // The waves turn a little with each row, and once round over the tile.
    const wave = (row: number) => {
        const turn = (row / rows) * Math.PI * 2;
        const at = (x: number) => (row * size) / rows + Math.sin((x / size) * Math.PI * 2 + turn) * 26 + Math.sin((x / size) * Math.PI * 6 + turn * 2) * 9;
        return `<path d="M0 ${n(at(0))}${many(60, index => `L${n(((index + 1) / 60) * size)} ${n(at(((index + 1) / 60) * size))}`)}"/>`;
    };
    return picture(size, size, `<g fill="none" stroke="${stroke}" stroke-width="1.2">${many(rows + 6, index => wave(index - 3))}</g>`);
}

type Made = Omit<BarTheme, 'id' | 'veil'> & { id: string; veil?: number };
let made: BarTheme[] | null = null;

/** Drawn when first asked for. */
export function readyBars(): BarTheme[] {
    made ??= ([
        {
            id: 'starfield', name: 'Starfield', color: '#0b0a18', text: '#ece9ff', icons: '#a9a3dc', accent: '#b9a6ff',
            shade: 'linear-gradient(120deg, #17123a 0%, #0b0a18 45%, #1a0f33 100%)',
            layers: [stars(11, 90, ['#ffffff', '#cfc6ff', '#a9c4ff'])], glow: sparks(5, 9, '#ffffff'),
        },
        {
            id: 'aurora', name: 'Aurora', color: '#06141c', text: '#e6fff6', icons: '#9fd6c6', accent: '#5ff0bd',
            shade: 'linear-gradient(105deg, #0a3b3c 0%, #0f6b57 14%, #123f63 34%, #3a2f7a 55%, #0c4a50 76%, #0b7a5c 100%)',
            layers: [stars(23, 34, ['#ffffff'])], glow: sparks(8, 5, '#d9fff2'), veil: 0.3,
        },
        {
            id: 'dusk', name: 'Dusk', color: '#3b1f45', text: '#fff0e4', icons: '#ffd9c6', accent: '#ffb072',
            shade: 'linear-gradient(170deg, #2c1a4d 0%, #5d2a5c 40%, #8a3a55 72%, #a94f45 100%)',
            layers: [stars(41, 16, ['#ffe9d6'], 420)], glow: sparks(12, 4, '#ffe3c2'), veil: 0.28,
        },
        {
            id: 'embers', name: 'Embers', color: '#170b08', text: '#ffeade', icons: '#dba78e', accent: '#ff8d4f',
            shade: 'linear-gradient(160deg, #170b08 0%, #2a100a 50%, #4b180b 100%)',
            layers: [scatter(360, 31, 46, 5, (_x, _y, next) => star(next(0.6, 1.8), ['#ff7a3c', '#ffb25e', '#ff5230'][Math.floor(next(0, 3))], next(0.3, 0.85)))],
            glow: scatter(420, 77, 16, 8, (_x, _y, next) => `<circle r="${n(next(3, 6))}" fill="#ff7a3c" opacity=".22"/><circle r="${n(next(1, 2))}" fill="#ffd08a"/>`),
        },
        {
            id: 'rain', name: 'Rainy night', color: '#101822', text: '#e8f0f8', icons: '#9db2c6', accent: '#7fc0ff',
            shade: 'linear-gradient(180deg, #1c2a3a 0%, #101822 100%)',
            layers: [scatter(300, 17, 64, 30, (_x, _y, next) => { const l = next(9, 24); return `<path d="M0 0L${n(-l * 0.3)} ${n(l)}" stroke="#a9cbea" stroke-width="1" stroke-linecap="round" opacity="${next(0.16, 0.6).toFixed(2)}"/>`; })],
        },
        {
            id: 'snowfall', name: 'Snowfall', color: '#14233b', text: '#f3f8ff', icons: '#b3c8e4', accent: '#9fd0ff',
            shade: 'linear-gradient(165deg, #1c3357 0%, #14233b 60%, #0f1a2e 100%)',
            layers: [stars(63, 40, ['#ffffff'])], glow: scatter(400, 29, 13, 12, (_x, _y, next) => flake(next(5, 10), 0.6)),
        },
        {
            id: 'deep-sea', name: 'Deep sea', color: '#04242f', text: '#dffaff', icons: '#8fc7d2', accent: '#48d5e6',
            shade: 'linear-gradient(175deg, #0a5263 0%, #063a4a 40%, #03202b 100%)',
            layers: [scatter(360, 51, 24, 14, (_x, _y, next) => { const r = next(2, 9); return `<circle r="${n(r)}" fill="none" stroke="#9beaf5" stroke-width="1" opacity=".28"/><path d="M${n(-r * 0.55)} ${n(-r * 0.3)}A${n(r * 0.65)} ${n(r * 0.65)} 0 0 1 ${n(-r * 0.1)} ${n(-r * 0.62)}" stroke="#d9fbff" stroke-width="1" fill="none" opacity=".5"/>`; })],
        },
        {
            id: 'forest-floor', name: 'Forest floor', color: '#111d14', text: '#ecf5e8', icons: '#a9c2a2', accent: '#a4d67a',
            shade: 'linear-gradient(150deg, #1c3020 0%, #111d14 60%)',
            layers: [scatter(380, 37, 26, 24, (_x, _y, next) => leaf(next(0.6, 1.15), ['#24432a', '#1f3a24', '#2f5232', '#3a5a2c'][Math.floor(next(0, 4))], next(0, 360)))],
            glow: scatter(420, 91, 11, 9, () => '<circle r="6" fill="#e9ff9b" opacity=".16"/><circle r="1.7" fill="#f3ffb8"/>'),
        },
        {
            id: 'neon', name: 'Neon grid', color: '#150a26', text: '#ffe9fb', icons: '#c69be6', accent: '#ff6ad5',
            shade: 'linear-gradient(135deg, #2a0f4a 0%, #150a26 45%, #331046 100%)',
            layers: [picture(44, 44, '<path d="M0 .5H44M.5 0V44" stroke="#ff5fd2" stroke-opacity=".3"/><circle cx=".5" cy=".5" r="1.6" fill="#63e6ff" opacity=".8"/>')],
        },
        {
            id: 'contours', name: 'Contours', color: '#16181b', text: '#eef0f2', icons: '#a6abb2', accent: '#e8c27a',
            layers: [contours('#ffffff1f')],
        },
        {
            id: 'mountains', name: 'Mountains', color: '#20293c', text: '#f2f5ff', icons: '#c6cfe4', accent: '#ffbf8a',
            shade: 'linear-gradient(180deg, #41527a 0%, #1b2335 60%)',
            layers: [picture(960, 1600, hills(9, ['#394869', '#2f3d5b', '#29354f', '#252f47', '#212b41', '#1f283c', '#1d2639', '#1c2437', '#1b2335']), { tile: 'x' })],
        },
        {
            id: 'blossom', name: 'Blossom', color: '#fbe9ee', text: '#4a1f30', icons: '#8a4a61', accent: '#b8325f',
            shade: 'linear-gradient(150deg, #fff3f5 0%, #fbdfe7 100%)',
            layers: [scatter(360, 19, 26, 12, (_x, _y, next) => petal(next(0.6, 1.2), ['#f5a8bf', '#f7bccd', '#ee8fae'][Math.floor(next(0, 3))], next(0, 360), 0.62))],
        },
        {
            id: 'parchment', name: 'Parchment', color: '#efe4cb', text: '#3a2c17', icons: '#6b5331', accent: '#8a4b1d',
            shade: 'linear-gradient(160deg, #f5ecd8 0%, #e7d8b8 100%)',
            layers: [picture(56, 56, '<g fill="none" stroke="#a88a55" stroke-opacity=".34"><path d="M28 4Q34 22 52 28Q34 34 28 52Q22 34 4 28Q22 22 28 4Z"/><circle cx="28" cy="28" r="4"/><circle cx="0" cy="0" r="3"/><circle cx="56" cy="0" r="3"/><circle cx="0" cy="56" r="3"/><circle cx="56" cy="56" r="3"/></g>')],
        },
        {
            id: 'clear-sky', name: 'Clear sky', color: '#d8ebfa', text: '#12314a', icons: '#365b77', accent: '#1766a6',
            shade: 'linear-gradient(180deg, #bfdff7 0%, #eaf5fd 100%)',
            layers: [scatter(420, 45, 11, 60, (_x, _y, next) => `<g fill="#fff" opacity=".85" transform="scale(${next(0.45, 0.95).toFixed(2)})"><rect x="-34" y="0" width="68" height="16" rx="8"/><circle cx="-12" cy="-1" r="12"/><circle cx="9" cy="-6" r="16"/></g>`)],
        },
    ] as Made[]).map(one => ({ veil: 0, ...one }));
    return made;
}
