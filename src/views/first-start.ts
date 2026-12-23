// The first start (DESIGN.md → First start): three small steps to a first chat, on a screen of its own. Which AI, who you are,
// who to meet. Styles in styles/views/first-start.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { cleanKey, ownerOf, provider } from '../features/providers.ts';
import { avatar } from '../ui/avatar.ts';
import { button, iconButton, setBusy } from '../ui/button.ts';
import { notice } from '../ui/feedback.ts';
import { formField, textField } from '../ui/field.ts';
import { svgIcon } from '../ui/icons.ts';
import { listGroup, listRow } from '../ui/list.ts';
import { pickCard } from '../ui/picks.ts';

type Program = { name: string; address: string; models: string[] };
type Row = { title: string; value: string; pick: () => void };
type Someone = { avatar: string; name: string; picture: string };

export type StartActions = {
    /** The connection as it is now: who with, and rows such as the model. */
    ai: () => { connected: boolean; name: string; rows: Row[] };
    knows: (provider: string) => boolean;
    /** It moved to another step or page inside. */
    moved: () => void;
    pickProvider: (now: string, done: (id: string) => void) => void;
    connectKey: (provider: string, key: string) => Promise<'ok' | 'refused' | 'silent'>;
    findPrograms: () => Promise<Program[]>;
    connectProgram: (address: string) => Promise<'ok' | 'nothing' | 'empty'>;
    fullAddress: (typed: string) => string;
    connectHorde: () => Promise<boolean>;
    openSite: (url: string) => void;
    /** You, as SillyTavern knows you now. */
    me: () => Promise<{ avatar: string; name: string; about: string; picture: string }>;
    choosePicture: (done: (url: string) => void) => void;
    saveMe: (me: { avatar: string; name: string; about: string; picture: string }) => Promise<unknown>;
    people: () => Someone[];
    make: (() => void) | null;
    bring: (from: 'file' | 'link') => void;
    talk: (avatar: string) => void;
    close: () => void;
};

type Way = '' | 'key' | 'computer' | 'none';
const fresh = () => ({
    step: 1, way: '' as Way, key: '', owner: '', busy: '' as '' | 'key' | 'find' | 'address' | 'horde' | 'me', problem: '',
    programs: null as Program[] | null, address: '', me: null as { avatar: string; name: string; about: string; picture: string } | null, changed: false, who: '',
});
let view = fresh();
export const startAgain = () => { view = fresh(); };

/** How many steps back there are inside it. */
export const startDepth = () => view.step - 1 + (view.step === 1 && view.way ? 1 : 0);

/** One step back inside it. False on its first page. */
export function backInStart() {
    if (view.busy) return true;
    if (view.step > 1) view.step--;
    else if (view.way) Object.assign(view, { way: '', problem: '', key: '' });
    else return false;
    return true;
}

/** Somebody new was brought in: they are the one to meet. */
export function meet(who: string) {
    view.who = who;
}

const STEPS = ['Your AI', 'You', 'Who to meet'];

export function fillStart(root: HTMLElement, actions: StartActions, logo: string) {
    const draw = () => { if (root.isConnected) fillStart(root, actions, logo); };
    const go = (change: Partial<typeof view>) => {
        Object.assign(view, change);
        draw();
        root.querySelector('.pt-start-body')?.scrollTo(0, 0);
        actions.moved();
    };
    /** Does something that takes a moment. */
    const during = async (busy: typeof view.busy, work: () => Promise<string>) => {
        go({ busy, problem: '' });
        let problem: string;
        try {
            problem = await work();
        } catch (error) {
            console.warn('[Pocket Tavern]', 'First start: that did not work.', error);
            problem = 'That did not work. Try again.';
        }
        // The key is SillyTavern's to keep now.
        go({ busy: '', problem, ...(problem ? {} : { way: '', key: '' }) });
    };
    const choice = (icon: string, title: string, subtitle: string, onClick: () => void) => listRow({ title, subtitle, icon, onClick });
    const heading = (text: string, lead: string) => h('div', { class: 'pt-start-heading' }, [
        h('div', { class: 'pt-start-question', role: 'heading', 'aria-level': '2', text }),
        h('p', { class: 'pt-start-lead', text: lead }),
    ]);
    const problem = () => (view.problem ? h('div', { class: 'pt-start-problem' }, [notice({ status: 'warn', text: view.problem })]) : null);
    const main = (label: string, onClick: () => void, busy = false, disabled = false) => {
        const node = button({ label, kind: 'primary', onClick, disabled });
        if (busy) setBusy(node, true);
        return node;
    };

    /* -- 1. Your AI -- */

    const site = (id: string, title: string, subtitle: string, icon: string) => choice(icon, title, subtitle, () => {
        actions.openSite(provider(id)!.site);
        go({ way: 'key', owner: id });
    });

    const ways: Record<Way, () => (Node | null)[]> = {
        '': () => {
            const now = actions.ai();
            if (now.connected) return [
                heading('Your AI is ready', 'You can change it any time under AI.'),
                listGroup({ rows: [
                    listRow({ title: 'Connected', subtitle: now.name || undefined, icon: 'check', end: 'none' }),
                    ...now.rows.map(row => listRow({ title: row.title, end: 'picker', value: row.value, onClick: row.pick })),
                ] }),
                listGroup({ header: 'Use another one', rows: [
                    choice('key', 'I have a key', 'Paste it, and we find out whose it is', () => go({ way: 'key', owner: '' })),
                    choice('desktop', 'It runs on a computer', 'KoboldCpp, LM Studio, Ollama and others', () => go({ way: 'computer' })),
                ] }),
            ];
            return [
                heading('Where does your AI come from?', 'The AI writes for your characters. Pocket Tavern is where you talk to them.'),
                listGroup({ rows: [
                    choice('key', 'I have a key', 'Paste it, and we find out whose it is', () => go({ way: 'key', owner: '' })),
                    choice('desktop', 'It runs on a computer', 'KoboldCpp, LM Studio, Ollama and others', () => go({ way: 'computer' })),
                    choice('signpost', "I don't have one yet", 'See what there is, and what it costs', () => go({ way: 'none' })),
                ] }),
            ];
        },
        key: () => {
            const owner = view.owner || ownerOf(view.key);
            const key = textField({ value: view.key, placeholder: 'Paste your key here', onEnter: () => connect(), onInput: value => {
                const before = view.owner || ownerOf(view.key);
                view.key = value;
                // A key that names its owner wins over the one chosen before.
                view.owner = ownerOf(value) || view.owner;
                if ((view.owner || ownerOf(value)) !== before) {
                    draw();
                    const field = root.querySelector<HTMLInputElement>('.pt-start-key');
                    field?.focus();
                    field?.setSelectionRange(value.length, value.length);
                } else sync();
            } });
            key.setAttribute('type', 'password');
            key.autocomplete = 'off';
            key.classList.add('pt-start-key');
            const connect = () => {
                const secret = cleanKey(view.key);
                const whose = view.owner || ownerOf(secret);
                if (secret && whose && !view.busy) void during('key', async () => {
                    const answer = await actions.connectKey(whose, secret);
                    return answer === 'ok' ? '' : answer === 'refused' ? 'They did not accept this key. Check that you copied all of it, and whose it is.' : 'The key is saved, but the AI did not answer. Check that you copied all of it, and that the account has credit.';
                });
            };
            const press = main('Connect', connect, view.busy === 'key');
            const sync = () => { press.disabled = !!view.busy || !cleanKey(view.key) || !owner; };
            sync();
            return [
                heading('Paste your key', 'It is a long code from the service that runs the AI. SillyTavern keeps it, and it only goes to that service. We ask the AI for one word to see that it works.'),
                formField({ label: 'Key', control: key }),
                listGroup({ rows: [
                    listRow({ title: 'Whose key it is', end: 'picker', value: provider(owner)?.name ?? t(cleanKey(view.key) ? 'Choose' : 'We find out'), onClick: () => actions.pickProvider(owner, id => go({ owner: id })) }),
                    owner ? listRow({ title: 'Get a key there', icon: 'external', end: 'none', onClick: () => actions.openSite(provider(owner)!.site) }) : null,
                ] }),
                problem(),
                h('div', { class: 'pt-start-actions' }, [press]),
            ];
        },
        computer: () => {
            const link = (address: string) => during('address', async () => {
                const answer = await actions.connectProgram(address);
                return answer === 'ok' ? '' : answer === 'empty' ? 'It is running, but no model is loaded. Load one there and try again.' : 'Nothing answers at that address. Is the program running, with its server switched on?';
            });
            const address = textField({ value: view.address, placeholder: '192.168.1.5:1234', inputmode: 'url', onInput: value => { view.address = value; } });
            address.dir = 'ltr';
            const typed = () => {
                const full = actions.fullAddress(view.address);
                if (full) void link(full);
                else go({ problem: 'That is not an address. It looks like 192.168.1.5:1234.' });
            };
            address.addEventListener('keydown', event => { if ((event as KeyboardEvent).key === 'Enter') typed(); });
            const { programs } = view;
            return [
                heading('An AI on a computer', 'Start your program and load a model first. If it runs on the same computer as SillyTavern, we can find it.'),
                programs?.length ? listGroup({ header: 'Found', rows: programs.map(program => listRow({
                    rawTitle: program.name, subtitle: program.models[0] ?? t('No model is loaded'), icon: 'desktop', onClick: () => void link(program.address),
                })) }) : null,
                h('div', { class: 'pt-start-actions' }, [(() => {
                    const node = button({ label: programs ? 'Search again' : 'Look for it', kind: programs?.length ? 'secondary' : 'primary', icon: 'search', disabled: !!view.busy, onClick: () => {
                        void (async () => {
                            go({ busy: 'find', problem: '' });
                            const found = await actions.findPrograms();
                            go({ busy: '', programs: found, problem: found.length ? '' : 'Nothing was found on this computer. Check that the program is running, or type its address.' });
                        })();
                    } });
                    if (view.busy === 'find') setBusy(node, true);
                    return node;
                })()]),
                problem(),
                formField({ label: 'Or its address', control: address, help: 'For a program on another computer in your network.' }),
                h('div', { class: 'pt-start-actions' }, [(() => {
                    const node = button({ label: 'Connect', onClick: typed, disabled: !!view.busy });
                    if (view.busy === 'address') setBusy(node, true);
                    return node;
                })()]),
            ];
        },
        none: () => [
            heading('Ways to get one', 'Each opens its website. Make an account there, create a key, copy it and come back here.'),
            listGroup({ header: 'Free to start', rows: [
                site('openrouter', 'OpenRouter', 'One account for hundreds of models. Some are free, with a daily limit; the others you pay by use.', 'globe'),
                site('makersuite', 'Google AI Studio', 'A free daily amount with a Google account. Google may read what you send for free.', 'globe'),
                (() => {
                    const row = choice('users', 'AI Horde', view.busy === 'horde' ? 'Connecting…' : "No account and no key: volunteers' computers answer. It can take a minute or more, and they can see what you send.", () => {
                        if (!view.busy) void during('horde', async () => (await actions.connectHorde() ? '' : 'AI Horde does not answer right now. Try again later, or choose another way.'));
                    });
                    return row;
                })(),
            ] }),
            problem(),
            listGroup({ header: 'Pay for what you use', rows: [
                site('deepseek', 'DeepSeek', 'Good at stories, and one of the cheapest.', 'globe'),
                site('claude', 'Claude', 'Strong at writing, and costs more.', 'globe'),
            ].filter((_, i) => actions.knows(['deepseek', 'claude'][i])) }),
            listGroup({ header: 'On your own computer', rows: [
                choice('desktop', 'LM Studio', 'Free, and nothing leaves your computer. It needs a strong graphics card.', () => {
                    actions.openSite('https://lmstudio.ai');
                    go({ way: 'computer' });
                }),
            ] }),
        ],
    };

    /* -- 2. You -- */

    const you = (): (Node | null)[] => {
        const { me } = view;
        if (!me) {
            void actions.me().then(found => { view.me ??= found; draw(); });
            return [];
        }
        const name = textField({ value: me.name, placeholder: 'Your name', onInput: value => {
            me.name = value;
            view.changed = true;
            view.problem = '';
            root.querySelector('.pt-start-problem')?.remove();
        }, onEnter: () => void next() });
        const about = textField({ value: me.about, placeholder: 'Tall, always in a green coat. Never says no to tea.', multiline: true, onInput: value => { me.about = value; view.changed = true; } });
        return [
            heading('Who are you?', 'Your characters call you by this name. It can be you, or someone you make up.'),
            h('div', { class: 'pt-start-me' }, [
                avatar({ name: me.name || '?', src: me.picture, size: 96 }),
                button({ label: 'Choose a picture', icon: 'image', onClick: () => actions.choosePicture(url => {
                    me.picture = url;
                    view.changed = true;
                    draw();
                }) }),
            ]),
            formField({ label: 'Name', control: name }),
            formField({ label: 'What others see and know about you', control: about, help: 'You can leave this empty.' }),
            problem(),
        ];
    };

    /* -- 3. Who to meet -- */

    const people = (): (Node | null)[] => {
        const all = actions.people();
        if (!all.some(item => item.avatar === view.who)) view.who = all[0]?.avatar ?? '';
        return [
            heading('Who do you want to meet?', all.length ? 'Pick someone and start talking. You can bring more whenever you like.' : 'Nobody is here yet. Make someone, or bring one from a file or a link.'),
            all.length ? h('div', { class: 'pt-start-people', role: 'radiogroup', 'aria-label': 'Who do you want to meet?' }, all.map(item => {
                const card = pickCard({ name: item.name, picture: item.picture, label: item.name, onClick: () => {
                    view.who = item.avatar;
                    for (const other of root.querySelectorAll('.pt-start-people > [role="radio"]')) other.setAttribute('aria-checked', String(other === card));
                } });
                card.setAttribute('role', 'radio');
                card.setAttribute('aria-checked', String(item.avatar === view.who));
                return card;
            })) : null,
            listGroup({ rows: [
                actions.make ? listRow({ title: 'Make someone new', subtitle: 'Say who they are, and the AI writes them with you', icon: 'sprout', onClick: actions.make }) : null,
                listRow({ title: 'Bring one from a file', subtitle: 'A character card: a picture or a .json', icon: 'file-import', onClick: () => actions.bring('file') }),
                listRow({ title: 'Bring one from a link', subtitle: 'From a website with characters', icon: 'link', onClick: () => actions.bring('link') }),
            ] }),
        ];
    };

    const next = async () => {
        if (view.step === 1) return go({ step: 2, way: '', problem: '', key: '' });
        const { me } = view;
        if (view.step === 2 && me && view.changed) {
            if (!me.name.trim()) return go({ problem: 'You need a name.' });
            await during('me', async () => { await actions.saveMe({ ...me, name: me.name.trim(), about: me.about.trim() }); return ''; });
            if (view.problem) return;
            view.changed = false;
        }
        if (view.step === 2) go({ step: 3, problem: '' });
        else if (view.who) actions.talk(view.who);
    };

    const { connected } = actions.ai();
    const at = view.step;
    const body = at === 1 ? ways[view.way]() : at === 2 ? you() : people();
    const keep = root.querySelector('.pt-start-body')?.scrollTop ?? 0;
    const inner = at > 1 || !!view.way;
    root.replaceChildren(
        h('div', { class: 'pt-start-head' }, [
            h('div', { class: 'pt-start-brand' }, [
                // The same picture each time: a new one would blink.
                root.querySelector('.pt-start-logo') ?? h('img', { class: 'pt-start-logo', src: logo, alt: '' }),
                h('div', {}, [
                    h('div', { class: 'pt-start-title', role: 'heading', 'aria-level': '1', text: "Let's get you talking" }),
                    h('p', { class: 'pt-start-lead', text: 'Three small steps. You can change everything later.' }),
                ]),
                iconButton({ icon: 'x', label: 'Close', onClick: actions.close }),
            ]),
            h('div', { class: 'pt-create-steps', role: 'list' }, STEPS.map((label, i) => h('div', { role: 'listitem', class: 'pt-start-step' }, [
                h('button', { type: 'button', class: 'pt-create-goto pt-focus', disabled: i + 1 > at || !!view.busy, 'aria-current': i + 1 === at ? 'step' : null, onclick: () => go({ step: i + 1, way: '', problem: '' }) }, [
                    i + 1 < at ? svgIcon('check', 'pt-start-done') : h('span', { class: 'pt-create-goto-number', raw: String(i + 1) }),
                    h('span', { class: 'pt-create-goto-label', text: label }),
                ]),
            ]))),
        ]),
        h('div', { class: 'pt-start-body' }, [h('div', { class: 'pt-start-column' }, body)]),
        h('div', { class: 'pt-start-foot' }, [
            inner ? button({ label: 'Back', kind: 'quiet', onClick: () => { if (backInStart()) go({}); }, disabled: !!view.busy }) : h('span'),
            at === 1 && view.way ? null
                : at === 1 ? (connected ? main('Continue', () => void next()) : button({ label: 'Later', onClick: () => void next() }))
                : at === 2 ? main('Continue', () => void next(), view.busy === 'me', !view.me)
                : main('Start talking', () => void next(), false, !view.who),
        ]),
    );
    const moved = root.querySelector('.pt-start-body');
    if (moved) moved.scrollTop = keep;
}
