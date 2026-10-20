/**
 * Declarative shortcut table — see ARCHITECTURE.md §12. Adding a shortcut
 * later means adding a row here, not a new `addEventListener` somewhere in
 * a feature component. `combo` uses "mod" for the platform modifier
 * (Cmd on Mac, Ctrl elsewhere) — resolved by useKeyboardShortcuts.
 *
 * `handlerKey` names the callback the caller (App.js) must supply to
 * useKeyboardShortcuts(); `allowInInputs` marks the rare shortcut (Escape)
 * that must fire even while the user is typing.
 */
// mod+z/shift+z/y need preventDefault: true — without it, the browser's
// own native undo/redo (tied to whichever text input the user last typed
// in, even one that isn't focused anymore) fires alongside our app's own
// undo/redo and can silently refocus that input. Found via a real repro:
// type in the palette's search box, select a field, Duplicate, then
// Ctrl+Z — the browser's native undo yanked focus back into the search
// box, which made useKeyboardShortcuts' isTypingTarget guard swallow the
// very next Ctrl+Y as "the user is typing," so Redo appeared to silently
// do nothing.
export const SHORTCUTS = [
	{ combo: 'mod+z', handlerKey: 'undo', description: 'Undo', preventDefault: true },
	{ combo: 'mod+shift+z', handlerKey: 'redo', description: 'Redo', preventDefault: true },
	{ combo: 'mod+y', handlerKey: 'redo', description: 'Redo', preventDefault: true },
	{ combo: 'mod+s', handlerKey: 'save', description: 'Save form', preventDefault: true },
	{ combo: 'mod+d', handlerKey: 'duplicateSelected', description: 'Duplicate selected field(s)', preventDefault: true },
	{ combo: 'mod+c', handlerKey: 'copySelected', description: 'Copy selected field(s)' },
	{ combo: 'mod+v', handlerKey: 'pasteClipboard', description: 'Paste' },
	{ combo: 'delete', handlerKey: 'deleteSelected', description: 'Delete selected field(s)' },
	{ combo: 'backspace', handlerKey: 'deleteSelected', description: 'Delete selected field(s)' },
	{ combo: 'escape', handlerKey: 'deselect', description: 'Deselect', allowInInputs: true },
	{ combo: 'arrowup', handlerKey: 'selectPrevious', description: 'Select previous field' },
	{ combo: 'arrowdown', handlerKey: 'selectNext', description: 'Select next field' },
	{ combo: 'alt+arrowup', handlerKey: 'moveSelectedUp', description: 'Move selected field up (keyboard alternative to drag-and-drop reorder)' },
	{ combo: 'alt+arrowdown', handlerKey: 'moveSelectedDown', description: 'Move selected field down (keyboard alternative to drag-and-drop reorder)' },
];

function matchesCombo( event, combo ) {
	const parts = combo.split( '+' );
	const key = parts[ parts.length - 1 ];
	const needsMod = parts.includes( 'mod' );
	const needsShift = parts.includes( 'shift' );
	const needsAlt = parts.includes( 'alt' );

	const mod = event.metaKey || event.ctrlKey;
	if ( needsMod !== mod ) {
		return false;
	}
	if ( needsShift !== event.shiftKey ) {
		return false;
	}
	if ( needsAlt !== event.altKey ) {
		return false;
	}

	const eventKey = event.key.toLowerCase();
	if ( 'delete' === key ) {
		return 'delete' === eventKey;
	}
	if ( 'backspace' === key ) {
		return 'backspace' === eventKey;
	}
	if ( 'escape' === key ) {
		return 'escape' === eventKey;
	}
	if ( 'arrowup' === key ) {
		return 'arrowup' === eventKey;
	}
	if ( 'arrowdown' === key ) {
		return 'arrowdown' === eventKey;
	}
	return eventKey === key;
}

export function findMatchingShortcut( event ) {
	return SHORTCUTS.find( ( s ) => matchesCombo( event, s.combo ) );
}

export function isTypingTarget( element ) {
	const tag = element?.tagName;
	return 'INPUT' === tag || 'TEXTAREA' === tag || 'SELECT' === tag || element?.isContentEditable;
}
