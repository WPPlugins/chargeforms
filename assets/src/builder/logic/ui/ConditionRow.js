import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { getAllOperators, getAllDataSources } from '../index.js';
import Tooltip from '../../shared/tooltip/Tooltip.js';

const NO_VALUE_OPERATORS = [ 'is_empty', 'is_not_empty', 'is_true', 'is_false' ];

/**
 * One condition row — draggable (useSortable), with source/field/operator/
 * value pickers driven entirely by the operator and data-source registries
 * (milestone brief: "The UI should be driven entirely by the engine
 * schema. No duplicated rule model.") — adding a new operator or data
 * source via registerOperator()/registerDataSource() makes it appear here
 * automatically, no UI change needed.
 *
 * The drag handle alone is not a full keyboard alternative (the rule
 * tree's DndContext registers only Pointer/Touch sensors, no
 * KeyboardSensor — see RuleBuilder.js), so `onMoveUp`/`onMoveDown` back a
 * always-available, plain-button reorder path (roadmap issue #22).
 */
export default function ConditionRow( { condition, otherFields, fieldGroups, onChange, onRemove, onDuplicate, onMoveUp, onMoveDown, isFirst, isLast } ) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable( { id: condition.id } );
	const style = { transform: CSS.Transform.toString( transform ), transition };

	const operators = getAllOperators();
	const dataSources = getAllDataSources();
	const needsValue = ! NO_VALUE_OPERATORS.includes( condition.operator );
	const fieldOptions = fieldGroups ? fieldGroups.reduce( ( all, group ) => all.concat( group.fields ), [] ) : otherFields;

	return (
		<div ref={ setNodeRef } style={ style } className={ `fc-logic-condition${ isDragging ? ' is-dragging' : '' }` }>
			<span className="fc-logic-drag-handle dashicons dashicons-move" aria-hidden="true" { ...attributes } { ...listeners } title="Drag to reorder" />

			<select aria-label="Data source" value={ condition.source } onChange={ ( e ) => onChange( { ...condition, source: e.target.value, ref: 'field' === e.target.value ? '' : condition.ref } ) } title="Data source">
				{ dataSources.map( ( ds ) => <option key={ ds.id } value={ ds.id }>{ ds.label }</option> ) }
			</select>

			{ 'field' === condition.source ? (
				<>
					<input aria-label="Field" list={ `fc-logic-fields-${ condition.id }` } placeholder="Search fields…" value={ condition.ref } onChange={ ( e ) => onChange( { ...condition, ref: e.target.value } ) } />
					<datalist id={ `fc-logic-fields-${ condition.id }` }>{ fieldOptions.map( ( f ) => <option key={ f.id } value={ f.id }>{ f.label }</option> ) }</datalist>
				</>
			) : (
				<input
					type="text"
					className="fc-logic-ref-input"
					aria-label="Parameter/key name"
					placeholder="Parameter/key name"
					value={ condition.ref }
					onChange={ ( e ) => onChange( { ...condition, ref: e.target.value } ) }
				/>
			) }

			<select className="fc-logic-operator-select" aria-label="Operator" value={ condition.operator } onChange={ ( e ) => onChange( { ...condition, operator: e.target.value } ) }>
				{ operators.map( ( op ) => <option key={ op.id } value={ op.id }>{ op.label }</option> ) }
			</select>

			{ needsValue && (
				<input
					type="text"
					className="fc-logic-value-input"
					aria-label="Value"
					placeholder="Value"
					value={ Array.isArray( condition.value ) ? condition.value.join( ',' ) : condition.value }
					onChange={ ( e ) => onChange( { ...condition, value: e.target.value } ) }
				/>
			) }

			{ onMoveUp && (
				<Tooltip content="Move up">
					<button type="button" className="fc-icon-btn" onClick={ onMoveUp } disabled={ isFirst } aria-label="Move condition up"><span className="dashicons dashicons-arrow-up-alt2" /></button>
				</Tooltip>
			) }
			{ onMoveDown && (
				<Tooltip content="Move down">
					<button type="button" className="fc-icon-btn" onClick={ onMoveDown } disabled={ isLast } aria-label="Move condition down"><span className="dashicons dashicons-arrow-down-alt2" /></button>
				</Tooltip>
			) }
			<Tooltip content="Duplicate condition">
				<button type="button" className="fc-icon-btn" onClick={ onDuplicate } aria-label="Duplicate condition"><span className="dashicons dashicons-admin-page" /></button>
			</Tooltip>
			<Tooltip content="Remove condition">
				<button type="button" className="fc-icon-btn" onClick={ onRemove } aria-label="Remove condition"><span className="dashicons dashicons-trash" /></button>
			</Tooltip>
		</div>
	);
}
