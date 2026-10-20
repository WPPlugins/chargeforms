import { useMemo } from '@wordpress/element';
import { buildEvaluationOrder, collectReadFieldRefs } from '../index.js';

/**
 * Rule Inspector — milestone brief requirement #5: every rule exposes
 * Rule ID, Schema Version, Evaluation Order, Dependencies, Referenced
 * Fields, Potential Circular References, Performance Metrics. Needs the
 * WHOLE form's rule set (not just the one being edited) since evaluation
 * order and circular-dependency detection are properties of the graph,
 * not any single rule in isolation.
 */
export default function RuleInspector( { rule, allRules, allFields, lastDurationMs } ) {
	const graph = useMemo( () => buildEvaluationOrder( allRules ), [ allRules ] );
	const referencedFieldIds = useMemo( () => Array.from( collectReadFieldRefs( rule.trigger ) ), [ rule.trigger ] );
	const orderIndex = graph.order.indexOf( rule.id );
	const inCycle = graph.cycle.includes( rule.id );

	const dependsOnRules = allRules.filter( ( r ) => {
		if ( r.id === rule.id ) {
			return false;
		}
		const writes = ( r.actions || [] ).map( ( a ) => a.target );
		return referencedFieldIds.some( ( id ) => writes.includes( id ) );
	} );

	return (
		<div className="fc-logic-inspector">
			<div className="fc-panel-kicker">Rule Inspector</div>
			<dl className="fc-meta-list">
				<dt>Rule ID</dt>
				<dd className="fc-meta-wrap">{ rule.id }</dd>

				<dt>Schema Version</dt>
				<dd>{ rule.schemaVersion }</dd>

				<dt>Evaluation Order</dt>
				<dd>{ inCycle ? 'Excluded (circular dependency)' : ( -1 === orderIndex ? '—' : `${ orderIndex + 1 } of ${ graph.order.length }` ) }</dd>

				<dt>Referenced Fields</dt>
				<dd>
					{ 0 === referencedFieldIds.length ? '(none)' : referencedFieldIds.map( ( id ) => allFields.find( ( f ) => f.id === id )?.label || id ).join( ', ' ) }
				</dd>

				<dt>Depends On Rules</dt>
				<dd>
					{ 0 === dependsOnRules.length ? '(none — this rule only depends on visitor input, not other rules)' : dependsOnRules.map( ( r ) => r.name || r.id ).join( ', ' ) }
				</dd>

				<dt>Potential Circular References</dt>
				<dd className={ inCycle ? 'fc-logic-cycle-warning' : '' }>
					{ inCycle
						? `This rule is part of a circular dependency (${ graph.cycle.length } rules affected) and will be EXCLUDED from evaluation until the cycle is broken.`
						: 'None detected.' }
				</dd>

				{ 'number' === typeof lastDurationMs && (
					<>
						<dt>Performance</dt>
						<dd>{ lastDurationMs.toFixed( 3 ) }ms last evaluation</dd>
					</>
				) }
			</dl>
		</div>
	);
}
