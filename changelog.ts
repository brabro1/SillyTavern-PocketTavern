/** Shown in Settings → About → What's new, and once after each update. Newest first; the last six releases (AGENTS.md → 8.1). */
export const CHANGES = [
    {
        version: '4.0.0',
        items: [
            "A new, quieter look on every page. Prefer cards around messages? Settings → Messages → Chat look has them. Settings → Appearance → Style has Picture first, with large pictures.",
            "Meet the assistant: it helps you write characters, personas and lorebooks, fixes replies that go wrong, and finds any setting. Every change is a card you accept, with Undo.",
            "Tools for your story, in ⋯ at the top of a chat: a recap, a memory, where everyone is right now, texting, and Scene view. Your AI is asked only when you say so.",
            "Lorebooks are made again: each entry is its own page, and Try it shows which entries a text brings in. Advanced editing has every choice.",
            "Bar themes for the menu and the top bar, thousands of free Firefox themes among them, and a much faster start.",
        ],
    },
    {
        version: '3.5.5',
        items: [
            "Ready for SillyTavern 1.20, and Pocket Tavern now starts from 7 files instead of more than 200, which helps most on a slow connection.",
            "Sync: what you delete on one device no longer comes back there after Sync now.",
            "The last words you typed are kept, and voice input keeps going, when SillyTavern reloads the chat you are in.",
            "Changing a character's picture no longer stops Pocket Tavern, and a renamed character stays the one SillyTavern opens at start-up.",
        ],
    },
    {
        version: '3.5.2',
        items: [
            "Enhance my draft polishes what you typed, while Write for me writes the message in its own words from your idea, and every Draft helper setting now does its job.",
            "The Draft helper's Length is kept to: Short, Medium and Long are asked for as paragraphs, and replies far too long are cut back.",
            "Characters opens with its pictures already sharp, and long lists scroll more smoothly.",
            "Extension panels such as Character Library and Every Text Line Editor open and close cleanly (#45).",
        ],
    },
    {
        version: '3.5.1',
        items: [
            "The Draft helper writes your message with your preset's own prose and voice, and leaves out its headers, trackers and panels.",
            "Settings' search shows matching settings right under the field, and a character's page shows their whole description under More.",
            "A persona's title shows beside its name, in the message box's persona switcher and on the Personas page.",
            "On a phone, going back to Chats is instant, the keyboard stays down until you tap a field, and Focus mode, now at the top of the chat, fills the screen.",
        ],
    },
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
            "On a computer, drag a rail icon or a panel's header out over the chat, or click Pop out, to open places in floating windows you can move, resize and dock back.",
            "Every API shares one presets card with labelled Save, Save as and Rename, and sliders have a clear track with their value beside them.",
            "Every setting, in Pocket Tavern and in SillyTavern's settings, has a short line saying what it does.",
            "On a phone, scrollbars no longer flash while a reply is written (#41). On a computer, the message editor stays inside the chat (#42).",
        ],
    },
];

export const VERSION = CHANGES[0].version;
