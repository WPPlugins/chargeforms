/**
 * The three history strategies an action can declare via `action.meta.history`
 * — see ARCHITECTURE.md §9. The reducer never checks these; only
 * `BuilderProvider`'s dispatch wrapper does, so the reducer stays a pure
 * function of (state, action) with zero knowledge of undo/redo.
 */
export const HistoryStrategy = {
	/** Commits a checkpoint before the action applies, clears redo. Structural changes: add/insert/remove/duplicate/reorder/load. */
	IMMEDIATE: 'immediate',
	/** Coalesces a burst of same-key edits (typing) into one checkpoint after a pause. */
	DEBOUNCED: 'debounced',
	/** Never touches history. Selection, tab switches, ephemeral UI. */
	NONE: 'none',
};
