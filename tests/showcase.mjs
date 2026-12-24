// Fills an EMPTY test SillyTavern with made-up people, chats and a lorebook, for the README's screenshots. The pictures
// are drawn in showcase-art.mjs. It stops if it finds characters it did not make (SillyTavern's own Seraphina aside).
//   ST_URL=http://127.0.0.1:8131 CHROME_CHANNEL=chrome node showcase.mjs
// screenshots.mjs runs it by itself when the people are missing.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { PICTURES, ROOM } from './showcase-art.mjs';

const DAY = 86400000;

const PEOPLE = [
    {
        id: 'maren', title: 'The seventh room', name: 'Maren Holt', tags: 'Fantasy, Mystery, Inn', fav: true, days: 0,
        about: 'Maren Holt, 34, keeps the Last Lantern, the only inn on the north road. She remembers every guest and every debt.\n\nShe talks little, listens to everything, and never asks the question she wants answered. She lost a brother to the pass five winters ago and has lit a lamp in his window every night since.',
        personality: 'Dry, watchful, generous when nobody is looking. Changes the subject when someone thanks her.',
        scenario: 'A storm has closed the pass. {{user}} is the only guest, and somebody has left a brass key on the bar.',
        first: '*The door slams behind you and the storm goes quiet. A woman looks up from the bar, a cloth over one shoulder.* "You\'re the first in three days. Sit by the fire before you fall down."',
        lines: [
            ['me', '"Is the pass still closed?" *I pull off my gloves and hold my hands to the fire.*'],
            ['them', '"Closed since Tuesday." *She sets a bowl of stew in front of you and does not ask for money.* "Snow took the bridge. You\'ll be here a while, so you may as well tell me your name."'],
            ['me', '"Sam. And that key on the bar, is it yours?"'],
            ['them', '*Her hand stops halfway to the key.* "No. It was there when I came down this morning. The door was locked, and there\'s no snow on the floor."\n\n*She turns it over. The number on it is worn, but you can read it: seven.* "We only have six rooms."'],
        ],
    },
    {
        id: 'marrick', title: 'Fog on the pier', name: 'Marrick Vale', tags: 'Mystery, Sea', fav: true, days: 0.2,
        about: 'The harbour master of a town that is mostly fog. He keeps the light, the books, and other people\'s secrets.',
        first: '*The lamp turns above you, slow as breathing.* "Nobody lands here by accident," Marrick says. "So who sent you?"',
        lines: [['me', '"Nobody sent me. I followed the light."'], ['them', '"That\'s the trouble with it," *he says, and he bolts the door behind you.* "It works on everyone."']],
    },
    {
        id: 'iris', title: 'A star that counts', name: 'Iris Calloway', tags: 'Science fiction, Space', fav: true, days: 1,
        about: 'An astronomer who has found a star that answers.',
        first: '"Don\'t touch the dial," *Iris says without looking round.* "It took me nine years to get it to hold still."',
        lines: [['me', '"What am I looking at?"'], ['them', '"A star that blinks back. Watch. I send two pulses…" *She holds her breath.* "…and there. Three. It has learned to count."']],
    },
    {
        id: 'juno', title: 'Next Thursday', name: 'Juno Park', tags: 'Cyberpunk, Modern', fav: false, days: 1.3,
        about: 'Courier, night shift. Knows every rooftop between the river and the arcology.',
        first: '*Rain runs off her jacket and onto your floor.* "Package for you. I wouldn\'t open it near a window."',
        lines: [['me', '"Who is it from?"'], ['them', '"That\'s the fun part." *Juno grins and taps the label.* "It says it\'s from you. Dated next Thursday."']],
    },
    {
        id: 'soraya', title: 'The red valve', name: 'Captain Soraya Finch', tags: 'Adventure, Steampunk', fav: true, days: 2,
        about: 'Captain of the Second Chance, an airship held together by rope, luck and unpaid bills.',
        first: '"Three rules on my ship," *the captain says.* "Don\'t touch the red valve. Don\'t feed the gull. Don\'t fall off."',
        lines: [['me', '"What does the red valve do?"'], ['them', '"Nobody who found out has been able to tell us." *She throws you a coat.* "Up you get. Weather\'s coming."']],
    },
    {
        id: 'elowen', title: 'First snow', name: 'Elowen Ashgrove', tags: 'Fantasy, Forest', fav: false, days: 3,
        about: 'Keeper of a wood where it is always the last week of autumn.',
        first: '*Leaves fall upward around her.* "You\'re early," Elowen says. "Or very, very late."',
        lines: [['me', '"Late for what?"'], ['them', '"For the first snow. It has been waiting for someone to notice it."']],
    },
    {
        id: 'anselm', title: 'Dishes at midnight', name: 'Brother Anselm', tags: 'Historical, Mystery', fav: false, days: 5,
        about: 'A monk with a warm kitchen, a cold library and one locked door.',
        first: '"Eat first," *Brother Anselm says, putting bread in your hands.* "Confess later. It goes better in that order."',
        lines: [['me', '"I have nothing to confess."'], ['them', '"Then you may help me with the dishes, which is worse."']],
    },
    {
        id: 'theo', title: 'Blue cover, no author', name: 'Theo Brandt', tags: 'Modern, Slice of life', fav: false, days: 6,
        about: 'Runs a second-hand bookshop and is slowly losing it to the cat.',
        first: '"We\'re closed," *says the man on the ladder,* "but the cat likes you, so apparently we\'re open."',
        lines: [['me', '"I\'m looking for a book I read as a child."'], ['them', '"Blue cover, no author, last page missing?" *He is already climbing down.* "You\'re the third this week."']],
    },
    {
        id: 'wren', title: 'The path lies', name: 'Wren of the Hollow', tags: 'Fantasy, Adventure', fav: false, days: 8,
        about: 'A guide who knows every path in the Hollow except the one out.',
        first: '*One of the lights ahead moves, and becomes a lantern.* "Stay on the moss," a voice says. "The path lies."',
        lines: [['me', '"How do I know you don\'t?"'], ['them', '"You don\'t." *She sounds pleased.* "Good question, though. Most people ask it much later."']],
    },
];

/** What the chat with Maren already knows: its recap, what is remembered, the scene, and a few texts. */
const KEPT = {
    recap: { upTo: 5, text: 'Sam reached the Last Lantern in a storm, on foot and half frozen. Maren Holt, who keeps the inn, gave them stew and asked for nothing.\n\nThe pass has been closed since Tuesday, when the snow took the bridge. Nobody has come or gone for three days. This morning a brass key lay on the bar. It is marked with a seven, and the inn has six rooms.' },
    memory: {
        from: 0, upTo: 5, waiting: [],
        items: [
            { id: 'm1', kind: 'people', name: 'Maren Holt', text: 'keeps the inn; lights a lamp for her brother every night', at: 1 },
            { id: 'm2', kind: 'people', name: 'Sam', text: 'came over the north road on foot, alone', at: 2 },
            { id: 'm3', kind: 'promises', name: '', text: 'Sam owes Maren for the stew. She will not name a price.', at: 3 },
            { id: 'm4', kind: 'events', name: '', text: 'The snow took the bridge on Tuesday, so nobody can leave.', at: 3 },
            { id: 'm5', kind: 'events', name: '', text: 'A key marked seven appeared in a locked inn with six rooms.', at: 5 },
        ],
    },
    now: { where: 'The Last Lantern, by the fire', when: 'Thursday, after dark', people: [{ name: 'Maren', doing: 'holding the brass key' }], you: 'thawing out, still in a wet coat', carry: '', between: 'careful, but curious', at: 5 },
};
const TEXTS = [
    [false, 'are you awake'], [false, 'I heard something on the stairs'], [true, 'I thought that was you'],
    [false, 'I am in the kitchen'], [false, 'with the door shut'], [true, 'Stay there. I\'m bringing the key.'],
    [false, 'bring the lamp too'], [false, 'and Sam'], [false, 'count the doors on your way down'],
];

const LORE = [
    ['The Last Lantern', 'last lantern, inn, bar', 'The only inn on the north road. Six rooms, one kitchen, and a cellar Maren keeps locked. A lamp burns in the attic window every night.'],
    ['The brass key', 'key, seven', 'An old brass key marked with a seven. It is always a little warm. It fits no lock in the inn, as far as Maren knows.'],
    ['The north road', 'road, pass, bridge', 'Closed from the first snow to the thaw. Travellers say the road is longer going home.'],
    ['Maren\'s brother', 'brother, tobias', 'Tobias Holt walked into the pass five winters ago to fetch a doctor. Maren speaks of him in the present tense.'],
    ['Room seven', 'room seven, seventh', 'There is no room seven. The stairs creak outside it at night.'],
    ['The storm', 'storm, snow', 'It has not moved for three days. It has a middle, and the inn is in it.'],
    ['Old coins', 'coin, pay, price', 'Maren takes old coins, news, or work. She refuses silver and does not say why.'],
    ['The ferryman', 'ferry, river', 'He crosses only when the river is loud. He knew Tobias.'],
];

/** Skips SillyTavern's and Pocket Tavern's first steps, which wait for someone to answer. Call it before opening the page. */
export const skipFirstSteps = page => page.route('**/api/settings/get', async route => {
    const response = await route.fetch();
    const body = await response.json();
    body.settings = JSON.stringify({ ...JSON.parse(body.settings), firstRun: false, username: 'Sam' });
    await route.fulfill({ response, json: body });
});

/** Adds the people, their chats, the lorebook, the persona and the background to the SillyTavern open in `page`. */
export async function seed(page) {
    const drawn = {};
    const studio = await page.context().browser().newContext();
    const artist = await studio.newPage();
    for (const [id, svg] of Object.entries({ ...PICTURES, room: ROOM })) {
        const [width, height] = id === 'room' ? [1600, 1000] : [600, 900];
        await artist.setViewportSize({ width, height });
        await artist.setContent(`<body style="margin:0"><img style="display:block;width:${width}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`);
        await artist.waitForFunction(() => document.images[0].complete);
        drawn[id] = (await artist.screenshot({ type: id === 'room' ? 'jpeg' : 'png', scale: 'css' })).toString('base64');
    }
    await studio.close();
    await page.evaluate(async ({ people, kept, texts, lore, drawn, day }) => {
        const context = SillyTavern.getContext();
        const strangers = context.characters.filter(one => one.name !== 'Seraphina' && !people.some(mine => mine.name === one.name));
        if (strangers.length) throw new Error(`This SillyTavern has characters of its own (${strangers.length}). Use an empty test copy.`);
        const file = (id, name, type = 'image/png') => new File([Uint8Array.from(atob(drawn[id]), letter => letter.charCodeAt(0))], name, { type });
        const post = async (url, body) => {
            const form = body instanceof FormData;
            const response = await fetch(url, { method: 'POST', headers: context.getRequestHeaders({ omitContentType: form }), body: form ? body : JSON.stringify(body) });
            if (!response.ok) throw new Error(`${url}: ${response.status}`);
            return response;
        };
        const now = Date.now();
        for (const one of [...people].reverse()) {
            const form = new FormData();
            const fields = { ch_name: one.name, file_name: one.id, description: one.about, personality: one.personality ?? '', scenario: one.scenario ?? '', first_mes: one.first, tags: one.tags, fav: String(one.fav), world: one.id === 'maren' ? 'The north road' : '', creator: 'Pocket Tavern' };
            for (const [name, value] of Object.entries(fields)) form.append(name, value);
            form.append('avatar', file(one.id, 'avatar.png'));
            const avatar = await (await post('/api/characters/create', form)).text();
            const end = now - one.days * day;
            const all = [['them', one.first], ...one.lines];
            const chat = all.map(([who, mes], i) => ({
                name: who === 'me' ? 'Sam' : one.name, is_user: who === 'me', is_system: false, mes, send_date: new Date(end - (all.length - i) * 140000).toISOString(),
                extra: who === 'me' ? {} : { api: 'openai', model: 'Mistral Large' },
            }));
            const keep = one.id === 'maren' ? { pocket_tavern: { ...kept, texts: { [avatar]: texts.map(([me, text], i) => ({ me, text, at: end - (texts.length - i) * 60000, story: 5 })) } } } : {};
            await post('/api/chats/save', { ch_name: one.name, avatar_url: avatar, file_name: one.title, force: true, chat: [{ user_name: 'Sam', character_name: one.name, chat_metadata: keep }, ...chat] });
            await post('/api/characters/edit-attribute', { avatar_url: avatar, ch_name: one.name, field: 'chat', value: one.title });
        }
        await post('/api/worldinfo/edit', { name: 'The north road', data: { entries: Object.fromEntries(lore.map(([comment, key, content], uid) => [uid, { uid, key: key.split(', '), keysecondary: [], comment, content, constant: uid === 0, selective: true, order: 100 - uid, position: 0, disable: uid === 7, displayIndex: uid, probability: 100, useProbability: true, depth: 4, addMemo: true }])) } });
        await post('/api/worldinfo/edit', { name: 'Harbour town', data: { entries: { 0: { uid: 0, key: ['fog'], keysecondary: [], comment: 'The fog', content: 'It comes in at six and pays no toll.', order: 100, position: 0 } } } });
        const room = new FormData();
        room.append('avatar', file('room', 'The Last Lantern.jpg', 'image/jpeg'));
        await post('/api/backgrounds/upload', room);
        const face = new FormData();
        face.append('avatar', file('sam', 'sam.png'));
        face.append('overwrite_name', 'sam.png');
        await post('/api/avatars/upload', face);
        const power = context.powerUserSettings;
        power.personas = { ...power.personas, 'sam.png': 'Sam' };
        power.persona_descriptions = { ...power.persona_descriptions, 'sam.png': { description: 'A traveller with cold hands and too many questions.', position: 0 } };
        power.default_persona = 'sam.png';
        await (await import('/script.js')).saveSettings();
    }, { people: PEOPLE, kept: KEPT, texts: TEXTS, lore: LORE, drawn, day: DAY });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
    const page = await browser.newPage();
    await skipFirstSteps(page);
    await page.goto(process.env.ST_URL ?? 'http://127.0.0.1:8131');
    await page.waitForFunction(() => globalThis.SillyTavern?.getContext?.().characters.length, null, { timeout: 60000 });
    await seed(page);
    await browser.close();
    console.log('The showcase people are in.');
}
