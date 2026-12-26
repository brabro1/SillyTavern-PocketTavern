# Developing Pocket Tavern

Pocket Tavern is strict TypeScript and CSS. esbuild bundles them into `dist/` as JavaScript and CSS, and SillyTavern loads `dist/index.js` and `dist/style.css`, which `manifest.json` names. `dist/` is committed: people install and update with git and never run a build. How we work, and the rules that never bend, are in [`AGENTS.md`](../AGENTS.md). How it should look and behave is in [`DESIGN.md`](../DESIGN.md).

> [!NOTE]
> Edit `src/`, `styles/` and `locales/`, never `dist/`. Run `npm run watch` while you work: it rebuilds on every save, and you see the change when you reload SillyTavern. Commit `dist/` with your change; `npm run check` fails when it does not match, or on any type error.

## What you need

- **Node 22.18+** (Node 24 recommended) for the build, the checks and the tests. The checks import the `.ts` sources directly, which needs a Node that strips types.
- **A SillyTavern checkout** (1.19 or newer) used only for testing, with its **own data folder**. Never point tests at your real SillyTavern data: tests create and delete characters and change settings.
- **Chrome** (tests use `CHROME_CHANNEL=chrome`) or Playwright's Chromium, plus Playwright's **WebKit** for iPhone and iPad checks.
  - On Linux other than Ubuntu (Arch, Fedora, …) Playwright's WebKit is an Ubuntu build that needs Ubuntu's ICU 74 and `libxml2.so.2`. Install those versions alongside your own (on Arch, the AUR has them), or run `ENGINE=webkit node ios.mjs` in an Ubuntu container.

## Set up a test SillyTavern

1. Make an empty data folder, for example `~/pt-test-data`.
2. Link this repo into it as an extension, so edits show up at once:
   - Windows (PowerShell): `New-Item -ItemType Junction -Path ~\pt-test-data\default-user\extensions\SillyTavern-PocketTavern -Target <this repo>`
   - macOS or Linux: `mkdir -p ~/pt-test-data/default-user/extensions && ln -s <this repo> ~/pt-test-data/default-user/extensions/SillyTavern-PocketTavern`
3. Start SillyTavern on its own port with that data:
   ```
   node server.js --dataRoot ~/pt-test-data --port 8123 --browserLaunchEnabled false
   ```
4. Open `http://127.0.0.1:8123`. Use **test data only**: SillyTavern's sample characters, plus a few characters, personas and a long lorebook you make up. Tests create what they need on a fresh instance.
5. For compatibility work, install other extensions (Guided Generations, Input History, Quick Replies, Moonlit Echoes, …) **in this test data folder only**. While Moonlit Echoes is on it draws the messages, so run the suites that check Pocket Tavern's own looks (`e2e/chat.mjs`, `e2e/settings.mjs`, `e2e/look.mjs`) without it.

Install the tools once: `npm install` in the repo root (the build and TypeScript) and `cd tests && npm install` (the browser tests).

## Build

Run from the repo root.

| Command | What it does |
|---|---|
| `npm run build` | Builds `src/`, `styles/` and `locales/` into `dist/`: `index.js`, chunks shared with `testing.js`, one file per language and the voice engine (each loaded only when first needed), `style.css`, and source maps that point back at `src/` |
| `npm run watch` | Builds again on every save. Reload SillyTavern to see the change |
| `node build.mjs --verify` | Builds in memory and fails if `dist/` differs. `npm run check` runs it, and so does CI |
| `npm run typecheck` | The type check alone (`tsc -p .`, strict, nothing written). `npm run check` runs it too |

`build-css.mjs` rewrites each selector that ends in a list, such as `.a :is(.b, .c)`, as single selectors with the same meaning and weight, because browsers match those much faster. Write them as you like in `styles/`.

The build targets Safari 15 and up (`TARGET` in `build.mjs`). It fails on any warning, such as a key written twice in a language file. esbuild only removes the types; it never checks them, so run `npm run typecheck` (or keep an editor with TypeScript open) as you work.

### TypeScript

- `tsconfig.json` is strict and allows only syntax that erases to plain JavaScript (no `enum`, `namespace` or constructor parameter properties). Types never change what runs.
- No `any`, `@ts-ignore` or `@ts-expect-error` without a `// reason:` comment on that line. Prefer `unknown` and narrow it.
- SillyTavern's own modules (`/script.js`, `/scripts/…`) are typed in `types/st/`, and `getContext()` in `types/sillytavern.d.ts`: only what Pocket Tavern uses, checked against SillyTavern's code (`types/README.md`).
- DOM lookups give `HTMLElement` by default (`types/dom.d.ts`). A lookup by tag name keeps its exact type (`'input'` gives `HTMLInputElement`), and a selector constant in `src/st/selectors.ts` can carry its element type: `'#send_textarea' as Selector<HTMLTextAreaElement>`.
- Parts that start-up hands to a module are typed from `AppDeps` (`src/core/deps.ts`): `let deps: Pick<AppDeps, 'context' | 'settings'> = null!`.

## Checks and tests

Run from `tests/`. Point them at your test instance with `ST_URL=http://127.0.0.1:8123 CHROME_CHANNEL=chrome`.

| Command | What it checks | When |
|---|---|---|
| `npm run check` | Offline: the type check, every module imports, `dist/` matches `src/`, theme contrast, token scales, no `backdrop-filter`, versions agree, locales complete, no regex lookbehind, one icon per Settings row, and the README and newest release notes follow AGENTS.md → 8.1 (length, no process words or code) | Always. Also runs in CI |
| `node ready.mjs` | Gets an **empty** test SillyTavern ready for the tests below: its first questions answered, made-up people with chats, Chat Completion chosen | Once, on a new test copy |
| `ST=<SillyTavern's folder> bash ci.sh ready`, then `… bash ci.sh e2e/chats` | What CI does: one test on a SillyTavern of its own, started from a copy of the data `ready` made. `DATA` and `PORT` choose others | To repeat a failure from CI |
| `node phone.mjs` | Walks through the interface on a phone and on desktop; turning Pocket Tavern off leaves nothing behind | Always. Also runs in CI |
| `node e2e/components.mjs` | Every component in `src/ui/`: behaviour, touch sizes, focus ring, and screenshots on both layouts, light, dark and right-to-left (`results/components/`) | Any change to a component or `styles/tokens.css`. Also runs in CI |
| `node e2e/chats.mjs` | The Chats place: the Assistant, chats grouped by character, a row's ⋯, Search everything, opening and leaving a chat, desktop's panel, Chats as the home, start-up without a flash (`results/chats/`). Makes two throwaway chats and deletes them | Any change to the Chats page or chat rows. Also runs in CI |
| `node e2e/chat.mjs` | The chat: header, messages and their actions, versions, thinking, long messages, code, Jump to latest, the loading placeholders (`results/chat/`). Works in a throwaway chat it deletes afterwards | Any change to the chat or its messages. Also runs in CI |
| `node e2e/characters.mjs` | The Characters place: the picture-card grid, the Filter sheet and card menu, a character's page and its ⋯, Edit without opening the chat, Back (`results/characters/`). Changes no character | Any change to Characters, the character page or the editor. Also runs in CI |
| `node e2e/select.mjs` | Select several in Characters: the ticks and the bar, a choice that stays through search and pages, Tags, Favorite, Duplicate and Delete, every way out; the page arrows with the keyboard up (`results/select/`). Makes twelve characters and deletes them | Any change to the Characters list, its page arrows or Back. Also runs in CI |
| `node e2e/words.mjs` | None of Pocket Tavern's own words are cut: its pages in all seven languages at four sizes. `LANGS=ru-ru` runs one | Any change to rows, tabs, buttons or translations. Also runs in CI |
| `node e2e/ai.mjs` | The AI place: the status card (connected, and not connected with Connect and the tab's dot), the quick rows, the rows to SillyTavern's screens, Prompts with Chat Completion (`results/ai/`). Switches the API back afterwards | Any change to the AI page or SillyTavern's AI screens. Also runs in CI |
| `node e2e/settings.mjs` | The Settings place: the hub (one icon per row, Custom CSS listed once), Appearance (theme cards, a segmented setting), Messages, Interface, Your CSS with SillyTavern's Custom CSS, the filter field, Pocket Tavern (every switch in groups, in step with the Extensions panel), About, and Back to Settings (`results/settings/`). Puts every setting back | Any change to the Settings pages or switches. Also runs in CI |
| `node e2e/look.mjs` | Making Pocket Tavern your own: Interface (Edges, Corners, Depth), a theme made on Appearance and edited live, export and import, Picture first, Your CSS (applied, switched off, kept last), the Messages choices, deleting a theme, and nothing left behind when Pocket Tavern turns off (`results/look/`). Puts every setting back | Any change to Appearance, Messages, Interface, Your CSS, the theme editor or the tokens |
| `node e2e/unified.mjs` | One look (`DESIGN.md` → One look): a theme with loud colours, a serif interface font and other corners, then every page on both layouts; fails on any colour, font, corner or animation that does not follow (`results/unified/`). `LAYOUT=phone` or `desktop` runs one. Puts every setting back | Any new page, any restyled SillyTavern screen, any change to the tokens or a component. Also runs in CI |
| `node e2e/lorebooks.mjs` | The Lorebooks place: the Lorebooks page (Active lorebooks, Activation settings, New lorebook, Import, every lorebook), a lorebook's page with its name in the header, Activation settings, Back, and deleting the open lorebook (`results/lorebooks/`). Makes and deletes its own test lorebook | Any change to the Lorebooks page or SillyTavern's World Info screen. Also runs in CI |
| `node e2e/assistant.mjs` | The assistant in a lorebook with a stand-in for the AI: cards accepted, refused, edited and taken back, what it reads, Only talk, Stop, no answer, an answer cut short, kept after a reload, turned off (`results/assistant/`). `LAYOUT=phone` or `desktop` runs one, `ENGINE=webkit` Safari. Makes and deletes its own lorebook; never calls a model | Any change to `src/features/assistant/` or its page. Also runs in CI |
| `node e2e/assistant-app.mjs` | The assistant with the app itself: settings found while typing, looked up in the settings and the guide, changed through a card and put back, what it may only show, Show it and Back, its switch (`results/assistant-app/`). `LAYOUT` and `ENGINE` as above. Puts back every setting; never calls a model | Any change to `src/core/setting-map.ts`, `src/ui/setting-read.ts`, `src/features/assistant/app.ts`, or a new kind of row on a settings page. Also runs in CI |
| `node e2e/back.mjs` | Back and the browser's history: one step per open page, a slow browser never closes a page by itself or leaves SillyTavern, Forward opens nothing, and a reload leaves nothing in the way. `LAYOUT` and `ENGINE` as above | Any change to `src/shell/history.ts`, or a new layer Back closes. Also runs in CI |
| `node e2e/assistant-chat.mjs` | The assistant on the main screen, with the open chat and on the AI's pages: its button there and Back, what it is told, the Author's Note as a card and taken back, that no message changes, a talk for each chat, the robot on Presets, API and Formatting, its switches (`results/assistant-chat/`) |
| `node e2e/assistant-people.mjs` | The assistant with a character and a persona, and its first page: parts changed, added, taken away and taken back, something new from a proposal, one opened by name, Back, its switches (`results/assistant-people/`). `LAYOUT` and `ENGINE` as above. Makes and deletes its own character and persona; never calls a model | Any change to `src/features/assistant/`, `src/features/create*.ts` or their pages. Also runs in CI |
| `node e2e/story.mjs` | The Story page: a recap from a stand-in reply (in parts, stopped, updated, edited), Moments that open an older message, the Map of a chat with three branches, New path from here (`results/story/`). Makes its own chats and deletes them; never calls a model; switches the API back | Any change to the Story page. Also runs in CI |
| `node e2e/play.mjs` | What helps while you play: Right now, Memory, What happens next and Texts with a stand-in for the AI; what each reply is told, reading along by itself, deleted messages, a group, each one turned off, and nothing left when Pocket Tavern is off (`results/play/`). `LAYOUT=phone` or `desktop` runs one, `ENGINE=webkit` uses Safari's engine. Makes its own chats and group and deletes them; never calls a model | Any change to these four, the chat store or how the AI is asked. Also runs in CI |
| `node e2e/first-start.mjs` | The first start on a SillyTavern nobody has set up (the test answers for the server, so the test copy is never changed): a key that works and one that does not, a program on this computer, your persona, the first chat, not coming again, and never for people who already use it (`results/first-start/`). `LAYOUT` and `ENGINE=webkit` as above; never calls a model | Any change to the first start or how it connects. Also runs in CI |
| `node e2e/tauritavern.mjs` | TauriTavern's own parts played by the test in a plain SillyTavern: Back on Android, its page movement, its Panel Runtime option and its agent, each given back when Pocket Tavern is off (`results/tauritavern/`). Changes no data | Any change to `src/compat/tauritavern.ts`, Back, or how pages open |
| `node e2e/rtl.mjs` | Arabic: the Arabic font, SillyTavern's own pages and the chat from right to left on the side of the window they belong, English paragraphs inside, and English itself untouched. `ENGINE=webkit` runs it as Safari |
| `node e2e/prompts.mjs` | The preset's prompts from + and from the button at the top of a chat, Back to the chat, and ✎ and ⋯ in one row with SillyTavern's Expand Message Actions on. `ENGINE=webkit` runs it as Safari |
| `node e2e/scene.mjs` | Scene view: a chat read a few lines at a time by tap, button and keys, a reply waited for, streamed and written again (from a stand-in), the character's picture following the mood, the chat coming back for search and editing, kept with the chat, and a group (`results/scene/`). Makes its own chats and group and deletes them; never calls a model; switches the API back | Any change to Scene view, the chat's header or the message box. Also runs in CI |
| `node e2e/create.mjs` | Create: a character planned and written by a stand-in reply (changed, compared, stopped, checked, tried out, given a picture, kept after a reload), a persona, a lorebook entry and a whole lorebook, then the first three improved, and what SillyTavern stored: only what changed (`results/create/`). Deletes what it makes; never calls a model; switches the API back | Any change to Create or SillyTavern's character, persona or lorebook saving. Also runs in CI |
| `node e2e/bars.mjs` | Bar themes: a ready-made one on every bar, words that read, the switches, Find themes and a Firefox theme put on, a picture and a shared file opened, the editor, export and import, deleting with its pictures, and nothing left behind when Pocket Tavern turns off (`results/bars/`). Mozilla's site is a stand-in, so nothing goes out; `ENGINE=webkit` for Safari's engine | Any change to bar themes, the top bar's or the menu's structure and colours. Also runs in CI |
| `node e2e/options.mjs` | The settings of Create and the Story tools: what new ones start with reaches the page and the AI, the second look, your own instruction for a part, and each feature turned off and on (`results/options/`). Never calls a model; puts every setting back | Any change to these settings, the instructions Create sends, or the shared setting fields. Also runs in CI |
| `node e2e/draft.mjs` | The Draft helper: the + menu's Write group, Writing as, Enhance my draft through Impersonate with a canned reply (cleaned), the result bar (Regenerate, ‹, Discard), its settings page, and the switch taking everything away (`results/draft/`). Never calls a model; switches the API back | Any change to the Draft helper or the message box. Also runs in CI |
| `node ios.mjs` / `ENGINE=webkit node ios.mjs` | iPhone and iPad sizes with Safari's keyboard simulated | Anything on phones, fixed layers or the keyboard. Run both |
| `node compat.mjs` | Guided Generations, Input History and Quick Replies, with AI requests blocked, and the message box tool row at 320, 360 and 412 px | Compatibility work (patches live in `src/compat/` and `styles/compat/`, one file per extension) |
| `node moonlit.mjs` | Moonlit Echoes, the real extension: every chat style drawn exactly as without Pocket Tavern, the switch, chat style, presets and settings on Messages, its colour as an accent, a style kept after a reload, and nothing left when Pocket Tavern is off (`results/moonlit/`). `LAYOUT=phone` or `desktop` runs one, `ENGINE=webkit` uses Safari's engine | Any change to the chat's looks, the message box's room, or this extension |
| `node perf.mjs` | Frame and style timing with Pocket Tavern on and off (`ONLY="scroll,type"` runs some steps, `PROFILE="<step>"` profiles one) | Typing, scrolling, streaming, opening screens |
| `node audit.mjs results/audit` | Screenshots of every screen at phone, small phone, landscape and desktop sizes, with overflow and console errors listed | Any layout change. Look at every picture |
| `node screenshots.mjs [name …]` | Retakes the README's pictures. Point it at an **empty** test SillyTavern: `showcase.mjs` fills it with chats with Seraphina, who leads every picture, and a few made-up people drawn by `showcase-art.mjs`. A stand-in answers for the AI | Releases that change the look. Look at every picture |
| `CHROME_CHANNEL=chrome node brand.mjs` | Draws the banner and social preview from `docs/brand/banner.html` (its devices are 3D: `devices.js`), and the logo and app icons from `docs/brand/logo.svg` | When the logo, or a picture in the banner (`picture-first`, `desktop`), changes |

### Inside TauriTavern

TauriTavern is always supported (`AGENTS.md` → Rules, 11). It runs the same page in an app, with its own server, its own Back on Android and options that change SillyTavern's pages (Panel Runtime, Chat DOM Virtualization). `e2e/tauritavern.mjs` plays those parts in a plain SillyTavern, so it runs anywhere. For what you changed, also run its own suite against TauriTavern's web page with a stand-in for the app's side (the same commands, with `ST_URL` pointing there), and try it in the real app before a release. TauriTavern is AGPL: read it, never copy from it.

### What measuring taught us

- **"Faster long chats"** (`content-visibility: auto` on messages) halves the work of a streamed reply and cuts resizing by two thirds, but scrolling costs about 2 ms more per frame at 4× CPU slowdown (messages are drawn as they come on screen). Keep it on by default; measure both before changing it.
- **Opening a chat** took 3 of its 4.6 s (long chats, a preset with 60 regex scripts, 4× CPU slowdown) in drawing 100 messages before showing any. `src/features/newest-first.ts` draws the few that fill the screen, and the rest later: 1.6 to 2 s. SillyTavern also reads whole chat files to list recent chats, so Chats asks for the newest ten and keeps the rest (`src/shell/chats-home.ts`).
- **`history.pushState` costs about 9 ms** on SillyTavern's page (0.1 ms on a plain page): Chromium saves the state of every form control, and SillyTavern has thousands. Push only when a layer really opens, after its animation (`src/shell/history.ts` waits 220 ms), never per frame or keystroke.

To recheck a few steps, `ONLY="a–z strip|sheet has a title" node phone.mjs` runs only the steps whose names contain one of the words. Gate on the exit code (`(node phone.mjs > log.txt) || exit 1`). A pipe hides failures. Screenshots go in `tests/results/`, which git ignores.

### Older versions

`src/core/versions.ts` lists every released version. `node versions.mjs <folder>` makes the repository they are installed from, `PocketTavern-Versions`: one branch per version, with only what SillyTavern runs. It never pushes. The tests play SillyTavern's answers about extensions; inside TauriTavern try one by hand.

## Where things go

```
manifest.json    names dist/   build.mjs      builds src/ and styles/ into dist/
src/main.ts      boot          src/core/      SillyTavern bridge, settings, lifecycle, h(), i18n
src/shell/       navigation, page stack, sheets/dialogs/popovers, keyboard
src/ui/          components    src/views/     Chats, chat, characters, AI, lorebooks, settings
src/st/          SillyTavern's own screens (mark, hide, restyle)
src/compat/      other extensions             src/features/  translate, drafts, pictures, …
src/themes/      themes        locales/       one file per language
styles/          index.css (imports the rest in order), tokens.css, base.css, components/, views/, st/, compat/
types/           SillyTavern's types and the DOM helpers   tsconfig.json  the type check
```

`AGENTS.md` lists who owns each folder.

## Common tasks

**A new component**
1. Write its rule in `DESIGN.md` → Components (anatomy, sizes, states, phone and desktop).
2. Build it in `src/ui/<name>.ts` with `h()`, and style it in `styles/components/<name>.css` with tokens only. Import the stylesheet from `styles/index.css`.
3. Use it from views. Never re-style it locally in a view.

**A new view or screen**
1. Place it in the map in `DESIGN.md` → Information architecture. It needs exactly one home.
2. Build it in `src/views/<name>.ts` and `styles/views/<name>.css` (imported from `styles/index.css`). Read data with `getContext()` and events. Write through SillyTavern's own controls or functions.
3. Register its mount and teardown in the lifecycle registry, and wrap every callback you hand to SillyTavern or the browser in `safe()`. Add an e2e test file. If the test calls the view's functions in the page, export the module from `src/testing.ts` and import it from `dist/testing.js`.

**Restyling a SillyTavern screen:**
- Add the SillyTavern selectors you need to `src/st/selectors.ts` (nowhere else).
- Mark its elements from `src/st/` and style them in `styles/st/`.
- Never move SillyTavern's nodes. Comment every `!important`.

**Borrowing from another project:** code only from MIT, BSD, ISC or Apache-2.0 projects, with credit in the README. SillyTavern and AGPL extensions (AstraProjecta and many others) are for ideas only.

**A compatibility patch:** `src/compat/<extension>.ts` and `styles/compat/<extension>.css`, keyed on the extension's own markup so it does nothing when the extension is missing. Add a step to `compat.mjs` and check with the real extension installed.

**A theme**
1. Add it to `src/themes/` with every colour role from `DESIGN.md` → Tokens.
2. `npm run check` verifies contrast and that it is flat.
3. Take light and dark screenshots of a chat, a page and a sheet.

**Words and languages**
- Wrap visible English text in `t("…")` and add the same key to every file in `locales/` (`es`, `pt`, `ru`, `zh`, `ja`, `ar`). `npm run check` fails if one is missing.
- Never pass user data (names, chat text, entry titles) through `t()`.
- To add a language, add `locales/<code>.ts` and register it in `src/core/i18n.ts`. If it is right-to-left, mark it as RTL there and take screenshots in it.

**A release:** follow `AGENTS.md` → Commits and releases.
