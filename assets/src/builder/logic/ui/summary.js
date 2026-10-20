import { getOperator } from '../operators/registry.js';

const NO_VALUE_OPERATORS = [ 'is_empty', 'is_not_empty', 'is_true', 'is_false' ];

function describeCondition( condition, otherFields ) {
	const label = 'field' === condition.source
		? ( otherFields.find( ( f ) => f.id === condition.ref )?.label || '(a field)' )
		: `${ condition.source }:${ condition.ref || '?' }`;
	const opLabel = getOperator( condition.operator )?.label || condition.operator;
	if ( NO_VALUE_OPERATORS.includes( condition.operator ) ) {
		return `${ label } ${ opLabel }`;
	}
	return `${ label } ${ opLabel } "${ Array.isArray( condition.value ) ? condition.value.join( ', ' ) : ( condition.value ?? '' ) }"`;
}

/** A plain-English description of a (possibly deeply nested) LogicNode tree — "(A is X AND B is Y) OR NOT(C is empty)" — the "Rule summary" requirement. Recursive, so nesting at any depth is described correctly, not just the first two levels the old ConditionalLogicEditor's summary handled. */
export function describeLogicNode( node, otherFields ) {
	if ( ! node || ( 'group' === node.type && 0 === ( node.children || [] ).length ) ) {
		return '(always)';
	}
	if ( 'condition' === node.type ) {
		return describeCondition( node, otherFields );
	}
	const parts = node.children.map( ( child ) => describeLogicNode( child, otherFields ) );
	const joined = parts.join( 'OR' === node.combinator ? ' OR ' : ' AND ' );
	const wrapped = parts.length > 1 ? `(${ joined })` : joined;
	return node.not ? `NOT ${ wrapped }` : wrapped;
}

export function describeRule( rule, otherFields ) {
	const actionsText = ( rule.actions || [] )
		.map( ( a ) => {
			const target = otherFields.find( ( f ) => f.id === a.target )?.label || a.target || '(a field)';
			return `${ a.type } ${ target }`;
		} )
		.join( ', ' );
	return `When ${ describeLogicNode( rule.trigger, otherFields ) }: ${ actionsText || '(no actions)' }`;
}
