// Fills an EMPTY test SillyTavern for the README's screenshots: chats with Seraphina, SillyTavern's own example character,
// who leads every picture, and a few made-up people around her, drawn in showcase-art.mjs. It stops if it finds others.
//   ST_URL=http://127.0.0.1:8131 CHROME_CHANNEL=chrome node showcase.mjs
// screenshots.mjs runs it by itself when the people are missing.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { PICTURES } from './showcase-art.mjs';

const DAY = 86400000;

const PEOPLE = [
    {
        id: 'seraphina', title: 'The glade at night', name: 'Seraphina', days: 0,
        first: '*The first thing you notice is the light: lanterns, dozens of them, hung in the dark between the trees. A woman with long pink hair is sitting beside you.* "You\'re awake. Slowly, now. You\'re safe here."',
        lines: [
            ['me', '"Where am I?" *I try to sit up.* "There was something on the path behind me."'],
            ['them', '"In my glade. It can\'t follow you past the lanterns." *Seraphina puts a warm cup in your hands and waits until you hold it.* "I closed the worst of the cuts. The rest needs sleep, not magic."'],
            ['me', '"You did all that for a stranger?"'],
            ['them', '*She laughs, quietly, as if it surprises her.* "You told me your name before you fainted, Sam. That makes you a guest."\n\n*Far off, one of the lanterns goes out. Her smile stays, but she turns to look.* "Drink your tea. I\'ll be right back."'],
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

/** What the chat with Seraphina already knows: its recap, what is remembered, the scene, and a few texts. */
const KEPT = {
    recap: { upTo: 5, text: 'Sam was chased through the forest of Eldoria and woke in Seraphina\'s glade, a clearing ringed with lanterns that keeps the beasts out. She had closed the worst of the cuts and sat up all night.\n\nShe calls Sam a guest and will hear nothing about owing her. Just now one of the lanterns went out, and she has gone to see why.' },
    memory: {
        from: 0, upTo: 5, waiting: [],
        items: [
            { id: 'm1', kind: 'people', name: 'Seraphina', text: 'guards the forest and heals with magic, but it tires her', at: 3 },
            { id: 'm2', kind: 'people', name: 'Sam', text: 'came through the forest alone, still weak from the cuts', at: 3 },
            { id: 'm3', kind: 'promises', name: '', text: 'She promised to come right back.', at: 5 },
            { id: 'm4', kind: 'events', name: '', text: 'Something followed Sam to the edge of the glade.', at: 2 },
            { id: 'm5', kind: 'events', name: '', text: 'One of the lanterns has gone out.', at: 5 },
        ],
    },
    now: { where: 'The glade, under the lanterns', when: 'Late at night', people: [{ name: 'Seraphina', doing: 'at the edge of the trees' }], you: 'resting, a warm cup in your hands', carry: '', between: 'a guest, not a stranger', at: 5 },
};
const TEXTS = [
    [false, 'are you still awake?'], [false, 'you should be asleep'], [true, 'I was. Then a lantern went out'],
    [false, 'only the wind'], [false, 'I lit it again'], [true, 'You\'re a terrible liar'],
    [false, 'I know'], [false, 'stay inside the light tonight'], [false, 'I\'m bringing more tea'],
];

const LORE = [
    ['Eldoria', 'eldoria, forest, wood', 'An old forest that was peaceful until the Shadowfangs came. Its trees remember everyone who walked under them.'],
    ['The glade', 'glade, refuge, safe', 'Seraphina\'s home: a clearing ringed with lanterns. Nothing that means harm can cross the light.'],
    ['Shadowfangs', 'shadowfang, beast, monster', 'Beasts that hunt at the edge of the glade. They were deer once, and Seraphina has not given up on them.'],
    ['The lanterns', 'lantern, light', 'Forty of them. Each holds a little of Seraphina\'s strength, so she feels it when one goes out.'],
    ['Healing', 'heal, magic, power', 'Her magic closes wounds but cannot replace sleep. Every healing costs her a night\'s rest.'],
    ['The tea', 'tea, cup', 'Moonpetal and honey. It tastes like the last place you felt at home.'],
    ['The north path', 'path, road', 'The only way out. It is shorter by day.'],
    ['Visitors', 'guest, stranger', 'She counts anyone who gives a name as a guest, and guests are under her protection.'],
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
    for (const [id, svg] of Object.entries(PICTURES)) {
        const [width, height] = [600, 900];
        await artist.setViewportSize({ width, height });
        await artist.setContent(`<body style="margin:0"><img style="display:block;width:${width}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`);
        await artist.waitForFunction(() => document.images[0].complete);
        drawn[id] = (await artist.screenshot({ scale: 'css' })).toString('base64');
    }
    await studio.close();
    await page.evaluate(async ({ people, kept, texts, lore, drawn, day }) => {
        const context = SillyTavern.getContext();
        const strangers = context.characters.filter(one => !people.some(mine => mine.name === one.name));
        if (strangers.length) throw new Error(`This SillyTavern has characters of its own (${strangers.length}). Use an empty test copy.`);
        const file = (id, name) => new File([Uint8Array.from(atob(drawn[id]), letter => letter.charCodeAt(0))], name, { type: 'image/png' });
        const post = async (url, body) => {
            const form = body instanceof FormData;
            const response = await fetch(url, { method: 'POST', headers: context.getRequestHeaders({ omitContentType: form }), body: form ? body : JSON.stringify(body) });
            if (!response.ok) throw new Error(`${url}: ${response.status}`);
            return response;
        };
        const now = Date.now();
        for (const one of [...people].reverse()) {
            // Seraphina is already here; the others are made.
            const lead = context.characters.find(other => other.name === 'Seraphina');
            if (one.id === 'seraphina' && !lead) throw new Error('Seraphina, SillyTavern\'s example character, is missing.');
            const form = new FormData();
            const fields = { ch_name: one.name, file_name: one.id, description: one.about, first_mes: one.first, tags: one.tags, fav: String(one.fav), creator: 'Pocket Tavern' };
            for (const [name, value] of Object.entries(fields)) form.append(name, value ?? '');
            if (one.id !== 'seraphina') form.append('avatar', file(one.id, 'avatar.png'));
            const avatar = one.id === 'seraphina' ? lead.avatar : await (await post('/api/characters/create', form)).text();
            const end = now - one.days * day;
            const all = [['them', one.first], ...one.lines];
            const chat = all.map(([who, mes], i) => ({
                name: who === 'me' ? 'Sam' : one.name, is_user: who === 'me', is_system: false, mes, send_date: new Date(end - (all.length - i) * 140000).toISOString(),
                extra: who === 'me' ? {} : { api: 'openai', model: 'Mistral Large' },
            }));
            const keep = one.id === 'seraphina' ? { pocket_tavern: { ...kept, texts: { [avatar]: texts.map(([me, text], i) => ({ me, text, at: end - (texts.length - i) * 60000, story: 5 })) } } } : {};
            await post('/api/chats/save', { ch_name: one.name, avatar_url: avatar, file_name: one.title, force: true, chat: [{ user_name: 'Sam', character_name: one.name, chat_metadata: keep }, ...chat] });
            await post('/api/characters/edit-attribute', { avatar_url: avatar, ch_name: one.name, field: 'chat', value: one.title });
        }
        await post('/api/worldinfo/edit', { name: 'Eldoria', data: { entries: Object.fromEntries(lore.map(([comment, key, content], uid) => [uid, { uid, key: key.split(', '), keysecondary: [], comment, content, constant: uid === 0, selective: true, order: 100 - uid, position: 0, disable: uid === 6, displayIndex: uid, probability: 100, useProbability: true, depth: 4, addMemo: true }])) } });
        await post('/api/worldinfo/edit', { name: 'Harbour town', data: { entries: { 0: { uid: 0, key: ['fog'], keysecondary: [], comment: 'The fog', content: 'It comes in at six and pays no toll.', order: 100, position: 0 } } } });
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
    console.log('The showcase are in.');
}
