import { createContext, useCallback, useMemo, useReducer } from '@wordpress/element';
import { toastReducer, initialToastState, genToastId } from './toastReducer';

/** Per-type default auto-dismiss duration. `null` = sticky (manual dismiss only) — errors default to sticky since a message a user needed to actually read shouldn't be able to vanish before they've read it (see ARCHITECTURE.md's Toast/Tooltip Infrastructure section for the motivating gap: previously nothing in the builder gave feedback for a blocked/failed action at all). */
const DEFAULT_DURATIONS = {
	success: 4000,
	info: 4000,
	warning: 6000,
	error: null,
};

export const ToastContext = createContext( null );

/**
 * Owns the toast queue's state (via the pure toastReducer) and exposes the
 * dispatch surface consumed by useToast(). Deliberately separate from
 * BuilderProvider (core/store) — a toast is ephemeral UI feedback, never
 * part of the undo-able document, and has no reason to live inside (or be
 * coupled to the lifecycle of) the form-editing store. Mount once, high in
 * the tree (see app/App.js), same pattern as any other cross-cutting
 * provider.
 */
export default function ToastProvider( { children } ) {
	const [ state, dispatch ] = useReducer( toastReducer, initialToastState );

	const dismiss = useCallback( ( id ) => dispatch( { type: 'DISMISS_TOAST', id } ), [] );
	const dismissAll = useCallback( () => dispatch( { type: 'DISMISS_ALL' } ), [] );

	const show = useCallback( ( type, message, options = {} ) => {
		const id = genToastId();
		const duration = options.duration !== undefined ? options.duration : DEFAULT_DURATIONS[ type ];
		dispatch( { type: 'ADD_TOAST', toast: { id, type, message, duration } } );
		return id;
	}, [] );

	const value = useMemo( () => ( {
		toasts: state.toasts,
		dismiss,
		dismissAll,
		success: ( message, options ) => show( 'success', message, options ),
		error: ( message, options ) => show( 'error', message, options ),
		warning: ( message, options ) => show( 'warning', message, options ),
		info: ( message, options ) => show( 'info', message, options ),
	} ), [ state.toasts, dismiss, dismissAll, show ] );

	return (
		<ToastContext.Provider value={ value }>
			{ children }
		</ToastContext.Provider>
	);
}
