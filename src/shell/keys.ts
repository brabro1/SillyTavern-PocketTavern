// Keys on the desktop layout (DESIGN.md → Layouts): Ctrl+K (⌘K on a Mac) opens Search everything, and Escape goes
// back one step in the same order as Back.
import { selectingCharacters, stopSelecting } from '../st/character-select.ts';
import { closeCharacterLibrary } from '../compat/character-library.ts';
import { closeGuidedPopup, openGuidedPopups } from '../compat/guided-generations.ts';
import { chatFinderHasFocus, chatFinderOpen, closeChatFinder } from '../features/chat-finder.ts';
import { viewerOpen } from '../features/picture-viewer.ts';
import { closeFullscreenEditor, fullscreenEditorOpen } from '../features/fullscreen-editor.ts';
import { focusChatsSearch } from './chats-home.ts';
import { isFocusMode, setFocusMode } from './app-shell.ts';
import { editorOpen, openOverlays } from './history.ts';
import { isTypingField } from './layout.ts';
import { backFromPage, currentPageId } from './pages.ts';
import { currentSheet } from './sheet.ts';
import { closeToolPanel } from './tool-panels.ts';
import { closeTopFloatingWindow } from './windows.ts';
import { leavePromptEditor, promptEditorOpen, promptFull, setPromptFull } from '../st/ai.ts';
import { closeLoreEntry, openLoreEntry } from '../st/lorebooks.ts';
import { closePageSection } from '../st/settings.ts';
import type { AppDeps } from '../core/deps.ts';
/** Given by setup when Pocket Tavern starts; nothing here runs before that. */
let deps: Pick<AppDeps, 'active' | 'isWide'> = null!;

export function setupKeys(supplied: typeof deps) {
    deps = supplied;
}

/** Ctrl+K (⌘K on a Mac) on the desktop layout: Search everything (on the Chats page), when you are not typing. */
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export function onWideShortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || event.code !== 'KeyK' || event.shiftKey || event.altKey) return;
    if (!(IS_MAC ? (event.metaKey && !event.ctrlKey) : (event.ctrlKey && !event.metaKey)) || !deps.isWide() || !deps.active()) return;
    // In a text box SillyTavern uses Ctrl+K for inline code.
    // Held down after it opened Search everything, the repeats must not reach the browser
    // (its own Ctrl+K is the address bar search), even though the search box now has focus.
    if (event.repeat && currentPageId() === 'pt-chats') {
        event.preventDefault();
        return;
    }
    if (
        isTypingField(document.activeElement)
        || currentSheet()
        || document.querySelector('dialog[open]')
        || document.documentElement.classList.contains('pt-st-popup')
        || viewerOpen()
        || fullscreenEditorOpen()
        || promptEditorOpen()
        || openOverlays().length
        || openGuidedPopups().length
    ) return;
    event.preventDefault();
    focusChatsSearch();
}

/** Escape on the desktop layout: back one step (a settings section, then the page). */
export function onWideKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (!document.documentElement.classList.contains('pt-desktop')) return;
    // SillyTavern's own popups (dialogs and legacy shadow_popup) own Escape while open.
    if (document.documentElement.classList.contains('pt-st-popup') || document.querySelector('dialog[open]')) return;
    // Pocket Tavern's universal full-screen editor closes on Escape even while focused inside its textarea.
    if (fullscreenEditorOpen()) {
        event.preventDefault();
        closeFullscreenEditor();
        return;
    }
    // Open sheets, viewer, and inline message editor close themselves on Escape.
    if (currentSheet() || viewerOpen() || editorOpen()) return;
    // The prompt editor: full screen first, then the editor (asking if there are unsaved changes).
    if (promptEditorOpen()) {
        event.preventDefault();
        if (promptFull()) setPromptFull(false);
        else leavePromptEditor();
        return;
    }
    // Character Library's panel has no Escape of its own (keys typed inside it stay in its frame).
    if (!isTypingField(document.activeElement) && closeCharacterLibrary()) {
        event.preventDefault();
        return;
    }
    if (openOverlays().length) return;
    const guidedPopup = openGuidedPopups().pop();
    if (guidedPopup) {
        closeGuidedPopup(guidedPopup);
        event.preventDefault();
        return;
    }
    const typing = isTypingField(document.activeElement);
    // The same order as Back: the chat search bar, then an open lorebook entry, before the page.
    if (chatFinderOpen() && (!typing || chatFinderHasFocus())) {
        closeChatFinder();
        event.preventDefault();
        return;
    }
    // Typing in the entry keeps Escape for the text box.
    if (!typing && openLoreEntry()) {
        closeLoreEntry();
        event.preventDefault();
        return;
    }
    // Typing in a tool panel (Author's Note) or side-panel field keeps Escape for the text box.
    if (typing) return;
    if (selectingCharacters()) {
        stopSelecting();
        event.preventDefault();
        // SillyTavern's own Escape would close the page as well.
        event.stopPropagation();
        return;
    }
    if (closeTopFloatingWindow()) {
        event.preventDefault();
        event.stopPropagation();
        return;
    }
    if (closeToolPanel()) {
        event.preventDefault();
        return;
    }
    if (isFocusMode()) {
        setFocusMode(false);
        event.preventDefault();
        return;
    }
    if (closePageSection() || (currentPageId() && (backFromPage(), true))) {
        event.preventDefault();
        event.stopPropagation();
    }
}
