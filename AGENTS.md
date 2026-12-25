# Pocket Tavern: Agent Guide

**Pocket Tavern** (`SillyTavern-PocketTavern`) is a SillyTavern extension that turns SillyTavern into one calm, fast app on phones and computers. It is strict TypeScript and CSS, bundled by esbuild into `dist/`, the JavaScript and CSS SillyTavern loads. This file is the single source of truth for how anyone, human or AI agent, works on this repo.

Read in this order:
1. **This file**: how we work, what must never break.
2. **[`DESIGN.md`](DESIGN.md)**: read it in full before any UI, layout, CSS or wording change.
3. **[`docs/development.md`](docs/development.md)**: setup, running SillyTavern for tests, every test command.

---

## 1. History

Pocket Tavern 3.0.0 shipped on 2026-11-27: the 2.x app was carved into the structure below in milestones M0–M7, part by part, deleting each old part in the same change, so `src/legacy/` and `styles/legacy.css` are gone. 3.0 renamed every `stmui` name to `pt` (classes, ids, `data-*`, variables, storage keys); the full table for theme and extension authors is in [`CHANGELOG.md`](CHANGELOG.md) → 3.0.0. The settings key `extension_settings.mobileUI` was never renamed and never will be: users' saved settings live there.

---

## 2. Repo map and ownership

```
manifest.json         names dist/index.js and dist/style.css
dist/                 the build: what SillyTavern loads. Committed, never edited by hand
build.mjs             builds src/ and styles/ into dist/ (npm run build, npm run watch)
versions.mjs          makes the repository of older versions (Settings → About → Older versions)
build-css.mjs         writes `:is(a, b)` selectors out one by one, which browsers match much faster
tsconfig.json         the type check: strict, erasable syntax only (npm run typecheck)
index.js              forwards to dist/index.js, for installs whose manifest named index.js
src/
  main.ts             boot: settings, decide if active, mount, register teardown
  testing.ts          a second build entry for the browser tests only
  core/               SillyTavern bridge (getContext, events), settings + migrations,
                      lifecycle (mount, teardown, safe(), crash fallback),
                      h() safe DOM builder, i18n, state, activation, start-up
  shell/              tab bar / rail, headers, page stack, sheet ⇄ dialog ⇄ popover,
                      back gesture, keyboard and viewport handling
  ui/                 components: buttons, rows, fields, number field, picker,
                      switch, segmented, banner, toast, icons
  views/              chats, chat, message box, messages, characters, character,
                      ai, lorebooks, settings, search
  st/                 selectors.ts (every SillyTavern selector), hooks that mark,
                      hide and restyle SillyTavern's own screens, popup watch
  compat/             one file per other extension (guided-generations.ts, …)
  features/           translate, drafts, context ring, server watch, pictures
  themes/             themes and SillyTavern theme conversion
locales/              one file per language, loaded only when that language is on
types/                types for SillyTavern (only what Pocket Tavern uses) and the DOM helpers
styles/               tokens.css, base.css, components/, shell/, views/, st/, compat/
                      (styles/index.css imports them in an order that matters)
tests/                check.mjs, e2e/ (one file per view), ios, compat, perf,
                      audit, screenshots + showcase (the README's pictures), brand
docs/                 guide.md (users), development.md (developers), brand/, screenshots/
termux/setup.sh       one-tap Android start, update and stop shortcuts
changelog.ts          in-app What's new (latest releases only)
CHANGELOG.md          full release history
```

| Role | Owns | Does |
|---|---|---|
| **Design/UX** | `DESIGN.md` | Decides patterns, layouts and words. Writes the rule in `DESIGN.md` *before* a new pattern is built |
| **UI & Styles** | `src/ui/`, `src/views/`, `src/shell/`, `styles/` (except `st/`, `compat/`) | Builds components and Pocket Tavern's own views to `DESIGN.md` |
| **Core/ST integration** | `build.mjs`, `tsconfig.json`, `types/`, `package.json`, `dist/`, `src/main.ts`, `src/core/`, `src/st/`, `src/compat/`, `src/features/`, `src/themes/`, `styles/st/`, `styles/compat/` | Talks to SillyTavern, keeps data safe, mount and teardown, other extensions |
| **QA & verification** | `tests/` | Writes and runs tests, takes and inspects screenshots, files findings with a way to reproduce. Never fixes product code in the same change |
| **Docs & localization** | `README.md`, `docs/`, `locales/`, `CHANGELOG.md`, `changelog.ts`, `CONTRIBUTING.md`, `.github/` | User guide, developer guide, release notes, all six translations |

One agent can hold several roles. The roles exist so parallel work does not collide:
- **One writer per file at a time.** Claim files in your task card. If you need a change in a file someone else owns, hand it to that role (or ask the owner of the task) instead of editing it.
- Views never import other views. They share state through `src/core/` (settings, events) and components through `src/ui/`.
- Anything new in the UI first gets its rule in `DESIGN.md`. If the rule is missing, stop and write or ask for it.

---

## 3. Tasks and handoffs

Every task, whether it comes from the owner, an issue or another agent, starts as a card:

```
Task:      one line, in the user's words
Layout:    Phone | Desktop | Both
Role:      which role from section 2
Files:     the files you will change (your claim)
Done when: what someone sees or can do afterwards
Checks:    which tests and screenshots prove it
```

- **Small, checkable slices.** One component, one view, or one fix per change, and every slice leaves `main` green. Split anything that would take more than one review to understand.
- **Layout first.** Decide Phone, Desktop or Both before planning. Phone-only CSS goes under `html.pt-phone`, desktop-only under `html.pt-desktop`. iPhone and iPad (Safari/WebKit) are core devices, never extras.
- **Handoff note** when you finish or stop: what changed, what you checked (with screenshot paths), what is left, and anything risky. Write it so the next agent needs nothing else.
- **Reproduce before fixing.** A report names a symptom. Reproduce it on the test instance, measure positions and computed styles, then change code.

---

## 4. Rules that never bend

1. **User data is sacred.** Characters, chats, lorebooks, presets, personas and settings are changed only through SillyTavern's own controls or functions (`getContext()`, its exported functions, its own buttons). Pocket Tavern never writes SillyTavern files itself, never re-implements saving, and never deletes anything without the user choosing to, through SillyTavern's own delete path.
   - **Two documented exceptions.** Renaming a character whose chat is not open (`src/st/character-actions.ts`). SillyTavern's `renameCharacter` always selects the character afterwards, which opens its chat, so Pocket Tavern makes the same calls in the same order: SillyTavern's rename endpoint, its tag, lorebook, Author's Note and group helpers, `CHARACTER_RENAMED`, and, only when the user says yes, its past-chat rename through `/api/chats/get` and `/api/chats/save` with `CHARACTER_RENAMED_IN_PAST_CHAT`. When SillyTavern changes `renameCharacter` or `renamePastChats`, compare and follow.
   - The second: a character's other openings (`src/features/create-save.ts`). SillyTavern's `/char-update` writes every field but `alternate_greetings`, so Create sends that one field to the endpoint `/char-update` itself uses (`/api/characters/merge-attributes`), just before running `/char-update`, which reads the character again and tells everyone. When `/char-update` learns the field, use it.
2. **Settings stay readable.** Pocket Tavern's settings live under `extension_settings.mobileUI`. Every change to their shape gets a migration in `src/core/settings.ts`: forward-only, it never throws, and it keeps working when keys are missing or unknown.
3. **Clean on and off.** Turning Pocket Tavern off (or "Use SillyTavern for now") leaves native SillyTavern exactly as it was: no leftover nodes, classes, inline styles, observers, timers, animation frames, listeners, scroll locks or pointer capture. Every mount registers its teardown in the lifecycle registry. The e2e suite checks this.
4. **Never move SillyTavern's nodes.** SillyTavern and other extensions find their elements by structure. You may add classes and attributes, hide, place with CSS, read, and `click()` hidden controls. To replace a screen, build Pocket Tavern's own view and hide SillyTavern's while Pocket Tavern is on (section 5).
5. **Scoped CSS only.** Every rule sits under `html.pt-on` or a Pocket Tavern-owned `.pt-*` element. Never style bare elements globally (`body`, `button`, `input`, `a`, `::-webkit-scrollbar`).
6. **Safe rendering.** Build DOM with `h()` and text nodes. Never put user-authored content (names, chat text, lorebook entries, model or theme names) into `innerHTML`, and never run it through `t()`.
7. **Official APIs first.** Use `getContext()`, `eventSource` / `event_types` and SillyTavern's exported functions. Do not patch SillyTavern's functions. If a patch is truly unavoidable (the clipboard fallback), it is documented at the patch and undone on teardown.
8. **Z-index bands only** (`DESIGN.md`, Tokens). Never cover SillyTavern's own popups, extension settings or toasts. While one of SillyTavern's popups is open, Pocket Tavern steps aside (`html.pt-st-popup`, `DESIGN.md` → Layouts).
9. **No globals.** State lives in modules. Nothing is added to `window`.
10. **Fail back to SillyTavern.** A bug in Pocket Tavern must never leave someone without a working SillyTavern.
    - Every callback Pocket Tavern hands to SillyTavern or the browser (events, observers, timers, animation frames, listeners) is wrapped in `safe()` from `src/core/lifecycle.ts`. `h()` wraps its own `on…` listeners. A `safe()` callback does nothing once an error has stopped Pocket Tavern; the Back to Pocket Tavern pill, which must work then, uses `safeWhileStopped()`. Under that, a page-wide listener catches anything a wrapper misses: it reacts only to uncaught errors whose top stack frame is in Pocket Tavern's folder.
    - The first uncaught error tears Pocket Tavern down and switches to SillyTavern for this visit, as "Use SillyTavern for now" does. It logs once with the `[Pocket Tavern]` prefix and shows one toast (`DESIGN.md` → Using native SillyTavern). Errors after that are ignored until Pocket Tavern is started again (the Back to Pocket Tavern pill or a reload).
    - **Mounting is all-or-nothing.** Parts mount in order. If one throws, the parts already mounted are torn down in reverse order and the crash fallback runs.
    - **Teardown runs in reverse order**, and each teardown is wrapped on its own, so one that throws never stops the rest.
11. **TauriTavern is always supported.** People use Pocket Tavern in [TauriTavern](https://github.com/Darkatse/TauriTavern), SillyTavern as an app, as much as in the browser. Working there is a priority for every change, never a later fix.
    - It works and feels the same as in SillyTavern: Back, the bars around the page, movements, the keyboard, opening and saving, with its speed options (Panel Runtime, Chat DOM Virtualization) on and off.
    - Never assume SillyTavern's own server. Go through `getContext()` and SillyTavern's functions; a route or a feature TauriTavern does not have is hidden there, not left broken.
    - What only TauriTavern needs lives in `src/compat/tauritavern.ts` and `styles/compat/tauritavern.css`, does nothing elsewhere, and is undone on teardown.
    - A change is not done until its tests pass inside TauriTavern too (section 7).

---

## 5. Restyle, replace, or hide?

Permission is given to replace SillyTavern's screens when it makes a cleaner app. Decide with this table:

| Choose | When | How |
|---|---|---|
| **Replace** with a Pocket Tavern view | People use the screen daily; SillyTavern's layout fights the map in `DESIGN.md`; the same data needs a different structure | Build it in `src/views/`. **Read** data through `getContext()` and events. **Write** through SillyTavern's own control or function (set the hidden control's value and fire its event, `click()` its button, or call its exported function). Hide SillyTavern's screen while Pocket Tavern is on |
| **Restyle** SillyTavern's screen | Long settings forms, screens with complex saving or validation, screens other extensions add to, screens SillyTavern changes often | Mark with classes from `src/st/`, style with tokens in `styles/st/`. Long screens show their sections as rows that open pages, by hiding the other sections, never by moving them |
| **Hide** | The control means nothing in Pocket Tavern (panel locks, SillyTavern's own navigation, repeated titles) | `display: none` under `html.pt-on`, listed in `DESIGN.md` → SillyTavern's own screens |

Never copy SillyTavern's markup into a Pocket Tavern view, and never keep a second copy of its saving logic. Current decisions per screen are in `DESIGN.md` → SillyTavern's own screens.

---

## 6. Engineering standards

- **TypeScript:** `src/` is strict TypeScript, and `npm run check` fails on any type error.
  - No `any`, `@ts-ignore` or `@ts-expect-error` without a `// reason:` comment on that line saying why. Prefer `unknown` and narrow it.
  - Only syntax that erases to plain JavaScript (`erasableSyntaxOnly`): no `enum`, `namespace` or constructor parameter properties. Write a union of strings or a frozen object instead. Types never change what runs.
  - Import types with `import type`.
  - SillyTavern's types live in `types/`: only what Pocket Tavern uses, checked against SillyTavern's code (`types/README.md`). When SillyTavern changes a function, update its type in the same change.
  - DOM lookups return `HTMLElement` by default (`types/dom.d.ts`); a lookup by tag name keeps its exact type, and a selector constant can carry its element type (`as Selector<HTMLTextAreaElement>`).
- **Modules:** one job per file, named exports, aim for files under about 600 lines. No circular imports. No dead code, unused CSS, stale locale keys or debug logging.
- **CSS:** colours, type, spacing, radii, motion and z-index come only from the `--pt-*` tokens and scales in `DESIGN.md` (`npm run check` enforces them). Use logical properties (`margin-inline-start`, `inset-inline-end`) so Arabic mirrors. `!important` is allowed only in `styles/st/` and `styles/compat/`, each one with a comment saying what it beats. Cascade layers (`@layer`) are not used: SillyTavern's unlayered CSS would beat every layer.
- **Performance:**
  - Animate only `transform` and `opacity`.
  - Throttle or debounce observers and `scroll`, `resize`, `input` and `pointermove` handlers. Disconnect them when they are not needed.
  - While a reply streams, work stays O(1): never run `querySelectorAll` per streamed token.
  - Auto-scroll only when the user is already at the bottom.
  - Load heavy or rare things (locales, translation, the picture viewer) when first needed.
  - Pocket Tavern loads first (`loading_order` in `manifest.json`) and shows Chats while SillyTavern still starts (`src/shell/early.ts`). Nothing that runs then may need characters, chats or another extension to be there yet.
  - Work that can take longer than a frame runs in turns, or starts when it becomes likely (Search everything reads the settings when its field is tapped, not on the first letter).
  - Never ask the server for every character (`getCharacters`) after changing one: `getOneCharacter`.
  - Pages nobody is looking at wait: bring them up to date when they open, or once the changes have settled.
  - Change a class on SillyTavern's elements only when it really changes: `mark()` / `unmark()` from `src/core/dom.ts`, or `classList.toggle(name, on)`. On an element that holds a lot, use an attribute (`data-pt-…`) instead (section 9).
  - Never ask the browser for a size, a position or a computed style in the middle of changing the page. Read everything first and write after (a loop that reads a computed style and then marks each row froze Extensions for 0.6 s on a phone), let a `ResizeObserver` or a passive `scroll` listener hand you the number, or keep what you already know.
  - Measure "performance" changes with `perf.mjs` before keeping them.
- **Accessibility:**
  - Touch targets are 44×44px or more.
  - Every control shows a `:focus-visible` ring.
  - Icon-only buttons have an `aria-label` through `t()`.
  - Text and controls meet WCAG AA in every theme.
  - Dialogs and sheets trap focus and give it back.
  - `prefers-reduced-motion` and Pocket Tavern's Reduce motion are honoured.
- **SillyTavern's selectors live in one file.** Every id, class or attribute of SillyTavern's that Pocket Tavern looks for is a named constant or lookup in `src/st/selectors.ts`, grouped by screen (chat, message box, panels, popups, …). Other files import those names and never write `'#send_textarea'` themselves. When a SillyTavern update renames something, the fix is one line. Other extensions' selectors stay in their own `src/compat/<extension>.ts`. From M1, `npm run check` flags SillyTavern ids written anywhere else.
- **Compatibility with other extensions:** each patch lives in `src/compat/<extension>.ts` and `styles/compat/<extension>.css`, is keyed on that extension's own markup, and does nothing when it is absent. Check it with the real extension installed in the test instance, not a stand-in.
- **Other projects' code:** Pocket Tavern is MIT. Code may be copied only from MIT-compatible licences (MIT, BSD, ISC, Apache-2.0), with credit in the README. GPL and AGPL projects (SillyTavern itself, AstraProjecta, many extensions) are for reading and ideas only: write our own code.
- **Words:** every visible label goes through `t()` and gets a row in every `locales/` file (`es`, `pt`, `ru`, `zh`, `ja`, `ar`). Use double quotes for English strings with apostrophes. Words follow the layout: "tap" on phones, "click" on desktop.
- **Old Safari:** the build rewrites newer syntax for Safari 15 and up (`TARGET` in `build.mjs`), but it cannot rewrite a regex lookbehind (`(?<=`, `(?<!`). Never write one: it stops the whole extension loading on iPhones before iOS 16.4. `npm run check` looks in `src/` and `dist/`.

---

## 7. Definition of done

Code that has not been seen running is not done. For every change:

1. `npm run build` in the repo root, and commit `dist/` with the change. SillyTavern loads only `dist/`, and people update with git, so a change that is not built does not reach anyone. `npm run watch` rebuilds on every save while you work.
2. `npm run check` in the repo root (or `cd tests && npm run check`): the type check and the offline checks (imports, theme contrast, scales, versions, locales, and `dist/` matching `src/`). `npm run typecheck` runs the type check alone.
3. The e2e tests for the area you touched, against a **test** SillyTavern instance (never the owner's real data). Add `ios.mjs` in Chrome **and** `ENGINE=webkit` for anything on phones, fixed layers or the keyboard. Add `compat.mjs` for compatibility work and `perf.mjs` for typing, scrolling, streaming or opening screens. **Run the same suites inside TauriTavern too** (`docs/development.md` → Inside TauriTavern), and `e2e/tauritavern.mjs` for Back, movements, panels and start-up. Add a test step for every fix and feature. It sets up its own data and restores settings in a `finally`.
4. Screenshots into `tests/results/` (gitignored), and **look at every one**:
   - **Phone 390×844**, plus 360 and 412 wide for the message box, and 320 wide when tools were added.
   - **Desktop 1440×900**, plus 1024×700 with the panel and a tool panel open.
   - Light and dark themes, Arabic (RTL) when layout changed, and with Pocket Tavern turned off.
   - Look for overlap, clipping, horizontal overflow, misalignment, low contrast, and damage to native SillyTavern.
5. Zero console errors from Pocket Tavern.
6. Docs in the same change: `DESIGN.md` if a rule changed, `locales/` for new words, and at release time the changelogs, plus the README, guide and screenshots only where they are now wrong (section 8.1).

Repeat fix, screenshot, inspect until clean. Delete scratch scripts before committing.

---

## 8. Commits and releases

- Commit messages: `area: what changed` for work commits, `X.Y.Z: summary` for releases.
- Commit as `brabro1 <155927020+brabro1@users.noreply.github.com>`. Never use anyone's real email. End with the `Co-Authored-By` line your tool asks for.
- **Never commit** credentials, personal SillyTavern data, chats, the owner's character or lorebook names, `tests/results/`, or scratch scripts.
- **Ask the owner before** pushing, publishing a release, or anything public. Never post on Reddit, Discord or similar: draft the text for the owner to post.
- **A release** bumps `manifest.json` (patch for fixes, minor for features, major for 3.0), writes `CHANGELOG.md` and `changelog.ts`, and updates the README, `docs/guide.md` and screenshots only where they are now wrong (all by section 8.1). It also adds the version before it to `src/core/versions.ts`; after the release, `node versions.mjs <clone of PocketTavern-Versions>` makes that version's branch, which is pushed with the owner's yes. It is done when CI is green. Then reply on and close the issues it fixes, and publish the GitHub release (`gh release create vX.Y.Z`).

### 8.1 What people read: README, changelogs, release notes, issue replies

**Who reads them.** People who use Pocket Tavern. They have never seen this repo's tasks, sessions, tests, files or discussions. They know the app only as it looks on their screen. Every sentence must make sense to someone who updated yesterday and knows nothing else. Before publishing, read each one as that person.

**Always:**
- **Describe the result, not the work.** Say what someone sees or can now do, and where: "Group chats open as the group (#43)", never "Called `selectGroup` before `openGroupChat`".
- **Describe the final state.** Something added and renamed, moved or removed within the same release is described only as it ships. A bug that was added and fixed before the release never happened as far as users know.
- **Use the app's own words.** Use names and paths exactly as they read on screen ("Settings → Messages → Text size"), "tap" for phones and "click" for computers (section 6 → Words).
- **Keep it plain.** No hype ("seamless", "crafted", "whisper-thin", "blazing", "next-level", "elevated"), no exclamation marks, and numbers only when they help the reader ("17 themes", not "34% less script work").

**Never:**
- **No internals.** Function names, file paths, CSS classes, selectors, tokens, test names and code in backticks stay out. The one exception is a closing **For theme and extension authors** group in `CHANGELOG.md`, for renamed classes or variables those authors rely on.
- **None of our process.** No sessions, agents, AI tools, prompts, probes, test runs, screenshots taken, "we checked every screen", the owner's feedback, or what was tried and dropped. The README's Credits line saying Pocket Tavern is made with AI coding tools is the one place that stays.

**README.md: the front door, not a manual.**
- **Update it only when it is wrong or missing something a newcomer needs:**
  - what Pocket Tavern is or its status (beta)
  - the install steps or requirements
  - a row in **What you get**, when a headline feature is added or removed
  - a row in **Find your way**, when a place in the app is renamed or moved
  - a picture that no longer matches the app
- **Leave it as it is for everything else:** fixes, polish, a new switch or option inside a page, support for another extension, and anything people find by using the app. Those go in the changelog, and in `docs/guide.md` if they need explaining.
- **Edit in place.** Change the word, row or picture that is wrong. Never add a section, a "What's new" block, release notes or issue numbers. New detail goes in `docs/guide.md`, and the README links to the guide.
- **Its shape is fixed:**
  1. banner, tagline and badges
  2. one paragraph and the beta note
  3. screenshots
  4. What you get (6 rows at most)
  5. Install
  6. Find your way (8 rows at most)
  7. More screenshots (folded)
  8. Your data
  9. Help and support
  10. Credits

  Adding or reordering a section needs the owner's yes. The whole file stays under 150 lines (`npm run check`).
- **Retake pictures that changed.** Use `node screenshots.mjs` against an empty test SillyTavern, which fills it with made-up people (redraw the banner with `node brand.mjs` if `picture-first` or `desktop` changed), and look at each one before committing.

**CHANGELOG.md: the full history, one section per release, newest first.**
- **Shape:**
  - `## X.Y.Z`, then one plain sentence on what the release is about
  - then `### Both`, `### Phone`, `### Desktop`, only the ones that have items
- **Each item** is `- **The thing people see.** One or two sentences on what changed for them and where it is.`, with the issue number at the end when there is one (`(#43)`). Put new things first, then changes, then fixes. Merge small fixes to one screen into one item.
- **Old sections are history.** Leave them as they were written, except to correct something false.

**changelog.ts: What's new inside the app, shown once after an update.**
- **Items:** 2 to 5 items per release, the most noticeable first, each under 260 characters of plain text (no markdown).
- **Wording:** each item is one idea, in the words people see in the app, starting "On a phone, …" or "On a computer, …" when it is not both. It is a short pick from `CHANGELOG.md`, never more than it says.
- **Keep the last six releases.** Drop older ones; `CHANGELOG.md` keeps them.

**GitHub release notes** are the version's `CHANGELOG.md` section, below the beta note while Pocket Tavern is in beta. Add nothing else.

**Issue replies:**
- **Content:** thank the reporter, then say in their terms what was wrong, what changed, and which version has it. Then say how to update (**Settings → About → Update Pocket Tavern**, then reload).
- **Wording:** no internals and nothing about how it was found or fixed. Ask them to reopen if it still happens.

`npm run check` enforces the checkable parts on the newest release: the README's length, What's new's item count and length, and no process words or internals in the newest `CHANGELOG.md` section, `changelog.ts` entry or the README.

---

## 9. Known traps

Each of these broke a release once, ours or another SillyTavern interface's.

- **Containing blocks:** `transform`, `filter`, `backdrop-filter`, `contain` or `will-change: transform` on an ancestor makes it the containing block of `position: fixed` children. Full-screen editors were then drawn thousands of pixels off screen. Never put these on ancestors of fixed layers, and test with SillyTavern's blur **on** (remove `body.no-blur`).
- **`history.go()` answers later,** seconds later on a busy phone. Count from `history.state`, never from what you asked for, and add or remove no entry before it has answered. Getting this wrong closed pages by themselves and could leave SillyTavern (`tests/e2e/back.mjs`).
- **A step back in the history cancels a reload** that has just begun, and closing a question steps back a moment later. Reload with `reloadPage()` (`src/shell/history.ts`) after anything closes; `location.reload()` there worked most of the time and silently did nothing the rest.
- **Safari's keyboard** does not shrink the layout viewport. Fixed and input-bearing layers follow `--pt-ios-top` / `--pt-ios-h` while `html.pt-ios-kb` is on. Never rely on `100dvh` alone.
- **Android's keyboard** shrinks the window. The chat and the message box must move as one piece. SillyTavern already keeps the chat's bottom in place when `#chat` resizes, so do not adjust `scrollTop` as well. Trace movement frame by frame (`requestAnimationFrame` samples), not from screenshots.
- **The root page never scrolls.** Anything hidden must leave layout (`display: none`). A tucked bar below the screen once made the page scroll when a field was focused.
- **Fixed layers built from list items** need `align-self: stretch`. Bubbles' `align-self: flex-end` shrank the message editor.
- **Check every variant:** Cards, Bubbles and Flat; floating and docked message box; comfortable and compact; light and dark; RTL.
- **Other extensions:** stand-ins are not enough. Moonlit Echoes' mask hid the editor's buttons and its `!important` variables shrank the top bar. Popups are not always `<dialog>` (Guided Generations uses `.gg-popup`). Buttons added next to Send squeeze it, so measure the tool row at 320, 360 and 412 wide with the extensions on. Install the common extensions and look before writing a general rule for "anything an extension adds".
- **TauriTavern is not only SillyTavern in a window.** It takes SillyTavern's pages out of the document while they are closed (Panel Runtime), draws only part of a long chat, handles Android's Back itself, and answers some of the server's routes differently. Look elements up when they are needed, and never keep one from the start.
- **Older SillyTavern rules break newer SillyTavern.** When something is cut off, walk up from the element printing each parent's height, max-height and overflow. Pages made from SillyTavern's `.drawer-content` must undo its `min-width: 450px` and its max-height cap.
- **Popups are pinned to all four edges:** use `height: fit-content` with `inset: 0; margin: auto`, never `height: auto`.
- **Every class change on SillyTavern's elements is expensive.** SillyTavern's `keyboard.js` watches the whole page for class changes and new elements, and looks through **everything inside** each one, about 25 times. It does so for `classList.add` of a class that is already there too. Marking the Extensions page again on every change made it look through 58,000 elements during one start. Attributes are not watched.
- **A rule that ends in `:is(a, b)` is tried on every element**, because the browser cannot file it under a name. The build writes such lists out (`build-css.mjs`), but not `:is()` in the middle of a selector, and not lists after `:not()` or `:has()`: end selectors in one plain id, class or attribute.
- **Relative colours:** `rgb(from X r g b)` keeps X's alpha. Write `/ 1` for a solid colour, and read the computed `backgroundColor`, not the token text.
- **SillyTavern copies every `:hover` rule** into a `:focus-visible` twin (its `dynamic-styles.js`). Never put `:hover` inside `:not()`: the twin then matches while the element is hovered. Write the quiet state plainly and the hovered state with `:is(:hover, :focus-within)`.
- **Custom properties that change while you use the app never live on `<html>` or `<body>`.** They inherit, so each change restyles every element on the page (the tab bar tucking away cost 7 ms per toggle with a long chat, 30 ms or more on a phone). Register them with `@property { inherits: false }` and set them on the elements that use them (`--pt-bottom`, `--pt-page-h`, the iPhone keyboard's `--pt-ios-top` / `--pt-ios-h`). A selector in such a list ends in an id, a class or an attribute, never a bare tag (`#movingDivs > div` made every change re-check every `div`). Avoid `:has()` on big containers too (`#top-settings-holder:has(…)` re-ran on every change inside the pages). Measure a class toggle with a forced `offsetHeight` before and after.
- **Verify computed styles, not selectors.** A state or RTL rule that looks right may not match. Add the class and read `getComputedStyle`. `inline-flex` inside a flex row reads back as `flex`. Pocket Tavern's own checks remove made-up state classes within a frame.
- **Marks added on `mousedown`** must also come off in capture listeners for `mouseup` and `click`. Some targets stop propagation.
- **No `h1`–`h3` in Pocket Tavern's overlays and views.** SillyTavern styles headings globally and its rules leak in. Titles are `div`s with the type role's class and `role="heading"` plus `aria-level`.
- **SillyTavern empties `#chat` when a chat loads.** Anything Pocket Tavern needs to keep through a chat switch (the loading layer, Jump to latest) lives outside `#chat`. `#chat` stays the real scroll container, so `/chat-jump`, lazy loading, editing and deleting keep working.
- **`CHAT_CHANGED` fires during start-up and again for the same chat.** Compare the chat's id with the last one before reacting, and ignore it before `APP_READY`.
- **After a reply ends on iOS Safari,** the message footer keeps changing size for a moment. Re-pin to the bottom over a short settle window (a few frames, ended early if the reader scrolls), and only if the reader was at the bottom when the reply ended.
- **The build:**
  - Every file the build makes sits straight in `dist/`: `src/core/root.ts` finds Pocket Tavern's folder as the one above the running file. Never give chunks a subfolder.
  - SillyTavern's own modules are imported by absolute path (`/script.js`, `/scripts/…`) and stay outside the bundle (`external` in `build.mjs`). A relative path to them would be bundled or break.
  - A browser test that needs a module the app is running imports it from `dist/testing.js`, never from `src/`: a separate copy has its own state.
  - When two branches both changed `dist/`, do not merge the built files by hand: take either side and run `npm run build`.
- **Test hygiene:**
  - Gate on exit codes, never through a pipe (`(node e2e/x.mjs > log) || exit 1`).
  - `node --check` misses ESM errors; `check.mjs` imports for real. It imports the `.ts` sources directly, so it needs Node 22.18 or newer (Node strips the types).
  - A fresh SillyTavern has one character and no chat, so tests create what they need.
  - SillyTavern saves settings about a second after a change, so wait about 2 s before closing.
  - The prompt editor needs the Chat Completion API.
  - Playwright's Pixel 7 always reports a 412px screen.
  - Headless Chrome hides scrollbars (`ignoreDefaultArgs: ['--hide-scrollbars']` to see them).
- **Small test data hides bugs.** Use test data that looks like a real user's (a 30-entry lorebook, several personas), never the owner's own.
- **A Firefox-only report** is often a layout bug you can reproduce in Chrome. Measure first.

---

## 10. Local extras

If `.claude/skills/release/` exists (gitignored), it holds machine-specific setup for the owner's computer: the test copy's paths and port, installed test extensions, and debugging the owner's phone over USB. Use it with this file; it never overrides it.
