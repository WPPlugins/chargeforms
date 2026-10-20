<?php

namespace ChargeForms\Includes\Email;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Narrowly-scoped at-rest encryption for SMTP credentials — see
 * docs/SMTP_ARCHITECTURE.md §5. No suitable encryption helper exists
 * anywhere else in this codebase (checked: every other stored API
 * credential in Settings is plaintext), so this is a new, small service
 * rather than an extension of something that doesn't exist.
 *
 * AES-256-GCM via openssl — authenticated encryption, not just
 * confidentiality: `decrypt()` fails closed (returns '') if the
 * ciphertext was tampered with, not just if it's malformed.
 *
 * The key is derived from `wp_salt( 'auth' )`, not stored anywhere in the
 * database — WordPress core already treats this salt as a secret (it
 * signs auth cookies with it), so this doesn't introduce a new class of
 * secret-management problem, and it means credentials encrypted on one
 * site can never be decrypted after being copied to another site's
 * database (the salt differs), which is the correct, safe failure mode.
 */
class Credential_Cipher {

	const CIPHER = 'aes-256-gcm';

	/** Derives a stable 32-byte key from the site's own auth salt — never stored, recomputed every time. */
	private static function key() {
		return hash( 'sha256', wp_salt( 'auth' ) . '|chargeforms_smtp_credential', true );
	}

	/**
	 * @return string Empty string for empty input (never encrypts/stores
	 *                an empty password as ciphertext — callers treat ''
	 *                as "no password set", matching `password_configured`
	 *                being computed from truthiness elsewhere).
	 */
	public static function encrypt( $plaintext ) {
		if ( '' === (string) $plaintext ) {
			return '';
		}

		$iv  = random_bytes( 12 ); // GCM standard IV length.
		$tag = '';

		$ciphertext = openssl_encrypt( (string) $plaintext, self::CIPHER, self::key(), OPENSSL_RAW_DATA, $iv, $tag );

		if ( false === $ciphertext ) {
			return '';
		}

		return 'v1:' . base64_encode( $iv . $tag . $ciphertext ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- binary-safe storage encoding, not obfuscation.
	}

	/**
	 * Fails closed: any tampering, truncation, wrong-site ciphertext, or
	 * malformed input returns '' rather than throwing — a decrypt failure
	 * must never crash a settings-page load or a `wp_mail()` call. Callers
	 * that need to distinguish "no password" from "password present but
	 * undecryptable" should check the stored `password_encrypted` value's
	 * own truthiness first, which this class doesn't need to know about.
	 */
	public static function decrypt( $encoded ) {
		if ( '' === (string) $encoded || 0 !== strpos( $encoded, 'v1:' ) ) {
			return '';
		}

		$raw = base64_decode( substr( $encoded, 3 ), true );
		if ( false === $raw || strlen( $raw ) < 12 + 16 ) { // IV (12) + GCM tag (16) minimum.
			return '';
		}

		$iv         = substr( $raw, 0, 12 );
		$tag        = substr( $raw, 12, 16 );
		$ciphertext = substr( $raw, 28 );

		$plaintext = openssl_decrypt( $ciphertext, self::CIPHER, self::key(), OPENSSL_RAW_DATA, $iv, $tag );

		return false === $plaintext ? '' : $plaintext;
	}
}
