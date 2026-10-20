<?php

namespace ChargeForms\Admin;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Tells a site owner, on ChargeForms' own screens, when another real form
 * plugin is also active — an honest heads-up ("you're running two form
 * builders"), not a competitor callout or a fabricated "Migrate" button.
 * No migration tool exists in this codebase, so this deliberately never
 * offers one; the only action is a real, persisted dismiss.
 *
 * Detection is a real is_plugin_active() check against each plugin's real
 * main file path — not a guess, not a class_exists() heuristic that could
 * false-positive against an unrelated plugin reusing a common class name.
 */
class Competing_Plugin_Notice {

	const KNOWN_PLUGINS = [
		'fluentform/fluentform.php'             => 'Fluent Forms',
		'wpforms/wpforms.php'                   => 'WPForms',
		'wpforms-lite/wpforms.php'               => 'WPForms Lite',
		'gravityforms/gravityforms.php'         => 'Gravity Forms',
		'formidable/formidable.php'             => 'Formidable Forms',
		'ninja-forms/ninja-forms.php'           => 'Ninja Forms',
		'contact-form-7/wp-contact-form-7.php'  => 'Contact Form 7',
	];

	const DISMISS_META_KEY = 'chargeforms_dismissed_competing_notice';

	public function __construct() {
		add_action( 'admin_notices', [ $this, 'render' ] );
		add_action( 'admin_post_chargeforms_dismiss_competing_notice', [ $this, 'handle_dismiss' ] );
	}

	public function render() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! $this->on_chargeforms_screen() ) {
			return;
		}

		if ( 'yes' === get_user_meta( get_current_user_id(), self::DISMISS_META_KEY, true ) ) {
			return;
		}

		$active_names = $this->active_competing_plugin_names();
		if ( empty( $active_names ) ) {
			return;
		}

		$dismiss_url = wp_nonce_url(
			admin_url( 'admin-post.php?action=chargeforms_dismiss_competing_notice' ),
			'chargeforms_dismiss_competing_notice'
		);

		?>
		<?php /* No is-dismissible here: that class auto-injects WP core's own client-side-only "x" close, which would sit alongside the real, persisted Dismiss button below — two controls that look redundant but behave differently is exactly the "broken/unprofessional" look this fixes. */ ?>
		<div class="notice notice-info chargeforms-competing-plugin-notice">
			<p>
				<strong><?php esc_html_e( 'ChargeForms:', 'chargeforms' ); ?></strong>
				<?php
				printf(
					esc_html(
						/* translators: %s: comma-separated list of other active form plugin names */
						_n(
							'You also have %s active on this site. Both can run side by side, but forms built with one won\'t appear in the other.',
							'You also have %s active on this site. Both can run side by side, but forms built with one won\'t appear in the other.',
							count( $active_names ),
							'chargeforms'
						)
					),
					esc_html( implode( ', ', $active_names ) )
				);
				?>
			</p>
			<p>
				<a href="<?php echo esc_url( $dismiss_url ); ?>" class="button">
					<?php esc_html_e( 'Dismiss', 'chargeforms' ); ?>
				</a>
			</p>
		</div>
		<?php
	}

	/**
	 * @return string[] Display names of every known competing plugin that
	 *                   is actually active right now.
	 */
	private function active_competing_plugin_names() {
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		$names = [];
		foreach ( self::KNOWN_PLUGINS as $plugin_file => $label ) {
			if ( is_plugin_active( $plugin_file ) ) {
				$names[] = $label;
			}
		}
		return $names;
	}

	public function handle_dismiss() {
		check_admin_referer( 'chargeforms_dismiss_competing_notice' );

		if ( ! current_user_can( 'chargeforms_manage_forms' ) ) {
			wp_die( esc_html__( 'You do not have permission to do this.', 'chargeforms' ), 403 );
		}

		update_user_meta( get_current_user_id(), self::DISMISS_META_KEY, 'yes' );

		wp_safe_redirect( wp_get_referer() ?: admin_url( 'admin.php?page=chargeforms' ) );
		exit;
	}

	/** Same scoping rule as Delivery_Health_Notice — ChargeForms' own screens only, never a site-wide nag. */
	private function on_chargeforms_screen() {
		$page = isset( $_GET['page'] ) ? sanitize_text_field( wp_unslash( $_GET['page'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return 0 === strpos( $page, 'chargeforms' );
	}
}
