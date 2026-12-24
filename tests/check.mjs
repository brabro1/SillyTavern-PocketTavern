// Quick checks that need no browser: every file loads as a module, the
// manifests are valid, versions agree, icons and themes are sound, CSS has no
// active blur or brace errors, and each translation row is complete.
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);
let failed = 0;
const ok = message => console.log(`  ✓ ${message}`);
const fail = (message, error) => {
    failed++;
    console.log(`  ✗ ${message}${error ? `\n      ${error}` : ''}`);
};

// Every file of a kind under the given folders, as paths relative to the repo root.
async function filesIn(folders, extension) {
    const found = [];
    for (const folder of folders) {
        const entries = await readdir(new URL(folder, root), { recursive: true, withFileTypes: true }).catch(() => []);
        for (const entry of entries) {
            if (!entry.isFile() || !entry.name.endsWith(extension)) continue;
            found.push(relative(rootPath, join(entry.parentPath ?? entry.path, entry.name)).replaceAll('\\', '/'));
        }
    }
    return found.sort();
}
const MODULES = ['index.js', 'changelog.ts', ...await filesIn(['src/', 'locales/'], '.ts')];
const STYLESHEETS = await filesIn(['styles/'], '.css');
const readAll = async files => (await Promise.all(files.map(file => readFile(new URL(file, root), 'utf8')))).join('\n');

for (const file of MODULES) {
    try {
        await import(new URL(file, root));
        ok(`${file} loads`);
    } catch (error) {
        fail(`${file} loads`, error);
    }
}

// Every theme meets DESIGN.md's contrast rule (including generated --pt-text-muted and --pt-danger) and stays flat.
let defaultThemeBg = null;
try {
    const { THEMES, themeCss } = await import(new URL('src/themes/themes.ts', root));
    defaultThemeBg = THEMES[0]?.bg ?? null;
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const lum = hex => {
        const [r, g, b] = rgb(hex).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const problems = [];
    for (const t of THEMES) {
        const css = themeCss(t, 'html.pt-themed');
        const mutedLow = css.match(/--pt-text-muted:\s*(#[0-9a-f]{6})/i)?.[1];
        const danger = css.match(/--pt-danger:\s*(#[0-9a-f]{6})/i)?.[1];
        const checks = [
            ['text', t.text, t.bg, 4.5],
            ['text on cards', t.text, t.raised, 4.5],
            ['narration', t.muted, t.bg, 4.5],
            ['narration on cards', t.muted, t.raised, 4.5],
            ['dialogue', t.quote, t.bg, 4.5],
            ['dialogue on cards', t.quote, t.raised, 4.5],
            ['accent', t.accent, t.bg, 3],
            ['text on accent', t.onAccent, t.accent, 4.5],
            ...(mutedLow ? [['muted', mutedLow, t.bg, 3], ['muted on cards', mutedLow, t.raised, 3]] : []),
            ...(danger ? [['danger', danger, t.bg, 4.5], ['danger on cards', danger, t.raised, 4.5]] : []),
        ];
        for (const [what, fg, bg, min] of checks) {
            const value = ratio(fg, bg);
            if (value < min) problems.push(`${t.name} ${what} ${value.toFixed(2)} < ${min}`);
        }
        if (/gradient/.test(t.backdrop)) problems.push(`${t.name} has a gradient backdrop`);
    }
    if (problems.length) fail('themes meet the contrast rule', problems.join('; '));
    else ok(`${THEMES.length} themes meet the contrast rule and are flat`);
} catch (error) {
    fail('themes meet the contrast rule', error);
}

// The bar themes that come with Pocket Tavern read on every colour of their picture's run, and keep what they are when saved.
try {
    const [{ readyBars }, { colorMath }, { barsCss, completeBars, legible, safeShade, safeSrc, worstContrast }] = await Promise.all(['bar-art', 'themes', 'bars'].map(name => import(new URL(`src/themes/${name}.ts`, root))));
    const { parseColor, mixRgb, contrast } = colorMath;
    const problems = [];
    for (const theme of readyBars()) {
        const [color, ...inks] = [theme.color, theme.text, theme.icons, theme.accent].map(parseColor);
        const under = [color, ...(theme.shade?.match(/#[0-9a-f]{6}/g) ?? []).map(stop => mixRgb(parseColor(stop), color, theme.veil))];
        for (const [index, min] of [4.5, 4.5, 3].entries()) {
            const worst = Math.min(...under.map(one => contrast(inks[index], one)));
            if (worst < min) problems.push(`${theme.name}: ${['text', 'icons', 'highlight'][index]} ${worst.toFixed(1)} < ${min}`);
        }
        const kept = completeBars(theme, theme.id);
        const changed = Object.keys(theme).filter(key => JSON.stringify(Object.entries(theme[key]).sort()) !== JSON.stringify(Object.entries(kept[key] ?? {}).sort()) && !['layers', 'glow'].includes(key));
        if (changed.length || kept.layers.length !== theme.layers.length || !!kept.glow !== !!theme.glow) problems.push(`${theme.name} changes when it is copied: ${changed}`);
        if (JSON.stringify(theme).length > 90000) problems.push(`${theme.name} weighs ${JSON.stringify(theme).length}`);
        if (!barsCss(theme, true).includes('--pt-bars-color')) problems.push(`${theme.name} has no CSS`);
    }
    // A theme from someone else loads nothing from elsewhere and brings no CSS of its own.
    for (const bad of ['https://example.com/a.png', '//example.com/a.png', 'user/images/../../a.png', 'user/images/a.png") , url("https://x', 'data:text/html,x', 'javascript:1']) if (safeSrc(bad)) problems.push(`a picture from ${bad}`);
    for (const bad of ['linear-gradient(red, url(https://x))', 'red; } body { display: none', 'linear-gradient(var(--x))']) if (safeShade(bad)) problems.push(`a run of ${bad}`);
    // Words on a bright and busy picture still read.
    const busy = [[250, 240, 200], [20, 30, 60], [140, 140, 140]].map(([r, g, b]) => ({ r, g, b, a: 1 }));
    for (const color of ['#0b0a18', '#ffffff', '#7a7a7a']) {
        const made = legible(completeBars({ color, text: '#777777', layers: [] }), busy);
        if (worstContrast(made, busy) < 4.4) problems.push(`on ${color}: ${worstContrast(made, busy).toFixed(1)}`);
    }
    if (problems.length) fail('bar themes read well and are safe', problems.join('; '));
    else ok(`${readyBars().length} ready-made bar themes read well, and shared ones are safe`);
} catch (error) {
    fail('bar themes read well and are safe', error);
}

const json = async file => JSON.parse(await readFile(new URL(file, root), 'utf8'));
try {
    const manifest = await json('manifest.json');
    const { VERSION } = await import(new URL('changelog.ts', root));
    if (manifest.version === VERSION) ok(`version ${VERSION} matches the changelog`);
    else fail(`manifest.json version ${manifest.version} differs from changelog ${VERSION}`);
    const changelog = await readFile(new URL('CHANGELOG.md', root), 'utf8');
    if (changelog.includes(`## ${VERSION}`)) ok('CHANGELOG.md lists this version');
    else fail(`CHANGELOG.md has no "## ${VERSION}" section`);
    // SillyTavern calls manifest hooks by name after an update; a typo would silently stop the reload.
    // index.js forwards to the built entry for installs whose manifest still names it, so both must export them.
    const missing = [];
    for (const file of [manifest.js, 'index.js']) {
        const entry = await import(new URL(file, root));
        for (const name of Object.values(manifest.hooks ?? {})) if (typeof entry[name] !== 'function') missing.push(`${file} → ${name}`);
    }
    try {
        await readFile(new URL(manifest.css, root));
    } catch {
        missing.push(`${manifest.css} is missing`);
    }
    if (missing.length) fail('manifest.json names files that exist and export its hooks', missing.join(', '));
    else ok(`manifest.json names ${manifest.js} and ${manifest.css}, and its hooks are exported`);
} catch (error) {
    fail('manifest.json is valid', error);
}

// The Supporters list (docs/supporters.md): names typed by strangers go into the README as plain text, and only once.
try {
    const { changeList, plainName } = await import(new URL('.github/supporters/list.mjs', root));
    const { default: relay } = await import(new URL('.github/supporters/relay.js', root));
    const readme = await readFile(new URL('README.md', root), 'utf8');
    const ada = changeList(readme, 'Ada');
    const sent = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, options) => { sent.push({ url, body: JSON.parse(options.body) }); return new Response(null, { status: 204 }); };
    const pay = async (payment, token = 'right') => (await relay.fetch(new Request('https://relay.test', { method: 'POST', body: new URLSearchParams({ data: JSON.stringify({ verification_token: token, type: 'Donation', is_public: true, from_name: 'Ada', email: 'ada@example.com', amount: '5.00', ...payment }) }) }), { KOFI_TOKEN: 'right', GITHUB_TOKEN: 'x', REPO: 'a/b' })).status;
    let cases;
    try {
        cases = {
            'a name is added': ada.includes('\n- Ada\n'),
            'once': changeList(ada, ' ada ') === ada,
            'and taken off': changeList(ada, 'ADA', true) === changeList(readme, 'Ada', true),
            'nothing else changes': ada.split('<!-- supporters:start -->')[0] === readme.split('<!-- supporters:start -->')[0] && ada.split('<!-- supporters:end -->')[1] === readme.split('<!-- supporters:end -->')[1],
            'no markup': plainName('[x](y)<img src=a>\n# @you') === 'xyimg src=a you',
            'no links': !plainName('buy at www.spam.example') && !plainName('Ko-fi Supporter'),
            'a public payment passes its name and nothing else': await pay({}) === 200 && JSON.stringify(sent[0]?.body) === '{"event_type":"supporter","client_payload":{"name":"Ada"}}',
            'a private one does not': await pay({ is_public: false }) === 200 && sent.length === 1,
            'a stranger is refused': await pay({}, 'wrong') === 401 && sent.length === 1,
        };
    } finally {
        globalThis.fetch = realFetch;
    }
    const wrong = Object.entries(cases).filter(([, right]) => !right).map(([name]) => name);
    if (wrong.length) fail('The Supporters list', wrong.join('; '));
    else ok(`The Supporters list takes names safely (${Object.keys(cases).length} cases)`);
} catch (error) {
    fail('The Supporters list', error);
}

// What people read (AGENTS.md → 8.1): the README stays short, What's new stays a short pick, and the newest
// release's notes speak about the app, not about how it was made.
try {
    const { CHANGES } = await import(new URL('changelog.ts', root));
    const readme = await readFile(new URL('README.md', root), 'utf8');
    const changelog = await readFile(new URL('CHANGELOG.md', root), 'utf8');
    const start = changelog.indexOf('\n## ');
    const next = changelog.indexOf('\n## ', start + 4);
    const latest = changelog.slice(start, next === -1 ? undefined : next);
    const forUsers = latest.split(/\n### For theme and extension authors/)[0];
    const whatsNew = CHANGES[0]?.items ?? [];
    const HYPE = /\b(seamless(ly)?|effortless(ly)?|crafted|whisper-thin|blazing|next-level|elevated|game-?changer|revolutionary|stunning)\b/i;
    const PROCESS = /\b(sessions?|agents?|claude|prompted|probes?|e2e|playwright|test runs?|screenshots? (taken|retaken)|the owner|owner's|we|our)\b/i;
    // Code people never see: a call (`name()`), a path, a file, a class, a variable or an id in backticks.
    const INTERNAL = /(\(\)|\/|\.(js|css|mjs)\b|--pt-|\.pt-|#[a-z_][\w-]*)/i;
    const problems = [];
    // The Supporters list grows by itself, so its names do not count.
    const lines = readme.replace(/<!-- supporters:start -->[\s\S]*?<!-- supporters:end -->/, '').split('\n').length;
    if (lines > 150) problems.push(`README.md has ${lines} lines (150 at most)`);
    if (HYPE.test(readme)) problems.push(`README.md: "${readme.match(HYPE)[0]}"`);
    if (whatsNew.length < 2 || whatsNew.length > 5) problems.push(`What's new ${CHANGES[0]?.version} has ${whatsNew.length} items (2–5)`);
    for (const item of whatsNew) {
        if (item.length > 260) problems.push(`What's new item over 260 characters: "${item.slice(0, 50)}…"`);
        if (/[`*]/.test(item)) problems.push(`What's new item has markdown: "${item.slice(0, 50)}…"`);
    }
    if (CHANGES.length > 6) problems.push(`changelog.ts keeps ${CHANGES.length} releases (6 at most)`);
    for (const [where, text] of [['the newest CHANGELOG.md section', forUsers], ["the newest What's new", whatsNew.join('\n')]]) {
        for (const rule of [HYPE, PROCESS]) {
            const found = text.match(rule);
            if (found) problems.push(`${where}: "${found[0]}"`);
        }
        const code = [...text.matchAll(/`([^`\n]+)`/g)].map(match => match[1]).find(inside => INTERNAL.test(inside));
        if (code) problems.push(`${where}: code "${code}"`);
    }
    if (problems.length) fail('README and release notes follow AGENTS.md → 8.1', problems.join('; '));
    else ok(`README (${lines} lines), What's new (${whatsNew.length} items) and the ${CHANGES[0]?.version} notes read as written for users`);
} catch (error) {
    fail('README and release notes follow AGENTS.md → 8.1', error);
}

try {
    const app = await json('app.webmanifest');
    for (const icon of app.icons) {
        if (icon.src.startsWith('/')) continue;
        await readFile(new URL(icon.src, root));
    }
    if (defaultThemeBg && (app.background_color?.toLowerCase() !== defaultThemeBg.toLowerCase() || app.theme_color?.toLowerCase() !== defaultThemeBg.toLowerCase())) {
        fail(`app.webmanifest colors (${app.background_color}/${app.theme_color}) differ from default theme bg (${defaultThemeBg})`);
    } else {
        ok('app.webmanifest is valid, its icons exist, and its colors match the default theme');
    }
} catch (error) {
    fail('app.webmanifest is valid', error);
}

try {
    const { ICONS, FA_MAP } = await import(new URL('src/ui/icons.ts', root));
    const bad = Object.entries(FA_MAP).filter(([, name]) => !Object.hasOwn(ICONS, name)).map(([fa, name]) => `${fa}->${name}`);
    if (bad.length) fail(`FA_MAP references missing icons: ${bad.join(', ')}`);
    else ok(`${Object.keys(ICONS).length} icons and ${Object.keys(FA_MAP).length} Font Awesome mappings are valid`);
} catch (error) {
    fail('icons.js is valid', error);
}

try {
    const { t, setLocale, loadLocale, LANGUAGES } = await import(new URL('src/core/i18n.ts', root));
    const files = (await filesIn(['locales/'], '.ts')).map(file => file.replace(/^locales\/|\.ts$/g, ''));
    const indexSource = await readAll(MODULES.filter(file => file.startsWith('src/')));
    const issues = [];
    const placeholders = str => [...str.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
    if ([...files].sort().join() !== [...LANGUAGES].sort().join()) issues.push(`locales/ has ${files.join(', ')} but i18n.js lists ${LANGUAGES.join(', ')}`);

    // Every language file has the same keys, none empty, with the same {placeholders}.
    const dictionaries = {};
    for (const code of LANGUAGES) dictionaries[code] = (await import(new URL(`locales/${code}.ts`, root))).default;
    const keys = Object.keys(dictionaries[LANGUAGES[0]]);
    for (const code of LANGUAGES) {
        const dict = dictionaries[code];
        const extra = Object.keys(dict).filter(key => !keys.includes(key));
        const absent = keys.filter(key => !Object.hasOwn(dict, key));
        if (extra.length || absent.length) issues.push(`${code}.js differs from ${LANGUAGES[0]}.js: ${[...absent.map(k => `-${k}`), ...extra.map(k => `+${k}`)].slice(0, 5).join(' | ')}`);
        for (const [key, value] of Object.entries(dict)) {
            if (typeof value !== 'string' || !value.trim()) issues.push(`empty ${code} translation for "${key}"`);
            else if (placeholders(value) !== placeholders(key)) issues.push(`placeholder mismatch in ${code} for "${key}"`);
        }
    }

    // A language loads on demand, and a regional code (es-ES) finds its language.
    await loadLocale('es-ES');
    setLocale('es-es');
    if (t('Settings') !== dictionaries.es.Settings) issues.push('loadLocale("es-ES") did not load Spanish');

    // Verify prototype-key safety in i18n.js
    if (t('constructor') !== 'constructor' || t('toString') !== 'toString') {
        issues.push('i18n.js t() leaked Object.prototype keys');
    }
    setLocale('en');

    // Every static t('...') call in src/ should have a row in locales/
    const missingKeys = [];
    for (const m of indexSource.matchAll(/\bt\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) {
        if (m[2].includes('${')) continue;
        const key = m[2].replace(/\\(['"\\])/g, '$1');
        if (!keys.includes(key)) missingKeys.push(key);
    }
    // Pocket Tavern's code also passes labels to h() and components: text, title,
    // aria-label, placeholder, label, header, long and subtitle values, and `label = '…'` defaults.
    const newSource = await readAll(MODULES.filter(file => file.startsWith('src/')));
    for (const m of newSource.matchAll(/(?:\btext|'aria-label'|\btitle|\bplaceholder|\blabel|\bheader|\blong|\bsubtitle)\s*[:=]\s*(['"])((?:\\.|(?!\1).)*)\1/g)) {
        const key = m[2].replace(/\\(['"\\])/g, '$1');
        if (key && !/^(pt[-_]|#)/.test(key) && !keys.includes(key)) missingKeys.push(key);
    }
    const uniqueMissing = [...new Set(missingKeys)];
    if (uniqueMissing.length) issues.push(`missing locales/ rows for t() calls: ${uniqueMissing.join(' | ')}`);

    if (issues.length) fail('locales/ and i18n.js checks', issues.join('; '));
    else ok(`${keys.length} translations in ${LANGUAGES.length} languages, one file each (placeholders & t() calls verified)`);
} catch (error) {
    fail('locales/ rows are complete', error);
}

try {
    const css = await readAll(STYLESHEETS);
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const opens = (stripped.match(/\{/g) || []).length;
    const closes = (stripped.match(/\}/g) || []).length;
    const activeBlur = stripped.match(/(?:-webkit-)?backdrop-filter\s*:(?!\s*none\b)[^;}\n]+/gi) || [];
    const cssIssues = [];
    if (opens !== closes) cssIssues.push(`unbalanced braces (${opens} open vs ${closes} close)`);
    if (activeBlur.length) cssIssues.push(`active backdrop-filter found: ${activeBlur.join(', ')}`);
    if (cssIssues.length) fail('stylesheet static checks', cssIssues.join('; '));
    else ok(`the stylesheets are balanced (${opens} blocks) and have zero active backdrop-filter`);

    // DESIGN.md, Tokens: type, radius, spacing and motion come from the scales.
    const scale = [];
    const offType = [...stripped.matchAll(/font-size:\s*(\d+)px/g)].map(m => m[1]).filter(v => !['12', '14', '15', '16', '20', '24'].includes(v));
    if (offType.length) scale.push(`font sizes off the 12/14/15/16/20/24 scale: ${[...new Set(offType)].join(', ')}px`);
    // Spacing on the 4px scale; 1px hairline offsets and the quick reply chips' 6px
    // ((44px tap row - 32px chip) / 2) are the documented exceptions.
    const offSpace = [];
    for (const m of stripped.matchAll(/(?:^|[\s;{])((?:padding|margin|gap|row-gap|column-gap)(?:-[a-z-]+)?)\s*:\s*([^;}]*)/gm)) {
        for (const v of m[2].matchAll(/(\d+(?:\.\d+)?)px/g)) if (Number(v[1]) % 4 && v[1] !== '1' && !(m[1] === 'margin' && m[2].trim() === '6px 0')) offSpace.push(`${m[1]}: ${m[2].trim()}`);
    }
    if (offSpace.length) scale.push(`spacing off the 4px scale: ${[...new Set(offSpace)].slice(0, 6).join(' | ')}`);
    const offRadius = [...stripped.matchAll(/border-radius:\s*([^;}]+)/g)].map(m => m[1].trim().replace(/\s*!important$/, ''))
        .filter(v => /\b(1[1-9]|[2-9]\d)px/.test(v) && !/999px/.test(v));
    if (offRadius.length) scale.push(`radii outside the tokens: ${[...new Set(offRadius)].join(', ')}`);
    const offMotion = [];
    for (const m of stripped.matchAll(/(?:^|[\s;{])(?:transition|animation)(?:-duration)?\s*:\s*([^;}]*)/gm)) {
        if (/infinite/.test(m[1])) continue;
        for (const t of m[1].matchAll(/\b(\d*\.?\d+)(ms|s)\b/g)) {
            const ms = t[2] === 's' ? Number(t[1]) * 1000 : Number(t[1]);
            if (ms >= 1 && (ms < 150 || ms > 240)) offMotion.push(m[1].trim());
        }
        if (/cubic-bezier|\bease(?:-in|-out|-in-out)?\b(?![-\w])/.test(m[1].replace(/var\([^)]*\)/g, ''))) offMotion.push(m[1].trim());
    }
    if (offMotion.length) scale.push(`motion outside 150-240ms with --pt-ease: ${[...new Set(offMotion)].slice(0, 6).join(' | ')}`);
    if (/html\.pt-on\s*\*\s*\{[^}]*scrollbar-width/.test(stripped)) scale.push('scrollbars are hidden on every element');
    if (scale.length) fail('the stylesheets follow the DESIGN.md scales', scale.join('; '));
    else ok('the stylesheets follow the type, spacing, radius and motion scales');
} catch (error) {
    fail('stylesheet static checks', error);
}

// 3.0 copies the 2.x storage keys (stmui_*) to their new names (pt_*) once, and never overwrites a newer value.
try {
    const { migrateStorageKeys } = await import(new URL('src/core/settings.ts', root));
    const store = new Map([['stmui_mode', 'phones'], ['stmui_draft:Seraphina:chat 1', 'Hello'], ['pt_panel_w', '400'], ['stmui_panel_w', '300'], ['other', 'x']]);
    const storage = { get length() { return store.size; }, key: i => [...store.keys()][i] ?? null, getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
    migrateStorageKeys(storage);
    store.set('stmui_mode', 'off');
    migrateStorageKeys(storage);
    const problems = [];
    if (store.get('pt_mode') !== 'phones') problems.push(`pt_mode is ${store.get('pt_mode')}`);
    if (store.get('pt_draft:Seraphina:chat 1') !== 'Hello') problems.push('the draft was not copied');
    if (store.get('pt_panel_w') !== '400') problems.push('a newer pt_ value was overwritten');
    if (!store.has('stmui_mode')) problems.push('an old key was removed');
    migrateStorageKeys(null);
    if (problems.length) fail('storage keys move from stmui_ to pt_', problems.join('; '));
    else ok('storage keys move from stmui_ to pt_ once, without overwriting');
} catch (error) {
    fail('storage keys move from stmui_ to pt_', error);
}

// Settings saved by 2.x (no version) come up to the current version; unknown keys stay; newer ones are left alone.
try {
    const { migrateSettings, SETTINGS_VERSION } = await import(new URL('src/core/settings.ts', root));
    const problems = [];
    const old = migrateSettings({ enabled: false, someFutureKey: 1 });
    if (old.settingsVersion !== SETTINGS_VERSION || old.enabled !== false || old.someFutureKey !== 1) problems.push(`2.x settings came out as ${JSON.stringify(old)}`);
    // Create with help and the lorebook assistant became one: what was chosen for either stays.
    const one = migrateSettings({ settingsVersion: 4, lore: { advanced: true, assistant: false, reads: '4000', told: 'PT short', talk: true }, create: { length: 'short', improve: false } });
    if (!(one.lore?.advanced && one.lore.assistant === undefined && one.create?.people === false && one.create.books === false && one.create.reads === '4000' && one.create.mind === 'PT short' && one.create.talk === true && one.create.length === 'short' && one.create.improve === undefined)) problems.push(`the assistant's settings came out as ${JSON.stringify([one.lore, one.create])}`);
    if (migrateSettings({ settingsVersion: 3, chatLook: 'cards' }).chatLook !== 'quiet') problems.push('the old default chat look did not become Quiet');
    if (migrateSettings({ settingsVersion: 3, chatLook: 'bubbles' }).chatLook !== 'bubbles') problems.push('a chosen chat look was changed');
    if (migrateSettings({ settingsVersion: SETTINGS_VERSION, chatLook: 'cards' }).chatLook !== 'cards') problems.push('Cards, picked again, was changed');
    if (migrateSettings(null).settingsVersion !== SETTINGS_VERSION) problems.push('missing settings did not get a version');
    if (migrateSettings({ settingsVersion: SETTINGS_VERSION + 5 }).settingsVersion !== SETTINGS_VERSION + 5) problems.push('newer settings were changed');
    if (problems.length) fail('settings migrations', problems.join('; '));
    else ok(`settings migrate to version ${SETTINGS_VERSION} without losing keys`);
} catch (error) {
    fail('settings migrations', error);
}

// The lifecycle starts all or nothing, stops in reverse, and an error in a wrapped callback stops everything once.
try {
    const { startAll, stopAll, restartAll, safe, hasCrashed } = await import(new URL('src/core/lifecycle.ts', root));
    const quiet = console.error;
    console.error = () => {};
    const log = [];
    const part = (name, { failStart, failStop } = {}) => ({ name, start: () => { if (failStart) throw new Error(name); log.push(`+${name}`); return () => { log.push(`-${name}`); if (failStop) throw new Error(name); }; } });
    const problems = [];
    if (startAll([part('a'), part('b', { failStop: true }), part('c', { failStart: true }), part('d')]) !== false) problems.push('a failing part did not fail the start');
    if (log.join(' ') !== '+a +b -b -a') problems.push(`start and stop order was "${log.join(' ')}"`);
    if (!hasCrashed()) problems.push('a failing start did not count as a crash');
    log.length = 0;
    startAll([part('e')]);
    if (hasCrashed()) problems.push('starting again did not clear the crash');
    const handler = safe('a test', () => { throw new Error('boom'); });
    handler();
    if (!hasCrashed() || log.join(' ') !== '+e -e') problems.push(`an error in a wrapped callback gave "${log.join(' ')}"`);
    let ran = false;
    safe('a test', () => { ran = true; })();
    if (ran) problems.push('a wrapped callback ran after the crash');
    // The Back to Pocket Tavern pill: a restart after a crash resumes each part; without a crash it does nothing.
    log.length = 0;
    startAll([{ name: 'f', start: () => { log.push('+f'); return () => log.push('-f'); }, resume: () => { log.push('~f'); return () => log.push('-f'); } }]);
    safe('a test', () => { throw new Error('boom'); })();
    if (!restartAll() || hasCrashed() || log.join(' ') !== '+f -f ~f') problems.push(`a restart after a crash gave "${log.join(' ')}"`);
    if (restartAll()) problems.push('a restart ran without a crash');
    stopAll();
    console.error = quiet;
    if (problems.length) fail('lifecycle', problems.join('; '));
    else ok('the lifecycle starts all or nothing, stops in reverse, falls back once and restarts');
} catch (error) {
    fail('lifecycle', error);
}

// SillyTavern's ids live in src/st/selectors.ts (src/compat/ has other extensions').
try {
    const found = [];
    for (const file of MODULES.filter(f => f.startsWith('src/') && !/^src\/(st|compat)\//.test(f))) {
        const text = await readFile(new URL(file, root), 'utf8');
        for (const m of text.matchAll(/['"`]#([A-Za-z_][\w-]*)/g)) {
            if (!/^pt[-_]/.test(m[1]) && !/^[0-9a-f]{3,8}$/i.test(m[1])) found.push(`${file}: #${m[1]}`);
        }
    }
    if (found.length) fail("SillyTavern's ids are only in src/st/selectors.ts", [...new Set(found)].slice(0, 8).join(', '));
    else ok("SillyTavern's ids are only in src/st/selectors.ts");
} catch (error) {
    fail("SillyTavern's ids are only in src/st/selectors.ts", error);
}

// Older iPhones (Safari before iOS 16.4) cannot parse a regex lookbehind; one would stop the whole extension loading there.
try {
    // The built files too: the build cannot rewrite a lookbehind for older browsers.
    const found = [];
    for (const file of [...MODULES, ...await filesIn(['dist/'], '.js')]) {
        const text = await readFile(new URL(file, root), 'utf8');
        if (/\(\?<[=!]/.test(text)) found.push(file);
    }
    if (found.length) fail('no regex lookbehind (older Safari)', found.join(', '));
    else ok('no regex lookbehind in src/ or dist/, so older iPhones load the extension');
} catch (error) {
    fail('no regex lookbehind (older Safari)', error);
}

// The build writes selectors out one by one (build-css.mjs): each still means and weighs what the original did.
try {
    const { expand, weight, writeOutSelectors } = await import(new URL('build-css.mjs', root));
    const cases = [
        ['html.pt-on .a', ['html.pt-on .a'], [0, 2, 1]],
        ['html.pt-on :is(.a, .b):hover', ['html.pt-on .a:hover', 'html.pt-on .b:hover'], [0, 3, 1]],
        ['html.pt-on > :is(#x, .b)', ['html.pt-on > :where(#x):not(#_)', 'html.pt-on > :where(.b):not(#_)'], [1, 1, 1]],
        ['.a :is(button, .b c)', ['.a :where(button):not(_._)', '.a :where(.b c):not(_._)'], [0, 2, 1]],
        ['.a:is(.b, .c)', ['.a:is(.b, .c)'], [0, 2, 0]],
    ];
    const problems = [];
    for (const [selector, want, weighs] of cases) {
        const got = expand(selector);
        if (got.join(' | ') !== want.join(' | ')) problems.push(`${selector} became ${got.join(' | ')}`);
        for (const one of [selector, ...got]) if (weight(one).join() !== weighs.join()) problems.push(`${one} weighs ${weight(one)}, not ${weighs}`);
    }
    const sheet = '/* a, b */\n.a :is(.b, .c) { content: ":is(x, y) {"; }\n@keyframes z { from { opacity: 0; } }\n';
    if (writeOutSelectors(sheet) !== sheet.replace('.a :is(.b, .c)', '.a .b, .a .c')) problems.push(writeOutSelectors(sheet));
    if (problems.length) fail('selectors keep their meaning and weight when the build writes them out', problems.join('\n      '));
    else ok('selectors keep their meaning and weight when the build writes them out');
} catch (error) {
    fail('selectors keep their meaning and weight when the build writes them out', error);
}

// Pocket Tavern comes before every other extension, so Chats shows seconds before SillyTavern is ready (DESIGN.md → Starting).
{
    const { loading_order: order } = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
    if (order < 0) ok('Pocket Tavern loads before other extensions (manifest.json → loading_order)');
    else fail('Pocket Tavern loads before other extensions (manifest.json → loading_order)', `it is ${order}`);
}

// dist/ is what SillyTavern loads (manifest.json): it must be exactly what the build makes from src/ today.
{
    const name = 'dist/ is built from the current src/ (npm run build)';
    const run = spawnSync(process.execPath, ['build.mjs', '--verify'], { cwd: rootPath, encoding: 'utf8' });
    const missingTools = /Cannot find (package|module) 'esbuild'/.test(run.stderr);
    if (run.status === 0) ok(name);
    else fail(name, missingTools ? 'the build tools are missing: run npm install in the repo root' : `${run.stderr}${run.stdout}`.trim().split('\n').slice(0, 6).join('\n      '));
}

// src/ is strict TypeScript (tsconfig.json): a type error is a bug found before anyone runs the code.
{
    const name = 'the type check passes (npm run typecheck)';
    const tsc = join(rootPath, 'node_modules', 'typescript', 'bin', 'tsc');
    const run = spawnSync(process.execPath, [tsc, '-p', '.'], { cwd: rootPath, encoding: 'utf8' });
    const missingTools = run.status !== 0 && /Cannot find module/.test(run.stderr);
    if (run.status === 0) ok(name);
    else fail(name, missingTools ? 'TypeScript is missing: run npm install in the repo root' : `${run.stdout}${run.stderr}`.trim().split('\n').slice(0, 12).join('\n      '));
}

// One icon, one meaning (DESIGN.md → Icons): the Settings hub's rows never share an icon, and every icon named in the
// code exists in the set (an unknown name draws nothing).
try {
    const { ICONS } = await import(new URL('src/ui/icons.ts', root));
    const hub = await readFile(new URL('src/views/settings.ts', root), 'utf8');
    const stSettings = await readFile(new URL('src/st/settings.ts', root), 'utf8');
    const own = [...hub.slice(hub.indexOf('const pocketRows'), hub.indexOf('if (!desktop)')).matchAll(/icon: '([a-z0-9-]+)'/g)].map(m => m[1]);
    const sections = [...stSettings.slice(stSettings.indexOf('SETTINGS_SECTIONS = ['), stSettings.indexOf('];', stSettings.indexOf('SETTINGS_SECTIONS = ['))).matchAll(/\{ id: '([a-z]+)', icon: '([a-z0-9-]+)'/g)]
        .filter(m => m[1] !== 'css').map(m => m[2]);
    const hubIcons = [...own, 'smile', 'puzzle', ...sections];
    const shared = hubIcons.filter((name, index) => hubIcons.indexOf(name) !== index);
    const unknown = new Set();
    for (const file of await filesIn(['src'], '.ts')) {
        const text = await readFile(new URL(file, root), 'utf8');
        for (const m of text.matchAll(/(?:\bicon: |svgIcon\(|\bui\(|menuIcon\(|nav\.row\()'([a-z][a-z0-9-]*)'/g)) {
            if (!m[1].startsWith('fa-') && !ICONS[m[1]]) unknown.add(`${m[1]} (${file})`);
        }
    }
    const problems = [];
    if (shared.length) problems.push(`Settings rows share icons: ${[...new Set(shared)].join(', ')}`);
    if (unknown.size) problems.push(`unknown icons: ${[...unknown].join(', ')}`);
    if (problems.length) fail('one icon, one meaning', problems.join('; '));
    else ok(`every Settings row has its own icon (${hubIcons.length}) and every icon named exists`);
} catch (error) {
    fail('one icon, one meaning', error);
}

// A SillyTavern theme's message cards keep its own User Message and AI Message colours (GitHub issue #5).
try {
    const { themeFromSillyTavern } = await import(new URL('src/themes/themes.ts', root));
    const st = {
        name: 'Same tints', main_text_color: 'rgba(220, 220, 210, 1)', quote_text_color: 'rgba(165, 140, 115, 1)',
        italics_text_color: 'rgba(235, 215, 190, 1)', blur_tint_color: 'rgba(23, 23, 23, 1)', chat_tint_color: 'rgba(23, 23, 23, 1)',
        user_mes_blur_tint_color: 'rgba(34, 30, 32, 0.75)', bot_mes_blur_tint_color: 'rgba(34, 30, 32, 0.75)',
    };
    const same = themeFromSillyTavern(st);
    const azure = themeFromSillyTavern({ ...st, name: 'Two tints', user_mes_blur_tint_color: 'rgba(40, 90, 180, 0.4)', bot_mes_blur_tint_color: 'rgba(10, 20, 60, 0.5)' });
    const problems = [];
    if (same.user !== same.bot) problems.push(`equal tints gave different cards (${same.user} / ${same.bot})`);
    if (same.glass.userCard !== same.glass.botCard) problems.push('equal tints gave different cards over a background');
    if (same.user.includes('165, 140, 115')) problems.push('your card is tinted with the quote colour');
    if (azure.user === azure.bot) problems.push('different tints gave the same card');
    if (problems.length) fail("SillyTavern themes keep their own message colours", problems.join('; '));
    else ok("SillyTavern themes keep their own User Message and AI Message colours");
} catch (error) {
    fail("SillyTavern themes keep their own message colours", error);
}

// What an AI finds in a chat, its ideas and its texts come back as plain lines; models dress them up in their own ways.
try {
    const { readLook, alike } = await import(new URL('src/features/look-prompts.ts', root));
    const { readIdeas, readTexts } = await import(new URL('src/features/play-prompts.ts', root));
    const range = { first: 10, last: 40 };
    const look = text => readLook(text, range);
    const is = (got, want) => JSON.stringify(got) === JSON.stringify(want);
    const cases = {
        'a person': is(look('PERSON #12: Marrick | the harbour master').found, [{ kind: 'people', name: 'Marrick', text: 'The harbour master', at: 12 }]),
        'bold and a list': is(look('- **PROMISE** #13: Never to tell').found, [{ kind: 'promises', name: '', text: 'Never to tell', at: 13 }]),
        'a number that cannot be': look('EVENT #900: The boat left').found[0]?.at === 40,
        'a new wording': is(look('CHANGE 2 #20: Marrick is dead').changed, [{ known: 2, text: 'Marrick is dead', at: 20 }]),
        'nothing found': !look('NONE').found.length && !look('EVENT: none').found.length && look('Sorry, I see nothing.').scene === null,
        'right now': is(look('PLACE: Cellar\nHERE: Marrick | asleep\nHERE: Ida\nYOU: you are cold').scene, { where: 'Cellar', when: '', people: [{ name: 'Marrick', doing: 'asleep' }, { name: 'Ida', doing: '' }], you: 'cold', carry: '', between: '' }),
        'the same said twice': alike('Marrick never tells who opened the gate.', 'Marrick will never tell who opened the gate') && !alike('Marrick opened the gate', 'Ida keeps bees on the roof'),
        ideas: is(readIdeas('Sure!\n1. DO: Lie | Say it was empty. | "Nobody."\nI smile.\n**STORY:** A knock | Someone is there.\nSTORY: Rain | It starts.', 1), { you: [{ title: 'Lie', what: 'Say it was empty.', words: '"Nobody."\nI smile.' }], story: [{ title: 'A knock', what: 'Someone is there.', words: '' }] }),
        texts: is(readTexts('Ida: you home?\n\n*she waits*\n"ok"', 'Ida Bell'), ['you home?', 'ok']),
    };
    const wrong = Object.entries(cases).filter(([, right]) => !right).map(([name]) => name);
    if (wrong.length) fail('Reading what the AI found', wrong.join('; '));
    else ok(`What the AI finds in a chat, its ideas and its texts are read right (${Object.keys(cases).length} answers)`);
} catch (error) {
    fail('Reading what the AI found', error);
}

// The assistant and the app: what a few words find in the settings and in the guide people read.
try {
    const { bestOf, guidePieces, settingsFor } = await import(new URL('src/features/assistant/app.ts', root));
    const { choose, sameValue } = await import(new URL('src/ui/setting-read.ts', root));
    const setting = (label, path, hint = '') => ({ label, path, hint });
    const all = [setting('Text size', 'Settings › Messages'), setting('Texts', 'Settings › Story tools'), setting('New character pages', 'Settings › Pocket Tavern'), setting('Corners', 'Settings › Interface', 'How round buttons and text fields are.')];
    const names = text => settingsFor(all, text).map(one => one.label).join();
    const pieces = guidePieces(await readFile(new URL('docs/guide.md', root), 'utf8'));
    const guide = words => bestOf(pieces, words, one => [[one.text, 1.5], [one.about, 1]], 3).map(one => one.text).join('\n');
    const cases = {
        'two words': names('text size') === 'Text size',
        'a piece of a word': names('corn') === 'Corners',
        'a sentence with its name': names('how do I make the text size bigger') === 'Text size',
        'an idea is no search': names('a new character who sews texts on big sails') === '',
        'the guide in pieces': pieces.length > 40 && pieces.every(one => one.text.length <= 1200),
        'the guide on syncing': /sync/i.test(guide('sync phone computer')),
        'the guide on going back': /Use SillyTavern for now/.test(guide('switch back SillyTavern')),
        'a choice by its short name': choose(['Little (4,000 tokens)', 'Much'], '"little".') === 'Little (4,000 tokens)' && choose(['On', 'Off'], 'maybe') === undefined,
        'the same value': sameValue('0.70', '0.7') && !sameValue('', '0') && sameValue('Little', 'Little (4,000 tokens)'),
    };
    const wrong = Object.entries(cases).filter(([, right]) => !right).map(([name]) => name);
    if (wrong.length) fail('Finding settings and the guide', wrong.join('; '));
    else ok(`Settings and the guide are found by a few words (${Object.keys(cases).length} cases)`);
} catch (error) {
    fail('Finding settings and the guide', error);
}

// The assistant: answers as models really write them, with sloppy tags, forgotten ends and copied examples.
try {
    const { readAnswer, PROPOSE } = await import(new URL('src/features/assistant/answer.ts', root));
    const problems = [];
    const read = (label, answer, test) => {
        const got = readAnswer(answer);
        if (!test(got)) problems.push(`${label}: ${JSON.stringify(got).slice(0, 300)}`);
    };
    const one = '<op type="new"><title>A</title><keys>a, "b", A</keys><content>\nText <b>kept</b>, 3 < 4.\n</content></op>';
    read('one new entry', `<think>no</think>Words.\n${one}`, got => got.words === 'Words.' && got.blocks.length === 1 && got.blocks[0].keys.join() === 'a,b' && got.blocks[0].content === 'Text <b>kept</b>, 3 < 4.');
    read('the same block twice', one + one, got => got.blocks.length === 1);
    read('the example copied', PROPOSE, got => got.blocks.length === 0);
    read('no quotes and other names', "<OP type=edit id='e1><keywords>/a,b/i</keywords><settings>use: constant; order=5</settings></OP>", got => got.blocks[0]?.op === 'change' && got.blocks[0].id === 'e1' && got.blocks[0].keys.join('|') === '/a,b/i' && got.blocks[0].set.use === 'always' && got.blocks[0].set.order === 5);
    read('a forgotten end', '<op type="delete" id="e1"><op type="delete" id="e2"></op>', got => got.blocks.map(block => block.id).join() === 'e1,e2');
    read('cut short', `${one}<op type="new"><title>B</title><content>Half`, got => got.cut && got.blocks.length === 1);
    read('a block with nothing in it', `<op type="change" id="e1"></op>${one}`, got => got.broken === 1 && got.blocks.length === 1);
    read('reading more', '<op type="read" ids="e1, e2"/><op type="find">old fire</op>', got => got.reads.join() === 'e1,e2' && got.finds.join() === 'old fire' && !got.words);
    read('a setting', '<op type="set" id="s3"><value>Large</value></op><op type="set" id="s4">off</op><op type="show" name="Themes"></op><op type="set" id="ID">the new value</op>', got => got.blocks.map(block => `${block.op} ${block.id || block.title} ${block.content}`).join() === 'set s3 Large,set s4 off,show Themes ');
    read('a note, bare, tagged, and to clear', '<op type="note">\nBe [CHAR].\n</op><op type="note"><content>Short.</content></op><op type="note"></op><op type="note">\nThe whole new note\n</op>', got => got.blocks.map(block => `${block.op}:${block.content}`).join('|') === 'note:Be [CHAR].|note:Short.|note:');
    if (problems.length) fail('The assistant\'s answers', new Error(problems.join('\n        ')));
    else ok('The assistant reads answers as models write them (10 answers)');
} catch (error) {
    fail('The assistant\'s answers', error);
}

// Sync on WebDAV: an upload made without what another device just wrote is refused, and leaves the vault alone.
try {
    const { VaultMovedError, WebDavVault } = await import(new URL('src/features/sync/providers.ts', root));
    const realFetch = globalThis.fetch;
    const vault = new Map([['manifest.enc', { text: 'first', mark: '"1"' }]]);
    let marks = 1;
    const put = (name, text) => vault.set(name, { text, mark: `"${++marks}"` });
    globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
        const name = String(url).split('/pocket-tavern-sync/')[1] ?? '';
        if (method === 'MKCOL') return new Response(null, { status: 201 });
        if (method === 'PUT') put(name, body);
        const file = vault.get(name);
        return file ? new Response(method === 'GET' ? file.text : null, { status: 200, headers: { etag: file.mark } }) : new Response(null, { status: 404 });
    };
    const problems = [];
    try {
        const upload = text => [{ path: 'chats/a.enc', text }, { path: 'manifest.enc', text }];
        const late = new WebDavVault({ url: 'https://dav.example' });
        await late.checkRemoteChanged();
        put('manifest.enc', 'other device');
        const error = await late.putBatch(upload('late'), '').then(() => null, reason => reason);
        if (!(error instanceof VaultMovedError)) problems.push('a late upload was not refused');
        if (vault.has('chats/a.enc') || vault.get('manifest.enc').text !== 'other device') problems.push('a late upload wrote to the vault');
        const next = new WebDavVault({ url: 'https://dav.example' });
        await next.checkRemoteChanged();
        await next.putBatch(upload('one'), '');
        await next.putBatch(upload('two'), '');
        if (vault.get('manifest.enc').text !== 'two') problems.push('an upload in two parts did not finish');
    } finally {
        globalThis.fetch = realFetch;
    }
    if (problems.length) fail('Sync on WebDAV with two devices at once', problems.join('; '));
    else ok('Sync on WebDAV never writes over what another device just saved');
} catch (error) {
    fail('Sync on WebDAV with two devices at once', error);
}

// The first start: whose key was pasted, and the address of a program, from what people really paste.
try {
    const { cleanKey, fullAddress, ownerOf, PROVIDERS } = await import(new URL('src/features/providers.ts', root));
    const cases = [
        [ownerOf('sk-or-v1-0a1b'), 'openrouter'], [ownerOf(' "sk-ant-api03-x"\n'), 'claude'], [ownerOf('AIzaSyX'), 'makersuite'],
        [ownerOf('sk-proj-abc'), 'openai'], [ownerOf(`sk-${'0f'.repeat(16)}`), 'deepseek'], [ownerOf('Bearer gsk_abc'), 'groq'],
        [ownerOf('sk-something'), ''], [ownerOf(''), ''],
        [cleanKey(' sk-or-\n v1-ab '), 'sk-or-v1-ab'],
        [fullAddress('192.168.1.5:1234'), 'http://192.168.1.5:1234/v1'], [fullAddress('http://localhost:5001/'), 'http://localhost:5001/v1'],
        [fullAddress('https://ai.example/api/v1/chat/completions'), 'https://ai.example/api/v1'], [fullAddress('http://'), ''], [fullAddress('  '), ''], [fullAddress('not an address'), ''],
    ];
    const problems = cases.filter(([got, want]) => got !== want).map(([got, want]) => `"${got}" should be "${want}"`);
    if (new Set(PROVIDERS.map(item => item.id)).size !== PROVIDERS.length) problems.push('a provider is listed twice');
    if (problems.length) fail('The first start reads keys and addresses', problems.join('; '));
    else ok(`The first start reads keys and addresses (${cases.length} of them)`);
} catch (error) {
    fail('Reading keys and addresses', error);
}

// Create reads what the AI wrote again on the device: what is wrong is found, and good writing is left alone.
try {
    const { faultsOf } = await import(new URL('src/features/create-faults.ts', root));
    const { AVOID } = await import(new URL('src/features/create-options.ts', root));
    const look = { base: 'first', avoid: AVOID, words: 40, headings: 0, name: 'Ida', second: false };
    const good = '*The smoker has gone out again. Ida shakes it, sniffs, and hands it over without turning round.* "Hold that. No, the other end." *A bee walks along the rim of her glove.* "You came about the honey or about my brother?"';
    const cases = [
        ['good writing', good, look, null],
        ['worn-out words', `${good} Her voice was barely above a whisper.`, look, 'worn-out'],
        ['acting for the player', `${good} [USER] nods and steps closer.`, look, 'decides for [USER]'],
        ['a first message without speech', good.replace(/"[^"]*"/g, 'She talks for a while about the hives and the weather.'), look, 'never speaks'],
        ['ending on a question about you', `${good} What do you do?`, look, 'asking for an answer'],
        ['too few example lines', '[USER]: Hello.\n[CHAR]: "Mind the step."', { ...look, base: 'talk', words: 10 }, 'exchanges'],
        ['too thin', 'She keeps bees.', { ...look, base: 'who', words: 200 }, 'thin'],
        ['its own name on the list', 'Elara keeps bees on the roof of the mill.', { ...look, base: 'who', words: 9, name: 'Elara' }, null],
    ];
    const problems = cases.filter(([, text, about, want]) => {
        const found = faultsOf(text, about);
        return want ? !found.some(fault => fault.includes(want)) : found.length;
    }).map(([name, text, about]) => `${name}: ${faultsOf(text, about).join(' ') || 'nothing found'}`);
    if (problems.length) fail("Create's second look", problems.join('; '));
    else ok(`Create's second look finds what is wrong and leaves the rest (${cases.length} texts)`);
} catch (error) {
    fail("Create's second look", error);
}

if (failed) {
    console.log(`\n${failed} check(s) failed.`);
    process.exit(1);
}
console.log('\nAll checks passed.');
