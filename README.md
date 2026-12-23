<div align="center">

<a href="https://github.com/brabro1/SillyTavern-PocketTavern"><img src="docs/brand/banner.png" alt="Pocket Tavern: a calm app for SillyTavern on phones and computers" width="100%"></a>

# Pocket Tavern

**SillyTavern, as one calm and fast app on your phone and your computer.**

[![Release](https://img.shields.io/github/v/release/brabro1/SillyTavern-PocketTavern?label=release&color=E8783A&style=flat-square)](CHANGELOG.md)
[![Status](https://img.shields.io/badge/status-alpha-F2B33D?style=flat-square)](#still-in-alpha)
[![SillyTavern](https://img.shields.io/badge/SillyTavern-1.19%2B-6c4bd8?style=flat-square)](https://github.com/SillyTavern/SillyTavern)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/support-Ko--fi-FF5E5B?logo=ko-fi&logoColor=white&style=flat-square)](https://ko-fi.com/brabro)

[Install](#install) · [What you get](#what-you-get) · [User guide](docs/guide.md) · [What's new](CHANGELOG.md)

</div>

Pocket Tavern is a SillyTavern extension that replaces its crowded screens with a clean app: bottom tabs on a phone, a side rail on a computer, and every setting explained in plain words. It only changes how SillyTavern looks and works. Your characters, chats, presets and lorebooks stay exactly where they are, and turning it off brings SillyTavern back as it was.

<a id="still-in-alpha"></a>

> [!WARNING]
> **Still in alpha.** Pocket Tavern is under active development, so expect rough edges and changes between updates. Keep backups of your SillyTavern data. If Pocket Tavern ever hits an error, it steps aside by itself and gives you plain SillyTavern back, with a button to return.

<table>
<tr>
<td width="25%"><img src="docs/screenshots/chat.jpg" alt="A chat on a phone"></td>
<td width="25%"><img src="docs/screenshots/recent.jpg" alt="Chats, grouped by character"></td>
<td width="25%"><img src="docs/screenshots/characters.jpg" alt="Characters as picture cards"></td>
<td width="25%"><img src="docs/screenshots/settings-place.jpg" alt="Settings"></td>
</tr>
</table>

<p align="center"><img src="docs/screenshots/desktop.jpg" alt="On a computer: the rail and a panel beside the chat"></p>

## What you get

| | |
| :-- | :-- |
| 📱 **Made for phones** | Five tabs (Chats, Characters, Lorebooks, AI, Settings), full-screen pages, the back gesture, and a message box that stays above the keyboard, iPhone included. |
| 💻 **Made for computers** | A rail with pages beside the chat, floating windows you can pop out, <kbd>Ctrl</kbd>+<kbd>K</kbd> to search everything, and a panel you resize by its edge. |
| 💬 **Better chatting** | Chats grouped by character, swipe arrows, a formatting bar, a Draft helper that writes or polishes your message, voice input, translation and the model name on each reply. |
| 🗂️ **Clearer screens** | Characters as picture cards, lorebook entries as cards, one tidy presets card, and a line under every setting saying what it does. |
| 🎨 **Your look** | 17 themes or your own, accent colours, two styles, five chat looks, fonts, density, corners and shadows, and your own CSS for the details. |
| 🛟 **Safe by design** | It never writes your data itself, steps aside on any error with your chats untouched, and speaks 7 languages, Arabic right to left. |

## Install

1. In SillyTavern, open **Extensions** → **Install extension**.
2. Paste `https://github.com/brabro1/SillyTavern-PocketTavern` and install.
3. Reload the page.

Needs **SillyTavern 1.19** or newer, on Android, iPhone, iPad, Windows, macOS or Linux.
**Update** from **Settings → About → Update Pocket Tavern**. **Remove** it from **Extensions → Manage extensions**.

<details>
<summary>Installing from Termux</summary>

```bash
cd ~/SillyTavern/data/default-user/extensions
git clone https://github.com/brabro1/SillyTavern-PocketTavern
```

Then reload SillyTavern in your browser.
</details>

## Find your way

| You want | Go to |
| :-- | :-- |
| Model, preset, connection, prompts | **AI** on a phone · **Presets**, **API**, **Formatting** on the rail |
| Themes, accent, chat background | **Settings → Appearance** |
| Chat look, text size, avatars, names | **Settings → Messages** |
| Layout, density, corners, interface font | **Settings → Interface** |
| Your own CSS | **Settings → Your CSS** |
| Voice input, Draft helper, sync, every switch | **Settings → Pocket Tavern** |
| Plain SillyTavern for a while | **Settings → Pocket Tavern → Use SillyTavern for now** |

The [user guide](docs/guide.md) covers the rest, including syncing a phone and a computer, starting SillyTavern with one tap on Android, and the extensions Pocket Tavern works with.

<details>
<summary>More screenshots</summary>
<br>

<table>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/character-page.jpg" alt="A character's page"><br><sub>A character's page</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/lorebook-entries.jpg" alt="Lorebook entries as cards"><br><sub>Lorebook entries</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/presets.jpg" alt="The presets card and sliders"><br><sub>Presets</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/chat-options.jpg" alt="+ in the message box: write, reply and tools"><br><sub>Reply and tools</sub></td>
<td align="center"><img src="docs/screenshots/context.jpg" alt="How full the context is"><br><sub>Context</sub></td>
<td align="center"><img src="docs/screenshots/themes.jpg" alt="Appearance and themes"><br><sub>Appearance</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/light.jpg" alt="The Paper light theme"><br><sub>Paper theme</sub></td>
<td align="center"><img src="docs/screenshots/bubbles.jpg" alt="The Bubbles chat look"><br><sub>Bubbles look</sub></td>
<td align="center"><img src="docs/screenshots/before.jpg" alt="SillyTavern on a phone without Pocket Tavern"><br><sub>Before Pocket Tavern</sub></td>
</tr>
</table>
</details>

## Your data

- Characters, chats, presets and lorebooks are only changed through SillyTavern's own controls. Pocket Tavern never moves or rewrites them.
- Its settings live in SillyTavern's extension settings. Drafts, window layouts and an optional Whisper key stay in your browser.
- Sync encrypts everything on your device (AES-256-GCM) before upload and never syncs `secrets.json`.
- Translate uses Google Translate from your browser, or SillyTavern's Chat Translation if you set it up.

## Help and support

Found a bug or have an idea? [Open an issue](https://github.com/brabro1/SillyTavern-PocketTavern/issues/new/choose) with a screenshot, your device and your SillyTavern version. Pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/development.md](docs/development.md).

Pocket Tavern is free and always will be. If it makes your evenings with SillyTavern nicer, you can [buy me a coffee on Ko-fi](https://ko-fi.com/brabro).

## Credits

Built for [SillyTavern](https://github.com/SillyTavern/SillyTavern) (AGPL-3.0). Icons follow [Lucide](https://lucide.dev)'s style (ISC), and the lorebook assistant builds on [WorldInfo Workspace](https://github.com/Alamion/SillyTavern-WorldInfo-Workspace) by Alamion (MIT), see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Made with AI coding tools and tested on Android, iPhone and desktop before every release. Released under the [MIT](LICENSE) license.
