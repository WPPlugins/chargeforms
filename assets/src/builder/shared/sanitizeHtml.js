import DOMPurify from 'dompurify';

/**
 * The one place `field.content` (Custom HTML / Rich Text fields) gets
 * sanitized before ever reaching `dangerouslySetInnerHTML` in the builder
 * preview (FieldPreview.js, fields/types/rich_text/index.js) — see
 * production-readiness-audit.md issue #14. Saved form JSON isn't a fully
 * trusted input: it can arrive via import, a lower-privileged
 * `chargeforms_manage_forms` user, or a compromised row, and the public
 * front end already runs this same content through `wp_kses_post()`
 * (public/class-shortcode.php) — this mirrors that trust boundary for the
 * wp-admin preview, which previously had none at all.
 */
export function sanitizeFieldHtml( html ) {
	return DOMPurify.sanitize( html || '', { USE_PROFILES: { html: true } } );
}
