import { createContext, useCallback, useMemo, useReducer, useRef, useState } from '@wordpress/element';
import { builderReducer, initialFormState } from './builderReducer';
import { ActionTypes as T } from './actionTypes';
import { HistoryStrategy as H } from '../history/historyTypes';
import { removeFields, duplicateFields, pasteFields, groupFields, setFieldsHidden } from './actions';
import { findField, buildParentIndex } from '../tree';
import { computeSiblingRange } from '../selection/selectionHelpers';

const DEBOUNCE_MS = 500;

// roadmap issue #15 ("History Stores Unlimited Full-Form Snapshots") —
// pastRef grew without bound for the life of a session; a long editing
// session on a large, deeply-nested form could accumulate hundreds of
// full-tree snapshots in memory. Capping at a fixed length (rather than
// compressing to patches, a larger structural change) is the bounded fix:
// once the cap is hit, the OLDEST checkpoint is dropped to make room for
// the newest — same trade-off text editors make once their own undo
// buffer fills up. 100 is generous for a real editing session while still
// bounding worst-case memory on a form with many/large fields.
const MAX_HISTORY_ENTRIES = 100;

export const BuilderContext = createContext( null );

/**
 * Owns the document (`form`, undo/redo-able) and the ephemeral UI state
 * (`selection`, `ui` — never historied). See ARCHITECTURE.md §4 and §9.
 *
 * History is implemented here, not in the reducer: `dispatch()` reads each
 * action's `meta.history` strategy and decides whether/when to push a
 * checkpoint onto the past stack *before* forwarding the action to the
 * plain reducer via `dispatchRaw`. The reducer itself never knows undo/redo
 * exists — it's a pure (state, action) -> state function, testable and
 * reusable without this wrapper.
 */
export function BuilderProvider( { children } ) {
	const [ form, dispatchRaw ] = useReducer( builderReducer, initialFormState );

	// Milestone 2 (nested containers) makes callback identity stability a
	// real performance concern, not a nicety: CanvasField renders
	// recursively, and React.memo can only skip an unaffected branch (e.g.
	// a sibling column while you're typing in another one's field) if the
	// props it receives — including `dispatch`/`select` — are referentially
	// stable across renders. Reading the latest `form` through a ref instead
	// of a useCallback dependency is what makes that possible: `dispatch`'s
	// identity never changes, only what it *reads* does.
	const formRef = useRef( form );
	formRef.current = form;

	// past/future live in refs, not state — pushing a checkpoint must not
	// itself trigger a re-render (that's what the paired setHistoryVersion
	// tick below is for), and storing large arrays-of-snapshots in state
	// would mean React diffs them on every unrelated render.
	const pastRef = useRef( [] );
	const futureRef = useRef( [] );
	const pendingRef = useRef( null ); // { key, snapshot, timer } — in-flight debounced edit
	const [ historyVersion, setHistoryVersion ] = useState( 0 );
	const bumpHistory = useCallback( () => setHistoryVersion( ( v ) => v + 1 ), [] );

	// selectedIds is the full multi-selection (Milestone 3); activeId is the
	// single field the Settings panel targets and the floating toolbar
	// anchors to — always the most-recently-touched member of selectedIds,
	// or null when nothing's selected. anchorId is the shift-click range
	// start, tracked separately from activeId so "shift-click A, then
	// shift-click C" extends the range from the ORIGINAL anchor (A), not
	// from wherever the last click landed. None of this is historied —
	// selection is ephemeral UI state, not document state (ARCHITECTURE.md §10).
	const [ selection, setSelection ] = useState( { activeId: null, selectedIds: [], anchorId: null } );
	const selectionRef = useRef( selection );
	selectionRef.current = selection;

	// The in-memory clipboard for copy/paste — snapshots of the actual field
	// objects at copy time (not ids), since the source may be deleted or
	// moved before a later paste. Deliberately not backed by the system
	// clipboard: writing structured form-field JSON to `navigator.clipboard`
	// would silently fail under permissions in some embed contexts, and an
	// in-memory clipboard is simpler and sufficient for copy/paste within
	// one builder session.
	const [ clipboard, setClipboard ] = useState( null );

	const [ ui, setUiState ] = useState( { rightTab: 'fields', device: 'desktop', isFullscreen: false } );

	const flushPending = useCallback( () => {
		if ( pendingRef.current ) {
			clearTimeout( pendingRef.current.timer );
			pendingRef.current = null;
		}
	}, [] );

	const commitCheckpoint = useCallback( ( snapshot ) => {
		const next = [ ...pastRef.current, snapshot ];
		pastRef.current = next.length > MAX_HISTORY_ENTRIES ? next.slice( next.length - MAX_HISTORY_ENTRIES ) : next;
		futureRef.current = [];
		bumpHistory();
	}, [ bumpHistory ] );

	/**
	 * Returns the reducer's result synchronously (computed here, then
	 * re-applied through the real useReducer dispatch below) — cheap for a
	 * form-sized document, and it means a caller adding a field can read
	 * `dispatch(addField('text')).lastAddedId` and select it immediately,
	 * instead of needing an effect to watch for the new id appearing.
	 */
	const dispatch = useCallback( ( action ) => {
		const currentForm = formRef.current;
		const strategy = action.meta?.history || H.NONE;
		const nextState = builderReducer( currentForm, action );

		if ( strategy === H.IMMEDIATE ) {
			flushPending();
			commitCheckpoint( currentForm );
			dispatchRaw( action );
			return nextState;
		}

		if ( strategy === H.DEBOUNCED ) {
			const key = action.meta.debounceKey;
			if ( ! pendingRef.current || pendingRef.current.key !== key ) {
				// A burst of edits to a *different* target must flush first —
				// otherwise switching from editing field A's label to field B's
				// label mid-burst would silently drop A's checkpoint.
				flushPending();
				pendingRef.current = { key, snapshot: currentForm, timer: null };
			}
			clearTimeout( pendingRef.current.timer );
			pendingRef.current.timer = setTimeout( () => {
				commitCheckpoint( pendingRef.current.snapshot );
				pendingRef.current = null;
			}, DEBOUNCE_MS );
			dispatchRaw( action );
			return nextState;
		}

		dispatchRaw( action );
		return nextState;
	}, [ flushPending, commitCheckpoint ] );

	const undo = useCallback( () => {
		flushPending();
		if ( 0 === pastRef.current.length ) {
			return;
		}
		const previous = pastRef.current[ pastRef.current.length - 1 ];
		pastRef.current = pastRef.current.slice( 0, -1 );
		futureRef.current = [ formRef.current, ...futureRef.current ];
		dispatchRaw( { type: T.RESTORE, payload: previous } );
		bumpHistory();
	}, [ flushPending, bumpHistory ] );

	const redo = useCallback( () => {
		flushPending();
		if ( 0 === futureRef.current.length ) {
			return;
		}
		const next = futureRef.current[ 0 ];
		futureRef.current = futureRef.current.slice( 1 );
		pastRef.current = [ ...pastRef.current, formRef.current ];
		dispatchRaw( { type: T.RESTORE, payload: next } );
		bumpHistory();
	}, [ flushPending, bumpHistory ] );

	/** Jump straight to any point in the flattened [...past, present, ...future] timeline — the History tab's click-to-restore. */
	const restoreSnapshot = useCallback( ( index ) => {
		flushPending();
		const timeline = [ ...pastRef.current, formRef.current, ...futureRef.current ];
		if ( index < 0 || index >= timeline.length || index === pastRef.current.length ) {
			return;
		}
		const target = timeline[ index ];
		pastRef.current = timeline.slice( 0, index );
		futureRef.current = timeline.slice( index + 1 );
		dispatchRaw( { type: T.RESTORE, payload: target } );
		bumpHistory();
	}, [ flushPending, bumpHistory ] );

	/** Plain click (no modifier) — replaces the whole selection with just this field. `id === null` clears selection (Escape, clicking empty canvas). The right-hand Properties panel is always visible now (no tab to focus) — it just reflects whatever `selection.activeId` is. */
	const select = useCallback( ( id ) => {
		setSelection( { activeId: id, selectedIds: id ? [ id ] : [], anchorId: id } );
	}, [] );

	/** Ctrl/Cmd-click — adds or removes one field from the selection without disturbing the rest. The new active field is whichever one was just toggled ON, or the last remaining selected field if this click just removed the active one. */
	const toggleSelect = useCallback( ( id ) => {
		setSelection( ( s ) => {
			const isSelected = s.selectedIds.includes( id );
			const selectedIds = isSelected ? s.selectedIds.filter( ( x ) => x !== id ) : [ ...s.selectedIds, id ];
			const activeId = isSelected
				? ( selectedIds[ selectedIds.length - 1 ] ?? null )
				: id;
			return { activeId, selectedIds, anchorId: id };
		} );
	}, [] );

	/** Shift-click — selects the contiguous sibling range from the current anchor to `id` (see core/selection/selectionHelpers.js). Falls back to a plain single-select if the anchor and target don't share a parent, or there's no prior anchor yet. */
	const selectRange = useCallback( ( id ) => {
		setSelection( ( s ) => {
			const anchor = s.anchorId ?? id;
			const range = computeSiblingRange( formRef.current.fields, anchor, id );
			if ( ! range ) {
				return { activeId: id, selectedIds: [ id ], anchorId: id };
			}
			return { activeId: id, selectedIds: range, anchorId: anchor };
		} );
	}, [] );

	const clearSelection = useCallback( () => setSelection( { activeId: null, selectedIds: [], anchorId: null } ), [] );

	/** Deletes every currently-selected field in one action (one undo step) — used by the Delete key, the floating toolbar, and (later) the context menu, so none of them reimplement "loop over selectedIds and dispatch". */
	const deleteSelection = useCallback( () => {
		const ids = selectionRef.current.selectedIds;
		if ( ! ids.length ) {
			return;
		}
		dispatch( removeFields( ids ) );
		clearSelection();
	}, [ dispatch, clearSelection ] );

	/** Deep-duplicates every currently-selected field in one action, then selects the new copies — mirrors single-field duplicate's "select what you just created" behavior. */
	const duplicateSelection = useCallback( () => {
		const ids = selectionRef.current.selectedIds;
		if ( ! ids.length ) {
			return;
		}
		const result = dispatch( duplicateFields( ids ) );
		if ( result.lastAddedIds?.length ) {
			setSelection( { activeId: result.lastAddedId, selectedIds: result.lastAddedIds, anchorId: result.lastAddedId } );
		}
	}, [ dispatch ] );

	/** Wraps the current multi-selection in a new container, in place — a no-op for a single-field or cross-container selection (see builderReducer.js's GROUP_FIELDS case). Selects the new container afterward, matching duplicate/paste's "select what you just created". */
	const groupSelection = useCallback( () => {
		const ids = selectionRef.current.selectedIds;
		if ( ids.length < 2 ) {
			return;
		}
		const result = dispatch( groupFields( ids ) );
		if ( result.lastAddedId ) {
			select( result.lastAddedId );
		}
	}, [ dispatch, select ] );

	/** Batch-hides (or un-hides) every currently-selected field in one action — the multi-select action bar's "Hide" button. Selection stays as-is afterward (unlike delete/duplicate, hiding doesn't change WHICH fields exist). */
	const hideSelection = useCallback( ( isHidden = true ) => {
		const ids = selectionRef.current.selectedIds;
		if ( ! ids.length ) {
			return;
		}
		dispatch( setFieldsHidden( ids, isHidden ) );
	}, [ dispatch ] );

	/** Snapshots the currently-selected field objects into the clipboard — a no-op with nothing selected. */
	const copySelection = useCallback( () => {
		const ids = selectionRef.current.selectedIds;
		if ( ! ids.length ) {
			return;
		}
		const fields = ids.map( ( id ) => findField( formRef.current.fields, id ) ).filter( Boolean );
		if ( fields.length ) {
			setClipboard( fields );
		}
	}, [] );

	/** Pastes the clipboard's snapshot right after the currently-active field (same container it lives in), or appends to the root canvas if nothing's selected. Then selects the pasted copies. */
	const pasteClipboard = useCallback( () => {
		if ( ! clipboard || ! clipboard.length ) {
			return;
		}
		const activeId = selectionRef.current.activeId;
		let parentId = null;
		if ( activeId && findField( formRef.current.fields, activeId ) ) {
			const parentIndex = buildParentIndex( formRef.current.fields );
			parentId = parentIndex.has( activeId ) ? parentIndex.get( activeId ) : null;
		}
		const result = dispatch( pasteFields( clipboard, activeId, parentId ) );
		if ( result.lastAddedIds?.length ) {
			setSelection( { activeId: result.lastAddedId, selectedIds: result.lastAddedIds, anchorId: result.lastAddedId } );
		}
	}, [ clipboard, dispatch ] );

	const setUi = useCallback( ( patch ) => {
		setUiState( ( u ) => ( { ...u, ...( typeof patch === 'function' ? patch( u ) : patch ) } ) );
	}, [] );

	// eslint-disable-next-line react-hooks/exhaustive-deps -- historyVersion is a deliberate re-render trigger for ref-backed past/future, not a real dependency of the memoized value's *content*.
	const timeline = useMemo( () => [ ...pastRef.current, form, ...futureRef.current ], [ form, historyVersion ] );

	const value = useMemo( () => ( {
		form,
		selection,
		clipboard,
		ui,
		dispatch,
		undo,
		redo,
		restoreSnapshot,
		select,
		toggleSelect,
		selectRange,
		clearSelection,
		deleteSelection,
		duplicateSelection,
		groupSelection,
		hideSelection,
		copySelection,
		pasteClipboard,
		setUi,
		timeline,
		currentSnapshotIndex: pastRef.current.length,
		canUndo: pastRef.current.length > 0,
		canRedo: futureRef.current.length > 0,
		// eslint-disable-next-line react-hooks/exhaustive-deps
	} ), [
		form, selection, clipboard, ui, dispatch, undo, redo, restoreSnapshot,
		select, toggleSelect, selectRange, clearSelection, deleteSelection,
		duplicateSelection, groupSelection, hideSelection, copySelection, pasteClipboard, setUi, timeline, historyVersion,
	] );

	return <BuilderContext.Provider value={ value }>{ children }</BuilderContext.Provider>;
}
