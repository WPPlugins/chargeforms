<?php

namespace ChargeForms\Includes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * A curated, static denylist of well-known temporary/throwaway inbox
 * domains — deliberately NOT an exhaustive list (there are tens of
 * thousands of these, new ones appear constantly, and a real-time lookup
 * service is a paid API this plugin has no business requiring). This
 * covers the handful of services spammers and lead-gen-form abusers
 * actually reach for in practice; a site that needs harder guarantees
 * should pair this with reCAPTCHA/hCaptcha/Turnstile (already real,
 * server-verified features — see SubmissionHandler::recaptcha_ok() etc.),
 * not rely on this list alone.
 */
class Disposable_Email_Domains {

	const DOMAINS = [
		'mailinator.com', 'guerrillamail.com', 'guerrillamail.info', 'guerrillamail.biz',
		'guerrillamail.de', 'guerrillamail.net', 'guerrillamail.org', 'sharklasers.com',
		'10minutemail.com', '10minutemail.net', '10minutemail.co.uk', 'temp-mail.org',
		'tempmail.com', 'temp-mail.io', 'tempmail.net', 'throwawaymail.com', 'yopmail.com',
		'yopmail.net', 'yopmail.fr', 'trashmail.com', 'trashmail.net', 'trash-mail.com',
		'getnada.com', 'maildrop.cc', 'mailnesia.com', 'mintemail.com', 'mohmal.com',
		'dispostable.com', 'fakeinbox.com', 'spamgourmet.com', 'moakt.com', 'emailondeck.com',
		'burnermail.io', 'mailcatch.com', 'mailsac.com', 'mytemp.email', 'tempinbox.com',
		'discard.email', 'discardmail.com', 'incognitomail.com', 'anonbox.net', 'jetable.org',
		'mailnull.com', 'nowmymail.com', 'spam4.me', 'tempmailo.com', 'inboxkitten.com',
		'crazymailing.com', '33mail.com', 'anonaddy.me',
	];

	/** True when $email's domain (case-insensitively) is a known disposable-inbox provider. Malformed input (no '@') is never treated as disposable — is_email() is the check responsible for rejecting a malformed address, this only judges the domain of an already-valid-shaped one. */
	public static function is_disposable( $email ) {
		$at = strrpos( (string) $email, '@' );
		if ( false === $at ) {
			return false;
		}
		$domain = strtolower( trim( substr( (string) $email, $at + 1 ) ) );
		return in_array( $domain, self::DOMAINS, true );
	}
}
