// Draws the brand's pictures from their sources in docs/brand:
//   banner.html -> banner.jpg (README, posts: 2560x1280) and social-preview.jpg (GitHub's link preview: 1280x640, under 1 MB)
//   logo.svg    -> logo.png, and the app's icons in assets/ (icon.svg, 192, 512, and one a phone may cut into any shape)
//   CHROME_CHANNEL=chrome node brand.mjs
import { chromium } from 'playwright';
import { copyFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const at = path => fileURLToPath(new URL(`../${path}`, import.meta.url));
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined, args: ['--enable-unsafe-swiftshader'] });
for (const [scale, file] of [[2, 'banner.jpg'], [1, 'social-preview.jpg']]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: scale });
    // The banner's 3D parts are modules, which a browser loads only from a web address: this one leads to these folders.
    await page.route('http://brand.test/**', route => {
        const path = decodeURIComponent(new URL(route.request().url()).pathname);
        const file = path.startsWith('/three/') ? `tests/node_modules${path}` : path.startsWith('/screenshots/') ? `docs${path}` : `docs/brand${path}`;
        return route.fulfill({ path: at(file) });
    });
    page.on('pageerror', error => { throw error; });
    await page.goto('http://brand.test/banner.html', { waitUntil: 'networkidle' });
    await page.waitForSelector('body[data-ready]', { timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: at(`docs/brand/${file}`), type: 'jpeg', quality: 90 });
    await page.close();
    console.log(`  ✓ ${file}`);
}
const logo = await readFile(at('docs/brand/logo.svg'), 'utf8');
// Android cuts a maskable icon into a circle or any other shape: the tile fills the square and the mark stays in the middle.
const mask = logo.replace(' rx="114"', '').replace('translate(118 114) scale(.845)', 'translate(148 141) scale(.67)');
for (const [size, file, svg] of [[512, 'docs/brand/logo.png', logo], [192, 'assets/icon-192.png', logo], [512, 'assets/icon-512.png', logo], [512, 'assets/icon-maskable-512.png', mask]]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<body style="margin:0"><img style="display:block;width:${size}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`);
    await page.waitForFunction(() => document.images[0].complete);
    await page.screenshot({ path: at(file), omitBackground: true });
    await page.close();
    console.log(`  ✓ ${file}`);
}
await copyFile(at('docs/brand/logo.svg'), at('assets/icon.svg'));
await browser.close();
