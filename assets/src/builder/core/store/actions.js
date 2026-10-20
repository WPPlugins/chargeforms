import { ActionTypes as T } from './actionTypes';
import { HistoryStrategy as H } from '../history/historyTypes';
import { genId } from '../ids';
import { createField, createColumn, createRowWithColumns } from '../../fields/createField';
import { duplicateSubtree } from '../tree';

/**
 * Action creators — each tagged with a history strategy (ARCHITECTURE.md
 * §9) so `BuilderProvider` can apply undo/redo policy consistently instead
 * of the reducer or callers deciding per-case.
 *
 * Every id (new field ids, a duplicate's new id) is generated HERE, not in
 * the reducer — `builderReducer` must be a pure function of (state, action):
 * BuilderProvider's dispatch() computes the reducer's result synchronously
 * (so a caller can read `dispatch(addField(...)).lastAddedId` immediately —
 * see BuilderProvider.js), then hands the *same* action object to the real
 * useReducer dispatch. If the reducer generated its own random id
 * internally, those two calls would each mint a different id for the same
 * logical action — exactly the class of bug an impure reducer causes, and
 * exactly what broke field-selection-after-add during this milestone's own
 * Playwright verification pass before this fix.
 */

export const loadForm = ( form ) => ( {
	type: T.LOAD_FORM,
	payload: { form },
	meta: { history: H.NONE },
} );

export const setTitle = ( title ) => ( {
	type: T.SET_TITLE,
	payload: { title },
	meta: { history: H.DEBOUNCED, debounceKey: 'title' },
} );

export const addField = ( fieldType ) => ( {
	type: T.ADD_FIELD,
	payload: { field: createField( fieldType ) },
	meta: { history: H.IMMEDIATE },
} );

/** Lower-level primitive: insert an already-built field/subtree — what insertFieldAt/addRow/addColumn all reduce to. Exported for the rare caller (e.g. a future paste-from-clipboard) that already has a full field object rather than just a type name. */
export const insertBuiltField = ( field, index, parentId = null ) => ( {
	type: T.INSERT_FIELD,
	payload: { field, index, parentId },
	meta: { history: H.IMMEDIATE },
} );

export const insertFieldAt = ( fieldType, index, parentId = null ) => insertBuiltField( createField( fieldType ), index, parentId );

export const updateField = ( id, patch ) => ( {
	type: T.UPDATE_FIELD,
	payload: { id, patch },
	meta: { history: H.DEBOUNCED, debounceKey: id },
} );

export const removeField = ( id ) => ( {
	type: T.REMOVE_FIELD,
	payload: { id },
	meta: { history: H.IMMEDIATE },
} );

/** Deep-duplicates a field (and, if it's a container, everything inside it) — works at any depth. See core/tree.js's duplicateSubtree() for why `seed` (not a plain new id) is what makes this reducer-safe. */
export const duplicateField = ( id ) => ( {
	type: T.DUPLICATE_FIELD,
	payload: { id, seed: genId() },
	meta: { history: H.IMMEDIATE },
} );

/**
 * Moves an existing field to a new position — same container (reorder) or
 * a different one (e.g. drag from Column A to Column B). `toParentId` is
 * `null` for the canvas root. The drag-end handler (core/dnd/useCanvasDnd.js)
 * is responsible for resolving `toIndex` correctly for the same-parent
 * reorder case (an arrayMove-style index adjustment) before calling this —
 * the action itself and the reducer stay dumb/generic.
 */
export const moveField = ( id, toParentId, toIndex ) => ( {
	type: T.MOVE_FIELD,
	payload: { id, toParentId, toIndex },
	meta: { history: H.IMMEDIATE },
} );

/** Row-building convenience — "Add Row" in the canvas toolbar. One INSERT_FIELD action (one undo step) for the whole row+columns subtree. */
export const addRow = ( index, parentId = null, columnWidths = [ '50', '50' ] ) =>
	insertBuiltField( createRowWithColumns( columnWidths ), index, parentId );

/** Appends a new column to a row — `Infinity` as the index is a deliberate "insert at the end" sentinel: Array#splice clamps an out-of-range start to the array's length, so core/tree.js's insertField() handles it correctly with no special-casing. */
export const addColumn = ( rowId, width = '50' ) => insertBuiltField( createColumn( width ), Infinity, rowId );

/** Milestone 5D — same "insert at the end" pattern as addColumn, for Tabs' `tab_pane` children. */
export const addTab = ( tabsId ) => insertBuiltField( createField( 'tab_pane' ), Infinity, tabsId );

/** Milestone 5D — same pattern, for Accordion's `accordion_panel` children. */
export const addAccordionPanel = ( accordionId ) => insertBuiltField( createField( 'accordion_panel' ), Infinity, accordionId );

/**
 * Splits a column into two: the original shrinks to `newWidth`, and a
 * fresh empty column at the same width is inserted right after it. Kept
 * deliberately simple — both resulting columns land at '50' regardless of
 * the original width (rebalancing every *other* sibling column in the row
 * proportionally is real, wanted behavior but adds meaningfully more
 * reducer logic for a first pass; the explicit width control in the
 * settings panel covers fixing up the split by hand today).
 */
export const splitColumn = ( id, newWidth = '50' ) => ( {
	type: T.SPLIT_COLUMN,
	payload: { id, newWidth, newColumnId: genId() },
	meta: { history: H.IMMEDIATE },
} );

/**
 * Milestone 3 — multi-selection support. Batch versions of remove/duplicate
 * exist as their own actions (not a loop of single-field dispatches from
 * the caller) for one reason: one user action — "delete these 3 selected
 * fields" — must be one undo step, not three. Same `seed` pattern as
 * `duplicateField` for reducer purity, just one seed per batch with a
 * per-item suffix so ids within the batch don't collide with each other.
 */
export const removeFields = ( ids ) => ( {
	type: T.REMOVE_FIELDS,
	payload: { ids },
	meta: { history: H.IMMEDIATE },
} );

export const duplicateFields = ( ids ) => ( {
	type: T.DUPLICATE_FIELDS,
	payload: { ids, seed: genId() },
	meta: { history: H.IMMEDIATE },
} );

/**
 * Pastes a snapshot of previously-copied field(s) — `copiedFields` are the
 * actual field objects captured at copy time (see BuilderProvider's
 * `copySelection`), not ids, since the originals may have since been
 * deleted or moved. Cloning with fresh ids happens right here in the
 * action creator (once, deterministically, from a single seed) rather
 * than in the reducer, same purity reasoning as every other id-minting
 * action in this file. `afterId` set means "insert after this sibling,
 * same parent it lives in"; `afterId` null means "append to `parentId`'s
 * children" (root when `parentId` is also null).
 */
/**
 * Wraps a set of sibling fields (must share the same parent — the reducer
 * no-ops otherwise) in a fresh `container` field, in their original
 * relative order, replacing them in place at the position of the
 * earliest-ordered one. Matches the design's "Group in Container"
 * multi-select action (design_handoff_chargeforms's Interactions doc).
 * `containerId` is minted here for the same reducer-purity reason every
 * other id in this file is (see this file's header comment).
 */
export const groupFields = ( ids ) => ( {
	type: T.GROUP_FIELDS,
	payload: { ids, containerId: genId() },
	meta: { history: H.IMMEDIATE },
} );

/** Batch-sets `isHidden` on every listed field — one undo step for "Hide" on a multi-select, same batching reasoning as removeFields/duplicateFields above. */
export const setFieldsHidden = ( ids, isHidden ) => ( {
	type: T.SET_FIELDS_HIDDEN,
	payload: { ids, isHidden },
	meta: { history: H.IMMEDIATE },
} );

export const pasteFields = ( copiedFields, afterId, parentId = null ) => {
	const seed = genId();
	const cloned = copiedFields.map( ( field, i ) => duplicateSubtree( field, `${ seed }_${ i }` ) );
	return {
		type: T.PASTE_FIELDS,
		payload: { fields: cloned, afterId, parentId },
		meta: { history: H.IMMEDIATE },
	};
};
