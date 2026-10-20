import { defineFieldModule } from '../../shared/fieldModule';

/** The Milestone 5 successor to the pre-existing `payment_summary` type — same "live total shown to visitors" idea, now actually computed (see assets/js/frontend.js's computeCommerce()) instead of a hardcoded $0.00. `payment_summary` is left registered and untouched for forms that already use it; new forms should reach for Total instead. */
function TotalPreview( { field } ) {
	return <div className="fc-preview-payment-summary">{ field.label || 'Total' }: <strong>$0.00</strong> <span className="fc-preview-note">(live total shown to visitors)</span></div>;
}

export default defineFieldModule( {
	type: 'total',
	meta: { label: 'Total', icon: 'money-alt', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( {} ),
	previewRenderer: TotalPreview,
	settingsRenderer: {},
	frontendRenderer: 'class-shortcode.php render_field_row() case "total" — subtotal + tax + shipping - discount, computed live by assets/js/frontend.js',
} );
