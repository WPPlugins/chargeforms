import { useState } from '@wordpress/element';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useBuilderStore } from '../../core/store/useBuilderStore';
import { insertFieldAt } from '../../core/store/actions';
import { isTypingTarget } from '../../core/keyboard/shortcuts';
import CanvasField from './CanvasField';
import InsertPoint from './InsertPoint';
import Icon from '../../shared/icon/Icon';

/**
 * The center canvas — the root of the field tree (see core/tree.js;
 * ARCHITECTURE.md §20's `parentId: null` case). Reads the document from
 * the store once here, then threads `dispatch`/`select`/etc down as props
 * to every CanvasField (which recurses into ContainerBody for nested
 * section/row/column/container nodes) — see CanvasField.js's doc comment
 * for why props, not context, at that level.
 *
 * The root canvas keeps its own "+" InsertPoint/QuickAddMenu affordance
 * (unchanged from Milestone 1); nested containers don't get one yet —
 * click-to-insert-into-a-specific-container is still listed as remaining
 * work in ARCHITECTURE.md, not silently dropped.
 */
export default function Canvas() {
	const { form, selection, select, toggleSelect, selectRange, clearSelection, dispatch } = useBuilderStore();
	const fields = form.fields;

	// The canvas itself is a drop target too — for an empty form, or for
	// dropping past the last field where there's no row left to land on.
	const { setNodeRef: setCanvasRef, isOver } = useDroppable( { id: 'canvas-root' } );

	const [ insertMenuIndex, setInsertMenuIndex ] = useState( null );

	const handleInsert = ( type, index ) => {
		const result = dispatch( insertFieldAt( type, index ) );
		select( result.lastAddedId );
	};

	// Clicking truly-empty canvas space (not a field, not a control) clears
	// the selection — every CanvasField's own click handler already calls
	// stopPropagation(), so this only fires when the click never touched a
	// field at all.
	const handleCanvasClick = () => clearSelection();

	// The QuickAddMenu popover's own search input can still have focus when
	// its containing insert-point closes (e.g. a click elsewhere dismisses
	// the popover without blurring the input first) — leaving focus stuck
	// in a now-hidden input would block any keyboard shortcut
	// useKeyboardShortcuts gates behind isTypingTarget. Any mousedown that
	// starts inside the canvas should hand keyboard focus back to the
	// canvas' own domain instead.
	const handleCanvasMouseDown = () => {
		if ( isTypingTarget( document.activeElement ) ) {
			document.activeElement.blur();
		}
	};

	return (
		<div
			ref={ setCanvasRef }
			className={ `fc-canvas${ isOver ? ' is-drop-target' : '' }` }
			onClick={ handleCanvasClick }
			onMouseDownCapture={ handleCanvasMouseDown }
		>
			{ /* Restored to match the .dc.html mockup's own "Start building your
			     form" onboarding empty state — icon chip, headline, description,
			     and two real actions. A prior pass replaced this with a bare
			     dashed box reasoning from "the reference product's real empty-dropzone has no
			     icon/title/hint," the wrong design authority per the project's
			     own .dc.html-wins rule; this was a real regression, not a
			     simplification. Still embeds the real InsertPoint (not a
			     decorative look-alike) so "Add your first field" opens the
			     actual field-picker popover through the same mechanism every
			     other insert point uses. */ }
			{ fields.length === 0 && (
				<div className="fc-canvas-empty">
					{ /* Visually hidden — exists only so setInsertMenuIndex(0) below has
					     a real InsertPoint/QuickAddMenu to anchor and open; the decorative
					     icon chip is the div right after it. */ }
					<div className="fc-canvas-empty-insert-anchor">
						<InsertPoint
							index={ 0 }
							isOpen={ insertMenuIndex === 0 }
							onToggle={ setInsertMenuIndex }
							onPick={ handleInsert }
						/>
					</div>
					<div className="fc-canvas-empty-icon">
						<Icon name="mouse-pointer-click" size={ 28 } />
					</div>
					<div className="fc-canvas-empty-title">Start building your form</div>
					<div className="fc-canvas-empty-desc">Drag a field in from the panel on the right, or add one here to get going. Everything is rearrangeable later.</div>
					<div className="fc-canvas-empty-actions">
						<button
							type="button"
							className="fc-canvas-empty-btn-primary"
							onClick={ () => setInsertMenuIndex( 0 ) }
						>
							Add your first field
						</button>
						<a
							className="fc-canvas-empty-btn-secondary"
							href={ `${ window.ChargeFormsConfig?.adminUrl || '' }admin.php?page=chargeforms-new` }
						>
							Start from a template
						</a>
					</div>
				</div>
			) }

			<SortableContext items={ fields.map( ( f ) => f.id ) } strategy={ verticalListSortingStrategy }>
				{ fields.map( ( field, index ) => (
					<div key={ field.id } className="fc-canvas-slot">
						<InsertPoint
							index={ index }
							isOpen={ insertMenuIndex === index }
							onToggle={ setInsertMenuIndex }
							onPick={ handleInsert }
						/>
						<CanvasField
							field={ field }
							isActive={ selection.activeId === field.id }
							isSelected={ selection.selectedIds.includes( field.id ) }
							activeId={ selection.activeId }
							selectedIds={ selection.selectedIds }
							select={ select }
							toggleSelect={ toggleSelect }
							selectRange={ selectRange }
							dispatch={ dispatch }
						/>
					</div>
				) ) }
			</SortableContext>

			{ /* Suppressed when empty — the empty state above already renders its
			     own InsertPoint at the same index (0) for this exact case; without
			     this guard, both rendered at once, a visible duplicate control
			     stacked directly under the empty-state box. */ }
			{ fields.length > 0 && (
				<InsertPoint
					index={ fields.length }
					isOpen={ insertMenuIndex === fields.length }
					onToggle={ setInsertMenuIndex }
					onPick={ handleInsert }
				/>
			) }
		</div>
	);
}
