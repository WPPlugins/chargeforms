<?php

namespace ChargeForms\Includes\Integrations;

use ChargeForms\Includes\Settings;
use ChargeForms\Includes\Api_Log;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Built-in CRM integration: upserts a HubSpot contact on every submission.
 * Same architecture as Mailchimp_Integration (a single site-wide Private
 * App token — Settings::get('hubspot_access_token') — per-form enable
 * toggle, WP-Cron retry on failure) and the same Contact_Field_Mapper
 * lookup for email/first-last name.
 *
 * Properties are deliberately limited to HubSpot's own built-in contact
 * properties (email, firstname, lastname) rather than an arbitrary custom-
 * property mapping UI — HubSpot rejects a write to any property that
 * doesn't already exist in the target portal, so mapping to anything
 * beyond these three guaranteed-to-exist ones would need a live property
 * list + UI this first version doesn't build, the same scope boundary
 * Mailchimp_Integration draws around FNAME/LNAME/EMAIL merge fields.
 */
class Hubspot_Integration extends Abstract_Integration {

	private static $pending_context = null;

	const RETRY_HOOK          = 'chargeforms_retry_hubspot';
	const MAX_ATTEMPTS        = 3;
	const RETRY_DELAY_SECONDS = 300;

	public static function boot() {
		add_action( self::RETRY_HOOK, [ __CLASS__, 'handle_retry' ], 10, 5 );
	}

	public function key(): string {
		return 'hubspot';
	}

	public function label(): string {
		return __( 'HubSpot', 'chargeforms' );
	}

	public function is_configured( array $settings ): bool {
		return ! empty( $settings['enabled'] ) && '' !== Settings::get( 'hubspot_access_token', '' );
	}

	public function process( array $values, array $form, int $entry_id, array $settings, $attempt = 1 ) {
		$token = Settings::get( 'hubspot_access_token', '' );

		$email = Contact_Field_Mapper::find_email( $form, $values );
		if ( '' === $email ) {
			Api_Log::log( 'hubspot', $form['id'], '', null, __( 'Skipped — no valid email value in this submission.', 'chargeforms' ) );
			return;
		}

		$name       = Contact_Field_Mapper::split_name( $form, $values );
		$properties = [];
		if ( ! empty( $name['first'] ) ) {
			$properties['firstname'] = $name['first'];
		}
		if ( ! empty( $name['last'] ) ) {
			$properties['lastname'] = $name['last'];
		}

		self::$pending_context = [ 'values' => $values, 'form' => $form, 'entry_id' => $entry_id, 'settings' => $settings, 'attempt' => $attempt ];

		$result = Hubspot_Client::upsert_contact( $token, $email, $properties );

		if ( is_wp_error( $result ) ) {
			$data = $result->get_error_data();
			Api_Log::log( 'hubspot', $form['id'], '/crm/v3/objects/contacts/batch/upsert', $data['status'] ?? null, $result->get_error_message() );
			$this->maybe_retry( $attempt );
			self::$pending_context = null;
			return;
		}

		Api_Log::log( 'hubspot', $form['id'], '/crm/v3/objects/contacts/batch/upsert', 200, __( 'Contact created/updated.', 'chargeforms' ) );
		self::$pending_context = null;
	}

	/** WP-Cron callback — same shape as Mailchimp_Integration::handle_retry(). */
	public static function handle_retry( $values, $form, $entry_id, $settings, $attempt ) {
		( new self() )->process( $values, $form, $entry_id, $settings, $attempt );
	}

	private function maybe_retry( $attempt ) {
		if ( ! self::$pending_context || $attempt >= self::MAX_ATTEMPTS ) {
			return;
		}
		$ctx = self::$pending_context;
		wp_schedule_single_event(
			time() + self::RETRY_DELAY_SECONDS,
			self::RETRY_HOOK,
			[ $ctx['values'], $ctx['form'], $ctx['entry_id'], $ctx['settings'], $ctx['attempt'] + 1 ]
		);
	}
}
