// The pictures of the made-up characters in the README's screenshots: drawn here, so nothing is borrowed and they can be
// redrawn at any time. Each is someone seen from behind, in front of the place they belong to. 600x900 SVG.
const W = 600;
const H = 900;

/** The same "random" numbers every time, so a picture never changes between runs. */
const dice = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const many = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const stops = list => list.map(([at, color, opacity = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('');
const glow = (id, color) => `<radialGradient id="${id}">${stops([[0, color, 0.95], [0.35, color, 0.4], [1, color, 0]])}</radialGradient>`;
const light = (x, y, r, id = 'lamp') => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`;

const hills = (seed, y, rough, color) => {
    const roll = dice(seed);
    let path = `M-20 ${H} V${y}`;
    for (let x = -20; x <= W + 60; x += 60) path += ` Q${x + 30} ${y - rough + roll() * rough * 2} ${x + 60} ${y - rough / 2 + roll() * rough}`;
    return `<path d="${path} V${H}Z" fill="${color}"/>`;
};
const peaks = (seed, y, tall, color, snow) => {
    const roll = dice(seed);
    return many(6, i => {
        const x = i * 130 - 40 + roll() * 50, top = y - tall * (0.55 + roll() * 0.45), wide = 120 + roll() * 60;
        return `<path d="M${x - wide} ${H} L${x} ${top} L${x + wide} ${H}Z" fill="${color}"/>${snow ? `<path d="M${x} ${top} l${wide * 0.16} ${(H - top) * 0.16} l${-wide * 0.09} -8 l${-wide * 0.07} 16 l${-wide * 0.08} -14 l${-wide * 0.08} 6Z" fill="${snow}"/>` : ''}`;
    });
};
const stars = (seed, n, to, color = '#fff') => { const roll = dice(seed); return many(n, () => `<circle cx="${roll() * W}" cy="${roll() * to}" r="${0.7 + roll() * 1.8}" fill="${color}" opacity="${0.3 + roll() * 0.7}"/>`); };
const pines = (seed, y, n, size, color) => {
    const roll = dice(seed);
    return many(n, i => {
        const x = (i + roll()) * (W / n), s = size * (0.7 + roll() * 0.6);
        return `<path d="M${x} ${y - s} l${s * 0.17} ${s * 0.36} h${-s * 0.06} l${s * 0.12} ${s * 0.3} h${-s * 0.07} l${s * 0.13} ${s * 0.4} V${H} H${x - s * 0.29} V${y + s * 0.06} l${s * 0.13} ${-s * 0.4} h${-s * 0.07} l${s * 0.12} ${-s * 0.3} h${-s * 0.06}Z" fill="${color}"/>`;
    });
};
const clouds = (seed, y, n, color, opacity) => {
    const roll = dice(seed);
    return `<g fill="${color}" opacity="${opacity}">${many(n, () => { const x = roll() * W, at = y + roll() * 130, w = 90 + roll() * 130; return `<rect x="${x - w}" y="${at}" width="${w * 2}" height="${w * 0.24}" rx="${w * 0.12}"/><rect x="${x - w * 0.5}" y="${at - w * 0.15}" width="${w}" height="${w * 0.3}" rx="${w * 0.15}"/>`; })}</g>`;
};
const city = (seed, y, color, windows) => {
    const roll = dice(seed);
    let x = -10, out = '';
    while (x < W) {
        const w = 46 + roll() * 60, h = 170 + roll() * 330;
        out += `<rect x="${x}" y="${y - h}" width="${w}" height="${h + 500}" fill="${color}"/>`;
        for (let wy = y - h + 16; wy < y; wy += 26) for (let wx = x + 9; wx < x + w - 14; wx += 17) if (roll() > 0.58) out += `<rect x="${wx}" y="${wy}" width="8" height="12" rx="1" fill="${windows[Math.floor(roll() * windows.length)]}" opacity="${0.35 + roll() * 0.6}"/>`;
        x += w + 5;
    }
    return out;
};

/** Someone from behind: what is on their head, over the same shoulders. */
const BODY = 'M70 1000 V900 C76 720 142 634 238 598 C262 586 266 560 264 520 H336 C334 560 338 586 362 598 C458 634 524 720 530 900 V1000Z';
const HEAD = 'M300 316 C352 316 380 356 378 410 C376 474 342 536 300 536 C258 536 224 474 222 410 C220 356 248 316 300 316Z';
const HAIR = {
    short: 'M300 296 C366 294 396 342 390 408 C386 448 372 474 356 498 C338 512 262 512 244 498 C228 474 214 448 210 408 C204 342 234 294 300 296Z',
    bob: 'M300 292 C372 290 404 344 402 418 C402 474 408 520 396 548 C366 568 234 568 204 548 C192 520 198 474 198 418 C196 344 228 290 300 292Z',
    long: 'M300 290 C374 288 408 344 408 424 C410 524 442 620 424 744 C404 790 344 770 300 786 C256 770 196 790 176 744 C158 620 190 524 192 424 C192 344 226 288 300 290Z',
    bun: 'M300 226 C334 226 354 250 352 276 C350 290 344 300 336 306 C376 320 394 358 390 410 C386 450 372 476 352 498 C336 510 264 510 248 498 C228 476 214 450 210 410 C206 358 224 320 264 306 C256 300 250 290 248 276 C246 250 266 226 300 226Z',
    braid: 'M300 294 C370 292 398 342 394 410 C390 452 370 486 340 506 C352 536 332 552 338 580 C344 610 322 628 328 656 C332 690 314 712 300 744 C286 712 268 690 272 656 C278 628 256 610 262 580 C268 552 248 536 260 506 C230 486 210 452 206 410 C202 342 230 292 300 294Z',
    hood: 'M300 262 C372 270 420 352 420 444 C422 520 446 574 486 622 C430 676 170 676 114 622 C154 574 178 520 180 444 C180 352 228 270 300 262Z',
    hat: 'M300 262 C350 262 372 296 378 356 C446 364 486 380 486 396 C486 420 402 434 300 434 C198 434 114 420 114 396 C114 380 154 364 222 356 C228 296 250 262 300 262Z',
};
const person = ({ hair, coat, tone, rim, extra = '' }) => {
    const shape = `<path d="${BODY}"/>${tone ? `<path d="${HEAD}"/>` : ''}`;
    return `<g fill="${rim}" transform="translate(5 -5)">${shape}<path d="${HAIR[hair]}"/></g>
        <g fill="${rim}" transform="translate(-5 -5)" opacity=".55">${shape}<path d="${HAIR[hair]}"/></g>
        <path d="${BODY}" fill="url(#coat)"/>${['hat', 'short', 'bun'].includes(hair) ? `<path d="${HEAD}" fill="${tone}"/>` : ''}
        ${hair === 'hat' ? `<path d="M226 400 C216 460 232 500 252 512 H348 C368 500 384 460 374 400Z" fill="${coat[2]}"/>` : ''}
        <path d="${HAIR[hair]}" fill="url(#hair)"/>${extra}`;
};
const picture = ({ sky, defs = '', back, who, front = '' }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops(sky)}</linearGradient>
    <linearGradient id="coat" x1="0" y1="0" x2="0" y2="1">${stops([[0, who.coat[0]], [1, who.coat[1]]])}</linearGradient>
    <linearGradient id="hair" x1="0" y1="0" x2="0" y2="1">${stops([[0, who.coat[3] ?? who.coat[2]], [1, who.coat[2]]])}</linearGradient>
    ${defs}</defs><rect width="${W}" height="${H}" fill="url(#sky)"/>${back}<g transform="translate(0 -84)">${person(who)}</g>${front}</svg>`;

const house = (x, y, w, h, wall, roof, lit) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wall}"/><path d="M${x - 22} ${y + 4} L${x + w / 2} ${y - w * 0.5} L${x + w + 22} ${y + 4}Z" fill="${roof}"/>${lit.map(([wx, wy]) => `${light(x + wx + 13, y + wy + 18, 62)}<path d="M${x + wx} ${y + wy + 36} V${y + wy + 13} a13 13 0 0 1 26 0 V${y + wy + 36}Z" fill="#ffd27a"/>`).join('')}`;

export const PICTURES = {
    maren: picture({
        sky: [[0, '#141d3f'], [0.55, '#3b4579'], [1, '#c97b5a']], defs: glow('lamp', '#ffb347') + glow('moon', '#dfe6ff'),
        back: `${stars(7, 70, 420)}${light(452, 150, 150, 'moon')}<circle cx="452" cy="150" r="44" fill="#eef1ff"/>${pines(3, 560, 11, 210, '#1c2549')}${house(36, 380, 190, 420, '#2a2338', '#171527', [[34, 60], [120, 60], [34, 170], [120, 170]])}${house(410, 430, 160, 400, '#33293f', '#1b172b', [[26, 50], [104, 50], [26, 160], [104, 160]])}<path d="M0 700 Q300 650 600 700 V900 H0Z" fill="#161226"/>`,
        who: { hair: 'braid', coat: ['#7a3b2c', '#3a1c1f', '#3d1a14', '#a4502e'], rim: '#ffbf7a' },
    }),
    marrick: picture({
        sky: [[0, '#0e2f3d'], [0.5, '#2f7078'], [1, '#e7b27c']], defs: glow('lamp', '#ffe2a0'),
        back: `${clouds(11, 90, 5, '#bfe3df', 0.13)}<path d="M470 210 L-40 90 V340Z" fill="#ffe9b0" opacity=".2"/>${light(470, 212, 130)}<path d="M446 240 H494 L512 720 H428Z" fill="#e9dfcf"/><path d="M442 330 H498 L501 410 H439Z M436 500 H504 L507 580 H433Z" fill="#b8493a"/><rect x="450" y="190" width="40" height="52" fill="#ffe7a8"/><path d="M438 192 L470 156 L502 192Z" fill="#7d2f28"/>${hills(5, 700, 26, '#174753')}${hills(9, 760, 18, '#0c2f3a')}${many(6, i => `<path d="M${i * 110 - 20} ${640 + (i % 3) * 18} h90" stroke="#d9f2ea" stroke-width="3" opacity=".22" stroke-linecap="round"/>`)}`,
        who: { hair: 'hat', coat: ['#24485a', '#0f2430', '#16252c', '#2f5667'], tone: '#8d5e44', rim: '#ffdba0' },
    }),
    iris: picture({
        sky: [[0, '#0b0b2a'], [0.6, '#3a2a7a'], [1, '#b05b9d']], defs: glow('lamp', '#c5b3ff'),
        back: `${stars(21, 170, 760)}${light(300, 380, 330)}<g fill="none" stroke="#e8dcff" opacity=".65"><circle cx="300" cy="390" r="190" stroke-width="2"/><circle cx="300" cy="390" r="250" stroke-width="1.5" stroke-dasharray="3 9"/><ellipse cx="300" cy="390" rx="290" ry="96" stroke-width="2.5" transform="rotate(-22 300 390)"/></g><circle cx="122" cy="322" r="24" fill="#ffc98a"/><circle cx="482" cy="262" r="15" fill="#8fd8ff"/><circle cx="472" cy="574" r="19" fill="#ff93b7"/>${hills(4, 780, 22, '#191343')}`,
        who: { hair: 'bun', coat: ['#4b3a96', '#1d1650', '#1a1030', '#3c2560'], tone: '#c98d72', rim: '#e4d4ff' },
    }),
    soraya: picture({
        sky: [[0, '#3f1f58'], [0.45, '#d0567a'], [1, '#ffc27a']], defs: glow('lamp', '#ffe6b0'),
        back: `${light(300, 420, 330)}<circle cx="300" cy="336" r="150" fill="#ffe9b8" opacity=".9"/>${clouds(31, 210, 5, '#ffd3c2', 0.35)}<g transform="translate(120 170)"><ellipse rx="92" ry="34" fill="#5b2246"/><ellipse rx="92" ry="13" fill="#7d3159"/><rect x="-32" y="38" width="64" height="16" rx="8" fill="#3c1634"/><path d="M78 -26 l36 -16 v84 l-36 -16Z" fill="#3c1634"/></g>${clouds(33, 640, 8, '#ffb59a', 0.55)}${clouds(35, 760, 8, '#8a3560', 0.7)}`,
        who: { hair: 'short', coat: ['#8c2f4c', '#3a1330', '#25101f', '#4a2236'], tone: '#9b6246', rim: '#ffe0a6', extra: '<path d="M206 372 C214 306 254 282 300 282 C346 282 386 306 394 372 C350 356 250 356 206 372Z" fill="#2d1426"/><path d="M206 372 C250 356 350 356 394 372 L390 388 C350 372 250 372 210 388Z" fill="#e0a04e"/>' },
    }),
    juno: picture({
        sky: [[0, '#0d0a24'], [0.6, '#3a1360'], [1, '#e0368c']], defs: glow('lamp', '#ff5fb4') + glow('cyan', '#46e4ff'),
        back: `${light(300, 420, 340)}${city(41, 700, '#1a1140', ['#ffd27a', '#ff7ac8', '#68e6ff'])}${city(47, 860, '#110a2c', ['#ffd27a', '#68e6ff', '#ff7ac8'])}${light(92, 300, 120, 'cyan')}<rect x="66" y="196" width="52" height="210" rx="8" fill="#0c0720" stroke="#46e4ff" stroke-width="5"/>${many(4, i => `<rect x="82" y="${216 + i * 47}" width="20" height="28" rx="4" fill="#9df3ff"/>`)}`,
        who: { hair: 'bob', coat: ['#2b2f6e', '#120d33', '#160c2e', '#3b1f66'], rim: '#ff8fcf' },
        front: (() => { const roll = dice(43); return many(70, () => { const x = roll() * W, y = roll() * H; return `<path d="M${x} ${y} l-6 34" stroke="#cfeaff" stroke-width="1.6" opacity="${0.12 + roll() * 0.25}"/>`; }); })(),
    }),
    anselm: picture({
        sky: [[0, '#23466f'], [0.6, '#8fb6d6'], [1, '#f6e3cf']], defs: glow('lamp', '#ffcf80'),
        back: `${peaks(53, 520, 330, '#5f86ad', '#f3f8ff')}${peaks(57, 660, 300, '#3a5f88', '#dbe9f7')}${house(430, 470, 110, 330, '#2b4461', '#1b2d45', [[20, 40], [64, 40], [42, 130]])}<rect x="470" y="360" width="30" height="70" fill="#2b4461"/><path d="M462 362 L485 322 L508 362Z" fill="#1b2d45"/>${hills(59, 780, 24, '#eaf2fb')}`,
        who: { hair: 'hood', coat: ['#6b5138', '#31241b', '#4b3726', '#8a6a48'], rim: '#fff0d4' },
        front: (() => { const roll = dice(61); return many(80, () => `<circle cx="${roll() * W}" cy="${roll() * H}" r="${1 + roll() * 3}" fill="#fff" opacity="${0.35 + roll() * 0.55}"/>`); })(),
    }),
    elowen: picture({
        sky: [[0, '#f2b25a'], [0.5, '#e2703a'], [1, '#7a2526']], defs: glow('lamp', '#fff0b8'),
        back: `${light(300, 360, 330)}${many(9, i => `<rect x="${i * 72 - 6}" y="0" width="${16 + (i % 3) * 9}" height="900" fill="#6b2522" opacity="${0.35 + (i % 3) * 0.2}"/>`)}${(() => { const roll = dice(67); return many(90, () => `<circle cx="${roll() * W}" cy="${roll() * 250}" r="${18 + roll() * 40}" fill="${['#c4412b', '#e8792f', '#f3a53c', '#a02c28'][Math.floor(roll() * 4)]}" opacity=".62"/>`); })()}${hills(69, 760, 22, '#6b1f22')}`,
        who: { hair: 'long', coat: ['#2f5a48', '#14302b', '#57200f', '#b4562a'], rim: '#ffe9a8' },
        front: (() => { const roll = dice(71); return many(26, () => { const x = roll() * W, y = 250 + roll() * 620; return `<ellipse cx="${x}" cy="${y}" rx="9" ry="4.5" transform="rotate(${roll() * 180} ${x} ${y})" fill="${['#ffb648', '#e2562f', '#ffd987'][Math.floor(roll() * 3)]}" opacity=".9"/>`; }); })(),
    }),
    theo: picture({
        sky: [[0, '#2c1a16'], [1, '#5c3420']], defs: glow('lamp', '#ffc76a'),
        back: `${(() => { const roll = dice(73); let out = ''; for (let y = 20; y < 860; y += 112) { let x = 0; while (x < W) { const w = 13 + roll() * 20, h = 66 + roll() * 28; out += `<rect x="${x}" y="${y + 96 - h}" width="${w - 2}" height="${h}" rx="2" fill="${['#8c3b2c', '#33604f', '#b5813c', '#33476b', '#6b2f45', '#9a6b45'][Math.floor(roll() * 6)]}" opacity=".85"/>`; x += w; } out += `<rect y="${y + 96}" width="${W}" height="13" fill="#2a1711"/>`; } return out; })()}<rect width="${W}" height="${H}" fill="#1d0f0a" opacity=".35"/>${light(300, 400, 360)}`,
        who: { hair: 'short', coat: ['#3d5a5a', '#182828', '#1a1210', '#4a3326'], tone: '#b77b58', rim: '#ffd795' },
    }),
    wren: picture({
        sky: [[0, '#0b2a2a'], [0.6, '#1f6a53'], [1, '#a8cf7a']], defs: glow('lamp', '#e9ff9c'),
        back: `${light(300, 420, 330)}${pines(81, 560, 8, 360, '#17544a')}${pines(83, 700, 9, 300, '#0e3a35')}${(() => { const roll = dice(87); return many(20, () => { const x = roll() * W, y = 180 + roll() * 560; return light(x, y, 20) + `<circle cx="${x}" cy="${y}" r="3.2" fill="#fbffd6"/>`; }); })()}`,
        who: { hair: 'hood', coat: ['#2f7a58', '#0f332c', '#1c5341', '#3f9a6b'], rim: '#e6ffb0' },
    }),
    sam: picture({
        sky: [[0, '#f0a35e'], [1, '#c4512e']], defs: glow('lamp', '#ffe6b8'),
        back: `${light(300, 380, 340)}<circle cx="300" cy="316" r="190" fill="#ffd79b" opacity=".6"/>`,
        who: { hair: 'short', coat: ['#33406b', '#1a2140', '#1f1a22', '#4b3a3c'], tone: '#d19a78', rim: '#fff0d0' },
    }),
};

/** An inn's room at night, for behind a chat: wide, dark and quiet, so words stay readable on it. */
export const ROOM = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" width="1600" height="1000"><defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#1b1424'], [0.7, '#3a2228'], [1, '#1c1014']])}</linearGradient>
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#16234f'], [1, '#5a5f9a']])}</linearGradient>${glow('lamp', '#ffb04d')}</defs>
    <rect width="1600" height="1000" fill="url(#wall)"/>${many(5, i => `<rect x="${i * 380 - 20}" width="46" height="1000" fill="#160d14"/>`)}<rect y="90" width="1600" height="44" fill="#160d14"/>
    ${[190, 950].map(x => `<path d="M${x - 90} 640 V360 a90 90 0 0 1 180 0 V640Z" fill="url(#night)" stroke="#120a10" stroke-width="18"/><path d="M${x} 270 V640 M${x - 90} 460 H${x + 90}" stroke="#120a10" stroke-width="10"/>${light(x + 30, 380, 60, 'lamp')}`).join('')}
    ${[570, 1330].map(x => `<path d="M${x} 134 V300" stroke="#120a10" stroke-width="7"/>${light(x, 350, 330)}<path d="M${x - 34} 310 h68 l-10 84 h-48Z" fill="#ffd58a"/><path d="M${x - 42} 310 L${x} 276 L${x + 42} 310Z" fill="#120a10"/>`).join('')}
    <path d="M0 800 H1600 V1000 H0Z" fill="#1a0f12"/><path d="M0 800 H1600 V824 H0Z" fill="#54302a"/></svg>`;
