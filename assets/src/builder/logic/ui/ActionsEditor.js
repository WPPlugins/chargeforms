import { getAllActionTypes } from '../index.js';
import Tooltip from '../../shared/tooltip/Tooltip.js';

/** Editable list of a rule's actions — driven by the action-type registry, same "no duplicated model" principle as ConditionRow.js. */
export default function ActionsEditor( { actions, otherFields, onChange } ) {
	const actionTypes = getAllActionTypes();

	const updateAction = ( index, patch ) => onChange( actions.map( ( a, i ) => ( i === index ? { ...a, ...patch } : a ) ) );
	const removeAction = ( index ) => onChange( actions.filter( ( _, i ) => i !== index ) );
	const addAction = () => onChange( [ ...actions, { type: actionTypes[ 0 ]?.id || 'show', target: '' } ] );

	return (
		<div className="fc-logic-actions">
			<div className="fc-logic-group-label" style={ { marginBottom: 6 } }>Then:</div>
			{ actions.map( ( action, index ) => (
				<div className="fc-logic-action-row" key={ index }>
					<select aria-label="Action type" value={ action.type } onChange={ ( e ) => updateAction( index, { type: e.target.value } ) }>
						{ actionTypes.map( ( at ) => <option key={ at.id } value={ at.id }>{ at.label }</option> ) }
					</select>
					<select aria-label="Target field" value={ action.target || '' } onChange={ ( e ) => updateAction( index, { target: e.target.value } ) }>
						<option value="">Select a field…</option>
						{ otherFields.map( ( f ) => <option key={ f.id } value={ f.id }>{ f.label }</option> ) }
					</select>
					<Tooltip content="Remove action">
						<button type="button" className="fc-icon-btn" onClick={ () => removeAction( index ) } aria-label="Remove action"><span className="dashicons dashicons-trash" /></button>
					</Tooltip>
				</div>
			) ) }
			<button type="button" className="fc-attr-add" onClick={ addAction }>+ Add Action</button>
		</div>
	);
}
