<?php

namespace ChargeForms\Admin;

use ChargeForms\Includes\Entry;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * A single, polite request for a WordPress.org review, shown only to a
 * user who can manage ChargeForms, only on ChargeForms' own screens, and
 * only once the site has collected real submissions (so the person has
 * actually used the plugin). Never site-wide, never on the front end.
 *
 * Three real actions, all persisted per user:
 * - Leave a review: marks it handled and sends them to the review form.
 * - Maybe later: hides it for SNOOZE_DAYS days.
 * - No thanks: hides it for good.
 */
class Review_Notice {

	/** Real submissions the site must have before the request appears. */
	const MIN_ENTRIES = 5;

	const SNOOZE_DAYS = 14;

	const DONE_META_KEY   = 'chargeforms_review_notice_done';
	const SNOOZE_META_KEY = 'chargeforms_review_notice_snooze_until';

	const REVIEW_URL = 'https://wordpress.org/support/plugin/chargeforms/reviews/?filter=5#new-post';

	public function __construct() {
		add_action( 'admin_notices', [ $this, 'render' ] );
		add_action( 'admin_post_chargeforms_review_notice', [ $this, 'handle_action' ] );
	}

	public function render() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! $this->on_chargeforms_screen() ) {
			return;
		}

		$user_id = get_current_user_id();

		if ( 'yes' === get_user_meta( $user_id, self::DONE_META_KEY, true ) ) {
			return;
		}

		if ( (int) get_user_meta( $user_id, self::SNOOZE_META_KEY, true ) > time() ) {
			return;
		}

		// Trashed entries are not evidence of real use.
		if ( ( Entry::count_all() - Entry::count_trashed() ) < self::MIN_ENTRIES ) {
			return;
		}

		?>
		<?php /* No is-dismissible: core's client-side-only "x" would sit beside the real, persisted buttons below and behave differently. */ ?>
		<div class="notice notice-info chargeforms-review-notice">
			<p>
				<strong><?php esc_html_e( 'Enjoying ChargeForms?', 'chargeforms' ); ?></strong>
				<?php esc_html_e( 'Your forms are collecting real submissions. A quick review on WordPress.org helps other site owners find a free form builder, and tells us what to improve.', 'chargeforms' ); ?>
			</p>
			<p>
				<a href="<?php echo esc_url( $this->action_url( 'review' ) ); ?>" class="button button-primary" target="_blank" rel="noopener noreferrer">
					<?php esc_html_e( 'Leave a review', 'chargeforms' ); ?>
				</a>
				<a href="<?php echo esc_url( $this->action_url( 'later' ) ); ?>" class="button">
					<?php esc_html_e( 'Maybe later', 'chargeforms' ); ?>
				</a>
				<a href="<?php echo esc_url( $this->action_url( 'dismiss' ) ); ?>" class="button button-link">
					<?php esc_html_e( 'No thanks', 'chargeforms' ); ?>
				</a>
			</p>
		</div>
		<?php
	}

	private function action_url( $choice ) {
		return wp_nonce_url(
			add_query_arg(
				[
					'action' => 'chargeforms_review_notice',
					'choice' => $choice,
				],
				admin_url( 'admin-post.php' )
			),
			'chargeforms_review_notice'
		);
	}

	public function handle_action() {
		check_admin_referer( 'chargeforms_review_notice' );

		if ( ! current_user_can( 'chargeforms_manage_forms' ) ) {
			wp_die( esc_html__( 'You do not have permission to do this.', 'chargeforms' ), 403 );
		}

		$choice  = isset( $_GET['choice'] ) ? sanitize_key( wp_unslash( $_GET['choice'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- verified by check_admin_referer() above.
		$user_id = get_current_user_id();

		if ( 'later' === $choice ) {
			update_user_meta( $user_id, self::SNOOZE_META_KEY, time() + ( self::SNOOZE_DAYS * DAY_IN_SECONDS ) );
		} else {
			update_user_meta( $user_id, self::DONE_META_KEY, 'yes' );
		}

		if ( 'review' === $choice ) {
			add_filter(
				'allowed_redirect_hosts',
				static function ( $hosts ) {
					$hosts[] = 'wordpress.org';
					return $hosts;
				}
			);
			wp_safe_redirect( self::REVIEW_URL );
			exit;
		}

		wp_safe_redirect( wp_get_referer() ?: admin_url( 'admin.php?page=chargeforms' ) );
		exit;
	}

	/** Same scoping rule as the other ChargeForms notices — its own screens only. */
	private function on_chargeforms_screen() {
		$page = isset( $_GET['page'] ) ? sanitize_text_field( wp_unslash( $_GET['page'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return 0 === strpos( $page, 'chargeforms' );
	}
}
