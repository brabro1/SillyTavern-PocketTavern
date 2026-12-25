// Scene view (DESIGN.md → Scene view): the open chat as a scene. The character stands in the chat's background, and the
// story reads a few lines at a time above the message box. The chat itself stays where it is, unseen, so SillyTavern and
// every extension go on working with it. Kept with the chat. Styles in styles/views/scene.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import { iconButton } from '../ui/button.ts';
import { svgIcon } from '../ui/icons.ts';
import { CHAT, CHAT_BACKGROUNDS, EXPRESSION_LAYERS, EXPRESSION_PICTURES, MESSAGE_FORM, STORY_MESSAGE, VERSION_NEXT } from '../st/selectors.ts';
import { shieldFromDrawerAutoClose } from '../st/drawers.ts';
import { readFromChat, saveWithChat } from './chat-store.ts';
import { chatIsWindowed } from '../compat/tauritavern.ts';
import { bringMessage } from './chat-scroll.ts';
import { characterPicture } from './pictures.ts';
import { beatsOf } from './scene-beats.ts';
import { sceneOffered, sceneOptions } from './story-options.ts';
import type { AppDeps } from '../core/deps.ts';

const SOURCE = 'scene';
/** This many beats still get a dash each; longer messages say "3 / 20". */
const MAX_DASHES = 10;
/** About how many letters show at a time (scene-beats.ts). */
const LINES = { few: 110, normal: 210, many: 420 };
/** How far back someone still counts as being in the scene, in messages. */
const CAST_FROM = 12;

/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'context' | 'isWide' | 'motionAllowed'> & { writing: () => boolean; onChange: () => void } = null!;

export function setupScene(supplied: typeof deps) {
    deps = supplied;
}

type Sprite = { label: string; path: string };
type Role = 'lead' | 'left' | 'right';

/** Where the reader is: a message and which of its beats. */
const at = { mes: -1, beat: 0, beats: [] as Element[][], shown: '' };
const parts: { stage: HTMLElement | null; panel: HTMLElement | null; name: HTMLElement | null; text: HTMLElement | null; dashes: HTMLElement | null; back: HTMLElement | null; on: HTMLButtonElement | null; again: HTMLElement | null } = { stage: null, panel: null, name: null, text: null, dashes: null, back: null, on: null, again: null };
const sprites = new Map<string, Promise<Sprite[]>>();
/** The mood each message was given while you were here. */
const moods = new WeakMap<object, string>();
/** Shown as a chat for now (a search, a jump to a message); the chat stays a scene. */
let aside = false;
/** This chat was a scene during this visit: the header keeps the way back to it. */
let known = false;
let chatId = '';
let timer = 0;
/** The chat's messages, however they change (a reply streaming in, an edit, a translation), and SillyTavern's moods. */
let watcher: MutationObserver | null = null;

export const isScene = () => document.documentElement.classList.contains('pt-scene');
/** Whether the header offers the other way to see this chat. */
export const sceneKnown = () => known && sceneOffered() && sceneOptions().button;

/** Whether the open chat shows as a scene: as it was kept with it, or as every chat does. */
const asScene = () => {
    const kept = readFromChat('scene');
    return typeof kept === 'boolean' ? kept : sceneOptions().every;
};

/* -- On and off ---------------------------------------------------------------------------------------- */

/** Turns the open chat into a scene, or back into a chat, and remembers it with the chat. */
export function toggleScene() {
    const on = !isScene();
    aside = false;
    // Kept only when it is not what every chat does anyway.
    if (on !== asScene()) void saveWithChat('scene', on === sceneOptions().every ? undefined : on);
    syncScene();
}

/** Something needs the messages themselves: the scene steps aside until the chat is opened again or it is turned on. */
export function sceneAside() {
    if (!isScene()) return;
    aside = true;
    syncScene();
}

/** Shows the scene, brings it up to date with the chat, or takes it away. Cheap when there is none. */
export function syncScene() {
    if (!deps) return;
    let switched = false;
    const id = deps.active() ? deps.context().getCurrentChatId() ?? '' : '';
    if (id !== chatId) {
        chatId = id;
        aside = false;
        known = false;
        at.mes = -1;
        lastSeen = -1;
        sprites.clear();
        switched = true;
    }
    const saved = !!id && sceneOffered() && asScene();
    known ||= saved;
    const want = saved && !aside;
    const root = document.documentElement;
    if (!want) {
        window.clearTimeout(timer);
        timer = 0;
        watcher?.disconnect();
        watcher = null;
        document.removeEventListener('keydown', onKey, true);
        parts.stage?.remove();
        parts.panel?.remove();
        Object.assign(parts, { stage: null, panel: null, name: null, text: null, dashes: null, back: null, on: null, again: null });
        at.shown = '';
        if (root.classList.contains('pt-scene') || switched) {
            root.classList.remove('pt-scene');
            deps.onChange();
        }
        return;
    }
    if (!parts.panel?.isConnected) build();
    if (parts.text) parts.text.dataset.size = sceneOptions().size;
    if (!root.classList.contains('pt-scene')) {
        root.classList.add('pt-scene');
        deps.onChange();
    }
    refresh();
}

function build() {
    parts.stage?.remove();
    parts.stage = h('div', { id: 'pt-scene', class: 'pt-scene-stage', 'aria-hidden': 'true', onclick: () => void go(1) });
    parts.name = h('div', { class: 'pt-scene-name', dir: 'auto' });
    parts.text = h('div', { class: 'pt-scene-text', dir: 'auto', 'aria-live': 'polite' });
    parts.dashes = h('div', { class: 'pt-scene-dashes', 'aria-hidden': 'true' });
    parts.back = iconButton({ icon: 'chevron-left', label: 'Back a few lines', onClick: event => { event.stopPropagation(); void go(-1); } });
    parts.on = h('button', { type: 'button', class: 'pt-scene-on pt-focus', onclick: event => { event.stopPropagation(); void go(1); } }, [h('span', { text: deps.isWide() ? 'Click to go on' : 'Tap to go on' }), svgIcon('chevron-right', 'pt-scene-on-icon')]);
    parts.again = h('button', { type: 'button', class: 'pt-scene-on pt-focus', onclick: event => { event.stopPropagation(); document.querySelector(VERSION_NEXT)?.click(); } }, [h('span', { text: 'Another version' }), svgIcon('refresh', 'pt-scene-on-icon')]);
    parts.panel = h('section', {
        class: 'pt-scene-panel',
        'aria-label': 'Scene view',
        onclick: event => {
            // A link, a spoiler or selected words are not a tap to go on.
            if ((event.target as Element).closest('a, button, summary, input, audio, video') || getSelection()?.toString()) return;
            void go(1);
        },
    }, [parts.name, parts.text, h('div', { class: 'pt-scene-foot' }, [parts.back, parts.dashes, parts.again, parts.on])]);
    for (const part of [parts.stage, parts.panel]) shieldFromDrawerAutoClose(part);
    document.body.prepend(parts.stage);
    document.querySelector(MESSAGE_FORM)?.before(parts.panel);
    // Before SillyTavern, whose own arrow keys change or write a version of the last reply.
    document.addEventListener('keydown', onKey, true);
    watcher?.disconnect();
    watcher = new MutationObserver(safe(SOURCE, soon));
    const chat = document.querySelector(CHAT);
    if (chat) watcher.observe(chat, { subtree: true, childList: true, characterData: true });
    // SillyTavern's expression pictures change on their own a moment after a reply: a new one fades in over the old.
    for (const layer of document.querySelectorAll(EXPRESSION_LAYERS)) watcher.observe(layer, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-expression'] });
}

const KEYS = new Set(['ArrowLeft', 'ArrowRight', ' ']);

const onKey = safe(SOURCE, (event: KeyboardEvent) => {
    // Cheapest first: this runs for every key you type.
    if (!KEYS.has(event.key) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const focus = document.activeElement;
    const free = !focus || focus === document.body;
    if (!free && !parts.panel?.contains(focus)) return;
    // Space on a button presses it.
    if (event.key === ' ' && !free) return;
    if (document.querySelector('dialog[open]')) return;
    const forward = getComputedStyle(parts.panel!).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    event.preventDefault();
    event.stopPropagation();
    void go(event.key === ' ' || event.key === forward ? 1 : -1);
});

/* -- Reading ------------------------------------------------------------------------------------------- */

/** The next drawn message of the story after this one, or the one before it. */
function beside(mes: Element | null | undefined, step: 1 | -1): Element | null {
    let next = mes ?? null;
    do next = (step > 0 ? next?.nextElementSibling : next?.previousElementSibling) ?? null;
    while (next && !next.matches(STORY_MESSAGE));
    return next;
}
const drawnMessage = (id: number) => document.querySelector(`${CHAT} > .mes[mesid="${id}"]`);
/** The story message before or after one, by its number, whether it is drawn or not; -1 past either end. */
function neighbour(id: number, step: 1 | -1) {
    const { chat } = deps.context();
    let next = id + step;
    while (chat[next]?.is_system) next += step;
    return chat[next] ? next : -1;
}
const idOf = (mes: Element) => Number(mes.getAttribute('mesid'));
const beatsIn = (mes: Element | null | undefined) => {
    const text = mes?.querySelector('.mes_text');
    return text ? beatsOf(text, LINES[sceneOptions().lines]) : [];
};

/** Brings the scene up to date soon, once for everything that comes together (a reply streams in many times a second). */
export function sceneChanged() {
    if (parts.panel) soon();
}

function soon() {
    if (timer) return;
    timer = window.setTimeout(safe(SOURCE, () => {
        timer = 0;
        if (parts.panel) refresh();
    }), 120);
}

/** A version of the last message was swiped in: it is read from its start. */
export function sceneSwiped(id: unknown) {
    if (Number(id) === at.mes) at.beat = 0;
    sceneChanged();
}

function refresh() {
    const end = document.querySelector(CHAT)?.lastElementChild;
    const last = end?.matches(STORY_MESSAGE) ? end : beside(end, -1);
    let newest = last ? idOf(last) : -1;
    // Far back in the chat, TauriTavern may have the newest one off the page: it is still the newest.
    const page = document.querySelector<HTMLElement>(CHAT);
    if (page && newest < lastSeen && chatIsWindowed(page) && deps.context().chat[lastSeen]) newest = lastSeen;
    // The newest message, on opening and when one arrives; a message that is gone gives its place to the newest too.
    if (newest !== lastSeen || at.mes > newest || at.mes < 0) {
        at.mes = newest;
        at.beat = 0;
    }
    lastSeen = newest;
    const shown = drawnMessage(at.mes);
    if (shown) at.beats = beatsIn(shown);
    at.beat = Math.max(0, Math.min(at.beat, at.beats.length - 1));
    draw();
}

/** The newest message the scene has seen. */
let lastSeen = -1;

/** Counts the steps: one that waits for a message gives way to a newer one. */
let steps = 0;

/** A few lines on, or back; over the edge of a message into the next one or the one before, brought in when it is not drawn. */
async function go(step: 1 | -1) {
    const mine = ++steps;
    const chat = chatId;
    const wanted = () => mine === steps && chat === chatId && isScene();
    const beat = at.beat + step;
    if (beat >= 0 && beat < at.beats.length) at.beat = beat;
    else {
        let id = neighbour(at.mes, step);
        let beats: Element[][] = [];
        for (; id >= 0; id = neighbour(id, step)) {
            const mes = drawnMessage(id) ?? await bringMessage(id, wanted);
            if (!mes || !wanted()) return;
            beats = beatsIn(mes);
            if (beats.length) break;
        }
        if (id < 0) return;
        at.mes = id;
        at.beats = beats;
        at.beat = step > 0 ? 0 : beats.length - 1;
    }
    draw();
}

function draw() {
    const { name, text, dashes, back, on, again } = parts;
    if (!name || !text || !dashes || !back || !on || !again) return;
    const context = deps.context();
    const message = context.chat[at.mes];
    const newest = at.mes === lastSeen;
    const lastBeat = at.beat >= at.beats.length - 1;
    const writing = newest && deps.writing() && lastBeat;
    name.textContent = message?.name ?? '';
    name.classList.toggle('pt-scene-name--you', !!message?.is_user);
    const blocks = at.beats[at.beat] ?? [];
    const html = blocks.map(block => block.outerHTML).join('');
    const key = `${at.mes}/${at.beat}`;
    if (at.shown !== `${key} ${html}`) {
        const moved = !at.shown.startsWith(`${key} `);
        at.shown = `${key} ${html}`;
        text.replaceChildren(...blocks.map(block => block.cloneNode(true)));
        if (moved) {
            text.scrollTop = 0;
            if (deps.motionAllowed()) text.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
        }
    }
    const total = at.beats.length;
    if (total > MAX_DASHES) dashes.replaceChildren(h('span', { class: 'pt-scene-count', raw: `${at.beat + 1} / ${total}` }));
    else dashes.replaceChildren(...(total > 1 ? at.beats.map((_, i) => h('span', { class: `pt-scene-dash${i <= at.beat ? ' pt-scene-dash--on' : ''}` })) : []));
    back.hidden = at.beat === 0 && neighbour(at.mes, -1) < 0;
    // (A first message has one only when the character was given others.)
    again.hidden = !(newest && lastBeat && !deps.writing() && message && !message.is_user && (at.mes > 0 || (message.swipes?.length ?? 0) > 1));
    on.hidden = lastBeat && newest && !writing;
    on.disabled = writing;
    text.setAttribute('aria-busy', String(writing));
    on.classList.toggle('pt-scene-on--writing', writing);
    on.firstElementChild!.textContent = t(writing ? 'Writing…' : deps.isWide() ? 'Click to go on' : 'Tap to go on');
    void dress(message);
}

/* -- The stage ----------------------------------------------------------------------------------------- */

const bare = (file: string) => file.replace(/\.[^.]+$/, '');

/** Whose avatar file a message was written under. */
function avatarOf(message: StMessage | undefined) {
    const context = deps.context();
    if (!message || message.is_user || message.is_system) return '';
    if (context.groupId) return String(message.original_avatar ?? context.characters.find(character => character.name === message.name)?.avatar ?? '');
    return context.characters[context.characterId as number]?.avatar ?? '';
}

/** SillyTavern's expression pictures for a character: their folder is their name, or the one set for them. */
function spritesOf(avatar: string): Promise<Sprite[]> {
    const context = deps.context();
    const settings = context.extensionSettings;
    const own = (settings.expressionOverrides as { name: string; path?: string }[] | undefined)?.find(item => item.name === bare(avatar))?.path;
    const folder = own || context.characters.find(character => character.avatar === avatar)?.name || '';
    if (!folder) return Promise.resolve([]);
    let list = sprites.get(folder);
    if (!list) {
        list = fetch(`/api/sprites/get?name=${encodeURIComponent(folder)}`).then(async response => (response.ok ? await response.json() as Sprite[] : [])).catch(() => []);
        sprites.set(folder, list);
    }
    return list;
}

/** The mood SillyTavern's Expressions extension shows for this character right now. */
function moodNow(avatar: string) {
    // (While one fades into the next both are there; the newer comes last.)
    const pictures = [...document.querySelectorAll(EXPRESSION_PICTURES)].reverse();
    const group = pictures.find(picture => (picture.closest('[data-avatar]') as HTMLElement | null)?.dataset.avatar === avatar);
    return ((group ?? (deps.context().groupId ? null : pictures[0])) as HTMLElement | null)?.dataset.expression ?? '';
}

/** Who a picture is of, and which picture: one of their expressions, or their own. */
async function pictureOf(avatar: string, message: StMessage | undefined): Promise<{ src: string; sprite: boolean }> {
    const list = await spritesOf(avatar);
    if (!list.length) return { src: characterPicture(avatar), sprite: false };
    const context = deps.context();
    // SillyTavern only says the mood of the newest reply; older ones keep what they had while you were here.
    const newest = message && context.chat.findLast(item => !item.is_user && !item.is_system && avatarOf(item) === avatar) === message;
    if (newest && moodNow(avatar)) moods.set(message, moodNow(avatar));
    const fallback = String((context.extensionSettings.expressions as { fallback_expression?: string } | undefined)?.fallback_expression ?? '');
    const wanted = [message ? moods.get(message) : '', fallback, 'neutral', 'joy'].filter(Boolean);
    const found = wanted.map(label => list.find(sprite => sprite.label === label)).find(Boolean) ?? list[0];
    return { src: found.path, sprite: true };
}

/** Everyone in the scene: who speaks in the middle, and on a wide screen up to two who spoke lately beside them. */
function cast(message: StMessage | undefined): [string, StMessage | undefined, Role][] {
    const context = deps.context();
    const until = context.chat.slice(0, at.mes + 1);
    const lead = message && !message.is_user ? message : until.findLast(item => avatarOf(item)) ?? context.chat.find(item => avatarOf(item));
    const star = avatarOf(lead) || (context.groupId ? '' : context.characters[context.characterId as number]?.avatar ?? '');
    if (!star || star === 'none') return [];
    const out: [string, StMessage | undefined, Role][] = [[star, lead, 'lead']];
    if (!context.groupId || !deps.isWide() || !sceneOptions().others) return out;
    for (const item of until.slice(-CAST_FROM).reverse()) {
        const avatar = avatarOf(item);
        if (avatar && !out.some(([known]) => known === avatar)) out.push([avatar, item, out.length === 1 ? 'left' : 'right']);
        if (out.length === 3) break;
    }
    return out;
}

/** The chat's background picture when it shows (html.pt-glass), as the CSS SillyTavern set, or ''. */
function backgroundPicture() {
    if (!document.documentElement.classList.contains('pt-glass')) return '';
    for (const selector of CHAT_BACKGROUNDS) {
        const image = document.querySelector(selector)?.style.backgroundImage ?? '';
        if (/url\(/.test(image) && !/__transparent/.test(image)) return image;
    }
    return '';
}

let dressing = 0;

/** Puts the right people in the scene. A picture that changes fades over the one before it. */
async function dress(message: StMessage | undefined) {
    const turn = ++dressing;
    const people = await Promise.all(cast(message).map(async ([avatar, said, role]) => ({ avatar, role, ...(await pictureOf(avatar, said)) })));
    const stage = parts.stage;
    if (turn !== dressing || !stage) return;
    const { back: kind } = sceneOptions();
    const backdrop = kind === 'chat' ? backgroundPicture() : '';
    const lead = people.find(person => person.role === 'lead');
    // With no background of its own, the scene is the character's picture, large and out of focus.
    const behind = kind === 'plain' ? '' : backdrop || (lead ? `url("${lead.sprite ? `/characters/${encodeURIComponent(lead.avatar)}` : lead.src}")` : '');
    let back = stage.querySelector('.pt-scene-back');
    if (!back) stage.prepend(back = h('div', { class: 'pt-scene-back' }));
    if (back.dataset.image !== behind) {
        back.dataset.image = behind;
        back.style.backgroundImage = behind;
    }
    back.classList.toggle('pt-scene-back--soft', !backdrop);
    const keep = new Set<Element>();
    for (const person of people) {
        const same = [...stage.querySelectorAll('.pt-scene-person')].find(item => item.dataset.who === person.avatar && !item.classList.contains('pt-scene-person--out'));
        const kind = `pt-scene-person pt-scene-person--${person.role}${person.sprite ? '' : ' pt-scene-person--portrait'}`;
        if (same?.dataset.src === person.src) {
            if (same.className !== kind) same.className = kind;
            keep.add(same);
            continue;
        }
        const img = h('img', { src: person.src, alt: '', decoding: 'async' });
        const next = h('div', { class: kind, 'data-who': person.avatar, 'data-src': person.src }, [img]);
        // Seen only once it is there, over the old one, which leaves after.
        const there = await img.decode().then(() => true, () => false);
        if (turn !== dressing || !parts.stage) return;
        if (!there) continue;
        stage.append(next);
        keep.add(next);
        if (deps.motionAllowed()) next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    }
    for (const person of stage.querySelectorAll('.pt-scene-person')) {
        if (keep.has(person) || person.classList.contains('pt-scene-person--out')) continue;
        person.classList.add('pt-scene-person--out');
        window.setTimeout(safe(SOURCE, () => person.remove()), deps.motionAllowed() ? 260 : 0);
    }
}
