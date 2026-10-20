<?php

namespace ChargeForms\Admin;

use ChargeForms\Includes\Email\Smtp_Connection;
use ChargeForms\Includes\Notification_Log;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Warns on ChargeForms' own admin screens when owner-notification emails
 * are actually failing to send — the gap a real support case surfaced:
 * a site owner had no way to know mail was broken short of opening
 * Tools > Notifications and hovering a status pill to read the error.
 * Nothing else in wp-admin points at that screen unprompted.
 *
 * Deliberately narrow: this only ever fires when there is a REAL, recent,
 * permanently-failed notification (retries exhausted) — never on a
 * healthy site, and never merely because no SMTP connection exists (a
 * site using a host whose plain PHP mail() genuinely works has nothing to
 * fix and shouldn't be told otherwise). The "no SMTP configured" line
 * only appears alongside a confirmed failure, as a likely explanation for
 * it, not as a standalone nag.
 */
class Delivery_Health_Notice {

	public function __construct() {
		add_action( 'admin_notices', [ $this, 'render' ] );
	}

	public function render() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! $this->on_chargeforms_screen() ) {
			return;
		}

		$failures = Notification_Log::count_recent_failures( 24 );
		if ( $failures < 1 ) {
			return;
		}

		$has_smtp = null !== Smtp_Connection::get_default();

		?>
		<div class="notice notice-error">
			<p>
				<strong><?php esc_html_e( 'ChargeForms:', 'chargeforms' ); ?></strong>
				<?php
				printf(
					/* translators: %d: number of failed notification emails in the last 24 hours */
					esc_html( _n(
						'%d submission notification email failed to send in the last 24 hours.',
						'%d submission notification emails failed to send in the last 24 hours.',
						$failures,
						'chargeforms'
					) ),
					(int) $failures
				);
				?>
				<?php if ( ! $has_smtp ) : ?>
					<?php esc_html_e( 'No SMTP connection is configured, so WordPress is relying on the server\'s default mail sending — unreliable on most hosts.', 'chargeforms' ); ?>
				<?php endif; ?>
			</p>
			<p>
				<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-tools&section=notifications' ) ); ?>" class="button">
					<?php esc_html_e( 'View failed notifications', 'chargeforms' ); ?>
				</a>
				<?php if ( ! $has_smtp ) : ?>
					<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-settings&section=email-delivery' ) ); ?>" class="button button-primary">
						<?php esc_html_e( 'Set up Email Delivery', 'chargeforms' ); ?>
					</a>
				<?php endif; ?>
			</p>
		</div>
		<?php
	}

	/**
	 * Scoped to ChargeForms' own admin pages only — a mail failure is
	 * exactly the kind of thing that becomes an ignored, ever-present
	 * banner if it prints on every wp-admin screen regardless of
	 * relevance, which trains admins to stop reading ChargeForms notices
	 * at all.
	 */
	private function on_chargeforms_screen() {
		$page = isset( $_GET['page'] ) ? sanitize_text_field( wp_unslash( $_GET['page'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return 0 === strpos( $page, 'chargeforms' );
	}
}
