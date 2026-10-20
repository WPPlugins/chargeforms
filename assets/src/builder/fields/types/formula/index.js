import { defineFieldModule } from '../../shared/fieldModule';

/**
 * Stores an arithmetic expression referencing other fields by id (e.g.
 * "{f_qty1} * {f_price1}"). The browser previews the result and the
 * submission handler recomputes it server-side with the same safe rules.
 */
function FormulaPreview( { field } ) {
	return (
		<div className="fc-preview-payment-summary">
			{ field.label || 'Formula' }: <code>{ field.expression || '—' }</code>
			<span className="fc-preview-note">(calculated on submit)</span>
		</div>
	);
}

export default defineFieldModule( {
	type: 'formula',
	meta: { label: 'Formula', icon: 'editor-code', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( { expression: '' } ),
	previewRenderer: FormulaPreview,
	settingsRenderer: {
		general: [
			{
				key: 'expression',
				render: ( field, set, { otherFields } ) => (
					<label className="fc-settings-row" key="expression">
						<span>Expression</span>
						<input type="text" value={ field.expression || '' } onChange={ ( e ) => set( 'expression', e.target.value ) } placeholder="{field_id} * 2" />
						<p className="fc-settings-hint">
							Reference other fields as { '{field_id}' }. Available: { otherFields.map( ( f ) => f.id ).join( ', ' ) || 'none yet' }.
							Use numbers, +, -, *, /, parentheses, and references such as {field_id}.
						</p>
					</label>
				),
			},
		],
	},
	frontendRenderer: 'class-shortcode.php render_field_row() case "formula" — renders the raw expression string, no evaluation',
} );
