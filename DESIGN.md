# Pocket Tavern: Design System

This is the design and UX specification for Pocket Tavern 4.0, on **Phone** and **Desktop**. When code and this document disagree, this document wins. To change a rule, change it here first, in the same change as the code.

---

## 1. Principles

**North star:** Pocket Tavern feels like a flagship messaging and reading app that happens to run on SillyTavern: one calm, coherent product, not a skin over another program.

1. **The story is the screen.** The conversation is the hero. Chrome is quiet: secondary-colour icons, a flat page set in order by room and type instead of boxes and outlines, no badges or status unless something needs the user.
2. **One way to do each thing.** Every place has exactly one home in the map. No "More" menus, no second route to the same screen (section 3).
3. **Quiet until it matters.** Connection, errors and progress appear only when the user must act or wait, and then clearly, with one action that fixes them.
4. **Visual first.** Pictures over lists (character grid, avatars in chat rows). Icons come with labels. Icon-only buttons are only for icons everyone knows: ✕, ‹, ⋯, search, send, `+`, edit.
5. **One app, two shapes.** Phone and desktop share the same map, words, tokens and components. They differ in placement and input: thumb and touch versus mouse, keyboard and room.
6. **Native feel.** Every press answers within 100ms. Motion is short and purposeful. Nothing jumps, and the keyboard never shoves the layout around.
7. **SillyTavern's data, Pocket Tavern's face.** Everything the user makes is stored and saved by SillyTavern. Pocket Tavern decides how it looks and how you reach it.

### Banned

- Neon or coloured gradients, glows, glowing borders. (A neutral dark scrim under text on photos is allowed.)
- `backdrop-filter` anywhere. It lags phone GPUs and breaks fixed layers (`AGENTS.md`, Known traps).
- Cards inside cards, and a card behind a group of settings or a list of rows: they sit on the page.
- The accent on anything that is not an action, a choice that is on, or focus (a chosen tab is neutral).
- A page change, a menu or a popup that moves in a way of its own (Motion has the only five movements).
- Emoji as UI icons. Use the monochrome icon set in `src/ui/icons.ts`.
- The words "Close" or "Done" as the control that dismisses something (use ✕).
- −/+ steppers on continuous values (temperature, token counts), unless the person turns them on (Settings → Pocket Tavern → "− and + beside sliders"); then they are one pill: [− | value | +].
- "More" catch-all menus, a sheet opened from another sheet, and two routes to the same screen.
- Permanent status text ("Connected").
- More than one primary button on a screen.
- Two shapes for the same role.
- Walls of always-visible help text.
- Bouncy, slow or theatrical motion, and animating layout properties.
- Hard-coded colours outside theme definitions.

---

## 2. Tokens

All tokens are `--pt-*` custom properties on `html.pt-on`. Nothing outside `src/themes/` and `styles/tokens.css` writes a raw colour, size or duration. `npm run check` fails when CSS leaves the scales.

### Colour roles

| Token | Pocket (dark) | Pocket Light | Role |
|---|---|---|---|
| `--pt-bg` | `#111215` | `#fbfbfc` | Opaque canvas: bars, pages, sheets, dialogs, message box |
| `--pt-surface` | `#1a1b1f` | `#f1f2f4` | Fields, tracks, tool cards, message cards |
| `--pt-surface-elevated` | `#26282e` | `#e6e8ec` | Hover, pressed, secondary buttons, the chosen segment, popovers |
| `--pt-line` | `rgba(255,255,255,.10)` | `rgba(22,24,29,.10)` | The theme's line colour. Always visible: the seams between regions side by side (rail, panel, page), tracks (context ring, progress bars, voice level), tables and rules in messages, dashed drop zones, separators between groups of controls. Also what Edges → Lines draws |
| `--pt-border` | transparent | transparent | Outlines of bars, cards, groups, fields and buttons: `--pt-line` only with Edges → Lines, else transparent (the 1px stays, so nothing moves) |
| `--pt-divider` | line 55% | line 55% | Separators between rows inside one surface |
| `--pt-text-primary` | `#f2f2f4` | `#17181c` | Prose, titles, labels |
| `--pt-text-secondary` | `#a5a7b0` | `#5b5f6a` | Metadata, help, inactive icons |
| `--pt-text-muted` | ≥ 3:1 | ≥ 3:1 | Placeholders, disabled |
| `--pt-accent` | `#8caaff` | `#2f59c4` | The one accent: primary action, selection, focus ring |
| `--pt-accent-soft` | accent 16% | accent 16% | A selected chip or card |
| `--pt-on-accent` | `#0b1433` | `#ffffff` | Text and icons on accent |
| `--pt-ok` / `--pt-info` / `--pt-warn` / `--pt-danger` | ≥ 4.5:1 | ≥ 4.5:1 | Status icons, notes, destructive actions |
| `--pt-on-danger` | ≥ 4.5:1 on danger | ≥ 4.5:1 on danger | Text on a filled danger button |
| `--pt-card-user` / `--pt-card-bot` | subtle neutral tints | subtle neutral tints | Your bubble, message cards (the only translucent surfaces over a chat background) |
| `--pt-backdrop` | `#111215` | `#fbfbfc` | Flat colour behind the chat |
| `--pt-scrim` | black 40% | black 24% | Behind sheets and dialogs |
| `--pt-photo-scrim` | black 80% | black 80% | The neutral fade under a name drawn on a picture (character cards, Favorites) |
| `--pt-shadow-card`, `--pt-shadow-raise`, `--pt-shadow-bar`, `--pt-highlight` | per theme | per theme | The elevation scale (Elevation, below) |
| `--pt-shadow-float` | per theme | per theme | Only on floating layers: popovers, dialogs, toasts, floating message box |

**Contrast:** body text, narration, dialogue, text on cards, on accent and on danger meet **4.5:1**. Secondary text, icons, borders of fields and the accent meet **3:1** on both `--pt-bg` and `--pt-surface`. `check.mjs` verifies every theme.

### Type

Font stack: `--pt-font-ui`, `-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif` unless Interface → Interface font says otherwise. **Every page uses it, SillyTavern's own screens and other extensions' included**; only code stays monospace. Messages → Reading font changes the **messages only**.

**Arabic letters** are always IBM Plex Sans Arabic (`assets/fonts/`, `styles/fonts.css`), first in every one of those stacks: what a device falls back to by itself drew them thin, uneven and apart. Four weights, downloaded only once an Arabic letter is on the screen. It has no slanted letters, as Arabic has none: `em` text keeps its colour and stands upright. **Letters that join are never spaced apart:** every `letter-spacing` is multiplied by `--pt-tracking`, which is 0 in Arabic.

| Role | Size / line height / weight | Used for |
|---|---|---|
| `caption` | 12 / 1.35 / 400–500 | Timestamps, counts, badges |
| `small` | 14 / 1.4 / 400 | Row subtitles, help text, group headers (600) |
| `body` | 15 / 1.45 / 400 | UI text, row titles, fields; buttons at 600 |
| `headline` | 16 / 1.3 / 600 | Header titles on pushed pages, sheet and dialog titles, card names |
| `place` | 28 phone, 24 desktop / 1.2 / 700 | The title of a place's first page (Chats, Characters, Lorebooks, AI, Settings) |
| `title` | 20 / 1.25 / 600 | The character name on its page |
| `display` | 24 / 1.2 / 700 | Empty states |
| `chat` | 15 phone, 16 desktop / 1.6 (Compact 1.5) | Messages, multiplied by Text size and SillyTavern's Font scale |

Paragraphs in messages are 0.75em apart (Compact 0.5em). Quotes and code blocks get 0.75em above and below. `em` sizes inside a message follow the chat text. Numbers that change in place (counts, values) use `font-variant-numeric: tabular-nums`.

### Spacing and layout

4px scale: `--pt-space-1` 4, `-2` 8, `-3` 12, `-4` 16, `-5` 20, `-6` 24, `-8` 32. Every padding, margin and gap is on the scale. The only exceptions are 1px hairline offsets and offsets computed to centre a smaller visual inside a 44px hit area (comment the formula).

| Constant | Phone | Desktop |
|---|---|---|
| Screen edge padding | 16 | 24 (panel 16) |
| Header height | 52 (Compact 48) + safe area | 52 |
| Tab bar | 56 + safe area | none: rail 72 wide |
| Panel width | none | 320–560, default 400. Editors widen it to 720. Dragged: from 360 to the full width |
| Chat column | full width | max 760, or SillyTavern's Chat width when narrower |
| Tool column | none | 280–360 |
| Row height | 52 (Compact 44) | 44 |

**Page edges.** `--pt-edge` is the space between a page's words and its sides, and every page uses it: Pocket Tavern's own, SillyTavern's, and the header over them, so title, fields and rows share one line. It is 16px on a phone and in the panel beside a chat. On desktop `--pt-edge` grows on what is wider than a panel, so the content is a centred column: `--pt-page-col`. A page whose edge was dragged all the way has 760px for words and 1520px for pictures and side-by-side pages (Characters, Backgrounds, Personas); its header belongs to the window: ‹ and the title at the start, the tools at the end. Chats as the main screen fills its room, up to 1520px. Content starts 8px under the header on every page.

### Radii: the shape rule

**Everything is a rounded rectangle, and the smaller it is, the smaller its corner.** Only icon buttons, avatars, switches and dots are round.

| Token | Value | Use |
|---|---|---|
| `--pt-radius-xs` | 9px | What sits inside a control or a line of text: a segment, a chip, the value of a number, a tag |
| `--pt-radius-sm` | 12px | Buttons, fields, pickers, the track of a segmented control, rows while they are pressed, notes |
| `--pt-radius` | 14px | Containers: message cards, your bubble, picture cards, sheets (top corners), dialogs, popovers, toasts |
| `--pt-radius-full` | 999px | Icon buttons, round avatars, switches, dots |

Settings → Interface → **Corners** sets all three (4–24px, then 85% and 65% of it); round things stay round. Marks smaller than a control (checkboxes, key caps, badges, highlights) keep a 4–6px radius.

### Elevation

**The page is flat** (the owner's choice of the "Quiet" look, 2026-12-20). Lists, groups, bars, cards and fields have no shadow, no outline and no light along their edge. What sets things apart, in this order: room, type, a hairline between rows (`--pt-divider`), then one quiet step of fill (`bg` → `surface` → `surface-elevated`). Shadows are never coloured and never glow.

- **Lists and settings sit on the page.** A group is its header, its rows and the hairlines between them. It never has a card behind it.
- **A step of fill** is for what you type in or press (fields, tracks, secondary buttons), for a tool card that holds one thing's controls (a preset, a connection profile, an open lorebook entry), and for message cards.
- **Only what floats has a shadow**, `--pt-shadow-float`: sheets, popovers, dialogs, toasts, the floating message box, floating windows.
- **Lines stay where they mean something**, in `--pt-line`, whatever Edges says: the seam between two regions side by side (the rail, the desktop panel and its drag edge), a track that shows an amount (the context ring, progress bars, the voice level), tables and rules inside messages, a dashed drop zone, the focus ring, an error, the open chat's accent edge. The desktop panel's drag edge always shows a grip, brighter on hover and accent while dragging.
- Settings → Interface → **Edges** (None, Lines) draws outlines (`--pt-border`) around groups, cards, fields and buttons for whoever prefers them.
- Settings → Interface → **Depth** (Flat, Soft, Deep): Flat takes the last shadow off buttons, Soft (default) is the page above, Deep lifts cards and bars with `--pt-shadow-card`, `--pt-shadow-raise` and `--pt-shadow-bar`. `--pt-shadow-float` never changes.

### Z-index bands

| Token | Value | Layer |
|---|---|---|
| `--pt-z-chat` | 30 | Floating controls inside the chat (Jump to latest) |
| `--pt-z-page` | 3000 | Pages, the desktop panel and tool column, the in-chat search bar |
| `--pt-z-editor` | 3300 | Full-screen editors and the swipe hint |
| `--pt-z-bars` | 4000 | Headers, tab bar, rail, status banners |
| `--pt-z-overlay` | 5000 | Sheets, dialogs, popovers. Native `<dialog>`s use the browser top layer |

Layers within a band use `calc(var(--pt-z-band) + n)` with `n < 300`. SillyTavern's own popups and toasts are never covered: toasts sit above sheets and dialogs.

### Motion

| Token | Value | Use |
|---|---|---|
| `--pt-dur-fast` | 150ms | Presses, hovers, fades, popovers |
| `--pt-dur` | 200ms | Sheets, menus, popups, going back |
| `--pt-dur-slow` | 240ms | Going deeper (the longest allowed) |
| `--pt-ease` | `cubic-bezier(0.2, 0, 0, 1)` | Everything, including JavaScript animations |

**There are five movements, and nothing in Pocket Tavern moves in any other way.** The same step always looks the same, on every page, SillyTavern's own screens included.

| Movement | When | How |
|---|---|---|
| **Fade** | Another place, another tab or section of the same page, a banner, a menu beside its button, a new message | Opacity, 160ms |
| **Deeper** | A page opened from this one | Comes in 32px from the end edge and fades in, 240ms |
| **Back** | The page you came from | Comes in 32px from the start edge and fades in, 200ms |
| **Beside** (desktop) | The panel beside the chat, or beside Chats, opens or closes | It slides out from under the rail while everything beside it (the chat with its message box, the header's columns, banners, Chats) moves its near edge with the panel's, together, 240ms. Closing it is the same the other way: the panel slides back under the rail with what was on it, SillyTavern's own pages too (their drawer is kept in sight, never moved). The far edge stays still, no gap or overlap shows between them, and no empty panel waits |
| **Rise** | What comes from the bottom of a phone: sheets, menus, SillyTavern's popups | Rises 48px and fades in, 200ms; sinks the same way when it closes |

- **Another app's movement never plays on top.** TauriTavern unrolls SillyTavern's pages from the top; while Pocket Tavern is on, only the five movements play there too (`styles/compat/tauritavern.css`).
- **Inside another app it is still Pocket Tavern.** In TauriTavern, Back, the colour behind the status bar, the switches and the large editor are Pocket Tavern's, and the app's own second set of page buttons is not drawn. Everything is the app's again when Pocket Tavern is off.
- **A lorebook entry and a prompt are pages too:** they open with Deeper and close with Back, filled in and with the right name in the header from the first frame. The page itself is solid at once and only what is on it slides, so the list never shows through. SillyTavern's own unrolling is ended before it is seen.
- **Turning a page of a list** (characters, personas, lorebook entries, a group's members) is Deeper towards the next page and Back towards the one before, for the rows in sight only. What stands above the list (Favorites, its titles) stays.
- Pages are moved in one place, `src/shell/moves.ts`; the rest is in `styles/shell/motion.css`. A component never brings its own keyframes for coming or going. SillyTavern's buttons animate every change (`transition: all`), so where Pocket Tavern lays them out anew (the message editor) that is switched off: they are in place from the first frame.
- Only `transform` and `opacity` animate, with one exception: what stands beside a panel animates its own room (`--pt-room-left` and `--pt-room-width`, registered and not inherited), so its text and message box keep their places in it at every moment. What moves is already in its place: nothing waits for a movement, and cutting one short leaves everything where it belongs.
- Pressing scales to 0.97 (a round icon to 0.95). Content does not arrive one piece at a time.
- A jumped-to message or setting gets a still outline for a moment.
- Looping indicators (a reply being written, Stop's ring) and a bar theme's slow twinkle (opacity only; see Bar themes) are the only animations longer than 240ms.
- **Animations → Light** keeps the fades and drops the slides (Beside too). **Off**, and the system's Reduce motion, stop all of it; loops, including on `::before`/`::after`, play once.

### Themes

Built-in themes include **Pocket** (default), **Pocket Light**, **Obsidian Gold**, **Velvet**, **Sepia Book**, **AMOLED**, **Midnight**, **Mocha**, **Ocean**, **Forest**, **Sakura**, **Ember**, **Nord**, **Abyss**, **Paper**, **Cloud** and **Lavender**.

Each one fills every colour role above, is flat (no gradients, no glows), and passes the contrast rules. A saved theme that no longer exists falls back to Pocket.

**Your themes** (Settings → Appearance): people make their own themes, which sit with the others.
- **Make one** from the theme in use, from any built-in theme, or **from one colour** (pick an accent and Dark or Light: every role is made from it, contrast-checked).
- **The theme editor** (`pt-theme-edit`) edits the theme in use, live: its name, Dark or Light, and each colour role as a row with a swatch and its hex value (Background, Cards and fields, Raised, Text, Secondary text, Dialogue, Accent, Chat backdrop), your messages and the character's messages as a colour and a strength. Each text colour shows its contrast on the background, and a warning when it is under 4.5:1 (3:1 for the accent). Text on the accent is picked by contrast.
- **For code:** the whole theme as JSON (edit and apply), and **This theme's CSS**, which travels with the theme and applies only while it is on.
- **Share:** a theme is exported as a `.json` file or copied as text, and imported from either. Imports are checked: unknown keys are dropped, colours must parse, and names are text.

- **Custom accent swatches & adaptive character accent:** Users can override any theme's accent with a curated swatch (Cobalt, Iris, Rose, Amber, Gold, Emerald, Teal, Crimson) or enable **Match character colour** to tint the chat header aura and accent from the active character's portrait. Overrides are automatically contrast-checked against `bg`, `raised`, and `onAccent`.
- **SillyTavern UI themes** are offered in the same picker, converted into these roles, with contrast enforced. A converted theme keeps its own User and AI message colours, even when they are equal. They are only darkened or lightened until text passes (issue #5). Themes without message tints get Pocket's faint cards.
- **A Pocket Tavern theme draws the messages.** When one is chosen, SillyTavern's Chat Style goes to Flat once and the old style is remembered. Choosing a SillyTavern theme or turning Pocket Tavern off restores it.
- **Chat backgrounds** (`html.pt-glass`): bars (which may carry a bar theme's picture), pages, sheets, dialogs and the message box stay **opaque**. Only message cards become translucent, so the picture shows through and between them, with an optional **Background dim** slider (0–80%) over `#bg1`/`#bg_custom`. Card text is checked over mid-grey and over a bright picture, and lifted until it passes. SillyTavern's own blur is switched off while Pocket Tavern is on.
  - **On the main screen** (the owner, 2026-12-24): while no chat is open the picture is behind Chats too, in the same place and fitted the same way, a quarter of the page's colour and the dim over it. Its lists are sheets of the page's colour at 80%, so small words read on any picture; the header line stays solid. On a phone the search field floats on the picture as a solid field as wide as the sheets, with no strip behind it, and stands right under the top bar while the lists scroll. Chats as a panel beside a chat and every other page stay solid. **Show on the main screen** turns it off.

### Bar themes

Settings → Appearance → **Bar themes** (`pt-bars`, the owner, 2026-12-24): a picture or colours for the bars around the app, as Firefox's themes do for a browser. They are apart from the colour theme and go over any of them. None is on by default.
- **Where.** The menu (the tabs on a phone, the rail on a computer) and the top bar (every column of it, and the title's line of Chats). Pages, cards, sheets and the message box never change: the picture frames what people read. Two switches turn each place off. The picture first cover and Scene view keep their own header.
- **One picture.** Pictures sit in the window's own coordinates: each bar shows the part behind it, so the picture runs from the rail into the header and across a panel's edge without a break.
- **What one is:** a bar colour, text, icons and highlight colours, up to six pictures (each fills the window, repeats, or lies once at a side), an optional colour run, and the bar's colour over the picture as a strength.
- **Words always read.** A theme that comes in from anywhere gets the bar's colour over its picture until text and icons reach 4.5:1 on the picture's brightest and darkest parts and the highlight 3:1; if that would hide the picture, the text turns white or black. Words and icons also stand on a soft halo of the bar's colour, and a picture lying once in the left corner is kept faint under the rail's names. In the editor people decide, and the ratio is shown.
- **Ready made:** fourteen drawn by Pocket Tavern (`src/themes/bar-art.ts`), small shapes, no photos. A new one passes the contrast check and has no seam.
- **Find themes** (`pt-bars-find`): Firefox's themes on Mozilla's site, by shelf or by words, with Mozilla's own preview. Nothing is asked before the page opens, and it says what goes where. One tap downloads a theme, saves its pictures in SillyTavern and puts it on. The maker's name and licence stay with it. None is shipped with Pocket Tavern.
- **Open a file:** a Firefox theme (`.xpi`), a picture, or a bar theme exported from here. Pictures only ever load from the person's own SillyTavern or from inside the theme.
- **The editor** (`pt-bars-edit`): the one in use, live: name, picture, how it lies (Fill, Repeat, Once), side, size, up and down, colour over the picture, and the four colours. A theme of several pictures keeps each in its place. ⋯ has Duplicate, Export as a file and Delete, which also deletes its pictures when no other theme shows them.
- **Movement.** Moving pictures move and ready-made ones twinkle. **Moving pictures** off, Animations off and the system's Reduce motion each show a still.

### One look

Every page reads as Pocket Tavern and follows the theme and the settings: Pocket Tavern's pages, SillyTavern's own screens and popups, and other extensions' settings. That means:
- every colour comes from the theme's roles, so another theme changes every page completely;
- every word outside a message is in the interface font, every corner follows Corners, every shadow follows Depth;
- every control is the one from section 5: one switch, one slider, one tab control, one field, one button shape;
- every change of page uses the movements above;
- nothing runs off the side of its page.

`tests/e2e/unified.mjs` proves it: it puts on a theme with loud colours, a serif interface font and other corners, walks through every page on both layouts, and fails on any colour, font, corner or animation that does not follow, and on anything that sticks out sideways. A new page is added to its walk.

### Styles

Settings → Appearance → **Style** picks between two versions of the same app. They share every component, space, word and movement; only the pictures change.
- **Quiet** (default): everything above.
- **Picture first** (`html[data-pt-style="pictures"]`, `styles/views/picture-first.css`): the characters' pictures lead.
  - **Chats**, while no chat is open, starts with the last chat as one large picture (`src/ui/hero-card.ts`): the name, the last line and **Continue**. The whole card is the button. On the wide main screen the picture stands at the card's end and fades into it, so the whole face shows, with the words at the start. Most chatted shows portraits instead of round pictures. Neither shows while searching.
  - **Characters** has two pictures across on a phone instead of three.
  - **A character's page** starts with their picture across the top, the name on it. On a desktop page dragged to the full width it keeps to the column, with rounded corners.
  - **The chat** shows the character's picture behind the header, fading into the page (`src/features/chat-cover.ts`). It is one layer outside `#chat` that nothing can tap. It is not there in a group, or while a chat background shows.
  - Picking it also turns on Match character colour, and picking Quiet turns it off; it keeps its own switch.
- A style is a small set of differences. A new component is designed once, for both.

### Icons

One monochrome, stroke-based set (`src/ui/icons.ts`), drawn in `currentColor`. 20px in rows, buttons and toolbars, 24px in the tab bar and rail. Directional icons (back, chevrons) mirror in RTL. Font Awesome icons from SillyTavern or extensions are mapped to the set where a match exists.

**One icon, one meaning** (the owner, 2026-12-15). Two different places, settings or features never share an icon, so a row can be found by its icon alone. Two exceptions keep the set learnable: the same action keeps its one icon everywhere (Delete, Copy, Duplicate, New, Import, Export, Rename, Close, Search), and a button that opens a place shows that place's icon (Show chats → Chats, Choose a character → Characters). `npm run check` lists icons used by more than one Settings row.

---

## 3. Information architecture

### The map

**Phone** keeps five calm bottom tabs (plus an optional **Extensions** tab). **Desktop** gives every primary SillyTavern tool its own direct icon on the left rail — zero mobile hub detours and no "More" menu:

| Place | Phone | Desktop rail | What lives there |
|---|---|---|---|
| **Chats** | Tab 1 | Rail 1 | Search everything; pinned and recent chats |
| **Characters** | Tab 2 | Rail 2 | Character grid (or list) and groups; character page and editor |
| **Lorebooks** | Tab 3 | Rail 3 | Global lorebooks; every lorebook, its entries, and a page for each entry |
| **AI** | Tab 4 | — | Phone hub: connection status, quick samplers, and links to Presets, API & Formatting |
| **Presets** | Under AI | Rail 4 | Chat/text completion presets, samplers, and Prompt Manager |
| **API** | Under AI | Rail 5 | API connection settings (shows the amber warning dot when disconnected) |
| **Personas** | Under Settings | Rail 6 | Persona cards, editor, and Global Settings |
| **Formatting** | Under AI | Rail 7 | Context, Instruct, System prompt, Reasoning, Stopping strings, Tokenizer |
| **Backgrounds** | Under Settings → Appearance | Rail 8 | Chat backgrounds |
| **Extensions** | Under Settings (or optional tab) | Rail 9 | Grouped extension list (each opens as its own page) and extension menus |
| **Settings** | Tab 5 | Rail 10 | Flat depth-1 overview: Search settings, Pocket Tavern settings, and every SillyTavern section directly |

```
Phone                                  Desktop
┌──────────────────────────┐           ┌──────┬──────────────┬─────────────────────────┐
│ Chats                🔍  │           │Chats │ Chats     🔍 │ ◉ Seraphina          ⋯  │
│ ─ Pinned                 │           │Chars │ ─ Pinned     │                         │
│ ─ Recent                 │           │Lore  │ ─ Recent     │    messages             │
│                          │           │Prsts │              │                         │
├──────────────────────────┤           │API … │              │ [◉ Message…      +  ➤]  │
│ Chats Chars Lore AI Sett.│           └──────┴──────────────┴─────────────────────────┘
└──────────────────────────┘             rail     panel          chat (tool column →)
```

### One-way rules

1. **Each screen has exactly one home** in the map. Nothing else navigates to it.
2. **In-context controls act; they don't navigate.** The persona button in the message box *switches* persona; managing personas lives only in Settings → Personas.
3. **Status links to its fix.** A problem banner may deep-link to the screen that fixes it ("Not connected · Fix" opens AI). That is feedback, not a second route.
4. **One menu per object.** A chat, a message, a character and a lorebook entry each have one ⋯ menu, with the same items in the same order wherever that object appears.
5. **No "More".** When a place's root passes about seven rows, group them into sections, not into an overflow.
6. **One search.** Search everything is the field at the top of Chats (on desktop, an icon at the end of its title's line that opens into the field; `Ctrl/⌘ K` focuses it). It finds characters, chats, lorebooks, entries, settings and the five places. List screens may have a filter field that narrows only that list.

### Where everything lives

| Task | Where |
|---|---|
| Open a chat | **Chats** → the chat |
| Start a chat or a new chat with a character | **Characters** → character → **Chat** / **New chat**. In a chat: tap the name → **New chat** |
| See every chat with a character | Character page → **Chats** |
| Switch persona | Message box → persona button |
| Manage personas | **Settings → Personas** |
| Switch model, preset or connection profile | **AI**, or message box → `+` |
| Turn a preset's prompts on or off | Message box → `+` → **Prompts** (or its button at the top of the chat), or **AI → Prompts** |
| Check or fix the connection | **AI** status card. Problems also show a banner in the chat and a dot on AI |
| Set up from the beginning | **Settings → About → First steps** |
| Regenerate, continue, impersonate, attach a file | Message box → `+` |
| Author's Note, CFG, token probabilities, extension tools, quick reply sets | Message box → `+` (desktop: they open in the tool column) |
| Search in this chat, translate, rename, select messages, export, delete the chat | Chat header → ⋯ (the chat's menu) |
| Edit a message | ✎ on the message |
| Other message actions (copy, branch, checkpoint, hide, narrate, delete…) | Message ⋯ (phone: also long-press) |
| What the AI should not forget | Chat ⋯ → **Story** → Memory |
| Where everyone is and how they are | The strip at the top of the chat, or chat ⋯ → **Right now** |
| Ideas for what to do, or for the story | ＋ → **What happens next** |
| Write to a character outside the scene | Chat ⋯ → **Text {name}** |
| Edit a character, favourite it | Character page → **Edit** / ★ |
| Make or improve a character, a persona or a lorebook with the AI | The assistant: **Make with the assistant** (Characters' ＋, Personas' ⋯, Lorebooks); **Ask the assistant** (a character's ⋯, Personas' ⋯, a lorebook and its entries); **Assistant** (AI, Search everything) |
| Character's lorebooks | Character editor → **Lorebook** |
| Global lorebooks, entries | **Lorebooks** |
| Have the AI write or tidy entries | **Lorebooks** → a lorebook → **Assistant** |
| Which lorebook entries a text brings in | A lorebook's ⋯ → **Try it** |
| Every choice of an entry, a table, folders | A lorebook's ⋯ → **Advanced editing** |
| Theme, chat look, text size, reading font, density, message box, chat width, background, Reduce motion | **Settings → Appearance** |
| SillyTavern's own settings | **Settings → SillyTavern** → its section |
| Extensions | **Settings → Extensions** |
| Where Pocket Tavern runs, its switches, "Use SillyTavern for now" | **Settings → Pocket Tavern** |
| Version, What's new, update Pocket Tavern, older versions, SillyTavern updates, install as app, Guide, GitHub, Report a problem | **Settings → About** |

### Settings inventory

The long settings pages (Messages, Interface, Pocket Tavern) start with a filter field ("Filter settings"). Typing hides the rows and groups that don't match; "Nothing matches that." shows when none do.

Pocket Tavern's look is four pages, each with one job, so nothing is set in two places:

- **Appearance** (`pt-appearance`, colours and pictures):
  - **Style** (Quiet, Picture first), first, because it changes every page
  - Chat background (opens Backgrounds), Theme background (switch), Show on the main screen (switch, on), and Background dim (0–80% slider)
  - **Bar themes** (opens `pt-bars`; its row says which is on): Edit {name} while one of yours is on, Find themes, Make your own (from a picture, from colours, from the one in use, from a ready-made one), Open a file; **Yours**, **Ready made** (with None first) and **Where they show** (On the menu, On the top bar, Moving pictures)
  - Accent colour (curated swatch row + Theme default) and Match character colour (switch)
  - **Your themes** first, as preview cards like the others (your names kept; a note when there are none), then **Edit {name}** while one of yours is in use (opens the theme editor `pt-theme-edit`, whose ⋯ has Duplicate, Export as a file, Copy as text, and Delete on its own), **New theme** (from the theme in use, from a built-in theme, from one colour) and **Import** (a theme or a look file, from a file or pasted text)
  - Pocket Tavern's themes, then SillyTavern's, as preview cards, and Import a SillyTavern theme
  - **Moonlit Echoes** (only with that extension on; section 7): its colour is the last swatch of Accent colour, and Import takes its preset files. The rest is on Messages
  - **Your whole look:** Export everything (your themes, bar themes and CSS, and the Messages and Interface choices as one `.json`) and Reset look (the Messages and Interface choices back to their defaults, after a question; themes and CSS stay)
  - **A Pocket Tavern theme owns the look.** Whatever SillyTavern theme was on before (or is picked later in SillyTavern's own settings), none of it shows through: its colours, checkbox colour, font scale, blur, text-shadow switch, Chat Style (a theme switching it is put back on Flat; one you pick by hand stays, and with Moonlit Echoes on it is never touched) and Custom CSS (unless Your CSS → Use it with Pocket Tavern's themes is on). Picking "Your theme" or one of SillyTavern's themes brings them back. A new install starts on the Pocket theme
- **Messages** (`pt-display`, how the chat looks):
  - Chat look (Quiet, Cards, Bubbles, Flat, Editorial), Text size (Extra small to Extra large; issue #38), Reading font (System, Serif, Mono, SillyTavern's), Chat width (desktop)
  - **Pictures and names:** Avatars (Show, Hide), Avatar shape (SillyTavern's own setting, so every picture follows it), Avatar size (Small, Medium, Large; while avatars show), Names on messages, Model on replies
  - **Details:** Short timestamps, Day dividers, Fold long messages, Message spacing (Tight, Normal, Roomy)
  - With the Moonlit Echoes extension, first **Moonlit Echoes draws the messages**, Chat style, Preset and Its settings (section 7)
  - While another chat style draws the messages (Moonlit Echoes or SillyTavern's), Avatars, Avatar size and Message spacing are not shown: they only change Pocket Tavern's own looks
  - Message box (Floating, Docked)
- **Interface** (`pt-interface`, everything around the chat):
  - Layout (Automatic, Phone, Desktop; section 4), Density (Automatic, Comfortable, Compact)
  - **Shape and depth:** Edges (None, Lines), Corners (4–24px slider), Depth (Flat, Soft, Deep)
  - Interface font (System, Rounded, Serif, Mono, or a font installed on the device, by name), New icons (switch)
  - Tab labels (phone: Always, Selected, Never), Animations (Smooth, Light, Off; the OS's Reduce motion is always honoured)
  - SillyTavern's look (opens Settings → SillyTavern → Look: font scale and the rest)
- **Your CSS** (`pt-css`, for people who write code):
  - **Pocket Tavern:** named pieces, each with a switch and ⋯ Rename, Duplicate, Delete; **New CSS**; written in the code editor `pt-code` (a full-height monospace box that applies as you type, with **Insert a token**). They apply only while Pocket Tavern is on, after its own styles, so they can change anything
  - **Start from an example:** five small rules that each show one idea and use the tokens
  - **Design tokens:** every `--pt-*` variable with its current value, tap to copy
  - **SillyTavern's Custom CSS:** what it is (SillyTavern's own box: it also applies without Pocket Tavern, and SillyTavern themes write theirs there), **Use it with Pocket Tavern's themes** (switch; off, it is set aside while a Pocket Tavern theme is on) and **Open SillyTavern's Custom CSS** (opens that section). It is not listed again in Settings' SillyTavern group
  - Opening SillyTavern with `?pt-safe` in the address starts Pocket Tavern without your CSS and the theme's (to undo CSS that hid the page), and says so
- **Pocket Tavern:**
  - Use it on this device (Automatic, Phones only, Off), with a line saying whether it is on here
  - Use SillyTavern for now
  - **Draft helper** (a row to its own page; DESIGN.md → The chat → Message box)
  - **Voice input** (a row to its own page; DESIGN.md → The chat → Message box)
  - **Assistant**, **Story tools** and **Lorebook pages** (a row each to their own page). Story tools lists Story, Memory, Right now, What happens next, Texts and Scene view, each with On or Off at its end; a row opens its page: the switch, its choices, **Reset to defaults**. Each feature's own switch is among the switches here too
  - Behaviour: every switch Pocket Tavern has (except the ones about how messages look, which are on Messages), grouped under short headers (Chat tools, Characters and lorebooks, Pictures, Navigation, Notifications and device, Updates), each with one line saying what it does. **Lorebook interface** (under Characters and lorebooks: Phone and desktop, Phone only, Desktop only, Off) switches between Pocket Tavern's lorebooks interface and SillyTavern's own World Info screen (for lorebook extensions). **Extensions button** (under Navigation) gives Extensions and third-party extension menus their own button in the tab bar and rail. A switch that only applies to one layout or to an installed extension shows only there
- **About:** the version, What's new, Update Pocket Tavern, Older versions (below), SillyTavern updates (not inside TauriTavern, which updates itself), Install as an app (until installed; not inside TauriTavern), First steps, Guide, GitHub, Report a problem
- **Older versions** (`pt-versions`, from About): every version ever released, newest first, in a group per first number, each with its date. Picking one asks first and says what happens: it is downloaded, the page reloads, older versions get no fixes, and how to come back. The older version then runs in place of this one, which draws nothing. The way back is in SillyTavern's own look, because this version's styles are off: **Extensions → Pocket Tavern version → Back to the newest version**, the first block there, and a note says so once. This version's settings are kept as they were for the way back; the older one changes only its own copy.
- **Switches are kept.** Pocket Tavern is meant to be customizable: a 2.x switch is never removed, only made clearer, grouped or given a better default. A new feature gets a switch when someone could reasonably want it off. When the remake changes how a feature works, its switch keeps meaning "this feature on or off".

### Phone navigation

- **Tab names are never cut**, in any language: a long name takes room from the short ones. With the optional sixth tab on a phone under 360px wide, only the open tab shows its name.
- The **tab bar** shows on the five place roots and their sub-pages. It hides in the chat, in editors, and while the keyboard is up. Hidden means `display: none`, never off-screen. Pages end where it begins: both are measured from the same box (`100%`), never from `100dvh`, which some browsers count without their own bar.
- Each place keeps its own **stack**. ‹ and the system back gesture pop one level. Tapping the active tab pops to that place's root and scrolls to the top.
- The **chat** is pushed over the tabs from Chats, from a character page, or from search. Back returns where you came from.
- **Back order:** close the open overlay → pop the page → from another place's root, go to Chats → from Chats' root, leave to the browser.
- An overlay never opens on top of another overlay. A menu item that needs a further choice replaces the overlay's content (with ‹ inside it). A menu item that navigates closes the overlay first. A menu item that opens a different overlay (⋯ → Rename) closes the menu, then opens the new one on the next frame.

### Desktop navigation

- **Rail | Panel | Chat | (Tool column).** There is no full-width top bar. The panel and the chat each have their own header.
- The **rail** lists ten direct icons, icon over label (a name is never cut: it fits the rail in every language, or its translation is a shorter word): **Chats**, **Characters**, **Lorebooks**, **Presets**, **API**, **Personas**, **Formatting**, **Backgrounds**, **Extensions**, **Settings**. Apart from them at the foot is **Assistant** (the robot): no place but a button that opens the assistant's first page in the panel, and closes it again. Clicking a rail icon opens it in the panel; clicking the active icon hides the panel. An icon is lit only while its place shows: with a chat open and no panel beside it, none is. The **API** icon shows the amber warning dot while disconnected.
- The **panel** is a stack (‹ in its header whenever you step into a section or item). Drag its edge to resize, until the chat keeps 420px; dragging further snaps it to the full width and hides the chat until the panel closes or is dragged back (issue #13). Double-click the edge to reset. Its width is remembered.
- The **chat column** always shows the open chat. With none open, Chats is there: the main screen, filling the room it has (Chats → Main screen). Every other place opens in the panel beside it, exactly as beside a chat. Only Chats is ever the main screen.
- **The panel stays until you close it** (the owner, 2026-12-25): opening a chat, a new chat, Home and anything pressed in the chat leave it as it is, with the characters still a list unless you picked someone in it. Only its own tab, ‹, Esc, Focus mode or another place change it; the list of chats and a page about the chat (Story, Texts) go when the chat closes, and a panel dragged over the whole window makes way for the chat.
- The **tool column** (Author's Note, CFG, token probabilities) docks at the end. When room runs out the panel narrows first. The chat column never drops below 480px.
- **Overlays:** sheets opened from inside an open sidebar panel (lorebook pickers, character filters/sort, settings search/pickers, persona tools) dock cleanly **inside the sidebar column** without dimming or blocking the chat. Menus opened from the chat or composer (message ⋯, chat ⋯, `+`, context ring, persona switcher) open as popovers or dialogs over the chat.
- **Extension menus and embedded panels (issue #45):** top-bar drawers added by other extensions (even after Pocket Tavern starts, such as Every Text Line Editor) open in the panel with their own header and ‹ Back button, resize with the panel edge, and close cleanly when dismissed by the extension's own close button. Toggle-only extension menu items without a drawer panel of their own close the Extensions list before activating the extension so no empty panel, header or drag edge is left behind. Full-workspace embedded panels such as Character Library fill the workspace right of the rail from the top edge on desktop (hiding the column headers and panel drag edge while open; the rail stays visible to switch away), and sit between the top bar (showing ‹ and the panel's name) and the tab bar on phones.
- **Floating windows (multitasking):** any desktop rail icon or open sidebar can be detached into a resizable floating window so multiple tools stay open at once alongside the chat and sidebar (never moving SillyTavern DOM nodes):
  - **Open:** drag any rail tab outward onto the canvas (> 16px), drag an open sidebar's header outward, or click the quiet **Pop out** button in the sidebar header. A live drag pill and subtle drop preview guide placement.
  - **Chrome:** opaque `--pt-bg`, `--pt-radius`, `--pt-shadow-float`, accent-tinted focus border, and a `44px` draggable titlebar with icon, title, Back (for nested Pocket Tavern pages), **Collapse** (rolls up to a `44px` titlebar pill; double-clicking the titlebar toggles it), **Dock to sidebar**, and `✕`.
  - **Snap & resize:** resizable from the left, right, and bottom edges and bottom corners (`min 320×260`). Dragging toward the left rail (< 116px) previews and docks back into the sidebar; dragging to the right edge (< 36px) snaps into a clean right-edge multitasking pane. Positions and sizes persist per tab (`pt_win_layout`) and clamp to the viewport.
  - **Rail badge & stacking:** floated tabs show a quiet accent dot on the rail; clicking a floated tab focuses and un-collapses its window. Windows sit in the `4050`–`4200` z-index sub-band (strictly below sheets, dialogs, popovers, native `<dialog>` popups, and toasts), and `Esc` closes the topmost window when not typing.
- **Universal full-screen editor:** clicking any `Expand the editor` (`.editor_maximize`) button across SillyTavern opens a distraction-free Pocket Tavern editor (`#pt-fs-editor`) with field title, live word/character counter, and Done button, syncing every keystroke straight back to SillyTavern's own field.
- **A prompt in full screen** (⛶ beside Save): one header across, with the prompt's name as the title; no chat header, banner or field label beside or over it. On desktop the text is a column of 860px, like the editor above, with ✕, ⛶ and Save under its edges.
- **Keyboard:**
  - `Ctrl/⌘ K` opens Search everything, which also lists every place.
  - `Esc` closes the full-screen editor or topmost sheet/dialog first, then goes back one step in the panel. It never acts while you are typing in a regular field.
  - `Enter` / `Shift+Enter` follow SillyTavern's Send on Enter setting.
  - Tab order follows the visual order.
  - Pocket Tavern adds no other shortcuts. Digit shortcuts clash with browser tab switching.

---

## 4. Layouts and platform invariants

**Phone** (`html.pt-phone`): any window that is not desktop, including phones held sideways (short height). Landscape gets slimmer bars with labels beside icons.
- Pad bars with `env(safe-area-inset-*)`.
- Every tappable thing has a 44×44px hit area. It may look smaller (a 32px chip) if its hit area fills 44px.
- Nothing scrolls sideways down to 320px wide, with extensions on.

**Desktop** (`html.pt-desktop`): windows at least **960×560**: computers, and tablets held sideways.
- With a fine pointer (`@media (pointer: fine)`), controls may drop to 36px visual.
- Touch laptops and tablets keep 44px.
- Hover styles only under `@media (hover: hover)`.

**Choosing the layout** (Appearance → Layout):
- **Automatic** (default) uses the size rule above, and re-checks when the window changes size or turns.
- **Phone** always uses the phone layout, at any size.
- **Desktop** uses the desktop layout whenever the window is at least 768px wide (for example an iPad held upright). Below that it falls back to Phone, because the chat column needs its 480px.
- Only one module (`src/shell/layout.ts`) decides the layout and sets `pt-phone` or `pt-desktop`. Nothing else reads the window size to choose a layout.

**Both:**
- **Focus:** every interactive element shows a 2px `--pt-accent` outline at 2px offset on `:focus-visible`. `outline: none` without a replacement is a bug.
- **Text scaling:** layouts survive browser zoom up to 200% and Extra large text. No fixed heights on text containers.
- **Reduced motion:** section 2, Motion.
- **SillyTavern's popups** (`dialog.popup[open]`, `#shadow_popup` and the other popup ids listed in `src/st/selectors.ts`): while one is open, `html.pt-st-popup` is on.
  - Pocket Tavern's own layers are `inert` (no taps, no focus).
  - Pocket Tavern's back gesture, `Esc` handling and keyboard offsets step aside.
  - The popup stays above everything (section 2, Z-index), but for what you open from inside it (a lorebook list): that is on top, works, and closes back to the popup.
  - One observer, at most one check per frame, watches for popups opening and closing, and it is disconnected on teardown.
- **The keyboard comes up only when you tap a field** (phone). Nothing Pocket Tavern does by itself focuses a field: a Draft helper result, Keep and Regenerate leave the keyboard down unless the message box already had it. SillyTavern's own focusing is held back too: the message box right after a chat opens, an edit box right after a tap elsewhere, and the search field of Chat files (`src/shell/focus-guard.ts`). A field that opens because you asked to type in it (Rename, a new name) still takes the focus.
- **The keyboard is up** only while a text field (a text input, a text area, or editable text that is not disabled or read-only) has focus **and** the visible height is at least **120px** shorter than the full height. On iPhone and iPad, "visible" means the visual viewport against the window. On Android, it means the window against its largest height at this width. The check reruns on focus changes and on viewport resize and scroll, at most once per frame. The tab bar hiding and `pt-ios-kb` both use this one rule.

**iPhone and iPad (Safari/WebKit):**
- Safari does not shrink the layout viewport for the keyboard. Every fixed or input-bearing layer follows `--pt-ios-top` and `--pt-ios-h` while `html.pt-ios-kb` is on. Never rely on `100dvh` alone.
- On iPad landscape (`html.pt-desktop.pt-ios-kb`), editors keep their rail and panel offsets.
- Test in Chrome **and** WebKit.

**Android keyboard:** the chat and the message box move as one piece when the window shrinks. The root page never scrolls.

**Fixed layers** (editors, the in-chat search bar, banners):
- Opaque `--pt-bg`.
- `align-self: stretch`.
- Placed between the bars.
- Their ancestors never carry `transform`, `filter`, `backdrop-filter`, `contain` or `will-change: transform`.

**Right-to-left** (`html.pt-rtl`): on only when an RTL language is loaded (Arabic).
- Use logical properties throughout.
- Mirror directional icons.
- Set `lang` and `dir` on overlays so text wraps and hyphenates correctly.
- On a computer the rail and the panel stay on the left; the top bar keeps its slots over their columns (the panel's header over the panel) and only their contents run right to left.
- Each paragraph of a message, and what you write, runs the way its own first letter does, in every language.
- **SillyTavern's own pages, popups and messages run right to left too** (`styles/st/rtl.css`): labels on the right, switches, arrows and counts on the left. `direction` goes on the children of `<body>`, never on `<body>` itself, which would turn the window's own sides round.
- **A name or a sentence in English inside an Arabic page** keeps its own order (`unicode-bidi: plaintext`) and sits on the right with the rest. Only on what holds a text of its own, never on a word inside a sentence.
- On a phone the tabs take the room their names need, so none is cut.

**Scrollbars:**
- **Phone:** none. Everything scrolls by touch.
- **Desktop:** every scrolling list has an unobtrusive hover-expanding bar: a `10px` hit lane with a whisper-thin `2px` thumb at 10% text colour when idle, waking up to `4px` at 26% when hovering the scroll area, and expanding to an easy-to-grab `8px` pill at 48% when hovering the thumb directly (accent-tinted while dragging), no track and no arrows. Firefox uses `scrollbar-width: thin` hidden until hover.
- The rail and segmented controls show none.
- Never hide scrollbars on every element.

---

## 5. Components

Every component exists once in `src/ui/` and `styles/components/` and is used everywhere. Sizes below are touch / fine pointer. `tests/e2e/components.mjs` shows every one on both layouts, light, dark and right-to-left.

| Component | Module | Class |
|---|---|---|
| Buttons, icon buttons | `button.js` | `.pt-button` (`--primary`, `--secondary`, `--quiet`, `--danger`, `--danger-filled`), `.pt-icon-button` |
| Rows and groups | `list.js` | `.pt-list-row`, `.pt-list-group`, `.pt-list-header` |
| Fields, help, search | `field.js` | `.pt-form-field`, `.pt-text-field`, `.pt-help-block`, `.pt-search-box` |
| Number and slider | `number.js` | `.pt-number-row`, `.pt-value-pill`, `.pt-slider` |
| Switch | `toggle.js` | `.pt-toggle` |
| Segmented control | `segments.js` | `.pt-segments` |
| Chips | `tag.js` | `.pt-tag` |
| Banner, notice, empty state | `feedback.js` | `.pt-status-banner`, `.pt-notice`, `.pt-empty-state` |
| Avatars | `avatar.js` | `.pt-avatar` |
| The "Advanced" fold | `fold.js` | `.pt-fold` |

Shared behaviour is in `styles/base.css`: `.pt-focus` (the focus ring), `.pt-press` (press scale). A new class name must not be one the styles from 2.x already use (`.pt-switch`, `.pt-chip`, `.pt-banner`, `.pt-row`, `.pt-field`, `.pt-help` and others).

### Tab bar and rail
- **Tab bar:** five equal tabs, 24px icon over a `caption` label. The active tab's icon is **filled in** and drawn in the accent, its label in `--pt-text-primary`; there is no pill behind it. The filled drawing (`filledIcon` in `src/ui/icons.ts`) has the same shape as the outlined one and fades in over it. Every tab's icon needs both. Inactive tabs are `--pt-text-secondary`. A dot (6px, `--pt-danger`) marks AI when the connection has a problem.
- **Rail:** the same five, stacked at the top. An icon and its label sit closer to each other than to the next pair, so each reads as one button. The same mark and dot; under the mouse an icon gets a neutral round fill.

### Headers and closing
- **Place root:** the place's name as a large title (`place`); up to two icon actions at the end. A page's title says what the page is; the name of the character or persona is on the page itself, never twice.
- **Pushed page:** ‹ at the start, title (`headline`, one line, ellipsis), up to two icon actions at the end.
- **Sheets, dialogs and full-screen editors:** title (+ an optional subtitle, two lines at most) at the start, **✕ at the end**: a 44px icon button labelled "Close" for screen readers. Built by `src/shell/overlay.ts` (`overlayHead`). If the thing needs saving, a primary **Save** button sits just before ✕.
- **Forms that apply as you go have no Save.** Forms that don't: on a phone the Save button is full width at the bottom of the sheet. On desktop the dialog footer ends with a quiet Cancel and then Save.
- Closing anything with unsaved input asks first ("Discard changes?").

### Buttons
Buttons are rounded rectangles (`--pt-radius-sm`), 44px tall (36px with a fine pointer or Compact), 16px inline padding (12px Compact), label `body` 600, optional 20px leading icon.

| Kind | Look | Use |
|---|---|---|
| **Primary** | `--pt-accent` fill, `--pt-on-accent` text | The one main action of a screen (Chat, Save, Send). One per screen |
| **Secondary** | `--pt-surface-elevated` fill, primary text | Other actions next to it (New chat, Edit) |
| **Quiet** | No fill, primary text; hover `--pt-surface-elevated` | Toolbar and inline actions, Cancel |
| **Danger** | Quiet or secondary with `--pt-danger` text; filled `--pt-danger` + `--pt-on-danger` only as the confirm button of a delete dialog | Destructive actions |
| **Icon button** | 44px round hit area (visual 40, or 32 with a fine pointer), 20px icon in `--pt-text-secondary`, primary on hover or press | ✕, ‹, ⋯, ✎, search, `+` |

Pressed: scale 0.97 and one surface step lighter or darker. Disabled: 40% opacity, no pointer events. Labels are short verbs in sentence case ("New chat", not "Start a New Chat").

### List rows and groups
- **Row:** 52px minimum (44 Compact or fine pointer), `--pt-space-3` `--pt-space-4` padding.
  - Start: a 20px secondary icon or a 32px avatar.
  - Middle: title (`body`), then an optional subtitle (`small`, secondary).
  - End, by kind: chevron for **navigation**, switch for a **toggle** (the whole row toggles), value plus chevron for a **picker**, ⋯ for an **object**.
  - **Pocket Tavern's own words are never cut.** A title, a description or a choice that is too long takes another line; it never ends in "…". In a row with a value, the title and the value share the first line and the description runs under both, as wide as the row. When title and value do not fit side by side (a narrow phone, a long language), the value takes the line under the title. Only what people wrote themselves and what is shown as a taste of it (a card's text, a chat's last words) is cut, after two lines.
- **Group:** rows on the page itself, with no card behind them, separated by `--pt-divider` hairlines as wide as their text. The words line up with the page's edge (16px); the row reaches 12px past them, so its pressed fill has room. An optional group header (`small` 600, secondary, sentence case) sits 8px above it.

### Fields
- **Text field:** 44px tall, `--pt-radius-sm`, `--pt-surface` fill, no visible border and no inner shadow (Edges → Lines draws a border). On focus: accent border and focus ring. Placeholder in `--pt-text-muted`. Text is `body` (15px), but 16px on touch screens, or iPhones zoom in when a field is tapped.
- **Label:** `small` 500 above the field on a phone. On desktop, short controls (switch, picker, number) sit beside their label: label at the start, control at the end. Text areas always stack.
- **Text areas** grow with their text up to 40% of the window, then scroll inside. Every text area in SillyTavern's panels and popups, an extension's included, gets the text field's fill and border, never SillyTavern's fixed dark wash.
- **Help text:** `small`, secondary, under the field, clamped to two lines with "More" (in a row it is short and shown whole: List rows).
- **Errors:** danger text under the field and a danger border.
- **Picker** (replaces a visible `<select>`): a row with the label, current value and chevron. It opens a sheet on a phone, and on desktop a popover (8 options or fewer) or a dialog with search (more than 8). Single choice closes on pick. Multi-choice shows checkmarks, applies live, closes with ✕, and its row summarizes the choice as chips. SillyTavern's real `<select>` stays underneath and receives the change.
- **Search field:** a text field with a leading search icon and a clear (✕) button once there is text. Filters as you type (debounced) and always shows an empty state when nothing matches.

### Number and slider (issue #12)
- **One row:** label at the start (`body`, weight 500), the **value** at the end (`min-width: 56px`, `36px` tall inside a `44px` hit area, `--pt-radius-xs` on `--pt-surface`, centred `tabular-nums`, unit in secondary text). An optional one-line **description** (`small`, secondary) sits directly under the label/value row, and the **slider** spans full width beneath them.
- **Slider:** `44px` hit height, a `4px` track drawn on the native track pseudo-elements, `--pt-accent` up to the value (mirrored in RTL) and a neutral line after it, with an `18px` round accent knob.
- **Value pill:**
  - Tapping or clicking it selects the number and opens the numeric keyboard (`inputmode="decimal"`).
  - `Enter` or leaving the pill commits. `Esc` reverts.
  - Out-of-range values snap to the limit and show it.
  - On desktop, `↑`/`↓` change by one step, `Shift` ×10.
  - Focused pills show a `--pt-accent` border and soft `--pt-accent-soft` halo.
- **No −/+ buttons by default.** Browser spin arrows are always hidden. When "− and + beside sliders" is enabled, they render as one unified `36px` pill `[− | value | +]` matching the value pill.
- Both Pocket Tavern's `.pt-number-row` and SillyTavern's restyled sliders (User Settings, Presets, Formatting, Personas, Lorebooks, Extensions) share this exact track, thumb and value. In the presets, a setting with a range is its label and value on one line with the slider under it; a setting that is only a number is one line. SillyTavern's own range and number inputs stay underneath and receive every change with their own events.
- A number without a range is just the value pill on the row.

### Switch, segmented control, chips, tabs
- **Switch:** one size everywhere, a 44 × 26 track with a 20px knob (`--pt-switch-*`), accent when on, a light knob on a grey track when off. SillyTavern's settings checkboxes render as switches. Real checkboxes are used only in multi-select lists. Radio buttons and multi-select lists are drawn in the theme's colours, never the browser's. SillyTavern's toggle glyphs (a lorebook entry's on/off, a prompt's on/off in the prompt manager) are drawn as the same switch in a 44px hit area, never as a Font Awesome toggle. An extension's settings checkbox becomes a switch row too when its label holds just the checkbox and its words; one that shares a row with a button or a field (Summarize's Pause) stays a checkbox, in the theme's colours.
- **Segmented control:** 2–4 options that change a view or a mode, full width on a phone. All are equally wide while their words fit; a longer word takes the room it needs, and what does not fit goes to a second line, at any width and in any language. A choice is never cut. Track `--pt-surface` and `--pt-radius-sm` with 4px padding; the choice is a neutral raised segment (`--pt-surface-elevated`, white on a light theme) with `--pt-radius-xs`, never the accent.
- **Chips** (filters, tags, quick replies, keywords): `--pt-radius-xs`, 32px tall with a 44px hit area, `small` label. Removable chips have a ✕ with its own 44px hit area.
- **Tabs inside a screen** are the same segmented control, whoever drew them (a lorebook entry with Advanced editing, the presets, Backgrounds, an extension). More sections than fit make the track scroll sideways; many more become rows that open pages.
- **Tabs are words only.** No icon beside the word and no count in it, and a row of tabs is as wide as the page's column.

### Disclosure
- Sections of a long screen are **rows that open pages**. There are no accordions for sections.
- A form may have **one "Advanced" fold**: a row whose chevron turns 90° and whose content appears below it (fading, never animating height). It never nests.
- **Help text** is clamped to two lines with "More", everywhere.

### Cards
- **Character card** (grid):
  - A 2:3 picture tile (matching SillyTavern's native character card ratio), `--pt-radius`. The name sits on a neutral scrim at the bottom, and a ★ at the top end marks favourites.
  - Columns: 3 on phones 360px and wider, 2 below, and 3 in the desktop panel. On a desktop page dragged to the full width, as many as fit at 168px or wider.
  - Tap opens the character page. Grid is the default. A list view is offered in the Characters header (Sort & view).
- **Chat row:**
  - A title line (the character, or the chat's own name, or "Chat from 12 May 2023"), relative timestamp at the end (tabular numbers), and ⋯.
  - Then the last message as clean, borderless inline prose inside the row card (no card-inside-a-card), in one quiet colour: a dozen previews in the chat's own colours and italics read as noise. `*narration*`, `"dialogue"` and `**bold**` are built from text nodes, never HTML. Two lines at most on Chats home, clamped cleanly, with `dir="auto"`.
  - Then the chat's own name as quiet metadata, when it was renamed. A character's page adds how many messages.
  - The open chat gets an accent edge and an "Open now" label.
- **Lorebook entry card** (SillyTavern's editor): title, keyword chips, an on/off switch, a strategy icon. Tap opens the entry editor.

### Overlays: which one

| Need | Phone | Desktop |
|---|---|---|
| Actions on an object, a short choice | **Sheet**: auto height up to 60%, then it scrolls | **Popover** anchored to the trigger, as tall as the room beside it allows |
| Pick from a long list | Sheet at full height with search | **Dialog** (480px) with search |
| Confirm something destructive | Small centred **dialog** | Dialog |
| Short form (rename, new item) | Sheet with fields and a full-width Save | Dialog with Cancel and Save in the footer |
| A place or a long settings screen | **Page** (pushed) | Page in the panel |
| Writing and editing long text | **Full-screen editor** | In place (messages), or in the widened panel (character, entry, prompt) |
| Looking at a picture | Full-screen viewer (pinch and double-tap zoom) | Full-screen viewer |

- **Sheets:** `--pt-radius` top corners, a 36×4 drag handle, safe-area bottom padding, at most 92% of the height. Close them by dragging down, tapping the scrim, ✕, or back.
- **Dialogs:** `--pt-radius`, `--pt-shadow-float`, centred, at most 560px wide. No drag-to-dismiss on desktop.
- **Scrim:** `--pt-scrim`. Tapping it closes the overlay, except over a form with unsaved input, where it asks first.
- **Focus:** trapped inside, starts on the first control (or the dialog), and returns to the trigger on close.
- **One way to close:** ✕, the scrim, dragging down, back, `Esc` and a finished action all call the overlay's own close. It plays the exit, then removes the overlay when the exit ends (at once with reduced motion). Nothing else removes an overlay or hides it halfway through its exit.
- **Actions that take time** (save, rename, delete): the button shows its spinner. On success the overlay closes. On failure it stays open with the error under the fields, and what was typed is kept.
- **Titles** look like the title role but are not `h1`–`h3` elements (`AGENTS.md` → Known traps).

### Labelled toolbar
- A row of SillyTavern's unlabelled icon buttons becomes one row: the one or two most used actions as labelled buttons (the main one in the accent), then a round 44px ⋯ that opens a menu naming every other action with an icon and, where the name alone is unclear, a one-line note (`src/st/toolbars.ts`).
- Used for the Connection Profile row (Save, New; ⋯ Details, Edit, Load again, Delete profile), Formatting's Context, Instruct, System prompt and Reasoning templates (Save, Save as; ⋯ Rename, Import, Export template, Restore default, then Delete template), the prompt list of a Chat Completion preset (Add to list, New prompt; ⋯ Import, Export, Reset, then Delete the picked prompt), Quick Reply's set editor (its set picker across the width, then New set; ⋯ Rename, Duplicate, Import and Export set, then Delete set) and a lorebook's page (New entry; ⋯ Open all entries, Close all entries, Fill empty titles, Save this order, Reload entries, then Rename, Duplicate and Export lorebook, then Delete lorebook). The Presets card follows the same rule.
- SillyTavern's buttons stay in place, hidden; each button and menu row `click()`s one of them. Turning Pocket Tavern off removes the row and shows SillyTavern's buttons again.
- A SillyTavern `<select>` used as a menu of actions (the character editor's More...) is a labelled **More actions** button with the same kind of menu; SillyTavern's own words name its rows.

### Page row

A list SillyTavern shows a page at a time (characters, personas, lorebook entries, a group's members) has one row: **« ‹ 1–50 of 161 › »**, then the page size where SillyTavern has one. Pocket Tavern's icons, 44px each, quiet when there is nowhere to go; no letters, boxes or borders. « and » leave on a phone. It stays one line at 320px. How a page turns is in Motion.

### Menus (⋯)
- Rows with a 20px icon and a label, in groups separated by hairlines.
- Destructive items come last, in `--pt-danger`, after a separator.
- Eight items at most. Beyond that, group them or move them to the object's page.
- The same items in the same order for an object type everywhere.
- Each item runs SillyTavern's own control for that action (the control stays in place, hidden).

### Feedback
- **Banner:** just under the header, floating over the top of the chat or page (desktop: over the chat column), on `--pt-surface-elevated` with the floating shadow: a 20px status-coloured icon, one sentence, and one quiet action. Newest on top; all of them live in one place (`src/shell/banners.ts`). Used for problems that block work: server not answering, not connected (in a chat, after SillyTavern has had 2.5 s to connect by itself; **Fix** opens AI), translation unavailable; also a whole-chat translation's progress, with **Stop**. It disappears by itself when the problem is gone ("Back online" shows for a moment). It can only be dismissed if it does not block anything.
- **Toast** (SillyTavern's toasts, restyled):
  - Answers something the user just did, or reports an event they must know (the reply failed).
  - A calm card on `--pt-surface-elevated`: hairline, `--pt-radius`, `--pt-shadow-float`, a 20px status icon, the title in primary and the message in secondary text, and a 2px progress line. No coloured fill.
  - On a phone it sits below the header, 8px from the edges, and swipes sideways to dismiss. On desktop it is 380px wide at the top end.
- **Notes** in SillyTavern's screens (`.info-block`, `p.hint`) and Pocket Tavern's own:
  - A flat block on `--pt-surface` with 6% of the status colour, `--pt-radius-sm`, an 18px icon.
  - The text stays in normal flow (it may hold links).
  - Hint and info use `--pt-info`, warning uses `--pt-warn`, error uses `--pt-danger`.
- **Waiting:** anything slower than 300ms shows a small spinner in the button that started it. Lists show still placeholder rows. Generating replaces Send with Stop (section 6).
- **Empty states:** a 24px secondary icon, one sentence, one action ("No chats yet" · **Choose a character**).
- **Destructive confirmations:**
  - Title as a question ("Delete this chat?"), one sentence saying what is lost, then Cancel and a filled danger button with the verb.
  - Where SillyTavern asks itself, its popup is restyled, never replaced.

### Avatars and pictures
- Avatars follow SillyTavern's avatar shape setting (circle, square, rounded, rectangle). Sizes: 24 inline, 32 in rows and Compact messages, 40 in messages, 96 on the character page.
- A missing picture shows the name's initial on a colour derived from the name.
- Full-quality pictures are used where shown large, cut to the same 2:3 as SillyTavern's thumbnail, so nothing moves or zooms in its frame when one takes the other's place.
- A picture made once is kept for the visit: wherever the same one shows again (a page that opens, a list drawn again, the chat) it is there in the first frame. A picture never goes empty or changes size while a page opens, closes or scrolls.
- Animated GIF or WebP pictures move everywhere. Small places play a small copy with the same cut, made once and kept on the device; large views (the character page, the picture viewer, Scene view) play the original. Where the browser cannot make copies (Safari, or a plain http address) the original plays. The still picture stays until the moving one can play.
- A picture never turns sharp while you watch if it can be helped: the first cards of the Characters grid get their full-quality picture in idle time while Characters is closed, so it opens sharp; further down, a picture is decoded before it is put in, and swaps wait until a list stops scrolling.

---

## 6. Key screens

### Starting
SillyTavern takes seconds to start, longer with many characters and extensions. Pocket Tavern is there first, and never makes anyone look at a loading screen it can fill:
- **Pocket Tavern loads before every other extension** and shows Chats at once, while SillyTavern still starts behind it. SillyTavern's splash screen stays open but see-through.
- **One quiet sign:** a 2px accent line moves under the header (on desktop along the top) until SillyTavern is ready. No spinner, no text, no grey placeholders.
- **A tap is never lost.** Scrolling works. A chat, a character or a place tapped before SillyTavern is ready dims softly, and opens by itself the moment it can. The last tap counts.
- **Names and pictures** are the ones from last time until SillyTavern has its own.
- **Not shown** when SillyTavern opens the last chat by itself ("Auto-load Last Chat"): Chats would only flash by.

### Chats (home)
- **Header:** "Chats" and the Search everything field, and on a phone the assistant's robot at the end of the title's line (on a computer it is on the rail). Nothing else. There is no New chat button here: a chat starts from a character (Most chatted, Characters), from a row's ⋯ or from its dropdown.
- **Most chatted:** a clearly labelled horizontal scrolling strip of compact character cards (`56px` picture, bold name, and subtle usage caption such as "2 chats" or "12 msgs") ranked by actual usage across all chats (including pinned chats, with recency as tie-breaker), followed by SillyTavern's **Assistant** when not already ranked among active chats. Tapping a character opens their page (a group opens its latest chat; Assistant opens its chat). On desktop the row also scrolls with the mouse wheel and by dragging, and ‹ › appear at its ends while there is more to see: inside the row, over an edge where the cards fade out (56px), so an arrow never covers a card and the row never sticks out of its page. A row with arrows stacks on its own (`isolation`), so it scrolls under the search field like everything else.
- **View switcher & list:** a **Recent | By character** segmented toggle sits above the list (remembered in settings). **Recent** shows **Pinned** chat rows, then **Recent** under date headers in strict chronological order (**Today**, **Yesterday**, **Earlier this week**, **Older** — never out of order). **By character** keeps **Pinned** on top and lists every character and group alphabetically A–Z with all their chats cleanly tucked inside each character's expandable card. Tapping a chat's picture opens the character's page; tapping anywhere else on it opens the chat. Back from a page opened this way returns to Chats. The card shows their latest chat as a row; when there are more, a line under it ("3 more chats") opens a dropdown with **New chat**, **All chats** and **Character**, then their other recent chats, each by its own name or date: whose they are is said once, above them. With search text, results are grouped by kind (Places, Characters, Chats, Lorebooks, Settings).
- **Main screen (desktop, no chat open).** It fills the window instead of keeping to a phone's column. From 860px of room: one header line with **Chats** at the start, and search at the end; larger Most chatted pictures (72px); and the chats as **one list whose columns line up**, one 60px line each: picture, name (a renamed chat's own name small under it), the last words on one line, "2 more chats", when, ⋯. Never blocks of chats side by side: the eye has to read down one edge. With less room (a panel open in a small window) the rows are the phone's, under the same header line. Search is only its icon, so it covers nothing of a bar theme: a click, Tab or `Ctrl/⌘ K` opens it into the field in place (400px or half the line at most), and it stays open while there are words in it (the owner, 2026-12-24). The room counts, not the window, so it settles by itself when a panel opens.
- **No message box** on this screen.
- **Empty:** "No chats yet" · **Choose a character** (opens Characters).
- **Where it lives:** Chats is the home. With no chat open (at start-up and after closing a chat) Chats is there, and there is no screen in front of or behind it: no welcome page. It never opens over an extension's own start panel such as Character Library (issue #21). On a phone, opening a chat takes the screen and ‹ returns to Chats. On desktop, Chats takes the chat's room while none is open, and every other place opens in the panel beside it (Desktop navigation); clicking that place again, or **Chats**, closes the panel, and **Chats** with nothing beside it scrolls to the top. A chat takes that room when it opens, and **Chats** then shows or hides the list in the panel beside it. SillyTavern's own start screen is hidden. At start-up SillyTavern may reopen its locked Characters panel; Pocket Tavern keeps it invisible and closes it.
- **A row's ⋯:** New chat and All chats (with its character), Pin or Unpin and Rename, then **Delete** in its own group, for a chat that is not open (SillyTavern's question, then its own delete). Pin runs SillyTavern's own start-screen button, so it is offered for the chats SillyTavern lists there (its newest few), as in SillyTavern. Rename is on every row: SillyTavern's start-screen button where it has one, its `renameChat` for the open chat, and its `renameGroupOrCharacterChat` for any other (a pin moves along). The open chat is deleted from its own ⋯ → Chat files.
- **A group's chat** opens as SillyTavern's start screen opens one: the group first (`openGroupById`), then that chat, so its messages are never loaded under the character that was open (issue #43).
- **Search:** Enter opens the first result. Up to 5 places, 12 characters and groups, 12 chats, 8 lorebooks and 12 settings.

### The chat
- **Header:**
  - Phone: ‹, then the avatar and name (a group shows its members), then Focus mode and ⋯. Desktop: home (closes the chat, back to Chats) in place of ‹, plus a quiet Focus mode button beside ⋯. **Prompts** (a list icon before Focus mode) joins them only while its switch is on (**Prompts button in a chat**, off at first) and the API is Chat Completion, the only one with a list of prompts.
  - ‹ (and desktop's home) shows the Chats home in the same frame, then asks SillyTavern to close the chat, so its work on closing never shows as an empty chat. While a reply is still coming, SillyTavern's own "stop the reply first" applies and nothing changes.
  - **Focus mode on a phone** gives the chat the whole screen: the top bar and the tabs go away, and the browser's own bars too where the browser lets a page go full screen (not iPhone Safari, where only Pocket Tavern's bars go). A quiet round button in the top-end corner, the system's Back or leaving full screen ends it.
  - Tapping the avatar or name opens the character page (for a group, the group's page).
  - The header never shows connection state.
  - ⋯ holds, in order: Search this chat, Story (its page, below), Right now, Text {name} (Playing along, below), Scene view (below), Focus mode (the whole screen for the chat on a phone, no rail or panel on desktop), Translate chat, Rename, SillyTavern's own items for this chat when they apply (Save checkpoint, Back to parent chat, Convert to group), and Chat files (SillyTavern's list of saved chats, where a chat is exported or deleted). Then, in its own group in danger red, Delete messages.
- **The model on a reply:** a quiet pill right after the character's name (`--pt-text-xs`, secondary text, on a faint fill of the text colour) names the model that wrote that version, as SillyTavern saved it (`extra.model`): only the model's own name, without the provider's path, a date stamp or a file ending (`openrouter/anthropic/claude-sonnet-4-5-20250929` → `claude-sonnet-4-5`). Its title gives the API and the full name. When the header is narrower than 300px it sits after the time on the second line, so the name is never cut for it. It replaces SillyTavern's own model icon beside the time. User messages and replies without a saved model show none. Settings → Pocket Tavern → **Model on replies** turns it off.
- **Opening a chat:**
  - The header changes at once.
  - If the messages take longer than 300ms to arrive, still placeholder messages cover the message area until they do, then fade out (`--pt-dur-fast`). There is no shimmer.
  - The placeholder layer sits outside `#chat` (`AGENTS.md` → Known traps).
  - An empty chat (nothing in it yet, or every message deleted) never shows them.
  - Only the latest switch counts: opening another chat first cancels the earlier one's layer.
  - The chat opens at the latest message.
  - **The newest messages first** (part of **Faster long chats**): a chat opens with its last two or three screens of messages, and the ones above come a few at a time, before the reader reaches them. The text being read never moves. SillyTavern's own **# Messages to Load** still says how many come by themselves; past it, its **Show more messages** waits as always.
  - A chat that was deleted on another device is not made again: a short note says it is no longer here, and its row goes.
- **Messages:**
  - Chat look is Quiet (default), Cards, Bubbles, Flat or Editorial (book-column reading measure). In **Quiet** a reply is plain text on the page under its picture and name, and your own message is a neutral bubble at the end side without your picture or name, its time and buttons under it. Over a chat background a reply gets a faint tint, and your bubble holds its time and buttons too, so nothing sits on the picture itself. User and character messages are told apart by `--pt-card-user` and `--pt-card-bot` (or a subtle accent bar in Editorial).
  - Quiet calendar **Day dividers** (`Today`, `Yesterday`, `Nov 18`) render via CSS on the first message of each calendar day (zero extra DOM children inside `#chat`), optional via Settings → Pocket Tavern → Day dividers.
  - A message has a header (avatar, name, compact time in `caption` with the full date on hover), then the text across the full width (with styled tables, blockquotes, code blocks with one-tap copy, and rules), then a quiet footer (message number, tokens, as SillyTavern's Display settings choose).
  - **Actions:** two quiet icon buttons, ✎ and ⋯ (which includes **Save moment** / **Remove from Moments**). On desktop with a mouse they sit at low opacity until the message is hovered or focused. On a phone, long-press opens ⋯ (when the switch is on).
  - **A message's ⋯** is grouped, every icon the same 21px line icon: the message itself (Save moment, Copy, Edit, Versions), then where the story branches (Create branch, Create checkpoint, Bookmark), then **Memory Books'** scene marks when it is installed, then the other tools SillyTavern and extensions add (Exclude from prompts, Translate, Narrate, Generate image, Embed, Prompt), then a **Summary** group when there is one, and last, alone in danger red, **Delete message**. A button an extension adds beside SillyTavern's counts even without SillyTavern's own button class, as long as it has a name. Memory Books' two marks keep its names, with a line when the message is where the scene starts or ends, or inside it. SillyTavern's **Expand Message Actions** never spreads the buttons over the message while the Message menu is on: the row stays ✎ and ⋯.
  - **Live typing indicator:** while an AI character reply is generating, a quiet pill (`{name} is writing…` with three gentle dots) sits above the message box (outside `#chat`). It stays hidden during Draft helper, Impersonate, and quiet generations so the character is never shown as writing while the user is drafting.
  - **RP formatting bar:** while the message box is focused, an optional slim row of one-tap pills (`*Italic*`, `"Quote"`, `**Bold**`, `(OOC)`) sits above the composer and wraps selections without dismissing the keyboard. The pills are solid, one step up from the chat (`--pt-surface-elevated`) with a hairline and no shadow, since the row scrolls and would cut it off. It hides while the Draft helper bar is shown so bars never stack.
  - **Versions (swipes):** on the last reply, ‹ and › as two 32px round buttons (44px hit area) with the count between them in secondary text, at the end of the footer. One version shows only ›. On a phone, dragging the last reply sideways also changes version.
  - **Thinking** (reasoning) is a quiet box that opens with a tap. While it is still thinking, its title breathes.
  - **Long older messages** fold with "Show more". Code blocks and tables scroll sideways inside themselves.
  - **Jump to latest** appears when you scroll up, and new text never pulls you down while you read.
  - **What an extension adds under the text** takes the message's own row there (`extra`), never the space above it. Message Summarize's summary is a quiet note in secondary text with a 3px edge for where it stands in memory: `--pt-info` short-term, `--pt-ok` long-term, `--pt-warn` past the limit, secondary and struck through when left out; a tap edits it. Its message buttons sit in ⋯ under **Summary** with short names and a line each (Remember, Leave out, Edit summary, Summarize again). Its progress bar is a card under the header, over the chat column.
- **Message box:**
  - **Row:** persona button (avatar), the text field (grows to 35% of the window, then scrolls), `+`, the voice microphone button (when Voice input is on; on ultra-narrow ≤355px phones with Guided Generations also in the row, it moves into `+` so every button keeps its 44px hit area), the context ring (small, inside the box), and **Send**.
  - **The context ring** fills with how much of the context the next prompt uses, turning `--pt-warn` above 90%. Tapping it opens a small sheet (desktop: popover):
    - **Used of total** tokens, and the room kept for the reply.
    - **Where they go**, when SillyTavern has a prompt breakdown for this chat (the one behind a message's prompt view): character, persona, lorebooks, chat history, and other. Before the first reply in a visit, it shows only used and total.
    - One action: **Open prompt settings** (AI → Prompts or Formatting).
  - **Send** is a 44px accent circle anchored at the end that never shrinks. While a reply is written it becomes **Stop** (same circle, a square inside, a soft pulsing ring).
  - **`+` opens one sheet (desktop: popover) with a quick-switch chip row (Connection profile, Model, Preset, Prompts, Active lorebooks) and these groups:** A chip that opens choices ends in ⌄; one that opens a page ends in ›. **Prompts** (Chat Completion) opens the preset's prompts to turn on and off, and Back from there returns to the chat, not to AI.
    - **Write** (the Draft helper, while its switch is on): Enhance my draft, Write for me, Continue my draft, then **Writing as: name** (each tap moves to the next: you, the character or each group member, the narrator; the menu stays open) and **Undo** when there is something to undo.
    - **Reply:** Regenerate, Continue, Impersonate, Attach.
    - **Tools:** Ask the assistant (about the open chat), Author's Note, CFG, Token probabilities, quick reply sets, other extensions' tools.
    - This replaces SillyTavern's ☰ and wand menus.
  - **Draft helper** (built in from the Draft Enhancer extension; Settings → Pocket Tavern → Draft helper):
    - Supports three prompt modes for broad model and preset compatibility: **Smart** (default — runs through SillyTavern's Impersonate with preset-safe prompt hygiene that strips duplicate impersonation prompts, strips trailing synthetic assistant prefills, and enforces strict role alternation, and automatically falls back to Clean mode if a preset conflicts or refuses), **Follow preset** (Impersonate only), and **Clean** (bypasses heavy RP presets and trackers completely via SillyTavern's `generateRaw` with a lean character, persona and recent-chat prompt). The result lands in the message box already cleaned of reasoning, trackers, prose-wrapper tags and status blocks, and nothing is sent until the person sends it.
    - **The three do different work.** **Enhance my draft** keeps your text as the message: your actions and lines stay, polished and filled out (a line grows to a few sentences; a long draft is polished, hardly longer). **Write for me** writes the message itself, in its own words: what you typed is only the idea of what should happen, never text to tidy up; with an empty box it decides what comes next. **Continue my draft** adds only what comes after your text. Enhance and Continue with an empty box say to type a draft first, or to use Write for me; they never write from nothing themselves.
    - **Length** is asked for as paragraphs and words (Short: one paragraph of a few sentences; Medium: one or two; Long: three to five), and a fixed Length holds whatever length the chat's messages have. Flexible follows your draft (Enhance) or how long that side usually writes (Write, Continue). A reply far longer than a fixed Length is cut back at a sentence or paragraph end near its top. When a fixed Length cannot fit the Response length, Clean mode asks for the room it needs for that request; through the preset, a warning says once per visit to raise Response length or pick a shorter Length. When Enhance must grow a short draft to a long Length, it grows by detail, not new events.
    - **Result bar**, right above the message box while a result is fresh: ‹ 2/3 › (earlier results, last 8), **Keep**, **Regenerate**, **Refine**, **Discard**, and a quiet word-count pill (`{n} words`), as 44px pill buttons in one row that scrolls sideways when narrow. While working, a single busy pill shows the exact task ("Enhancing draft…", "Continuing draft…", "Writing as {name}…", "Refining…", "Thinking…") with **Cancel** — without duplicating "Writing…" in the message box placeholder or triggering the character typing pill. It goes away on Keep, Discard, sending, or switching chats.
    - **Refine** opens a sheet: Shorter, Longer, More dialogue, More detail, More emotion, More dramatic, Simpler wording, Fix grammar & flow, and a field for your own change.
    - Shortcuts in the message box on desktop: `Alt+E`, `Alt+W`, `Alt+C`, `Alt+Z`. Slash commands: `/enhance-draft`, `/write-for-me`, `/continue-draft`.
    - **Big presets** (trackers, status panels, HUDs, reasoning sheets, macro-driven presets like Sola): the note goes last in the prompt, in place of SillyTavern's empty-message filler. The draft is written with the preset's craft, as a reply would be: its prose, voice, world, content and jailbreak rules stay, before and after the chat. What is taken out is only what cannot fit a message from the player: parts for the reply's look and add-ons (HTML, CSS, colours, headers, HUDs, trackers, status panels, story sheets and reviews, planning or thinking steps), the preset's word count, and, when writing as you or the narrator, only the sentences that forbid writing you. A section the preset names for such add-ons goes, but rules inside it about fiction, consent or the preset's own "truth" are kept. Card, persona, lorebook, Author's Note and chat text is never touched. SillyTavern's impersonation prompt is kept (it goes in the note when writing as you; it is left out when writing as someone else). **Preset rules after the chat** (Model compatibility): **Keep what fits a draft** (default, as above), keep all, or leave all out. The note asks for one message for the player and to ignore the preset's rules about who may be written: when writing as you, it says plainly that this is your message and not the character's reply, and that rules to write only the character do not apply to it. With Chat Completion (and in Clean mode) the message is asked for between `<pt_draft>` markers: only what is between them is kept, so a preset's HTML or CSS header, HUD or tracker around it goes, and the request stops as soon as the closing marker arrives (sooner, fewer tokens). A reply that comes back as the other side's message (it starts with their name) or that only repeats the last message is tried again (Smart mode: in Clean mode); if every try does that, the last one is shown with a warning, never sent by itself. A script that goes on into the other side's turn (`\nSeraphina: …`) is cut there. Clean-up then takes off what such presets add anyway: HTML scene headers and HUD blocks, one-line `a | b | c` headers, review or tracker sheets, status panels after the text (emoji or bold-label lines, fenced blocks), kinetic tags like `<shake>`, braille blanks and zero-width characters, and a `**Name:**` label for any group member. While a block is half-written it shows "Thinking…" instead.
    - **In a group,** the draft is written with the member being written (or the one who spoke last) as SillyTavern's Impersonate character, so their card and `{{char}}` are in the prompt. Clean mode includes every member's card (the one written longer), the persona, the lorebook entries the recent chat triggers (SillyTavern's own scan, nothing activated), and the Author's Note.
    - Its settings page has the groups General, Writing, Model compatibility, Instructions and Clean-up, then **Preview the note** and **Reset to defaults**. Settings saved by the Draft Enhancer extension are taken over the first time.
      - Every setting there changes what is sent or what comes back; one that does nothing in the current setup is hidden (the result bar while **Send automatically** is on, the preset rules in Clean mode, Keyboard shortcuts on a phone), and a field sits right under the choice it belongs to (Language name under Language).
      - Clean mode's prompt never mentions a preset. Compact instructions keep the voice sample (shorter) and "do not repeat". Your own instruction gets `{{voice}}` too, and the `<pt_draft>` markers are still asked for after it; **Insert the built-in instruction** gives the built-in note with macros (`{{last}}`, `{{rules}}`, `{{voice}}`, …), never the open chat's text.
      - Preview the note shows what would be sent: in Clean mode the whole prompt with its lorebook entries; otherwise the note, after the preset's impersonation prompt when writing as you.
      - With "Remember Writing as" off, the + menu still steps through every group member (for this visit). Undo belongs to its chat: another chat starts empty. Your edits to a result are kept when you Regenerate, Refine or step with ‹ ›.
    - While the Draft Enhancer extension itself is installed and on, the built-in one stays off (its settings page says so), so nothing runs twice.
  - **Voice input** (Settings → Pocket Tavern → Voice input):
    - Speech-to-text microphone button in the message box supporting both **Browser voice** (instant live Web Speech API streaming, zero API key) and **Whisper API** (OpenAI, Groq, or local `/v1/audio/transcriptions` via `MediaRecorder` with device-only `localStorage` API key and automatic chat-context `prompt` injection).
    - **Chat-context accuracy:** extracts active character names, group members, persona name, lorebook keywords, and recent turns to automatically restore misheard fantasy/proper names offline (single-word and split two-word names), optionally converts spoken punctuation and RP cues (`comma`, `period`, `new line`, `open quote`, `start action`), and offers one-tap or automatic **AI context polish** via SillyTavern's `generateRaw` to fix homophones, grammar, and RP formatting without altering meaning.
    - **Voice bar** above the message box (mutually exclusive with the formatting bar via `html.pt-voice-open`): shows live audio level, tabular elapsed timer, live interim transcript, **Stop** and **Cancel** while listening; quiet busy dots while transcribing or polishing; and **Polish with context**, **Undo**, and **✕** right after insertion. Supports both **Tap to talk** and **Hold to talk**, optional silence auto-stop, and optional auto-send (off by default).
  - **Quick replies:** one row of chips above the field that scrolls sideways.
  - **Extension buttons** that fit cleanly beside Send stay (one at most, such as Guided Generations as a single button). Everything else goes into `+`.
  - **Floating** (default) floats over the chat with a fade behind it. **Docked** sits flat along the bottom edge: on a phone the field is on its own row between your persona and Send, under the tools; on desktop it is one bar across the whole chat area (beside the rail and panel), with your persona's picture, the field, the tools and Send on one row in the chat column's width. Docked, the field shows the focus, not the box.
  - At 320px wide every tool keeps its 44px hit area.
- **Message editor:**
  - Phone: full screen, with ✕, title, and Save.
  - Desktop: in place, with Cancel and Save under the text.
  - Unsaved changes ask before closing.

### Scene view (the chat as a scene)
Another way to read and play the open chat: the character on screen, and the story a few lines at a time above the message box. **Scene view** in the chat's ⋯, under Story; while it is on, that row and a button in the header say **Show as chat**. It is kept with the chat (`chatMetadata.pocket_tavern`), so a chat that is a scene opens as one.
- **Behind:** the chat's background picture when one shows; else the character's own picture, large, out of focus and darker.
- **The character:** with SillyTavern's emotion pictures, the one for the mood SillyTavern gave the reply (its fallback, then neutral, otherwise). With one picture only, that picture fills a phone, and stands at full height with soft sides on a computer. A new picture fades in over the old one. In a group on a computer the one who speaks is in the middle, up to two others who spoke lately stand further back in less light; a phone shows only the one who speaks.
- **The panel** is one piece with the message box: `--pt-bg` at 93%, the radius of cards, the name in the accent, then two to five lines at the chat's own text size, font and colours. It is cut between sentences, never inside a quote; a list, code or a picture stands alone.
- **Going on:** tap or click anywhere on the scene, Space or →; ‹ or ← goes back, into earlier messages too. A dash for each part shows how far you are (more than ten: "3 / 20"). At the end of the newest reply **Another version** takes the place of "Tap to go on". A new message starts at its first lines, and while it is written the last lines grow and say "Writing…".
- **The header** keeps its place and buttons, on a shade of `--pt-bg` that fades into the picture. Focus mode works as in a chat.
- **When the messages themselves are needed** (Search this chat, a saved moment, editing, Delete messages) the chat shows by itself, and the header's button goes back to the scene.
- **Its settings** (Settings → Pocket Tavern → Story tools): Open every chat as a scene (a chat turned back stays a chat), Button in the header, How much at a time, Text size, Behind the character, Others beside them. The **Scene view** switch takes it out of every menu and shows such chats as chats.
- **Never:** a second message box, moods guessed by Pocket Tavern, or anything written to the chat. The chat stays under it, unseen, so SillyTavern and extensions go on working with it.

### Story (a chat's own page)
Opened from the chat's ⋯. It answers what a reader asks after time away: where was I, what did I love, what else did I try. On a phone it covers the chat and ‹ goes back to it; on desktop it is in the panel beside the chat, where no rail icon is lit for it. One segmented control under the title: **Recap | Memory | Moments | Map**. It opens on the tab you left it on.
- **Recap:** "The story so far" in `--pt-text-md` with 1.6 line height, 62 characters wide at most: this is text to read, not a row. Under it one quiet line saying how fresh it is ("Up to date", "12 messages since then", or that SillyTavern's Summarize wrote it), then **Update** (adds what is new; **Write again** when nothing is) and **Edit** (the text becomes a field, with Save and Cancel). With no recap yet: two sentences on what it does, and **Write the recap**, the page's one primary button.
  - It is written only when asked. It uses the AI you are connected to, without the preset, and never reaches the chat or the character.
  - A long chat is read in parts, and the line says which ("Reading messages 1 to 120 of 360…"), with **Stop**. What is finished is kept.
  - It is saved with the chat through SillyTavern (`chatMetadata.pocket_tavern`), so a renamed chat keeps it and a new path starts with it. When there is none, SillyTavern's Summarize text for the chat shows instead of asking for a second one.
  - Then **Latest moments** (three) and **In numbers**: words, reading time, messages on each side, average reply, your share.
- **Moments:** the messages you saved, in story order: the words (two lines), who and which message, ✕ to remove. Tapping one shows it in the chat, loading older messages if needed. An empty tab says how to save one.
- **Map:** the chat this story started in and every chat that branched from it, as a tree, a row each. The title is the name someone gave the chat, or else the first words written on that path; under it the message it left from and how many it has. The way to the open chat is drawn in the accent, everything else in `--pt-line`, and the open chat says **You are here**. Tapping a path opens it. **New path from here** is SillyTavern's own Create branch on the last message. The tree is read from SillyTavern's chats each time; Pocket Tavern stores none of it.
- **Its settings** (Settings → Pocket Tavern → Story tools): the recap's Length, Language and Your notes for the recap; Moments, Map and In numbers on or off. With one tab left there is no segmented control. The **Story** switch takes the page, Save moment and its menu rows away; what was saved stays with the chats.
- **Never:** a timeline of dates, cards behind the rows, or a second place for any of this: Pinned messages and Chat insights became this page.

### Playing along (Memory, Right now, What happens next, Texts)
Four helpers for the open chat. Each has one place, one icon, a switch and a page of settings (Settings → Pocket Tavern → Story tools). What they keep is saved with the chat through SillyTavern (`chatMetadata.pocket_tavern`), so a renamed chat keeps it and a new path starts with what was true there.
- **They cost requests, so people choose.** Out of the box nothing is ever asked by itself: opening a page, a sheet or a chat costs nothing, and until one of these is used nothing extra goes with a reply (`tests/e2e/play.mjs` counts the requests). The AI reads along, and thinks of ideas, only when a button is pressed. "Every few messages" and "After every reply" are a choice in each one's settings, and in its empty state. By itself it is quiet: no toast, no spinner in the chat, and it gives way the moment a reply starts or something else is asked. Memory and Right now share one request when both are due.
- **Memory** (brain) is a tab of Story: **Recap | Memory | Moments | Map**. Found things wait on top, "2 new things to remember", each a row with ✓ and ✕, then **Keep them all**. What is kept follows in three groups: **People**, **Promises and secrets**, **What happened**; a row is the name (people) or the sentence, and under it the message it came from, which opens it. Tapping a row edits it where it stands, with Save, Cancel and Delete. **Look for more** is under them, then **Write one yourself**, **Bring from another chat** and how often the AI reads along, as rows.
  - Above the message box one line says when something waits, with **Look**, **Keep** and ✕. It is the only thing that comes to you by itself.
  - What came from a message goes when that message is deleted or gets another version. What you wrote or changed yourself stays. A path that left earlier does not know what came later.
  - Every reply is reminded of it, within the room you set; when there is more, what fits the last messages goes first.
- **Right now** (map pin) is a quiet strip at the top of the chat, flush under the header: place and time on the first line, who is there and how you are on the second. It shows only when there is something to show; the chat makes room for it and keeps its place. Tapping it, or **Right now** in the chat's ⋯, opens the sheet: Where, When, each person, You, What you carry, Between you, each a field that saves as you leave it. A line says how old it is; after the messages you set, the AI is no longer told, and the line says so. Hidden in Scene view and while a message is edited.
- **What happens next** (dice) is in the message box's ＋, under Write. A sheet with **I do | The story does**, three ideas for each as rows (two to five words, then one sentence), and **Other ideas**. What you do goes into the message box, for you to change and send. What the story does happens at once, in the next reply only, and leaves nothing in the chat. **The story does** also has chips that are always there (Trouble arrives, A quiet moment, Later that day…). One line at the foot takes your own words.
- **Texts** (speech bubble with dots): a page of its own, "Texts", opened from **Text {name}** in the chat's ⋯. It is a guest of the chat, like Story. On top the picture, the name, and "Knows your story up to message 48"; then the bubbles, theirs on `--pt-surface` at the start, yours on the accent at the end, one tail-less shape with the radius of cards; three dots while they type; the field at the foot. In a group, the members are chips at the top. Tapping a text offers Copy, Another answer (their last ones) and Delete.
  - The story knows about the texts, and they know the story; the texts never become messages of the chat.
- **Never:** scores, hearts or bars for feelings, pop-ups over the chat, anything written into the chat that people did not send.

### First start
Three small steps for someone new, on a screen of its own: **1 Your AI**, **2 You**, **3 Who to meet**, then **Start talking**. The steps line is the assistant's guided page's.
- **It comes by itself once**, and only where SillyTavern was never set up: no AI that can answer, no saved key, no more characters than it came with, and Pocket Tavern never opened before. People who already use SillyTavern never see it. It is always in **Settings → About → First steps**, and behind **Help me connect** on the AI page while nothing is connected.
- **Nothing is required.** ✕ closes it for good, **Later** skips the AI, and every step can be gone back to.
- **Your AI:** three ways, each a row that says what it is: **I have a key** (paste it, the service is recognised by the key's look, and can be picked by hand), **It runs on a computer** (looks for the usual programs, or takes an address), **I don't have one yet** (what there is, what it costs, and who can read what you send, said plainly; no prices or limits in numbers, they change).
- **"Ready" means it answered.** Some services list their models to anyone, so a key counts only after the AI gave one word back. What went wrong is said on the page, not in a toast, and says what to check.
- It connects through SillyTavern's own connection screen, picks a free model where SillyTavern would start on a paid one, and turns on SillyTavern's **Auto-connect to Last Server**, so the AI is still there tomorrow.
- **Who to meet** shows who is there as cards, one chosen. Make, file and link are rows under them.
- Phone and desktop are the same column, 592px at most.

### The assistant
One helper for everything people do with the AI: characters, personas and lorebooks, new ones and those they have; how the AI plays the open chat; and how the AI itself is set up. It has one icon (the robot), one name and one place for its settings, wherever it is opened. What writes for the story (Draft helper, What happens next, Texts) or keeps it (Memory, Story) stays where it is: the assistant says where that is and does not do it too. There is no second way to do the same thing: small changes are cards in a talk, something whole is made on the guided page, and each leads to the other.
- **The talk** (`pt-assistant`) is about one thing: a lorebook, a character, a persona, the open chat, or how the AI answers, named at the top. It is a guest of the place it was opened from: that place stays lit (on the rail its own button is lit instead) and ‹ goes back to it, or to the chat when nothing was open. **First page** (the house) leads from there to everything else.
- **Home** is the same page about nothing yet: **Make something new** (three tiles: Character, Persona, Lorebook), **Work on one you have** (the same three as rows, each a list to pick from), **Better replies** (**This chat** while one is open, and **How the AI answers**), **Not finished** (what was started and not saved), and the field, for those who would rather say it. It knows people's things by name only; what is in one is read once it is opened. Back from something opened here returns here.
- **It opens from** **Ask the assistant** (a character's ⋯ on their page and in the list, Personas' ⋯ for the persona in use, a lorebook and its entries, the + menu of an open chat, and the robot in the header of the API, Presets and Formatting pages), and its home from the **main screen**: the robot at the end of the Chats header on a phone, and **Assistant** at the foot of the rail on a computer, where it is there beside a chat too. Its home is also in Search everything and in its settings. **Make with the assistant** (Characters' ＋, Personas' ⋯, Lorebooks) goes straight to the guided page.
- **It changes nothing by itself.** Each change it proposes is a card: what it does and to what, then what would be different (the new marked, the old crossed out), and **Accept**, **No** and **Edit**. An accepted card has **Undo**; a refused one closes to its name and can be decided again. Undo never throws away what you wrote after accepting.
  - **Accept all** leaves out what takes much away: deletions, a text cut by half or more, and a name that is there already. Those are accepted one by one, and a card says why.
  - **Something new** is a card too, with the idea and **Start with this**, which opens the guided page with that idea. If one was started already, it asks first. **One you have**, asked about on the first page, is a card with **Go on there**; your words come along.
- **It asks the AI only when something is sent:** the words in the field, a suggested start, Go on, Try again or Answer again. Send turns into Stop while it writes. It never writes to a chat, and never sees a key.
- **Chips over the field** choose what goes along: **Only talk** (no cards), and with a chat open **Read the chat** and **Read the character**.
- Only Send and Accept all wear the accent; a card's Accept is a plain button, so ten cards stay calm. Each talk stays in this browser under what it is about, follows a new name, and goes when that is deleted; **Start over** asks first.
- **With a character or a persona** it reads every part whole. A card is one part with its whole new text, another opening, or an opening to take away. **Go through it part by part**, over the talk, opens the same one on the guided page.
- **In a lorebook** a card is an entry: new, changed or deleted, with its keywords, folder and settings. An accepted one has **Open it**. **It says what it read:** the entries that fit go whole, the others by name, and it may ask for more; "Read 12 of 40 entries" opens which ones, and why. A change to a text it had not read cannot be accepted. A chip shows the entries it was asked about.
- **With the open chat** it helps with how the AI plays, never with what comes next: why a reply came out as it did, how to stop what bothers you, and what happened so far.
  - It reads the characters in the chat, your persona, the recap and memories there are, the Author's Note, how the AI is set up, and as many of the latest messages as fit. The chips for the chat and the character are not shown: it always reads both.
  - **It looks for the cause first** and proposes the smallest change where it belongs: a rule for this chat in **the Author's Note**, a setting, or **Go on there** for the character, persona or lorebook that causes it.
  - **The Author's Note is a card** like any text: the new marked, the old crossed out. Accept writes it in SillyTavern's own note, and turns the note on when its frequency was 0; Undo puts both back. When the character's own note is used in place of the chat's, the card says so and cannot be accepted.
  - It never writes, changes or sends a message. When another chat is opened beside it, the talk goes along to that chat's own.
- **On the AI's pages** (API, Presets, Formatting) the robot in the header, beside the search, opens a talk about how the AI answers. It is told the API, the model, whether it is connected and the settings of the page it came from, never a key or an address. Its settings are cards like all others, and **Read the chat** lets it see what is wrong with the replies.
- The first page has no name to show, so **Start over** and **Assistant settings** share the line of its first heading.
- **On its first page, in a chat and on the AI's pages it also knows the app** (the guide): how something works, where it is, and every setting.
  - **It looks before it answers.** It never answers from memory about names and places: it looks up the settings and the guide (`docs/guide.md`) by words, and gets only what matches.
  - **A setting is a card:** its name, where it is, how it is now and how it would be, with **Accept**, **No** and **Show it**. Accept presses the same control people press; **Undo** puts it back, with anything that changed along with it, unless you changed it since. **Show it** opens its page with the setting marked for a moment, and Back returns to the talk.
  - **Some things only people change;** the assistant can only show them: everything on the API page, extensions' own settings, presets and templates, every text field, the app's language, buttons that do something (import, reset), App navigation, where Pocket Tavern runs, and the assistant's own switch. It is never told what is in a text field.
  - **Finding a setting takes no AI:** a few words in the field of the first page list the settings that match right over it; a press opens one. Search settings and Search everything find the same ones, Pocket Tavern's own included, and Search settings offers **Ask the assistant** when nothing matches.
- **Its settings** (Settings → Pocket Tavern → Assistant, the gear on its page, and **Change what new ones start with** on the guided page):
  - The switch, which takes it out of every menu, and **Open the assistant**.
  - **Where it is:** On the main screen, With characters and personas, In lorebooks, In chats, On the AI's pages, With the app and its settings. Without the last one it is not on the AI's pages either.
  - **What it knows:** Who is asked (a connection profile), How much it reads, Always mind.
  - **New ones start with:** Length, Layout, How the story is told, Past or present, Actions and speech, Entries in a new lorebook, Write the note and the tags too, Language.
  - **How the AI writes:** Make a plan first, Second look (When something is off, Always, Never), Words and phrases to avoid.
  - **While you make one:** Give me ideas, Check it over, Try them out, Picture. What is off is not shown anywhere.
  - **What the AI is told:** a row for the writer and for each part, "Yours" at the end of one you changed. It opens a page with your own instruction (**Insert the built-in instruction** to start from ours), about how many words, and **Back to the built-in one**.
  - **Reset to defaults** at the foot.

#### Making something (the guided page)
One page (`pt-create`) for making, and for improving, a character, a persona or a whole lorebook, step by step.
- **Something new goes in three steps**, named in a line at the top: **1 Idea**, **2 Plan**, **3 Character** (or Persona, Lorebook). Each finished step can be pressed to go back to it; nothing is lost by going back. There is no plan when **Make a plan first** is off. There is one main button at the foot, and it always says what happens next: **Make a plan**, **Write it**, **Create character**.
- **Beginners see little.** The idea step shows the idea, **Give me ideas**, and one main button; everything finer is in one fold.
- **1 Idea:** which kind (**Character | Persona | Lorebook**), **What is your idea?** (a text area; notes or a whole text can be pasted), **Give me ideas** (three to pick from, close to what is already typed), for a lorebook how much (**6 entries | 12 entries | 20 entries**), and for a persona or lorebook with a chat open **Fit it to {name}**, on at first, which lets the AI read that character's card and the story's recap. The page's one fold, **Feel, length and more**: the feel, the length, with headings or as running text, who they are to you, how the story is told, whose world they share, what to mind, the language, which parts, and for lore the lorebook it goes in. At the foot **Write it myself** and **Make a plan**.
- **2 Plan:** what the AI decided before it writes, as short lines people can change where they stand. A character: name, in a sentence, looks, what made them so, what they want, fear and hide, what does not fit together, how they talk, what is theirs alone (a habit, a thing, a place), you and them, how it begins. A persona: in a sentence, looks, what people notice, what others know, good at, bad at. A lorebook: its entries, each a name and what it is, to change, add or remove; the first is the overview, which the AI always knows. **Say what to change** changes the plan, **A different plan** makes another, **The plan before** brings the last one back. Every part is then written from the plan, so they agree.
- **What is written follows a standard**, kept in `src/features/create-prompts.ts`. It comes from SillyTavern's own documentation and what card writers agree on:
  - **Every part has one job**, and nothing is said in two of them. Who they are: facts, under headings. Personality: how they act, each trait with what it looks like, a contradiction, what they do under pressure and with you. What is always true: the standing situation, never the first scene. How they talk: example lines, which teach a voice better than any description. First message: it sets length, style and point of view for the whole chat.
  - **Exact before pretty.** Things that can be seen, done or said; plain words; what the AI cannot guess. No lists of adjectives, no worn-out phrases, no backstory that changes nothing today.
  - **Nothing speaks, acts or feels for the player**, and the first message ends on something to answer, not on a question about what you do.
  - **A persona** holds only what others can see or would know. Its secrets and feelings are the player's to play.
  - **A lorebook entry** makes sense alone, names its subject in the first sentence, says what it means for a scene, and is short. Its words are what people would really type, names and nicknames, never words so common that it always comes up. A secret gets an entry of its own.
- **A second look** (`src/features/create-faults.ts`): each part is read again on the device for what usually goes wrong: worn-out phrases, acting for the player, a first message without speech, too few example lines, missing headings, far too short or too long. Only when something is found is the AI asked once more, told exactly what; the better of the two is kept. The state line says "Reading Personality again…".
- **The page of the thing itself:** the picture (tap it: **Choose a picture**, **Draw one** when SillyTavern's Image Generation is there, **Take it away**), the name, a persona's title, and about how many tokens it takes. Then its parts as rows, all in one list, one open at a time in its place: a character has Who they are, Personality, What is always true, How they talk, First message, any number of **Other openings**, Note for others and Tags; a persona has one part, always open, and a new lorebook has its entries, each with its name and the words that bring it up. A row shows the start of its text, and at its end what happened to it: words, **New**, **Changed**, or a spinner.
- **Drafting writes every part in turn**, each knowing the ones before it. The first part is open to read while the rest are written. The bar at the foot says which one ("Personality, 2 of 5") with **Stop**; what is finished stays. **Fill in the rest** writes only the empty ones.
- **An open part:** the text, then ‹ 2 / 3 › to step through its versions (the last ten; version 1 of one you have is always how it was), its words, and **What changed**, which shows the words taken out struck through and the words put in marked. Then **Again**, **Shorter**, **Longer**, **Livelier** and one line to **say what to change**. With words selected in the text, a change is made to those words only, and a line says so.
- **Improving one you have** starts with **What should be better?**: chips (**All a good one has**, on at first, which holds the text against the standard and adds what is missing; Livelier, Clearer, More detail, Shorter, Fewer clichés, Fix mistakes), a line for your own words, and which parts, folded away. **Improve it** rewrites those parts, keeping the facts and the way the card is written. Nothing is saved: **Save changes** writes only the parts that differ, and **Save as a new one** keeps the old one as it was. Its name is not changed here (More actions → Rename does that with its chats).
- **Before you save** (character and persona): **Check it over** lists what an editor would mark (something is missing, it contradicts itself, it speaks for you, it says nothing), each with **Fix it**; **Try them out** opens a line to say to the character and what they answer, which no chat ever sees.
- **The button at the foot** stays in reach while the page scrolls: **Create character**, **Save persona**, **Save lorebook** or **Save changes**. It is the only thing that saves. Then the character's page, Personas or the lorebook opens.
- **Names, never macros:** people read "Old Marrick" and their own name; `{{char}}` and `{{user}}` are put back as they type, so the card works for anyone. Other macros a card holds are kept as they are.
- **Nothing is lost:** each new one, and each one you have with changes, is kept in the browser until it is saved or you choose **Start over** (**Put it back as it was** for one you have).
- The AI is asked only when you press something, without the preset, and nothing reaches a chat. SillyTavern makes and saves everything itself (its new character form, `/char-update`, `/persona-create`, `/persona-update`, its lorebook save).

### Character page
- **Top:**
  - Picture (96, SillyTavern's shape) and name (`title`). The header says "Character".
  - Beside the name: ★ (favourite) and ⋯ (Ask the assistant, Export, Duplicate, Lorebooks, External media, then Delete in red). ★, Export, Duplicate, Lorebooks and Delete act on that character directly, through SillyTavern's own functions, so their chat stays shut. Only External media needs their chat, which then opens first (with a short note saying so).
  - A short about (creator's note or description, with its line breaks), clamped to three lines with "More", which shows all of it.
  - Under the name, who made the card ("by …").
- **Actions:** **Chat** (primary, opens the latest chat), **New chat** and **Edit** (secondary), on one row. On a phone only Chat has an icon, so they fit in every language. In the editor itself, the card's own buttons are **Chat**, **New chat** and **Recent chats**, also while a group chat is open (they are hidden only while a character is being created, or while the group's own page shows).
- **A group's page** (SillyTavern's group editor, restyled): its tools are labelled tiles in one row of four, 56px tall: **Overrides**, **Favorite**, **Media**, then **Delete** in danger red (Picture and Create when they apply); SillyTavern's Back is hidden. Its switches (self responses, auto mode, muted sprites) follow full width (issue #44: the tools once filled the panel as giant squares on desktop).
- **Connections:** a **Lorebook** row with their lorebook. It opens a menu: **Open the lorebook** (when they have one), **None**, then every lorebook with ✓ on theirs, and a filter field over more than 8, then their **Tags** as chips; a tag opens Characters showing only that tag.
- **Chats:** every chat with this character as chat rows (the chat's name, its last message, how many messages), newest first, with a filter field when there are more than eight. No ⋯ and no picture: every row is theirs.
- **Nothing changes** until the user picks something.
- **Where it opens:** on a phone, as a pushed page. On desktop, in the panel, with the chat staying beside it.

### Characters list
- **Toolbar:** one row: the search field, **Filter** (a count badge and the accent while anything is filtered), **Sort and view**, and `+` (accent; new character, imports, new group, Select several).
- **Filter** opens a sheet: **Show** (Favorites, Groups, Folders) and **Tags** (every tag, with its colour). Each row shows Any, Only or Hidden, and a tap moves it on (SillyTavern's own three states, through its own hidden buttons). Then **Edit tags** and **Clear all filters**.
- **While anything is filtered:** a row of chips under the toolbar, one per filter (a hidden one struck through), each removed with a tap, and **Clear**. SillyTavern's "N hidden" note is a quiet line under the results.
- **Sort and view** opens a sheet: **Show as** (Grid, List), then **Sort by** (SillyTavern's orders), then **Characters on one page** (SillyTavern's page size).
- **More than one page:** the page row (Components → Page row) under the list. With one page there is no row.
- **The list starts with** **Favorites** (characters and groups as small portrait cards, 88px wide at 2:3, in a row that scrolls sideways: the picture fills the card and the name sits on the neutral photo scrim, like the grid's cards; a character opens their page, a group its chat) and **All characters** with the total in a count pill right after it. Both headings start where the cards start. While searching or filtering, the header reads **Results** and Favorites step aside. SillyTavern's own favourites row and filter buttons stay hidden.
- **Grid:** picture cards (2:3, name at the bottom); a favourite wears a gold star in a dark 24px circle at the top end corner. On desktop a card lifts and its picture leans in under the mouse.
- **A card's menu:** a long press (finger, 0.5 s) or right click (mouse) opens it: Open their page, Chat, New chat, Edit, Ask the assistant · ★, Lorebook, Duplicate, Export, Select several · Delete.
- **Select several** (from `+`, or from a card's menu with that card chosen already): every character wears an empty ring at the top start corner; a tap fills it with ✓ and frames the card in the accent (in the list, a ring before the picture and the pressed surface). Favorites step aside, groups are dimmed, folders still open. A bar under the list, the same as a lorebook's Select entries: how many are chosen, **All** (everyone the search and filters show, on every page; again for none), **Done**; then **Tags · Favorite · Duplicate · Persona · Delete**, each with its name under its icon.
  - The choice stays through a search, a filter and a page turn. On a computer Shift takes a run of cards.
  - **Tags** is a sheet with every tag and how many of the chosen have it; a tap gives it to all, or takes it off when all have it. **New tags and import** opens SillyTavern's own window.
  - **Delete** asks with their names (three, then "and 12 more") and a box for their chats, unticked as in SillyTavern. Duplicate asks too. Tags and Favorite keep the choice; the others end the mode.
  - Done, Back and Escape leave it, and so does going anywhere else: the mode never goes on unseen. SillyTavern's own select mode (a card held for 2.5 s) is turned into this one.

### Character editor
- **Where:** full screen on a phone, the widened panel on desktop. Header: ‹ (back to the character's page when it was opened from there, else to the list), "Edit character" or "New character".
- **Top:** the picture (96, SillyTavern's shape) at the start; beside it the name and **Chat** (primary) above **New chat** · **Recent chats**. The card's tools as labelled 56px tiles under them, four to a row in two rows, **More** and **Delete** last (More is SillyTavern's More... actions: rename, convert to persona, link to World Info, import card lore, settings overrides, replace or update, tags, welcome page assistant, gallery).
- **Opening it:** Edit fills SillyTavern's form for that character first, then the page opens straight on the editor: the Characters list never shows for a moment before it, and SillyTavern's own fade between the list and the editor is off (the page's own motion is enough).
- **Fields:** SillyTavern's own form, restyled, in three segmented tabs:
  - **Description**
  - **Greetings** (first message and alternates)
  - **Details** (creator's note and tags)
  - SillyTavern's Advanced definitions (personality, scenario, examples, prompt overrides) stay in its own popup, opened by the labelled **Advanced** button: showing them as a tab would mean moving SillyTavern's nodes (AGENTS.md → Rules, 4).
- **Saving:** changes save as you type, through SillyTavern.
- **Editing without opening the chat:** SillyTavern's form is filled for that character, and saves go to it. ★, Duplicate, Delete and the character's lorebook act on that character directly, through SillyTavern's own functions (its favourite toggle, `duplicateCharacter`, `deleteCharacter` after a question, `writeExtensionField`), so its chat stays shut. Everything else works on that character too, and its chat never opens (`src/st/character-actions.ts`): linked personas and pictures from the web as Pocket Tavern sheets that write SillyTavern's own settings for that character; and in **More actions**, Rename (SillyTavern's rename endpoint, then the places that keep the old file name: tags, the character's extra lorebooks and Author's Note, group members, `CHARACTER_RENAMED`, and on request the name in past chats), Convert to persona, Link to World Info, Import card lore, Link to source, Replace / Update, Import tags and Welcome page assistant, each through the SillyTavern function or endpoint its own handler uses, given this character. Unsaved edits on the card are saved to it first. What belongs to a chat, not the character (Chat lore, the chat's settings overrides) and extensions' own items (the Gallery) are left out while the card is shown without its chat. Never point SillyTavern's current character at another character without opening its chat, or the open chat saves into the wrong folder.

### Lorebooks
- **Top:** **Global lorebooks**, a picker row showing how many are on ("3 of 17"); it opens the lorebook multi-picker. With the Easy lorebook picker switch off, it opens SillyTavern's own list instead. Then **Activation settings** (SillyTavern's scan depth, budget and the rest, as a page), **New lorebook** and **Import** (SillyTavern's own buttons).
- **Below:** every lorebook as a row, which opens its page. Its second line says who uses it: every chat, and the characters and personas it belongs to (three names, then how many more). More than 8 lorebooks get a filter field, which looks at those names too. With Advanced editing they can be put in folders, shown as groups. **New lorebook** asks for a name and opens it.
- **A lorebook** (`pt-lorebook`) is Pocket Tavern's own page:
  - **Top:** **New entry** (primary), ⋯. Under it search, **Select entries** and the sorting (icons), then filter chips with how many each has; a filter that would show all or none is not there. **Never used** finds entries that are on with no text, or with nothing that could bring them in.
  - **An entry is a row** with its name (its title, else its keywords), two lines of what it says, what brings it in (pin **Always**, key and the keywords, brain **By meaning**) and its switch. Off sets the name back; it never fades the row. Never used turns that line `--pt-warn`.
  - **Select entries** (or Ctrl/⌘ click) turns rows into ticks, with a bar at the foot: how many, **All**, **Turn on**, **Turn off**, **Move**, **Delete**, **Done**. **Change the order** (⋯) shows names with a handle to drag; the arrow keys on a handle do the same.
  - **⋯:** Try it, Change the order, Name those without a name · Advanced editing, Lorebook pages settings · Rename, Duplicate, Export, SillyTavern's editor, then Delete in red. What is done to a whole lorebook presses SillyTavern's own buttons.
- **An entry** (`pt-lore-entry`) is one calm page in the order people think: **Name** and **On**, **What the AI reads** (full screen, about how many tokens), **When it is used** (**Keywords | Always | By meaning**, one line about the choice, the keywords as chips), **Where it goes** (place, depth when it is inside the chat, order). Everything else is under **More**, a row for each part that says what was changed in it: Keyword rules, Also search in, Who and when, Chance and timing, One of a group, Chain and budget. Each opens a page (`pt-lore-part`). Then Duplicate, Move or copy, Delete.
  - No SillyTavern abbreviations (↑Char, @D, AND ANY): every choice says what it does, in one place (`src/features/lore/fields.ts`), used by the page, the table and changing many at once.
  - It saves by itself: typing after a pause, everything else at once. Changes are played onto a fresh copy, so what another extension saved meanwhile stays.
- **Advanced editing** (off by default; ⋯ or Settings) shows more without changing where things are:
  - An entry has four tabs, **Text | When | Where | Links**, with every choice open in them. **Links** lists the entries its text brings in, and those that bring it in.
  - **List | Table**: the table has one choice per column, changed in its cell; a column's name sorts; ⋯ → Columns chooses them. The name stays first.
  - **Folders** for entries (kept in the entry, so they go where the lorebook goes) and for lorebooks (kept in Pocket Tavern's settings).
  - Selected entries can also be **Changed**: one choice for all of them; or put in a **Folder**. ⋯ → **Number them by this list** turns the list's order into Order.
  - On a computer **Whole width** gives the page the chat's place too; in the list an entry then opens beside it.
- **Try it** (`pt-lore-try`): a text, or the open chat, and which entries it brings in, each with why (the keywords, or the entry that brought it in) and what still depends on chance, a group or the chat's length; the ones not used are folded, each with why not. It follows SillyTavern's rules and never asks the AI.
- **The assistant** works in a lorebook too (The assistant → In a lorebook): its button beside New entry, **Ask** in the bar of selected entries, and an entry's **Ask the assistant**.
- **Settings** (Settings → Pocket Tavern → Lorebook pages): the pages themselves, Advanced editing, what a row shows and the sorting, and where new entries start.
- **SillyTavern's editor** stays one press away (⋯) for the buttons other extensions add to it, and takes over when Lorebook pages is off. When SillyTavern or an extension opens it by itself while the pages are on, the lorebook's page shows instead. In it:
  - **The lorebook:** SillyTavern's editor for that one lorebook, restyled: the header shows its name; its tools as a labelled toolbar (Components → Labelled toolbar: New entry and ⋯), SillyTavern's search, and a quick filter strip of neutral chips (**All**, **Enabled**, **Constant**, **Disabled**) with live approximate token totals. The strip counts the whole lorebook, not only the page SillyTavern shows (the entries on screen as they are, the others as saved; it reads the lorebook again when entries are added, deleted or paged). A filter applies to the page shown; when its entries are all on other pages a quiet note says "These entries are on another page." Its page row is the shared one (Components → Page row). Closed entry cards show a left status indicator, on/off switch, bold title, semantic strategy pill (**Triggered**, **Constant**, **Vectorized** — tapping cycles SillyTavern's select), 2-line content preview, keyword chips, and a compact metadata strip (`↑Char · #100 · ~tok`) instead of bulky raw inputs; tapping anywhere on the card opens it. The other parts of SillyTavern's World Info screen are on the Lorebooks page instead. Deleting the lorebook returns to the Lorebooks page.
  - **An entry** opens its structured tabbed editor (full screen on a phone, the panel on desktop): navigation back to the entry list lives in the single top app bar (entry title + lorebook name subtitle, no duplicate inner back arrow), followed by a compact header (full-width title, on/off switch, strategy pill, and Move / Duplicate / Delete buttons) plus four segmented tabs (**Content**, **Triggers**, **Placement**, **Advanced**) that show only the active section's SillyTavern controls without moving any DOM nodes.

### AI
- **Status card:**
  - The API and model names, and the connection state with a status-coloured dot.
  - When something is wrong, the card says what, in one sentence, with **Connect** or **Reconnect**, and **Help me connect** (First start) while nothing is connected.
- **Quick rows:** Connection profile, Model, Preset (pickers), followed by **Quick samplers** (live Temperature, Response length and Context size sliders wired to SillyTavern's own controls).
- **Ask the assistant:** a row to the talk about how the AI answers. The pages below have the robot in their header. The assistant's first page is on the main screen, not here.
- **Rows to pages** (SillyTavern's own screens, restyled): Connection settings, **Presets & samplers**, Prompts (Chat Completion only; the Presets page on its Prompts tab) and Formatting (every API: it also holds the tokenizer and other settings Chat Completion uses), each one page.
  - **Agent** (TauriTavern only, before Connection settings; on desktop its own place on the rail, before Formatting): TauriTavern's own assistant. It lives inside SillyTavern's Formatting page, so each has a row and a title of its own, and TauriTavern's buttons between the two are hidden. It never opens in a window, where it does not draw. Icon: `pointer-click`; the robot is Pocket Tavern's assistant only.
  - On desktop, leaving a place for another tab resets it to its hub so clicking **AI** always opens the AI hub rather than a stale sub-page.
- **Presets (all APIs):** unified elevated preset selector card at the top across **Chat Completion**, **Text Completion**, **NovelAI**, **KoboldAI** and **Kobold Horde** (clean header with title, optional active *Linked* badge and single `⋯` options menu for Link, Import, Export, Restore and danger Delete; full-width preset picker; one balanced row of labelled **Save**, **Save as** and **Rename** pill buttons; noisy slider-tip clutter hidden), followed by a sticky segmented tab bar tailored to the active API (**Parameters | Prompts | Advanced** for Chat Completion unless Chat Completion Tabs is active; **Core | Advanced** for Text Completion, KoboldAI and Horde; **Core | Order & Bias** for NovelAI), with sliders, drawers and sampler-order lists presented as calm surface cards without moving any SillyTavern DOM nodes.
- **Formatting** opens on its sections as rows, with a sticky horizontal quick-section pill strip inside any open section (`Context`, `Instruct`, `System`, `Reasoning`, `Stopping`, `Tokenizer`, `Misc`) for one-tap switching between sibling sections. Opening a section automatically unfolds its `<details>` subsections (such as Reasoning Formatting) so controls are immediately visible. In **Context template**, **Instruct template** and **System prompt**:
  - Instruct mode and the System prompt have a switch row at the top (it presses SillyTavern's own hidden checkbox), in place of the small ⏻ button.
  - With Chat Completion, a note under it says the greyed-out settings are ignored, with **Open Prompts**.
  - On a phone the preset picker takes its own line with its tools under it, and each prefix and suffix pair stacks.
  - The prompts get tall boxes; templates (story string, sequences) use a fixed-width face.
- **Prompt Manager:** rows are crisp surface cards over the canvas with visible drag handles; the reversible Unlink icon uses neutral secondary ink (`--pt-text-secondary`) for high contrast and colorblind clarity, while the destructive footer Delete prompt button uses `--pt-danger`. A prompt that is off fades as a whole (name, icons and count in `--pt-text-muted`, its emoji without colour) and only its switch keeps its look, so what is on stands out without a box or a tint behind the rows.
- **Connection warning:** on phones, the **AI** tab shows a small warning dot while disconnected; on desktop, the **API** rail icon shows it.

### Settings
- Flat depth-1 overview (no nested Settings → SillyTavern → section detours):
  - **Search settings** at the top is a search field that searches as you type: no page or sheet opens first. The matching settings from every SillyTavern settings page (User Settings, Presets, Formatting, Connection, Extensions) take the place of the rows below it, each with its page and section; tapping one (or Enter for the first) jumps straight to it. Clearing the field brings the rows back. SillyTavern's own settings list starts with the same field, for its settings.
  - Inside TauriTavern, a **TauriTavern** row after SillyTavern's sections opens that app's own settings.
  - **Pocket Tavern** group: **Appearance**, **Messages**, **Interface**, **Your CSS**, **Pocket Tavern** (including **Sync across devices** and optional **Persona button in message box**), **About**. Each row has its own icon (palette, message, layout, code, Pocket Tavern's pocket, info).
    - **Sync across devices** (`pt-sync`): zero-terminal automatic cross-device sync backed by an AES-256-GCM + gzip Encrypted Sync Vault (free auto-created private GitHub repo committed atomically in resumable checkpointed chunks via the Git Data API, or WebDAV) with 1-tap `PTSYNC1:` Pairing Code, a live 8-second conditional `ETag`/`304` heartbeat (0 rate-limit cost when idle) + 1.5s targeted dirty-only pushes that live-refresh open chats (`reloadCurrentChat`), characters (`getCharacters`), lorebooks (`updateWorldInfoList`), presets (`PresetManager.updateList`) and Pocket Tavern settings with zero reload and without opening Settings, a 1-tap **Synced copy ⇄ Normal local copy** switcher (auto-snapshots each device's local copy in IndexedDB before first pull so any device can pause sync and return to its normal local copy fast without losing uploads or vault credentials, then switch back to Sync in one tap), persistent offline change queue that auto-resumes when internet returns (a change made while a sync is running is kept and goes up right after it, and leaving the app pushes what is waiting at once instead of after the pause), conflict-safe chat merging, selective category toggles, **Disconnect this device** last, alone and in red, after a question, plus 1-tap offline `.ptsync` full backup/restore and lightweight Pocket Tavern settings JSON export/import. All SillyTavern reads and writes use official `/api/*` endpoints; vault credentials stay in device `localStorage` and API secrets (`secrets.json`) are never synced.
  - On phones only: **Personas**, **Extensions** (plus **Extension menus**, unless **Extensions button** moves them to their own tab). Desktop keeps Personas, Backgrounds and Extensions directly on the rail so there are no duplicate routes.
  - **SillyTavern** group: **Look** (monitor), **Display** (eye), **Chat** (send), **Characters** (id card), **Sounds and more** (speaker), **STscript** (terminal); Custom CSS is reached from Your CSS and Search settings — each opens directly at depth 1 inside modern grouped surface cards with a sticky horizontal quick-section pill strip at the top so switching between sibling sections takes one tap/click, while Back always returns straight to Settings. Redundant controls replaced by Pocket Tavern (**Blur Strength**, **Shadow Width**, **No Blur Effect**, **No Text Shadows**, **Compact Input Area**, **Expand Message Actions**, **MovingUI**) stay hidden while Pocket Tavern owns them, and **Custom CSS** shows a one-tap **Enable Custom CSS** banner when paused by a Pocket Tavern theme.
- SillyTavern's own look section is part of Appearance, with the controls Pocket Tavern overrides hidden (UI theme colours, blur, Chat Style).

### Personas
- SillyTavern's persona screen, restyled (desktop rail **Personas**, phone **Settings → Personas**), with two tabs: **All personas** and **Edit _name_**.
- **All personas:** one row of tools: **+** (new persona), the search field, the sort, and **⋯** with Make with the assistant, Ask the assistant (about the persona in use), Usage stats, Backup, Restore and Grid view / List view (SillyTavern's own buttons, pressed hidden). The page controls show only when there is more than one page.
- Each persona is a card: its picture, name and the first lines of its description. Its optional title (Rename → Persona Title) follows the name in full, beside a short name and on its own line under a long one, the same in the message box's persona sheet; the Edit tab shows it under the big name. Rename's name and title fields look alike: full width, label above. The one in use has an accent edge and an **In use** label; the default one wears a crown; a direct **✎** Edit button on every card selects it and jumps straight to its editor. Tapping a card makes it the persona in use (SillyTavern's own behaviour).
- **Edit:** the picture and name, then its tools as labelled buttons (Rename, Sync name, Lore, Picture, Duplicate, Delete in red), then SillyTavern's own fields, and **Global Settings** styled with a quiet section heading and right-aligned toggle rows matching Settings.

### Using native SillyTavern
"Use SillyTavern for now" (Settings → Pocket Tavern) switches to native SillyTavern for this visit. A single 44px **Back to Pocket Tavern** pill sits at the end side, just above SillyTavern's message box (never over Send), under SillyTavern's popups and toasts. It is the only thing Pocket Tavern leaves on SillyTavern's interface (`src/shell/native.ts`).

**If Pocket Tavern breaks,** it does the same thing by itself (`AGENTS.md` → Rules, 10). It removes everything it added, SillyTavern's own interface shows, and one toast says: "Something went wrong in Pocket Tavern, so SillyTavern's own screens are showing. Your chats are safe." The Back to Pocket Tavern pill is there to try again. Reloading the page also starts Pocket Tavern again.

---

## 7. SillyTavern's own screens

**Replaced** (Pocket Tavern views, writing through SillyTavern's controls):
- Chats home
- the chat's header and message box tools
- the character page
- the AI root
- the Settings hub
- Appearance
- Pocket Tavern settings
- About
- the Lorebooks page, a lorebook and its entries (SillyTavern's editor stays under ⋯)
- pickers for long selects and lorebooks

**Restyled** (SillyTavern's screens, marked and styled with tokens):
- connection and API settings
- presets and samplers
- the prompt manager and prompt editor
- formatting
- the character editor form
- persona editor fields
- its own lorebook editor and entries (from a lorebook's ⋯, or with Lorebook pages off)
- user settings sections
- extensions panels (Quick Reply's set editor on a phone: each quick reply is a card with ☰, its label and ⋯ on top, its message across the width and its actions in one row under it)
- backgrounds grid
- SillyTavern's popups and toasts

**Hidden** while Pocket Tavern is on:
- **Panel locks** (issue #10): `#lm_button_panel_pin_div`, `#rm_button_panel_pin_div`, `#WI_panel_pin_div`.
- **SillyTavern's top bar of drawer buttons** (`#top-settings-holder` toggles). The tab bar and rail replace them.
- **The character panel's own navigation** (issue #11): `#rm_button_characters`, `#rm_button_back`. The Characters place replaces it.
- **The welcome screen's header and shortcut chips** (Docs, GitHub, Discord; issue #11). They move to Settings → About. Chats replaces the welcome screen, and Pocket Tavern has no welcome page of its own.
- **Titles a SillyTavern screen repeats** under Pocket Tavern's header.
- **SillyTavern's ☰ and wand menus** in the message box. Their items are offered through `+`.
- **Browser spin arrows** on number inputs.
- **Controls Pocket Tavern overrides or repeats:** blur strength, UI theme colours, Chat Style (while a Pocket Tavern theme is on), Avatars (Pocket Tavern's Avatar shape sets the same setting), Model Icons (while Model on replies is on).
- **MovingUI** (issue #30): `#movingUIModeCheckBlock`, `#movingUIreset`, `#MovingUI-presets-block` (draggable desktop windows do nothing in Pocket Tavern).
- **Deprecated Extras API** (issue #23): the Extras API status, auto-connect, URL and key block at the bottom of Extensions.

**Icon toolbars** in SillyTavern's screens (for example a preset's import, export, rename and delete): show the one or two most used as labelled buttons. The rest go behind a ⋯ menu whose items `click()` SillyTavern's hidden buttons.

**SillyTavern's popups** are sheets (phone) or dialogs (desktop) with the same tokens; their confirm button (`.popup-button-ok`) is the accent, the main action, and Cancel is a plain button.

**Backgrounds:** the Fitting picker takes the first row; Auto-select, New folder and Add background are labelled buttons sharing the next row (on a narrow phone they may wrap, never cut), Add background in the accent.

**Moonlit Echoes** (another extension: chat styles, presets and options for the chat). **While it is on it draws the messages, all of them its own way; Pocket Tavern draws the app around them:**
- Nothing of Pocket Tavern's look is on a message: no card, font, text size, short date, day label, model label, round arrow or second Copy button. Every chat style looks exactly as it does without Pocket Tavern (`tests/moonlit.mjs` compares them). Never "improve" one of its styles here; mixing the two looked like neither.
- The chat has your SillyTavern theme's colours, which it is made for. Only when one is light and the other dark does the chat follow the app's theme.
- Pocket Tavern keeps what people do in a chat: the header, the message box, the ⋯ menu, the full-screen editor, folding, pins, selecting to delete, dragging for another version. What a finger can hit is 44px, without a change to how a button looks.
- Messages starts with **Moonlit Echoes draws the messages** (its own Enable), then Chat style, Preset and Its settings. Settings that only change Pocket Tavern's looks are not shown while it is on. Off gives the messages back to Pocket Tavern's look; on again brings the same style back.
- In Arabic a message keeps Moonlit Echoes' own order, and its words read in their own direction.
- Its options for what Pocket Tavern draws (menus, message box) are set aside and not on its page; a note there says so. Its other options are the usual switches and fields. Its row in the wand menu opens that page. In TauriTavern the page opens too (without Pocket Tavern it does not).
- Off leaves all of it as it was.

**SillyTavern's danger buttons** (`.redWarningBG`, `.red_button`) are quiet on its restyled screens: the usual surface with `--pt-danger` text and border, like every other danger action (Buttons → Danger).

---

## 8. Writing

- **Voice:** sentence case, plain verbs, short sentences. No jargon, no apologies, no exclamation marks.
- **Layout words:** "tap" and "long-press" on a phone, "click" and "hover" on desktop. Never "phone" in desktop text.
- **Translation:** every label goes through `t()`, with a row in every `locales/` file. User data never goes through `t()`.

| Say | Not |
|---|---|
| Chat, Chats | conversation, thread, Recent chats (as a place) |
| Message box | composer, input |
| Version (of a reply) | swipe (on buttons and labels) |
| AI | API (except inside SillyTavern's own forms) |
| Connection, Model, Preset | |
| Persona | user, profile |
| Lorebook, entry | World Info (except inside SillyTavern's own forms) |
| Character, group | bot |
| Pocket Tavern | PT, the extension (in the interface) |

---

## 9. Decisions and tradeoffs

| Decision | Why | Cost and mitigation |
|---|---|---|
| **Five places, no More** (issues #9, #11) | One obvious route to everything, the same on both layouts | SillyTavern veterans look for "API". AI's status card is the first thing on that screen, and search finds "API" |
| **API, Presets and Formatting merged into AI** | Users think "what am I talking to, and how", not three screens | AI is a deeper place. Its root shows the three things people change most as quick rows |
| **The chat pushes over the tabs on a phone** | Room and focus, like every messaging app. The tab toggle and its setting disappear | One extra tap (back) to change place from a chat |
| **No permanent connection status** (#9) | 99% of the time it is fine. Problems get a banner, a fix, and a dot on AI | Users can always check on AI |
| **✕ dismisses, words commit** (#9) | "Close" read like a label. A cross is universal | none |
| **No −/+ steppers by default** (#12) | SillyTavern's steps (0.01, 1 token) made them useless and they took a third of the row | Typing the value is one tap; the slider covers rough changes. A switch brings them back as one pill |
| **One shape family** (4.0) | Pills beside rectangles read as two apps. Buttons, fields and tabs now share one corner that follows Corners | Replaces "actions round, containers rectangular" (#9). Icon buttons stay round |
| **Quiet, with Picture first as a choice** (4.0, the owner) | One calm look on every page, and a second one for people who come for the pictures | A second style must be looked at too. It only changes pictures, so every component stays the same |
| **A flat page** (4.0) | Cards behind every group made each screen look like a different panel | Depth → Deep and Edges → Lines bring weight back for whoever wants it |
| **A lorebook and its entries as Pocket Tavern's own pages** (4.0, the owner) | SillyTavern's entry form is one wall of abbreviations; people think name, text, when, where | SillyTavern still loads and saves. Other extensions' buttons live in its editor, one press away. Everything a power user wants is behind one switch, Advanced editing |
| **People on Cards move to Quiet once** (4.0) | Cards was the default, so it was rarely a choice, and the new look should reach everyone | Cards is one tap away in Messages, and stays if picked again |
| **One ⋯ menu per object, shown wherever the object is** | Consistent actions without counting as extra routes | none |
| **No `backdrop-filter`** | Phone GPUs and broken fixed layers | Over chat backgrounds, cards are tinted, not blurred |
| **Six themes, plus SillyTavern's** | Fewer, better-tuned themes. Each one is tested for contrast | Midnight, Mocha, Ocean, Forest, Sakura, Nord, Abyss, Cloud and Lavender are retired. Saved choices fall back to Pocket |
| **Every behaviour switch stays** | People choose how their app behaves; customizing is part of Pocket Tavern | More combinations to test. Switches are grouped and explained so the list stays easy to read. Modern font becomes Appearance → Reading font (the same choice, better named) |
| **Classes renamed `stmui-` → `pt-`** (3.0) | A clean slate with one prefix | Users' custom CSS aimed at Pocket Tavern's own classes needs updating; this is announced in the 3.0 notes. The `mobileUI` settings key is kept |
| **Pocket Tavern's own views for daily screens; SillyTavern's forms for the long tail** | A coherent app where it matters, while SillyTavern keeps saving everything | Restyled screens can look less tailored. They follow the same tokens and component rules |
| **No full-width top bar on desktop** | More height for reading. Headers belong to their column | none |
| **A crash switches to SillyTavern by itself** | Nobody is left with a broken screen, and no data is at risk because SillyTavern did all the saving | A one-off error hides Pocket Tavern for that visit. The toast and the Back pill make it obvious, and a reload starts it again |
| **Layout can be chosen** (Automatic, Phone, Desktop) | Tablets and small laptops sit between the two sizes, and people have a preference | One more setting. Desktop never applies below 768px wide, so the chat column always fits |
| **Ideas from AstraProjecta, never its code** | Its crash fallback, popup watch and chat-switch handling are good ideas. It is AGPL and Pocket Tavern is MIT | We write our own. It moves SillyTavern's nodes, which we do not (`AGENTS.md`, Rule 4) |
