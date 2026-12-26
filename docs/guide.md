# Getting around Pocket Tavern

> [!NOTE]
> This guide describes **Pocket Tavern 4.0**. Coming from 2.x? The table at the end shows where everything went.

Pocket Tavern has **five places**. On a phone they are the tabs at the bottom. On a computer the menu on the left also has a direct way to Presets, API, Personas, Formatting, Backgrounds and Extensions.

| Place | What you do there |
|---|---|
| **Chats** | Pick up a chat where you left it, or search for anything |
| **Characters** | Browse your characters and groups, start chats, edit cards |
| **Lorebooks** | Turn lorebooks on and off, and edit their entries |
| **AI** | See if you're connected, and pick the model and preset |
| **Settings** | Appearance, personas, SillyTavern's settings, extensions, and Pocket Tavern itself |

## The first time

On a SillyTavern nobody has set up yet, Pocket Tavern starts with three small steps: where your AI comes from, who you are, and who you want to meet. You can skip any of them.

- **You have a key:** paste it. Pocket Tavern finds out which service it belongs to and asks the AI for one word to see that it works.
- **The AI runs on a computer:** start KoboldCpp, LM Studio, Ollama or a similar program, load a model, and choose **Look for it**. For another computer in your network, type its address.
- **You don't have one yet:** the page lists where to get one, what is free, and who can read what you send.

You can open the steps again in **Settings → About → First steps**, or with **Help me connect** on the AI page.

---

## On a phone

```
 A place                          A chat
┌───────────────────────────┐    ┌───────────────────────────┐
│ Chats                     │    │ ‹  (◉) Seraphina       ⋯  │ ← back · who you're talking to · chat menu
│ [ Search everything     ] │    │                           │
│                           │    │   messages                │
│ Pinned                    │    │                           │
│ Recent                    │    │                           │
│                           │    │ ┌───────────────────────┐ │
├───────────────────────────┤    │ │(◉) Message…   +   ➤   │ │ ← your persona · + more · Send
│ Chats Chars Lore  AI Sett.│    │ └───────────────────────┘ │
└───────────────────────────┘    └───────────────────────────┘
  the five places, always at the bottom   (tabs step aside in a chat)
```

- **Open a chat** from Chats. The chat covers the tabs so you have the whole screen. Tap **‹** (or swipe back) to return.
- **Tap the name** at the top of a chat to see that character: start a **New chat**, see all your chats with them, or **Edit** them.
- **`+` in the message box** has quick-switch chips (Model, Preset, Persona), the Draft helper, reply actions (Regenerate, Continue, Impersonate, attach a file) and tools like Author's Note. Focusing the message box also shows a one-tap **RP formatting bar** (`*Italic*`, `"Quote"`, `**Bold**`, `(OOC)`).
- **The Draft helper works with big presets** (trackers, status panels, HUDs): your draft is written with the preset's own prose, voice and content rules, as a reply would be. Only what can't fit a message from you is left out (its headers, trackers, panels, word count, and rules that forbid writing your character), and anything like that the model adds anyway is cleaned off your draft. To keep every rule the preset puts after the chat, or leave them all out, see **Settings → Pocket Tavern → Draft helper → Model compatibility → Preset rules after the chat**. In a group it writes with the member you picked under **Writing as**.
- **Focus mode**, the button beside ⋯ at the top of a chat, gives the chat the whole screen. On a phone the top bar and tabs go away, and the browser's bars too where it allows (not on iPhone). Tap the round button in the corner, or go back, to leave it.
- **⋯ at the top of a chat** has everything about the chat: **Story**, **Scene view**, **Focus mode**, search in it, translate it, rename, select messages, export and delete.
- **Story** (⋯ at the top of a chat) helps you pick a chat up again. **Recap** has the AI read the chat and tell you what happened so far; update it when you like, or edit it yourself. **Moments** are the messages you saved with **Save moment** in a message's ⋯. **Map** shows every path you branched into: open one to go on from there.
- **Memory** (in **Story**) keeps what must not be forgotten: people, promises and secrets, turning points. Press **Look through this chat** and the AI lists what it found; you say what stays. What you keep goes with every reply, however long the chat gets. Change or delete any of it, write one yourself, or bring what another chat remembers.
- **Right now** (⋯ at the top of a chat) is where everyone is, what time it is and how they are. It shows as a line at the top of the chat, and the AI is reminded of it, so nobody changes rooms or clothes by accident. Open the line to change it or to look again.
- **When the AI reads along:** Memory and Right now look only when you ask. In their settings you can have them look every few messages or after every reply. Each look is one more request to your AI, and you can give it a smaller, cheaper connection.
- **What happens next** (**+** in the message box) thinks of things you could do or say; the one you choose goes in the message box for you to change. **The story does** has ideas for what could happen to you, buttons such as **Trouble arrives** or **A quiet moment**, and a line for your own. What you choose happens in the next reply.
- **Text them** (⋯ at the top of a chat, **Text** and their name) is messaging with the character on the phone, beside the story. They know what happened in it, and in the story they know what you texted about. In a group, choose who to write to.
- **Scene view** (⋯ at the top of a chat) shows the chat as a scene: the character on screen, and the story a few lines at a time. Tap anywhere, or press Space or →, to go on; ‹ or ← goes back. With SillyTavern's emotion pictures the character's face follows the mood of the reply; with one picture, that picture fills the scene. The chat's background is the place, if you chose one. You write and send as always. The button at the top shows it as a chat again, and each chat remembers which one you like.
- **Prompts** (**+** in the message box) opens your preset's prompts to turn them on and off, and going back returns to the chat. Do it often? **Settings → Pocket Tavern → Prompts button in a chat** puts a button for it at the top of every chat. It is there with Chat Completion, the kind of connection that has a list of prompts.
- **The persona button** (your picture in the message box) switches who you are.
- **The little ring** in the message box shows how full the model's memory is. Tap it to see what is using it: the character, your persona, lorebooks and the chat so far.
- **On a message:** tap ✎ to edit it, or ⋯ (or long-press the message) to pin a Story Moment, copy, branch or delete. Drag the last reply sideways for another version.
- **Characters** has one-tap quick filter chips and a **Filter** button for favourites, groups and tags. Long-press a card (right-click on a computer) for its menu. **Select several** (in **+** or in that menu) lets you tick as many as you like, then tag, favorite, duplicate, turn into personas or delete them together.
- **The assistant** helps you write characters, personas and lorebooks. **Ask the assistant** (a character's **⋯**, Personas' **⋯**, or the robot button in a lorebook) opens a talk about that one: ask what is weak, or say what should be different. Each change comes as a card you accept, edit or refuse, and **Undo** takes it back. It asks your AI only when you send it something. Its first page is one press away on the main screen: the robot at the top of **Chats** on a phone, or **Assistant** at the bottom of the side menu on a computer. It has everything in one place: ask it anything, something new, one you have, and what you have not finished.
- **The assistant also knows the app.** On its first page, in a chat or on the AI's pages, ask how something works or say what bothers you ("the letters are too small"). It looks in the settings and in this guide, then shows each change as a card: **Accept** sets it, **Undo** puts it back, **Show it** takes you there. Type a few words, such as "text size", and the settings that match show at once, without asking your AI. Keys, connections, extensions and presets are yours to change: it can only show you where they are.
- **The assistant in a chat.** When the AI speaks for you, writes too much, repeats itself or forgets who it plays, press **+** in the message box, then **Ask the assistant**. It reads the chat, the character and the settings, says what causes it, and offers a fix as a card: a rule in the **Author's Note** of this chat, a setting, or the character itself. You can also ask about the story so far. It never writes or changes a message.
- **The assistant on the AI's pages.** The robot at the top of **API**, **Presets** and **Formatting** explains the page you are on in plain words and helps when the replies are too short, too flat or forgetful. It never sees your keys. A setting it changes belongs to your preset: press **Save** on **Presets** to keep it there.
- **Make with the assistant** (Characters' **+**, Personas' **⋯**, or Lorebooks) turns an idea into a character, a persona for you, or a lorebook, in three steps. Say your **idea**, or press **Give me ideas**. The AI makes a short **plan** (what they want, fear and hide, how they talk, how it begins; for a lorebook, its entries), and you can change any line. Then it writes every part from that plan, and you check it and save. **Feel, length and more** has the finer choices. You can also write it all yourself. A persona or a lorebook can be made to fit the chat you have open.
- **Go through it part by part**, over a talk about a character or persona, opens all its texts. Say what should be better and in which parts, then press **Improve it**. **All a good one has** adds what is missing. **Save changes** writes only the parts that changed, and **Save as a new one** leaves the old one alone.
- **While you work on it**, open a part to type in it, make it shorter, longer or livelier, or say what to change. Select a few words first and only those change. The arrows step through its versions, and **What changed** shows the difference. **Check it over** lists what to fix, **Try them out** lets you talk to them before you save, and the picture is chosen or drawn at the top. Nothing is saved until you press the button at the bottom, and what you started is still there when you come back.
- **Make these your own:** **Settings → Pocket Tavern** has a page for the **Assistant** and one for **Story tools** (Story, Memory, Right now, What happens next, Texts, Scene view). Choose where the assistant shows, whether it helps with the app, which AI it uses and how much it reads, what new characters start with (length, layout, language, how the story is told), whether there is a plan first, words the AI should avoid, and which tools show. **What the AI is told** lets you change the instruction for each part or write your own. Each feature also has a switch that takes it out of every menu.
- **Lorebooks:** open one to see its entries, each with what it says, what brings it in, and a switch. Search them, sort them, or show only those that are off, always used or never used. **Select entries** changes several at once.
- **An entry** is one page: its name, what the AI reads, when it is used (keywords, always, or by meaning) and where it goes. **More** has the rest, such as who it is for, chance and timing. It saves by itself.
- **Try it** (a lorebook's **⋯**) shows which entries a text or the open chat would bring in, and why. It never asks the AI.
- **Advanced editing** (a lorebook's **⋯**) shows every choice of an entry in tabs, all entries in a table you can edit, folders, and one change for many entries. On a computer, **Whole width** gives it the whole window. **Settings → Pocket Tavern → Lorebook pages** has what a row shows and what new entries start with.
- **The assistant** (the robot beside **New entry**) writes and tidies a lorebook with you. Ask for new entries, better keywords or shorter texts, or what does not fit together.
- **SillyTavern's own lorebook editor** is still there under a lorebook's **⋯**, with the buttons other extensions add to it.
- **AI** shows your connection status, preset, live **Quick samplers** sliders, and links to Connection settings, Samplers and Formatting.
- **Close anything** with ✕, by dragging a sheet down, or with your phone's back gesture.
- Tapping the tab you're already on takes you back to the top of that place.

## On a computer

```
 No chat open                                  A chat, with a page beside it
┌──────┬────────────────────────────────┐    ┌──────┬──────────────┬─────────────────────┐
│Chats │ Chats                       🔍 │    │Chats │ Characters   │ ⌂ (◉) Seraphina   ⋯ │
│Chars │                                │    │Chars │ [ Search…  ] │                     │
│Lore  │ Most chatted                   │    │Lore  │              │   messages          │
│Preset│  (◉)  (◉)  (◉)  (◉)            │    │Preset│  ▢  ▢  ▢     │                     │
│ …    │ Recent                         │    │ …    │  ▢  ▢  ▢     │                     │
│Sett. │                                │    │Sett. │              │                     │
│      │                                │    │      │              │ ┌─────────────────┐ │
│Assist│                                │    │Assist│              │ │(◉) Message… + ➤ │ │
└──────┴────────────────────────────────┘    └──────┴──────────────┴─────────────────────┘
```

- **Chats** is the main screen. While no chat is open it fills the window; the house at the top of a chat brings you back to it.
- **The menu** on the left opens everything else in a **panel** beside your chat, so you can browse characters or change settings while the chat stays in view. **Assistant** is at the bottom.
- **Click the page you're on** again to hide the panel and give the chat the whole window. **Drag the panel's edge** to make it wider or narrower, or drag a menu icon over the chat to open that page in a floating window.
- Author's Note, CFG and token probabilities open in a column on the right.
- Message buttons stay faint until you point at a message.
- **On a tablet or a small laptop**, choose the layout yourself under **Settings → Interface → Layout**: Automatic, Phone or Desktop. Desktop needs a window at least 768 pixels wide.
- **Keyboard:**
  - <kbd>Ctrl</kbd>+<kbd>K</kbd> (<kbd>⌘</kbd>+<kbd>K</kbd> on a Mac) searches everything: characters, chats, lorebooks, settings and pages. The magnifying glass at the top of **Chats** does the same.
  - <kbd>Esc</kbd> closes the top menu or dialog, then goes back in the panel.
  - <kbd>Enter</kbd> sends and <kbd>Shift</kbd>+<kbd>Enter</kbd> adds a line, or the other way round if you changed SillyTavern's Send on Enter setting.

---

## Making it yours

Four rows at the top of **Settings** hold how Pocket Tavern looks, and each choice is in one place only:

- **Appearance: style and themes.** **Style** changes every page: **Quiet** is words and rows, **Picture first** shows your last chat as one large picture, bigger portraits, and the character's picture at the top of the chat. Then pick a theme, or make your own: **New theme** starts from the theme you use, a built-in one, or a single colour. The editor shows every colour with how well text reads on it (aim for the green numbers), and every change shows straight away. While your theme is in use, **Edit** opens it again; its **⋯** has **Export as a file**, **Copy as text**, **Duplicate** and **Delete**. Add someone else's with **Import**. **Export everything** saves your themes, bar themes, CSS and choices as one file.
- **Chat background: your picture behind the chat.** Pick one under **Settings → Appearance → Chat background**. It is behind your messages, and behind **Chats** while no chat is open; **Show on the main screen** turns the second off. **Background dim** darkens it, and **Theme background** shows the theme's own background instead. In SillyTavern a picture can also be locked to one chat, which then keeps it.
- **Bar themes: a picture for the menu and the top bar.** **Settings → Appearance → Bar themes** dresses the bars around the app, over any theme: the menu at the side and the top bar on a computer, the tabs and the top bar on a phone. Pick one under **Ready made**, or:
  - **Find themes** looks through the thousands of free themes made for Firefox on Mozilla's site. **Use** puts one on. The words you search for go to Mozilla (addons.mozilla.org), and the theme is downloaded from there and kept in your SillyTavern.
  - **Make your own** starts from a picture, from colours, from the one in use or from a ready-made one.
  - **Open a file** takes a Firefox theme (`.xpi`), a picture, or a bar theme someone shared.

  While one of yours is on, **Edit** changes its picture, how it lies, how much colour lies over it, and its colours. Its **⋯** has **Duplicate**, **Export as a file** and **Delete**. **Where they show** turns them off on the menu or the top bar, and stops moving pictures.
- **Messages: the chat.** Chat look, text size and font, avatars, names, the model on replies, timestamps, spacing and the message box.
- **Interface: everything around the chat.** Layout, density, how round things are, how strong the shadows are, whether surfaces have outlines, the interface font and animations.
- **Your CSS**, for people who like code. Start from an example or a blank piece, and each piece has its own switch. **Design tokens** lists Pocket Tavern's colours and sizes as CSS variables. Use them and your rules will suit every theme. SillyTavern's own **Custom CSS** box is explained here too: it is set aside while a Pocket Tavern theme is on, because SillyTavern themes write their own CSS there; turn on **Use it with Pocket Tavern's themes** to keep it.

If your CSS ever makes the page unusable, add `?pt-safe` to the end of SillyTavern's address (for example `http://127.0.0.1:8000/?pt-safe`). Pocket Tavern then starts without your CSS, so you can fix or switch off the piece that caused it.

---

## When something is wrong

Pocket Tavern stays quiet while everything works. If the connection drops or SillyTavern stops answering, a banner appears at the top of your chat with a button that fixes it. A small dot also shows on **AI**. Open **AI** any time to see the connection, model and preset.

If Pocket Tavern itself runs into a problem, it steps aside by itself: SillyTavern's own screens appear, with a note that your chats are safe. Use **Back to Pocket Tavern** to try again, or reload the page. If it keeps happening, please [report it](https://github.com/brabro1/SillyTavern-PocketTavern/issues/new/choose). The browser console shows the error, marked `[Pocket Tavern]`.

## Switching back to SillyTavern

**Settings → Pocket Tavern → Use SillyTavern for now** shows the original SillyTavern for this visit. A **Back to Pocket Tavern** button in the corner brings you back. To choose where Pocket Tavern runs (everywhere, phones only, or not on this device), use **Use it on this device** on the same screen. Your characters, chats and settings are SillyTavern's either way. Pocket Tavern never stores them separately.

## Syncing phone and computer

Open **Settings → Pocket Tavern → Sync across devices** to connect a free AES-256 encrypted private GitHub vault (or WebDAV) with zero terminal commands, pair your second device in one tap with a `PTSYNC1:` code, switch anytime between **Synced copy** and **Normal local copy** without losing your vault or uploads, or export/import a full offline `.ptsync` backup or settings JSON. See the full [Sync guide](sync.md) for details.

## Starting SillyTavern with one tap on Android

If you run SillyTavern in Termux, Pocket Tavern can put a **SillyTavern** shortcut on your home screen. It starts SillyTavern and opens it in your browser.

1. Install **Termux:Widget** from the same place you got Termux (for example F-Droid).
2. Run this once in Termux:
   ```bash
   bash ~/SillyTavern/data/default-user/extensions/SillyTavern-PocketTavern/termux/setup.sh
   ```
3. Long-press your home screen → **Widgets → Termux:Widget** → **SillyTavern**. **Update SillyTavern** and **Stop SillyTavern** shortcuts are there too.

Set Termux's battery use to **Unrestricted** so Android doesn't close it. Add `--dir ~/your-folder` if SillyTavern lives elsewhere, or `--remove` to take the shortcuts away.

## Other extensions

Other extensions keep working. Their settings are in **Settings → Extensions**, and their buttons are under **+** in the message box. These were checked one by one:

- **Guided Generations:** one compass button beside Send, with each action explained (hold it to repeat the last one).
- **Quick Replies** and **Input History:** slim chips and a history button inside the message box.
- **World Info Drawer** and **WorldInfo Info:** fit beside the menu, or turn off **Settings → Pocket Tavern → Lorebook interface** to use theirs.
- **Moonlit Echoes:** while it is on, it draws the messages just as in SillyTavern, in your SillyTavern theme's colours (if that theme is dark and your Pocket Tavern theme is light, or the other way round, the chat follows Pocket Tavern's). Its chat style, preset and settings are at the top of **Settings → Messages**. Turn off **Moonlit Echoes draws the messages** there to go back to Pocket Tavern's own looks. Its colour is an accent in **Settings → Appearance**.
- **ScenePulse** (under **+ → Tools**), **Chat Completion Tabs**, **Chat Top Bar**, **Character Library** and **Message Summarize** fit in without changes.

### Going back to an older version

**Settings → About → Older versions** has every version of Pocket Tavern, back to the first one. Pick one and confirm: it is downloaded from GitHub, the page reloads, and it takes the place of the newest. Your chats, characters and presets are SillyTavern's, so they stay as they are. Pocket Tavern's own settings are kept for when you come back.

To come back, open SillyTavern's **Extensions** page and choose **Pocket Tavern version → Back to the newest version**. Turning the older one off, or deleting it, in **Manage extensions** does the same.

Older versions get no fixes, and some were made for an older SillyTavern.

### TauriTavern

Pocket Tavern also runs inside **TauriTavern**, the app version of SillyTavern. Install it there the same way, under **Extensions → Install extension**. TauriTavern's own settings are in **Settings → TauriTavern**, and it updates itself, so **SillyTavern updates** and **Install as an app** are not in **Settings → About** there. On Android, Back closes one thing at a time, as in the browser: a menu, then a page, then the chat. TauriTavern's speed options (**Panel Runtime** and **Chat DOM Virtualization**) can be on or off. While Pocket Tavern is on, Panel Runtime saves less memory, because Pocket Tavern uses those pages. TauriTavern has no NovelAI or KoboldAI Classic, so they are not offered there. TauriTavern's own **Agent**, an assistant that can use the app for you, has its own row on the **AI** page on a phone and its own place in the menu on a computer.

---

## Where did it go? (coming from 2.x)

| In 2.x | Now |
|---|---|
| More → API, the "Connected" text in the top bar | **AI** (problems show as a banner in the chat) |
| Presets tab | **AI** → Preset, Samplers |
| More → Formatting | **AI** → Formatting (or Prompts) |
| More → Quick switch | Persona: the message box. Model, preset, connection: **AI** |
| More → Personas | **Settings → Personas** (switch from the message box) |
| More → Themes, More → Backgrounds | **Settings → Appearance** (themes and the chat background) |
| More → Themes → Size, Message box, Chat look, Animations; Text size | **Settings → Messages** and **Settings → Interface** |
| More → Extensions | **Settings → Extensions** |
| More → Phone features / Features, More → Pocket Tavern settings | **Settings → Pocket Tavern** |
| More → Search everything | The search at the top of **Chats**, a magnifying glass on a computer (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>K</kbd> on a computer) |
| More → Recent chats | **Chats** |
| More → Chat history, the top-bar history button | Tap the name in a chat → **Chats** |
| More → Start a new chat, the top-bar new chat button | Tap the name in a chat → **New chat** |
| More → Translate chat, More → Search this chat | **⋯** at the top of the chat |
| More → What's new, updates, Install as an app | **Settings → About** |
| ☰ and the wand in the message box | **`+`** in the message box |
| The ^ button that showed the tabs in a chat | Tap **‹** to go back. The tabs are there |
| −/+ next to slider numbers | Tap the number to type it, or drag the slider (**Settings → Pocket Tavern → − and + beside sliders** brings them back) |
| Docs, GitHub and Discord on the start screen | **Settings → About** |
