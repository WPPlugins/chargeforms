<?php

namespace ChargeForms\Includes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The contract a payment gateway class opts into by implementing this
 * interface, so `Gateway_Manager::supports_subscriptions()` can detect
 * recurring-billing capability without a hardcoded gateway-id check. Only
 * `Stripe_Gateway` implements this today — `Paypal_Gateway` deliberately
 * does not (PayPal subscriptions are a real, different API — Billing
 * Plans/Agreements v1, not Orders v2 — and out of scope for this feature).
 * A future PayPal-subscriptions or Square implementation only needs to
 * implement these four methods and register itself in Gateway_Manager;
 * nothing in SubmissionHandler, RestApi, or the builder's Field Settings
 * panel needs to change to recognize it as subscription-capable (see
 * Gateway_Manager::supports_subscriptions()).
 *
 * Static, not instance, methods — matching every existing gateway class
 * (Stripe_Gateway::calculate_total(), Paypal_Gateway::create_order(), …
 * are all static already); PHP allows an interface to declare static
 * method signatures and enforces implementers match them, so this is a
 * real, checked contract, not just a documentation convention.
 */
interface Subscription_Gateway_Interface {

	/**
	 * Creates (or reuses) a gateway-side customer record to attach a
	 * subscription to. Returns the gateway's customer id as a string, or
	 * a WP_Error.
	 */
	public static function get_or_create_customer( $email, array $metadata = [] );

	/**
	 * Creates a recurring subscription for the given customer at the given
	 * amount/currency/interval, optionally with a free trial.
	 *
	 * @param string $customer_id   Gateway customer id from get_or_create_customer().
	 * @param float  $amount        Decimal amount per billing cycle (server-recomputed, never client-supplied).
	 * @param string $currency      Three-letter currency code.
	 * @param string $interval      'month' or 'year'.
	 * @param int    $trial_days    0 for no trial.
	 * @param array  $metadata      Arbitrary key/value pairs round-tripped onto the gateway's own object (form id, field id — used to verify the subscription actually belongs to this form later).
	 * @return array|\WP_Error Raw gateway subscription object, or an error.
	 */
	public static function create_subscription( $customer_id, $amount, $currency, $interval, $trial_days, array $metadata = [] );

	/**
	 * Cancels a subscription. `$at_period_end` true lets it keep serving
	 * out the current paid period before ending instead of stopping
	 * immediately.
	 *
	 * @return array|\WP_Error Raw gateway subscription object reflecting the new state, or an error.
	 */
	public static function cancel_subscription( $gateway_subscription_id, $at_period_end = false );

	/** Re-fetches the current state of a subscription from the gateway — the source of truth SubmissionHandler/webhook/reconciler all defer to rather than trusting anything client-supplied. */
	public static function retrieve_subscription( $gateway_subscription_id );
}
