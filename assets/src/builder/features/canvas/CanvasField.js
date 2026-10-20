import { memo, useState } from '@wordpress/element';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { FIELD_TYPES, CONTAINER_TYPES } from '../../fields';
import { addRow, addColumn, addTab, addAccordionPanel } from '../../core/store/actions';
import { lucideIconForType } from '../../fields/lucideIcons';
import Icon from '../../shared/icon/Icon';
import FieldPreview from './FieldPreview';
import ContainerBody from './ContainerBody';
import ContextMenu from './ContextMenu';

const NO_TOP_LABEL_TYPES = [ 'checkbox', 'html', 'hidden', 'section_break', 'page_break', 'terms', 'gdpr', 'consent' ];

/**
 * Top-level container "shells" that get an identity badge in their
 * toolbar (e.g. "SECTION"). Row/Column/tab_pane/accordion_panel are
 * deliberately excluded — they're structural sub-parts of a shell, not
 * shells themselves, and already carry their own identity another way
 * (Column shows a width%, a pane shows its own editable title). Without
 * this distinction, a Row nested inside a Section rendered as two
 * visually identical dashed boxes with no way to tell which was which
 * at a glance — see style.css's matching note on .fc-canvas-field-row.
 */
const CONTAINER_BADGE_LABELS = {
	section: 'Section',
	container: 'Container',
	repeat_container: 'Repeater',
	tabs: 'Tabs',
	accordion: 'Accordion',
};

/**
 * One sortable/selectable node — a leaf field (renders FieldPreview) or a
 * container (renders ContainerBody, which recurses back into CanvasField
 * for its own children). Deliberately takes `dispatch`/`select`/etc as
 * PROPS, not via useBuilderStore() — see BuilderProvider.js's
 * stable-callback note. That's what lets `memo()` below actually skip
 * re-rendering a sibling branch (e.g. typing in one column's field
 * settings) instead of every node in the tree re-rendering on every
 * keystroke. This IS recursive prop-threading, not prop-drilling in the
 * problematic sense: every level in the recursion (CanvasField ->
 * ContainerBody -> CanvasField...) genuinely consumes these props for its
 * OWN click/select handlers, not just forwarding them past uninterested
 * middlemen to some distant descendant.
 *
 * `data-field-id` is load-bearing, not decorative: keyboard arrow-key
 * navigation (App.js) and the floating toolbar (FloatingToolbar.js) both
 * locate a field's real DOM node by this attribute rather than needing a
 * ref threaded down through the same recursive chain.
 *
 * The per-field `.fc-canvas-field-toolbar` rendered below only carries the
 * drag handle and (for section/row) the Add Row/Add Column actions —
 * Duplicate/Delete/Copy/Paste/Settings live in FloatingToolbar.js instead,
 * which tracks the current selection via `data-field-id`. The two used to
 * duplicate each other (Edit/Duplicate/Delete rendered in both places at
 * once); this file now only owns what FloatingToolbar doesn't.
 */
function CanvasField( { field, isActive, isSelected, activeId, selectedIds, select, toggleSelect, selectRange, dispatch } ) {
	const isContainer = CONTAINER_TYPES.includes( field.type );
	const [ contextMenu, setContextMenu ] = useState( null );

	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable( {
		id: field.id,
		data: { type: 'field', field },
		disabled: !! field.isLocked,
	} );

	const style = {
		transform: CSS.Transform.toString( transform ),
		transition,
	};
	// lucideIconForType() already falls back to a generic glyph for any
	// unmapped type, so a stale/unregistered type still renders an icon
	// rather than nothing next to every sibling that has one.
	const fieldTypeLabel = FIELD_TYPES.find( ( f ) => f.type === field.type )?.label || field.type;

	// Nested containers mean a click on a leaf field's card is also, from the
	// DOM's perspective, a click inside every ancestor container's card —
	// without stopping propagation, selecting a field nested three levels
	// deep would bubble up and re-select its outermost ancestor instead
	// (React runs bubbling handlers outermost-last, so the parent's
	// onClick would win).
	const handleClick = ( e ) => {
		e.stopPropagation();
		if ( e.shiftKey ) {
			selectRange( field.id );
		} else if ( e.metaKey || e.ctrlKey ) {
			toggleSelect( field.id );
		} else {
			select( field.id );
		}
	};
	// Enter confirms a Tab-focused (but not yet clicked) field as the full
	// selection — the browser's native `:focus-visible` already gives
	// keyboard users a visible ring the instant Tab lands here (no JS
	// needed for that part); Enter is what promotes "focused" to
	// "selected and showing in the settings panel", matching how a mouse
	// click already behaves.
	const handleKeyDown = ( e ) => {
		if ( 'Enter' === e.key && document.activeElement === e.currentTarget ) {
			e.preventDefault();
			select( field.id );
		}
	};
	// Right-click opens the same action set the reference product's own field hover-actions
	// panel offers (Move Up/Move Down/Duplicate/Delete) — see ContextMenu.js.
	// stopPropagation for the same nested-container-bubbling reason as
	// handleClick above; selecting the field a menu was opened on matches
	// the reference product's real behavior (its context menu and its "click the field"
	// selection both call the same `editSelected()`).
	const handleContextMenu = ( e ) => {
		e.preventDefault();
		e.stopPropagation();
		select( field.id );
		setContextMenu( { x: e.clientX, y: e.clientY } );
	};

	return (
		<div
			ref={ setNodeRef }
			style={ style }
			data-field-id={ field.id }
			tabIndex={ 0 }
			className={ `fc-canvas-field fc-canvas-field-${ field.type }${ isContainer ? ' is-container' : '' }${ isActive ? ' is-active' : '' }${ isSelected && ! isActive ? ' is-selected' : '' }${ isDragging ? ' is-dragging' : '' }${ field.isLocked ? ' is-locked' : '' }${ field.isHidden ? ' is-hidden-field' : '' }` }
			onClick={ handleClick }
			onKeyDown={ handleKeyDown }
			onContextMenu={ handleContextMenu }
			role={ isContainer ? 'group' : undefined }
			aria-label={ isContainer ? `${ field.type.charAt( 0 ).toUpperCase() }${ field.type.slice( 1 ) }` : field.label }
			aria-selected={ isActive || isSelected }
		>
			{ CONTAINER_BADGE_LABELS[ field.type ] && (
				<span className="fc-canvas-field-type-badge">{ CONTAINER_BADGE_LABELS[ field.type ] }</span>
			) }
			{ isActive && ! isContainer && (
				<span className="fc-canvas-field-selected-badge">{ fieldTypeLabel }</span>
			) }
			{ isActive && selectedIds.length > 1 && (
				<span className="fc-canvas-field-primary-badge">Primary</span>
			) }
			<div className="fc-canvas-field-toolbar">
				<span className="fc-drag-handle dashicons dashicons-move" aria-label="Drag to reorder" title="Drag to reorder" { ...attributes } { ...listeners } />
				{ 'section' === field.type && (
					<button type="button" className="fc-canvas-field-action-label" onClick={ ( e ) => { e.stopPropagation(); dispatch( addRow( Infinity, field.id ) ); } } title="Add a row to this section">
						<span className="dashicons dashicons-plus-alt2" /> Add Row
					</button>
				) }
				{ 'row' === field.type && (
					<button type="button" className="fc-canvas-field-action-label" onClick={ ( e ) => { e.stopPropagation(); dispatch( addColumn( field.id ) ); } } title="Add a column to this row">
						<span className="dashicons dashicons-plus-alt2" /> Add Column
					</button>
				) }
				{ 'tabs' === field.type && (
					<button type="button" className="fc-canvas-field-action-label" onClick={ ( e ) => { e.stopPropagation(); dispatch( addTab( field.id ) ); } } title="Add a tab">
						<span className="dashicons dashicons-plus-alt2" /> Add Tab
					</button>
				) }
				{ 'accordion' === field.type && (
					<button type="button" className="fc-canvas-field-action-label" onClick={ ( e ) => { e.stopPropagation(); dispatch( addAccordionPanel( field.id ) ); } } title="Add a panel">
						<span className="dashicons dashicons-plus-alt2" /> Add Panel
					</button>
				) }
			</div>

			{ isContainer ? (
				<ContainerBody
					field={ field }
					activeId={ activeId }
					selectedIds={ selectedIds }
					select={ select }
					toggleSelect={ toggleSelect }
					selectRange={ selectRange }
					dispatch={ dispatch }
				/>
			) : (
				<div className="fc-canvas-field-body">
					{ ! NO_TOP_LABEL_TYPES.includes( field.type ) && (
						<label className="fc-preview-label">
							<Icon name={ lucideIconForType( field.type ) } size={ 14 } className="fc-preview-label-icon" />
							{ field.label }
							{ !! field.required && <span className="req">*</span> }
							{ !! field.isLocked && <span className="fc-field-flag dashicons dashicons-lock" title="Locked" /> }
							{ !! field.isHidden && <span className="fc-field-flag dashicons dashicons-hidden" title="Hidden from visitors" /> }
						</label>
					) }
					<FieldPreview field={ field } />
				</div>
			) }

			{ contextMenu && (
				<ContextMenu
					field={ field }
					x={ contextMenu.x }
					y={ contextMenu.y }
					onClose={ () => setContextMenu( null ) }
				/>
			) }
		</div>
	);
}

export default memo( CanvasField );
