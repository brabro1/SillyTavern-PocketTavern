# Changelog

## 3.5.0

**Making Pocket Tavern your own** (your own themes, shapes, the chat's parts and your own CSS) in a **clearer Settings** (Appearance, Messages, Interface, Your CSS, each choice in one place), **one icon for each thing**, **softer edges** (surfaces stand apart by depth; lines stay where they mean something), SillyTavern's own logo back on the Welcome screen, and a stability and polish pass toward leaving alpha: a **Draft helper that works with big presets**, group chat fixes for GitHub issues **#43** and **#44**, and fixes for glitches found by walking every screen on a phone and a computer.

### Both

- **Settings, reorganised.** Every choice about looks now lives in one place, with no repeats:
  - **Appearance:** your own themes first, then Pocket Tavern's and SillyTavern's, the accent and the chat background, plus Export everything and Reset look.
  - **Messages** (was Chat and layout): chat look, text, reading font, avatars (with their shape and size only while they show), names and details (names, model, short timestamps, day dividers, folding long messages, moved here from Pocket Tavern), message spacing and the message box.
  - **Interface:** layout, density, edges, corners, depth, interface font, new icons, tab labels (phone) and animations, with a row to SillyTavern's own Look settings.
  - **Your CSS:** your own pieces, and **SillyTavern's Custom CSS** explained beside them: a switch to use it with Pocket Tavern's themes and a row that opens it. It is no longer listed twice in Settings.
  - **Pocket Tavern:** where it runs, Use SillyTavern for now, and its tools (the message-look switches moved to Messages; Chat is now Chat tools).
- **One icon for each thing.** Settings rows, SillyTavern's sections, Formatting, About, Sync, Lorebooks, menus and Guided Generations no longer share icons between different things (31 new icons, among them Messages, Interface, Pocket Tavern, SillyTavern, Instruct, Stopping, Tokenizer, Window, Assistant and Update). The same action keeps one icon everywhere (Delete, Copy, New, Import, Export). `npm run check` now fails when two Settings rows share an icon or code names an icon that does not exist (it found the voice bar's missing error icon).
- **Making it yours**, for everyone from "just a different colour" to writing CSS:
  - **Your themes** (Appearance). Make one from the theme in use, a built-in one or a single colour (every other colour is made from it and checked so text reads). The theme editor shows every colour with a swatch, its hex value and how well text reads on it, live as you change it; Dark and Light remake the colours around your accent; message colours have a strength slider. Each theme can carry its own CSS and be edited as JSON. Share one as a file or as text, and import someone else's. Your themes show in Appearance with the others.
  - **Shape and depth** (Interface). Edges (Shadows or Lines), Corners (4–24px) and Depth (Flat, Soft, Deep).
  - **Interface font** (Interface): System, Rounded, Serif, Mono, or any font on the device by name.
  - **The chat** (Messages): avatars on or off and their size, names on messages, and the space between messages. On a phone, tab labels always, only for the open tab, or never (Interface).
  - **Your CSS** in named pieces you switch on and off, five examples to start from, a code editor that applies as you type, the **Design tokens** (every colour, size and shadow as a CSS variable, tap to copy), Export everything and Reset. If your CSS ever hides the page, `?pt-safe` at the end of the address starts without it.
- **Softer edges.** Bars, cards, groups, fields, menus and SillyTavern's own panels no longer have thin border lines: they stand apart by their shade and a soft shadow, and fields sit slightly sunk in. Lines stay where they carry meaning: the seams between the rail, the panel and the chat, the line under a page's header, table and rule lines in messages, dashed drop zones and the dividers between rows. Interface → Edges → Lines brings every outline back.
- **The panel's drag edge** on a computer always shows a grip in the middle of the seam, stronger when you point at it and in the accent while you drag.
- **Model on replies on a phone.** The model label no longer cuts the character's name ("Seraphi…") or wraps the time: on a narrow header the name has the first row to itself and the label shortens instead.
- **A shorter README.** What Pocket Tavern is, what you get, how to install and where things are, on one page with fresh screenshots and banner. The Android one-tap start and the list of extensions it works with moved to the [user guide](docs/guide.md).
- **SillyTavern's logo** is back on the Welcome screen, drawn in the theme's own accent and text colours on a soft tile, so it fits every theme.
- **Safer dialogs.** A character's or file's name in a confirm question (delete, rename, import, replace) is shown as text: SillyTavern's dialog reads a plain string as HTML.
- **Draft helper and big presets.** Tested with a 177-prompt macro-driven preset (trackers, HUD, review sheets after the chat):
  - The long rules a preset puts after the chat for the character's reply are left out (new **Preset rules after the chat** setting under Model compatibility: leave out long ones, keep all, or leave all out). Lorebook and Author's Note text always stays. With that preset the request went from about 96,000 to 50,000 characters.
  - The note goes last, in place of SillyTavern's empty-message filler, and asks for one message for the player, ignoring the preset's rules about who may be written (roleplay, director or persona modes).
  - Clean-up takes off HTML scene headers and HUD blocks, one-line `a | b | c` headers, leaked review or tracker sheets, status panels after the text (emoji or bold-label lines, fenced blocks), kinetic tags like `<shake>`, braille blanks and zero-width characters, and `**Name:**` labels for any group member. A half-written block shows "Thinking…" instead.
  - In a group, the draft is written with the member being written (or the one who spoke last) as Impersonate's character, so their card is in the prompt. Clean mode now includes every member's card, your persona, the lorebook entries the recent chat triggers (SillyTavern's own scan, nothing activated) and the Author's Note.
- **Group chats open as the group (#43).** Opening a group's chat from Chats or Search used `openGroupChat` alone: from the home screen the group sometimes did not open, and from a character's chat its messages loaded under that character. It now opens the group first, as SillyTavern's start screen does.
- **Group tools as labelled tiles (#44).** A group's Overrides, Favorite, Media and Delete are one row of labelled 56px tiles, Delete in danger red, with the switches full width below. On a computer they filled the panel as giant squares (Firefox and Chrome).
- **Stability.** Every button and row handler built by Pocket Tavern now goes through `safe()`, as do the Draft and voice bars' animation frames, the voice timers and level meter, floating-window drag frames and page decoration. The Back to Pocket Tavern pill keeps working (and sits in place) after an error stopped Pocket Tavern.
- **Settings.** Filter settings really hides what does not match (the sections set their own display, which beat `[hidden]`; this also hid Draft helper settings that do not apply). Search settings is no longer squashed to 24px. Segmented choices break between words ("Silly-Tavern's"), never inside one.
- **A message's ⋯** is grouped (the message, branches and checkpoints, tools, Summary), every icon one size, and **Delete message** last and alone in red.
- **Chats.** Every chat row's ⋯ offers Rename, also for older chats SillyTavern's start screen does not list (through SillyTavern's own `renameGroupOrCharacterChat`).
- **Lorebooks.** The filter strip counts the whole lorebook, not only the 25 entries on screen, and reads it again when entries are added or deleted; a note says when the filtered entries are on another page. The page row stays inside the screen, and Delete is quiet.
- **Characters.** The tag chips and the Favorites row no longer make the list scroll sideways; the editor keeps Chat, New chat and Recent chats while a group chat is open; tag filter icons are no longer cut to slivers.
- **Delete buttons** on SillyTavern's restyled screens are quiet (danger text on the usual surface) instead of filled red.
- **The model on each reply.** A quiet label after the character's name says which model wrote that reply (its short name; the full one on hover). Settings → Pocket Tavern → **Model on replies** turns it off. It replaces SillyTavern's model icon.
- **Edit a character without opening their chat.** Everything on a character's card now works on that character while your current chat stays open: Rename (with their past chats, if you choose), Convert to persona, Import card lore, Link to source, Replace / Update, Import tags, Welcome page assistant, linked personas and pictures from the web. The "This needs their chat" note is gone. Chat lore and the chat's overrides, which belong to a chat, are left out there.
- **Labelled toolbars.** Rows of unlabelled SillyTavern icons are one row with names: Connection profile (Save, New, ⋯), Formatting's templates (Save, Save as, ⋯), Quick Reply's sets (New set, ⋯), a lorebook's page (New entry, ⋯ with every action named) and the character editor's More... (a **More actions** button). Backgrounds' buttons show their names.
- **One look.** SillyTavern's toggle icons (lorebook entries, the prompt list) and extensions' plain checkboxes (Quick Reply and others) are Pocket Tavern switches, its dialogs' confirm button is the accent, every text box in its panels takes the theme's colours (in the light theme Quick Reply's were grey), and the last Font Awesome icons left are Pocket Tavern's. The Welcome screen shows the Pocket Tavern and SillyTavern versions. Settings → Look no longer repeats Avatars, Chat Style and Model Icons, which Pocket Tavern sets.
- **Fixes.** The Presets ⋯ menu showed words like "file-import" where its icons belong. Escape after tapping a row in a sheet (Tags, Linked personas) closed the page under it too.

### Desktop

- **The chat's ⋯** is as tall as the room beside it, so Delete messages shows without scrolling.
- **Most chatted** fades out under its ‹ ›, which sit inside the row.
- **Arabic:** the panel's header (its title and back button) stays over the panel instead of jumping to the other side of the window.

### Phone

- Settings with four or more choices (Chat look, Reading font, Avatar shape) use tighter segments so every label fits.
- **Quick Reply's editor:** each quick reply is a card (its label and ⋯, its message across the width, its actions below), where the label was squeezed to one letter and the message to a sliver.

## 3.4.0

**Desktop Multitasking Floating Windows**, an overhauled **Presets selector card**, unified **Sliders & Value Pills**, full plain-language **descriptions on every setting**, **animated hover-expanding desktop scrollbars**, an overhauled **README**, and fixes for GitHub issues **#41** and **#42**.

### Both

- **Redesigned Presets selector card across all APIs.** Replaced scattered rows of unlabeled icon buttons inside `#respective-presets-block` (Chat Completion, Text Completion, NovelAI, KoboldAI, Horde) with a structured header (title, active *Linked* badge, and a single `⋯` menu for Link/Unlink, Import, Export, Restore, and Delete), a full-width preset dropdown, and one balanced row of labelled **Save**, **Save as**, and **Rename** pill buttons — built purely with zero SillyTavern DOM moves.
- **Unified Sliders & Value Pills redesign.** Overhauled `.pt-slider`, `.pt-width-range`, and SillyTavern's `input[type="range"]` + `.neo-range-input` controls onto clean `6px` rounded tracks drawn directly on the range track (fixing tapered-needle clipping and invisible right tracks), `22px` `--pt-accent` thumbs with `--pt-surface` halo and elevation, and compact `36px` rounded value pills (`tabular-nums`) that auto-select on focus and live-sync slider fills when typed into.
- **Clear plain-language descriptions on every setting.** Audited every Pocket Tavern and SillyTavern setting so every toggle, picker, slider, and number field explains what it does: added subtitles/notes to Appearance, About, Voice input, Quick samplers, and all 24 Draft helper fields, enhanced `describeSettings()` to extract tooltips from `<input>`, `<select>`, `<small>`, and range containers, and added localized fallback descriptions (`ST_SETTING_NOTES`) for 25 tooltip-less SillyTavern settings across all 6 translations.

### Phone

- **No scrollbars & zero generation flicker (#41).** Hidden scrollbars completely under `html.pt-on.pt-phone` / `html.pt-on.pt-phone *`, removed unconditional `scrollbar-width: thin` on `.pt-list`, clamped horizontal overflow on `#chat`, and added `contain: layout style` on `.pt-typing-pill` so Chromium/Edge on Android and foldable devices no longer flash or reflow layout-taking scrollbars during AI generation.

### Desktop

- **Multitasking Floating Windows.** Drag any left-rail tab or open sidebar header out over the chat — or click **Pop out** in the top bar — to float multiple movable, resizable, collapsible windows alongside the chat and docked sidebar:
  - Supports multi-edge and corner resizing, right-edge snap and dock-back drop guides, collapse-to-pill (`44px`), layout persistence (`pt_win_layout`), rail `.pt-tab--floated` indicator dots, and `Esc` closing.
  - **Universal in-window navigation & editing:** navigate between Pocket Tavern views and SillyTavern drawers right inside any floating window without moving any SillyTavern DOM nodes — including Lorebooks + 4-tab entry editor, Settings + SillyTavern sections, Characters + Character editor, Presets + Prompt editor, Formatting, Extensions, and Chats.
  - Properly tears down the sidebar top bar immediately when popping out an open tab.
- **Animated hover-expanding slim scrollbars.** Desktop scroll containers stay unobtrusive with a whisper-thin `2px` hairline (`10%` ink) inside a `10px` hit lane that smoothly animates wider on container hover (`4px`, `28%` ink) via non-inherited `@property` transitions and expands to an easy-to-grab `8px` pill (`50%` ink / accent active) when hovering or dragging the thumb directly.
- **Message editor bounded inside chat column (#42).** Constrained `html.pt-desktop.pt-chat.pt-editing #chat .mes:has(#curEditTextarea)` to `left: var(--pt-left); right: var(--pt-right, 0px);` so editing a message is never covered by the left rail or an open sidebar.

## 3.3.0

Context-aware **Voice speech-to-text mic**, major performance & lightweight optimizations for scrolling, long chats and navigation, a full UX & UX-logic overhaul across every screen, and fixes for GitHub issues **#40**, **#39**, **#38**, **#20**, and **#17**.

### Both

- **Context-aware Voice speech-to-text mic.** Talk directly into the message box with a lazy-loaded dictation engine (zero startup cost until first pressed) configured under **Settings → Pocket Tavern → Voice input**:
  - **Dual engines:** instant free **Browser voice** (`SpeechRecognition`) with continuous/interim streaming and mobile auto-restart, or **Whisper API** (`MediaRecorder` + live audio level meter + OpenAI, Groq, and local server presets, keeping API keys strictly local on the device).
  - **Chat-context accuracy:** reads the active character(s), group members, persona, linked lorebook keys, recent turns, and `*asterisk*` style to fix misheard proper nouns offline, feed a focused context prompt to Whisper, handle spoken punctuation and roleplay cues, and offer optional **Polish with context** via SillyTavern's `generateRaw` — with safe cursor-aware insertion and Undo.
  - **Tap-to-talk & Hold-to-talk:** full 44×44px touch target (moving gracefully into `+` on 320px phones when Guided Generations is also active), pointer capture on touch, keyboard Enter/Space support, and mutual exclusion with the Format bar and Draft bar.
- **Performance & lightweight optimizations:**
  - Cut long-chat scroll script work by ~34% (`0ms` blocked frames, `35ms` worst frame at 4× CPU slowdown) by caching animated-picture lookups in an O(1) index, unwatching processed avatars, skipping `IntersectionObserver` on small non-animated chat avatars, and attaching long-press `scroll`/`pointermove` listeners only while a long-press is active.
  - Cached `Intl.DateTimeFormat` instances, avoided redundant `.timestamp` and `#curEditTextarea` queries per message, stamped processed timestamps/folds, and cached `updateJump` state without calling `getContext()` on every scroll frame.
  - Replaced hot CSS `:has()` invalidations (`:has(> .neo-range-slider)`, `:has(> .pt-setrow)`, `:has(> .pt-ext-note)`, `:has(#curEditTextarea)`, `.pt-list-group:has(...)`) with explicit classes cleanly removed on teardown, skipped redundant `selectCharacterById` when switching chats of the same character or editing the active character, fast-pathed `isShown()` to avoid forced `getComputedStyle` flushes, and added `content-visibility: auto` to character cards.
- **Extra small (`XS`) chat text size (#38).** Added `XS` (`0.84` scale) to **Settings → Chat and layout** with compact `XS / S / M / L / XL` segments and a live localized description underneath so all 5 options fit cleanly even at 320px.
- **Optional full message timestamps (#39).** Added a **Short timestamps** switch under **Settings → Pocket Tavern → Chat** (`compactTimestamps`, on by default); turning it off immediately restores SillyTavern's full timestamps (`yyyy-mm-dd HH:MM:SS` / your SillyTavern format) on every message.
- **Slash commands & All But This Swipe typing-indicator fix (#40).** Switched the live typing pill trigger from `GENERATION_STARTED` (which SillyTavern emits even when a slash command like `/cleanallswipes` aborts generation before it starts and never emits `GENERATION_ENDED`) to `GENERATION_AFTER_COMMANDS`, and cleared stale generation state on chat switch.
- **World Info Drawer (#20) & WorldInfo Info (#17) compatibility.** Added `src/compat/world-info-drawer.js` + `styles/compat/world-info-drawer.css` so vanilla World Info expands cleanly beside the desktop rail with proper splitter sizing and horizontal layout, and `styles/compat/world-info-info.css` so `.stwii--trigger` and `.stwii--panel` sit fixed above Pocket Tavern's bars with `touch-action: none` for smooth dragging.
- **UX & UX-logic overhaul across all screens:**
  - **Navigation & Back:** tapping the chat header opens the active character's page (`pt-character`, or group card) with accurate Back origin tracking (`characters` / `chats` / `chat`); leaving a Lorebook entry editor via a tab switch cleanly closes `.pt-entry-open` so Back/Escape and Activation settings never break; Back counts true nested page depth and respects SillyTavern modal popups first; vertical resizes across the 560px Phone⇄Desktop breakpoint rebuild tabs cleanly; sheet focus restoration works on immediate selection and chained sheets.
  - **Chat, Composer, Draft & Pins:** Format bar shifts Jump to latest and Typing indicator upward instead of overlapping; editing a folded long message no longer clips to `50vh` or shows "Show more" inside the editor; cancelling Delete from the message menu exits edit mode cleanly; long-press and drag-swipe don't conflict or fire in Delete mode; Jump to latest ignores Draft/Impersonate/quiet generations; Draft Helper cancels safely on `CHAT_CHANGED`, respects Stop without retrying, and preserves manual edits across `‹`/`›` history; pinned messages reconcile indices when earlier messages are deleted.
  - **Chats Home & Search everything:** Welcome cards refresh previews and timestamps immediately; `afterOpening()` awaits chat open without racing; fast `Ctrl+K` → type → `Enter` flushes before opening the first hit; background refreshes preserve active search queries; setting hits pass `returnPage` for clean Back.
  - **Characters, Personas, Lorebooks, AI & Settings:** `Filter lorebooks` filters only lorebook names (typing `"lore"`/`"book"` works); missing character lorebooks warn instead of opening an unrelated book; clicking `✎` Edit on an unselected persona no longer locks it to the chat; persona chip syncs immediately and `"In use"` displays cleanly in Grid view; AI Connection profile picker allows `<None>`; opening Prompts no longer flashes Parameters; `"SillyTavern's look"` Back returns to **Chat and layout**; picking a manual accent turns off Match character colour; `#pt_font`, `#pt_mode`, `"Use SillyTavern for now"` paused status/Back pill, `charPage` → `charPreview`, Settings Search hidden-control filtering, and pre-expanded extension drawers all stay in sync.

### Phone

- **320px message-box fit with Guided Generations + Voice:** tightened gaps at `<= 395px` so all 7 buttons stay 44×44px at 360px/412px, and moved Voice input into `+` at `<= 355px` with Guided Generations active so every button stays `>= 44px`.
- **Android Back & touch polish:** Android Back exits Focus mode cleanly, long-press on character cards no longer double-opens with native `contextmenu`, and tapping an already-open chat in `pt-chats` closes `pt-chats`.

### Desktop

- **Focus mode & side-panel alignment:** opening any panel exits Focus mode cleanly (no 88px misalignment) and exiting Focus mode restores the rail indicator pill; Format bar, Jump to latest, and Typing indicator remain visible beside open side panels; Chat Finder respects right-side tool panels.
- **Prompt Editor & Chat `⋯` popover:** Desktop Prompt Editor shows the top-bar Back (`‹`) button and prompt subtitle; Chat `⋯` opens as a popover beside `⋯` even when the Chats sidebar is open; `Ctrl+K` won't fire behind overlays or discard unsaved prompt edits.

## 3.2.3

Live zero-reload incremental **Pocket Sync**, full character editing without opening a chat, crisp 2:3 character cards, Welcome screen first-load and scroll fixes, Connection Profile switching fix, and GitHub issue #37.

### Both

- **Live zero-reload incremental Pocket Sync.** Connected devices now pick up and push changes automatically without opening Settings or reloading:
  - 8-second conditional `ETag` (`304 Not Modified`) heartbeat detects remote updates with near-zero bandwidth and triggers remote-only fast pulls.
  - 1.5-second debounced dirty-only pushes scan and upload only what changed, and large initial uploads checkpoint their manifest and baseline after every chunk so they never start over.
  - Applied changes refresh the live UI automatically (active chat reload, character & chat list refresh, lorebook list/editor refresh, diffed preset bundles).
- **Edit any character without opening their chat.** Editing a character's description, name, Advanced definitions, or favourites and tapping Back immediately flushes the save to that character without touching your open chat; replacing pictures/GIFs targets the edited character and busts avatar caches immediately; tapping Tags opens a direct tag picker; Duplicate, Lorebook, Export, and Delete all act directly on the character.
- **Extensions menus stay open (#37).** Fixed a double-enter race in `extnav` that closed extension drawers 80 ms after opening them.
- **Connection Profile switching & re-applying.** `pickFromSelect()` now dispatches native `change` events so SillyTavern's Connection Manager applies selected profiles reliably, and re-picking the active profile triggers `#reload_connection_profile`.
- **Full-bleed 2:3 Character cards with zero first-open shrink.** Removed `content-visibility: auto` intrinsic-height shrinkage on character cards and unified Characters grid and Favorites cards on SillyTavern's native `2 / 3` full-bleed framing.
- **Welcome screen "Pick up where you left off" on first load.** Waits for SillyTavern's characters/groups to finish loading and refreshes on `APP_READY` and when returning home, so recent chats appear right away on first load.
- **Per-chat Persona persistence.** Choosing a persona in a chat (from the quick Persona sheet or the Personas page) now locks and saves it to that chat's metadata (`setPersonaLockState(true, 'chat')` + `saveMetadata()`), so changing your persona in another chat never overwrites it when you return.

### Phone

- **Scrollable Welcome home screen above the tab bar.** Added `#pt-no-chat` to the non-inherited `--pt-bottom` layout rules with smooth touch scrolling and tighter welcome spacing so all three recent chat cards sit cleanly above the bottom tab bar and scroll smoothly on shorter screens.

## 3.2.2

A major speed, reliability, and usability upgrade for **Pocket Sync** — making uploads ~50× faster, fixing pairing transfers and re-upload loops, and adding a 1-tap **Synced copy ⇄ Normal local copy** switcher for every device.

### Both

- **Fast atomic GitHub uploads (~2 seconds instead of minutes).** Rebuilt the GitHub sync provider on the **Git Data API** (`GET /git/trees/{branch}?recursive=1` + inline `POST /git/trees` atomic commits) with native `CompressionStream('gzip')` compression before AES-256-GCM encryption (~80–90% smaller payloads) and bundled presets, themes, and quick replies into a single compressed item (`presets:bundle`). Eliminates 200+ sequential Contents API commits and GitHub secondary rate-limit errors.
- **Reliable Phone ↔ Desktop transfer & zero re-upload loops.** Pairing a second device via `PTSYNC1:` now pulls remote vault data (`preferRemote: true`) instead of letting empty local defaults win, downloads items in parallel (concurrency 6), suppresses event echo while applying remote items, strips volatile per-device timestamps/session fields from content hashes so returning to your first device never re-uploads everything, and shows a prominent **Reload now** callout banner whenever synced data needs a reload.
- **1-tap `Synced copy` ⇄ `Normal local copy` switcher.** Before the first sync pull changes anything on a device, Pocket Tavern automatically saves a fast gzipped snapshot of that device's normal local copy in IndexedDB. At any time on any device, tap **Normal local copy** to pause sync and restore your device's local copy fast—waiting cleanly for any active upload to finish so nothing is lost and leaving your encrypted vault and uploads untouched—then tap **Switch back to Sync** to resume and catch up in one tap.

## 3.2.1

Built-in zero-terminal automatic cross-device sync (**Pocket Sync**), mobile responsiveness and speed optimizations, multi-scope Lorebooks quick access, and fixes for GitHub issues #35 and #36 plus community bug reports.

### Both

- **Built-in Automatic Encrypted Sync (Pocket Sync).** Replaced terminal-based syncing under **Settings → Pocket Tavern → Sync across devices** with a built-in, button-driven sync tool:
  - **Encrypted Sync Vault (GitHub Private Repo & WebDAV):** auto-creates a private `pocket-tavern-sync` GitHub repository in one click (or connects to WebDAV/Nextcloud), encrypts every payload locally with Web Crypto `AES-256-GCM` before upload, and transfers only changed items via SHA-256 delta sync.
  - **1-Tap Pairing Code (`PTSYNC1:`):** tap **Pair another device**, paste the code on your second device, and everything syncs immediately.
  - **Offline-first & conflict-safe:** watches SillyTavern events, persists offline edits in a local queue when internet drops, and automatically resumes when internet returns. Syncs Chats & Group Chats, Characters & Avatars, Groups, Lorebooks, Presets (all 8 APIs) + Themes + Quick Replies, Personas & Avatars, Settings & Preferences, and optional Backgrounds — strictly through SillyTavern's official REST APIs, never auto-deleting user data and preserving conflict copies if the same chat diverged offline. API secrets (`secrets.json`) are never synced.
  - **1-Tap Offline Full Backup (`.ptsync`):** pack or restore all selected SillyTavern data into a single file with no account required, alongside the existing Pocket Tavern settings JSON export/import.
- **Multi-scope Lorebooks quick access in `+`.** The **Lorebooks** chip in **`+` (Reply and tools)** now reflects active lorebooks across all four SillyTavern scopes (**Global**, **Character primary & additional**, **Chat**, and **Persona**) instead of only Global, and opens a quick sheet to view and switch every scope directly from the chat.
- **Context ring double `%%` fix.** Removed the duplicate percent sign on the Context sheet's large ring (`46%%` → `46%`).
- **Safe disabled updates & fresh installs (#35).** Guarded start-up against hook-only module imports when SillyTavern updates a disabled extension (where `style.css` is not loaded) and waited for `style.css` to load on fresh mid-session installs, so vanilla SillyTavern is never disrupted.

### Phone

- **Faster chat loading, character transitions & scrolling.** Coalesced per-message render work into a single frame with incremental timestamp/code-copy marking, stopped forcing offscreen layout on long chats (`> 24` messages) during chat open, eliminated forced `getBoundingClientRect()` calls on small chat avatars during scroll, removed the artificial 150ms delay when entering a character's chat, cached character chat lists briefly, deferred non-critical page decorations and avatar colour sampling off the opening frame, added `content-visibility: auto` to Chats rows and phone Character cards, and lightened the Character hero backdrop blur (`contain: strict`).

### Desktop

- **Focus mode top bar fix (#36).** Fixed CSS source order so desktop Focus mode extends the top app bar edge-to-edge (`left: 0; right: 0`) when the left rail hides.

## 3.2.0

A major navigation, Presets, Settings, Chats, Draft Helper and cross-device workflow release — incorporating community feedback (including Kahvana's desktop UX review) and fixing GitHub issues #21–#33.

### Both

- **Redesigned Presets Studio across ALL APIs.** Unified elevated preset selector card across **Chat Completion**, **Text Completion**, **NovelAI**, **KoboldAI** and **Kobold Horde** (single-line header, accented Save action, high-contrast danger Delete, noisy slider tips hidden), paired with sticky API-specific segmented tabs (**Parameters | Prompts | Advanced** for Chat Completion; **Core | Advanced** for Text Completion, KoboldAI and Horde; **Core | Order & Bias** for NovelAI), carded sliders/drawers, and clean tactile Sampler Order lists.
- **Redesigned SillyTavern Settings & 1-tap quick section pills.** **Look**, **Display**, **Chat**, **Characters**, **Sounds and more**, **Custom CSS** and **STscript** open directly at depth 1 inside grouped surface cards, with a sticky horizontal quick-section pill strip at the top (also added to **Formatting**) to jump between sibling sections in one tap while **Back** returns straight to Settings. Audited every SillyTavern setting: hid redundant controls replaced by Pocket Tavern (**Blur Strength**, **Shadow Width**, **No Blur Effect**, **No Text Shadows**, **Compact Input Area**, **Expand Message Actions**, **MovingUI** #30, deprecated **Extras API** #23) and added a 1-tap **Enable Custom CSS** banner in Custom CSS when paused by a Pocket Tavern theme.
- **Chats menu fix & redesign.** Fixed `Yesterday` appearing above `Today` by sorting strictly by timestamp and rendering date buckets in canonical chronological order. Reworked the top strip into clearly labeled **Most chatted** mini-cards ranked by real usage across all chats (including pinned), added a 1-tap **Recent | By character** switcher (A–Z grouped by character), and added a quick **+** **New chat** button beside Search.
- **Draft Helper 2.0.** Rebuilt Draft Helper for broad model and preset compatibility with three modes (**Smart** with preset-safe hygiene and automatic fallback, **Follow preset**, and **Clean** via `generateRaw`), fixed duplicate "Writing…" labels and typing pills so the character never appears to write while the user is drafting, and added an inline word counter.
- **Phone ↔ Desktop Sync.** Added **Settings → Pocket Tavern → Sync across devices** with live LAN/Tailscale sync guidance, one-tap settings/drafts export & import, and Termux sync helpers.
- **Universal Full-Screen Editor (`⛶`).** Clicking any expand button (`.editor_maximize`) across SillyTavern (Descriptions, Greetings, Lorebook entries, Prompts, Custom CSS) opens a distraction-free full-screen editor with live word/character counter, Tab indentation and instant live sync back to SillyTavern's field.
- **Delete messages overhaul & subtle glow accents.** Replaced SillyTavern's overlapping delete bar with a crisp elevated selection pill bar (`Select messages`, live `{count} selected` counter, high-contrast Confirm/Cancel) and refined subtle accent glows across active controls.
- **Welcome home screen default (#21) & issue fixes (#22–#33).** Clean Welcome home screen with no chat open (no Characters panel flash), Prompts & Connection settings styling (#24, #32), `+` quick-switch chip wrapping (#25), Lorebook entry layout & header cleanup (#26, #28), `Quick picks in Chats` & Hotswap sync (#27), Reduce motion parity (#29), nested settings switches (#31), auto-expanded Formatting `<details>`, crisp Prompt Manager cards with neutral high-contrast Unlink icons, tighter Lorebook cards with inline drag handles, third-party Extensions wrapper stripping with live `MutationObserver`, Personas Global Settings switches + direct `✎` card Edit button, optional **Persona button in message box** switch, and softer Character hero scrims.

### Phone

- **Cleaner Chats & full-screen overlays.** Tighter card rhythm with section count pills in Chats, and the `"Not connected to an AI"` banner automatically steps aside while full-screen pages (Characters, Settings, AI) are open.

### Desktop

- **Direct 10-icon rail.** Replaced nested AI/More detours with ten direct icons on the left rail (**Chats, Characters, Lorebooks, Presets, API, Personas, Formatting, Backgrounds, Extensions, Settings**) with zero clipping and the amber disconnected dot on **API**.
- **Sidebar-integrated sheets.** Sheets opened from inside the sidebar panel (lorebook pickers, character filters/sort, settings search, persona tools, quick New chat) dock cleanly inside the sidebar column without dimming or blocking the live chat.
- **Flat Settings without duplicate rail routes.** Desktop Settings omits duplicate Personas/Extensions rows that already live on the rail, and desktop Lorebook Entry & Prompt Editors frame cleanly beside the chat.

## 3.1.0

A major visual polish, productivity, lorebook redesign and performance update.

### Both

- **Redesigned Lorebook entries and 4-tab editor.** Lorebook entries are now scannable cards with a coloured left status strip, a clickable strategy pill (**Triggered** / **Constant** / **Vectorized**) that cycles SillyTavern's selector directly, a 2-line content preview, keyword chips, compact metadata and quick filter pills (**All**, **Enabled**, **Constant**, **Disabled**) with an approximate token count. Opening an entry organizes all controls into four clean tabs (**Content**, **Triggers**, **Placement** and **Advanced**) while keeping SillyTavern's underlying inputs intact.
- **New themes, custom accents and adaptive character tinting.** Added three contrast-checked themes — **Obsidian Gold**, **Velvet** and **Sepia Book** (17 themes total) — alongside eight custom **Accent colour** swatches (automatically tuned for WCAG AA contrast), subtle ambient portrait tinting in the chat header, and an optional **Match character colour** toggle in **Settings → Appearance**.
- **Editorial chat look, curated reading fonts and wallpaper dimmer.** Added **Editorial** as a fourth chat look (comfortable 680px reading measure, generous line height and accent edge), curated **Reading font** choices (**System**, **Serif**, **Mono**, or **SillyTavern's**) under **Settings → Chat and layout**, and a **Background dim** slider (`0–80%`) in **Settings → Appearance** so messages stay readable over bright wallpapers.
- **One-tap RP formatting bar, live typing indicator and calendar day dividers.** Focusing the message box reveals a floating formatting strip (`*Italic*`, `"Quote"`, `**Bold**`, `(OOC)`) above the composer without shifting layout. Added a live `{name} is writing…` status pill while waiting for a reply to start streaming, plus quiet calendar **Day dividers** (`Today`, `Yesterday`, date) between days (configurable under **Settings → Pocket Tavern**).
- **Story Moments (pinned messages) and Chat insights.** Pin memorable messages from any message's **⋯** menu and jump back to them anytime from **⋯ → Pinned messages** (saved in SillyTavern's chat metadata). **⋯ → Chat insights** shows instant local stats for the open chat (messages, words, approximate tokens, swipes and top terms).
- **Live AI Quick samplers, `+` quick-switch chips and Character quick filters.** The **AI** page now includes live **Quick samplers** sliders (Temperature, Top P, Top K, Repetition penalty, Max response) bound directly to SillyTavern's controls; **`+`** opens with one-tap **Model**, **Preset** and **Persona** quick-switch chips; and **Characters** shows one-tap quick filter pills (**Favorites**, **Groups** and top tags) below the search bar.
- **Editorial chat & Chats polish.** Refined Markdown typography (headings, blockquotes, code blocks with a one-tap **Copy** button), shortened verbose message timestamps (full date preserved on hover), made Quick Replies a clean single-row scrollable strip, quieted the context ring, refreshed the Welcome screen with recent chats, and fixed Chats rows and timestamps.
- **Performance and anti-flash boost.** Eliminated full-document `:has()` invalidations and inherited `--pt-form-h` restyles across long chats, cached SVG icon templates, skipped no-op Chats list refreshes and redundant drawer re-scans, neutralized SillyTavern's expensive `transition: all` on `.avatar`, removed transparent drawer fades that let the chat bleed through during tab switches, reused `#pt-page` in place between Pocket Tavern pages, and stopped `Escape` inside sheets from leaking to SillyTavern's background drawer hotkeys.
- **Character Library compatibility.** Kept Character Library's closed launcher dropdown out of layout so it never extends the root page below the screen on phones.

### Phone

- **Focus mode & chat-row gestures.** Toggle **Focus mode** from the chat's **⋯** menu to hide the top bar while reading (a subtle corner pill exits), and swipe a chat row on **Chats** to open its quick menu.
- **Zero-jank tab switching.** Toggling tabs out of the way when opening a full-screen page no longer forces synchronous full-chat layouts, and closing Pocket Tavern pages updates the header immediately.

### Desktop

- **Per-column split headers and Focus mode.** The top app bar aligns cleanly over each column (full-height left rail, panel header over the open panel, and the active chat's header beside it), with a one-click **Focus mode** button in the chat header (<kbd>Esc</kbd> exits) and a fixed Welcome screen resize grip.

## 3.0.1

Fixes and improvements answering GitHub issues #15, #16, #18 and #19.

### Both

- **Lorebook interface option** (#16). **Settings → Pocket Tavern → Characters and lorebooks → Lorebook interface** lets you choose where Pocket Tavern's lorebooks page and entry cards are used: **Phone and desktop**, **Phone only**, **Desktop only**, or **Off** (SillyTavern's own World Info). Turning it off leaves World Info, its pickers and its entries untouched so lorebook extensions like World Info Drawer and World Info Workspace work cleanly.
- **Extensions button and easier extension access** (#18). **Settings → Pocket Tavern → Navigation → Extensions button** adds a dedicated **Extensions** button to the tab bar and rail that groups third-party extension menus above **All extensions**. Even with the button off, third-party extension menus now appear in their own **Extension menus** group in Settings with their own icons and are indexed in **Search everything** (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>K</kbd>) alongside key places (`API`, `Appearance`, `Personas`, `Extensions`, `Pocket Tavern`).
- **Consistent Settings navigation** (#19). Leaving Settings back to Chats/the chat (on a phone) or toggling the Settings button off (on a computer) now resets Settings to its main menu consistently for every sub-menu — both Pocket Tavern's own pages (`Appearance`, `Chat and layout`, `Pocket Tavern`, `About`) and SillyTavern's (`Extensions`, `Personas`, `SillyTavern`). Switching directly between places now remembers both kinds of sub-pages consistently.
- **Visual and reliability polish.** Short picker values in list rows (like "Automatic") no longer truncate prematurely on phones; chat fade-in ignores duplicate `CHAT_CHANGED` events for the same chat; timer and animation callbacks are wrapped in `safe()` and cleaned up on teardown; and a stale "Settings → Themes" toast now points to "Settings → Appearance".

### Desktop

- **Panel edge resizing** (#15). Dragging the desktop panel edge no longer snaps back to the default width on click when a Pocket Tavern page (Chats, Settings, AI, Lorebooks, Appearance, Character page) is open. Resizing the browser window also keeps the full-width panel state in sync.
- **Theme cards in Appearance.** Theme cards now adapt to the desktop panel's width (`repeat(auto-fill, minmax(156px, 1fr))`) instead of squeezing three narrow columns into the default 400px panel, with card elevation and subtle hover lift matching `DESIGN.md`.

## 3.0.0

Pocket Tavern 3.0: a rebuild with one map of five places, one set of components, and a safer start. It answers GitHub issues #9 (one design language), #10 (panel locks), #11 (repeated navigation buttons), #12 (− and + beside sliders), #13 (a wider panel on a computer) and #14 (swipe buttons with Moonlit Echoes). It follows 3.0.0-beta.1, which was published on the `3.0` branch the same day; everything below is in this release.

### Both

- **Five places.** Chats, Characters, Lorebooks, AI and Settings, on the tab bar on a phone and the rail on a computer. Everything lives in exactly one place, and **More** is gone. The guide has a table of where each 2.x item went ([docs/guide.md](docs/guide.md#where-did-it-go-coming-from-2x)).
- **Chats is the home.** Your pinned and recent chats, grouped by character, with the Assistant at the top, and one search for chats, characters, lorebooks, settings and the places themselves (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>K</kbd> on a computer). It replaces SillyTavern's start screen and its navigation buttons (#11).
- **The chat.** The header is ‹, the character's picture and name, and ⋯. ⋯ holds what belongs to the chat: Search this chat, Translate chat, Rename, Save checkpoint, Convert to group, Chat files and Delete messages. **+** in the message box replaces SillyTavern's ☰ and wand: the Draft helper (Enhance my draft, Write for me, Continue my draft), Reply (Regenerate, Continue, Impersonate, Attach a file) and Tools (Author's Note, CFG, Token probabilities and what other extensions add). Problems show as a banner under the header ("Not connected" with **Fix**), and placeholder messages show while a chat loads.
- **Characters.** A Filter sheet for favourites, groups and tags, Favorites as a row of small portrait cards (the picture fills the card and the name sits at its foot, like the grid), and a menu on each card (long-press, or right-click on a computer). Each character has a page with their chats, **Chat**, **New chat** and **Edit**, and links to their lorebook and tags. Editing a card no longer opens the character's chat. The A–Z strip is gone, and the list fills its space.
- **AI.** A status card says whether you're connected and to what; under it are your preset, Connection settings, Samplers and Formatting. A small dot on the AI tab means something needs a look. In Formatting, Instruct mode and the System prompt each have a plain switch row at the top instead of SillyTavern's small ⏻ button, and with Chat Completion a note says what is greyed out and leads to the Prompts.
- **Lorebooks.** Its own place: the lorebooks that are on in every chat, activation settings, new and import, and every lorebook as a row that opens its entries.
- **Settings.** A short list: **Appearance** (the chat background first, then Pocket Tavern's themes and your SillyTavern themes), **Chat and layout** (chat look, text size, reading font, avatar shape, icons, layout, density, message box and animations), **Personas**, **SillyTavern**, **Extensions**, **Pocket Tavern** (where it runs, Use SillyTavern for now, and every switch in groups) and **About** (version, What's new, updates, Install as an app, the guide). Every switch from 2.x is still there.
- **− and + beside sliders** (#12) are now a switch, off by default: tap a number to type it, or drag the slider. Settings → Pocket Tavern → − and + beside sliders brings them back.
- **SillyTavern's panel locks** (#10) are hidden while Pocket Tavern is on. They did nothing here, because every page opens from the tab bar or the rail.
- **Faster and more responsive.** Opening and closing pages in a chat, the tab bar tucking away and the keyboard coming up no longer restyle the whole page (with a long chat that took tens of milliseconds on a phone at every tap); on iPhone and iPad, following Safari's keyboard is about four times less work per frame. Segmented controls and switches answer a press like every other button, the tab bar's colours change at once instead of fading, sharp pictures are decoded at the size they are shown, and the character list no longer scrolls sideways.
- **Fails back to SillyTavern.** If something in Pocket Tavern goes wrong, it stops for this visit: SillyTavern's own screens show, with one note that your chats are safe and a **Back to Pocket Tavern** button. **Settings → Pocket Tavern → Use SillyTavern for now** does the same on purpose. Turning Pocket Tavern off leaves SillyTavern exactly as it was.
- **Message Summarize** (qvink's Qvink Memory): its summary sits under the message text in Pocket Tavern's cards, its editor and progress bar match the look, and its four buttons are a Summary group in the message's ⋯ with a short name and a line on what each does.
- **Moonlit Echoes** (GitHub issue #14). In its own chat styles (Echo, Whisper, Hush, Ripple, Tide) the ‹ swipe button sat apart from the count and ›, without its round background and a little higher. All three now sit together as one row, like the rest of the app. With Input History too, its ↑ ↓ arrows step aside once you type, as they do without Moonlit Echoes.
- **Your avatar shape** stays yours: picking a SillyTavern theme (which brings its own shape) while a Pocket Tavern theme is on now always puts your shape back. Pocket Tavern used to remember the shape only once, so it could put back an old one.
- **The Draft helper** is built in (from the Draft Enhancer extension): Enhance my draft, Write for me and Continue my draft in +, with its own settings page.

### Phone

- **The tab bar** is always at the bottom outside a chat. In a chat the tabs step aside; ‹ goes back to Chats, and the arrow in the message box still brings the tabs back if **Hide tabs in a chat** is on.
- **Layout** (Settings → Chat and layout): Automatic, Phone or Desktop. Automatic gives phones the phone layout and computers and tablets held sideways the desktop layout.

### Desktop

- **The rail** on the left has the five places. A place opens in the **panel** beside the chat; click the place you're on to hide the panel. The panel can now be dragged wide enough to leave the chat only about 420px (#13).
- **The docked message box** runs along the whole chat area as one bar.
- **Leaving Characters** no longer flashes its cards at the right edge: SillyTavern's closing animation showed them there for a moment while they slid away (the panel itself was hidden in the beta, its pictures were not). Every SillyTavern page now disappears at once when you leave it.
- <kbd>Esc</kbd> goes back one step at a time: the top menu, the chat search, an open lorebook entry, a tool panel, then the page.

### For theme and extension authors

Pocket Tavern's names changed from `stmui` to `pt`. If your CSS or extension targets Pocket Tavern, rename:

| 2.x | 3.0 |
|---|---|
| `html.stmui-on` | `html.pt-on` |
| `html.stmui-wide` | `html.pt-desktop` (and `html.pt-phone` on the phone layout; exactly one is on) |
| `html.stmui-shell`, `html.stmui-chat` | `html.pt-shell`, `html.pt-chat`; `html.pt-in-chat` is on while a chat is open |
| `stmui-touch`, `-compact`, `-docked`, `-glass`, `-rtl`, `-ios-kb`, `-motion-off`, … | `pt-touch`, `pt-compact`, `pt-docked`, `pt-glass`, `pt-rtl`, `pt-ios-kb`, `pt-motion-off`, … |
| `.stmui-*`, `#stmui-*`, `#stmui_*`, `data-stmui-*` | `.pt-*`, `#pt-*`, `#pt_*`, `data-pt-*` |
| `--stmui-surface`, `--stmui-line` and the other token aliases | removed: use the tokens (`--pt-bg`, `--pt-border`, …) |
| other `--stmui-*` variables | `--pt-*` |
| `stmui_*` keys in the browser's storage | `pt_*` (copied once; the old keys stay, so 2.x still works) |

Pocket Tavern's settings stay under `extension_settings.mobileUI`, so nothing is lost when you update or go back to 2.x.

## 2.28.1

Fixes for GitHub issues #6, #7 and #8.

### Both

- **Lists in messages** (GitHub issue #6). Lists in a message and in the AI's thinking (reasoning) indented 40px, the browser's default, so a list nested two or three deep took a large part of a phone's width. They now indent 1.25em, about four characters (19px on a phone, 20px on a computer), and keep their bullets and numbers. Arabic and other right-to-left text indents from the right as before.
- **Backgrounds − and +** (GitHub issue #7). SillyTavern's buttons to make thumbnails smaller or larger did nothing: Pocket Tavern keeps every thumbnail at least 150px wide, two columns on a phone and more on a wider page. The two buttons are hidden while Pocket Tavern is on.

### Desktop

- **Chat Top Bar with Moonlit Echoes** (GitHub issue #8). Moonlit Echoes pins the Chat Top Bar extension's bar to the middle of the window, which on a computer is not the middle of Pocket Tavern's chat column (the rail and an open panel sit on the left), so the bar hung off one side at every chat width. The bar now sits at the top of the chat column, as it does without Moonlit Echoes, with the chat right under it.

## 2.28.0

The second step of the redesign (type, radius, spacing and motion), new chat lists, a character sheet, calmer notifications, a new A–Z strip, and fixes for GitHub issues #3, #4 and #5.

### Both

- **One type scale.** Every text size is 12, 14, 15, 16, 20 or 24px (there were 30 sizes, among them 13, 18, 19, 22, 23, 26 and 34px). Icons drawn as text use the same steps.
- **Message text.** 15px on a phone and 16px on a computer (it was about 16px everywhere), line height 1.6 (1.5 in Compact), and 0.75em between paragraphs (0.5em in Compact; it was 0.45em, and 0.35em in Compact). SillyTavern's Font scale and Pocket Tavern's Chat text size still multiply it; Small is now 0.93 of the base.
- **Corners in two sizes.** Controls (buttons, fields, menu rows) are 10px and containers (message cards, sheets, panels, lists, toasts) 14px, instead of a mix of 6–16px. Round things stay round.
- **Even spacing.** Every padding, margin and gap is on a 4px scale (there were 2, 3, 5, 6, 7, 9, 10, 11, 14, 15, 18 and 22px). Pages and rows have a little more room; the message box is tuned so that seven tools still fit on a 320px phone, and it now sits 8px from the screen's edges like the message cards.
- **Calmer motion.** Every animation is 150, 220 or 240ms with one curve that never overshoots (some took up to 0.8s, and the toasts, tab icon and buttons bounced). The theme switch reveal is 240ms instead of 560ms.
- **Send.** The send button gives a short press. The rings, sparks and flying paper plane are gone. The **Send animation** setting turns the press on and off.
- **Jumping to a message or a setting** outlines it for a moment instead of animating its colour (only position and fading are animated now).
- **SillyTavern themes keep your message colours** (GitHub issue #5). A converted SillyTavern theme drew your messages in its quote colour at 14% and the character's in its text colour, whatever User Message and AI Message were set to. The cards now use those two colours, made darker or lighter only when the text would be hard to read; equal colours give equal cards. A theme with no message colours gets Pocket Tavern's faint cards as before.
- **The context ring** (GitHub issue #3). It could stay on a small number, such as 64 tokens. Extensions and some SillyTavern features send small prompts of their own in the background (a summary, a classification), and the ring counted the last prompt it saw. It now counts only the prompt for your reply, and when the reply is done (or a message is deleted or swiped) it reads SillyTavern's own record of that prompt, the same numbers as its Prompt view.
- **More… on a character card** (GitHub issue #4). SillyTavern sizes the card's tool area to the height of the header beside it; with Pocket Tavern's layout (tools under the picture) that held it short, so the More… menu slid under the Description / First message / Notes & tags tabs. Reported in Firefox at 1920 × 1080; it happened in every browser and on phones too. The header now fits its contents, and the empty gap between the two rows of tools is gone.

- **Chats look like chats.** In Recent chats on the start screen and in Chat history, each chat is a row: who (or the chat's own name, or "Chat from 12 May 2023" for an unnamed one), when, and its last message drawn as a message bubble, with *narration*, "dialogue" and **bold** in the colours and font your theme (or SillyTavern theme) gives the chat, and how many messages. The file name, file size and three small icons are gone; ⋯ on each chat opens Pin, Rename and Delete (Rename, Export as JSONL, Download as text and Delete in Chat history), which use SillyTavern's own buttons. The chat that is open now has an accent edge and an "Open now" label instead of a coloured block.
- **The start screen's buttons** each do one thing: the eye hides the message box, the gear opens Recent chats settings (how many chats to show), and one arrow folds the list away or brings it back. Pocket Tavern's sizing showed SillyTavern's show and hide buttons both at once, so the down arrow did nothing and the cross hid the whole list.
- **A character's sheet.** Choosing a character in the list no longer jumps into their chat. Their sheet opens (a dialog on a computer): picture, a few words about them, **Chat**, **New chat**, **Edit**, and their five newest chats with the last message of each; tap one to open it. Groups and bulk select work as before. **More → Phone features → Character preview** (or the Pocket Tavern settings) turns it off.
- **Edit a card without opening the chat.** Edit on a character's sheet opens their card and leaves the chat you are in as it is, the way SillyTavern shows a group member's card. Everything on the card that belongs to the card saves to that character: the fields, the picture, Favorite, Advanced, alternate greetings, and Export downloads their file. The buttons that in SillyTavern act on the character whose chat is open (Delete, Duplicate, Lore, Chat lore, Personas, tags, Ext. Media, More…) say so and open their chat first, then do their job. The card has **Chat** (their latest chat) and **Recent chats** (pick one) under the name; leaving the card changes nothing.
- **Swipe arrows** are two round buttons with the count between them: ‹ 2/3 ›. Pocket Tavern used to join SillyTavern's two arrows into one pill, and on some messages the halves no longer met (a half pill beside a circle). Each arrow now stands on its own, so every state reads right, and the rules for it are a third as long.
- **The A–Z strip** is slimmer and quieter. Touch it (or press it with a mouse) and a soft light glides to the letter under your finger, the letters around it lean out like a lens, and a bubble with the letter rides beside your finger. With a mouse the lens follows the pointer before you press.
- **Notifications** are calm cards on the page's solid surface: a small icon in their colour, the words, and a thin line for the time left, instead of blocks filled with green, blue, amber or red.
- **Notes inside pages and popups** (SillyTavern's hint, info, warning and error notes, its plain "Hint:" paragraphs, and Pocket Tavern's own notes and status line, such as "Grayed-out options have no effect when Chat Completion API is used." in Formatting, and the ones in extensions' popups) look the same way: a quiet card with a small icon in their colour and a hairline edge, instead of a thick coloured bar on a tinted block.
- **A SillyTavern theme picked before Pocket Tavern** (Cappuccino and Azure bring Chat Style: Bubbles) no longer draws its bubbles under Pocket Tavern's own theme: the chat showed SillyTavern's bubbles, picture column and all, in Pocket Tavern's colours, while Pocket Tavern believed its Cards look was on. When a Pocket Tavern theme comes on (a new install, or picking one), SillyTavern's Chat Style goes to Flat once and Pocket Tavern says so; picking a SillyTavern theme in More → Themes, or turning Pocket Tavern off, puts the old style back. A chat style you choose yourself afterwards stays.

### Phone

- **No scrollbars,** as before: the chat, pages, sheets and lists scroll by touch.

### Desktop

- **A slim scrollbar on every list** for the mouse: 8px of room, a thin rounded thumb that is faint until you point at the list, no track and no arrows. Pocket Tavern used to hide every scrollbar. The character list is the one exception: the A–Z strip sits on that edge, and the wheel and the strip scroll it.
- **Message text is 16px.**

## 2.27.0

Feedback from Kahvana on Reddit (thank you for the detailed screenshots), a full code audit, and fixes for Moonlit Echoes and Chat Completion Tabs.

### Both

- **Formatting in sections.** Advanced Formatting was nine headed blocks, about three screens long on a phone. It now opens on a list like Settings: Context template, Instruct template, System prompt, Reasoning, Stopping strings, Tokenizer and Miscellaneous, each opening its own page with Back (and the back gesture) to the list. Headings are quiet text instead of SillyTavern's dark bars. Find a setting still finds everything and opens the right section.
- **Reasoning, laid out.** Auto-Parse, Auto-Expand and Show Hidden sat three across with their explanations out of line. Every switch is a full-width row with its explanation under it, Max is a row with the number at the end, and Reasoning Formatting folds open from a 44px row.
- **Extensions as a list.** The fold-out cards are a grouped list like Settings, one row per extension with its description and a chevron. An extension opens as its own page: the others and the page's own controls step aside, and the top bar shows the extension's name. It still opens and closes through SillyTavern's own fold-out, so nothing else changes.
- **No repeated page names.** Lorebooks, Formatting and Extensions showed their name again under the top bar. The words are gone; the docs "?" links stay.
- **Missing pictures.** A message whose picture fails to load (a removed group member, a missing file) showed SillyTavern's 50px "no picture" icon spilling out of the smaller picture slot. It is a circle with the name's initials now, tinted with a colour made from the name.
- **Lorebook keyword chips** kept showing the old keywords after you edited an entry (a regression in this release's audit work). They are read again when the entry closes, from the right field on phones and on computers.
- **Backgrounds.** The Global and Chat tabs only reacted to clicks on their words, not near their top and bottom edges (reported in Firefox at 1920 × 1080; it was every browser). The whole tab works now.
- **Moonlit Echoes.** Its round, borderless checkboxes (all `!important`) turned Pocket Tavern's switches into squashed ovals; the switches are pinned to their pill shape and colours. On Personas, the hidden title still took half the row and pushed Usage Stats, Backup and Restore to the end; the three buttons share the row again. Its heading bars and drawer cards no longer show in the places above.
- **Chat Completion Tabs.** Its Parameters / Prompts bar stuck a few pixels below the top of Presets, so settings scrolled past in a strip above it (on phones it was clipped instead). It sits flush at the top now, and its rounded corners no longer show text behind them.
- **Parameters and Prompts tabs without Chat Completion Tabs.** With the Chat Completion API, Presets has two tabs of its own under the preset picker: Parameters (the samplers) and Prompts (the prompt list, which was far down the page). They stick to the top as you scroll, Find a setting switches to the right one, and with Chat Completion Tabs installed its own tabs are used instead.
- **Readable SillyTavern themes over a chat background.** SillyTavern darkens a chat background twice (the chat tint, then each message's tint); Pocket Tavern draws only the cards, with one tint, so Cappuccino's cards were 85% dark and went pale over a bright picture, and its brown quotes dropped to about 3.4:1. Cards from a SillyTavern theme now take the strength of both layers (94% for Cappuccino), and quote, italic and body text are checked against a card over a bright picture as well as a mid-grey one.
- **Moonlit Echoes and message cards.** Moonlit Echoes unsets every message's background with `!important` and paints an inner box that Pocket Tavern's card layout flattens, so with it on the cards had no colour at all and the text vanished over a light picture. The cards keep their colour.
- **Moonlit Echoes and the character card.** Its own layout for the picture area squeezed the card's tools (Favorite, Advanced, Export…) into a sliver at the left and grew the picture into a large square. The tools are a four-column grid again and the picture is Pocket Tavern's circle.
- **Swipe arrow with SillyTavern's Bubbles.** A SillyTavern theme can switch its Chat Style to Bubbles (Cappuccino does); then SillyTavern draws the messages and places ‹ itself, but a Pocket Tavern rule pulled ‹ into the message's row, a column of its own beside the text. It stays where SillyTavern puts it.
- **Export.** SillyTavern's tiny PNG / JSON list opened over the card's other buttons. It is a sheet now (a dialog on a computer), with a line on what each format is.
- **Start screen.** The recent chats had soft edges and dimmed text that blended into the page for readers with low vision. Their previews are at full text strength, the chat name, date and "Recent" heading use the stronger secondary colour, and the cards have a clearer edge.
- **Quotes and code blocks** in messages have room above and below (0.75em, 0.5em in Compact), so the text around a big quote block reads apart; SillyTavern gives quotes no margin at all.
- **Find a setting.** The search box is the sheet's header (beside Close), with the page in its placeholder ("Find a setting in Settings"), instead of a title that repeated it.
- **Backgrounds** has no scroll-to-top button any more; no other page has one.
- **Character Library** (GitHub issue #1). Its Embedded Panel is a fixed layer from SillyTavern's top bar to the bottom of the screen, so Pocket Tavern's tab bar (phone) and rail (computer) covered parts of it. It now takes a page's place, between the top bar and the tab bar or beside the rail, and works like one: Back, the back gesture and Escape close it, and any tab leaves it. It opens from **More → Open Character Library**.
- **From the code audit:** user text (names, chat text, keywords) never goes through the translator, and a word like "constructor" no longer breaks it; an imported card can only point its animated picture at your own server; chat translation stops cleanly when you switch chats and keeps code blocks intact; search highlights clean up after themselves; watchers, timers and frame callbacks stop when Pocket Tavern is switched off; the picture cache has a size limit; the picture viewer no longer jumps when you lift one finger of a pinch; warning, success and info colours are contrast-checked on every theme; reduced motion covers decorative animations; more controls show a keyboard focus ring; right-to-left layouts use start and end in more places; `app.webmanifest` matches the Pocket theme.
- **Docs and checks:** DESIGN.md keeps the redesign's agreed targets (the one-tap SillyTavern toggle, the 760px desktop column, the 35% message box and the `+` menu, keyboard rules) marked as targets, plus a layer table and iPhone/iPad rules. `tests/check.mjs` checks translations, placeholders, icons, the manifest and CSS more thoroughly, and GitHub's check also runs `ios.mjs` and shellcheck.

### Phone

- **Send and Stop are 44px,** like every other control; the toast close button and Show more are 44px too.
- **iPhone and iPad:** with Safari's keyboard up, Search this chat, the character popup, banners and toasts follow the visible screen, and on an iPad held sideways the message editor no longer covers the left rail.

### Desktop

- **Options that only make sense on a phone** (Vibration, Hide tabs in a chat) are hidden on the desktop layout. Sheets open as dialogs without drag-to-close.
- **Narrow windows (around 1024px)** with a side page and a tool panel open keep a usable chat column.
- **Escape** no longer closes the side page while you type in it.


## 2.26.0

The first step of the redesign to the new DESIGN.md: design tokens, a new default theme, and no blur anywhere.

### Both

- **Design tokens.** Pocket Tavern's colours, radii, spacing, motion and layers now come from one set of `--pt-*` tokens (DESIGN.md, sections 2 and 7). The older `--stmui-*` names still work and point at them, so nothing that depends on them breaks.
- **Pocket and Pocket Light.** A new default theme for new installs, built from the design system's palette: a graphite canvas (#0e0f12), soft off-white text, one restrained blue accent, hairline borders. Pocket Light is the same in daylight. Your saved theme is not changed.
- **No blur.** Every `backdrop-filter` is gone, including SillyTavern's own blur on the chat, drawers and popups while Pocket Tavern is on. Over a chat background the bars, pages, sheets, dialogs and the message box are solid; only message cards are a translucent tint, with their text checked for contrast over the picture. This is what 2.25.0 did with No Blur on, now for everyone. Lighter for phone GPUs, and it removes the cause of the 2.25.1 editor bug for good.
- **Flat themes.** The radial glows behind Midnight, Ocean, Ember, Neon and Cloud (and behind SillyTavern themes made to fit) are gone. Neon (a magenta glow) is now **Abyss**: near-black blue with the same cyan accent; a saved Neon choice turns into Abyss.
- **Solid bars.** The top bar, the tab bar, the jump-to-latest button and the docked message box were 92–97% see-through; they are solid now.
- `tests/check.mjs` checks every theme against the contrast rule (text and dialogue 4.5:1, accent 3:1, text on accent 4.5:1) and that none has a gradient. The phone test expects solid bars over a background and no blurred element anywhere.

## 2.25.1

A fix for editing on phones with blur on, found on a real Android phone over USB debugging.

### Both

- **Editing a message or a lorebook entry with blur on.** Tapping edit hid the message box but showed no editor and no keyboard; opening a lorebook entry made the Lorebooks page freeze. Both editors are full-screen layers fixed inside a container: the message editor inside the chat, an opened entry inside the Lorebooks page. With SillyTavern's No Blur Effect off, SillyTavern blurs the chat and Glass blurs the page, and a `backdrop-filter` makes an element the frame for every fixed layer inside it. So the editor was placed in the scrolled chat (12,500px above the screen on the reporter's phone) and the entry in the scrolled page. While one is open, its container now drops its blur, and the editor and the open entry are opaque so nothing behind shows through. It happened on computers too with blur on, and did not show in tests because the test copy has No Blur on.
- `tests/phone.mjs` has a new step that turns SillyTavern's blur on, edits an older message and opens a lorebook entry from further down the page, and checks both are on the screen. It fails without the fix.

## 2.25.0

From a visual audit at 390 × 844 and 1440 × 900: glass that stays readable with No Blur, lighter glass on phones, toasts above sheets, and a cleaner exit when Pocket Tavern is turned off.

### Phone

- **No blur on every message.** Glass blurred each message card on its own, and a reply that is being written was blurred again on every update: the heaviest paint work on a phone. On the phone layout the cards (and the recent chats on the start screen) are now tinted, not blurred, and their tint is 8% stronger so text keeps its contrast. The bars, menus, sheets and the message box keep their blur. The desktop layout is unchanged.
- **Start screen:** "SillyTavern 1.19.1 'release' (hash)" wrapped to three lines beside four buttons. It is two lines at most now, broken between words, so the version stays and the build hash is cut.

### Desktop

- **Clicks beside an open page.** To keep a page open beside the chat, Pocket Tavern stopped every mousedown outside it at `<body>`, so SillyTavern's menus, pickers and other extensions that close on an outside click never heard it. Now the open page is marked as pinned for that one click (SillyTavern skips pinned panels; the mark has no styling and comes off before the mouseup), and the click goes on as normal.
- **More:** with the rail listing SillyTavern's pages, an extension's page (Character Library, for example) sat alone as one tile in a grid row. One or two pages are rows at the top of the list now; three or more stay tiles.

### Both

- **Glass with No Blur Effect.** With SillyTavern's **No Blur Effect** on, glass had no blur but kept its see-through tints: pages were 80% opaque, More and the ☰ and wand sheets 72–80%, and the message box 80%, so the chat, the persona button and other text under them showed through clearly enough to read. With No Blur on, the bars, pages, sheets, dialogs and the message box are solid now; message cards keep their tint so your picture still shows. The "opaque" colour Pocket Tavern uses for pages over a translucent theme was not fully opaque either (relative colours keep the source's alpha unless told otherwise); it is now.
- **Toasts above sheets.** Pocket Tavern's sheets and the picture viewer are modal dialogs, which draw above everything else, so SillyTavern's notices appeared under them and could not be tapped. While one is open, the notices move into it (SillyTavern's own helper for its popups) and back to the page when it closes.
- **Tables in messages** that are wider than the card scroll sideways instead of breaking words in the middle ("Seraph / ina").
- **SillyTavern's model icon** beside a character's name (a "?" for a custom source) took the name's colour and read like a stray character. It is muted like the date now; hovering still shows the model.
- **Turning Pocket Tavern off** now also: lets the browser show its own "install app" prompt again (it was held back even while off); removes the stand-in clipboard that copy buttons use on non-HTTPS addresses (it also offers `readText` now, which fails politely instead of throwing); puts the wand button's visibility back; returns the character search box to its exact place instead of the end of its form; and no longer marks a message as being edited.
- **Typing and keys:** Enter in Pocket Tavern's own boxes (lorebook picker search, prompt names, Search this chat) no longer fires while an IME is still composing a word. Holding Ctrl+K (⌘K) after it opened Search everything no longer passes the repeats to the browser's own Ctrl+K.
- **Lighter work:** the page-wide watcher skips the chat's own changes (a streaming reply changes it on every token) except for the message editor; new pictures are checked once per frame instead of on every added node; when only the window's height changes (the keyboard on Android), Pocket Tavern updates its classes instead of re-running everything; the Stop button's pulse moves with transform and opacity instead of repainting a shadow; and opening chats no longer stacks up touch and wheel listeners on the chat. Waiting at the newest message after a chat opens now also stops for scroll keys and the scrollbar.
- `tests/phone.mjs` has a new step: with No Blur, the message box, More and the Extensions page are solid; with blur, the box is frosted and phone cards are not; a toast shows above an open sheet; a wide table keeps whole words. The desktop step checks that a click beside an open page still reaches the document and leaves nothing pinned. The glass step expects a solid top bar when No Blur is on.

## 2.24.1

A fix and polish round from a full audit and a Reddit report: nothing squeezed on 320px phones, bigger chip buttons, Arabic arrows, keyboard fixes on a computer, and a tidier Presets and Backgrounds page.

### Phone

- **Nothing squeezed on the narrowest phones.** On a 320–372px phone with Guided Generations installed, the floating message box has seven tools (tabs arrow, persona, ☰, wand, context ring, guide button, Send) and they did not fit: the browser squeezed persona, ☰ and the wand to about 28px wide and Send a little too, so they were hard to hit and the persona picture ran into ☰. There the context ring now leaves the row (Quick switch → Context used still shows it), and the persona button is never narrower than 44px. Wider phones, the Docked box and the desktop layout keep the ring. Found by measuring the row at 320, 360, 375, 390, 393, 412 and 430px.
- **"Backgrounds" no longer splits as "Background / s"** on a 320px phone's More sheet: under 360px the tiles get a little more room (8px apart, 4px inside), and sheets now carry the language of their labels, so a longer translated word breaks with a hyphen where the browser can instead of mid-word.

### Desktop

- **Escape, one step at a time.** Escape closed the whole page instead of the layer you were in: with **Search this chat** open it did nothing, and with a lorebook entry open it closed the Lorebooks page. Now it closes the search bar first, then an open lorebook entry (unless you are typing in it), the same order as Back on a phone.
- **Enter in Search everything** (Ctrl+K / ⌘K) opens the first result, so a few letters and Enter get you there without the mouse.
- **Backgrounds at 1366 × 768** (reported on Reddit): the select, − and + buttons sat on top of the end of the **Chat** tab. SillyTavern places them over the end of the tab row and keeps a little room for its small buttons; at Pocket Tavern's 44px they needed three times that. They now take their own place in the row and the two tabs share what is left, on every screen size.

### Both

- **The prompt dropdown on Presets** (Chat Completion, reported on Reddit): the dropdown of prompts to add sat beside six buttons and was squeezed to about 100px, so the prompt you picked was unreadable. It now has its own full-width line under the buttons.
- **Preset headers** (Chat Completion Presets and the like, reported on Reddit): when the name and its four buttons did not fit on one row (a larger font, a narrow page), the buttons wrapped three and one beside a two-line name. Now they stay one row and move under the name together.
- **Moonlit Echoes and the swipe arrows** (reported on Reddit): with Moonlit Echoes on, the ‹ arrow sat about 100px away from the rest of the swipe pill. Moonlit places that arrow with an `!important` offset meant for its own absolute layout; Pocket Tavern now pins its pill against it (and against Moonlit's 80% arrow size and wide counter). Without Moonlit nothing changes.
- **Lorebook chips:** the × that removes a lorebook from the active list was 40 × 35px, under the 44px minimum. The chips are 44px tall now and the × is 44px wide.
- **Arabic (right-to-left):** the › arrows on rows in More, Quick switch and other lists did not flip, so they pointed backwards (the rule that flips them never matched the arrow). They point left now. The chat's name in the top bar was pushed to the far side, away from its picture; it now starts next to it.
- **Fixed: Delete message** in the message menu (⋯ or a long press) waited a fixed 0.12 seconds for SillyTavern's editor before pressing its Delete. On a slow phone the editor was not there yet, so nothing happened and the message stayed open for editing. It now waits until the editor is there (up to 1.5 seconds).
- **Translate chat:** the sheet said Google Translate runs "through your SillyTavern server", but Pocket Tavern asks Google straight from the browser (other services do go through the server). The note now says which. The README's Privacy section says so too.
- **Search this chat:** Enter goes to the next older match as before, and Shift+Enter to the next newer one.
- **Labels:** the top bar's search button said "Find a setting" on the start screen, where it searches everything; it now says so. Lorebook picker labels that were always English ("Remove …", "+3 more", "2 of 5 selected", "Selected: …") are translated.
- **Cleanup:** switching Pocket Tavern's character pages, chat list helpers or lorebook cards off and on again added another copy of a listener each time. They are added once now.
- `tests/phone.mjs` has three new steps: a 320px phone where every message box tool must stay 44px, lorebook chip ×, Arabic arrows and the translate note; on the desktop layout, Escape closing Search this chat and Enter in Search everything opening a setting; and at 1366 × 768, preset buttons on one row (also with a larger font), the prompt dropdown on its own line, the Backgrounds tabs clear of their 44px buttons, and the swipe pill in one piece under Moonlit Echoes' swipe rules.

## 2.24.0

Glass over your chat background, SillyTavern themes that look like themselves, and a compact desktop.

### Desktop

- **Compact like SillyTavern.** On a computer (a mouse or trackpad and the desktop layout), the **Automatic** size now picks **Compact**, and Compact gets denser there: tighter message cards with a 34px picture and 32px buttons, slim 28px quick replies, 36px tools in the message box, 30px swipe buttons and a 48px top bar. More of the chat fits, close to SillyTavern's own layout. A tablet held sideways (a finger, not a mouse) keeps the 44px controls. Pick **Comfortable** under More → Themes → Size for the roomier look.

### Both

- **A clearer "new version" button.** On the last reply, the button that makes a new version showed a refresh icon, which read as "write the reply again" (Regenerate). It is now the same › arrow as every other swipe, and it nudges toward the next version when pressed; on a computer the swipe buttons light up on hover.
- **Avatar shapes.** SillyTavern's Avatars setting (Circle, Square, Rounded, Rectangle) now shows in Pocket Tavern's chat, recent chats and top bar: Square and Rounded corners, and Rectangle as a portrait picture a third taller than wide. Before, chat pictures were always round and Rectangle did nothing. Picking a SillyTavern theme in More → Themes also sets its avatar shape, as it does in SillyTavern (Azure: Rectangle).
- **Lighter blur.** The blur behind glass was strong enough to turn the picture into a smear, especially on phones. It is now at most 10px on a computer and 6px on a phone (Pocket Tavern's themes use 8px). To keep text easy to read, message cards are a little more solid (70%) and dark Pocket Tavern themes put a faint shadow under the text over a picture.
- **Bigger backgrounds to pick.** On the Backgrounds page a thumbnail never gets narrower than 150px. SillyTavern's own − and + column buttons still work, but past that size the grid uses fewer columns: two on a phone, more as a desktop page gets wider. Thumbnails have rounded corners.
- **Chat width slider** (More → Themes on a computer): a slim track with its fill ending right under the knob, instead of a thick bar whose fill did not match the knob.

- **Glass.** With a chat background set, every theme now turns see-through, like SillyTavern's own look: the top bar, the tab bar or sidebar, every page, sheets, popups, menus, the message box and each message are frosted over your picture (a blur behind a tint of the theme's color), and the chat itself is clear. This is for **Your theme**, every SillyTavern theme, and Pocket Tavern's themes with **Theme background** off. Before, pages, sheets and bars stayed solid and only the messages let the picture through. Without a background picture (or with a Pocket Tavern theme showing its own background) everything stays solid as before. Bars that stick while a page scrolls under them stay solid so nothing shows through behind their text. SillyTavern's **No Blur Effect** keeps the tints and drops the blur.
- **SillyTavern themes keep their own look.** In 2.23.0 a SillyTavern theme picked in **More → Themes** kept only its colors and became solid, so Azure no longer looked like Azure. Now, over a chat background, each one keeps what makes it itself: how see-through its panels are, its message tints (Azure's navy for the character and blue for you), its blur strength and its text shadow. Pocket Tavern keeps its own layout, keeps the tints within readable limits (panels 55–86% solid, message cards 55–85%), and lifts a text, narration or dialogue color that would fade on a see-through card over a mid-tone picture. Each of SillyTavern's six built-in themes was checked side by side with and without Pocket Tavern.
- **SillyTavern themes always show your background,** as they do in SillyTavern: they have no background of their own. **Theme background** in More → Themes now only applies to Pocket Tavern's twelve themes, and the Backgrounds page note only shows for those.
- **Fixed:** picking an already chosen SillyTavern theme again now applies its current values (after you changed it in SillyTavern).
- New README screenshot: glass with SillyTavern's Azure theme. `tests/phone.mjs` checks that the top bar turns see-through once a background is picked, that a SillyTavern theme shows your background as glass, that background thumbnails stay at least 150px wide, that the new-version button is not the refresh icon, that a computer on Automatic is compact, and that the Chat width slider fills to its knob.

## 2.23.0

Chat backgrounds that show, SillyTavern's UI themes moved into Pocket Tavern's Themes and made to fit, and a softer message box. Everything here is for both layouts.

### Both

- **Fixed: chat backgrounds with a Pocket Tavern theme.** Every Pocket Tavern theme has its own background, and **Theme background** (on by default) puts it in place of yours. Picking a background on the Backgrounds page then did nothing you could see, on a phone and on a computer. Now picking a background turns the theme's background off (a message says where to turn it back on), and while it is on, the Backgrounds page says so with a **Show chat backgrounds** button.
- **Your background, readable.** With a Pocket Tavern theme over your own background, the chat area used to be 86% solid, so on a phone the picture barely showed. The chat is now see-through and each message is a card (90% solid in the theme's color) you can read on. The Flat look and SillyTavern's Document style, which have no cards, keep the tinted chat.
- **Your SillyTavern theme's solid chat.** With **Your theme**, some SillyTavern themes (Dark Lite, for one) paint the chat in a solid color, which hides the background behind messages. The Backgrounds page now says so and where to change it (Settings → Look → Theme Colors → Chat Background).
- **SillyTavern's UI themes are in More → Themes, made to fit.** SillyTavern has its own theme list (Settings → Look → UI Theme), and it worked against Pocket Tavern's: picking one there changed the colors only with **Your theme** on, and also changed the chat style and avatar shape behind your back. Now the Themes sheet has a second group, **From SillyTavern**: every SillyTavern theme on your server (Azure, Cappuccino, Celestial Macaron, Dark Lite, Dark V 1.0 and any you imported) as a Pocket Tavern theme. Pocket Tavern takes its text, narration, dialogue and panel colors, makes the panels solid, gives it raised cards, quiet message tints and a soft glow, picks its most colorful text color as the accent, and checks the contrast (text at least 7:1, dialogue and narration 4.5:1, the accent 3:1). Its chat style, avatar shape and custom CSS are left out, so it never fights Pocket Tavern's own. **Your theme**, which uses SillyTavern's colors exactly as they are, moved into the same group. **Import a SillyTavern theme** (a .json file) sits under it. In Settings → Look, the UI Theme list and its buttons are hidden while Pocket Tavern is on, and a note with an **Open Themes** button takes their place; Theme Colors there still change "Your theme".
- **A softer message box.** Behind the floating message box, a fade keeps the last lines of the chat from running into it. It was a full-width rectangle: over a plain color you could not see it, but over a chat background it was a dark slab with straight edges around the box. Its sides now fade out too, and the box's shadow is softer and even all round instead of dropping down (the box sits 8px from the bottom, which cut the dropped part off).
- **Chat Style and chat look.** Pocket Tavern's chat look (Cards, Bubbles, Flat) draws over SillyTavern's Flat chat style. With SillyTavern's Bubbles or Document picked, it stopped working without a word. The Themes sheet now shows no look as picked and says SillyTavern's style is on; picking a look switches SillyTavern's Chat Style back to Flat.
- **Fixed: an empty circle on older messages.** With SillyTavern's "Swipes on all messages" on, every older message with one version showed an empty round button. It is gone; messages you can swipe still show their arrows.
- `tests/phone.mjs` checks the Backgrounds note and button, that picking a background turns the theme's background off and clears the chat, that Settings → Look hides SillyTavern's theme list and its note opens Themes, that a SillyTavern theme can be picked there and gives a solid surface, the chat look with SillyTavern's Bubbles, and the empty swipe button.

## 2.22.0

Updates without leaving Pocket Tavern, a list-view fix and a little more room on the start screen.

### Phone

- **Update SillyTavern from your home screen (Android).** The one-tap start setup (`termux/setup.sh`) now also adds an **Update SillyTavern** shortcut next to SillyTavern and Stop SillyTavern. One tap stops SillyTavern, downloads the update (`git pull`), installs the new parts (`npm install`) and starts it again; if the update can't finish, it starts SillyTavern as it was. Run the setup command once more to get the new shortcut.

### Both

- **Update Pocket Tavern in one tap.** **More → Update Pocket Tavern** (it shows the version you have) asks SillyTavern whether there is a new version and installs it, the same update as Extensions → Manage extensions, then reloads the page once nothing is in progress. Up to date, it says so.
- **SillyTavern updates.** **More → SillyTavern updates** checks for a new SillyTavern (only when you open it) and shows the quickest way to update on each kind of device: the home-screen shortcut or one command (with a copy button) on Android, UpdateAndStart.bat or SillyTavern Launcher on Windows, one command on macOS and Linux. SillyTavern can't update itself from the page: it has to be stopped and started again on the computer or phone it runs on, which no extension can do from a browser.

- **Fixed: the Characters list in list view.** With the list view on (instead of picture cards), characters with long descriptions or many tags ran into each other: names sat on top of the previous character's tags. The list is a column of fixed height, and Pocket Tavern's 64px minimum for a row let the browser squeeze every row down to it. Rows now never shrink, the description shows two lines, the tags are small chips on one line, and the picture lines up with the name.
- **Hide the message box on the start screen.** A new eye button sits beside SillyTavern's own buttons at the top of Recent chats. It hides the message box so the list of recent chats gets the whole screen, and Pocket Tavern remembers it. Tap it again to bring the box back. In a chat the box is always there.
- `tests/phone.mjs` checks list rows with many tags and the eye button.

## 2.21.0

A second desktop round from the same Firefox user's report, checked screen by screen, and personas that look like your characters. Two fixes (long lorebooks, the Cancel button) also help on a phone.

### Desktop

- **Tool panels beside the chat.** Author's Note, CFG, Token probabilities and the pop-outs of extensions (Summarize, the gallery, group members) are floating panels in SillyTavern. On a computer Pocket Tavern left them where SillyTavern puts them: the top-left corner, under the top bar and the rail, mostly hidden. They now open in a column on the right, the chat moves over to make room, and two or more share the column one above the other. Maximized, one covers the chat column. Escape closes the newest one. With SillyTavern's MovingUI on, they stay where you put them.
- **Fixed: picking a character on a computer.** Clicking someone in the Characters list showed their card for a moment and then closed the page (on a phone it closes so you land in the chat). On a computer the chat is already beside the page, so the page stays and shows their card.
- **Advanced definitions on a computer.** Its text boxes ran the full width of the screen. The content is now a readable column in the middle, with a 44px close button.
- **Chat history.** On a computer it is as tall as its chats instead of always nearly the full screen, stays in the middle, and its names, dates and previews are readable sizes.
- **Desktop words.** On a computer, More shows **Features** instead of Phone features, the Themes sheet says it changes how Pocket Tavern looks, and the Settings page calls its section "Desktop layout, helpers and themes".
- **Ctrl+K** (⌘K on a Mac) opens Search everything on a computer when you are not typing; More shows the shortcut.

### Phone

- **Install as an app on iPhone and iPad.** More → Install as an app showed Chrome-on-Android steps on every device. It now shows Safari's steps (Share → Add to Home Screen) on iPhone and iPad, and the browser's install steps on a computer.

### Both

- **Two layouts, one core.** From this version on, Pocket Tavern on phones (Android, iPhone, iPad held upright) and Pocket Tavern on desktop (computers, tablets held sideways) are designed as two layouts on one shared core: the same themes, settings and features underneath, with each layout's own navigation, pages and menus. Every change now says which layout it is for, and iPhone and iPad are checked like Android with every phone change. The README, design guide and bug form say so too.
- **Personas like Characters.** In grid view the personas are picture cards like your characters, the one you use has an accent ring and your default one wears a crown. In list view they are quiet rows like the Characters list. The persona you use is a card: a big picture, its name, and its tools in an even grid with labels (Rename, Sync name, Lore, Picture, Duplicate, Delete), then the More menu. Delete is quiet like a character card's, and a linked lorebook is a small dot on Lore instead of green. Create is the accent + of the Characters list. On a computer with the page dragged wider, the list and the card sit side by side without tabs. (Follows the **New character pages** switch.)
- **Fixed: long lorebooks were cut off.** A lorebook showed three or four entries and the rest could not be reached, even with 25 on a page. An old rule from when SillyTavern's lorebook editor was a separate popup gave it the screen's height and hid everything below that; in SillyTavern 1.19 the editor sits inside the Lorebooks page. The page now scrolls through every entry, on a computer and on a phone.
- **Fixed: the Notes & tags tab grew.** On a character card, Notes & tags made the tab bar about 200px tall, because the tabs took the room the Description box takes on the other tabs.
- **Token Counter.** It opened as a screen-sized popup with plain labels. It is now a dialog as tall as what it holds (720px wide on a computer), with a real text box, the count in big numbers, the tokens as chips on a card and the IDs in a quiet monospace box.
- **Backgrounds.** Auto-select, New folder and Add background are 44px icons (with their names as tooltips); their text overflowed the buttons. On small thumbnails (zoomed out with −), the name steps aside for the hover tools instead of sitting under them.
- **Smaller things.** The delete skull in chat history no longer spins and glows while the mouse is over it; it turns the danger colour. Cancel in the message editor is a plain button next to Save instead of a red one. Pocket Tavern's own buttons show an accent ring when you move to them with the keyboard.
- **Reload after updates.** After SillyTavern updates Pocket Tavern, the page now reloads by itself, so the new version is running without a manual reload. It waits while the extension list or another dialog is open (Update all may still be updating other extensions), while a reply is being written, and while you edit a message or a prompt; unsent messages are kept. It starts with the update after this one, because the version that does the reloading has to be installed first. Switch it off under **More → Phone features → Reload after updates** (Features on a computer).
- **README and banner.** The README is shorter and grouped (phone, computer, chatting, characters, look, extras), with a "Where to find things" table. The banner now shows a laptop with the desktop layout next to a phone.
- `tests/phone.mjs` checks a long lorebook (it makes and deletes its own), the card's tabs, docked tool panels, the Token Counter's height, character picking, persona labels and side by side, the Backgrounds buttons and the desktop wording.

## 2.20.0

A fuller desktop layout, a full-screen prompt editor, and fixes from a Firefox user on a computer. On a phone, the prompt editor gets the same full-screen button and the same question before unsaved changes are lost; nothing else changes there.

- **Every page on the rail.** On a computer the rail on the left had Chat, Characters, Lorebooks, Presets and More, and the rest of SillyTavern (API, Personas, Formatting, Settings, Backgrounds, Extensions) was two clicks away inside More. They are now on the rail too, under a thin line, with More at the bottom. On a shorter window the rail's buttons get shorter and those six show only their icon (hover for the name); on a laptop with about 620px of browser window, More still fits without scrolling. More no longer repeats them. Clicking Settings again while a section is open goes back to the list of sections.
- **Pages can be made wider.** Drag the right edge of the open page (a line shows on hover) to make it wider, from 360px up to whatever still leaves the chat 480px. The width is remembered in this browser. Double-click the edge to reset it; with the keyboard, focus the edge and use the arrow keys. Lorebook entries and the prompt editor follow the same width.
- **Full-screen prompt editor.** A new button next to Save gives the prompt text the whole editor: name, role and position step aside, and on a computer the editor takes everything right of the rail. Press it again, Escape or Back to leave full screen.
- **No more lost prompt edits.** Leaving the prompt editor with unsaved changes, by another tab, Back or Escape, now asks: **Save**, **Keep editing** or **Discard changes**. Without changes it just closes.
- **Fixed: the prompt editor stopped short of the bottom on a computer.** SillyTavern stops its panels 50px above the bottom of the screen to leave room for its message box. Pocket Tavern's editor is a full page and didn't undo that, so the prompt list showed through under Save. It also kept SillyTavern's 450px minimum, so it was wider than the page beside it. Both are fixed.
- **Fixed: the prompt editor stayed open over the next page.** Switching tabs while editing a prompt left the editor on top of Characters or Lorebooks, on a computer and on a phone. It now closes (or asks, see above). On a computer, Escape leaves it too.
- **Fixed: numbers hidden behind arrows in Firefox.** Firefox always shows its own up and down arrows in number boxes, and next to − and + they covered the number (a context size of 32768 read as "327"). The arrows are gone wherever − and + are, and the box has room for seven digits.
- **Fixed: a second Triggers box on a computer.** SillyTavern's own Triggers box showed under Pocket Tavern's trigger chips in the prompt editor.
- **The Extensions page is one column** in the page beside the chat, instead of two narrow ones.
- **Chat Completion Tabs.** This extension puts Parameters and Prompts on two tabs at the top of the Presets page. Its tabs now look like Pocket Tavern's (44px, the active one highlighted, no lift on hover) and stay solid when they stick to the top. Find a setting switches to the tab that holds what you picked.
- `tests/phone.mjs` checks the rail, the panel's edge, the editor's height, full screen, the unsaved-changes question and the number boxes, with a stand-in for Chat Completion Tabs.

## 2.19.2

Moonlit Echoes and ScenePulse, checked on a phone. Nothing changes unless you use them.

- **Moonlit Echoes' chat styles.** Moonlit adds five chat styles to SillyTavern: Echo, Whisper, Hush, Ripple and Tide (its Glimmer theme turns on Echo). Pocket Tavern's message cards stayed on top of them, so you got a huge picture inside your own messages and names cut off like "Sera…". When one of them is picked under **More → Settings → Look → Chat Style**, Pocket Tavern's cards now step aside and Moonlit draws the messages, as they already did for SillyTavern's own Bubbles and Document styles. Pick Flat to get Pocket Tavern's cards and looks back.
- **Fixed: the editor's Save and Cancel were hidden with Moonlit Echoes.** Moonlit fades the top and bottom edges of the chat. The full-screen editor lives inside the chat, so its buttons at the bottom faded away with it and the message box showed through. While you edit, the fade is off. In Moonlit's chat styles the editor also lost room to the space they keep for a big picture; it fills the page again.
- **The message box stays clear.** Moonlit shows the box at 60% until the mouse is over it or you type in it. A phone has no mouse, so it looked greyed out. It's fully visible now.
- **The top bar and ☰ keep their size.** Moonlit sets the top bar's height on phones, which made Pocket Tavern's bar shorter and left no room for a notch, and it shrank ☰ to about 15px. Both are back to their own size (☰ is 44px to tap). The tabs arrow also stays hidden on a computer and while the keyboard is up.
- **ScenePulse opens from the wand on a phone.** ScenePulse adds a button next to Send. That row has no room for another button, so Send got squeezed (to 35px wide on a common phone, 18px on a small one). It also adds a round floating button that sat right on top of Send. On a phone both are hidden, and ScenePulse is in the wand's **Tools** list. Its full-screen panel covers Pocket Tavern's tabs, and on a computer its side panel starts below the top bar so its own toolbar shows.
- `tests/phone.mjs` checks all of this with stand-ins for both extensions, so it runs without them installed.

## 2.19.1

A smoother keyboard, and a fix for character pictures in the chat.

- **The keyboard, smoother.** When the keyboard opened, the chat jumped up in one go while the message box slid up on its own a moment later, so a gap opened between the newest message and the box (and closing, the box slid over the messages). Now the chat and the box slide together as one piece, in the same quarter second, and the newest message stays right above the box the whole way. Tabs that were showing step aside at once instead of sliding down over the box, and they no longer move once when you tap the box and again when the keyboard arrives. With motion turned off (More → Themes, or your phone's reduce-motion setting), everything moves in one step.
- **Fixed: a crossed-out person instead of the character's picture.** Pocket Tavern can show an animated picture for a character, kept as a link in the character card. When that file no longer existed (deleted, or the card was made on someone else's SillyTavern and shared), the picture failed to load and SillyTavern replaced it with its "missing picture" icon on every message until the chat was reopened. Pocket Tavern now catches that and shows the character's normal picture; the same goes for the sharper copies it makes of small pictures. To use an animated picture again, pick it once more from the character's page.

## 2.19.0

Guided Generations and Input History, made for a phone. Everything here only happens when those extensions are installed; without them nothing changes.

- **Guided Generations as one guide button.** Its row of icons (a bookmark, a book with a counter, a person, fast-forward, a dog) took a whole line above the message box and said nothing about what each one does. With it installed, that row is folded into one guide button right next to Send, because a guided action is another way to send. The button shows how many persistent guides are active.
- **A menu that explains itself.** The guide button opens a sheet. On top is the instruction you typed (tap it to keep editing), or, with nothing typed, a line on how guided actions work. Then every action Guided Generations shows, by name with a line on what it does: **Steer the reply** (Guided response, Guided swipe, Guided continue) and **Your message** (write my message as "I", "you" or "they"). Below are **Persistent guides** (with how many are active), **Tools**, and a shortcut to its settings. Which actions appear is still decided by Guided Generations' own settings.
- **Hold to repeat.** Holding the guide button runs your last guided action again, for example another guided swipe, without opening the menu.
- **Its menus as sheets.** Persistent guides and Tools opened as small pop-up lists above their buttons, which ran off the top of the screen on a phone and had no descriptions. They now open as sheets with every item, its group and Guided Generations' own description.
- **Its popups fit the phone.** Stat Tracker, Fun prompts, Edit Intros, Edit Guides and Corrections open as a bottom sheet above Pocket Tavern's bars (a dialog on a computer), with a 44px close button and 44px controls. Edit Intros' choices that only showed on mouse hover are shown as chips. The back gesture and Escape close them.
- **Prefer its own row?** Turn off **Guided Generations button** under More → Phone features (it only shows when Guided Generations is installed). Its row comes back, and its two menus then open in the middle of the screen with 44px rows.
- **Input History's buttons in the text field.** Its ↑ ↓ and history buttons were pushed onto a line of their own under the message box (and got huge). They now sit at the end of the text field. While you type your own words only the history button shows; on an empty box, or after the arrows brought back an earlier message, the arrows show too. Its history list has readable text and 44px rows.
- **Quick replies on a phone held sideways** share one line that scrolls sideways, instead of stacking a row per set while the keyboard leaves little room.
- **Fixed: the docked text field's top edge was cut off.** SillyTavern clips the top 5px of the message box to draw a progress line for slash-command scripts on its top border. Pocket Tavern never shows that border, so the clip only cut off the docked field's rounded top edge (and, in the floating box, the top of your text when a long message scrolled inside it). The clip is gone.
- **The docked field shows clearly where your typing goes:** a full accent edge while it has focus.
- **Your typing follows the Chat text size.** With Large or Extra large text, what you type in the message box is bigger too (never smaller than 16px).
- **The tabs arrow steps aside while the keyboard is up,** since the tabs cannot show then; the tools get the room.
- **Fixed: the message editor in the Bubbles look.** Bubbles puts your messages on the right and the AI's on the left. Newer versions of Chrome and Safari apply that alignment to the full-screen editor too, so it shrank to the size of its text and sat at the bottom or top edge of the screen, which could look like the message you wanted to edit had vanished. The editor fills the page in every look again.
- **iPhone and iPad.** Android shrinks the page when the keyboard opens (SillyTavern asks it to); Safari does not: the keyboard covers the bottom and Safari pans the part you can see. With the keyboard up, Pocket Tavern now sizes the top bar, the chat, the message box, pages, lorebook entries and the message editor to the visible part of the screen, so they no longer slide out of view. SillyTavern's transform on the page (a fix for flicker in Chrome) is turned off on iPhone and iPad, so the bars are fixed to the screen, not the page.
- **Wider chat on an iPad held sideways.** In the desktop layout a touch screen gets a chat column of at least 720px instead of half the screen. **More → Themes → Chat width** (shown on wide screens) makes it wider or narrower right away; it is SillyTavern's own Chat width setting.
- **Folding, unfolding or turning the device** picks sizes that depend on the screen (like Automatic size) again.
- The message box's height is now measured outside the browser's size notifications, which Safari reported as a "ResizeObserver loop" warning.
- `tests/ios.mjs` checks iPhone and iPad sizes and fakes Safari's keyboard to check that the bars, chat and editor follow the visible part, in Chrome or (with `ENGINE=webkit`) in WebKit, Safari's engine. The main screens were also checked in WebKit as an iPhone. The phone test checks the editor in all three chat looks.
- `tests/compat.mjs` walks through every Guided Generations action, menu and popup, and Input History, in a SillyTavern that has them installed. The phone test checks the guide button, its sheet, hold to repeat and Input History's place with stand-ins, so it also runs on GitHub.

## 2.18.4

A fix for the message editor, and Compact for the start screen.

- **Fixed: the message you were editing slid off the screen.** Since 2.18.0 the tabs slide away in a chat. They were left just below the screen, which made the page taller than the screen. When the editor opened, the browser scrolled that extra space into view and dragged the whole layout up: the top bar disappeared and the message being edited moved partly or fully off the screen. The tabs are now taken out of the page once they have slid away, and if anything scrolls the page anyway, Pocket Tavern puts it back (not on iPhones, where Safari scrolls the page on purpose for the keyboard).
- **Compact start screen.** With the Compact size, SillyTavern's version sits on one line next to a smaller logo, the shortcut buttons (Docs, GitHub, Discord, Temporary Chat) are slim chips, the title is smaller, and recent chat cards are tighter with a one-line preview. Every button still has a 44px tap area.
- The README is rewritten for everything Pocket Tavern does now, with a FAQ for the questions people asked.
- The phone test opens the editor on the last message with the tabs tucked away and checks that the page never scrolls.

## 2.18.3

Quick replies and Guided Generations, checked with the real extension installed this time.

- **Slimmer quick reply buttons.** They were 44px pills with a border. They are now 32px chips with no border and less padding (even less in Compact), and each one still has a 44px tap area, because its row is 44px tall and the tap area fills it. On a 360px phone, seven short buttons now fit on one line.
- **Nothing slides off the screen.** Quick replies used to scroll sideways in one line, so the last ones were hidden past the edge. They now wrap onto another line when they don't fit.
- **Guided Generations with quick replies inside its row.** Guided Generations can take the quick reply bar into the middle of its own button row. There they squeezed between its buttons and pushed the ones on the right off the screen. Its own buttons now stay on one line (menus at the start, actions at the end), and the quick replies get the full line under them, as in SillyTavern without Pocket Tavern.

## 2.18.2

A compatibility patch for extensions and themes that change the message box.

- **Fixed: the text squeezed into a narrow strip.** Guided Generations adds a row of buttons inside the message box, and some themes stop the box from wrapping onto a new line. Together they put the buttons and the text side by side, leaving the text a narrow strip next to them. Pocket Tavern now pins its message box layout (wrapping, the text row and the tool row), so the text always gets its own full-width row, whatever other CSS says. Anything an extension puts straight into the box gets a row of its own too.
- **Guided Generations' buttons** look and tap like Pocket Tavern's own tools: 44px, no borders, muted icons, and the row scrolls sideways if it has more buttons than fit.
- The phone test adds a Guided Generations-style row and a theme that rearranges the box, and checks that the text keeps its own row.

## 2.18.1

The **Docked** message box, redone. In 2.18.0 it was the floating box flattened: the field on top, every tool and Send in a row under it, pressed against the bottom edge, and Send far from the text.

- **One row at the bottom, like a messaging app:** your persona's picture, the text field, and Send right beside it. The field and Send are where your thumb is, and Send stays level with the bottom of the field as your message grows.
- **The other tools in a row above:** the tabs arrow, ☰, the wand, anything extensions add, and the context ring.
- The bar has 8px of room above the bottom edge, a clear line between it and the chat, and the same surface as the tab bar, so with the tabs out they read as one bottom bar.
- A phone held sideways keeps a single row. The desktop layout uses the same docked bar in the chat column.
- The phone test checks that persona, field and Send share the bottom row and that Send is clear of the edge.

## 2.18.0

Fixes and changes from the first round of feedback on Reddit.

- **Fixed: the Characters page hid its page buttons.** With more characters than fit on one page (50 by default), there was no way to see the rest. SillyTavern shows no page numbers there, only ‹ ›, and Pocket Tavern counted the numbers, found none and hid the buttons. The buttons now show whenever there is more than one page, and they are 44px to tap. On a narrow phone the list keeps ‹ › and drops « ». Page buttons on the Personas and lorebook pages are 44px too.
- **The tabs tuck away in a chat.** The bottom tabs sat right under the message box, so it was easy to hit them when you meant to start typing. In a chat they now slide away and the chat gets the room. An arrow at the start of the message box's tool row brings them back, and they tuck away again when you start typing, scroll the chat, or tap Chat. Pages, the start screen and the desktop layout always show the tabs. Switch it off with **Hide tabs in a chat** under More → Phone features.
- **Size: Automatic, Comfortable or Compact** (More → Themes, and in Pocket Tavern's settings). Compact has a slimmer top bar and tabs, smaller pictures and names in the message header, less space around and inside each message card, and a slimmer message box. Every button still has a 44px tap area. Automatic picks Compact on phones narrower than 380px (most 360px Androids and foldable cover screens) and Comfortable on the rest.
- **Message box: Floating or Docked.** Floating is the box you know. Docked sits flat along the bottom edge, full width, like a messaging app, with your text in its own field. Your persona button is in both.
- **Automatic now means phones and computers.** Pocket Tavern switches on by itself on any device: phones get the phone layout, and screens at least 960 × 560px get the desktop layout. The first time it turns on by itself on a computer or tablet, a short note says so and offers **Use it on phones only**. "Use it on this device" now offers **Automatic: phones and computers**, **Phones only** and **Off on this device**. If you had picked Always on, that is Automatic now and nothing changes for you.
- **Tablets and unfolded foldables:** messages and the message box are a centred column up to 720px wide, so lines stay easy to read instead of running across the whole screen.
- Fixed: SillyTavern capped the chat's height for its own message box, which left a gap under the chat when the tabs were hidden.
- The phone test checks the page buttons, the tucked tabs, Compact with Docked, and that the desktop layout turns on by itself.

## 2.17.0

A desktop layout, so Pocket Tavern works on a computer too. Phones are unchanged.

- **How to get it:** on a computer, open **More → Pocket Tavern settings** (or Extensions → Pocket Tavern) and set "Use it on this device" to **Always on**. Pocket Tavern still stays off on computers unless you choose that. Any screen at least 960px wide and 560px tall gets the desktop layout, including a tablet held sideways; a phone held sideways keeps the phone layout.
- **Tabs as a rail.** Chat, Characters, Lorebooks, Presets and More sit in a slim rail on the left, with the same sliding highlight as on the phone.
- **Pages beside the chat.** A page opens as a panel next to the rail, not over the whole screen, and the chat moves over to make room. The panel stays open while you type and click in the chat (SillyTavern normally closes it), so you can change a preset or a setting and keep chatting. Back, tapping the tab again or **Escape** closes it, and Escape steps back out of a Settings section first. SillyTavern's pages that use two or three columns on a computer are one column in the panel.
- **The chat is a centred column** that follows SillyTavern's own **Chat width** setting (Settings → Look), at least 560px wide and never wider than the space beside the panel.
- **Menus and popups are dialogs** in the middle of the screen: More, Themes, Chat options, Tools, Quick switch, SillyTavern's popups and the chat history. The message editor fills the chat column; lorebook entries and the prompt editor fill the panel.
- **Hover.** Rows, tiles, tabs and buttons light up under the mouse.
- Toasts and the "server not answering" banner sit at the top right.
- The phone test now also checks the desktop layout.

## 2.16.0

A redesign of the settings and menus, so they feel like a phone app.

- **Settings in sections.** SillyTavern's Settings page was one long list of about a hundred options. It now opens on a short list, like a phone's own Settings app: **Look**, **Display**, **Chat**, **Characters**, **Sounds and more**, **Custom CSS** and **STscript**, each with a line on what is inside, plus **Pocket Tavern** for the phone layout. A section shows only its own options, the top bar shows its name, and back returns to the list. **Search settings** finds any option and opens the section it is in. Language, account and version sit under the list. Anything a newer SillyTavern or another extension adds lands in **Sounds and more**, so nothing gets lost.
- **Explanations under each setting.** SillyTavern explains most options in tooltips, which a phone never shows. Pocket Tavern shows that text as a line under the option, on Settings, Presets, API, Formatting and Extensions. Long ones show two lines; tap to read the rest (the tap does not flip the switch).
- **Switches on the right.** Every on/off option is a row: the name and its explanation on the left, the switch on the right, with a thin line between rows. "Avatars: Circle" style options are rows too, with the choice on the right, and sliders show their name and number on one line with the slider under them. Switches that are off now have a grey knob, so they are easy to see on light themes; switches that are on use the theme's accent.
- **Chat options (☰) as a sheet.** The menu is grouped into **Reply** (Regenerate, Continue, Impersonate), **This chat** (Author's Note, CFG, token probabilities, checkpoints, convert to group, and Delete messages last, in red) and **Chats** (start new, manage chat files, close). Each item has a line on what it does. Items other extensions add appear under **From extensions**. Like every sheet, it closes with a drag down or back.
- **Tools (the wand) as a sheet,** each tool with a line on what it does. **Generate Image** asks what to draw in a sheet of its own (the character, their face, you, the whole story, the last message, a background).
- **Extensions page:** a line under each built-in extension's name says what it does.
- The phone test checks the new Settings sections, the explanations, ☰ and the wand.

## 2.15.3

A test round before sharing the project: the phone test, a screen-by-screen check at three sizes and with the keyboard up, a slow-phone speed test, the light theme and Arabic (right to left).

- **Fixed: Search this chat from a page.** Opened from More while a page such as Extensions was showing, the search bar searched the chat behind that page. It now closes the page first, so you see the matches. Start a new chat does the same.
- **44px to tap everywhere.** SillyTavern's buttons were 42px tall in Pocket Tavern, and a few were smaller: your persona button in the message box, Close on sheets, and the buttons on the start screen (the Recent chats header, Docs/GitHub/Discord, pin/rename/delete on a recent chat). All are at least 44px now.

## 2.15.2

- **Fixed: squeezed message box while typing.** With the keyboard up, a portrait phone's view is wider than it is tall, so the sideways layout switched on: the message box went to one row and squeezed the text into a narrow column (and the bars got slimmer while typing). The sideways layout now also needs a clearly wide screen (3:2), which only a real sideways phone has.
- **Smooth hold-and-drag on sheets.** A slow drag stuttered because the background's dimming was restyled on every frame and the touch listener held up the browser's scrolling. The sheet now moves on its own layer with nothing else changing, the listeners never block scrolling, and Android's stretch effect is off inside sheets so pulling down at the top drags the sheet.
- **The keyboard, smoother.** The tab bar steps aside in the same frame the screen shrinks (one change instead of two jumps), the message box glides from where it was to its new place above the keyboard, and if you were at the newest message the chat stays there.
- **No scrollbars**, anywhere Pocket Tavern is on; everything still scrolls by touch.

## 2.15.1

- **Fixed: a tap on a reply went to the previous version.** 2.15.0 gave the swipe arrows a bigger invisible tap area, but the back arrow wasn't positioned, so that area stretched over the whole message. A tap anywhere on a reply with several versions pressed "back". The tap area now stays around the arrow (48×44px), and SillyTavern's old offsets for the arrow no longer shift it. The phone test checks this now.
- **Fixed: opening a chat could land mid-way.** SillyTavern scrolls to the newest message once, right after drawing the chat; then the messages settle (Faster long chats measures their real heights, long ones fold) and the chat ended up thousands of pixels above the newest message. For a moment after a chat opens, Pocket Tavern now keeps it at the newest message, until you scroll yourself. It respects SillyTavern's own "scroll chat to bottom" setting.
- **Smooth sheet dragging.** Sheets move once per frame on their own layer while you drag them, can be pulled down from their content (when it is scrolled to the top) as well as the top strip, the dimmed background lightens as you pull, and a quick flick closes them even when short. A drag that starts on a row doesn't also press it.
- **A soft shadow under the message box**, so it sits clearly above the chat. It is the one shadow in Pocket Tavern (DESIGN.md notes the exception).
- The phone test no longer leaves test versions in the test chat.

## 2.15.0

Design round, following the new [DESIGN.md](DESIGN.md) guide (written from an audit of the screenshots and a contrast check of every theme).

- **Accent only where it means something:** Send and Save, the active tab, current selections, toggles and sliders, the context ring. Row and tile icons, chips, lorebook keyword chips, the A–Z strip, the ⚡ button, rings around pictures, recent-chat badges and the persona card are neutral now. **Close** is plain text instead of an outlined button.
- **Themes with their own character.** Most themes were one recipe in another colour (a tinted dark background, two glows, a stock bright accent). Now each differs in structure: flat or one glow at most, different surface lightness, and accents tuned for the theme. **Paper** is fountain-pen blue on grey-white paper (it was cream and terracotta), **AMOLED** uses candle gold (it was acid teal), **Ember** glows from below like a hearth, **Ocean** is a lighter sea with light from above, and Forest, Sakura, Mocha, Lavender and Nord are flat. Midnight's buttons now pass the contrast check. All twelve themes pass: text 4.5:1, text on accent 4.5:1, accent 3:1. Theme names are unchanged, so your choice is kept.
- **Character card:** Delete is last and quiet (a red icon and label; the fill belongs to the confirm). Lore and Chat lore look like the other tiles, with a small dot when a lorebook is linked, instead of SillyTavern's green.
- **No generated-design tells:** no all-caps letter-spaced labels (Pinned, Recent, chat-history dates, badges), no middle-dot lists, no sparkle icon (the thinking box uses a lightbulb, Model a flask, Phone features a phone), and no drop shadows (things floating over the chat get a thin outline).
- **One scale:** corners use 12px, 16px or fully round; text uses 12, 14, 16 and 20px. The tiny 9–11px text is gone.
- **Easier to tap:** preset − and +, the swipe arrows, the message box tools, the context ring and the message buttons all have at least a 44px tap area. The ⋯ and ✎ on messages are easier to see.
- **Small things:** the message box border is neutral until you type; a reply with one version shows only the ⟳ button (no "1/1"); the context ring shows "46%"; the Presets hint lines up with the page; labelled checkboxes on settings pages are pill toggles; the More search says "Search everything"; More tiles only keep subtitles that add something.

## 2.14.3

Polish round: every screen was walked through on a normal phone, a small phone (360×640), sideways and with the keyboard up, checking for errors and anything spilling off the screen (`tests/audit.mjs` does this and saves a picture of each screen).

- **Sideways:** the message box goes back to one row (persona and tools, the text, the ring and Send), so a short sideways screen keeps room for the chat.
- **Start screen:** the round jump-to-latest button showed there and covered the buttons of an open Recent chats card. It now only shows in a chat.
- **Support:** Pocket Tavern has a [Ko-fi page](https://ko-fi.com/brabro). The README has a Support section and GitHub shows a Sponsor button.
- The phone test always puts the test persona back as it was, even when a step fails.

## 2.14.2

- **No keyboard when an edit opens.** Tapping ✎ (or Edit in the message menu, editing a message's thinking, opening a lorebook entry or a persona) made SillyTavern focus the text box, which popped up the keyboard. A text box in an edit area that takes focus because you tapped something else now stays closed; tap the text itself to type. SillyTavern's copy fallback still works.
- **A smoother keyboard.** The sheets' keyboard-height value was written on the page root on every frame while the keyboard slid in, which restyled the whole page each frame; it now goes on the open sheet only, once per frame, and nothing happens when no sheet is open. The tab bar steps aside the moment you tap a text box instead of jumping away halfway through the keyboard's slide, and screen-size changes are handled at most once per frame.
- **Smoother dropdowns.** Recent chats no longer grow open frame by frame (which re-laid out the whole list on every frame). A card now opens in one step while the cards below glide into place and the content fades in, using movement only, so it stays smooth on phones. Light animations make it quicker, Off turns it off.

## 2.14.1

- **No surprise keyboard.** SillyTavern focused the message box when a chat opened, which popped up the keyboard. For a moment after a chat opens (from Recent chats, the character list, chat history or search), the box now only takes focus when you tap it yourself.
- **Recent chats start at the top.** SillyTavern scrolled the start screen to its end after drawing it (and again after its welcome message), so the home button left you at the bottom. It now starts at the top, unless you already began scrolling.
- **The persona sheet stays open after switching.** Picking another persona switches right away and the sheet redraws with the new one on top, so you can switch again or edit it without reopening.

## 2.14.0

- **Recent chats as dropdowns.** Each character's card is now closed by default and shows the picture (with a badge for how many chats), the name, the date and the last thing said, in two lines. Tap the card for the latest chat; tap the arrow on the right to drop the list down smoothly. Inside are three quick actions, **New chat**, **All chats** (SillyTavern's chat list for that character) and **Character** (the character card), and then every recent chat with them on the thread line, each with pin, rename and delete. Open cards stay open while the app is open. Searching opens the cards that have a match.
- **The message box floats for real.** It now sits over the chat instead of below it, so messages scroll on behind and around it, with a soft fade near the bottom. The chat keeps room at its end for the last message, and stays at the newest message when the box grows while you type.
- **New swipe arrows.** Fixed: on some phones the back arrow sat higher than the counter and the next arrow (SillyTavern showed it as a plain block, so its icon stuck to the top). The arrows and the counter are now one pill, ‹ 1/3 ›, with round centered buttons. On the last version the next arrow turns into an accent-colored "new version" icon, because tapping it there writes a new reply.

## 2.13.0

- **Messages, redesigned for phones.** Each message is now a grid instead of SillyTavern's two columns. The text runs across the whole card instead of starting right of the picture. The header holds the picture (a bit smaller), the name with the date under it, and the ⋯ and ✎ buttons. The footer holds the message number, time and token count (when SillyTavern shows them) on the left and the swipe arrows with a small counter pill on the right. Messages that can't be swiped no longer keep an empty row for the hidden arrows. Cards sit closer to the screen edges. Works with Cards, Bubbles and Flat. The full-screen editor keeps SillyTavern's own layout while you edit.
- **The model's thinking** folds into a rounded box with a ✦ and "Thought for…". Tap to open it; the thoughts show in smaller, muted text with their own scroll, and the title breathes while the model is still thinking.
- **Recent chats grouped by character.** The start screen shows one card per character (or group chat): the picture, the name, how many chats and when you last chatted. Tap it to open the latest chat. Under it are that character's chats, newest first, joined by a thin thread line, each with its name, date, last line and the pin, rename and delete buttons; swiping a chat still pins or deletes it. After two chats, "Show N more" opens the rest. Pinned chats stay in their own section on top, and search goes through all chats and character names. SillyTavern's own rows are moved into the groups, so everything they do keeps working.
- **Edit your persona quickly.** Tapping your persona in the message box opens a "Your persona" sheet: your current persona as a card with an **Edit** button, the other personas to switch to, and a link to all persona settings. **Edit** opens a small editor for the name and description, with a live token count, and saves the same way SillyTavern's Personas page does.
- Fixed: searching recent chats could match chats SillyTavern had folded away and still leave them invisible.

## 2.12.0

- **A new message box.** One floating rounded box: the text gets the whole width on top, and the tools sit in a row along the bottom (your persona, SillyTavern's ☰ and ✨, any extension buttons, the context ring and Send). The square strip behind it is gone, and the typed-text hint starts on the left like your text.
- **Persona in the message box.** Your persona shows as a round picture with your name; tap it to switch persona. It follows persona changes, renames and new pictures. Holding the character's picture in the top bar no longer switches persona.
- **Context ring and Context page.** The thin line under the top bar is now a ring next to Send, with the percentage inside. It turns orange above 85% and red when full, and is dotted before the first reply. It fills as soon as a chat with replies opens. Tap it for the Context page:
  - how full the context is, in tokens and as a big ring;
  - what filled it, as one colored bar and a row per part: main prompt and instructions, character/persona/scenario (with description, personality, scenario and persona counts), example messages, lorebooks, chat history (with the number of messages), author's note, and the free space;
  - a plain-words note: how much room is left, or that the oldest messages are being left out;
  - the model, preset, connection, tokenizer, context size and the room kept for the reply;
  - **Show the full prompt** (SillyTavern's own prompt view) and **Change context size**.
  The numbers come from SillyTavern's record of the last reply, the same as its Prompt popup. Quick switch's "Context used" row opens the page too.
- **Reply buttons removed.** Regenerate, Continue and Another version above the message box are gone (and their switch in Phone features). Dragging the last reply sideways still swipes, and SillyTavern's ☰ menu still has Regenerate and Continue.
- The screenshot script gives the last test reply a sample prompt record so the ring and the Context page can be shown; the README has a new Context picture.

## 2.11.1

- **Smooth scrolling up in long chats.** With Faster long chats on, messages off screen are skipped and should keep their height. But the chat is a flex column, and the skipped messages shrank to almost nothing (24 px instead of, say, 725 px). Scrolling up, each one popped open to its real height and the browser had to move the chat to make up for it, dozens of times per scroll. That was the stutter and the back-and-forth. Messages no longer shrink, and right after a chat opens (or translates, folds or changes width) every message is drawn once for one frame, so the browser knows each real height. Measured: 48 height changes per scroll before, 0 now.
- **The Characters page opens on the list.** With a chat open, the page first slid in showing that character's card, then switched to the list, which SillyTavern rebuilt, and then the cards faded in one by one. Now it switches to the list before the page slides in, doesn't ask SillyTavern to rebuild a list that is already showing, and the cards no longer fade in one after another.
- **Sharp pictures without the flash.** When SillyTavern rebuilds a list, every spot that already had a sharp picture gets it back before the page is drawn. New sharp pictures made close together go in together.
- **Sheets slide up from the bottom.** The More menu and the other sheets now slide all the way up from the bottom edge (and back down when closed) instead of fading in 40 px lower. Opening focused the search box while the sheet was still below the screen, and the browser scrolled the sheet to it, so it came in from the top; that can't happen anymore. The tiles inside no longer fade in one by one.

## 2.11.0

Performance round. Measured on a phone-speed CPU (4× slower than a computer) in a 150-message chat, with `tests/perf.mjs`. Times are how long the screen was frozen:

| | Before | Now | Plain SillyTavern |
| --- | ---: | ---: | ---: |
| Typing a message | 646 ms | 0 ms | 0 ms |
| A reply streaming in | 290 ms | 32 ms | 23 ms |
| Scrolling the chat | 66 ms | 0 ms | 0 ms |
| Opening pages | 1416 ms | 182 ms | 446 ms |
| Opening More and Themes | 373 ms | 136 ms | – |
| Scrolling the character list | 1936 ms | 383 ms | 679 ms |

- **Sharp pictures no longer measure every picture.** After any scroll anywhere (even the message box scrolling while you type), every avatar on the page was measured, which woke up all the off-screen messages in a long chat. Now only the few pictures already known to be near the screen are checked, and scrolling inside text boxes is ignored.
- **New pictures go in together**, once per frame, instead of one by one, so the page restyles once.
- **The title slide in the top bar** no longer forces the whole page to lay out before it starts.
- **Sheets open lighter.** The keyboard-height helper used to add and remove page-wide values for every sheet, restyling the whole page twice; it now stays put and only writes when the number really changes.
- **The A–Z strip** is only rebuilt when the letters change, not every time SillyTavern redraws the list.
- **No live blur behind the bars.** The top bar, the tabs and the message box blurred the chat behind them on every scroll frame, the heaviest effect for a phone's graphics chip. They were already 88–92% solid; now they are 96–97% solid without blur and look almost the same.
- **The status bar color** is read after the first frame instead of in the middle of starting up.

## 2.10.1

- **− and + for every slider**: they only showed for Chat Completion presets. Text Completion, KoboldAI and NovelAI sliders keep their number in a different box, which now gets the buttons too.
- **Filter buttons in theme colors**: SillyTavern colors the Favorites, Groups, Folders and Tags buttons above the character list with fixed see-through colors and dims them. That was muddy and hard to see in the light themes. They now use the theme's colors: plain when off, the accent color when on and red when excluded.
- **The name fits in the top bar**: with six buttons in a chat, a name like "Seraphina" was cut to "Seraphi…" on small phones. The buttons are a little slimmer on screens up to 400 px wide.
- **New screenshots and banner**: every README picture is retaken (now sharper), including new ones for the Bubbles look and lorebook entry cards. `tests/screenshots.mjs` retakes them in one go.

## 2.10.0

- **New name: Pocket Tavern.** Mobile UI is now called Pocket Tavern, and the GitHub repository moved to [brabro1/SillyTavern-PocketTavern](https://github.com/brabro1/SillyTavern-PocketTavern). The old link keeps working, updates keep coming, and all your settings stay as they are.
- A new logo and home-screen icon: a chat bubble tucked into a pocket.
- The README is shorter and clearer, says plainly that the project is in alpha, and there are issue forms for bugs and ideas.

## 2.9.0

- **One-tap translate**: tapping the translate button in the top bar now translates the chat straight away into the language you used last, and tapping it again shows the original. Tapping while it is translating stops it. Hold the button to open the language list. A small tag on the button (like AR or JA) shows the language one tap gives. The first time, with no language picked yet, a tap opens the list.
- SillyTavern's own **Translate Chat** in the ✨ menu translated one message at a time. While Mobile UI is on, it does the same one-tap translate as the top-bar button. Translate Input is left as it is.

## 2.8.1

- Lorebook entries: SillyTavern gives an entry's content block the same class as its header, so the card-header layout was applied to the content too. The text box was squeezed to a sliver and the checkboxes piled onto other fields. The card layout now only touches the real header. The opened entry's header is solid (it was see-through) and scrolls away instead of covering a third of the screen. Nested drawers such as Additional Matching Sources keep their own look. The four checkboxes sit in two columns under "Content (Tokens)". The Depth label hides together with its box when the position doesn't use depth.
- Picture viewer: with sharp pictures on, the chat avatar holds a small scaled copy, and the viewer opened that copy. It opens the original file again.

## 2.8.0

Chat:
- **Reply buttons**: Regenerate, Continue and Another version appear above the message box after a reply. They hide while you type, while a reply is being written, and when the last message is yours.
- **Drag to swipe**: drag the last reply sideways. It tilts with your finger and a hint says what letting go will do (another version to the left, the previous one to the right). A short drag springs back; scrolling up and down is not affected. SillyTavern's own swipe gesture is held back while this is on, so it never fires twice.
- **Search this chat** (More sheet): a search bar under the top bar finds text in every message, loading older messages when needed, with highlighted matches, a counter and older/newer arrows. Back closes it.
- **Context meter**: a thin line under the top bar shows how full the context was on the last reply (orange near the limit). Quick switch shows the exact token numbers.
- **Fold long messages**: older messages over about 2,500 characters fold with a fade and a Show more button.
- **New text pill**: while a reply streams in and you are scrolled up, the jump button says New text.
- **Chat look** (More → Themes): Cards (as before), Bubbles (your messages on the right) or Flat (no boxes).
- **Quick Replies** show as a single row of scrollable chips.

Lorebooks and presets:
- **Lorebook entry cards**: each entry is a card with its switch, title and keyword chips. Opening an entry gives it the whole page with its buttons in a sticky header; back closes it.
- **Triggers as chips** in the prompt editor, with a note when none are picked.
- **Slider steppers**: − and + buttons beside every slider number. The number box is wide enough for values like 1.00.
- **Bigger drag handles** for reordering prompts.

Fixes:
- SillyTavern's dry runs (used to count prompt tokens) no longer make Mobile UI think a reply is still being written.

## 2.7.1

- Animated pictures now come from SillyTavern's own picture picker: when the picked file is a GIF, an animated WebP or an animated PNG (detected from the file's bytes), the moving version is kept automatically, also for brand-new characters. Picking a still picture removes the animation. The separate Animated button is gone; card tools are back to two rows of four.

## 2.7.0

- Sharp pictures: SillyTavern's 96×144 thumbnails are replaced, for pictures on screen, by the original image scaled in the browser to the size the screen needs (200/400/640 px wide), three at a time, cached for the session. Applies to the character list and grid, favorites, character card, chat avatars, the top bar and personas. Switch: Sharp character pictures.
- Animated pictures: an Animated tool on the character card uploads a GIF/WebP/APNG to the user's files and stores its link in the character's extension data (the card PNG is not changed). Mobile UI shows it everywhere that character's picture appears, and the picture viewer opens it. Switch: Animated pictures.
- Card tools are now two even rows of five.

## 2.6.1

- Characters page decluttered: a single toolbar row (search, Sort sheet, Grid/List toggle, ＋ sheet with every SillyTavern and extension button by name plus Select several). The selected character's name and the list button are hidden on the list, favorites row hides when empty, filters are slim pills, and page controls move under the list and only appear with more than one page.
- Grid view: edge-to-edge 3:4 picture cards with the name on a gradient and a star for favorites (fixed SillyTavern's min-content card height collapsing rows). List view: borderless rows with round pictures.
- A–Z strip lines up exactly with the list.

## 2.6.0

- Characters list: search box always visible, tools and sort menu on one row, favorites strip with names, A–Z strip with a letter bubble (A–Z / Z–A order, 10+ entries), grid view as three picture cards per row. Fixed older grid rules that targeted the wrong element.
- Character card: 120px avatar with the name under it, the eight tools in a labeled 4×2 grid, and tabs for Description, First message, and Notes & tags (each text box gets the page height).
- Recent chats: search box (also finds chats folded under "show more"), Pinned and Recent headings, swipe right to pin/unpin and left to delete (SillyTavern still asks before deleting).
- Chat history: date headings (Today, Yesterday, This week, This month, then by month) that follow the search box.
- Search everything: characters, groups, recent chats (name and last message), lorebooks and settings in one sheet; from the 🔍 on the start screen or the search field at the top of More.
- New switches in Phone features: New character pages, Chat list helpers.

## 2.5.1

- Translate chat calls Google Translate directly from the browser and sends many messages per request (a small first batch so the screen updates at once, then 8,000-character batches, four at a time). A 60-message chat takes about a second; before, each message was a separate request through the SillyTavern server.
- Formatting survives translation: markdown bold/italics and line breaks are sent as tags Google keeps in place, code is not translated, HTML in messages is kept, and spaces around quotes and punctuation are tidied.
- "Translate new replies too" is handled by Mobile UI (new, edited and swiped messages, yours and the character's) using the same fast route. Other providers chosen in Chat Translation (DeepL and so on) still go through SillyTavern; if the direct route fails, it falls back to SillyTavern's route.

## 2.5.0

- Translate chat: a translate button in the chat's top bar (also under More) opens a language list with search and recent languages. The whole chat is translated with Google Translate through your SillyTavern server (no key needed), four messages at a time, newest first. Original text is kept; Show original brings it back. A switch translates new replies too.
- The Termux setup script fetches its icon from GitHub when run on its own.

## 2.4.1

- One-tap start on Android: `termux/setup.sh` adds a home-screen shortcut (Termux:Widget) that starts SillyTavern if needed and opens it, a Stop shortcut, and optional start when Termux opens or when the phone boots.

## 2.4.0

- Editing a message opens a full page: a big text box, the tools in one row, and Cancel and Save at the bottom. The back gesture saves your changes.
- Hold a message to open its menu (can be switched off in Phone features).
- A banner appears when SillyTavern stops answering, for example when Termux was closed, and goes away by itself when the server is back.
- Quick switch (⚡ in the top bar): change persona, connection profile, model or preset. Hold the avatar in the top bar to switch persona.
- Find a setting: the 🔍 on the Presets, API, Formatting, Settings and Extensions pages searches every option by name and jumps to it.
- Long chats scroll faster: messages far off screen are not drawn until needed.
- Install as an app (More → Install as an app) with its own home-screen icon.
- What's new appears once after each update, and any time from More.
- Mobile UI's own labels are translated into Spanish, Portuguese, Russian, Chinese, Japanese and Arabic (right-to-left), following SillyTavern's language.
- Automatic phone-mode tests run on GitHub for every change.

## 2.3.2

- The copy button in edit mode asks whether to copy the text or duplicate the message.

## 2.3.1

- Copy in the message menu works, also when SillyTavern is opened by a network address.

## 2.3.0

- Home button back to Recent chats.
- Full-screen picture viewer for chat avatars: pinch and double-tap zoom, rotate, open, save.
- Notifications as colored cards with icons; swipe one sideways to dismiss it.
- The stop button matches the send button.

## 2.2.0

- The prompt editor in Presets opens as a full page; the back arrow and back gesture close it.
- Send animation, redesigned Recent chats and Personas, and Phone features (message menu, jump to latest, drafts per chat, keep screen on, text size, vibration).
- Fixed message menus showing both buttons of a pair.

## 2.1.0

- 12 themes, a new icon set, and smooth animations with Light and Off options.

## 2.0.0

- App-style phone layout: top bar, bottom tabs, full-screen pages, bottom-sheet menus and popups, back gesture support.

## 1.0.0

- Phone-only touch layout with a searchable lorebook picker.
