<?php

namespace ChargeForms\Includes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Safety net against a missed or failed webhook delivery — the same
 * resilience-to-delivery-failure idea Integrations\Webhook_Integration
 * already applies to outbound webhooks (retry on failure), applied here
 * to the inbound side: WP-Cron periodically re-fetches any subscription
 * that's still in an "actively changing" status but hasn't been touched
 * by a webhook (or a previous reconciliation run) in a while, and syncs
 * it from the gateway's own current state. Webhooks remain the primary,
 * low-latency sync path — this only ever catches what a webhook missed
 * (a site down during delivery, a webhook misconfigured after a URL
 * change, etc.), so a well-configured site's reconciler runs and finds
 * nothing to do on every pass.
 */
class Subscription_Reconciler {

	const CRON_HOOK = 'chargeforms_subscription_reconcile';

	/** How long a subscription can go without an update before the reconciler considers it worth re-checking — long enough that normal webhook latency never trips it, short enough that a real missed webhook doesn't leave a subscription stale for weeks. */
	const STALE_AFTER_HOURS = 48;

	/** Caps API calls per run regardless of how many subscriptions are stale — a large site catching up after, say, a week of misconfigured webhooks reconciles gradually across several daily runs rather than one run making an unbounded number of Stripe requests. */
	const BATCH_SIZE = 50;

	public static function boot() {
		add_action( 'init', [ __CLASS__, 'maybe_schedule' ] );
		add_action( self::CRON_HOOK, [ __CLASS__, 'run' ] );
	}

	public static function maybe_schedule() {
		if ( ! wp_next_scheduled( self::CRON_HOOK ) ) {
			wp_schedule_event( time(), 'daily', self::CRON_HOOK );
		}
	}

	public static function unschedule() {
		$timestamp = wp_next_scheduled( self::CRON_HOOK );
		if ( $timestamp ) {
			wp_unschedule_event( $timestamp, self::CRON_HOOK );
		}
	}

	/**
	 * Re-fetches each stale subscription from its own gateway (via
	 * Gateway_Manager — gateway-agnostic, same as everything else in this
	 * feature) and applies the same status/period-end/trial-end sync
	 * Stripe_Webhook_Handler's `customer.subscription.updated` handler
	 * applies, since a fresh retrieve represents exactly that same "here
	 * is the current truth" event, just fetched by this site instead of
	 * pushed by the gateway. A gateway-level fetch error for one row
	 * (e.g. a transient network issue) is logged and skipped, not fatal
	 * to the rest of the batch.
	 */
	public static function run() {
		$rows = Subscription::stale_active( self::STALE_AFTER_HOURS, self::BATCH_SIZE );

		foreach ( $rows as $row ) {
			if ( ! Gateway_Manager::supports_subscriptions( $row['gateway'] ) ) {
				continue;
			}

			$gateway_class = Gateway_Manager::get( $row['gateway'] );
			$fresh         = $gateway_class::retrieve_subscription( $row['gateway_subscription_id'] );

			if ( is_wp_error( $fresh ) ) {
				Activity_Log::log(
					'subscription_reconcile_failed',
					'subscription',
					$row['id'],
					sprintf(
						/* translators: %s: error message from the gateway */
						__( 'Reconciliation could not reach the gateway: %s', 'chargeforms' ),
						$fresh->get_error_message()
					)
				);
				continue;
			}

			$status = $fresh['status'] ?? null;
			$changed = $status && $status !== $row['status'];

			Subscription::update( $row['id'], array_filter( [
				'status'               => in_array( $status, Subscription::STATUSES, true ) ? $status : null,
				'current_period_end'   => isset( $fresh['current_period_end'] ) ? gmdate( 'Y-m-d H:i:s', $fresh['current_period_end'] ) : null,
				'trial_end'            => isset( $fresh['trial_end'] ) ? gmdate( 'Y-m-d H:i:s', $fresh['trial_end'] ) : null,
				'cancel_at_period_end' => isset( $fresh['cancel_at_period_end'] ) ? ( $fresh['cancel_at_period_end'] ? 1 : 0 ) : null,
			], fn( $v ) => null !== $v ) );

			if ( $changed ) {
				Entry::log_activity( $row['entry_id'], sprintf(
					/* translators: %s: corrected subscription status */
					__( 'Subscription status corrected to %s by scheduled reconciliation (a webhook may have been missed).', 'chargeforms' ),
					$status
				) );
			}
		}
	}
}
