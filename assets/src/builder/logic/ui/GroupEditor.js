import { useState } from '@wordpress/element';
import { useSortable } from '@dnd-kit/sortable';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import ConditionRow from './ConditionRow.js';
import { emptyCondition, emptyGroup } from '../schema.js';
import { duplicateNode } from './nodeTree.js';
import Tooltip from '../../shared/tooltip/Tooltip.js';

/**
 * Recursive group editor — a group's children are conditions and/or
 * nested groups, combined with AND/OR and optionally negated (NOT).
 * Unlimited depth: a group renders itself, and any child that's a group
 * renders another GroupEditor, with no depth limit imposed by this
 * component (only the data model's own lack of a depth cap, per milestone
 * doc §4.1 "unlimited nested AND/OR/NOT groups").
 *
 * Does NOT own its own DndContext — see RuleBuilder.js, which owns exactly
 * one DndContext for the whole tree (nesting DndContexts is not a
 * supported dnd-kit pattern); this component only contributes a
 * SortableContext scoped to its own children, plus useSortable so it can
 * itself be dragged within ITS OWN parent's list.
 */
export default function GroupEditor( { node, isRoot, onChange, onRemove, onDuplicate, onMoveUp, onMoveDown, isFirst, isLast, otherFields, fieldGroups, depth, validationErrors } ) {
	const [ collapsed, setCollapsed ] = useState( false );
	const sortable = useSortable( { id: node.id, disabled: isRoot } );
	const style = isRoot ? {} : { transform: CSS.Transform.toString( sortable.transform ), transition: sortable.transition };

	const childIds = ( node.children || [] ).map( ( c ) => c.id );

	const updateChild = ( childId, updater ) => {
		onChange( { ...node, children: node.children.map( ( c ) => ( c.id === childId ? updater( c ) : c ) ) } );
	};
	const removeChild = ( childId ) => {
		onChange( { ...node, children: node.children.filter( ( c ) => c.id !== childId ) } );
	};
	const duplicateChild = ( childId ) => {
		const index = node.children.findIndex( ( c ) => c.id === childId );
		if ( -1 === index ) {
			return;
		}
		const copy = duplicateNode( node.children[ index ] );
		const children = [ ...node.children ];
		children.splice( index + 1, 0, copy );
		onChange( { ...node, children } );
	};
	const addCondition = () => onChange( { ...node, children: [ ...( node.children || [] ), emptyCondition() ] } );
	const addGroup = () => onChange( { ...node, children: [ ...( node.children || [] ), emptyGroup() ] } );

	/**
	 * Plain-button keyboard alternative to dragging a child condition/group
	 * within this group — the tree's DndContext only registers Pointer/
	 * Touch sensors (see RuleBuilder.js), so the drag handle alone isn't
	 * keyboard-operable (roadmap issue #22). Swaps within `node.children`
	 * directly since this component already owns that exact array; no
	 * cross-group move is offered here (matches the drag interaction's own
	 * same-group restriction — see nodeTree.js's moveNode() doc comment).
	 */
	const moveChild = ( childId, delta ) => {
		const children = node.children || [];
		const index = children.findIndex( ( c ) => c.id === childId );
		const nextIndex = index + delta;
		if ( -1 === index || nextIndex < 0 || nextIndex >= children.length ) {
			return;
		}
		const next = [ ...children ];
		const [ moved ] = next.splice( index, 1 );
		next.splice( nextIndex, 0, moved );
		onChange( { ...node, children: next } );
	};

	const errorForNode = ( id ) => validationErrors?.find( ( e ) => e.nodeId === id );
	const ownError = errorForNode( node.id );

	return (
		<div
			ref={ isRoot ? undefined : sortable.setNodeRef }
			style={ style }
			className={ `fc-logic-group${ depth > 0 ? ' fc-logic-group-nested' : '' }${ sortable.isDragging ? ' is-dragging' : '' }${ ownError ? ' has-error' : '' }` }
		>
			<div className="fc-logic-group-head">
				{ ! isRoot && <span className="fc-logic-drag-handle dashicons dashicons-move" aria-hidden="true" { ...sortable.attributes } { ...sortable.listeners } title="Drag to reorder" /> }
				<button type="button" className="fc-logic-collapse-btn" onClick={ () => setCollapsed( ! collapsed ) } aria-label={ collapsed ? 'Expand group' : 'Collapse group' } aria-expanded={ ! collapsed } title={ collapsed ? 'Expand' : 'Collapse' }>
					<span className={ `dashicons dashicons-arrow-right-alt2 fc-logic-collapse-caret${ collapsed ? '' : ' is-open' }` } />
				</button>
				<span className="fc-logic-group-label">Match</span>
				<div className="fc-btn-group" role="group" aria-label="Combinator">
					{ [ 'AND', 'OR' ].map( ( combinator ) => (
						<button
							key={ combinator }
							type="button"
							className={ node.combinator === combinator ? 'is-active' : '' }
							aria-pressed={ node.combinator === combinator }
							onClick={ () => onChange( { ...node, combinator } ) }
						>{ combinator }</button>
					) ) }
				</div>
				<span className="fc-logic-group-label">of these</span>
				<label className="fc-logic-not-toggle" title="Negate this group's result">
					<input type="checkbox" checked={ !! node.not } onChange={ ( e ) => onChange( { ...node, not: e.target.checked } ) } />
					<span>NOT</span>
				</label>
				<span className="fc-logic-spacer" />
				{ ! isRoot && (
					<>
						{ onMoveUp && (
							<Tooltip content="Move up">
								<button type="button" className="fc-icon-btn" onClick={ onMoveUp } disabled={ isFirst } aria-label="Move group up"><span className="dashicons dashicons-arrow-up-alt2" /></button>
							</Tooltip>
						) }
						{ onMoveDown && (
							<Tooltip content="Move down">
								<button type="button" className="fc-icon-btn" onClick={ onMoveDown } disabled={ isLast } aria-label="Move group down"><span className="dashicons dashicons-arrow-down-alt2" /></button>
							</Tooltip>
						) }
						<Tooltip content="Duplicate group">
							<button type="button" className="fc-icon-btn" onClick={ onDuplicate } aria-label="Duplicate group"><span className="dashicons dashicons-admin-page" /></button>
						</Tooltip>
						<Tooltip content="Delete group">
							<button type="button" className="fc-icon-btn" onClick={ onRemove } aria-label="Delete group"><span className="dashicons dashicons-trash" /></button>
						</Tooltip>
					</>
				) }
			</div>

			{ ownError && <p className="fc-logic-error">{ ownError.message }</p> }

			{ ! collapsed && (
				<div className="fc-logic-group-body">
					<SortableContext items={ childIds } strategy={ verticalListSortingStrategy }>
						{ ( node.children || [] ).map( ( child, index ) => (
							'condition' === child.type ? (
								<ConditionRow
									key={ child.id }
									condition={ child }
									otherFields={ otherFields }
									fieldGroups={ fieldGroups }
									onChange={ ( c ) => updateChild( child.id, () => c ) }
									onRemove={ () => removeChild( child.id ) }
									onDuplicate={ () => duplicateChild( child.id ) }
									onMoveUp={ () => moveChild( child.id, -1 ) }
									onMoveDown={ () => moveChild( child.id, 1 ) }
									isFirst={ 0 === index }
									isLast={ index === node.children.length - 1 }
								/>
							) : (
								<GroupEditor
									key={ child.id }
									node={ child }
									depth={ depth + 1 }
									onChange={ ( g ) => updateChild( child.id, () => g ) }
									onRemove={ () => removeChild( child.id ) }
									onDuplicate={ () => duplicateChild( child.id ) }
									onMoveUp={ () => moveChild( child.id, -1 ) }
									onMoveDown={ () => moveChild( child.id, 1 ) }
									isFirst={ 0 === index }
									isLast={ index === node.children.length - 1 }
									otherFields={ otherFields }
									fieldGroups={ fieldGroups }
									validationErrors={ validationErrors }
								/>
							)
						) ) }
					</SortableContext>

					{ 0 === ( node.children || [] ).length && <p className="fc-logic-empty">No conditions yet.</p> }

					<div className="fc-logic-group-actions">
						<button type="button" className="fc-attr-add" onClick={ addCondition }>+ Add Condition</button>
						<button type="button" className="fc-attr-add" onClick={ addGroup }>+ Add Group</button>
					</div>
				</div>
			) }
		</div>
	);
}
