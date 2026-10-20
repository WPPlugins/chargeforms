import { genId } from '../core/ids';
import { getFieldType } from './registry';
import { getFieldModule } from './shared/fieldModule';
import { CHOICE_TYPES } from './classifications';

/**
 * The single choke point where a field instance is constructed from a
 * registered field type — every "add a field" path (palette click, palette
 * drag, quick-add popover, canvas layout actions like Add Row/Add Column,
 * and later an AI assistant, see ARCHITECTURE.md §14) goes through this
 * function, so none of them can produce a differently-shaped field than
 * the others.
 *
 * `id` defaults to a fresh random one but can be supplied explicitly —
 * needed when a reducer case has to build a new node deterministically
 * from an action payload that already carries the id (e.g. Split Column;
 * see builderReducer.js's SPLIT_COLUMN case and the purity note in
 * core/store/actions.js).
 */
export function createField( type, id = genId() ) {
	const meta = getFieldType( type ) || getFieldType( 'text' );
	const field = {
		id,
		type: meta.type,
		label: meta.label,
		required: false,
		options: CHOICE_TYPES.includes( meta.type ) ? [ 'Option 1', 'Option 2' ] : undefined,
	};

	// Milestone 5 field-module path — a registered module owns its own
	// defaults instead of adding another `if ( meta.type === '...' )`
	// branch below. Conditional-logic defaulting still applies universally
	// (see the NO_CONDITIONAL_TYPES check at the bottom of this function),
	// so this returns through the same tail rather than an early return.
	const module = getFieldModule( meta.type );
	if ( module ) {
		Object.assign( field, module.defaults ? module.defaults() : {} );
	} else if ( meta.type === 'section_break' || meta.type === 'page_break' ) {
		field.description = '';
	}
	if ( meta.type === 'hidden' ) {
		field.default = '';
	}
	if ( meta.type === 'html' ) {
		field.content = '<p>Custom HTML content…</p>';
	}
	if ( meta.type === 'file' ) {
		field.allowedExtensions = 'jpg,jpeg,png,pdf,doc,docx';
		field.maxSizeMb = 5;
	}
	if ( meta.type === 'image_upload' ) {
		field.allowedExtensions = 'jpg,jpeg,png,gif,webp';
		field.maxSizeMb = 5;
	}
	if ( meta.type === 'featured_image' ) {
		field.allowedExtensions = 'jpg,jpeg,png,gif,webp';
		field.maxSizeMb = 5;
	}
	if ( meta.type === 'terms' ) {
		field.content = 'I agree to the <a href="/terms">Terms &amp; Conditions</a>.';
		field.required = true;
	}
	if ( meta.type === 'gdpr' ) {
		field.content = 'I consent to having this website store my submitted information so they can respond to my inquiry.';
		field.required = true;
	}
	if ( meta.type === 'consent' ) {
		// Unlike Terms/GDPR (always-required, fixed legal-style copy), Consent
		// is a general-purpose opt-in checkbox the site owner can reword for
		// anything — a newsletter signup, a marketing opt-in, etc. — and
		// isn't forced to always be required.
		field.content = 'I agree to receive communications about this request.';
	}
	if ( meta.type === 'payment_item' ) {
		field.amount = 10;
	}
	if ( meta.type === 'custom_amount' ) {
		field.minAmount = 1;
	}
	if ( meta.type === 'range_slider' ) {
		field.min = 0;
		field.max = 100;
		field.step = 1;
	}
	if ( meta.type === 'ratings' ) {
		field.maxStars = 5;
	}
	if ( meta.type === 'nps' ) {
		field.lowLabel = 'Not likely';
		field.highLabel = 'Very likely';
	}
	if ( meta.type === 'mask_input' ) {
		field.mask = '(999) 999-9999';
	}
	if ( meta.type === 'color_picker' ) {
		field.default = '#6c4ef5';
	}
	if ( meta.type === 'address' ) {
		field.subFields = [ 'street', 'city', 'state', 'zip', 'country' ];
	}
	if ( meta.type === 'chained_select' ) {
		field.chains = [
			{ label: 'Country', options: [ { value: 'us', label: 'United States' }, { value: 'ca', label: 'Canada' } ] },
			{ label: 'Region', options: [ { value: 'ny', label: 'New York', parent: 'us' }, { value: 'on', label: 'Ontario', parent: 'ca' } ] },
			{ label: 'City', options: [ { value: 'nyc', label: 'New York City', parent: 'ny' }, { value: 'toronto', label: 'Toronto', parent: 'on' } ] },
		];
	}
	if ( meta.type === 'quiz_score' ) {
		field.quizRules = [];
		field.quizResults = [ { min: 0, label: 'Thanks for completing the quiz.' } ];
	}
	if ( meta.type === 'ranking' ) {
		field.options = [ 'Option 1', 'Option 2', 'Option 3' ];
	}
	if ( meta.type === 'social_links' ) {
		// Rebuilt from six fixed platforms (Facebook/Twitter/Instagram/
		// LinkedIn/YouTube/TikTok) to a plain, unlimited add/remove list of
		// URLs — a visitor whose platform wasn't one of those six had
		// nowhere to put it. Same minRows/maxRows/addButtonLabel shape as
		// repeat_container just above, since the frontend render
		// (class-shortcode.php's render_social_links_field()) is built on
		// that exact same repeater markup/JS.
		field.minRows = 1;
		field.maxRows = 10;
		field.addButtonLabel = 'Add Another Link';
	}
	if ( 'section' === meta.type || 'row' === meta.type || 'container' === meta.type || 'repeat_container' === meta.type || 'tabs' === meta.type || 'accordion' === meta.type ) {
		field.children = [];
	}
	if ( 'column' === meta.type ) {
		field.children = [];
		field.width = '50';
		// Reserved for a later responsive-preview milestone — a column can
		// already record per-breakpoint overrides today (null = "use the
		// desktop `width`"), so that milestone extends the settings panel
		// and the front-end renderer, not the data model. See
		// ARCHITECTURE.md §20's container note for the same pattern applied
		// to nesting.
		field.responsive = { tablet: null, mobile: '100' };
	}
	if ( 'tab_pane' === meta.type || 'accordion_panel' === meta.type ) {
		field.children = [];
		field.label = 'tab_pane' === meta.type ? 'Tab' : 'Panel';
	}
	if ( 'repeat_container' === meta.type ) {
		field.minRows = 1;
		field.maxRows = 10;
		field.addButtonLabel = 'Add Another';
	}
	// No default `logicRule` is created here — a field simply has no
	// conditional logic until a user explicitly enables it (FieldSettings.js's
	// "Enable conditional logic" toggle creates an empty Rule at that
	// point). NO_CONDITIONAL_TYPES.includes() is still checked via
	// `hasConditional` in the settings panel — this function doesn't need
	// to pre-branch on it, since "no logicRule" is already the correct
	// default for every field type, conditional-capable or not.

	return field;
}

/** Duplicates an existing field instance with a new identity — used by Canvas's per-row Duplicate action and Ctrl+D. */
export function cloneField( field ) {
	return { ...field, id: genId() };
}

/** One column at the given width preset — the unit `createRowWithColumns()` composes and "Add Column"/"Split Column" build one at a time. */
export function createColumn( width = '50' ) {
	const column = createField( 'column' );
	column.width = width;
	return column;
}

/**
 * A ready-to-drop-in Row pre-populated with N empty Columns at the given
 * widths — what "Add Row" actually inserts. Building the whole row+columns
 * subtree here (not as a multi-step sequence of dispatches) means it's a
 * single INSERT_FIELD action: one history checkpoint, one undo step, and
 * `core/tree.js`'s existing insertField() doesn't need to know anything
 * about rows/columns specifically — it just inserts a node that happens to
 * already have children.
 */
export function createRowWithColumns( widths = [ '50', '50' ] ) {
	const row = createField( 'row' );
	row.children = widths.map( ( width ) => createColumn( width ) );
	return row;
}
