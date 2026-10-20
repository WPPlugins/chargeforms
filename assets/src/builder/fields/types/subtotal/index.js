import { defineFieldModule } from '../../shared/fieldModule';

function SubtotalPreview( { field } ) {
	return <div className="fc-preview-payment-summary">{ field.label || 'Subtotal' }: <strong>$0.00</strong></div>;
}

export default defineFieldModule( {
	type: 'subtotal',
	meta: { label: 'Subtotal', icon: 'calculator', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( {} ),
	previewRenderer: SubtotalPreview,
	settingsRenderer: {},
	frontendRenderer: 'class-shortcode.php render_field_row() case "subtotal" — sum of Product/Price/Quantity lines, computed live by assets/js/frontend.js',
} );
