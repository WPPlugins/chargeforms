import { useMemo, useState } from '@wordpress/element';
import { evaluateRules, createContext, explainTrace, collectReadFieldRefs } from '../index.js';

/**
 * Live Preview — milestone brief requirement #4: "While editing a rule,
 * display: current evaluation result, which condition failed, which
 * conditions passed, which action will execute." Doubles as the first
 * cut of the Rule Debugger the user specifically asked for (a flow like
 * "Field Changed -> Rule PASSED -> Action -> Reason") — same trace data
 * powers both; this panel is the debugger, just scoped to the one rule
 * currently being edited instead of a whole form's rule set (see
 * RuleInspector.js for the multi-rule, whole-form view).
 */
export default function LivePreview( { rule, allFields, otherFields } ) {
	const referencedFieldIds = useMemo( () => Array.from( collectReadFieldRefs( rule.trigger ) ), [ rule.trigger ] );
	const [ sampleValues, setSampleValues ] = useState( {} );

	const result = useMemo( () => {
		const context = createContext( { fieldValues: sampleValues } );
		return evaluateRules( [ rule ], allFields, context, { trace: true } );
	}, [ rule, sampleValues, allFields ] );

	const entry = result.evaluated[ 0 ];

	const renderTrace = ( trace, depth = 0 ) => (
		<div className="fc-logic-trace-node" style={ { marginLeft: depth * 14 } } key={ depth + ( trace.ref || trace.combinator || '' ) }>
			<span className={ `fc-logic-trace-badge ${ trace.result ? 'is-pass' : 'is-fail' }` }>{ trace.result ? 'PASS' : 'FAIL' }</span>
			<span className="fc-logic-trace-label">
				{ 'condition' === trace.type
					? `${ otherFields.find( ( f ) => f.id === trace.ref )?.label || trace.ref } ${ trace.operator } ${ JSON.stringify( trace.expectedValue ) } (actual: ${ JSON.stringify( trace.resolvedValue ) })`
					: `${ trace.not ? 'NOT ' : '' }${ trace.combinator } group`
				}
			</span>
			{ trace.children && trace.children.map( ( child ) => renderTrace( child, depth + 1 ) ) }
		</div>
	);

	return (
		<div className="fc-logic-live-preview">
			<div className="fc-panel-kicker">Live Preview</div>

			{ 0 === referencedFieldIds.length ? (
				<p className="fc-logic-empty">Add a condition referencing a field to test it with sample values.</p>
			) : (
				<>
					<div className="fc-logic-sample-inputs">
						{ referencedFieldIds.map( ( fieldId ) => {
							const field = allFields.find( ( f ) => f.id === fieldId );
							return (
								<label className="fc-logic-sample-input" key={ fieldId }>
									<span>{ field?.label || fieldId }</span>
									<input
										type="text"
										aria-label={ `Test value for ${ field?.label || fieldId }` }
										value={ sampleValues[ fieldId ] || '' }
										onChange={ ( e ) => setSampleValues( { ...sampleValues, [ fieldId ]: e.target.value } ) }
										placeholder="Test value…"
									/>
								</label>
							);
						} ) }
					</div>

					<div className={ `fc-logic-result-banner ${ entry.matched ? 'is-pass' : 'is-fail' }` } aria-live="polite">
						Rule { entry.matched ? 'PASSED' : 'FAILED' } — { entry.matched ? 'the action below will execute' : explainTrace( entry.trace ) }
						{ entry.matched && entry.actionsApplied.length > 0 && (
							<span className="fc-logic-result-actions"> ({ entry.actionsApplied.map( ( a ) => `${ a.label } ${ otherFields.find( ( f ) => f.id === a.target )?.label || a.target }` ).join( ', ' ) })</span>
						) }
					</div>

					<div className="fc-logic-trace-tree">{ renderTrace( entry.trace ) }</div>

					<p className="fc-logic-duration">Evaluated in { entry.durationMs.toFixed( 3 ) }ms</p>
				</>
			) }
		</div>
	);
}
