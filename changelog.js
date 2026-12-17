/** Shown in Settings → About → What's new, and once after each update. Newest first; the last six releases (AGENTS.md → 8.1). */
export const CHANGES = [
    {
        version: '3.5.0',
        items: [
            "Settings is clearer: Appearance, Messages, Interface and Your CSS hold every look choice, each in one place, and every option has its own icon.",
            "Make your own themes from one colour or any theme, with every colour live, and share them as a file. Add your own CSS under Settings → Your CSS.",
            "Surfaces stand apart by soft shadows instead of outlines (Settings → Interface → Edges brings lines back), and each reply shows the model that wrote it.",
            "Group chats open reliably from Chats and Search (#43), a group's tools are labelled buttons (#44), and the Draft helper copes with big roleplay presets.",
            "On a computer, the panel's edge has a grip you can see and drag.",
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
];

export const VERSION = CHANGES[0].version;
