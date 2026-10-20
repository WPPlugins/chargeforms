import { COUNTRIES, FIELD_TYPES } from '../../fields';
import { getFieldModule } from '../../fields/shared/fieldModule';
import { lucideIconForType } from '../../fields/lucideIcons';
import Icon from '../../shared/icon/Icon';
import { sanitizeFieldHtml } from '../../shared/sanitizeHtml';
import { useBuilderStore } from '../../core/store/useBuilderStore';
import { flattenFields } from '../../core/tree';

/**
 * Disabled, non-interactive preview of a field as it'll render on the
 * front end. Milestone 5 field types register their own `Preview`
 * component via `defineFieldModule()` (fields/shared/fieldModule.js) and
 * are rendered through that instead of adding another `case` below — the
 * switch below is the legacy path, kept as-is for the ~48 field types
 * that predate the module system (moved verbatim from the old Canvas.js).
 */
export default function FieldPreview( { field } ) {
	// Always called — never after the early `module` return below — so this
	// obeys the Rules of Hooks regardless of which field type renders.
	const { form } = useBuilderStore();

	const module = getFieldModule( field.type );
	if ( module ) {
		const Preview = module.builderRenderer;
		return <Preview field={ field } />;
	}

	/**
	 * Payment Item / Custom Amount only add a line item to the total —
	 * they never collect a card themselves. A form with one of these but
	 * no Payment Method field anywhere shows a price and silently charges
	 * nobody (mirrored server-side in class-shortcode.php's
	 * payment_wiring_notice(), which is what actually blocks a real
	 * visitor from being confused; this is the same warning surfaced while
	 * still building, before the form is ever published).
	 */
	const isPricedFieldType = 'payment_item' === field.type || 'custom_amount' === field.type;
	const hasPaymentMethodField = isPricedFieldType
		? flattenFields( form.fields ).some( ( f ) => 'payment_method' === f.type )
		: true;

	switch ( field.type ) {
		case 'textarea':
		case 'post_content':
		case 'post_excerpt':
			return <textarea disabled placeholder={ field.label } />;
		case 'select':
			return (
				<select disabled>
					{ ( field.options || [] ).map( ( option, i ) => <option key={ i }>{ option }</option> ) }
				</select>
			);
		case 'radio':
			return (
				<div className="fc-preview-choices">
					{ ( field.options || [] ).map( ( option, i ) => (
						<label key={ i } className="fc-preview-inline"><input type="radio" disabled /> { option }</label>
					) ) }
				</div>
			);
		case 'checkbox': {
			// The only field type NO_TOP_LABEL_TYPES (CanvasField.js) skips the
			// shared icon+bold-label header for, since its inline label already
			// says its own name — but that left it the one card with no field-
			// type icon anywhere and a lighter font-weight than every sibling
			// card's label, reading as a lesser/unfinished control next to them.
			// Same icon+weight treatment here instead of a second, bespoke look.
			return (
				<label className="fc-preview-inline fc-preview-standalone-checkbox">
					<input type="checkbox" disabled />
					<Icon name={ lucideIconForType( 'checkbox' ) } size={ 14 } />
					{ field.label }{ field.required && <span className="req">*</span> }
				</label>
			);
		}
		case 'terms':
		case 'gdpr':
		case 'consent':
			return (
				<label className="fc-preview-inline fc-preview-consent">
					<input type="checkbox" disabled />
					<span>{ field.content || 'Agreement text — add it in the settings panel.' }</span>
					{ field.required && <span className="req">*</span> }
				</label>
			);
		case 'html':
			return field.content
				? <div className="fc-preview-html" dangerouslySetInnerHTML={ { __html: sanitizeFieldHtml( field.content ) } } />
				: <div className="fc-preview-html fc-preview-empty">Custom HTML — add content in the settings panel.</div>;
		case 'hidden':
			return <div className="fc-preview-hidden">Hidden field — not shown to visitors</div>;
		case 'section_break':
			return (
				<div className="fc-preview-section">
					<h3>{ field.label || 'Section Title' }</h3>
					{ field.description && <p>{ field.description }</p> }
				</div>
			);
		case 'page_break':
			return <div className="fc-preview-pagebreak">Page Break — next step: “{ field.label || 'Untitled Step' }”</div>;
		case 'payment_item':
			return (
				<div className="fc-preview-payment-item-wrap">
					<div className="fc-preview-payment-item">
						<span>{ field.label }</span>
						<strong>${ Number( field.amount ?? 0 ).toFixed( 2 ) }</strong>
					</div>
					{ ! hasPaymentMethodField && (
						<p className="fc-preview-note fc-preview-note-warning">
							<span className="dashicons dashicons-warning" aria-hidden="true" />
							Add a Payment Method field to this form — otherwise this price is shown but nothing charges the visitor.
						</p>
					) }
				</div>
			);
		case 'custom_amount':
			return (
				<div className="fc-preview-payment-item-wrap">
					<input type="number" disabled placeholder={ `Min $${ Number( field.minAmount ?? 0 ).toFixed( 2 ) }` } />
					{ ! hasPaymentMethodField && (
						<p className="fc-preview-note fc-preview-note-warning">
							<span className="dashicons dashicons-warning" aria-hidden="true" />
							Add a Payment Method field to this form — otherwise this amount is collected but nothing charges the visitor.
						</p>
					) }
				</div>
			);
		case 'payment_summary':
			return <div className="fc-preview-payment-summary">Total: <strong>$0.00</strong> <span className="fc-preview-note">(live total shown to visitors)</span></div>;
		case 'payment_method':
			return <div className="fc-preview-payment-method"><span className="dashicons dashicons-money-alt" aria-hidden="true" /> Card details collected here (Stripe)</div>;
		case 'recaptcha':
			return <div className="fc-preview-captcha"><span className="dashicons dashicons-shield" aria-hidden="true" /> reCAPTCHA widget shown here</div>;
		case 'hcaptcha':
			return <div className="fc-preview-captcha"><span className="dashicons dashicons-shield" aria-hidden="true" /> hCaptcha widget shown here</div>;
		case 'turnstile':
			return <div className="fc-preview-captcha"><span className="dashicons dashicons-shield" aria-hidden="true" /> Cloudflare Turnstile widget shown here</div>;
		case 'range_slider':
			return (
				<div className="fc-preview-range">
					<input type="range" disabled min={ field.min ?? 0 } max={ field.max ?? 100 } step={ field.step ?? 1 } />
					<div className="fc-preview-range-bounds"><span>{ field.min ?? 0 }</span><span>{ field.max ?? 100 }</span></div>
				</div>
			);
		case 'ratings':
			return (
				<div className="fc-preview-stars">
					{ Array.from( { length: field.maxStars ?? 5 } ).map( ( _, i ) => <span key={ i }>☆</span> ) }
				</div>
			);
		case 'nps':
			return (
				<div className="fc-preview-nps">
					<div className="fc-preview-nps-scale">
						{ Array.from( { length: 11 } ).map( ( _, i ) => <span key={ i }>{ i }</span> ) }
					</div>
					<div className="fc-preview-nps-labels"><span>{ field.lowLabel }</span><span>{ field.highLabel }</span></div>
				</div>
			);
		case 'multiple_choice':
			return (
				<div className="fc-preview-choices">
					{ ( field.options || [] ).map( ( option, i ) => (
						<label key={ i } className="fc-preview-inline"><input type="checkbox" disabled /> { option }</label>
					) ) }
				</div>
			);
		case 'country':
			return (
				<select disabled>
					{ COUNTRIES.slice( 0, 3 ).map( ( c ) => <option key={ c }>{ c }</option> ) }
					<option>…</option>
				</select>
			);
		case 'image_upload':
			return (
				<div className="fc-preview-upload">
					<span className="dashicons dashicons-format-image" aria-hidden="true" />
					<span className="fc-preview-upload-text">
						<strong>Drag an image here or click to upload</strong>
						<span>{ field.allowedExtensions || 'jpg,jpeg,png,gif,webp' }</span>
					</span>
				</div>
			);
		case 'file':
			return (
				<div className="fc-preview-upload">
					<span className="dashicons dashicons-upload" aria-hidden="true" />
					<span className="fc-preview-upload-text">
						<strong>Drag a file here or click to upload</strong>
						<span>{ field.allowedExtensions || 'any file type' }</span>
					</span>
				</div>
			);
		case 'mask_input':
			return <input type="text" disabled placeholder={ field.mask || '(999) 999-9999' } />;
		case 'color_picker':
			return (
				<div className="fc-preview-color">
					<input type="color" disabled value={ field.default || '#6c4ef5' } />
					<span>{ field.default || '#6c4ef5' }</span>
				</div>
			);
		case 'signature':
			return (
				<div className="fc-preview-signature">
					<div className="fc-preview-signature-pad">
						<span className="fc-preview-signature-clear">Clear</span>
						Sign here
					</div>
				</div>
			);
		case 'address':
			return (
				<div className="fc-preview-address">
					<input type="text" disabled placeholder="Street Address" />
					<div className="fc-preview-address-row">
						<input type="text" disabled placeholder="City" />
						<input type="text" disabled placeholder="State" />
					</div>
					<div className="fc-preview-address-row">
						<input type="text" disabled placeholder="ZIP" />
						<input type="text" disabled placeholder="Country" />
					</div>
				</div>
			);
		case 'social_links': {
			// Rebuilt from six fixed platforms to a plain, unlimited
			// add/remove list of URLs (see class-shortcode.php's
			// render_social_links_field()) — this preview just shows the
			// starting `minRows` blank rows plus the real Add button's
			// label, same static "what it'll look like" convention every
			// other field preview here uses (never actually interactive).
			const rowCount = Math.max( 1, Number( field.minRows ?? 1 ) );
			return (
				<div className="fc-preview-social-links">
					{ Array.from( { length: rowCount } ).map( ( _, i ) => (
						<input key={ i } type="url" disabled placeholder="https://…" />
					) ) }
					<span className="fc-preview-note">+ { field.addButtonLabel || 'Add Another Link' }</span>
				</div>
			);
		}
		case 'email':
			return <input type="email" disabled placeholder="you@example.com" />;
		case 'url':
			return <input type="url" disabled placeholder="https://" />;
		case 'phone':
			return <input type="tel" disabled placeholder="(555) 555-5555" />;
		case 'date':
			return <input type="date" disabled />;
		case 'time':
			return <input type="time" disabled />;
		case 'number':
			return <input type="number" disabled placeholder="0" />;
		default:
			return <input type="text" disabled placeholder={ 'Your ' + field.label } />;
	}
}
