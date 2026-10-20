import { defineFieldModule } from '../../shared/fieldModule';

function DiscountPreview( { field } ) {
	const suffix = 'percent' === field.discountType ? '%' : '$';
	return (
		<div className="fc-preview-payment-summary">
			{ field.label || 'Discount' } (-{ suffix }{ field.discountValue ?? 0 }) <strong>-$0.00</strong>
		</div>
	);
}

export default defineFieldModule( {
	type: 'discount',
	meta: { label: 'Discount', icon: 'tag', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( { discountType: 'fixed', discountValue: 0 } ),
	previewRenderer: DiscountPreview,
	settingsRenderer: {
		general: [
			{
				key: 'discountType',
				render: ( field, set ) => (
					<div className="fc-settings-row" key="discountType">
						<span>Discount Type</span>
						<div className="fc-btn-group" role="group" aria-label="Discount Type">
							<button type="button" className={ ( field.discountType || 'fixed' ) === 'fixed' ? 'is-active' : '' } onClick={ () => set( 'discountType', 'fixed' ) }>Fixed $</button>
							<button type="button" className={ field.discountType === 'percent' ? 'is-active' : '' } onClick={ () => set( 'discountType', 'percent' ) }>Percent %</button>
						</div>
					</div>
				),
			},
			{
				key: 'discountValue',
				render: ( field, set ) => (
					<label className="fc-settings-row" key="discountValue">
						<span>Discount Value</span>
						<input type="number" min="0" step="0.01" value={ field.discountValue ?? 0 } onChange={ ( e ) => set( 'discountValue', Math.max( 0, parseFloat( e.target.value ) || 0 ) ) } />
					</label>
				),
			},
		],
	},
	frontendRenderer: 'class-shortcode.php render_field_row() case "discount" — subtracted from the running total by assets/js/frontend.js',
} );
