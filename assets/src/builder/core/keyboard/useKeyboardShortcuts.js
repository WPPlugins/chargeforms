import { useEffect } from '@wordpress/element';
import { findMatchingShortcut, isTypingTarget } from './shortcuts';

/**
 * Binds the shortcut table (shortcuts.js) to real handlers once at the App
 * level. `handlers` is a map of handlerKey -> () => void; a shortcut whose
 * handlerKey has no matching entry in `handlers` is silently ignored (lets
 * a screen opt out of shortcuts it doesn't support, e.g. delete-selected
 * before anything is selected).
 */
export function useKeyboardShortcuts( handlers ) {
	useEffect( () => {
		function onKeyDown( event ) {
			const shortcut = findMatchingShortcut( event );
			if ( ! shortcut ) {
				return;
			}
			if ( isTypingTarget( document.activeElement ) && ! shortcut.allowInInputs ) {
				return;
			}
			const handler = handlers[ shortcut.handlerKey ];
			if ( ! handler ) {
				return;
			}
			if ( shortcut.preventDefault ) {
				event.preventDefault();
			}
			handler( event );
		}

		window.addEventListener( 'keydown', onKeyDown );
		return () => window.removeEventListener( 'keydown', onKeyDown );
		// Re-bind whenever the handler map's own references change (it's
		// expected to be built with useCallback by the caller) so closures
		// never go stale.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, Object.values( handlers ) );
}
