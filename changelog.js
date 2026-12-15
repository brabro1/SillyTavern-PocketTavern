/** Shown in More → What's new, and once after each update. Newest first. */
export const CHANGES = [
    {
        version: '3.5.0',
        items: [
            "Settings is clearer: Appearance (themes, including your own), Messages, Interface and Your CSS, each choice in one place and every row with its own icon. Make your own themes from one colour or any theme, choose corners, shadows and the interface font, and write your own CSS beside SillyTavern's Custom CSS.",
            "Softer edges: bars, cards, fields and menus stand apart by their shade and a soft shadow, while the seams and dividers that guide you stay (Interface → Edges brings every line back). On a computer, the panel's edge has a visible grip to drag. SillyTavern's logo is back on the Welcome screen.",
            "The Draft helper now works with big roleplay presets (trackers, status panels, HUDs): it leaves out their long rules, cleans their panels off your draft, and in a group writes with the right member's card.",
            "Group chats open reliably from Chats and Search (#43), a group's tools are tidy labelled buttons (#44), and Filter settings, a message's ⋯, chat renaming and lorebook filters all work better.",
            "Each reply shows the model that wrote it, everything on a character's card works without opening their chat, and rows of unlabelled icons have names now.",
        ],
    },
    {
        version: '3.4.0',
        items: [
            "On a computer, drag any rail tab or open sidebar header out over the chat — or click Pop out in the top bar — to open multiple movable, resizable, collapsible floating multitasking windows at once. Browse and edit Lorebooks (including the 4-tab entry editor), Characters, Presets, Prompts, Settings, Extensions, and Chats right inside any floating window, snap to the right edge, or dock back into the sidebar anytime.",
            "Redesigned the Presets selector card across all APIs with a clean header (title, active Linked badge, and one ⋯ menu for Link, Import, Export, Restore, and Delete), a full-width preset picker, and one balanced row of labelled Save, Save as, and Rename buttons.",
            "Overhauled every slider and number input across Pocket Tavern and SillyTavern with a crisp filled track, elevated thumb, and compact rounded value pill that selects on focus, plus added clear plain-language descriptions to every Pocket Tavern and SillyTavern setting.",
            "On a computer, scrollbars now stay whisper-thin until you hover and smoothly animate wider into an easy-to-grab pill, and editing a message stays cleanly inside the chat column so the rail and sidebar never cover it (#42).",
            "On a phone, scrollbars are now completely hidden with zero generation-time scrollbar flicker on Android and foldable devices (#41).",
        ],
    },
    {
        version: '3.3.0',
        items: [
            "New context-aware Voice speech-to-text mic right in the message box: speak naturally with Browser voice or Whisper API (OpenAI, Groq, or a local server), with automatic character/persona/lorebook name correction, spoken punctuation and roleplay cues, optional AI polish using your active chat context, Tap-to-talk or Hold-to-talk, and one-tap Undo (Settings → Pocket Tavern → Voice input).",
            "Noticeably lighter and smoother on both phones and computers: cut scrolling script work by ~34% with zero blocked frames on long chats, removed hot CSS :has() invalidations across settings and sliders, skipped redundant chat reloads when switching chats or editing the active character, and added lazy rendering for character cards.",
            "Comprehensive UX and navigation polish across every corner: tapping the chat header now opens the character's page (and Back returns straight to the chat), switching tabs cleanly closes open lorebook entries without hijacking Back, editing folded long messages no longer clips the editor, cancelling Delete exits edit mode cleanly, Draft Helper cancels safely on chat switch, pinned messages stay aligned after deletions, and Settings/Appearance/Personas/Search everything edge cases are fixed.",
            "On a computer, Focus mode automatically exits when opening a panel and restores the rail highlight, Prompt Editor shows Back and the prompt name, Chat ⋯ pops beside its button even with Chats open, and Format bar / Jump to latest / Typing indicator stay visible beside side panels.",
            "New Extra small (XS) chat text size under Settings → Chat and layout (#38), a new Short timestamps toggle under Settings → Pocket Tavern → Chat to keep SillyTavern's full timestamps (#39), plus full compatibility with World Info Drawer (#20), WorldInfo Info (#17), and All But This Swipe / slash commands no longer leaving the typing indicator stuck on screen (#40).",
        ],
    },
    {
        version: '3.2.3',
        items: [
            "Live zero-reload Pocket Sync: updates between phone and desktop now sync automatically in the background without opening Settings or reloading — using an 8-second ETag heartbeat, 1.5-second local change debounce, dirty-only incremental pushes, checkpointed chunked uploads, and live UI updates for chats, characters, lorebooks, and presets.",
            "Edit, rename, re-picture, tag, favourite, duplicate, or delete any character without opening their chat: pending edits now flush immediately when you tap Back, replacing pictures/GIFs updates the right character immediately, and tags open a direct picker.",
            "Fixed: Extensions menus now stay open when tapped (#37), switching or re-applying a Connection Profile saves and triggers SillyTavern's native handler properly, Character cards fill a clean 2:3 frame without shrinking on first open, the Welcome screen's Pick up where you left off chats appear on first load, and choosing a persona in a chat now locks and saves it to that chat so switching chats never overwrites it.",
            "On a phone, the Welcome home screen now sits and scrolls cleanly above the bottom tab bar so the last recent chat is never cut off.",
        ],
    },
    {
        version: '3.2.2',
        items: [
            "Much faster Pocket Sync: GitHub uploads now compress payloads with gzip, bundle all presets/themes/quick replies into one file, and commit everything atomically via the Git Data API — turning minutes of sequential uploads into a couple of seconds with zero rate limits.",
            "Reliable Phone ↔ Desktop transfer: pairing a second device now pulls your vault data cleanly instead of being overwritten by local defaults, shows a 1-tap Reload now banner after downloads, and keeps stable content hashes so returning to your phone never triggers a re-upload loop.",
            "New 1-tap Synced copy ⇄ Normal local copy switcher (Settings → Pocket Tavern → Sync across devices): switch any device back to its own normal local copy fast without losing your vault, encryption key, or uploads, and switch right back to Sync in one tap.",
        ],
    },
    {
        version: '3.2.1',
        items: [
            "Built-in automatic Cross-Device Sync (Settings → Pocket Tavern → Sync across devices): connect phone and desktop with zero terminal commands via an AES-256 encrypted private GitHub vault (auto-created in one tap) or WebDAV, 1-paste device pairing codes, persistent offline change queuing that catches up automatically when internet returns, plus 1-tap offline .ptsync full backups.",
            "On a phone, noticeably faster and more responsive when opening chats, entering a character, scrolling long chats, and opening Settings/Characters/Presets (coalesced message rendering, lazy offscreen card layout, no full-chat layout spikes on long chats, instant character chat transitions, and lighter hero blur).",
            "The Lorebooks pill in + (Reply and tools) now counts active lorebooks across all scopes — Global, Character (primary & additional), Chat, and Persona — and opens a quick sheet to manage all four right from the chat.",
            "Fixed: the Context sheet ring no longer shows a double %% (46%% → 46%), desktop Focus mode extends the top bar edge-to-edge without cutting off on the left (#36), and updating or installing Pocket Tavern while disabled never breaks vanilla SillyTavern (#35).",
        ],
    },
    {
        version: '3.2.0',
        items: [
            "On a computer, a direct 10-icon left rail (Chats, Characters, Lorebooks, Presets, API, Personas, Formatting, Backgrounds, Extensions, Settings), sidebar-integrated sheets that never dim or cover the chat, and a flat depth-1 Settings overview with zero extra clicks.",
            "Redesigned Presets across all APIs (Chat Completion, Text Completion, NovelAI, KoboldAI and Horde) with one unified preset card, tailored tabs (Parameters | Prompts | Advanced, Core | Advanced, Core | Order & Bias) and clean carded sliders, plus modern grouped SillyTavern Settings with 1-tap quick section pills and hidden redundant theme/blur controls.",
            "Smarter Chats and writing tools: fixed Today/Yesterday chronological sorting, reworked the top strip into usage-ranked Most chatted cards, added a Recent | By character view toggle and quick + New chat button, upgraded Draft Helper 2.0 (Smart / Follow preset / Clean modes with zero duplicate writing), and added a Universal Full-Screen Editor (⛶) across SillyTavern.",
            "Phone ↔ Desktop Sync (Settings → Pocket Tavern → Sync across devices), clean Welcome home screen by default, overhauled Delete messages selection bar with subtle UI glow accents, and fixes for GitHub issues #21–#33.",
        ],
    },
    {
        version: '3.1.0',
        items: [
            "Redesigned Lorebooks: entries are now scannable cards with status strips, clickable Triggered/Constant/Vectorized pills, content previews, keyword chips and quick filters (All, Enabled, Constant, Disabled). Opening an entry shows a structured 4-tab editor (Content, Triggers, Placement, Advanced).",
            "Themes, accents and reading comfort: three new themes (Obsidian Gold, Velvet and Sepia Book — 17 total), custom Accent colour swatches, optional Match character colour tinting, a Background dim slider, curated Reading fonts (System, Serif, Mono) and a new Editorial chat look.",
            "Richer chatting: Focus mode hides the bars while reading, a floating RP formatting bar (*Italic*, \"Quote\", **Bold**, (OOC)) sits above the message box when typing, live writing indicator and quiet calendar day dividers appear in chats, plus Story Moments (pin important messages) and Chat insights under the chat ⋯ menu.",
            "Faster controls everywhere: live Quick samplers on the AI page, quick-switch chips (Model, Preset, Persona) inside +, one-tap Character filter chips, compact message timestamps with a Copy button on code blocks, a single-row scrollable Quick Replies bar and a refreshed Welcome screen.",
            "Noticeably faster and steadier: smoother streaming with fewer dropped frames, responsive typing without restyling long chats, steady tab switching without transparent flashes or background-refresh flickers, and instant header updates when closing pages.",
        ],
    },
    {
        version: '3.0.1',
        items: [
            "Lorebook interface option (Settings → Pocket Tavern → Characters and lorebooks): switch between Pocket Tavern's lorebooks UI and SillyTavern's own World Info on phones, computers, both, or off — so lorebook extensions like World Info Drawer and World Info Workspace work undisturbed.",
            "Extensions button option (Settings → Pocket Tavern → Navigation): adds a dedicated Extensions button to the tab bar and rail for extension menus and settings. Extension menus also have their own group with their icons in Settings and show up in Search everything.",
            "On a computer, dragging the edge of the panel to resize it no longer snaps back to the default width on click when a Pocket Tavern page (Chats, Settings, AI, Lorebooks) is open.",
            "Fixed: toggling Settings (or returning to Chats) now consistently returns to the main Settings menu from every sub-menu, including Extensions, Personas and SillyTavern.",
            "Visual and reliability polish: picker values in settings rows no longer cut off early, desktop theme cards size cleanly to the panel width with subtle elevation, and timers and chat fade-in handling are tighter.",
        ],
    },
    {
        version: '3.0.0',
        items: [
            "Pocket Tavern 3.0: rebuilt from the ground up with five places, the same on a phone and a computer: Chats, Characters, Lorebooks, AI and Settings. There is no More menu any more; everything lives in exactly one place.",
            "Chats is the new home: your recent and pinned chats, and one search for chats, characters, lorebooks and settings. In a chat, ‹ goes back, ⋯ holds the chat's actions (search, translate, rename, chat files), and + in the message box replaces ☰ and the wand.",
            "Characters has a Filter sheet, Favorites as portrait cards and a page for each character. AI shows whether you're connected, with your preset, connection, samplers and formatting one tap away. Settings is a short list: Appearance (themes and the chat background), Chat and layout, Personas, SillyTavern, Extensions, Pocket Tavern and About.",
            "Safer: if something in Pocket Tavern goes wrong, it steps aside and SillyTavern's own screens show, with a button to come back. Settings → Pocket Tavern → Use SillyTavern for now does the same on purpose. Every switch is still there.",
            "For theme and extension authors: classes, ids and variables now start with pt- instead of stmui- (html.pt-on, .pt-*, --pt-*). Your settings carry over.",
        ],
    },
    {
        version: '2.28.1',
        items: [
            "Lists in messages and in the AI's thinking indent about four characters instead of eight, so nested lists keep their width on a phone.",
            "Backgrounds: the − and + buttons are gone. Pocket Tavern always shows thumbnails big enough to choose from, so they did nothing.",
            "On a computer, Chat Top Bar sits on the chat column again when Moonlit Echoes is on (it was centred on the whole window).",
        ],
    },
    {
        version: '2.28.0',
        items: [
            "A calmer look, second step: one set of text sizes, corners in two sizes, even spacing and shorter, smoother animations everywhere. Messages are 15px on a phone and 16px on a computer. Swipe arrows are two simple round buttons, Send gives a short press instead of a flying plane, and notifications and the notes inside pages (like “Grayed-out options…” in Formatting) are calm cards with a small coloured icon.",
            "Recent chats and Chat history show each chat with its last message drawn like a message, in your theme's colours, and ⋯ to pin, rename, export or delete. The start screen's buttons each do one thing: hide the message box, settings, and one arrow to fold the list.",
            "Choosing a character shows their sheet first: Chat, New chat, Edit and their recent chats (turn it off with Character preview). Edit opens their card without opening their chat; only Chat or Recent chats on the card (or a button that needs the chat, like Delete) opens it. The A–Z strip has a light that follows your finger and a lens on the letters. On a computer, every list has a slim scrollbar.",
            "Fixed: a SillyTavern theme picked before installing (Cappuccino, Azure) kept drawing its bubbles under Pocket Tavern's theme; the context ring could stay on a tiny number such as 64 tokens; More… on a character card slid under the Description tabs; SillyTavern themes now keep your own User Message and AI Message colours.",
        ],
    },
    {
        version: '2.27.0',
        items: [
            "Easier to find your way: Formatting and Extensions open on a short list like Settings, each section or extension on its own page. With Chat Completion, Presets has Parameters and Prompts tabs. Export on a character card opens a clear PNG or JSON choice.",
            "Easier to read: SillyTavern themes such as Cappuccino keep their dark message cards over a chat background (they went pale over bright pictures), the start screen's chats stand out more, and quotes and code blocks have room around them.",
            "Works with Moonlit Echoes: message cards keep their colour, switches keep their shape, and the character card's buttons and the Personas buttons stay in their rows. Chat Completion Tabs' bar sits flush at the top of Presets, and Character Library's panel fits between the bars (Back closes it).",
            "Fixed: lorebook keyword chips kept the old keywords after an edit, the swipe arrow sat beside the text with SillyTavern's Bubbles style, and the Backgrounds tabs ignored clicks near their edges. A missing picture shows the name's initials, and pages no longer repeat their name under the top bar.",
            "Many smaller fixes from a full check of the code: a 44px Send button, warning and success colours that stay readable on light themes, steadier chat translation and search, better Arabic layout, and a cleaner switch-off. On a computer, the phone-only Vibration and Hide tabs options are hidden.",
        ],
    },
    {
        version: '2.26.0',
        items: [
            "A calmer look, first step: a new default theme, Pocket (graphite with one blue accent), and Pocket Light. Pick them under More → Themes; your current theme stays as it is.",
            "Nothing is blurred any more. Over a chat background the messages are tinted cards, so your picture still shows, and the bars, pages, menus and message box are solid and easy to read. It is also lighter work for your phone.",
            "The other themes are flat now: no glows behind the chat. Neon is now Abyss, a calm near-black blue with the same cyan accent.",
        ],
    },
    {
        version: '2.25.1',
        items: [
            "Fixed: with blur on (SillyTavern's No Blur Effect off), tapping edit on a message hid the message box but showed no editor, and an opened lorebook entry got stuck. Both editors were drawn far above the screen. They open in place now, with the keyboard.",
        ],
    },
    {
        version: '2.25.0',
        items: [
            "Glass with SillyTavern's No Blur Effect on: the bars, pages, menus and the message box are solid now, so the chat behind them no longer shows through as readable text. Messages keep their see-through cards over your picture.",
            "On a phone, messages are no longer blurred one by one (that was the heaviest work while a reply streams in); their cards are a little more solid instead. The bars, menus and message box keep their blur.",
            "Notices (toasts) now show above Pocket Tavern's menus and sheets, where you can tap them. Tables in messages scroll sideways instead of cutting words in half.",
            "On a computer, clicking beside an open page keeps it open without blocking other menus and extensions that close on an outside click. More shows SillyTavern's last page or two as rows instead of a lone tile.",
            "Turning Pocket Tavern off now leaves your browser's install prompt, the copy button helper and the character search box exactly as they were. Also fixed: Enter while typing with an IME (Japanese, Chinese), and holding Ctrl+K.",
        ],
    },
    {
        version: '2.24.1',
        items: [
            "On the narrowest phones (320–372px) with Guided Generations, the buttons in the message box no longer get squeezed to a sliver. The context ring steps aside there; Quick switch still shows how full the context is.",
            "In Arabic, the arrows in More and other lists point the way you read, and the chat's name sits next to its picture in the top bar.",
            "On a computer, Escape closes Search this chat and an open lorebook entry before the page, and Enter in Search everything (Ctrl+K) opens the first result. In Search this chat, Shift+Enter goes to the newer match.",
            "Presets and Backgrounds, tidied (thanks to a report on Reddit): the prompt dropdown has its own full-width line under its buttons, so you can read the prompt you picked; preset buttons no longer wrap 3 + 1 beside the name; and on a 1366 × 768 screen the Backgrounds buttons no longer cover the Chat tab. With Moonlit Echoes on, the swipe arrows stay together in one pill.",
            "Fixed: Delete message in the message menu sometimes did nothing on a slow phone. Lorebook chips have a full-size × to remove them. The Translate chat sheet now says Google Translate is asked straight from your browser.",
        ],
    },
    {
        version: '2.24.0',
        items: [
            "Glass: with a chat background set, every theme turns see-through like SillyTavern's own look, only tidier. The bars, pages, menus, the message box and every message are frosted over your picture.",
            "SillyTavern themes in More → Themes now keep their own look over your background: Azure's blue glass, Cappuccino's warm brown, their tints, blur and text shadow. Pocket Tavern only makes sure the text stays readable.",
            "On a computer, Pocket Tavern is compact like SillyTavern itself: tighter messages, a slimmer message box and top bar, so more of the chat fits. Picking a SillyTavern theme also sets its avatar shape, and Square, Rounded and Rectangle avatars now show in chats.",
            "The button for a new version of the last reply is a › arrow now, like the other swipes, instead of a refresh icon that looked like Regenerate. Background pictures are bigger to pick from, the blur behind glass is lighter, and the Chat width slider is cleaner.",
        ],
    },
    {
        version: '2.23.0',
        items: [
            "Fixed: chat backgrounds seemed not to work with a Pocket Tavern theme. The theme's own background was covering them. Picking a background now turns it off, and the Backgrounds page says what is going on.",
            "With a Pocket Tavern theme over your own background, the chat is see-through and each message sits on a card you can read, so the picture actually shows.",
            "Your SillyTavern themes (Azure, Cappuccino, Dark Lite and any you imported) are now in More → Themes, made to fit Pocket Tavern: solid panels, readable cards, checked contrast. They replace the UI Theme list in Settings → Look.",
            "The message box no longer sits in a dark box with hard edges over a chat background; its fade and shadow are soft.",
            "SillyTavern's Bubbles or Document chat style used to switch off Pocket Tavern's chat look without a word. The Themes sheet now says so, and picking a look puts Chat Style back on Flat.",
        ],
    },
    {
        version: '2.22.0',
        items: [
            "More → Update Pocket Tavern updates it in one tap and reloads the page, no trip to Manage extensions. More → SillyTavern updates tells you when a new SillyTavern is out and how to update it on your device.",
            "On Android, the one-tap start setup adds an Update SillyTavern shortcut to your home screen: it updates SillyTavern and starts it again. Run the setup once more to get it.",
            "Fixed: in list view, the Characters list squeezed long rows, so names, descriptions and tags ran into the next character. Rows now fit, with two lines of description and one line of tags.",
            "On the start screen, the new eye button beside SillyTavern's buttons hides the message box, so you see more recent chats. Tap it again to bring the box back.",
        ],
    },
    {
        version: '2.21.0',
        items: [
            "On a computer, Author's Note, CFG, Token probabilities and extensions' pop-outs open in a column right of the chat, which moves over to make room. They were hidden in the top-left corner. Escape closes them.",
            "Personas look like Characters: picture cards (or quiet rows), and the persona you use is a card with a big picture and labeled tools. On a wide page the list and the card sit side by side.",
            "Fixed: a long lorebook only showed its first three or four entries, on phones too. On a computer, picking a character closed the page after a flash, and Notes & tags made the card's tabs grow.",
            "Tidier Token Counter, Advanced definitions, chat history and Backgrounds. The delete skull no longer spins, and Cancel in the message editor is no longer red.",
            "On a computer, Ctrl+K opens Search everything. And from the next update on, the page reloads by itself after Pocket Tavern updates, once nothing is in progress (switch: Reload after updates).",
        ],
    },
    {
        version: '2.20.0',
        items: [
            "On a computer, every page is on the rail: API, Personas, Formatting, Settings, Backgrounds and Extensions are one click away instead of inside More.",
            "On a computer, drag the edge of a page to make it wider. Pocket Tavern remembers the width; double-click the edge to reset it.",
            "The prompt editor has a full-screen button for long prompts. If you leave it with unsaved changes (another tab, Back or Escape), it asks whether to save, keep editing or discard.",
            "Fixed: on a computer the prompt editor stopped short of the bottom, and it stayed open over the next page when you switched tabs.",
            "Fixed: in Firefox the browser's own arrows covered the numbers next to − and +. With Chat Completion Tabs installed, its Parameters and Prompts tabs fit in.",
        ],
    },
    {
        version: '2.19.2',
        items: [
            "Moonlit Echoes: pick one of its chat styles (Echo, Whisper, Hush, Ripple, Tide) under Settings → Look → Chat Style and it draws the messages, instead of clashing with Pocket Tavern's cards. The message box no longer looks greyed out, and the top bar and ☰ keep their size.",
            "Fixed: with Moonlit Echoes, the message editor's Save and Cancel were hidden at the bottom of the screen.",
            "ScenePulse: on a phone it opens from the wand (Tools). Its button next to Send squeezed the Send button, and its round floating button sat on top of Send. On a computer its side panel starts below the top bar.",
        ],
    },
    {
        version: '2.19.1',
        items: [
            "Opening and closing the keyboard is smoother: the chat and the message box slide together as one piece, and the tabs step aside at once instead of sliding over the box.",
            "Fixed: if a character's animated picture file was deleted, or the card came from someone else's SillyTavern, the chat showed a crossed-out person instead of the character. It now shows the normal picture.",
        ],
    },
    {
        version: '2.19.0',
        items: [
            "With Guided Generations installed, its row of icons becomes one guide button next to Send, with a menu that explains every action. Its guides, tools and popups fit the screen, and holding the button repeats your last guided action.",
            "iPhone and iPad: with the keyboard up, the bars, the chat and the message editor stay in the part of the screen you can see. On an iPad held sideways the chat is wider, and More → Themes has a Chat width slider.",
            "Fixed: in the Bubbles look the message editor shrank to its text and sat at the edge of the screen. It fills the page again.",
            "Fixed: the docked message box cut off the top of the text field. Your typing now follows the Chat text size.",
            "Input History's buttons sit at the end of the text field, and quick replies share one line on a phone held sideways.",
        ],
    },
    {
        version: '2.18.4',
        items: [
            "Fixed: editing a message could push the whole screen up, so the top bar and the message you were editing slid off the screen.",
            "Compact now also tightens the start screen: the version on one line, slim shortcut chips and smaller recent chat cards.",
        ],
    },
    {
        version: '2.18.3',
        items: [
            "Quick reply buttons are slimmer chips, and they wrap onto another line instead of sliding off the screen.",
            "With Guided Generations, its buttons stay on one line and the quick replies get the line under them, instead of squeezing in between and pushing buttons off the screen.",
        ],
    },
    {
        version: '2.18.2',
        items: [
            "Fixed: with Guided Generations (or a theme that restyles the message box), the text was squeezed into a narrow strip beside the buttons. It always gets its own row now.",
            "Guided Generations' buttons in the message box look and tap like Pocket Tavern's own (44px, no borders).",
        ],
    },
    {
        version: '2.18.1',
        items: [
            "The docked message box is redone like a messaging app: your persona, the text field and Send in one row at the bottom, with the other tools in a row above.",
            "Send stays level with the field as your message grows, and the bar has room above the bottom edge.",
        ],
    },
    {
        version: '2.18.0',
        items: [
            "In a chat the bottom tabs tuck away, so they are not right under the message box. Tap the arrow in the message box to bring them back.",
            "New Size option (More → Themes): Compact has slimmer bars and tighter cards, so more of the chat fits. Automatic picks it on small phones.",
            "New Message box option: Docked sits flat along the bottom edge, like a messaging app.",
            "Pocket Tavern now switches on by itself on computers too, with the desktop layout. Prefer the original there? Pick Phones only.",
            "Fixed: the Characters page hid its page buttons, so with many characters you could not see the rest.",
        ],
    },
    {
        version: '2.17.0',
        items: [
            "New: a desktop layout. On a computer the tabs become a rail on the left, pages open beside the chat, and menus are dialogs.",
            "On a computer a page stays open while you chat, so you can change a preset or a setting and keep going. Back, the tab again or Escape closes it.",
            "Phones are unchanged.",
        ],
    },
    {
        version: '2.16.0',
        items: [
            "Settings opens on a short list of sections (Look, Display, Chat, Characters and more), each with a line on what is inside.",
            "Every switch sits on the right, with a line under it on what it does. Tap a long explanation to read all of it.",
            "The ☰ menu is a sheet grouped into Reply, This chat and Chats, and the wand opens Tools. Each item says what it does.",
            "Presets, API, Formatting and Extensions show the same explanations, and switches that are off are easier to see on light themes.",
        ],
    },
    {
        version: '2.15.3',
        items: [
            "Fixed: Search this chat, opened from More while a page was showing, searched behind that page. It now goes to the chat first.",
            "Every button is at least 44px to tap, including your persona button, Close and the start screen buttons.",
        ],
    },
    {
        version: '2.15.2',
        items: [
            "Fixed: with the keyboard up, the message box squeezed your text into a narrow column.",
            "Holding and dragging a sheet is smooth now, not only a quick swipe.",
            "The message box glides up with the keyboard, and the chat stays at the newest message.",
            "No scrollbars anywhere, like a phone app.",
        ],
    },
    {
        version: '2.15.1',
        items: [
            "Fixed: tapping anywhere on a reply with several versions went back to the previous version.",
            "Fixed: opening a chat sometimes left you in the middle instead of at the newest message.",
            "Sheets drag down smoothly, also from their content, and a quick flick closes them.",
            "The message box has a soft shadow, so it sits clearly above the chat.",
        ],
    },
    {
        version: '2.15.0',
        items: [
            "A calmer, more deliberate look: the accent colour only marks what matters, Close is plain text, and there are no more shadows or all-caps labels.",
            "The themes are redone so each has its own character. Paper is now ink blue on paper, AMOLED uses candle gold.",
            "The character card's Delete button is quiet and last; Lore and Chat lore lost SillyTavern's green.",
            "Bigger tap areas for small buttons, easier-to-read small text, and a reply with one version no longer shows 1/1.",
        ],
    },
    {
        version: '2.14.3',
        items: [
            "Sideways, the message box is one compact row, so the chat keeps its room.",
            "The jump-to-latest button no longer shows on the start screen, where it covered the chat list.",
            "Pocket Tavern now has a Ko-fi page, if you'd like to support it.",
        ],
    },
    {
        version: '2.14.2',
        items: [
            "Opening an edit (a message, its thinking, a lorebook entry, a persona) no longer pops up the keyboard; tap the text to type.",
            "The keyboard comes up more smoothly: the tab bar steps aside right away and the page no longer redraws on every frame of it.",
            "Recent chat dropdowns open and close smoothly, with the cards below gliding into place.",
        ],
    },
    {
        version: '2.14.1',
        items: [
            "Opening a chat no longer pops up the keyboard; it opens when you tap the message box.",
            "The home button takes you to the top of Recent chats instead of the bottom.",
            "Switching persona keeps the persona sheet open, so you see the change and can switch again.",
        ],
    },
    {
        version: '2.14.0',
        items: [
            "Recent chats are dropdowns: tap a character for the latest chat, or the arrow for New chat, All chats, Character and all your chats with them.",
            "The message box truly floats: messages scroll on behind it.",
            "New swipe arrows: one ‹ 1/3 › pill, and on the last version the arrow becomes a \"new version\" button.",
        ],
    },
    {
        version: '2.13.0',
        items: [
            "Messages are redesigned for phones: the text runs across the whole card, with the picture, name and date in a small header.",
            "The model's thinking now folds into a neat box you can open, and swipes sit in a quiet footer.",
            "Recent chats are grouped by character: one card per character with your chats with them inside.",
            "Tap your persona in the message box and then Edit to change its name and description right there.",
        ],
    },
    {
        version: '2.12.0',
        items: [
            "A new message box: one floating box with your text on top and the tools in a row underneath, without the square strip behind it.",
            "Your persona is in the message box: tap your picture to switch who you are.",
            "The context meter is now a ring in the message box. Tap it for the Context page: what filled the context, how much room is left, and the full prompt.",
            "The Regenerate, Continue and Another version buttons are gone. Dragging the last reply still swipes.",
        ],
    },
    {
        version: '2.11.1',
        items: [
            "Scrolling up in a chat no longer stutters or pulls you back and forth.",
            "The Characters page opens straight on the list in one smooth move, without flashing.",
            "Menus like More slide up from the bottom of the screen and no longer flash while opening.",
        ],
    },
    {
        version: '2.11.0',
        items: [
            "Faster and smoother everywhere: typing, scrolling, replies coming in, opening pages and menus all do much less work, so your phone stays cool and responsive.",
            "The top bar, tabs and message box are now nearly solid instead of blurring the chat behind them, which was the heaviest effect for phones. They look almost the same.",
        ],
    },
    {
        version: '2.10.1',
        items: [
            "The − and + buttons now sit beside every slider, also for Text Completion and KoboldAI presets.",
            "The filter buttons above the character list use your theme's colors, so they are easy to see in light themes too.",
            "On small phones the character's name fits in the top bar again.",
        ],
    },
    {
        version: '2.10.0',
        items: [
            "Mobile UI has a new name: Pocket Tavern. Same extension, same settings, nothing to do.",
            "A new logo and home-screen icon.",
        ],
    },
    {
        version: '2.9.0',
        items: [
            "One-tap translate: tap the translate button to show the chat in your language, tap again for the original. Hold it to pick another language. A small tag on the button shows which language.",
            "SillyTavern's own Translate Chat in the ✨ menu now does the same fast one-tap translate.",
        ],
    },
    {
        version: '2.8.1',
        items: [
            "Opened lorebook entries are fixed: the text box is full width again, nothing overlaps, and the checkboxes sit neatly in two columns.",
            "The picture viewer shows the full-quality picture again instead of a small blurry copy.",
        ],
    },
    {
        version: '2.8.0',
        items: [
            "Reply buttons: Regenerate, Continue and Another version sit right above the message box after each reply.",
            "Drag the last reply left for another version, or right to go back. It follows your finger and tells you what will happen.",
            "Search inside the chat (More, then Search this chat). Matches light up and the arrows jump between them, even into older messages.",
            "A thin line under the top bar shows how full the context was. Quick switch shows the exact numbers.",
            "Very long older messages fold up with a Show more button. While a reply streams in and you have scrolled up, a New text button takes you down.",
            "Pick how the chat looks under More, then Themes: Cards, Bubbles or Flat. Quick Replies show as a row of chips.",
            "Lorebook entries are tidy cards with an on/off switch and their keywords as chips. Opening one fills the page, and back closes it.",
            "Presets: prompt Triggers are chips you tap, sliders have − and + buttons, and the handles for reordering prompts are bigger.",
        ],
    },
    {
        version: '2.7.1',
        items: [
            "Animated pictures need no extra button: pick a GIF or animated WebP the usual way (tap the character's picture) and it moves everywhere. Pick a normal picture to go back.",
        ],
    },
    {
        version: '2.7.0',
        items: [
            "Sharp character pictures: lists, cards and chats show the full-quality picture (scaled for your screen) instead of SillyTavern's small blurry thumbnail.",
            'Animated pictures: give a character a GIF or animated WebP (Animated on the character card). It plays in the list, the chat and the top bar.',
        ],
    },
    {
        version: '2.6.1',
        items: [
            'A cleaner Characters page: one row with search, Sort, Grid/List and a ＋ button (new character, import, new group, select several). The page controls only show when you have more than one page.',
            'Grid view shows full picture cards with the name on a soft fade and a star on favorites. List view is a calm contacts-style list.',
        ],
    },
    {
        version: '2.6.0',
        items: [
            'Characters: the search box is always there, favorites show their names, and an A–Z strip on the right jumps through the list. Grid view shows big picture cards.',
            'Character cards: a big picture and name, labeled tools (Favorite, Lore, Export…) and tabs for Description, First message and Notes & tags.',
            'Recent chats: search them, pinned chats get their own section, swipe a chat right to pin it or left to delete it.',
            'Chat history is grouped by date: Today, Yesterday, This week and by month.',
            'Search everything: one search for characters, chats, lorebooks and settings (🔍 on the start screen, or the search bar at the top of More).',
        ],
    },
    {
        version: '2.5.1',
        items: [
            'Translate chat is much faster: messages go straight from your phone to Google Translate in large batches, so a long chat takes about a second instead of one second per message.',
            'More accurate translations: bold, italics, paragraphs and line breaks are kept, code is left untranslated, and spacing around quotes stays right.',
            'New, edited and swiped messages are translated the same fast way when "Translate new replies too" is on.',
        ],
    },
    {
        version: '2.5.0',
        items: [
            'Translate chat: tap the translate button at the top of a chat and pick any of over 100 languages. The whole chat is shown in that language within seconds, newest messages first. The original text is kept, and Show original brings it back.',
            'Optionally translate every new reply as it arrives.',
        ],
    },
    {
        version: '2.4.1',
        items: [
            'Start SillyTavern with one tap on Android: a one-time Termux setup adds a home-screen shortcut that starts SillyTavern and opens it. See the README.',
        ],
    },
    {
        version: '2.4.0',
        items: [
            'Editing a message opens a full page with a big text box, and Save and Cancel at the bottom. Back saves your changes.',
            'Hold a message to open its menu.',
            'A banner tells you when SillyTavern stops answering (for example when Termux was closed) and reconnects by itself.',
            'Quick switch (⚡ in the top bar): change persona, connection profile, model or preset in two taps. Hold the avatar to switch persona.',
            'Find a setting: the 🔍 on settings pages searches every option by name.',
            'Long chats scroll faster.',
            'Install as an app from More, with its own home-screen icon.',
            'Mobile UI speaks more languages: Spanish, Portuguese, Russian, Chinese, Japanese and Arabic.',
        ],
    },
    {
        version: '2.3.2',
        items: ['The copy button in edit mode asks whether to copy the text or duplicate the message.'],
    },
    {
        version: '2.3.1',
        items: ['Copy in the message menu works, also when SillyTavern is opened by a network address.'],
    },
    {
        version: '2.3.0',
        items: [
            'Home button back to Recent chats.',
            'Full-screen picture viewer for avatars with pinch zoom.',
            'Notifications as colored cards; swipe to dismiss.',
            'The stop button matches the send button.',
        ],
    },
    {
        version: '2.2.0',
        items: [
            'The prompt editor in Presets opens as a full page and the back arrow closes it.',
            'Send animation, new Recent chats and Personas, and Phone features.',
        ],
    },
];

export const VERSION = CHANGES[0].version;
