/**
 * Field-type classification sets used by the settings panel and canvas to
 * decide which controls a given field type shows. Moved verbatim from the
 * old fields.js — these are data, not behavior, so they belong next to the
 * field-type registry rather than inside any one feature component.
 */

export const CHOICE_TYPES = [ 'select', 'multi_select', 'radio', 'checkbox', 'multiple_choice', 'categories', 'post_update', 'dynamic_field', 'checkable_grid' ];

/** Fields rendered as a plain text-type <input> — supports placeholder/default/prefix/suffix/max-length. Mirrors public/class-shortcode.php TEXT_LIKE_TYPES. */
export const TEXT_LIKE_TYPES = [ 'text', 'email', 'number', 'phone', 'url', 'password', 'name', 'post_title', 'tags' ];

/** Fields rendered as a <textarea> — supports placeholder/default/max-length like TEXT_LIKE_TYPES, but never prefix/suffix. */
export const TEXTAREA_LIKE_TYPES = [ 'textarea', 'post_content', 'post_excerpt' ];

/** TEXT_LIKE_TYPES plus textarea-like — the set that supports default value / max length / validate-as-unique. */
export const TEXT_VALUE_TYPES = [ ...TEXT_LIKE_TYPES, ...TEXTAREA_LIKE_TYPES ];

/** Field types with no visible <label> at all — settings like Label Placement / Admin Field Label are meaningless for these. */
export const NO_LABEL_TYPES = [ 'html', 'rich_text', 'section_break', 'page_break', 'hidden', 'payment_item', 'payment_summary', 'section', 'row', 'column', 'container', 'repeat_container', 'tabs', 'accordion' ];

/** Field types that never show a "Conditional Logic" section — they have no meaningful runtime visibility toggle. */
export const NO_CONDITIONAL_TYPES = [ 'hidden', 'page_break', 'html', 'rich_text', 'recaptcha', 'hcaptcha', 'turnstile', 'payment_item', 'payment_summary', 'section', 'row', 'column', 'container', 'repeat_container', 'tabs', 'accordion' ];

/** Field types that never show a "Required" checkbox — some are always-required (terms/gdpr), some have none. */
export const NO_REQUIRED_TYPES = [ 'section_break', 'hidden', 'page_break', 'html', 'rich_text', 'terms', 'gdpr', 'recaptcha', 'hcaptcha', 'turnstile', 'payment_item', 'payment_summary', 'payment_method', 'section', 'row', 'column', 'container', 'repeat_container', 'tabs', 'accordion' ];

/** Fields with their own dedicated settings UI beyond the generic Label/Required/Options — see FieldSettings.js. */
export const SCALE_TYPES = [ 'range_slider', 'ratings', 'nps' ];

/** Field types whose visible text comes from a `content` string, not `label` — HTML blocks and every consent-style checkbox (Terms, GDPR, the general-purpose Consent field). */
export const CONTENT_TYPES = [ 'html', 'terms', 'gdpr', 'consent' ];

/**
 * Milestone 2 (layout engine) node types — every type that carries a
 * `children: Field[]` array. `row`/`tabs`/`accordion` are deliberately
 * not drop targets for palette fields (their children are always
 * `column`/`tab_pane`/`accordion_panel` nodes respectively, added via
 * their own "Add Column"/"Add Tab"/"Add Panel" actions, not dragged in)
 * — see FIELD_DROPPABLE_CONTAINER_TYPES. Milestone 5D's `repeat_container`
 * needs no special two-level handling — its children ARE the repeated
 * template, so it behaves exactly like `section`/`container` already do.
 */
export const CONTAINER_TYPES = [ 'section', 'row', 'column', 'container', 'repeat_container', 'tabs', 'tab_pane', 'accordion', 'accordion_panel' ];

/** Container types a field can be dropped directly into — every container type except `row`/`tabs`/`accordion` (see CONTAINER_TYPES doc) — plus the canvas root itself, which the canvas/dnd code handles separately via its own sentinel id. */
export const FIELD_DROPPABLE_CONTAINER_TYPES = [ 'section', 'column', 'container', 'repeat_container', 'tab_pane', 'accordion_panel' ];

/** Column width presets — percentages, matching the visual controls in the settings panel. */
export const COLUMN_WIDTH_PRESETS = [ '25', '33', '50', '66', '75', '100' ];

/**
 * The preview devices the toolbar's DeviceSwitcher offers, and the column-
 * width field each one writes. `width` is desktop and the only one that
 * existed before per-device widths, so it doubles as the inherited
 * fallback; `widthTablet`/`widthMobile` are optional overrides. Shared by
 * the settings panel (which edits them) and the canvas preview (which
 * renders them) so the two can't disagree about a device's key.
 */
export const COLUMN_DEVICE_LABELS = { desktop: 'Desktop', tablet: 'Tablet', mobile: 'Mobile' };
export const COLUMN_WIDTH_KEYS = { desktop: 'width', tablet: 'widthTablet', mobile: 'widthMobile' };
