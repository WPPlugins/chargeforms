<?php

namespace ChargeForms\Frontend;

use ChargeForms\Includes\Form;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * "Landing Page" (the reference product parity, found live comparing its Form
 * Settings nav against ChargeForms' own) — a standalone, no-theme public
 * URL for a single form, for sharing in a bio link, a paid ad, or an email
 * where a whole WordPress page around the form isn't wanted.
 *
 * Deliberately thin: this renders `[chargeforms id="{id}"]` through the
 * real `chargeforms` shortcode (Shortcode::render()) rather than
 * duplicating its publish-status gate, restriction card, or field
 * rendering — a landing page is just that same shortcode output on a bare
 * page, so it automatically stays in sync with every other way this form
 * can be embedded. Reachable at both the logged-in and logged-out
 * `admin_post` hooks since a landing page is public by definition — unlike
 * Forms_List_Page::handle_preview(), there is no nonce/capability check
 * here on purpose; `landing_page_enabled` is the only gate, set by whoever
 * can already manage the form.
 */
class LandingPage {

	public function __construct() {
		add_action( 'admin_post_nopriv_chargeforms_landing_form', [ $this, 'render' ] );
		add_action( 'admin_post_chargeforms_landing_form', [ $this, 'render' ] );
	}

	/** `admin_post.php?action=chargeforms_landing_form&form_id={id}` — the stable, shareable URL surfaced on the Confirmation Settings tab once "Enable Landing Page" is turned on. */
	public static function url( $form_id ) {
		return admin_url( 'admin-post.php?action=chargeforms_landing_form&form_id=' . (int) $form_id );
	}

	public function render() {
		$form_id = isset( $_GET['form_id'] ) ? (int) $_GET['form_id'] : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only page load (this IS the page, per url() above), not a state-changing request; value is (int)-cast immediately.
		$form    = Form::get( $form_id );

		// Same conditions Shortcode::render() itself gates on, checked again
		// here so a form that was never opted into a landing page (or has
		// since been unpublished) 404s outright, rather than falling through
		// to the shortcode's own '' return and rendering a blank white page —
		// a confusing dead end for a URL a visitor may have bookmarked.
		if ( ! $form || 'published' !== $form['status'] || empty( $form['settings']['landing_page_enabled'] ) ) {
			wp_die( esc_html__( 'This page is not available.', 'chargeforms' ), 404 );
		}

		// register_assets() normally runs on 'wp_enqueue_scripts', which this
		// admin-post.php request never fires (same reason
		// Forms_List_Page::handle_preview() registers it manually).
		wp_register_style( 'chargeforms-frontend', CHARGEFORMS_URL . 'assets/css/frontend.css', [], CHARGEFORMS_VERSION );
		wp_add_inline_style( 'chargeforms-frontend', '
			* { box-sizing: border-box; }
			body {
				margin: 0;
				min-height: 100vh;
				display: flex;
				justify-content: center;
				padding: 48px 20px;
				background: #f5f7fa;
				font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
			}
			.chargeforms-landing-frame {
				width: 100%;
				max-width: 640px;
				background: #fff;
				border: 1px solid rgba(15,23,42,.08);
				border-radius: 16px;
				box-shadow: 0 1px 2px rgba(15,23,42,.04), 0 8px 20px -6px rgba(15,23,42,.10);
				padding: 36px;
			}
		' );

		$body = do_shortcode( sprintf( '[chargeforms id="%d"]', $form_id ) );

		nocache_headers();
		?>
		<!DOCTYPE html>
		<html <?php language_attributes(); ?>>
		<head>
			<meta charset="<?php bloginfo( 'charset' ); ?>">
			<meta name="viewport" content="width=device-width, initial-scale=1">
			<title><?php echo esc_html( $form['title'] ); ?></title>
			<?php wp_print_styles( 'chargeforms-frontend' ); ?>
		</head>
		<body>
			<div class="chargeforms-landing-frame">
				<?php echo wp_kses( $body, Shortcode::allowed_form_html() ); ?>
			</div>
		</body>
		</html>
		<?php
		exit;
	}
}
