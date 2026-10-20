import { defineFieldModule } from '../../shared/fieldModule';

function QuantityPreview( { field } ) {
	return (
		<div>
			<input type="number" disabled value={ field.default ?? field.min ?? 1 } min={ field.min ?? 1 } max={ field.max ?? 99 } />
			{ !! field.unitPrice && <span className="fc-preview-note">× ${ Number( field.unitPrice ).toFixed( 2 ) } each</span> }
		</div>
	);
}

export default defineFieldModule( {
	type: 'quantity',
	meta: { label: 'Quantity', icon: 'plus-alt2', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( { min: 1, max: 99, step: 1, default: 1, unitPrice: 0 } ),
	previewRenderer: QuantityPreview,
	settingsRenderer: {
		general: [
			{
				key: 'unitPrice',
				render: ( field, set ) => (
					<label className="fc-settings-row" key="unitPrice">
						<span>Unit Price ($)</span>
						<input type="number" min="0" step="0.01" value={ field.unitPrice ?? 0 } onChange={ ( e ) => set( 'unitPrice', Math.max( 0, parseFloat( e.target.value ) || 0 ) ) } />
						<p className="fc-settings-hint">If set, quantity × unit price is added to the form's running total.</p>
					</label>
				),
			},
			{
				key: 'minmax',
				render: ( field, set ) => (
					<div className="fc-settings-row" key="minmax">
						<span>Min / Max</span>
						<div style={ { display: 'flex', gap: '6px' } }>
							<input type="number" value={ field.min ?? 1 } onChange={ ( e ) => set( 'min', parseInt( e.target.value, 10 ) || 1 ) } />
							<input type="number" value={ field.max ?? 99 } onChange={ ( e ) => set( 'max', parseInt( e.target.value, 10 ) || 1 ) } />
						</div>
					</div>
				),
			},
		],
	},
	frontendRenderer: 'class-shortcode.php render_field() case "quantity" — real <input type="number"> contributing qty×unitPrice via data-fc-commerce-qty',
} );
