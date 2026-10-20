import { memo, useState, useRef } from '@wordpress/element';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import CanvasField from './CanvasField';
import QuickAddMenu from './QuickAddMenu';
import Tooltip from '../../shared/tooltip/Tooltip';
import { splitColumn, removeField, updateField, insertFieldAt } from '../../core/store/actions';
import { useBuilderStore } from '../../core/store/useBuilderStore';
import { COLUMN_WIDTH_KEYS } from '../../fields';

/**
 * Renders a container node's own children — recursing back into
 * CanvasField for each one (which itself renders ContainerBody again if
 * that child is also a container). `row` (children always `column`) and
 * `tabs`/`accordion` (children always `tab_pane`/`accordion_panel`) are
 * the two-level special cases, each pane/column laid out with its own
 * droppable zone. Milestone 5D's `tabs`/`accordion` reuse this exact
 * pattern rather than inventing a new one — the builder shows every
 * pane's fields stacked and directly editable at once (same as Row's
 * columns sitting side by side), not an interactive one-pane-at-a-time
 * switcher; only the real front end (public/class-shortcode.php +
 * assets/js/frontend.js) needs actual tab/accordion switching, since
 * that's the part a real visitor interacts with. Everything else
 * (section/column/repeat_container/generic container) is a single
 * vertical droppable list, same shape as the root canvas —
 * `repeat_container`'s template is just its `children`, so it needs no
 * bespoke branch here at all.
 */
function ContainerBody( { field, activeId, selectedIds, select, toggleSelect, selectRange, dispatch } ) {
	// The active preview device drives each column's rendered width below.
	const { ui } = useBuilderStore();

	if ( 'row' === field.type ) {
		return (
			<div className="fc-row-columns">
				{ ( field.children || [] ).map( ( column ) => (
					<ColumnSlot
						key={ column.id }
						column={ column }
						device={ ui.device }
						activeId={ activeId }
						selectedIds={ selectedIds }
						select={ select }
						toggleSelect={ toggleSelect }
						selectRange={ selectRange }
						dispatch={ dispatch }
					/>
				) ) }
			</div>
		);
	}

	if ( 'tabs' === field.type || 'accordion' === field.type ) {
		return (
			<div className="fc-pane-list">
				{ ( field.children || [] ).map( ( pane, index ) => (
					<PaneSlot
						key={ pane.id }
						pane={ pane }
						index={ index }
						activeId={ activeId }
						selectedIds={ selectedIds }
						select={ select }
						toggleSelect={ toggleSelect }
						selectRange={ selectRange }
						dispatch={ dispatch }
					/>
				) ) }
			</div>
		);
	}

	return (
		<FieldDropZone
			id={ field.id }
			childFields={ field.children || [] }
			activeId={ activeId }
			selectedIds={ selectedIds }
			select={ select }
			toggleSelect={ toggleSelect }
			selectRange={ selectRange }
			dispatch={ dispatch }
			emptyLabel={ 'section' === field.type ? 'Empty section — drag a field in, or add a row above' : 'Drag a field here' }
		/>
	);
}

export default memo( ContainerBody );

/** One column within a row: its droppable zone, its width badge, and Split/Delete controls, plus a
 * real click target. Without the click target a column could never become the active field, so
 * FieldSettings' Column Width control (the "visual width controls" ARCHITECTURE.md says live
 * there for a selected column) was unreachable - every click bubbled through to the row instead.
 * Child fields stop propagation in CanvasField, so clicking one still selects that field. */
function ColumnSlot( { column, device = 'desktop', activeId, selectedIds, select, toggleSelect, selectRange, dispatch } ) {
	// The canvas previews the width the ACTIVE device would really get, so
	// switching the DeviceSwitcher shows the tablet/mobile override instead
	// of always painting the desktop value. An override that isn't set
	// falls back to the desktop width, matching frontend.css's var() chain.
	const inherits = 'desktop' !== device && ! column[ COLUMN_WIDTH_KEYS[ device ] ];
	const width = ( inherits ? '' : column[ COLUMN_WIDTH_KEYS[ device ] ] ) || column.width || '50';
	const isSelected = ( selectedIds || [] ).includes( column.id ) || activeId === column.id;
	// Same click / shift-click / cmd-click contract as CanvasField's own handleClick,
	// so a column behaves like every other selectable node in the canvas.
	const handleClick = ( e ) => {
		e.stopPropagation();
		if ( e.shiftKey ) {
			selectRange( column.id );
		} else if ( e.metaKey || e.ctrlKey ) {
			toggleSelect( column.id );
		} else {
			select( column.id );
		}
	};
	const handleKeyDown = ( e ) => {
		if ( 'Enter' === e.key && document.activeElement === e.currentTarget ) {
			e.preventDefault();
			select( column.id );
		}
	};
	return (
		<div
			className={ `fc-column${ isSelected ? ' is-selected' : '' }` }
			style={ { flexBasis: `${ width }%`, maxWidth: `${ width }%` } }
			onClick={ handleClick }
			onKeyDown={ handleKeyDown }
			tabIndex={ 0 }
			role="group"
			aria-label="Column"
			aria-selected={ isSelected }
			data-field-id={ column.id }
		>
			<div className="fc-column-head">
				<span className="fc-column-width-label">{ inherits ? `${ width }% inherited` : `${ width }%` }</span>
				<Tooltip content="Split this column into two">
					<button type="button" className="fc-column-split-btn" onClick={ ( e ) => { e.stopPropagation(); dispatch( splitColumn( column.id ) ); } } aria-label="Split this column into two">
						<span className="dashicons dashicons-grid-view" />
					</button>
				</Tooltip>
				<Tooltip content="Delete column">
					<button type="button" className="fc-column-delete-btn" onClick={ ( e ) => { e.stopPropagation(); dispatch( removeField( column.id ) ); } } aria-label="Delete column">
						<span className="dashicons dashicons-no-alt" />
					</button>
				</Tooltip>
			</div>
			<FieldDropZone
				id={ column.id }
				childFields={ column.children || [] }
				activeId={ activeId }
				selectedIds={ selectedIds }
				select={ select }
				toggleSelect={ toggleSelect }
				selectRange={ selectRange }
				dispatch={ dispatch }
				emptyLabel="Drag a field here"
			/>
		</div>
	);
}

/** One pane within a Tabs or Accordion container — an editable title (the tab label / accordion panel heading), its own droppable zone, and a Delete control. Deliberately reuses ColumnSlot's shape (label + drop zone + delete) rather than inventing a third pattern. */
function PaneSlot( { pane, index, activeId, selectedIds, select, toggleSelect, selectRange, dispatch } ) {
	return (
		<div className="fc-pane">
			<div className="fc-pane-head">
				<input
					type="text"
					className="fc-pane-title-input"
					aria-label="Pane title"
					value={ pane.label || `Pane ${ index + 1 }` }
					onChange={ ( e ) => dispatch( updateField( pane.id, { label: e.target.value } ) ) }
					onClick={ ( e ) => e.stopPropagation() }
				/>
				<Tooltip content="Delete pane">
					<button type="button" className="fc-pane-delete-btn" onClick={ ( e ) => { e.stopPropagation(); dispatch( removeField( pane.id ) ); } } aria-label="Delete pane">
						<span className="dashicons dashicons-no-alt" />
					</button>
				</Tooltip>
			</div>
			<FieldDropZone
				id={ pane.id }
				childFields={ pane.children || [] }
				activeId={ activeId }
				selectedIds={ selectedIds }
				select={ select }
				toggleSelect={ toggleSelect }
				selectRange={ selectRange }
				dispatch={ dispatch }
				emptyLabel="Drag a field here"
			/>
		</div>
	);
}

/**
 * The actual droppable+sortable list — the unit every container type (and
 * the root canvas) is built from. Every zone gets its own click-to-add "+"
 * (the same QuickAddMenu the root canvas's InsertPoint uses), not just a
 * "drag a field here" empty-state message — dragging shouldn't be the ONLY
 * way to put a field inside a section/row/column/pane. Local `showQuickAdd`
 * state, not lifted to Canvas.js: each zone's popover is independent, and
 * there can be many zones open in the tree at once (unlike the root
 * canvas's single `insertMenuIndex`, which only ever has one insert point
 * live at a time along one flat list).
 */
function FieldDropZone( { id, childFields, activeId, selectedIds, select, toggleSelect, selectRange, dispatch, emptyLabel } ) {
	const { setNodeRef, isOver } = useDroppable( { id } );
	const [ showQuickAdd, setShowQuickAdd ] = useState( false );
	const addBtnRef = useRef( null );

	const handlePick = ( type ) => {
		const result = dispatch( insertFieldAt( type, childFields.length, id ) );
		select( result.lastAddedId );
		setShowQuickAdd( false );
	};

	return (
		<div ref={ setNodeRef } className={ `fc-dropzone${ isOver ? ' is-drop-target' : '' }${ 0 === childFields.length ? ' is-empty' : '' }` }>
			<SortableContext items={ childFields.map( ( f ) => f.id ) } strategy={ verticalListSortingStrategy }>
				{ 0 === childFields.length && <div className="fc-dropzone-empty">{ emptyLabel }</div> }
				{ childFields.map( ( child ) => (
					<CanvasField
						key={ child.id }
						field={ child }
						isActive={ activeId === child.id }
						isSelected={ selectedIds.includes( child.id ) }
						activeId={ activeId }
						selectedIds={ selectedIds }
						select={ select }
						toggleSelect={ toggleSelect }
						selectRange={ selectRange }
						dispatch={ dispatch }
					/>
				) ) }
			</SortableContext>
			<div className="fc-dropzone-add">
				<button ref={ addBtnRef } type="button" className="fc-dropzone-add-btn" onClick={ ( e ) => { e.stopPropagation(); setShowQuickAdd( ( v ) => ! v ); } } title="Add a field here">
					<span className="dashicons dashicons-plus-alt2" /> Add a field
				</button>
				{ showQuickAdd && <QuickAddMenu anchorEl={ addBtnRef.current } onPick={ handlePick } onClose={ () => setShowQuickAdd( false ) } /> }
			</div>
		</div>
	);
}
