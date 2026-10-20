import { defineFieldModule } from '../../shared/fieldModule';

const OPERATORS = [ '+', '-', '*', '/' ];

/** A real, if simple, two-operand calculation — computed live client-side (assets/js/frontend.js's computeCommerce()) from two other fields' current values, unlike Formula's deliberately-unevaluated arbitrary expression. */
function MathFieldPreview( { field } ) {
	return (
		<div className="fc-preview-payment-summary">
			{ field.label || 'Math Field' }: <code>{ field.fieldA || '—' } { field.operator || '+' } { field.fieldB || '—' }</code> = <strong>0</strong>
		</div>
	);
}

export default defineFieldModule( {
	type: 'math_field',
	meta: { label: 'Math Field', icon: 'calculator', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( { fieldA: '', fieldB: '', operator: '+' } ),
	previewRenderer: MathFieldPreview,
	settingsRenderer: {
		general: [
			{
				key: 'operands',
				render: ( field, set, { otherFields } ) => (
					<div className="fc-settings-row" key="operands">
						<span>Calculation</span>
						<div style={ { display: 'flex', gap: '6px', alignItems: 'center' } }>
							<select value={ field.fieldA || '' } onChange={ ( e ) => set( 'fieldA', e.target.value ) }>
								<option value="">Field A…</option>
								{ otherFields.map( ( f ) => <option key={ f.id } value={ f.id }>{ f.label || f.id }</option> ) }
							</select>
							<select value={ field.operator || '+' } onChange={ ( e ) => set( 'operator', e.target.value ) }>
								{ OPERATORS.map( ( op ) => <option key={ op } value={ op }>{ op }</option> ) }
							</select>
							<select value={ field.fieldB || '' } onChange={ ( e ) => set( 'fieldB', e.target.value ) }>
								<option value="">Field B…</option>
								{ otherFields.map( ( f ) => <option key={ f.id } value={ f.id }>{ f.label || f.id }</option> ) }
							</select>
						</div>
						<p className="fc-settings-hint">Recomputed live as the visitor fills in Field A/B — the result is submitted as this field's own value.</p>
					</div>
				),
			},
		],
	},
	frontendRenderer: 'class-shortcode.php render_field_row() case "math_field" — real live computation via assets/js/frontend.js computeCommerce()',
} );
