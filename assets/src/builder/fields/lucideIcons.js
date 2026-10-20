/**
 * Field-type → Lucide icon name, sourced 1:1 from
 * design_handoff_chargeforms/ChargeForms Builder.dc.html's own FIELDS
 * array (joined by label, which matches our labels verbatim for every
 * type the design bundle covers). The handful of types the design
 * doesn't name — row/column/tab_pane/accordion_panel, all paletteHidden
 * internal types never shown to a user directly — get a reasonable
 * Lucide equivalent picked to stay visually consistent with their
 * visible parent type (Row/Tabs use the same icon as Section/Tabs).
 *
 * Lucide icon component names are PascalCase; `Icon.js` converts a kebab
 * name from this map (e.g. "circle-dot") to its PascalCase import
 * ("CircleDot") at render time via LUCIDE_COMPONENTS.
 */
export const LUCIDE_ICON_MAP = {
	name: 'user',
	email: 'mail',
	text: 'type',
	textarea: 'align-left',
	number: 'hash',
	phone: 'phone',
	address: 'map-pin',
	url: 'link',
	mask_input: 'braces',
	color_picker: 'palette',
	signature: 'pen-tool',
	date: 'calendar',
	time: 'clock',
	// Add-on field type (ChargeForms Bookings). FieldBrowser.js looks up a
	// palette icon ONLY through this type-keyed map, never through the
	// `icon` property an add-on passes to registerFieldType()/
	// defineFieldModule() — that property exists for built-ins too, but in
	// legacy Dashicon names (see builtins.js, e.g. `icon: 'admin-users'`),
	// which don't resolve against this file's Lucide-name COMPONENTS map in
	// Icon.js. Rather than risk every built-in's palette icon by changing
	// FieldBrowser to prefer a mixed-namespace property, an add-on's type
	// gets a real entry here — the one Lucide name lookup this map has
	// always been the sole source of truth for.
	booking_calendar: 'calendar',
	select: 'chevron-down-square',
	multi_select: 'list-checks',
	radio: 'circle-dot',
	checkbox: 'square-check',
	multiple_choice: 'layout-grid',
	country: 'globe',
	password: 'lock',
	file: 'upload',
	image_upload: 'image',
	datetime: 'calendar-clock',
	toggle: 'toggle-left',
	image_choice: 'images',
	section: 'square-dashed',
	container: 'box-select',
	row: 'rows-3',
	column: 'columns-2',
	repeat_container: 'repeat-2',
	tabs: 'folder',
	accordion: 'rows-3',
	tab_pane: 'folder',
	accordion_panel: 'rows-3',
	terms: 'file-text',
	gdpr: 'shield-check',
	consent: 'circle-check',
	recaptcha: 'shield',
	// The design bundle's own FIELDS array names this "shield-alt", which
	// doesn't exist in real Lucide 0.460.0 (confirmed against the actual
	// installed package — its own prototype would have silently rendered
	// nothing for this one too, since unresolved lucide.js names fail
	// quietly). "shield-question" is the closest real icon to the
	// intended "are you human" challenge meaning.
	hcaptcha: 'shield-question',
	turnstile: 'cloud',
	range_slider: 'sliders-horizontal',
	ratings: 'star',
	nps: 'bar-chart-3',
	html: 'code',
	rich_text: 'text-quote',
	section_break: 'minus',
	page_break: 'separator-horizontal',
	hidden: 'eye-off',
	post_selection: 'file-search',
	quiz_score: 'award',
	dynamic_field: 'wand-2',
	save_resume: 'save',
	ranking: 'arrow-up-down',
	chained_select: 'git-fork',
	payment_item: 'shopping-cart',
	custom_amount: 'circle-dollar-sign',
	payment_method: 'credit-card',
	payment_summary: 'receipt',
	product: 'package',
	price: 'tag',
	quantity: 'hash',
	shipping: 'truck',
	tax: 'percent',
	discount: 'badge-percent',
	subtotal: 'list-plus',
	total: 'equal',
	math_field: 'calculator',
	formula: 'sigma',
	coupon: 'ticket',
	post_title: 'heading',
	post_content: 'file-text',
	post_excerpt: 'text-quote',
	featured_image: 'image-plus',
	categories: 'folder-tree',
};

/**
 * Look up the Lucide icon name for a field type, falling back to a
 * generic placeholder glyph for any type this map doesn't cover yet
 * (new type added without updating this list) rather than rendering
 * nothing — matches FIELD_TYPES.find()'s own existing dashicon fallback
 * pattern in CanvasField.js.
 */
export function lucideIconForType( type ) {
	return LUCIDE_ICON_MAP[ type ] || 'circle';
}
