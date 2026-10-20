/**
 * The shipped field-type definitions — data only, no components. Moved
 * verbatim from the old top-level fields.js; the *shape* of each entry is
 * unchanged so nothing downstream needed to migrate. `type` must match the
 * switch in public/class-shortcode.php render_field() — adding a type here
 * only makes it draggable in the builder, the front-end renderer and the
 * submission handler both need matching support before it's real.
 */
export const BUILTIN_FIELD_TYPES = [
	{ type: 'name', label: 'Name', icon: 'admin-users', group: 'general' },
	{ type: 'email', label: 'Email', icon: 'email', group: 'general' },
	{ type: 'text', label: 'Simple Text', icon: 'editor-textcolor', group: 'general' },
	{ type: 'textarea', label: 'Text Area', icon: 'editor-alignleft', group: 'general' },
	{ type: 'number', label: 'Numeric Field', icon: 'calculator', group: 'general' },
	{ type: 'phone', label: 'Phone', icon: 'phone', group: 'general' },
	{ type: 'address', label: 'Address', icon: 'location-alt', group: 'general' },
	{ type: 'url', label: 'Website URL', icon: 'admin-links', group: 'general' },
	{ type: 'social_links', label: 'Social Media Links', icon: 'share', group: 'general' },
	{ type: 'mask_input', label: 'Mask Input', icon: 'editor-code', group: 'general' },
	{ type: 'color_picker', label: 'Color Picker', icon: 'admin-appearance', group: 'general' },
	{ type: 'signature', label: 'Signature', icon: 'edit-large', group: 'general' },
	{ type: 'date', label: 'Date', icon: 'calendar-alt', group: 'general' },
	{ type: 'time', label: 'Time', icon: 'clock', group: 'general' },
	{ type: 'datetime', label: 'Date & Time', icon: 'calendar-clock', group: 'general' },
	{ type: 'checkable_grid', label: 'Checkable Grid', icon: 'table-col-after', group: 'advanced' },
	{ type: 'action_hook', label: 'Action Hook', icon: 'hooks', group: 'advanced' },
	{ type: 'select', label: 'Dropdown', icon: 'arrow-down-alt2', group: 'general' },
	{ type: 'multi_select', label: 'Multi-Select', icon: 'list-view', group: 'general' },
	{ type: 'radio', label: 'Radio Field', icon: 'marker', group: 'general' },
	{ type: 'checkbox', label: 'Checkbox', icon: 'yes', group: 'general' },
	{ type: 'multiple_choice', label: 'Multiple Choice', icon: 'screenoptions', group: 'general' },
	{ type: 'country', label: 'Country List', icon: 'admin-site-alt3', group: 'general' },
	{ type: 'password', label: 'Password', icon: 'lock', group: 'general' },
	{ type: 'file', label: 'File Upload', icon: 'upload', group: 'general' },
	{ type: 'image_upload', label: 'Image Upload', icon: 'format-image', group: 'general' },
	{ type: 'section', label: 'Section', icon: 'category', group: 'container' },
	{ type: 'container', label: 'Container', icon: 'align-center', group: 'container' },
	// `row`/`column` are real, registered types (createField() needs their
	// label/icon/defaults like any other type) but deliberately excluded
	// from the palette — see fields/index.js's PALETTE_FIELD_TYPES. Rows and
	// columns are only ever created through canvas actions (Add Row, Add
	// Column, Split Column), never dragged in from the palette, since a
	// bare row/column with no width context to react to wouldn't mean
	// anything on its own.
	{ type: 'row', label: 'Row', icon: 'grid-view', group: 'container', paletteHidden: true },
	{ type: 'column', label: 'Column', icon: 'align-wide', group: 'container', paletteHidden: true },
	{ type: 'repeat_container', label: 'Repeater', icon: 'update', group: 'container' },
	{ type: 'tabs', label: 'Tabs', icon: 'index-card', group: 'container' },
	{ type: 'accordion', label: 'Accordion', icon: 'editor-ul', group: 'container' },
	// `tab_pane`/`accordion_panel` are real, registered types (same reason
	// row/column are, see above) but never dragged in from the palette —
	// only ever created via "Add Tab"/"Add Panel" (CanvasField.js), since a
	// bare pane with no parent Tabs/Accordion to react to wouldn't mean
	// anything on its own.
	{ type: 'tab_pane', label: 'Tab', icon: 'index-card', group: 'container', paletteHidden: true },
	{ type: 'accordion_panel', label: 'Panel', icon: 'editor-ul', group: 'container', paletteHidden: true },
	{ type: 'terms', label: 'Terms & Conditions', icon: 'media-document', group: 'advanced' },
	{ type: 'gdpr', label: 'GDPR Agreement', icon: 'privacy', group: 'advanced' },
	{ type: 'consent', label: 'Consent', icon: 'yes-alt', group: 'advanced' },
	{ type: 'recaptcha', label: 'reCAPTCHA', icon: 'shield', group: 'advanced' },
	{ type: 'hcaptcha', label: 'hCaptcha', icon: 'shield-alt', group: 'advanced' },
	{ type: 'turnstile', label: 'Cloudflare Turnstile', icon: 'cloud', group: 'advanced' },
	{ type: 'range_slider', label: 'Range Slider', icon: 'leftright', group: 'advanced' },
	{ type: 'ratings', label: 'Ratings', icon: 'star-filled', group: 'advanced' },
	{ type: 'nps', label: 'NPS', icon: 'chart-bar', group: 'advanced' },
	{ type: 'html', label: 'Custom HTML', icon: 'editor-code', group: 'advanced' },
	{ type: 'section_break', label: 'Section Break', icon: 'minus', group: 'advanced' },
	{ type: 'page_break', label: 'Page Break (Step)', icon: 'download', group: 'advanced' },
	{ type: 'hidden', label: 'Hidden Field', icon: 'hidden', group: 'advanced' },
	// Pro-only placeholders: real field types ChargeForms doesn't implement yet
	// (no createField() defaults, no canvas preview, no render_field() support
	// in public/class-shortcode.php). Keep it hidden until the full render,
	// validation, and storage path exists.
	{ type: 'post_selection', label: 'Post/CPT Selection', icon: 'admin-post', group: 'advanced', locked: true, built: false },
	{ type: 'quiz_score', label: 'Quiz Score', icon: 'awards', group: 'advanced' },
	{ type: 'dynamic_field', label: 'Dynamic Field', icon: 'admin-generic', group: 'advanced' },
	// NOTE: the reference product's "Rich Text Input" (a visitor-submitted WYSIWYG field) is
	// NOT added here — ChargeForms' own `rich_text` type (fields/types/rich_text)
	// already exists, real and free, though it's a display-only content block
	// (like Custom HTML with a toolbar) rather than a submittable input. A
	// pro-locked entry under the same `type: 'rich_text'` would have silently
	// lost to the real registration (registry.set() = last-write-wins), so
	// don't reintroduce it without a distinct type key and product sign-off.
	// `built: false`: Save & Resume is real (Settings page toggle + draft/
	// token REST routes + shortcode banner), but it is NOT a per-field
	// concept — there's no canvas preview or frontend render path for a
	// `type: 'save_resume'` field, because no such field is ever meant to
	// exist in a form's field tree. This palette entry previously let a
	// site insert one anyway (silently broken: sits in the field
	// JSON, renders nothing). The real, now-enforced entry point is
	// Settings → Save & Resume's checkbox (admin/class-settings-page.php),
	// honored by frontend/class-shortcode.php and the draft REST routes.
	{ type: 'save_resume', label: 'Save & Resume', icon: 'controls-repeat', group: 'advanced', paletteHidden: true, built: false },
	{ type: 'ranking', label: 'Ranking Field', icon: 'sort', group: 'advanced' },
	{ type: 'chained_select', label: 'Chained Select', icon: 'randomize', group: 'advanced' },
	{ type: 'payment_item', label: 'Payment Item', icon: 'cart', group: 'payment' },
	{ type: 'custom_amount', label: 'Custom Amount', icon: 'money-alt', group: 'payment' },
	{ type: 'payment_method', label: 'Payment Method', icon: 'tickets-alt', group: 'payment' },
	{ type: 'payment_summary', label: 'Payment Summary', icon: 'list-view', group: 'payment' },
	{ type: 'post_title', label: 'Post Title', icon: 'welcome-write-blog', group: 'post' },
	{ type: 'post_content', label: 'Post Content', icon: 'media-text', group: 'post' },
	{ type: 'post_excerpt', label: 'Post Excerpt', icon: 'excerpt-view', group: 'post' },
	{ type: 'post_update', label: 'Post Update', icon: 'update', group: 'post' },
	{ type: 'featured_image', label: 'Featured Image', icon: 'format-image', group: 'post' },
	{ type: 'categories', label: 'Categories', icon: 'category', group: 'post' },
	{ type: 'tags', label: 'Tags', icon: 'tag', group: 'post' },
];

export const GROUP_LABELS = {
	general: 'General Fields',
	choice: 'Choice Fields',
	container: 'Container Fields',
	advanced: 'Advanced Fields',
	payment: 'Payment Fields',
	post: 'Post & Taxonomy',
};
