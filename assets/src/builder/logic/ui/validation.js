import { getOperator } from '../operators/registry.js';
import { getDataSource } from '../dataSources/registry.js';

/**
 * Live validation for the Rule Builder — walks the tree and reports real
 * problems (an unfilled condition, an unknown operator, an empty group)
 * as the user edits, rather than only surfacing them as a silent
 * always-false evaluation later. Per milestone brief requirement #3
 * ("Live validation").
 */
export function validateLogicNode( node, errors = [] ) {
	if ( ! node ) {
		return errors;
	}
	if ( 'condition' === node.type ) {
		if ( 'field' === node.source && ! node.ref ) {
			errors.push( { nodeId: node.id, message: 'Select a field for this condition.' } );
		}
		if ( 'field' !== node.source && ! node.ref ) {
			errors.push( { nodeId: node.id, message: 'Enter a parameter name for this condition.' } );
		}
		if ( ! getOperator( node.operator ) ) {
			errors.push( { nodeId: node.id, message: `Unknown operator "${ node.operator }".` } );
		}
		if ( ! getDataSource( node.source ) ) {
			errors.push( { nodeId: node.id, message: `Unknown data source "${ node.source }".` } );
		}
		return errors;
	}
	if ( 0 === ( node.children || [] ).length ) {
		errors.push( { nodeId: node.id, message: 'This group has no conditions — add one or remove the group.' } );
	}
	for ( const child of node.children || [] ) {
		validateLogicNode( child, errors );
	}
	return errors;
}

/** Rule-level validation, including the action list (a rule with a trigger but no actions does nothing). */
export function validateRule( rule ) {
	const errors = validateLogicNode( rule.trigger );
	if ( 0 === ( rule.actions || [] ).length ) {
		errors.push( { nodeId: rule.id, message: 'This rule has no actions — it will never do anything when it matches.' } );
	}
	for ( const action of rule.actions || [] ) {
		if ( action.target && ! action.type ) {
			errors.push( { nodeId: rule.id, message: 'One action is missing a type.' } );
		}
		if ( ! action.target ) {
			errors.push( { nodeId: rule.id, message: 'One action is missing a target field.' } );
		}
	}
	return errors;
}
