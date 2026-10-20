<?php

namespace ChargeForms\Admin;

use ChargeForms\Includes\Settings;
use ChargeForms\Includes\License_Client;
use ChargeForms\Includes\License_Cron;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Settings > License. Every feature bundled in the WordPress.org plugin is
 * available without a license. This screen manages optional account services,
 * support entitlements, and activation allowances for separately distributed
 * products. Rendered as a Settings_Page section (see
 * TOPLEVEL_SECTIONS there) rather than its own top-level menu item, matching
 * where a license screen naturally sits relative to the rest of Global
 * Settings.
 */
class License_Page {

	public function __construct() {
		add_action( 'admin_post_chargeforms_activate_license', [ $this, 'handle_activate' ] );
		add_action( 'admin_post_chargeforms_deactivate_license', [ $this, 'handle_deactivate' ] );
	}

	public function render( array $s ) {
		$key    = $s['license_key'];
		$status = $s['license_status']; // '' | 'active' | 'error'
		if ( 'active' === $status && ! Settings::has_pro() ) { $status = 'error'; }
		?>
		<h2><?php esc_html_e( 'License', 'chargeforms' ); ?></h2>
		<?php if ( ! empty( $s['license_pending_deactivation'] ) ) : ?>
			<div class="notice notice-warning inline"><p><?php esc_html_e( 'Disconnected locally. Releasing the remote site slot is pending and will retry automatically. You can also deactivate it from your ChargeForms account.', 'chargeforms' ); ?></p></div>
		<?php endif; ?>
		<?php if ( 'active' === $status && ! empty( $s['license_last_error'] ) ) : ?>
			<div class="notice notice-warning inline"><p><?php esc_html_e( 'Verification is temporarily unavailable. Your last verified access is retained for up to 72 hours, within your paid license period.', 'chargeforms' ); ?></p></div>
		<?php endif; ?>

		<?php if ( '' === $key ) : ?>
			<p class="description">
				<?php
				printf(
					wp_kses_post(
						/* translators: %s: link to chargeforms.com/pricing */
						__( 'No license is required for any feature included in this WordPress.org plugin. Optional plans provide account services, support, and activation allowances for separately distributed products. See <a href="%s" target="_blank" rel="noopener">plans</a>.', 'chargeforms' )
					),
					'https://chargeforms.com/pricing'
				);
				?>
			</p>
		<?php elseif ( 'active' === $status ) : ?>
			<div class="notice notice-success inline">
				<p>
					<?php
					printf(
						/* translators: 1: plan name, 2: site activation limit, or "Unlimited" */
						esc_html__( 'Active — %1$s plan (activation limit: %2$s).', 'chargeforms' ),
						esc_html( $s['license_plan'] ?: '—' ),
						null === $s['license_activation_limit'] ? esc_html__( 'Unlimited', 'chargeforms' ) : esc_html( $s['license_activation_limit'] )
					);
					?>
				</p>
			</div>
		<?php elseif ( 'error' === $status ) : ?>
			<div class="notice notice-error inline">
				<p><?php echo esc_html( $s['license_last_error'] ?: __( 'This license could not be verified.', 'chargeforms' ) ); ?></p>
			</div>
		<?php endif; ?>

		<?php if ( 'active' === $status ) : ?>

			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'License Key', 'chargeforms' ); ?></th>
					<td><code><?php echo esc_html( self::mask_key( $key ) ); ?></code></td>
				</tr>
			</table>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="chargeforms_deactivate_license">
				<?php wp_nonce_field( 'chargeforms_license_action' ); ?>
				<?php submit_button( __( 'Deactivate', 'chargeforms' ), 'secondary' ); ?>
			</form>

		<?php else : ?>

			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="chargeforms_activate_license">
				<?php wp_nonce_field( 'chargeforms_license_action' ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="chargeforms_license_key"><?php esc_html_e( 'License Key', 'chargeforms' ); ?></label></th>
						<td>
							<input type="text" id="chargeforms_license_key" name="license_key" class="regular-text" placeholder="CHRG-SNGL-XXXX-XXXX-XXXX" value="<?php echo esc_attr( $key ); ?>">
						</td>
					</tr>
				</table>
				<?php submit_button( __( 'Activate', 'chargeforms' ) ); ?>
			</form>

		<?php endif; ?>

		<?php $this->render_what_pro_adds(); ?>
		<?php
	}

	/** Render a clear statement that all bundled features are free. */
	private function render_what_pro_adds() {
		?>
		<div class="chargeforms-license-pro-card">
			<h3><?php esc_html_e( 'Everything included is free', 'chargeforms' ); ?></h3>
			<p class="chargeforms-license-pro-intro"><?php esc_html_e( 'CSV import, Save & Resume, multiple SMTP connections, bundled templates, payments, integrations, conditional logic, and reports are available without a paid license.', 'chargeforms' ); ?></p>
		</div>
		<?php
	}

	/** CHRG-SNGL-XXXX-XXXX-XXXX -> CHRG-SNGL-••••-••••-XXXX — enough to confirm which key without displaying the whole thing on screen. */
	private static function mask_key( $key ) {
		$parts = explode( '-', $key );
		$last  = count( $parts ) - 1;
		foreach ( $parts as $i => &$part ) {
			if ( $i > 1 && $i !== $last ) {
				$part = str_repeat( '•', strlen( $part ) );
			}
		}
		return implode( '-', $parts );
	}

	public function handle_activate() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_license_action' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}

		$key = isset( $_POST['license_key'] ) ? strtoupper( trim( sanitize_text_field( wp_unslash( $_POST['license_key'] ) ) ) ) : '';

		if ( '' === $key ) {
			Settings::set_license( [
				'license_key'    => '',
				'license_status' => '',
				'license_last_error' => '',
			] );
			$this->redirect();
		}

		// Only ever called on an explicit submit of this form — never
		// automatically (see License_Client's doc comment / the task spec
		// this screen implements).
		$result = License_Client::activate( $key, home_url() );

		if ( $result['success'] ) {
			$pending = array_values( array_filter( License_Cron::pending_deactivations(), static function( $record ) use ( $key ) {
				return $record['key'] !== $key || License_Client::site_hash( $record['site'] ) !== License_Client::site_hash( home_url() );
			} ) );
			Settings::set_license( [
				'license_key'              => $key,
				'license_status'           => 'active',
				'license_plan'             => $result['plan'],
				'license_activation_limit' => $result['activation_limit'],
				'license_last_error'       => '',
				'license_last_verified'    => time(),
				'license_last_validated'   => time(),
				'license_site_hash'        => $result['site_hash'],
				'license_expires_at'       => $result['expires_at'],
				'license_pending_deactivation' => $pending,
			] );
		} else {
			Settings::set_license( [
				'license_key'        => $key, // Keep what they typed so they can see/correct it.
				'license_status'     => 'error',
				'license_last_error' => $result['error'],
				'license_last_validated' => 0,
				'license_site_hash' => '',
			] );
		}

		$this->redirect();
	}

	public function handle_deactivate() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_license_action' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}

		$key = Settings::get( 'license_key' );
		$pending = License_Cron::pending_deactivations();
		if ( $key ) {
			// Best-effort — the site is freed locally either way, so a
			// site's own license screen never gets stuck because the
			// license server happened to be unreachable at this moment.
			$result = License_Client::deactivate( $key, home_url() );
			if ( ! $result['success'] ) {
				$pending[] = [ 'key' => $key, 'site' => home_url() ];
				$pending = array_values( array_unique( $pending, SORT_REGULAR ) );
			}
		}

		Settings::set_license( [
			'license_key'              => '',
			'license_status'           => '',
			'license_plan'             => '',
			'license_activation_limit' => null,
			'license_last_error'       => '',
			'license_last_verified'    => 0,
			'license_last_validated'   => 0,
			'license_site_hash'        => '',
			'license_expires_at'       => null,
			'license_pending_deactivation' => $pending,
		] );

		$this->redirect();
	}

	private function redirect() {
		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-settings&section=license&chargeforms_notice=1' ) );
		exit;
	}
}
