// Builds Pocket Tavern into dist/, the files SillyTavern loads (manifest.json names dist/index.js and
// dist/style.css). dist/ is committed, because people install and update with git and never run a build.
//
//   npm run build            build once
//   npm run watch            build again on every change (reload SillyTavern to see it)
//   node build.mjs --verify  build in memory and fail if dist/ is not exactly that (CI and npm run check)
//
// - Every file goes straight into dist/, never deeper: src/core/root.ts finds Pocket Tavern's folder as
//   the one above the file it runs from.
// - The languages in locales/ and the voice engine stay separate files, loaded only when first needed.
// - SillyTavern's own modules (/script.js, /scripts/…) are not bundled: they are imported from SillyTavern.
// - dist/testing.js is for the browser tests only. It shares dist/index.js's chunks, so the tests reach
//   the modules the app is running.
import * as esbuild from 'esbuild';
import { readdir, readFile, rm, mkdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeOutSelectors } from './build-css.mjs';

const ROOT = fileURLToPath(new URL('./', import.meta.url));
const OUT = join(ROOT, 'dist');
const watch = process.argv.includes('--watch');
const verify = process.argv.includes('--verify');

// Oldest browsers Pocket Tavern supports. Safari 15 keeps iPhones and iPads from iOS 15 on; esbuild rewrites
// newer syntax for them. It cannot rewrite a regex lookbehind, so tests/check.mjs looks for one in dist/.
const TARGET = ['chrome100', 'edge100', 'firefox100', 'safari15'];

const BANNER = 'Pocket Tavern, built from src/ by build.mjs. Do not edit: change src/ and run npm run build.';

/** @type {esbuild.BuildOptions} */
const shared = {
    absWorkingDir: ROOT,
    bundle: true,
    minify: true,
    sourcemap: 'linked',
    // Maps point at the files in src/, which every install has, so they stay small.
    sourcesContent: false,
    target: TARGET,
    charset: 'utf8',
    legalComments: 'eof',
    logLevel: 'warning',
    metafile: true,
    write: !verify,
};

const jsOptions = {
    ...shared,
    entryPoints: { index: 'src/main.ts', testing: 'src/testing.ts' },
    outdir: 'dist',
    entryNames: '[name]',
    chunkNames: '[name]-[hash]',
    format: 'esm',
    splitting: true,
    platform: 'browser',
    external: ['/script.js', '/scripts/*'],
    banner: { js: `// ${BANNER}` },
};

/** Selectors written the way browsers match them fastest (build-css.mjs). */
const fastSelectors = {
    name: 'fast-selectors',
    setup(build) {
        build.onLoad({ filter: /\.css$/ }, async ({ path }) => ({ contents: writeOutSelectors(await readFile(path, 'utf8')), loader: 'css' }));
    },
};

const cssOptions = {
    ...shared,
    // Spaces and comments only: values stay exactly as written (0.84, not .84), because themes, extensions and
    // tests read Pocket Tavern's custom properties back. Shortening them saved 0.3%.
    minify: false,
    minifyWhitespace: true,
    plugins: [fastSelectors],
    entryPoints: { style: 'styles/index.css' },
    outdir: 'dist',
    entryNames: '[name]',
    // The Arabic letters (styles/fonts.css): a file each, downloaded only when a page shows Arabic.
    loader: { '.woff2': 'file' },
    assetNames: '[name]-[hash]',
    banner: { css: `/* ${BANNER} */` },
};

/** Files the build made, relative to dist/. */
const outputsOf = results => results.flatMap(result => Object.keys(result.metafile.outputs)).map(file => relative('dist', file));

async function filesInDist() {
    const entries = await readdir(OUT, { recursive: true, withFileTypes: true }).catch(() => []);
    return entries.filter(entry => entry.isFile()).map(entry => relative(OUT, join(entry.parentPath, entry.name)));
}

/** Removes files a build no longer makes (old chunk names), and fails if any output left dist/'s top level. */
async function tidy(results) {
    const made = new Set(outputsOf(results));
    const deeper = [...made].filter(file => file.includes('/'));
    if (deeper.length) throw new Error(`Built files must sit straight in dist/: ${deeper.join(', ')}`);
    for (const file of await filesInDist()) if (!made.has(file)) await rm(join(OUT, file));
}

/** Builds both, and fails on a warning too (a duplicate key in a language file, say): dist/ is shipped as is. */
async function buildAll() {
    const results = await Promise.all([esbuild.build(jsOptions), esbuild.build(cssOptions)]);
    const warnings = results.reduce((sum, result) => sum + result.warnings.length, 0);
    if (warnings) {
        console.error(`The build gave ${warnings} warning(s), shown above. Fix them first.`);
        process.exit(1);
    }
    return results;
}

if (verify) {
    const results = await buildAll();
    const built = new Map(results.flatMap(result => result.outputFiles).map(file => [relative(OUT, file.path), Buffer.from(file.contents)]));
    const onDisk = await filesInDist();
    const problems = [];
    for (const [file, bytes] of built) {
        const disk = await readFile(join(OUT, file)).catch(() => null);
        if (disk === null) problems.push(`missing: dist/${file}`);
        else if (!disk.equals(bytes)) problems.push(`out of date: dist/${file}`);
    }
    for (const file of onDisk) if (!built.has(file)) problems.push(`not made by the build: dist/${file}`);
    if (problems.length) {
        console.error(`dist/ does not match src/. Run npm run build and commit dist/.\n  ${problems.slice(0, 12).join('\n  ')}`);
        process.exit(1);
    }
    console.log(`dist/ matches src/ (${built.size} files).`);
} else if (watch) {
    await mkdir(OUT, { recursive: true });
    const last = { js: null, css: null };
    const report = name => ({
        name: `tidy-${name}`,
        setup(build) {
            build.onEnd(async result => {
                if (result.errors.length) return;
                last[name] = result;
                if (last.js && last.css) await tidy([last.js, last.css]);
                console.log(`[${new Date().toLocaleTimeString()}] built ${name}`);
            });
        },
    });
    const contexts = await Promise.all([
        esbuild.context({ ...jsOptions, plugins: [report('js')] }),
        esbuild.context({ ...cssOptions, plugins: [fastSelectors, report('css')] }),
    ]);
    await Promise.all(contexts.map(context => context.watch()));
    console.log('Watching src/, styles/, locales/ and changelog.ts. Ctrl+C stops.');
} else {
    await mkdir(OUT, { recursive: true });
    const results = await buildAll();
    await tidy(results);
    const sizes = await Promise.all(outputsOf(results).filter(file => !file.endsWith('.map')).map(async file => [file, (await readFile(join(OUT, file))).length]));
    const total = sizes.reduce((sum, [, size]) => sum + size, 0);
    console.log(`Built ${sizes.length} files into dist/ (${(total / 1024).toFixed(0)} KB without maps).`);
}
