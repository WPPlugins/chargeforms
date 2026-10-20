/**
 * Pure state for the toast queue — no timers, no DOM, no randomness. Timer
 * lifecycle (auto-dismiss, pause-on-hover) is a side effect and belongs in
 * ToastViewport.js, not here, matching this codebase's existing split
 * between a pure reducer (core/store/builderReducer.js) and the effects
 * that watch it (ARCHITECTURE.md §18: "there's exactly one place data
 * flows through"). Exported standalone specifically so it's testable
 * without rendering anything.
 */

/** Hard cap on simultaneously visible toasts — an unbounded stack (e.g. a loop that fires 50 error toasts) would bury the canvas and become its own usability problem. Oldest is dropped first (FIFO), matching how a visitor actually reads a toast stack top-to-bottom/newest-first. */
export const MAX_VISIBLE_TOASTS = 4;

export const initialToastState = { toasts: [] };

export function toastReducer( state, action ) {
	switch ( action.type ) {
		case 'ADD_TOAST': {
			const next = [ ...state.toasts, action.toast ];
			return {
				toasts: next.length > MAX_VISIBLE_TOASTS
					? next.slice( next.length - MAX_VISIBLE_TOASTS )
					: next,
			};
		}
		case 'DISMISS_TOAST':
			return { toasts: state.toasts.filter( ( t ) => t.id !== action.id ) };
		case 'DISMISS_ALL':
			return { toasts: [] };
		default:
			return state;
	}
}

/** One ID scheme for toasts, scoped to this module (core/ids.js's genId() is explicitly for fields/field-copies — see its own doc comment — not a general-purpose id generator, so toasts get their own rather than overloading that one's meaning). */
export function genToastId() {
	return 't_' + Math.random().toString( 36 ).slice( 2, 10 );
}
