import { useEffect, useRef } from '@wordpress/element';

/** Calls `callback` `delayMs` after `value` stops changing. Generic debounce primitive — history/autosave each have their own bespoke debounce (different triggers: per-action-key vs per-render-value), this is for simpler future cases (e.g. debounced search-as-you-type in the palette). */
export function useDebouncedEffect( value, callback, delayMs ) {
	const callbackRef = useRef( callback );
	callbackRef.current = callback;

	useEffect( () => {
		const timer = setTimeout( () => callbackRef.current( value ), delayMs );
		return () => clearTimeout( timer );
	}, [ value, delayMs ] );
}
