<?php

namespace ChargeForms\Includes\Email;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Configures WordPress's own PHPMailer instance for SMTP — see
 * docs/SMTP_ARCHITECTURE.md §2. Hooked onto the core `phpmailer_init`
 * action, WordPress's own supported integration point. A pure
 * configuration step: never constructs a second PHPMailer, never calls
 * `->send()` itself (see §10 — that's what prevents duplicate sends).
 *
 * No-ops completely when no enabled connection exists — every existing
 * `wp_mail()` call site keeps behaving exactly as it did before this
 * class existed.
 */
class Smtp_Transport {

	public static function boot() {
		add_action( 'phpmailer_init', [ __CLASS__, 'configure' ] );
	}

	/** @param \PHPMailer\PHPMailer\PHPMailer $phpmailer */
	public static function configure( $phpmailer ) {
		$connection = Smtp_Connection::get_default();
		if ( ! $connection ) {
			return; // No SMTP configured — leave WordPress's default mail transport untouched.
		}

		$phpmailer->isSMTP();
		$phpmailer->Host       = $connection['host'];
		$phpmailer->Port       = $connection['port'];
		$phpmailer->SMTPAuth   = ! empty( $connection['auth_enabled'] );
		$phpmailer->SMTPSecure = 'none' === $connection['encryption'] ? '' : $connection['encryption'];
		// PHPMailer's own flag for "no encryption" is a blank string, not
		// the literal word "none" — this connection's own stored value
		// stays 'none' (a real, named enum state the UI/REST need), this
		// is just the translation at the one place PHPMailer cares.
		$phpmailer->SMTPAutoTLS = 'tls' === $connection['encryption'];

		if ( $phpmailer->SMTPAuth ) {
			$phpmailer->Username = $connection['username'];
			$phpmailer->Password = Smtp_Connection::get_decrypted_password( $connection );
		}

		/*
		 * wp_mail() sets From/FromName itself (from the 'wp_mail_from'/
		 * 'wp_mail_from_name' filters, or its own wordpress@sitedomain
		 * default) BEFORE firing phpmailer_init — so anything set here
		 * runs last and wins. Force From Email (on by default, matching
		 * every other SMTP plugin's default) is what makes that
		 * overriding behavior a real, user-controlled feature rather
		 * than an accident of hook order: turning it off lets whatever
		 * wp_mail() call site — a WooCommerce order email, a different
		 * plugin's notification — keep specifying its own From address
		 * unmodified. Force Sender Name is independent of it: a site can
		 * force the address but still let each email choose its own
		 * display name, or vice versa.
		 */
		if ( ! empty( $connection['from_email'] ) && ! empty( $connection['force_from_email'] ) ) {
			$name = ( ! empty( $connection['force_from_name'] ) && ! empty( $connection['from_name'] ) )
				? $connection['from_name']
				: $phpmailer->FromName;
			$phpmailer->setFrom( $connection['from_email'], $name, false );
		}
		if ( ! empty( $connection['reply_to'] ) ) {
			$phpmailer->clearReplyTos();
			$phpmailer->addReplyTo( $connection['reply_to'] );
		}
		// Return-Path / envelope-from: without this, bounce and DMARC
		// alignment checks see whatever the server's default envelope
		// sender is (often the hosting account's address), not the
		// configured From — a common, real deliverability problem this
		// directly fixes when the two should match.
		if ( ! empty( $connection['from_email'] ) && ! empty( $connection['return_path_match_from'] ) ) {
			$phpmailer->Sender = $connection['from_email'];
		}
	}
}
