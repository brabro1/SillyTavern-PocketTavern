<div align="center">

<a href="https://github.com/brabro1/SillyTavern-PocketTavern"><img src="docs/brand/banner.jpg" alt="Pocket Tavern: SillyTavern as one calm app, on your phone and your computer" width="100%"></a>

# Pocket Tavern

**SillyTavern, as one calm and fast app on your phone and your computer.**

[![Release](https://img.shields.io/github/v/release/brabro1/SillyTavern-PocketTavern?label=release&color=26262A&style=flat-square)](CHANGELOG.md)
[![Status](https://img.shields.io/badge/status-alpha-26262A?style=flat-square)](#still-in-alpha)
[![SillyTavern](https://img.shields.io/badge/SillyTavern-1.19%2B-26262A?style=flat-square)](https://github.com/SillyTavern/SillyTavern)
[![License](https://img.shields.io/badge/license-MIT-26262A?style=flat-square)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/support-Ko--fi-26262A?logo=ko-fi&logoColor=white&style=flat-square)](https://ko-fi.com/brabro)

[Install](#install) · [What you get](#what-you-get) · [User guide](docs/guide.md) · [What's new](CHANGELOG.md)

</div>

Pocket Tavern is a SillyTavern extension that replaces its crowded screens with a clean app: bottom tabs on a phone, a side menu on a computer, and every setting explained in plain words. It only changes how SillyTavern looks and works. Your characters, chats, presets and lorebooks stay exactly where they are, and turning it off brings SillyTavern back as it was.

<a id="still-in-alpha"></a>

> [!WARNING]
> **Still in alpha.** Pocket Tavern is under active development, so expect rough edges and changes between updates. Keep backups of your SillyTavern data. If Pocket Tavern ever hits an error, it steps aside by itself and gives you plain SillyTavern back, with a button to return.

<table>
<tr>
<td width="25%"><img src="docs/screenshots/recent.jpg" alt="Chats, the main screen"></td>
<td width="25%"><img src="docs/screenshots/chat.jpg" alt="A chat on a phone"></td>
<td width="25%"><img src="docs/screenshots/characters.jpg" alt="Characters as picture cards"></td>
<td width="25%"><img src="docs/screenshots/assistant.jpg" alt="The assistant proposing two changes to a character"></td>
</tr>
</table>

<p align="center"><img src="docs/screenshots/desktop.jpg" alt="On a computer: the story so far beside a chat shown as a scene"></p>

## What you get

| | |
| :-- | :-- |
| **Phone and computer** | Five tabs and full-screen pages on a phone. On a computer, a side menu with pages beside the chat, windows you can pop out, and <kbd>Ctrl</kbd>+<kbd>K</kbd> to search everything. |
| **An assistant** | Helps you write characters, personas and lorebooks, fixes replies that go wrong, and finds any setting. Every change is a card you accept or refuse, with Undo. |
| **Tools for your story** | A recap, a memory of what matters, where everyone is right now, ideas for what happens next, texting with a character, and chats shown as scenes. |
| **Clearer screens** | Lorebook entries as pages you can try out, characters as picture cards, and a line under every setting saying what it does. |
| **Your look** | Two styles, 17 themes or your own, five chat looks, and pictures for the menu and top bar, with thousands of free Firefox themes to choose from. |
| **Safe by design** | Your AI is asked only when you press something or turn it on. It steps aside on any error with your chats untouched, and it speaks 7 languages. |

## Install

1. In SillyTavern, open **Extensions** → **Install extension**.
2. Paste `https://github.com/brabro1/SillyTavern-PocketTavern` and install.
3. Reload the page.

Needs **SillyTavern 1.19** or newer, on Android, iPhone, iPad, Windows, macOS or Linux. It also runs in **TauriTavern**.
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
| Model, preset, connection, prompts | **AI** on a phone · **Presets**, **API**, **Formatting** in the menu on a computer |
| Themes, style, bar themes, chat background | **Settings → Appearance** |
| Chat look, text size, avatars, names | **Settings → Messages** |
| Layout, density, corners, your own CSS | **Settings → Interface** and **Settings → Your CSS** |
| The assistant | The robot at the top of **Chats** · **Assistant** in the menu on a computer |
| Recap, memory, scene view, texts | **⋯** at the top of a chat |
| Every switch, voice input, Draft helper, sync | **Settings → Pocket Tavern** |
| Plain SillyTavern for a while | **Settings → Pocket Tavern → Use SillyTavern for now** |

The [user guide](docs/guide.md) covers the rest, including syncing a phone and a computer, starting SillyTavern with one tap on Android, and the extensions Pocket Tavern works with.

<details>
<summary>More screenshots</summary>
<br>

<table>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/scene.jpg" alt="Scene view"><br><sub>Scene view</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/story.jpg" alt="Story: the recap"><br><sub>Story: the recap</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/texts.jpg" alt="Texting with a character"><br><sub>Texting with a character</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/lorebook-entries.jpg" alt="A lorebook"><br><sub>A lorebook</sub></td>
<td align="center"><img src="docs/screenshots/character-page.jpg" alt="A character's page"><br><sub>A character's page</sub></td>
<td align="center"><img src="docs/screenshots/bar-themes.jpg" alt="Bar themes"><br><sub>Bar themes</sub></td>
</tr>
<tr>
<td align="center"><img src="docs/screenshots/picture-first.jpg" alt="The Picture first style"><br><sub>The Picture first style</sub></td>
<td align="center"><img src="docs/screenshots/light.jpg" alt="The Paper theme"><br><sub>The Paper theme</sub></td>
<td align="center"><img src="docs/screenshots/before.jpg" alt="Before Pocket Tavern"><br><sub>Before Pocket Tavern</sub></td>
</tr>
</table>

<p align="center"><img src="docs/screenshots/desktop-bars.jpg" alt="On a computer, with a chat background and a bar theme"><br><sub>A chat background and a bar theme on a computer</sub></p>
</details>

## Your data

- Characters, chats, presets and lorebooks are only changed through SillyTavern's own controls. Pocket Tavern never moves or rewrites them.
- Its settings live in SillyTavern's extension settings. Drafts, window layouts and an optional Whisper key stay in your browser.
- Sync encrypts everything on your device (AES-256-GCM) before upload and never syncs `secrets.json`.
- **Find themes** searches Mozilla's site for Firefox themes, only when you use it.
- Translate uses Google Translate from your browser, or SillyTavern's Chat Translation if you set it up.

## Help and support

Found a bug or have an idea? [Open an issue](https://github.com/brabro1/SillyTavern-PocketTavern/issues/new/choose) with a screenshot, your device and your SillyTavern version. Pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/development.md](docs/development.md).

## Supporters

Pocket Tavern is free and always will be. If it makes your evenings with SillyTavern nicer, you can [buy me a coffee on Ko-fi](https://ko-fi.com/brabro). Thank you to everyone who has:

<!-- supporters:start -->
- *Your name could be the first one here.*
<!-- supporters:end -->

## Credits

Built for [SillyTavern](https://github.com/SillyTavern/SillyTavern) (AGPL-3.0); Seraphina and the forest in the pictures come with it. Icons follow [Lucide](https://lucide.dev)'s style (ISC), and the assistant builds on [WorldInfo Workspace](https://github.com/Alamion/SillyTavern-WorldInfo-Workspace) by Alamion (MIT), see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Made with AI coding tools and tested on Android, iPhone and desktop before every release. Released under the [MIT](LICENSE) license.
