import { defineFieldModule } from '../../shared/fieldModule';

function TaxPreview( { field } ) {
	return (
		<div className="fc-preview-payment-summary">
			{ field.label || 'Tax' } ({ field.rate ?? 0 }%) <strong>$0.00</strong>
			<span className="fc-preview-note">(computed from the running subtotal)</span>
		</div>
	);
}

export default defineFieldModule( {
	type: 'tax',
	meta: { label: 'Tax', icon: 'admin-page', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( { rate: 0 } ),
	previewRenderer: TaxPreview,
	settingsRenderer: {
		general: [
			{
				key: 'rate',
				render: ( field, set ) => (
					<label className="fc-settings-row" key="rate">
						<span>Tax Rate (%)</span>
						<input type="number" min="0" step="0.01" value={ field.rate ?? 0 } onChange={ ( e ) => set( 'rate', Math.max( 0, parseFloat( e.target.value ) || 0 ) ) } />
					</label>
				),
			},
		],
	},
	frontendRenderer: 'class-shortcode.php render_field_row() case "tax" — subtotal * rate/100, computed live by assets/js/frontend.js',
} );
