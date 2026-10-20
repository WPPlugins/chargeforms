import { defineFieldModule } from '../../shared/fieldModule';

function ProductPreview( { field } ) {
	return (
		<div className="fc-preview-payment-item">
			<span>{ field.label }</span>
			<strong>${ Number( field.price ?? 0 ).toFixed( 2 ) }</strong>
		</div>
	);
}

export default defineFieldModule( {
	type: 'product',
	meta: { label: 'Product', icon: 'cart', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( { price: 0 } ),
	previewRenderer: ProductPreview,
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
	frontendRenderer: 'class-shortcode.php render_field_row() case "product"/"price" (shared) — contributes via data-fc-commerce-amount, summed by assets/js/frontend.js computeCommerce()',
} );
