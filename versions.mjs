// Makes the repository of older versions (src/core/versions.ts → OLDER_REPO): node versions.mjs <folder>. Each version gets a
// branch of its name with only what SillyTavern runs, so it downloads in seconds; branches already there are left alone.
// It never pushes. The folder's main branch only says what the repository is.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { VERSIONS } from './src/core/versions.ts';

const target = resolve(process.argv[2] ?? '');
if (!process.argv[2] || (existsSync(target) && !existsSync(join(target, '.git')))) {
    console.error('Usage: node versions.mjs <a new folder, or the clone of the versions repository>');
    process.exit(1);
}
const WHO = ['-c', 'user.name=brabro1', '-c', 'user.email=155927020+brabro1@users.noreply.github.com', '-c', 'commit.gpgsign=false'];
const git = (...args) => execFileSync('git', ['-C', target, ...WHO, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
/** Files for developers, and pictures only the README shows. */
const DEVELOPERS = ['.github', '.gitattributes', '.gitignore', 'tests', 'termux', 'AGENTS.md', 'CLAUDE.md', 'CONTRIBUTING.md', 'DESIGN.md', 'README.md', 'build.mjs', 'build-css.mjs', 'versions.mjs', 'package.json', 'package-lock.json', 'tsconfig.json', 'types'];

const commit = (branch, message, fill) => {
    git('checkout', '-q', '--orphan', `new-${branch}`);
    git('rm', '-rfq', '--ignore-unmatch', '.');
    fill();
    git('add', '-A', '-f');
    git('commit', '-qm', message);
    git('branch', '-M', branch);
};

if (!existsSync(target)) {
    mkdirSync(target, { recursive: true });
    git('init', '-q', '-b', 'start');
}
const there = new Set(git('for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes').split('\n').map(name => name.replace(/^origin\//, '')));
if (!there.has('main')) {
    commit('main', 'What this is', () => writeFileSync(join(target, 'README.md'), '# Older versions of Pocket Tavern\n\nEach branch holds one released version of [Pocket Tavern](https://github.com/brabro1/SillyTavern-PocketTavern). You do not need to install anything from here: in Pocket Tavern, open **Settings → About → Older versions** and pick one. Older versions get no fixes.\n'));
}
let made = 0;
for (const [version, , hash] of VERSIONS) {
    if (there.has(version)) continue;
    const folder = mkdtempSync(join(tmpdir(), 'pt-version-'));
    try {
        execFileSync('tar', ['-x', '-C', folder], { input: execFileSync('git', ['archive', '--format=tar', hash], { maxBuffer: 1 << 29 }) });
        for (const name of DEVELOPERS) rmSync(join(folder, name), { recursive: true, force: true });
        // The guide is read by the assistant; the pictures are the README's.
        for (const name of existsSync(join(folder, 'docs')) ? readdirSync(join(folder, 'docs')) : []) if (name !== 'guide.md') rmSync(join(folder, 'docs', name), { recursive: true, force: true });
        const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'));
        if (manifest.version !== version) throw new Error(`${hash} is ${manifest.version}, not ${version}`);
        if (manifest.js.startsWith('dist/')) {
            for (const name of ['src', 'styles', 'locales', 'index.js', 'changelog.ts']) rmSync(join(folder, name), { recursive: true, force: true });
            for (const name of readdirSync(join(folder, 'dist'))) if (name.endsWith('.map')) rmSync(join(folder, 'dist', name));
        }
        // 2.7.0 came out with an unescaped apostrophe and started for no one.
        if (version === '2.7.0') writeFileSync(join(folder, 'changelog.js'), readFileSync(join(folder, 'changelog.js'), 'utf8').replace("SillyTavern's small blurry", "SillyTavern\\'s small blurry"));
        manifest.display_name = `Pocket Tavern ${version}`;
        writeFileSync(join(folder, 'manifest.json'), `${JSON.stringify(manifest, null, 4)}\n`);
        commit(version, `Pocket Tavern ${version}`, () => cpSync(folder, target, { recursive: true }));
        made += 1;
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
}
git('checkout', '-q', 'main');
console.log(`${made} versions added, ${VERSIONS.length} in all, in ${target}`);
