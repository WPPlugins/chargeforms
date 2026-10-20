import { useRef, useEffect, useState, createPortal } from '@wordpress/element';
import { buildParentIndex, getChildren } from '../../core/tree';
import { moveField as moveFieldAction, duplicateField, removeFields } from '../../core/store/actions';
import { useBuilderStore } from '../../core/store/useBuilderStore';

const MENU_WIDTH = 190;

/**
 * Right-click context menu on a canvas field — matching the reference product's real
 * `nested-list.vue`: right-clicking a field opens the SAME action set as
 * its hover-actions cluster (Move Up/Move Down/Edit/Duplicate/Delete),
 * positioned at the cursor. ChargeForms had no context menu at all before
 * this (explicitly tracked as open work in ARCHITECTURE.md's Milestone 3
 * remaining-work list) — Move Up/Move Down in particular is a genuinely
 * new capability, not just a repositioned existing one: dragging was
 * previously the only way to reorder a field, which is both slower for a
 * precise single-step move and inaccessible to a mouseless/motor-impaired
 * user. "Edit" isn't listed separately here — a plain click already
 * selects+opens Settings, so a redundant menu entry for the same action
 * a menu-close click right afterward would trigger anyway isn't real,
 * distinct value the way Move Up/Down and Duplicate/Delete are.
 */
export default function ContextMenu( { field, x, y, onClose } ) {
	// Reads the store directly rather than receiving `form`/`dispatch`/
	// `select` as props from CanvasField — this component only mounts
	// on-demand (right-click), outside the memoized canvas tree, so it can
	// safely subscribe to the full context without the "any new prop
	// breaks React.memo(CanvasField)" concern that rules out passing `form`
	// down through every CanvasField/ContainerBody level (see
	// CanvasField.js's own doc comment on why it takes props, not
	// useBuilderStore(), for everything else).
	const { form, dispatch, select, selection, clearSelection } = useBuilderStore();
	const ref = useRef( null );
	const [ pos, setPos ] = useState( null );

	useEffect( () => {
		const menuHeight = 168; // 4 rows + 2 separators, matches style.css
		let left = x;
		let top = y;
		if ( left + MENU_WIDTH > window.innerWidth - 8 ) {
			left = window.innerWidth - MENU_WIDTH - 8;
		}
		if ( top + menuHeight > window.innerHeight - 8 ) {
			top = Math.max( 8, y - menuHeight );
		}
		setPos( { left, top } );
	}, [ x, y ] );

	useEffect( () => {
		function handleClick( e ) {
			if ( ref.current && ! ref.current.contains( e.target ) ) {
				onClose();
			}
		}
		function handleKey( e ) {
			if ( 'Escape' === e.key ) {
				onClose();
			}
		}
		document.addEventListener( 'mousedown', handleClick );
		document.addEventListener( 'keydown', handleKey );
		return () => {
			document.removeEventListener( 'mousedown', handleClick );
			document.removeEventListener( 'keydown', handleKey );
		};
	}, [ onClose ] );

	if ( ! pos ) {
		return null;
	}

	const parentIndex = buildParentIndex( form.fields );
	const parentId = parentIndex.get( field.id ) ?? null;
	const siblings = getChildren( form.fields, parentId );
	const myIndex = siblings.findIndex( ( f ) => f.id === field.id );
	const canMoveUp = myIndex > 0;
	const canMoveDown = myIndex >= 0 && myIndex < siblings.length - 1;

	const run = ( fn ) => {
		fn();
		onClose();
	};

	return createPortal(
		<div className="fc-context-menu" ref={ ref } style={ { left: pos.left, top: pos.top, width: MENU_WIDTH } } role="menu">
			<button type="button" role="menuitem" disabled={ ! canMoveUp } onClick={ () => run( () => dispatch( moveFieldAction( field.id, parentId, myIndex - 1 ) ) ) }>
				<span className="dashicons dashicons-arrow-up-alt2" aria-hidden="true" /> Move Up
			</button>
			<button type="button" role="menuitem" disabled={ ! canMoveDown } onClick={ () => run( () => dispatch( moveFieldAction( field.id, parentId, myIndex + 1 ) ) ) }>
				<span className="dashicons dashicons-arrow-down-alt2" aria-hidden="true" /> Move Down
			</button>
			<div className="fc-context-menu-sep" />
			<button type="button" role="menuitem" onClick={ () => run( () => { const r = dispatch( duplicateField( field.id ) ); if ( r?.lastAddedId ) select( r.lastAddedId ); } ) }>
				<span className="dashicons dashicons-admin-page" aria-hidden="true" /> Duplicate
			</button>
			<div className="fc-context-menu-sep" />
			<button
				type="button"
				role="menuitem"
				className="is-danger"
				onClick={ () => run( () => {
					// Real bug found live: this used to dispatch removeField()
					// directly, never clearing selection.activeId/selectedIds
					// afterward — every consumer of `selection` (FieldSettings,
					// FloatingToolbar, the Rule Builder's field-reference lookups)
					// then held a dangling reference to a field that no longer
					// exists in the tree, and the very next re-render that
					// assumed a stale-but-still-truthy activeId meant "the field
					// is still there" could throw, taking the whole builder down
					// to a blank screen. deleteSelection()/removeFields() (the
					// path the Delete key and floating toolbar already used
					// correctly) clears selection in the same action — dispatching
					// that instead, covering both "deleting the active field" and
					// "deleting one field out of a multi-selection" via one path
					// instead of reimplementing the cleanup here.
					dispatch( removeFields( field.id === selection.activeId && selection.selectedIds.length > 1 ? selection.selectedIds : [ field.id ] ) );
					if ( field.id === selection.activeId || selection.selectedIds.includes( field.id ) ) {
						clearSelection();
					}
				} ) }
			>
				<span className="dashicons dashicons-trash" aria-hidden="true" /> Delete
			</button>
		</div>,
		document.body
	);
}
