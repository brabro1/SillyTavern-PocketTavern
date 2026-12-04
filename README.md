<div align="center">

<a href="https://github.com/brabro1/SillyTavern-PocketTavern"><img src="docs/brand/banner.png" alt="Pocket Tavern: a calm, native-feeling mobile and desktop UI for SillyTavern" width="100%"></a>

# Pocket Tavern

**One calm, fast SillyTavern app — crafted for both phones and computers.**

[![Version](https://img.shields.io/github/v/release/brabro1/SillyTavern-PocketTavern?label=release&color=E8783A&style=flat-square)](CHANGELOG.md)
[![SillyTavern](https://img.shields.io/badge/SillyTavern-1.19%2B-6c4bd8?style=flat-square)](https://github.com/SillyTavern/SillyTavern)
[![Platform](https://img.shields.io/badge/made%20for-Android%20%C2%B7%20iPhone%20%C2%B7%20iPad%20%C2%B7%20Desktop-3ddc84?style=flat-square)](#requirements)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/support-Ko--fi-FF5E5B?logo=ko-fi&logoColor=white&style=flat-square)](https://ko-fi.com/brabro)

[**What's New**](#whats-new-in-34) &nbsp;·&nbsp; [**Screenshots**](#screenshots) &nbsp;·&nbsp; [**Features**](#features) &nbsp;·&nbsp; [**Install**](#install) &nbsp;·&nbsp; [**Quick Map**](#where-to-find-things) &nbsp;·&nbsp; [**Sync**](#sync-across-devices) &nbsp;·&nbsp; [**Compatibility**](#compatibility) &nbsp;·&nbsp; [**FAQ**](#faq)

</div>

<br>

Pocket Tavern is a zero-build SillyTavern extension that reshapes SillyTavern into a focused, responsive app across every screen size — sharing the same themes, helpers, and keyboard/touch polish everywhere. It automatically chooses the right layout for your device and never alters your characters, chats, presets, or lorebooks.

<table>
<tr>
<td width="50%" valign="top">

### 📱 Phone layout
**Android, iPhone, and iPad held upright**

- Five thumb-friendly bottom tabs (**Chats, Characters, Lorebooks, AI, Settings**) that step aside while chatting.
- Full-screen pages, slide-up sheets, Android back-gesture support, and dedicated iOS Safari keyboard handling.
- Zero distracting scrollbars, 44px+ touch targets, and optional **Install as an app** home-screen mode.

</td>
<td width="50%" valign="top">

### 💻 Desktop layout
**Computers, and tablets held sideways**

- Direct **10-icon left rail** (**Chats, Characters, Lorebooks, Presets, API, Personas, Formatting, Backgrounds, Extensions, Settings**) with a resizable side panel beside your chat.
- **Multitasking floating windows:** drag any rail tab or sidebar header (or click **Pop out**) to float multiple resizable, collapsible windows alongside your chat — complete with full in-window navigation and editing.
- Whisper-thin animated hover-expanding scrollbars, <kbd>Ctrl</kbd>+<kbd>K</kbd> global search, and <kbd>Esc</kbd> step-back.

</td>
</tr>
</table>

<a id="whats-new-in-34"></a>

> [!NOTE]
> ### What's new in Pocket Tavern 3.4
> - **Desktop Multitasking Floating Windows:** Drag any rail tab or open sidebar header out over the chat — or click **Pop out** in the top bar — to open multiple movable, resizable, collapsible floating windows at once. Browse and edit Lorebooks (including the 4-tab entry editor), Characters, Presets, Prompts, Settings, Extensions, and Chats right inside any floating window, snap windows to the right edge, or dock them back into the sidebar anytime.
> - **Redesigned Presets Card:** Replaces scattered icon clusters across all APIs with a clean header (title, active *Linked* badge, and a single **`⋯`** menu for Link, Import, Export, Restore, and Delete), a full-width preset picker, and one balanced row of labelled **Save**, **Save as**, and **Rename** buttons.
> - **Unified Sliders & Value Pills:** Every slider and paired number box across Pocket Tavern and SillyTavern now uses a crisp filled track, elevated thumb, and compact rounded value pill with one-tap select-on-focus.
> - **Clear Descriptions on Every Setting:** Every setting across both Pocket Tavern and SillyTavern now explains what it does in plain language.
> - **Animated Hover-Expanding Desktop Scrollbars & Phone Scrollbar Fix (#41, #42):** Desktop scrollbars stay whisper-thin until you hover and smoothly expand into an easy-to-grab pill; phones hide scrollbars completely with zero generation-time flicker; and the desktop message editor stays cleanly inside the chat column beside the rail and open sidebar.
>
> Coming from 2.x? See the [user guide](docs/guide.md#where-did-it-go-coming-from-2x). Full history lives in [CHANGELOG.md](CHANGELOG.md).

> [!WARNING]
> **Pocket Tavern is actively evolving.** Always keep backups of your SillyTavern data. If Pocket Tavern ever hits an unexpected error, it automatically steps aside and returns you to native SillyTavern with a one-tap button to come back.

> [!IMPORTANT]
> After installing or updating, **reload the SillyTavern page** (twice if your browser caches the previous stylesheet).

<br>

## Screenshots

<table>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/chat.jpg" alt="A chat: ‹, the character and ⋯ on top, your persona, + and the context ring in the message box"><br><sub><b>Chat</b></sub></td>
<td align="center" width="33%"><img src="docs/screenshots/characters.jpg" alt="Characters: search, Filter, a Favorites row and picture cards"><br><sub><b>Characters</b></sub></td>
<td align="center" width="33%"><img src="docs/screenshots/character-page.jpg" alt="A character's page: Chat, New chat, Edit and their chats"><br><sub><b>Character page</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/compact.jpg" alt="Compact size with the docked message box"><br><sub><b>Compact density, docked composer</b></sub></td>
<td align="center"><img src="docs/screenshots/themes.jpg" alt="Settings → Appearance: the chat background, then the themes"><br><sub><b>Appearance & themes</b></sub></td>
<td align="center"><img src="docs/screenshots/context.jpg" alt="The Context page: how full the context is and what filled it"><br><sub><b>Context breakdown</b></sub></td>
</tr>
</table>

<p align="center"><b>On desktop:</b> the left rail opens resizable panels beside your chat — and any tab can pop out into a floating multitasking window.</p>

<p align="center"><img src="docs/screenshots/desktop.jpg" alt="Pocket Tavern on a computer: the rail and a side panel beside the chat"></p>

<details>
<summary><b>More screenshots</b> &nbsp;<sub>(22 more: chats, lorebooks, presets, settings, light/dark themes)</sub></summary>
<br>

<table>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/before.jpg" alt="SillyTavern on a phone without Pocket Tavern"><br><sub><b>Before (native mobile)</b></sub></td>
<td align="center" width="33%"><img src="docs/screenshots/recent.jpg" alt="Chats: pinned and recent chats, grouped by character"><br><sub><b>Chats home</b></sub></td>
<td align="center" width="33%"><img src="docs/screenshots/editor.jpg" alt="Message editor"><br><sub><b>Message editor</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/card.jpg" alt="Editing a character's card, with tabs"><br><sub><b>Character editor</b></sub></td>
<td align="center"><img src="docs/screenshots/history.jpg" alt="Chat files: each chat with its last message as a bubble"><br><sub><b>Chat files</b></sub></td>
<td align="center"><img src="docs/screenshots/notifications.jpg" alt="Notifications as calm cards with a small coloured icon"><br><sub><b>Calm notifications</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/tabs-shown.jpg" alt="The arrow in the message box brought the tabs back"><br><sub><b>Tabs shown in a chat</b></sub></td>
<td align="center"><img src="docs/screenshots/translate.jpg" alt="Chat translated to Spanish"><br><sub><b>Translated chat</b></sub></td>
<td align="center"><img src="docs/screenshots/chat-options.jpg" alt="+ in the message box: Write, Reply and Tools"><br><sub><b>+ (Reply & tools)</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/settings-place.jpg" alt="Settings: Appearance, Chat and layout, Personas, SillyTavern, Extensions, Pocket Tavern, About"><br><sub><b>Settings overview</b></sub></td>
<td align="center"><img src="docs/screenshots/settings.jpg" alt="SillyTavern's own settings as a list of sections"><br><sub><b>SillyTavern settings</b></sub></td>
<td align="center"><img src="docs/screenshots/settings-section.jpg" alt="The Display section: switches on the right, a line on what each does"><br><sub><b>Explained settings</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/lorebooks.jpg" alt="The lorebooks that are on in every chat"><br><sub><b>Active lorebooks</b></sub></td>
<td align="center"><img src="docs/screenshots/lorebook-entries.jpg" alt="Lorebook entries as cards with keyword chips"><br><sub><b>Lorebook entries</b></sub></td>
<td align="center"><img src="docs/screenshots/presets.jpg" alt="AI → Samplers: the preset and its sliders"><br><sub><b>Presets & sliders</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/prompt-editor.jpg" alt="Prompt editor"><br><sub><b>Prompt editor</b></sub></td>
<td align="center"><img src="docs/screenshots/personas.jpg" alt="Personas"><br><sub><b>Personas</b></sub></td>
<td align="center"><img src="docs/screenshots/bubbles.jpg" alt="Chat in the Bubbles look"><br><sub><b>Bubbles chat look</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/midnight.jpg" alt="Midnight theme"><br><sub><b>Midnight theme</b></sub></td>
<td align="center"><img src="docs/screenshots/light.jpg" alt="Paper theme"><br><sub><b>Paper light theme</b></sub></td>
<td align="center"><img src="docs/screenshots/compact-light.jpg" alt="Paper theme with the compact size and docked message box"><br><sub><b>Paper theme, compact</b></sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/glass.jpg" alt="SillyTavern's Azure theme over a beach background: solid bars, tinted message cards"><br><sub><b>Over a chat background</b></sub></td>
<td></td>
<td></td>
</tr>
</table>

</details>

<br>

## Features

<table>
<tr>
<td width="50%" valign="top">

#### 💬 Chatting & Writing
- **Chats home:** pinned chats, usage-ranked **Most chatted** strip, **Recent / By character** toggle, and one-bar search across chats, characters, lorebooks, and settings.
- **Rich chat tools:** **Focus mode**, **Pinned messages (Story Moments)**, **Chat insights**, in-chat search, live **Translate**, rename, chat files, code-block copy buttons, quiet day dividers, and optional full or short timestamps.
- **Smart composer:** floating one-tap **RP formatting bar** (`*Italic*`, `"Quote"`, `**Bold**`, `(OOC)`), **Draft helper**, quick-switch chips (**Model, Preset, Persona, Lorebooks**) inside **`+`**, context ring, swipe arrows (`‹ 2/3 ›`), drag-to-swipe replies, and a universal full-screen editor (`⛶`).
- **Context-aware Voice mic:** speak directly into the message box with **Browser voice** or **Whisper API** (OpenAI, Groq, or local server), with offline character/persona/lorebook name correction, spoken RP cues, optional AI polish, Tap-to-talk or Hold-to-talk, and one-tap Undo.

</td>
<td width="50%" valign="top">

#### 🪟 Desktop Multitasking & Navigation
- **Direct 10-icon rail:** jump straight to Chats, Characters, Lorebooks, Presets, API, Personas, Formatting, Backgrounds, Extensions, or Settings beside your chat.
- **Floating multitasking windows:** drag any rail tab or open sidebar header out over the chat (or click **Pop out**) to keep multiple windows open at once — move, resize from any edge or corner, snap to the right, collapse to a compact title pill, or dock back into the sidebar.
- **Full in-window workflows:** open a Lorebook entry editor, Character card editor, Prompt editor, or Settings section right inside its floating window without disturbing your chat or docked sidebar.
- **Fast & keyboard-friendly:** <kbd>Ctrl</kbd>+<kbd>K</kbd> searches everything, <kbd>Esc</kbd> steps back or closes the active window, drag the sidebar edge to resize, and enjoy animated hover-expanding slim scrollbars.

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### 🗂️ Characters, Lorebooks & Presets
- **Character cards & pages:** full-bleed 2:3 picture cards, Favorites strip, quick filter chips, and dedicated character pages (**Chat**, **New chat**, **Edit**, and chat list) — edit, tag, duplicate, or replace avatars/GIFs without leaving your current chat.
- **Redesigned Lorebooks:** scannable entry cards with status strips, clickable Triggered/Constant/Vectorized pills, keyword chips, quick filters, and a clean **4-tab entry editor** (*Content, Triggers, Placement, Advanced*).
- **Clean Presets & Sliders:** unified preset selector card across every API (Chat Completion, Text Completion, NovelAI, KoboldAI, Horde) with labelled **Save / Save as / Rename** buttons, a tidy **`⋯`** menu, live **Quick samplers**, and redesigned sliders with elevated value pills.
- **Explained Settings:** SillyTavern's settings, Formatting, and Extensions open as clean grouped sections where every control explains what it does.

</td>
<td width="50%" valign="top">

#### 🎨 Themes, Privacy & Extras
- **17 calm, flat themes** (including Obsidian Gold, Velvet, Midnight, Paper, Sepia Book), **8 accent swatches**, optional **Match character colour** tinting, and a **Background dim** slider — plus full support for your existing SillyTavern themes.
- **Tailored reading:** 4 chat looks (**Cards, Bubbles, Flat, Editorial**), 5 chat text sizes (**XS, S, M, L, XL**), curated **Reading fonts** (**System, Serif, Mono**, or SillyTavern's), **Comfortable / Compact** density, **Floating / Docked** phone composer, and reduced-motion support.
- **Zero-blur & lightweight:** built with zero `backdrop-filter` blur, lazy-loaded features, and O(1) streaming/scrolling so long chats stay fast on phones and computers.
- **7 languages:** English, Spanish, Portuguese, Russian, Chinese, Japanese, and Arabic (full RTL mirroring).
- **Safe fallback & updates:** one-tap **Use SillyTavern for now**, one-tap **Update Pocket Tavern**, and built-in **SillyTavern update checks**.

</td>
</tr>
</table>

<p align="center"><sub>Need a full walkthrough? Check the <a href="docs/guide.md">User Guide</a> or browse <a href="CHANGELOG.md">CHANGELOG.md</a>.</sub></p>

<br>

## Requirements

| What | Minimum |
| :--- | :--- |
| 🍺 **SillyTavern** | **1.19** or newer |
| 🌐 **Browser** | Modern Chrome (Android/Desktop), Safari (iPhone/iPad/macOS), Edge, or Firefox |
| 🧰 **Git** | Only needed if installing manually via Termux (`pkg install git`) |

## Install

**1.** In SillyTavern, open **Extensions** (stacked cubes) → **Install extension**.<br>
**2.** Paste this repository URL and install:

```
https://github.com/brabro1/SillyTavern-PocketTavern
```

**3.** Reload the page.

<details>
<summary><b>Install from Termux instead</b></summary>
<br>

```bash
cd ~/SillyTavern/data/default-user/extensions
git clone https://github.com/brabro1/SillyTavern-PocketTavern
```

Then reload SillyTavern in your browser.

</details>

> [!TIP]
> **Update:** Open **Settings → About → Update Pocket Tavern** (or **Extensions → Manage extensions**). Pocket Tavern reloads automatically once idle (toggle **Reload after updates** off to reload manually) and displays **What's new** once.
>
> **Uninstall:** Open **Extensions → Manage extensions** and delete Pocket Tavern.

<br>

## Where to find things

| What | Where |
| :--- | :--- |
| 💬 Chats & global search | **Chats** (or <kbd>Ctrl</kbd>+<kbd>K</kbd> on desktop) |
| 🪟 Pop out a desktop multitasking window | Drag any desktop rail icon or sidebar header over the chat, or click **Pop out** in the top bar |
| 🔌 API connection, model, presets, samplers, formatting | **AI** (phone) · **Presets / API / Formatting** on the rail (desktop) |
| 🎨 Themes, accent colour swatches & chat background | **Settings → Appearance** |
| 🔤 Chat look, text size (`XS`–`XL`), font, density, composer, width, animations | **Settings → Chat and layout** |
| 🧑 Personas | **Settings → Personas** (or tap your persona chip in the message box) |
| 🎙️ Voice speech-to-text mic | **Settings → Pocket Tavern → Voice input** |
| 🔄 Automatic encrypted cross-device sync & `.ptsync` backups | **Settings → Pocket Tavern → Sync across devices** |
| ⚙️ Device activation, native fallback, and individual feature switches | **Settings → Pocket Tavern** |
| ⬆️ What's new, updates, Install as an app, and guide | **Settings → About** |

**Choose where Pocket Tavern runs:** under **Settings → Pocket Tavern → Use it on this device**, pick **Automatic** (phones and computers), **Phones only** (keeps native SillyTavern on desktop), or **Off on this device**.

<br>

<a id="sync-across-devices"></a>

## Sync across devices & Android shortcuts

<details>
<summary><b>Sync phone and desktop SillyTavern</b> &nbsp;<sub>(zero-terminal, live AES-256 encrypted sync)</sub></summary>
<br>

- **Automatic encrypted sync (built in):** open **Settings → Pocket Tavern → Sync across devices**, create a free private GitHub sync vault in one click (or connect WebDAV/Nextcloud), and paste the `PTSYNC1:` pairing code on your second device.
- **Fast & live:** payloads are gzip-compressed and `AES-256-GCM` encrypted locally before upload, synced atomically in seconds, and kept live in the background via a lightweight 8-second `ETag` heartbeat with offline change queuing.
- **Safe local switching:** includes a 1-tap **Synced copy ⇄ Normal local copy** switcher so you can return any device to its normal local state without losing your vault or uploads, plus 1-tap **`.ptsync` offline full backups** and settings JSON export/import.
- **Optional Termux / Wi-Fi setups:** see the full [Sync guide](docs/sync.md).

</details>

<details>
<summary><b>Start SillyTavern with one tap on Android</b> &nbsp;<sub>(Termux:Widget shortcuts)</sub></summary>
<br>

Put a one-tap SillyTavern launcher icon on your Android home screen that starts SillyTavern in Termux and opens it in your browser automatically.

1. Install **Termux:Widget** from the same source as Termux (for example F-Droid).
2. Run once in Termux:
   ```bash
   bash ~/SillyTavern/data/default-user/extensions/SillyTavern-PocketTavern/termux/setup.sh
   ```
   You can also enable auto-start on Termux open or device boot (with Termux:Boot).
3. Long-press your home screen → **Widgets → Termux:Widget** → pick **SillyTavern** (plus optional **Update SillyTavern** and **Stop SillyTavern** shortcuts).

Set Termux's Android battery usage to **Unrestricted** so Android doesn't kill it in the background. Use `--dir ~/your-folder` for custom paths, or `--remove` to undo.

</details>

<br>

## Compatibility

| Platform / Extension | Status |
| :--- | :--- |
| **SillyTavern 1.19+** | ✅ Built and tested (older versions are not supported) |
| **Android** (Chrome / Edge, with or without Termux) | ✅ Phone layout, zero scrollbars, back gesture |
| **iPhone & iPad** (Safari) | ✅ Phone layout with dedicated iOS keyboard handling; landscape iPad uses desktop layout |
| **Computers** (Windows, macOS, Linux) | ✅ Desktop layout with 10-icon rail and floating multitasking windows |
| **Guided Generations** | ✅ Unified guide compass button with explained actions (hold to repeat last) |
| **Input History & Quick Replies** | ✅ Input History sits inside the composer; Quick Replies render as slim scrollable chips |
| **World Info Drawer** | ✅ Vanilla World Info expands beside the desktop rail with clean splitter sizing |
| **WorldInfo Info** | ✅ Floating trigger and panel sit cleanly above bars with smooth touch dragging |
| **All But This Swipe & Slash Commands** | ✅ Aborted/command generations cleanly dismiss the live typing indicator |
| **Moonlit Echoes** | ✅ Keep **Settings → Appearance** on **Your theme** and choose its chat styles under **Settings → Look → Chat Style** |
| **ScenePulse** | ✅ Opens from **`+` → Tools** on phones |
| **Chat Completion Tabs** | ✅ Tabs match Pocket Tavern's styling and stay pinned at the top of Presets |
| **Chat Top Bar** | ✅ Sits cleanly at the top of the chat, including alongside Moonlit Echoes |
| **Character Library** | ✅ Embedded panel fits cleanly between bars; Back closes it |
| **Message Summarize** (Qvink Memory) | ✅ Summaries render under message text; actions live in the message **`⋯`** menu |
| **Other extensions** | Works alongside them — settings live under **Settings → Extensions** and tools under **`+`** |

<br>

## FAQ

<details>
<summary><b>How do desktop floating multitasking windows work?</b></summary>
<br>

Drag any icon from the left rail — or drag the top header of an open sidebar — out over the chat to float it as an independent window, or click the **Pop out** button in the sidebar header. You can keep multiple windows open at once (for example, Lorebooks and Presets alongside your chat), resize from any edge or corner, snap to the right edge, collapse a window into a compact pill, navigate and edit entries right inside the window, or click **Dock** to return it to the sidebar.

</details>

<details>
<summary><b>Can I use Pocket Tavern with SillyTavern hosted on my PC or a server?</b></summary>
<br>

Yes. Install it once on that SillyTavern instance and open the URL from any device — your phone automatically gets the phone layout and your computer gets the desktop layout, sharing the exact same chats.

</details>

<details>
<summary><b>Everything feels too big (or too small).</b></summary>
<br>

Adjust **Density** (**Compact** / **Comfortable**) and **Text size** (**XS / S / M / L / XL**) under **Settings → Chat and layout**. On desktop, you can also adjust **Chat width** there or drag the sidebar edge to resize it.

</details>

<details>
<summary><b>How does the Voice speech-to-text mic work?</b></summary>
<br>

Enable it under **Settings → Pocket Tavern → Voice input**. Choose free built-in **Browser voice** or **Whisper API** (OpenAI, Groq, or a local Whisper endpoint; keys stay strictly on your device). Pocket Tavern automatically corrects character, persona, and lorebook names from your active chat, handles spoken punctuation and RP cues, and optionally polishes text using your active chat context.

</details>

<details>
<summary><b>Where did the bottom tabs go inside a chat on my phone?</b></summary>
<br>

They tuck away while chatting so you don't tap them accidentally. Tap **‹** to return to Chats, or tap the arrow in the message box to reveal them. To keep them always visible, turn off **Hide tabs in a chat** under **Settings → Pocket Tavern**.

</details>

<details>
<summary><b>Does it work with Guided Generations and other extensions?</b></summary>
<br>

Yes. Extension settings live under **Settings → Extensions**, tools under **`+`** in the message box, and Guided Generations actions sit neatly inside the compass button next to Send (hold to repeat your last action, or turn off **Guided Generations button** under **Settings → Pocket Tavern** to restore its own row). For lorebook extensions like World Info Drawer, you can also toggle **Settings → Pocket Tavern → Lorebook interface**.

</details>

<details>
<summary><b>My chat background isn't showing, or where did SillyTavern's UI Theme list go?</b></summary>
<br>

Pocket Tavern's built-in themes come with their own clean backgrounds. Pick any background under **Settings → Appearance → Chat background** (or switch off **Theme background**) to show your own picture behind tinted, readable message cards with zero blur. All of SillyTavern's native UI themes live under **Settings → Appearance → From SillyTavern**, and **Your theme** uses SillyTavern's theme colors directly.

</details>

<details>
<summary><b>I only want Pocket Tavern on my phone (or want native SillyTavern temporarily).</b></summary>
<br>

Set **Settings → Pocket Tavern → Use it on this device** to **Phones only**, or tap **Use SillyTavern for now** to return to native SillyTavern for the current visit with a pill to switch back anytime.

</details>

<br>

## Privacy

> [!NOTE]
> - Pocket Tavern only changes the interface — your characters, chats, lorebooks, presets, and SillyTavern themes are never modified or moved.
> - Settings live inside SillyTavern's standard extension settings; unsent drafts, desktop panel/window layouts, and optional Whisper API keys stay local to your browser.
> - **Pocket Sync** encrypts all synced data locally with `AES-256-GCM` before upload and never syncs `secrets.json`.
> - **Translate** uses Google Translate from your browser or your configured SillyTavern Chat Translation service.
> - **SillyTavern updates** queries GitHub for the latest SillyTavern version only when you open **Settings → About → SillyTavern updates**.

<br>

## Feedback & Support

<table>
<tr>
<td width="50%" valign="top">

#### 🐞 Bugs, ideas & contributing

Found a bug or have a suggestion? [Open an issue](https://github.com/brabro1/SillyTavern-PocketTavern/issues/new/choose) with a screenshot, your device/browser, SillyTavern version, and any relevant extensions. Pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/development.md](docs/development.md).

</td>
<td width="50%" valign="top">

#### ☕ Support Pocket Tavern

Pocket Tavern is free and open source forever. If it makes your time with SillyTavern smoother and you'd like to say thanks, buying a coffee on Ko-fi is always appreciated.

[![Support me on Ko-fi](https://img.shields.io/badge/Buy%20me%20a%20coffee-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/brabro)

</td>
</tr>
</table>

## Credits & License

- **[SillyTavern](https://github.com/SillyTavern/SillyTavern)** (AGPL-3.0) — the platform Pocket Tavern is built for.
- **[Lucide](https://lucide.dev)** (ISC) — icon design style. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Built with AI coding tools and tested across phone (Android + iOS WebKit) and desktop layouts before every release.

<div align="center">
<br>

Released under the [MIT](LICENSE) license.

<sub>Made for SillyTavern · <a href="#pocket-tavern">Back to top ↑</a></sub>

</div>
