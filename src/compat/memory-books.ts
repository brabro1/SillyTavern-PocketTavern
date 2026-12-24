// Memory Books (another extension) adds two buttons to each message that mark where a scene starts and ends, for the
// memory it writes. They are plain icons without SillyTavern's own button class, and only their colour says which is
// on: in Pocket Tavern's message sheet (⋯) they get a group of their own, and a line that says it in words. Keyed on
// its own mes_stmb markup, so without the extension nothing here matches. (Its code is AGPL: read for its markup only.)

const MARKS = [
    { cls: 'mes_stmb_start', on: 'The scene starts here. Choose this again to take the mark off.' },
    { cls: 'mes_stmb_end', on: 'The scene ends here. Choose this again to take the mark off.' },
];

/** Its buttons, start before end, out of a message's buttons. */
export function sceneMarks(buttons: HTMLElement[]) {
    return MARKS.map(mark => buttons.find(button => button.classList.contains(mark.cls))).filter(Boolean);
}

/** What one of its buttons says now (Pocket Tavern's words), or ''. */
export function sceneMarkNote(button: Element) {
    if (button.classList.contains('on')) return MARKS.find(mark => button.classList.contains(mark.cls))?.on ?? '';
    return button.classList.contains('in-scene') ? 'This message is in the scene.' : '';
}
