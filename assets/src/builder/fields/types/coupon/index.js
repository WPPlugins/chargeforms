import { defineFieldModule } from '../../shared/fieldModule';

/** Captures a code, honestly nothing more — real discount validation/pricing is Payments/Automation territory (out of scope for the field engine milestone), see the front-end note this field renders alongside its input. */
function CouponPreview( { field } ) {
	return (
		<div>
			<input type="text" disabled placeholder={ field.placeholder || 'Enter coupon code' } />
			<p className="fc-preview-note">Applied at checkout — not validated here yet.</p>
		</div>
	);
}

export default defineFieldModule( {
	type: 'coupon',
	meta: { label: 'Coupon', icon: 'tag', group: 'payment' },
	schemaVersion: 1,
	defaults: () => ( { placeholder: 'Enter coupon code' } ),
	previewRenderer: CouponPreview,
	settingsRenderer: {},
	frontendRenderer: 'class-shortcode.php render_field() case "coupon"',
} );
