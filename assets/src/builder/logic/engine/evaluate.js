/**
 * The pure evaluation engine — zero dependency on React, @wordpress/
 * element, or core/store (see milestone doc §4.3 "engine independence
 * from the UI"). Takes plain data in, returns plain data out. This is
 * what makes the approved reuse list (Forms, AI, Automations,
 * Calculations, Payments, future plugins) possible without any of them
 * needing to know about each other — they all just call evaluateRules().
 */
import { getOperator } from '../operators/registry.js';
import { getActionType } from '../actions/registry.js';
import { getFromSource } from './context.js';
import { baseFieldState } from '../actions/builtins.js';
import { buildEvaluationOrder } from './graph.js';
import { emit } from './events.js';

const MAX_RUNTIME_LOGIC_DEPTH = 12;
const MAX_RUNTIME_LOGIC_NODES = 500;

/** Evaluates one LogicNode (condition or group) against a context. Recursive, pure, no side effects. */
export function evaluateLogicNode( node, context ) {
	const guard = { visited: 0 };
	return evaluateLogicNodeLimited( node, context, 1, guard );
}

function evaluateLogicNodeLimited( node, context, depth, guard ) {
	if ( ! node ) {
		return true;
	}
	guard.visited++;
	if ( depth > MAX_RUNTIME_LOGIC_DEPTH || guard.visited > MAX_RUNTIME_LOGIC_NODES ) {
		return false;
	}
	if ( 'condition' === node.type ) {
		const operator = getOperator( node.operator );
		if ( ! operator ) {
			return false; // an unknown operator (e.g. from a future schema version, or a disabled plugin's operator) never silently matches.
		}
		const left = getFromSource( node.source, node.ref, context );
		return !! operator.evaluate( left, node.value );
	}

	// 'group'
	const results = ( node.children || [] ).map( ( child ) => evaluateLogicNodeLimited( child, context, depth + 1, guard ) );
	const combined = 'OR' === node.combinator
		? results.some( Boolean )
		: results.every( Boolean ); // AND, and also the empty-children case (vacuously true), matching standard boolean-algebra convention.

	return node.not ? ! combined : combined;
}

/**
 * Same evaluation as evaluateLogicNode(), but returns a full trace tree
 * mirroring the node structure — each condition annotated with the value
 * it actually read and its pass/fail result, each group annotated with
 * its combinator/not and combined result. This is the one function both
 * the Rule Builder's Live Preview panel and the Rule Debugger (§4 below,
 * milestone doc) are built on — a single source of "why did this rule
 * pass or fail," not two different explanations for two different UI
 * surfaces.
 */
export function traceLogicNode( node, context ) {
	const guard = { visited: 0 };
	return traceLogicNodeLimited( node, context, 1, guard );
}

function traceLogicNodeLimited( node, context, depth, guard ) {
	if ( ! node ) {
		return { type: 'group', combinator: 'AND', not: false, result: true, children: [] };
	}
	guard.visited++;
	if ( depth > MAX_RUNTIME_LOGIC_DEPTH || guard.visited > MAX_RUNTIME_LOGIC_NODES ) {
		return { type: 'condition', source: '', ref: 'runtime_limit', operator: '', expectedValue: null, resolvedValue: null, result: false, unknownOperator: true };
	}

	if ( 'condition' === node.type ) {
		const operator = getOperator( node.operator );
		const left = operator ? getFromSource( node.source, node.ref, context ) : undefined;
		const result = operator ? !! operator.evaluate( left, node.value ) : false;
		return {
			type: 'condition',
			source: node.source,
			ref: node.ref,
			operator: node.operator,
			expectedValue: node.value,
			resolvedValue: left,
			result,
			unknownOperator: ! operator,
		};
	}

	const childTraces = ( node.children || [] ).map( ( child ) => traceLogicNodeLimited( child, context, depth + 1, guard ) );
	const childResults = childTraces.map( ( t ) => t.result );
	const combined = 'OR' === node.combinator ? childResults.some( Boolean ) : childResults.every( Boolean );
	const result = node.not ? ! combined : combined;

	return { type: 'group', combinator: node.combinator, not: !! node.not, result, children: childTraces };
}

/** Evaluates one rule's trigger; does not apply its actions (see evaluateRules for the full pass). */
export function evaluateRuleTrigger( rule, context ) {
	return evaluateLogicNode( rule.trigger, context );
}

/** Human-readable one-line reason for a trace node's result — "Age > 18 = FALSE" — powers the Rule Debugger's plain-language explanation. Walks to the first failing (AND) or the whole set of failing (OR) leaf condition(s) so the reason names an actual condition, not just "the group failed." */
export function explainTrace( trace ) {
	if ( 'condition' === trace.type ) {
		const operatorLabel = getOperator( trace.operator )?.label || trace.operator;
		return `${ trace.ref } ${ operatorLabel } ${ JSON.stringify( trace.expectedValue ) } = ${ trace.result ? 'TRUE' : 'FALSE' } (actual: ${ JSON.stringify( trace.resolvedValue ) })`;
	}
	if ( trace.result ) {
		return 'Group matched';
	}
	// Find the first child that caused this AND-group (or every child, for OR) to fail, and explain that instead of just "the group failed."
	const culprits = 'OR' === trace.combinator
		? trace.children
		: trace.children.filter( ( c ) => ! c.result );
	if ( 0 === culprits.length ) {
		return trace.not ? 'Negated group matched (NOT of a true group)' : 'Group did not match';
	}
	return culprits.map( explainTrace ).join( ' AND ' );
}

/**
 * Runs every rule in dependency order (graph.js) and folds each matching
 * rule's actions into one field-state overlay. Declarative by default —
 * every rule whose trigger matches applies its actions, in dependency
 * order then `priority` (descending) then definition order for rules with
 * no dependency relationship — this is NOT "first match wins" (that
 * semantic is reserved for inherently-exclusive Phase B action types like
 * skipToPage, per the research doc's Typeform/Zapier findings and §3.3's
 * "declarative by default, ordered where it must be" principle).
 *
 * A detected cycle removes the affected rules from evaluation entirely
 * (fail-safe: never fail open) and emits `cycle:detected` — see milestone
 * doc §5.1 point 1. This is a runtime backstop; the primary defense is the
 * save-time hard block Phase C's simulation feature adds.
 */
export function evaluateRules( rules, fields, context, options = {} ) {
	const withTrace = !! options.trace;
	const startedAt = withTrace && 'undefined' !== typeof performance ? performance.now() : null;

	const activeRules = ( rules || [] ).filter( ( r ) => 'field' === r.scope && false !== r.enabled ); // Phase A scope only (Phase B adds 'form'-scope handling here, additively); `enabled` defaults to true when unset.
	const { order, cycle } = buildEvaluationOrder( activeRules );

	if ( cycle.length > 0 ) {
		emit( 'cycle:detected', { ruleIds: cycle } );
	}

	const byId = new Map( activeRules.map( ( r ) => [ r.id, r ] ) );
	const evaluated = [];
	let state = baseFieldState( fields, activeRules );

	// Rules in a cycle are excluded (fail-safe); the rest run in topological order, then by priority (desc) among rules the graph left equally ordered.
	const runnable = order
		.filter( ( id ) => ! cycle.includes( id ) )
		.map( ( id ) => byId.get( id ) )
		.sort( ( a, b ) => ( b.priority || 0 ) - ( a.priority || 0 ) );

	for ( const rule of runnable ) {
		const ruleStartedAt = withTrace && 'undefined' !== typeof performance ? performance.now() : null;
		const trace = withTrace ? traceLogicNode( rule.trigger, context ) : null;
		const matched = withTrace ? trace.result : evaluateRuleTrigger( rule, context );

		const actionsApplied = [];
		if ( matched ) {
			for ( const action of rule.actions || [] ) {
				const actionType = getActionType( action.type );
				if ( ! actionType ) {
					continue; // unknown action type (future schema version, disabled plugin) — skip, don't crash the whole pass.
				}
				state = actionType.apply( state, action, context );
				if ( withTrace ) {
					actionsApplied.push( { type: action.type, target: action.target, label: actionType.label } );
				}
				if ( action.target ) {
					emit( 'field:visibilityChanged', { fieldId: action.target, actionType: action.type, state: state[ action.target ] } );
				}
			}
		}

		const evaluatedEntry = {
			ruleId: rule.id,
			ruleName: rule.name || '',
			matched,
			...( withTrace ? { trace, actionsApplied, durationMs: performance.now() - ruleStartedAt } : {} ),
		};
		evaluated.push( evaluatedEntry );
		emit( 'rule:evaluated', { rule, matched, context, trace: withTrace ? trace : null } );
	}

	const result = { fieldState: state, evaluated, cycle };
	if ( withTrace ) {
		result.order = order;
		result.durationMs = performance.now() - startedAt;
	}
	return result;
}
