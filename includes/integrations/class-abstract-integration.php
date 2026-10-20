<?php

namespace ChargeForms\Includes\Integrations;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Base class every third-party integration extends. Concrete integrations
 * register themselves with Integration_Manager::register() and only need to
 * implement process(); the manager handles the submission hook, enabled/
 * disabled state, and per-form settings storage.
 */
abstract class Abstract_Integration {

	/** Unique key, e.g. 'slack', 'mailchimp', 'webhook'. Used as the settings key. */
	abstract public function key(): string;

	/** Human-readable name shown in the builder's Integrations tab. */
	abstract public function label(): string;

	/**
	 * Runs after a successful submission. $settings is this integration's
	 * saved config for the specific form (API key, target URL, field map…).
	 *
	 * @param array $values   Sanitized submitted field values, keyed by field id.
	 * @param array $form     The full form record (includes 'fields', 'settings').
	 * @param int   $entry_id The newly created entry's ID.
	 * @param array $settings This integration's config for this form.
	 */
	abstract public function process( array $values, array $form, int $entry_id, array $settings );

	/** Whether this integration has enough config to run for a given form. */
	public function is_configured( array $settings ): bool {
		return ! empty( $settings );
	}
}
