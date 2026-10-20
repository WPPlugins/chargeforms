import { useState, useMemo, useEffect, Fragment } from '@wordpress/element';
import { NO_CONDITIONAL_TYPES, NO_REQUIRED_TYPES, NO_LABEL_TYPES, TEXT_LIKE_TYPES, TEXTAREA_LIKE_TYPES, TEXT_VALUE_TYPES, CONTENT_TYPES, CONTAINER_TYPES, COLUMN_WIDTH_PRESETS, COLUMN_DEVICE_LABELS, COLUMN_WIDTH_KEYS } from '../../fields';
import { getFieldModule } from '../../fields/shared/fieldModule';
import { useBuilderStore } from '../../core/store/useBuilderStore';
import { selectActiveField } from '../../core/store/selectors';
import { updateField as updateFieldAction } from '../../core/store/actions';
import { flattenFields } from '../../core/tree';
import CustomAttributesEditor from './CustomAttributesEditor';
import RuleBuilder from '../../logic/ui/RuleBuilder.js';
import { emptyRule } from '../../logic/schema.js';
import { genRuleId } from '../../logic/ids.js';
import { extractFieldRules } from '../../logic/extractRules.js';
import Icon from '../../shared/icon/Icon';

const CONTENT_LABELS = {
	html: 'HTML Content',
	terms: 'Agreement Text',
	gdpr: 'Agreement Text',
	consent: 'Agreement Text',
};

const UPLOAD_TYPES = [ 'file', 'image_upload', 'featured_image' ];

/** True when this column has no width stored for `device`, so it falls back to the next-wider device (desktop never inherits). */
function isColumnWidthInherited( field, device ) {
	if ( 'desktop' === device ) {
		return false;
	}
	return ! field[ COLUMN_WIDTH_KEYS[ device ] ];
}

/** The width stored for `device`, or '' when it inherits; desktop falls back to '50' so a brand-new column highlights a preset. */
function columnWidthForDevice( field, device ) {
	const key = COLUMN_WIDTH_KEYS[ device ] || 'width';
	return field[ key ] || ( 'desktop' === device ? '50' : '' );
}

/**
 * the reference product parity: shared Global/Custom error-message reveal, used by
 * every validation rule that has both a site-wide Global default (a
 * ChargeFormsConfig.<globalKey> value localized from Settings::get(), see
 * Menu::enqueue_builder_assets()) and a per-field Custom override stored as
 * `field[rule+'MessageMode']` / `field[rule+'Message']` — the exact shape
 * SubmissionHandler::format_message() (PHP) reads back on submit. One
 * component instead of four near-identical copies (Required, Email,
 * Numeric, Url) so the fallback/disabled/placeholder behavior can't drift
 * between rules.
 */
function FormatMessageReveal( { field, set, rule, globalKey, defaultText, label } ) {
	const modeKey = rule + 'MessageMode';
	const valueKey = rule + 'Message';
	const isCustom = 'custom' === field[ modeKey ];
	return (
		<div className="fc-settings-row fc-settings-required-message">
			<label className="fc-settings-row-inline fc-settings-row-inline-switch">
				<input
					type="checkbox"
					checked={ isCustom }
					onChange={ ( e ) => set( modeKey, e.target.checked ? 'custom' : 'global' ) }
				/>
				<span>{ label }</span>
			</label>
			<input
				type="text"
				disabled={ ! isCustom }
				value={ isCustom ? ( field[ valueKey ] || '' ) : ( window.ChargeFormsConfig?.[ globalKey ] || defaultText ) }
				onChange={ ( e ) => set( valueKey, e.target.value ) }
				placeholder="Shown when this field fails this rule"
			/>
		</div>
	);
}

/**
 * Collapsible section. the reference product's real equivalent (`FieldOptionsSettings.vue`)
 * is a true single-open accordion — one `optionFieldsSection` string on the
 * parent, clicking a header opens it AND closes whichever section was open
 * before (its General/Advanced/Layout sections aren't independently
 * toggle-able). ChargeForms previously gave each section its own local
 * `useState`, so several could stay open simultaneously — a genuine
 * interaction-behavior difference (not just visual), fixed by lifting the
 * open/closed state up to `FieldSettings` (`openSection` below) and having
 * every `SettingsSection` read/write that single shared value instead of
 * owning its own. `icon` is a Dashicon name shown next to the title: the
 * palette, toolbar, and canvas all lead with an icon before a label, and
 * this panel's section headers were the one place in the builder that
 * didn't — plain uppercase text only, breaking the "icon-forward" visual
 * language used everywhere else a user looks while building a form.
 */
/**
 * Per-section identity color for the icon — same pattern as Global
 * Settings' nav (a colored icon/dot per group, not a flat gray one),
 * applied here to this panel's own section icons. Kept as a lookup by
 * section `id` rather than a prop every call site has to pass, since
 * the id set is fixed and small.
 */
const SECTION_ICON_COLORS = {
	general: '#6c4ef5',
	appearance: '#d97706',
	validation: '#0f9d70',
	conditional: '#2a78d6',
	advanced: '#6366f1',
	a11y: '#0891b2',
	developer: '#64748b',
};

function SettingsSection( { id, title, icon, openSection, onToggle, children } ) {
	const open = openSection === id;
	return (
		<div className={ `fc-settings-section${ open ? ' is-open' : '' }` }>
			<button type="button" className="fc-settings-section-toggle" aria-expanded={ open } onClick={ () => onToggle( open ? null : id ) }>
				{ icon && <Icon name={ icon } size={ 14 } className="fc-settings-section-icon" style={ { color: SECTION_ICON_COLORS[ id ] } } /> }
				<span className="fc-settings-section-title">{ title }</span>
				<Icon name="chevron-right" size={ 13 } className={ `fc-settings-caret${ open ? ' is-open' : '' }` } />
			</button>
			{ open && <div className="fc-settings-section-body">{ children }</div> }
		</div>
	);
}

/**
 * Reads the currently-selected field straight from the store (was passed
 * in as `field`/`updateField`/`allFields` props before — see
 * ARCHITECTURE.md §2). Every setting's `set()` call dispatches a
 * `UPDATE_FIELD` action tagged `debounced` per-field (see
 * core/store/actions.js), so typing a burst of characters into Label
 * collapses into one undo step instead of one per keystroke.
 */
export default function FieldSettings() {
	const { form, selection, ui, dispatch } = useBuilderStore();
	const field = selectActiveField( form, selection.activeId );

	// Single-open accordion, matching the reference product's real FieldOptionsSettings.vue
	// (one `optionFieldsSection` string, not one open flag per section).
	// Resets to General whenever the selected field changes — the reference product's own
	// `optionFieldsSection` starts at `'generalEditOptions'` and this panel
	// re-mounting per field (App.js renders it only while a field is
	// selected) achieves the same "always opens on General for a newly
	// selected field" behavior; doing it explicitly here means it holds
	// even without a full remount.
	const [ openSection, setOpenSection ] = useState( 'general' );
	useEffect( () => {
		setOpenSection( 'general' );
	}, [ field?.id ] );

	// This branch is nearly unreachable in normal use — App.js only renders
	// FieldSettings at all once `selection.activeId` is truthy, and only
	// hits this when that id points at a field that's since been removed
	// (e.g. an Undo mid-selection). Kept structurally identical to App.js's
	// own "nothing selected" empty state (same fc-panel-kicker/h3/p shape)
	// rather than the differently-shaped icon+single-line version this used
	// to render — same class name, two different DOM shapes was a real
	// drift bug (see DESIGN_SYSTEM.md Slice 13), not an intentional variant.
	if ( ! field ) {
		return (
			<div className="fc-settings fc-settings-empty">
				<div className="fc-panel-kicker">Properties</div>
				<h3>No field selected</h3>
				<p>Select a field on the canvas to edit its labels, placeholder, validation, layout, and conditional logic here.</p>
			</div>
		);
	}

	const set = ( key, value ) => dispatch( updateFieldAction( field.id, { [ key ]: value } ) );
	const module = getFieldModule( field.type );

	// Flattened once per form.fields reference (roadmap issue #23 — this
	// panel used to call flattenFields() on the whole tree up to 3 times
	// in a single render: here, and twice more further down for the Rule
	// Builder's allFields/allRules props) and reused below, rather than
	// re-walking the whole field tree three times for what's structurally
	// the same underlying list each time.
	const flatFields = useMemo( () => flattenFields( form.fields ), [ form.fields ] );

	// Milestone 2: a field can live inside a section/row/column, not just
	// at the top level — a leaf field's conditional logic needs to
	// reference other LEAF fields anywhere in the form, not just siblings at
	// its own nesting depth. Layout markers and container nodes themselves
	// are never meaningful things to condition on.
	const otherFields = flatFields.filter(
		( f ) => f.id !== field.id && ! CONTAINER_TYPES.includes( f.type ) && ! [ 'section_break', 'page_break', 'html' ].includes( f.type )
	);

	// Which advanced-tier settings this field type actually has — mirrors
	// mature form builders' pattern of only showing the Advanced section
	// when there's something in it, rather than an always-present empty shell.
	const hasLabel = ! NO_LABEL_TYPES.includes( field.type );
	const hasPlaceholder = TEXT_LIKE_TYPES.includes( field.type ) || TEXTAREA_LIKE_TYPES.includes( field.type );
	const hasFileSettings = UPLOAD_TYPES.includes( field.type );
	const hasMaskSettings = 'mask_input' === field.type;
	const hasDefaultValue = 'hidden' === field.type || TEXT_VALUE_TYPES.includes( field.type );
	const hasAffixes = TEXT_LIKE_TYPES.includes( field.type );
	const hasMaxLength = TEXT_VALUE_TYPES.includes( field.type );
	const hasUniqueValidation = TEXT_VALUE_TYPES.includes( field.type );
	const hasConditional = ! NO_CONDITIONAL_TYPES.includes( field.type );
	const hasColumnWidth = 'column' === field.type;
	// Conditional Logic used to be the last thing inside this catch-all,
	// under Container Class/Element Class/Help Message — a major feature
	// with its own dedicated rule-builder UI, buried at the bottom of a
	// grab-bag of rarely-touched CSS-class overrides. It's promoted to its
	// own top-level section now (right after Validation, where every
	// competitor builder surfaces it), so it no longer counts toward
	// whether THIS section has anything to show.
	const hasAdvanced = hasFileSettings || hasDefaultValue || hasAffixes || hasMaxLength || hasUniqueValidation || hasLabel;

	return (
		<div className="fc-settings">
			<h4>Field Settings</h4>

			{ /* Locked/Hidden — builder-level capabilities (Milestone 5), always
			     visible rather than tucked inside a collapsible section, same as
			     how mature builders surface rarely-changed-but-consequential
			     toggles. Distinct from the field-TYPE-level `locked: true` in
			     fields/builtins.js (which means "not yet buildable, shown as
			     Soon") — this is a per-INSTANCE flag on a real field. */ }
			<div className="fc-settings-capabilities">
				<label className="fc-settings-row-inline">
					<input type="checkbox" checked={ !! field.isLocked } onChange={ ( e ) => set( 'isLocked', e.target.checked ) } />
					<span>Locked <em>(can't be moved or deleted)</em></span>
				</label>
				<label className="fc-settings-row-inline">
					<input type="checkbox" checked={ !! field.isHidden } onChange={ ( e ) => set( 'isHidden', e.target.checked ) } />
					<span>Hidden <em>(kept in the form, not shown to visitors)</em></span>
				</label>
			</div>

			<SettingsSection id="general" title="General" icon="sliders-horizontal" openSection={ openSection } onToggle={ setOpenSection }>
				{ ! [ 'html', 'rich_text', 'row', 'column', 'container' ].includes( field.type ) && (
					<label className="fc-settings-row">
						<span>{ field.type === 'page_break' ? 'Step Title' : field.type === 'section' ? 'Section Title' : 'Label' }</span>
						<input type="text" value={ field.label } onChange={ ( e ) => set( 'label', e.target.value ) } />
					</label>
				) }

				{ hasColumnWidth && (
					<div className="fc-settings-row">
						<span>
							Column Width
							<em className="fc-settings-device-hint"> &mdash; { COLUMN_DEVICE_LABELS[ ui.device ] || COLUMN_DEVICE_LABELS.desktop }</em>
						</span>
						<div className="fc-btn-group fc-btn-group-wrap" role="group" aria-label={ `Column Width (${ COLUMN_DEVICE_LABELS[ ui.device ] || COLUMN_DEVICE_LABELS.desktop })` }>
							{ COLUMN_WIDTH_PRESETS.map( ( preset ) => (
								<button
									type="button"
									key={ preset }
									className={ ! isColumnWidthInherited( field, ui.device ) && columnWidthForDevice( field, ui.device ) === preset ? 'is-active' : '' }
									onClick={ () => set( COLUMN_WIDTH_KEYS[ ui.device ] || 'width', preset ) }
								>
									{ preset }%
								</button>
							) ) }
							{ 'desktop' !== ui.device && (
								<button
									type="button"
									className={ isColumnWidthInherited( field, ui.device ) ? 'is-active' : '' }
									title="Use the next-wider device's width"
									onClick={ () => set( COLUMN_WIDTH_KEYS[ ui.device ], '' ) }
								>
									Inherit
								</button>
							) }
						</div>
						<p className="fc-settings-help">
							{ 'desktop' === ui.device
								? 'Width on laptops and desktops. Switch the preview to Tablet or Mobile to override it for that screen size.'
								: `Overrides the width on ${ ( COLUMN_DEVICE_LABELS[ ui.device ] || '' ).toLowerCase() }. Pick Inherit to reuse the desktop width.` }
						</p>
					</div>
				) }

				{ CONTENT_TYPES.includes( field.type ) && (
					<label className="fc-settings-row">
						<span>{ CONTENT_LABELS[ field.type ] || 'Content' }</span>
						<textarea value={ field.content || '' } onChange={ ( e ) => set( 'content', e.target.value ) } rows={ 6 } />
					</label>
				) }

				{ /* Order below matches the reference product's real General-settings sequence
				     (the plugin's internal reference-screenshot archive/builder-create-a-form--06.webp,
				     confirmed against the live Email field): Element Label,
				     Placement, Admin Label, Placeholder, Required — not
				     ChargeForms' previous Label/Placeholder/Admin-Label/
				     Placement order. */ }
				{ /* the reference product's real control (the plugin's internal reference-screenshot archive/builder-create-a-form--06.webp)
				     is 6 plain-text segments: Default/Top/Right/Bottom/Left/Hide
				     Label, no icons. ChargeForms only reproduces the 4 options that
				     actually do something on the live form — `top`/`left`/`right`
				     have real CSS (assets/css/frontend.css
				     `.chargeforms-field-label-{left,right,top}`); `bottom` and
				     `hide` have NO corresponding frontend CSS anywhere in the
				     codebase. Adding those two as pickable options with no real
				     effect would be exactly the fake-UI the brief forbids — flagged
				     as a genuine, separate implementation gap instead (see the
				     audit doc), not silently faked here. "Global" is kept as its
				     own label (not renamed to the reference product's "Default") since it names a
				     real, different ChargeForms concept — inheriting a form-wide
				     default — worth preserving rather than erasing to match
				     the reference product's wording exactly. */ }
				{ hasLabel && (
					<div className="fc-settings-row">
						<span>Label Placement</span>
						<div className="fc-btn-group fc-btn-group-plain" role="group" aria-label="Label Placement">
							{ [
								{ value: 'default', label: 'Global' },
								{ value: 'top', label: 'Top' },
								{ value: 'left', label: 'Left' },
								{ value: 'right', label: 'Right' },
							].map( ( opt ) => (
								<button
									type="button"
									key={ opt.value }
									className={ ( field.labelPlacement || 'default' ) === opt.value ? 'is-active' : '' }
									onClick={ () => set( 'labelPlacement', opt.value ) }
								>
									{ opt.label }
								</button>
							) ) }
						</div>
					</div>
				) }

				{ hasLabel && (
					<label className="fc-settings-row">
						<span>Admin Field Label</span>
						<input
							type="text"
							value={ field.adminLabel || '' }
							onChange={ ( e ) => set( 'adminLabel', e.target.value ) }
							placeholder={ field.label }
						/>
					</label>
				) }

				{ hasPlaceholder && (
					<label className="fc-settings-row">
						<span>Placeholder</span>
						<input type="text" value={ field.placeholder || '' } onChange={ ( e ) => set( 'placeholder', e.target.value ) } />
					</label>
				) }

				{ ! NO_REQUIRED_TYPES.includes( field.type ) && (
					<>
						<label className="fc-settings-row fc-settings-row-inline">
							<input type="checkbox" checked={ !! field.required } onChange={ ( e ) => set( 'required', e.target.checked ) } />
							<span>Required</span>
						</label>
						{ field.required && (
							<FormatMessageReveal field={ field } set={ set } rule="required" globalKey="globalRequiredMessage" defaultText="This field is required" label="Custom error message" />
						) }
					</>
				) }

				{ ! CONTAINER_TYPES.includes( field.type ) && (
					<>
						<label className="fc-settings-row fc-settings-row-inline">
							<input type="checkbox" checked={ !! field.readOnly } onChange={ ( e ) => set( 'readOnly', e.target.checked ) } />
							<span>Read Only</span>
						</label>
						<label className="fc-settings-row fc-settings-row-inline">
							<input type="checkbox" checked={ !! field.disabled } onChange={ ( e ) => set( 'disabled', e.target.checked ) } />
							<span>Disabled</span>
						</label>
					</>
				) }

				{ ( field.type === 'section_break' || field.type === 'page_break' ) && (
					<label className="fc-settings-row">
						<span>Description</span>
						<textarea value={ field.description || '' } onChange={ ( e ) => set( 'description', e.target.value ) } />
					</label>
				) }

				{ Array.isArray( field.options ) && (
					<>
						<label className="fc-settings-row">
							<span>Options (one per line)</span>
							<textarea
								value={ field.options.join( '\n' ) }
								onChange={ ( e ) => set( 'options', e.target.value.split( '\n' ) ) }
							/>
						</label>
						{ 'categories' === field.type && <small className="fc-settings-hint">Leave this blank to populate the list from your site’s WordPress categories automatically.</small> }
						{ 'categories' === field.type && <label className="fc-settings-row"><span>Taxonomy slug</span><input type="text" value={ field.taxonomy || 'category' } placeholder="category" onChange={ ( e ) => set( 'taxonomy', e.target.value.toLowerCase().replace( /[^a-z0-9_-]/g, '' ) ) } /><small className="fc-settings-hint">Use a registered hierarchical taxonomy slug. The default is category.</small></label> }
					</>
				) }

				{ 'action_hook' === field.type && (
					<label className="fc-settings-row">
						<span>Hook Name</span>
						<input type="text" value={ field.hookName || '' } placeholder="e.g. sync_to_crm" onChange={ ( e ) => set( 'hookName', e.target.value.replace( /[^a-zA-Z0-9_-]/g, '' ) ) } />
						<small className="fc-settings-hint">Runs as chargeforms_action_{'{hook_name}'} after a valid submission.</small>
					</label>
				) }

				{ 'checkable_grid' === field.type && (
					<label className="fc-settings-row">
						<span>Grid Columns (one per line)</span>
						<textarea rows="3" value={ ( field.gridColumns || [ 'Yes', 'No' ] ).join( '\n' ) } onChange={ ( e ) => set( 'gridColumns', e.target.value.split( '\n' ).map( ( value ) => value.trim() ).filter( Boolean ) ) } />
					</label>
				) }

				{ 'chained_select' === field.type && (
					<label className="fc-settings-row">
						<span>Chained levels (JSON)</span>
						<textarea rows="8" value={ JSON.stringify( field.chains || [], null, 2 ) } onChange={ ( e ) => { try { const value = JSON.parse( e.target.value ); if ( Array.isArray( value ) ) set( 'chains', value ); } catch ( _error ) {} } } />
						<small className="fc-settings-hint">Each level needs a label and options. Child options use a parent value.</small>
					</label>
				) }

				{ 'quiz_score' === field.type && (
					<>
						<label className="fc-settings-row">
							<span>Scoring rules (JSON)</span>
							<textarea rows="7" value={ JSON.stringify( field.quizRules || [], null, 2 ) } onChange={ ( e ) => { try { const value = JSON.parse( e.target.value ); if ( Array.isArray( value ) ) set( 'quizRules', value ); } catch ( _error ) {} } } />
							<small className="fc-settings-hint">Each rule: field, answers (array), and points.</small>
						</label>
						<label className="fc-settings-row">
							<span>Result bands (JSON)</span>
							<textarea rows="5" value={ JSON.stringify( field.quizResults || [], null, 2 ) } onChange={ ( e ) => { try { const value = JSON.parse( e.target.value ); if ( Array.isArray( value ) ) set( 'quizResults', value ); } catch ( _error ) {} } } />
						</label>
					</>
				) }

				{ 'ranking' === field.type && (
					<label className="fc-settings-row">
						<span>Ranking options (one per line)</span>
						<textarea value={ ( field.options || [] ).join( '\n' ) } onChange={ ( e ) => set( 'options', e.target.value.split( '\n' ).map( ( value ) => value.trim() ).filter( Boolean ) ) } />
					</label>
				) }

				{ 'payment_item' === field.type && (
					<label className="fc-settings-row">
						<span>Amount ($)</span>
						<input
							type="number" min="0" step="0.01"
							value={ field.amount ?? 0 }
							onChange={ ( e ) => set( 'amount', Math.max( 0, parseFloat( e.target.value ) || 0 ) ) }
						/>
					</label>
				) }

				{ 'custom_amount' === field.type && (
					<label className="fc-settings-row">
						<span>Minimum Amount ($)</span>
						<input
							type="number" min="0" step="0.01"
							value={ field.minAmount ?? 0 }
							onChange={ ( e ) => set( 'minAmount', Math.max( 0, parseFloat( e.target.value ) || 0 ) ) }
						/>
					</label>
				) }

				{ /* Defaults to unset (treated as 'stripe' by Gateway_Manager server-side)
				     rather than writing 'stripe' explicitly here — every form saved before
				     PayPal existed has no `gateway` value at all and must keep behaving
				     exactly as it did before, so "unset" and "Stripe" have to mean the
				     same thing everywhere this field's config is read, not just here. */ }
				{ 'payment_method' === field.type && (
					<label className="fc-settings-row">
						<span>Gateway</span>
						<select value={ field.gateway || 'stripe' } onChange={ ( e ) => set( 'gateway', e.target.value ) }>
							<option value="stripe">Stripe</option>
							<option value="paypal">PayPal</option>
						</select>
						<p className="fc-settings-hint">Configure API keys under ChargeForms → Global Settings → Payment Methods.</p>
					</label>
				) }

				{ /* Recurring billing is Stripe-only today (Gateway_Manager::
				     supports_subscriptions() server-side — see that method's
				     doc comment for how a future PayPal-subscriptions gateway
				     would extend this without any change here). Defaults to
				     unset/'one_time', same backward-compat convention as
				     `gateway` above: every payment_method field saved before
				     this existed has no billingType at all and must keep
				     charging once, exactly as it always did. */ }
				{ 'payment_method' === field.type && 'stripe' === ( field.gateway || 'stripe' ) && (
					<>
						<label className="fc-settings-row">
							<span>Billing</span>
							<select value={ field.billingType || 'one_time' } onChange={ ( e ) => set( 'billingType', e.target.value ) }>
								<option value="one_time">One-time payment</option>
								<option value="recurring">Recurring subscription</option>
							</select>
						</label>

						{ 'recurring' === field.billingType && (
							<>
								<label className="fc-settings-row">
									<span>Bill Every</span>
									<select value={ field.billingInterval || 'month' } onChange={ ( e ) => set( 'billingInterval', e.target.value ) }>
										<option value="month">Month</option>
										<option value="year">Year</option>
									</select>
								</label>
								<label className="fc-settings-row">
									<span>Free Trial (days)</span>
									<input
										type="number" min="0" step="1"
										value={ field.trialDays ?? 0 }
										onChange={ ( e ) => set( 'trialDays', Math.max( 0, parseInt( e.target.value, 10 ) || 0 ) ) }
									/>
									<p className="fc-settings-hint">0 = no trial, charge immediately. A webhook must be configured (Global Settings → Payment Methods → Stripe) for renewals, failed payments, and cancellations to stay in sync.</p>
								</label>
							</>
						) }
					</>
				) }

				{ 'range_slider' === field.type && (
					<>
						<label className="fc-settings-row">
							<span>Minimum</span>
							<input type="number" value={ field.min ?? 0 } onChange={ ( e ) => set( 'min', parseFloat( e.target.value ) || 0 ) } />
						</label>
						<label className="fc-settings-row">
							<span>Maximum</span>
							<input type="number" value={ field.max ?? 100 } onChange={ ( e ) => set( 'max', parseFloat( e.target.value ) || 0 ) } />
						</label>
						<label className="fc-settings-row">
							<span>Step</span>
							<input type="number" min="0.01" step="0.01" value={ field.step ?? 1 } onChange={ ( e ) => set( 'step', parseFloat( e.target.value ) || 1 ) } />
						</label>
					</>
				) }

				{ 'ratings' === field.type && (
					<label className="fc-settings-row">
						<span>Number of Stars</span>
						<input
							type="number" min="2" max="10"
							value={ field.maxStars ?? 5 }
							onChange={ ( e ) => set( 'maxStars', Math.min( 10, Math.max( 2, parseInt( e.target.value, 10 ) || 5 ) ) ) }
						/>
					</label>
				) }

				{ 'nps' === field.type && (
					<>
						<label className="fc-settings-row">
							<span>Low-End Label</span>
							<input type="text" value={ field.lowLabel || '' } onChange={ ( e ) => set( 'lowLabel', e.target.value ) } />
						</label>
						<label className="fc-settings-row">
							<span>High-End Label</span>
							<input type="text" value={ field.highLabel || '' } onChange={ ( e ) => set( 'highLabel', e.target.value ) } />
						</label>
					</>
				) }

				{ 'color_picker' === field.type && (
					<label className="fc-settings-row">
						<span>Default Color</span>
						<div className="fc-color-input-row">
							<input type="color" value={ field.default || '#6c4ef5' } onChange={ ( e ) => set( 'default', e.target.value ) } />
							<input type="text" value={ field.default || '#6c4ef5' } onChange={ ( e ) => set( 'default', e.target.value ) } />
						</div>
					</label>
				) }

				{ hasMaskSettings && (
					<label className="fc-settings-row">
						<span>Mask Pattern</span>
						<input type="text" value={ field.mask || '' } onChange={ ( e ) => set( 'mask', e.target.value ) } placeholder="(999) 999-9999" />
						<p className="fc-settings-hint">9 = digit, a = letter, * = any character. Everything else is shown as a literal.</p>
					</label>
				) }

				{ module?.settingsRenderer?.general?.map( ( row ) => (
					<Fragment key={ row.key }>{ row.render( field, set, { otherFields } ) }</Fragment>
				) ) }
			</SettingsSection>

			<SettingsSection id="appearance" title="Appearance" icon="palette" openSection={ openSection } onToggle={ setOpenSection }>
				<label className="fc-settings-row">
					<span>Tooltip</span>
					<input type="text" value={ field.tooltip || '' } onChange={ ( e ) => set( 'tooltip', e.target.value ) } placeholder="Shown on hover, next to the label" />
				</label>
				{ module?.settingsRenderer?.appearance?.map( ( row ) => (
					<Fragment key={ row.key }>{ row.render( field, set, { otherFields } ) }</Fragment>
				) ) }
			</SettingsSection>

			{ /* Validation — Milestone 5 stores these rules on the field; nothing
			     here enforces them yet (client or server). Enforcement is
			     Milestone 7 (Validation Engine), tracked separately so this
			     section isn't mistaken for a finished validation system. */ }
			{ ( TEXT_VALUE_TYPES.includes( field.type ) || 'number' === field.type || module?.settingsRenderer?.validation ) && (
				<SettingsSection id="validation" title="Validation" icon="shield-check" openSection={ openSection } onToggle={ setOpenSection }>
					{ TEXT_VALUE_TYPES.includes( field.type ) && (
						<>
							<label className="fc-settings-row">
								<span>Min Length</span>
								<input type="number" min="0" value={ field.validation?.minLength ?? '' } onChange={ ( e ) => set( 'validation', { ...field.validation, minLength: e.target.value ? Math.max( 0, parseInt( e.target.value, 10 ) || 0 ) : undefined } ) } />
							</label>
							<label className="fc-settings-row">
								<span>Regex Pattern</span>
								<input type="text" value={ field.validation?.regex || '' } onChange={ ( e ) => set( 'validation', { ...field.validation, regex: e.target.value } ) } placeholder="e.g. ^[A-Z]{3}-\d{4}$" />
								<p className="fc-settings-hint">A JavaScript-compatible regular expression the value must fully match.</p>
							</label>
						</>
					) }
					{ 'number' === field.type && (
						<>
							<label className="fc-settings-row">
								<span>Min Value</span>
								<input type="number" value={ field.validation?.min ?? '' } onChange={ ( e ) => set( 'validation', { ...field.validation, min: e.target.value === '' ? undefined : parseFloat( e.target.value ) } ) } />
							</label>
							<label className="fc-settings-row">
								<span>Max Value</span>
								<input type="number" value={ field.validation?.max ?? '' } onChange={ ( e ) => set( 'validation', { ...field.validation, max: e.target.value === '' ? undefined : parseFloat( e.target.value ) } ) } />
							</label>
							<label className="fc-settings-row">
								<span>Digits</span>
								<input type="number" min="0" value={ field.validation?.digits ?? '' } onChange={ ( e ) => set( 'validation', { ...field.validation, digits: e.target.value ? Math.max( 0, parseInt( e.target.value, 10 ) || 0 ) : undefined } ) } placeholder="e.g. 4 for a PIN" />
								<p className="fc-settings-hint">Requires exactly this many digits — e.g. a 4-digit PIN or a 10-digit phone number entered as digits.</p>
							</label>
						</>
					) }
					{ 'email' === field.type && (
						<FormatMessageReveal field={ field } set={ set } rule="email" globalKey="globalEmailMessage" defaultText="This field must contain a valid email" label="Custom invalid-email message" />
					) }
					{ 'number' === field.type && (
						<FormatMessageReveal field={ field } set={ set } rule="numeric" globalKey="globalNumericMessage" defaultText="This field must contain numeric value" label="Custom invalid-number message" />
					) }
					{ 'url' === field.type && (
						<FormatMessageReveal field={ field } set={ set } rule="url" globalKey="globalUrlMessage" defaultText="This field must contain a valid url" label="Custom invalid-URL message" />
					) }
					<label className="fc-settings-row">
						<span>Custom Validation Message</span>
						<input type="text" value={ field.validation?.customMessage || '' } onChange={ ( e ) => set( 'validation', { ...field.validation, customMessage: e.target.value } ) } placeholder="Shown when the rules above aren't met" />
					</label>
					{ module?.settingsRenderer?.validation?.map( ( row ) => (
						<Fragment key={ row.key }>{ row.render( field, set, { otherFields } ) }</Fragment>
					) ) }
				</SettingsSection>
			) }

			{ hasConditional && (
				<SettingsSection id="conditional" title="Conditional Logic" icon="git-fork" openSection={ openSection } onToggle={ setOpenSection }>
					<label className="fc-settings-row fc-settings-row-inline">
						<input
							type="checkbox"
							checked={ !! field.logicRule }
							onChange={ ( e ) => {
								// field.logicRule is the ONLY conditional-logic shape a field
								// can have by the time it reaches the Builder — Rule_Migrator
								// (PHP) permanently converts the legacy field.conditional shape
								// at the data layer (Install::maybe_upgrade() / form import),
								// so there is nothing left to migrate here. Toggling on always
								// starts a fresh rule.
								set( 'logicRule', e.target.checked ? emptyRule( genRuleId() ) : undefined );
							} }
						/>
						<span>Enable conditional logic</span>
					</label>

					{ field.logicRule && (
						otherFields.length === 0 ? (
							<p className="fc-conditional-empty">Add another field first to reference it in a rule.</p>
						) : (
							<RuleBuilder
								field={ field }
								allFields={ flatFields.filter( ( f ) => ! CONTAINER_TYPES.includes( f.type ) && ! [ 'section_break', 'page_break', 'html' ].includes( f.type ) ) }
								allRules={ extractFieldRules( flatFields ) }
								onChange={ ( rule ) => set( 'logicRule', rule ) }
							/>
						)
					) }
				</SettingsSection>
			) }

			{ hasAdvanced && (
				<SettingsSection id="advanced" title="Advanced Options" icon="wand-2" openSection={ openSection } onToggle={ setOpenSection }>
					{ hasDefaultValue && (
						<label className="fc-settings-row">
							<span>Default Value</span>
							<input type="text" value={ field.default || '' } onChange={ ( e ) => set( 'default', e.target.value ) } />
							<p className="fc-settings-hint">Use {'{query.param_name}'} to pre-fill this field from a URL parameter, e.g. a link ending in ?name=Sam with a default of {'{query.name}'}.</p>
						</label>
					) }

					{ hasAffixes && (
						<>
							<label className="fc-settings-row">
								<span>Prefix Label</span>
								<input type="text" value={ field.prefixLabel || '' } onChange={ ( e ) => set( 'prefixLabel', e.target.value ) } />
							</label>
							<label className="fc-settings-row">
								<span>Suffix Label</span>
								<input type="text" value={ field.suffixLabel || '' } onChange={ ( e ) => set( 'suffixLabel', e.target.value ) } />
							</label>
						</>
					) }

					{ hasMaxLength && (
						<label className="fc-settings-row">
							<span>Max Text Length</span>
							<input
								type="number"
								min="0"
								value={ field.maxLength || '' }
								onChange={ ( e ) => set( 'maxLength', e.target.value ? Math.max( 0, parseInt( e.target.value, 10 ) || 0 ) : '' ) }
								placeholder="No limit"
							/>
						</label>
					) }

					{ hasUniqueValidation && (
						<label className="fc-settings-row fc-settings-row-inline">
							<input type="checkbox" checked={ !! field.validateUnique } onChange={ ( e ) => set( 'validateUnique', e.target.checked ) } />
							<span>Validate as Unique</span>
						</label>
					) }

					{ hasLabel && (
						<>
							<label className="fc-settings-row">
								<span>Help Message</span>
								<input type="text" value={ field.helpMessage || '' } onChange={ ( e ) => set( 'helpMessage', e.target.value ) } />
							</label>
							<label className="fc-settings-row">
								<span>Container Class</span>
								<input type="text" value={ field.containerClass || '' } onChange={ ( e ) => set( 'containerClass', e.target.value ) } />
							</label>
							<label className="fc-settings-row">
								<span>Element Class</span>
								<input type="text" value={ field.elementClass || '' } onChange={ ( e ) => set( 'elementClass', e.target.value ) } />
							</label>
						</>
					) }

					{ hasFileSettings && (
						<>
							<label className="fc-settings-row">
								<span>Allowed Extensions</span>
								<input
									type="text"
									value={ field.allowedExtensions || '' }
									onChange={ ( e ) => set( 'allowedExtensions', e.target.value ) }
									placeholder="jpg,jpeg,png,pdf,doc,docx"
								/>
							</label>
							<label className="fc-settings-row">
								<span>Max File Size (MB)</span>
								<input
									type="number"
									min="1"
									value={ field.maxSizeMb || 5 }
									onChange={ ( e ) => set( 'maxSizeMb', Math.max( 1, parseInt( e.target.value, 10 ) || 1 ) ) }
								/>
							</label>
						</>
					) }

					{ 'address' === field.type && (
						<>
							<label className="fc-settings-row">
								<span>Autocomplete</span>
								<select value={ field.autocompleteProvider || 'default' } onChange={ ( e ) => set( 'autocompleteProvider', e.target.value ) }>
									<option value="default">Use site default (Global Settings)</option>
									<option value="none">Off for this field</option>
									<option value="osm">OpenStreetMap</option>
									<option value="google">Google Maps</option>
								</select>
								<p className="fc-settings-hint">Type-ahead suggestions on the street address input that fill in city/state/zip/country automatically.</p>
							</label>
							{ 'none' !== ( field.autocompleteProvider || 'default' ) && (
								<>
									<label className="fc-settings-row-inline">
										<span>Show Map</span>
										<input type="checkbox" checked={ !! field.showMap } onChange={ ( e ) => set( 'showMap', e.target.checked ) } />
									</label>
									<label className="fc-settings-row">
										<span>Geolocation</span>
										<select value={ field.geolocation || 'off' } onChange={ ( e ) => set( 'geolocation', e.target.value ) }>
											<option value="off">Disabled</option>
											<option value="on_click">Button — "Use my location"</option>
											<option value="on_load">Automatic on page load</option>
										</select>
										<p className="fc-settings-hint">"Automatic on page load" prompts the visitor's browser for location permission as soon as the form appears — use the button option for a less intrusive default.</p>
									</label>
									<label className="fc-settings-row-inline">
										<span>Save Coordinates</span>
										<input type="checkbox" checked={ !! field.saveCoordinates } onChange={ ( e ) => set( 'saveCoordinates', e.target.checked ) } />
									</label>
								</>
							) }
						</>
					) }

					{ 'social_links' === field.type && (
						<label className="fc-settings-row">
							<span>Maximum Links</span>
							<input
								type="number"
								min="1"
								max="50"
								value={ field.maxRows ?? 10 }
								onChange={ ( e ) => set( 'maxRows', Math.max( 1, parseInt( e.target.value, 10 ) || 1 ) ) }
							/>
							<p className="fc-settings-hint">Visitors start with one blank link and can add more (up to this many) — any platform, no fixed list.</p>
						</label>
					) }

					{ module?.settingsRenderer?.advanced?.map( ( row ) => (
						<Fragment key={ row.key }>{ row.render( field, set, { otherFields } ) }</Fragment>
					) ) }
				</SettingsSection>
			) }

			{ /* Accessibility and Developer close out the panel — the settings
			     here (aria-label overrides, raw field IDs, custom HTML
			     attributes) are the ones a form author touches least often,
			     so they sit after everything content/logic-related instead of
			     splitting Validation and Conditional Logic apart the way they
			     used to (Accessibility/Developer previously sat between the
			     two, for no ordering reason tied to how often either gets
			     used). */ }
			{ ! NO_LABEL_TYPES.includes( field.type ) && (
				<SettingsSection id="a11y" title="Accessibility" icon="accessibility" openSection={ openSection } onToggle={ setOpenSection }>
					<label className="fc-settings-row">
						<span>Accessible Label (aria-label)</span>
						<input type="text" value={ field.ariaLabel || '' } onChange={ ( e ) => set( 'ariaLabel', e.target.value ) } placeholder={ field.label } />
						<p className="fc-settings-hint">Overrides what screen readers announce for this field. Leave blank to use the visible label.</p>
					</label>
				</SettingsSection>
			) }

			<SettingsSection id="developer" title="Developer" icon="code" openSection={ openSection } onToggle={ setOpenSection }>
				<label className="fc-settings-row">
					<span>Field ID</span>
					<input type="text" value={ field.id } readOnly />
				</label>
				<label className="fc-settings-row">
					<span>HTML ID Override</span>
					<input type="text" value={ field.htmlId || '' } onChange={ ( e ) => set( 'htmlId', e.target.value ) } placeholder={ `chargeforms-${ field.id }` } />
				</label>
				<CustomAttributesEditor field={ field } set={ set } />
			</SettingsSection>
		</div>
	);
}
