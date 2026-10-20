import { useState } from '@wordpress/element';
import { PointerSensor, TouchSensor, useSensor, useSensors, pointerWithin, closestCenter } from '@dnd-kit/core';
import { insertFieldAt, moveField as moveFieldAction } from '../store/actions';
import { buildParentIndex, getChildren, findField } from '../tree';
import { FIELD_DROPPABLE_CONTAINER_TYPES } from '../../fields/classifications';
import { FIELD_TYPES } from '../../fields';

const ROOT_DROPPABLE_ID = 'canvas-root';

/**
 * Sensors config + drag-start/drag-end orchestration, extracted from
 * App.js so Canvas/ContainerBody stay free of drag-orchestration logic
 * (they only render useDraggable/useSortable/useDroppable primitives). See
 * ARCHITECTURE.md §11.
 *
 * Milestone 2 (nested containers) turns this from "one flat list" into
 * genuine multi-container drag-and-drop: every section/column/container
 * (and the canvas root) is its own droppable, so `over.id` might be a
 * container itself (drop at the end of it) or a sibling field/node inside
 * one (drop next to it) — `resolveDropTarget()` is the one place that
 * ambiguity gets resolved, using the parent index (see core/tree.js's
 * architectural rule: nothing stores a parentId on a node, so the drag
 * handler has to derive "whose child is this" itself, on demand).
 *
 * Collision detection uses `pointerWithin` rather than `closestCenter` —
 * with nested droppables of very different sizes (a column inside a row
 * inside a section inside the root canvas), "closest center" can pick the
 * wrong ancestor; "is the pointer literally inside this rect" degrades far
 * more predictably for a tree of nested drop zones. It has one gap though:
 * each field is separated from its neighbors by a `.fc-canvas-dropline`
 * insert-point gap (see InsertPoint.js) that is NOT itself droppable — so a
 * pointer resting exactly between two fields (exactly where a user aims
 * when they want to drop "between" them) can momentarily match nothing,
 * dropping the live reorder-preview right at the moment it matters most.
 * `closestCenter` is used as a fallback ONLY when `pointerWithin` finds
 * nothing, so nested-container resolution still gets pointerWithin's more
 * predictable behavior as the primary signal.
 */
export function useCanvasDnd( { fields, dispatch, select } ) {
	const [ activeDrag, setActiveDrag ] = useState( null ); // { kind: 'palette', fieldType } | { kind: 'field', field }

	// A short pointer-move threshold before a drag "activates" — without it,
	// dnd-kit's own move detection can swallow plain clicks (adding a field
	// from the palette, opening a field's settings), since both a click and
	// a drag start with the same pointerdown event.
	const sensors = useSensors(
		useSensor( PointerSensor, { activationConstraint: { distance: 4 } } ),
		useSensor( TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } } )
	);

	const collisionDetection = ( args ) => {
		const hits = pointerWithin( args );
		return hits.length > 0 ? hits : closestCenter( args );
	};

	/** Human-readable description of a drag participant, for screen-reader announcements — falls back to the raw id only if a field genuinely can't be found (shouldn't happen in practice), never surfaces one as the primary description. */
	const describe = ( id, data ) => {
		if ( ROOT_DROPPABLE_ID === id ) {
			return 'the form';
		}
		if ( data?.type === 'palette' ) {
			const def = FIELD_TYPES.find( ( f ) => f.type === data.fieldType );
			return def ? `${ def.label } field from the palette` : 'a field from the palette';
		}
		const node = findField( fields, id );
		return node ? `the ${ node.label || node.type } field` : 'a field';
	};

	const announcements = {
		onDragStart( { active } ) {
			return `Picked up ${ describe( active.id, active.data.current ) }.`;
		},
		onDragOver( { active, over } ) {
			if ( ! over ) {
				return undefined;
			}
			return `${ describe( active.id, active.data.current ) } is over ${ describe( over.id ) }.`;
		},
		onDragEnd( { active, over } ) {
			return over
				? `${ describe( active.id, active.data.current ) } was dropped on ${ describe( over.id ) }.`
				: `${ describe( active.id, active.data.current ) } was dropped.`;
		},
		onDragCancel( { active } ) {
			return `Dragging ${ describe( active.id, active.data.current ) } was cancelled.`;
		},
	};

	const handleDragStart = ( event ) => {
		const data = event.active.data.current;
		if ( ! data ) {
			return;
		}
		if ( 'palette' === data.type ) {
			setActiveDrag( { kind: 'palette', fieldType: data.fieldType } );
		} else if ( 'field' === data.type ) {
			setActiveDrag( { kind: 'field', field: data.field } );
		}
	};

	/** `overId` is either a container's own droppable id (root canvas, or a section/column/container node) or a sibling node's id (drop next to it, inside ITS parent). Resolves to a concrete { parentId, index }. */
	const resolveDropTarget = ( overId ) => {
		if ( ROOT_DROPPABLE_ID === overId ) {
			return { parentId: null, index: getChildren( fields, null ).length };
		}
		const overNode = findField( fields, overId );
		if ( overNode && FIELD_DROPPABLE_CONTAINER_TYPES.includes( overNode.type ) ) {
			return { parentId: overId, index: ( overNode.children || [] ).length };
		}
		const parentIndex = buildParentIndex( fields );
		const parentId = parentIndex.has( overId ) ? parentIndex.get( overId ) : null;
		const siblings = getChildren( fields, parentId );
		const index = siblings.findIndex( ( f ) => f.id === overId );
		return { parentId, index: -1 === index ? siblings.length : index };
	};

	/**
	 * One handler for both drag sources: a palette item dropped anywhere
	 * inserts a new field at the resolved position; an existing canvas node
	 * dropped moves it there (same container = reorder, different
	 * container = reparent — moveField() in core/tree.js treats both
	 * identically).
	 */
	const handleDragEnd = ( event ) => {
		setActiveDrag( null );
		const { active, over } = event;
		if ( ! over ) {
			return;
		}

		const activeData = active.data.current;

		if ( activeData?.type === 'palette' ) {
			const { parentId, index } = resolveDropTarget( over.id );
			const result = dispatch( insertFieldAt( activeData.fieldType, index, parentId ) );
			select( result.lastAddedId );
			return;
		}

		if ( active.id === over.id ) {
			return;
		}

		const parentIndex = buildParentIndex( fields );
		const sourceParentId = parentIndex.has( active.id ) ? parentIndex.get( active.id ) : null;
		let { parentId: targetParentId, index: targetIndex } = resolveDropTarget( over.id );

		// Reordering within the SAME container: the target index was
		// computed against the pre-removal sibling list, so if the node is
		// moving later in that same list, removing it first shifts
		// everything after it back by one — the same off-by-one arrayMove()
		// exists to fix, applied here since moveField() removes-then-inserts
		// rather than splicing in place.
		if ( targetParentId === sourceParentId ) {
			const siblings = getChildren( fields, sourceParentId );
			const sourceIndex = siblings.findIndex( ( f ) => f.id === active.id );
			if ( -1 !== sourceIndex && sourceIndex < targetIndex ) {
				targetIndex -= 1;
			}
		}

		dispatch( moveFieldAction( active.id, targetParentId, targetIndex ) );
	};

	const handleDragCancel = () => setActiveDrag( null );

	return { sensors, collisionDetection, announcements, activeDrag, handleDragStart, handleDragEnd, handleDragCancel };
}
