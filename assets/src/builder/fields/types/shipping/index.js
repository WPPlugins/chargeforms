import { defineFieldModule } from '../../shared/fieldModule';
import ShippingOptionsEditor from './ShippingOptionsEditor';

function ShippingPreview( { field } ) {
	const options = field.shippingOptions?.length ? field.shippingOptions : [ { label: 'Standard', cost: 0 } ];
	return (
		<div className="fc-preview-choices">
			{ options.map( ( opt, i ) => (
				<label key={ i } className="fc-preview-inline">
					<input type="radio" disabled /> { opt.label } — ${ Number( opt.cost ?? 0 ).toFixed( 2 ) }
				</label>
			) ) }
		</div>
	);
}

export default defineFieldModule( {
	type: 'shipping',
	meta: { label: 'Shipping', icon: 'car', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( { shippingOptions: [ { label: 'Standard', cost: 0 }, { label: 'Express', cost: 15 } ] } ),
	previewRenderer: ShippingPreview,
	settingsRenderer: {
		general: [
			{ key: 'shippingOptions', render: ( field, set ) => <ShippingOptionsEditor key="shippingOptions" field={ field } set={ set } /> },
		],
	},
	frontendRenderer: 'class-shortcode.php render_field() case "shipping" — selected option cost contributes via data-fc-commerce-shipping',
} );
