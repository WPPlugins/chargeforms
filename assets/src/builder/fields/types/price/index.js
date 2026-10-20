import { defineFieldModule } from '../../shared/fieldModule';

/** A single fixed-price commerce line, distinct from Product only in framing (no separate description) — same rendering path server-side (see class-shortcode.php's shared product/price case) since the two are structurally identical, avoiding duplicated logic for a purely semantic distinction. */
function PricePreview( { field } ) {
	return (
		<div className="fc-preview-payment-item">
			<span>{ field.label }</span>
			<strong>${ Number( field.price ?? 0 ).toFixed( 2 ) }</strong>
		</div>
	);
}

export default defineFieldModule( {
	type: 'price',
	meta: { label: 'Price', icon: 'money-alt', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( { price: 0 } ),
	previewRenderer: PricePreview,
	settingsRenderer: {
		general: [
			{
				key: 'price',
				render: ( field, set ) => (
					<label className="fc-settings-row" key="price">
						<span>Price ($)</span>
						<input type="number" min="0" step="0.01" value={ field.price ?? 0 } onChange={ ( e ) => set( 'price', Math.max( 0, parseFloat( e.target.value ) || 0 ) ) } />
					</label>
				),
			},
		],
	},
	frontendRenderer: 'class-shortcode.php render_field_row() case "product"/"price" (shared)',
} );
