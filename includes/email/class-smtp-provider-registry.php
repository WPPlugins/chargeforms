<?php

namespace ChargeForms\Includes\Email;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Static, data-only provider presets — see docs/SMTP_ARCHITECTURE.md §7.
 * No provider-specific logic anywhere; every entry is just convenience
 * defaults that pre-fill the manual-entry form. None of this implies
 * OAuth support — every provider here is configured via plain SMTP
 * host/port/username/password, same as "Other SMTP".
 */
class Smtp_Provider_Registry {

	/** @return array<string,array> provider key => {label, host, port, encryption, auth_note, docs_url} */
	public static function all() {
		return [
			'custom' => [
				'label'      => __( 'Other SMTP', 'chargeforms' ),
				'host'       => '',
				'port'       => 587,
				'encryption' => 'tls',
				'auth_note'  => __( 'Enter your SMTP provider\'s host, port, and credentials manually.', 'chargeforms' ),
				'docs_url'   => '',
			],
			'gmail' => [
				'label'      => __( 'Gmail / Google Workspace', 'chargeforms' ),
				'host'       => 'smtp.gmail.com',
				'port'       => 587,
				'encryption' => 'tls',
				'auth_note'  => __( 'Google requires an App Password (not your normal account password) when 2-Step Verification is enabled — SMTP authentication with a regular password is disabled for most accounts.', 'chargeforms' ),
				'docs_url'   => 'https://support.google.com/mail/answer/185833',
			],
			'microsoft365' => [
				'label'      => __( 'Microsoft 365 / Outlook', 'chargeforms' ),
				'host'       => 'smtp.office365.com',
				'port'       => 587,
				'encryption' => 'tls',
				'auth_note'  => __( 'Microsoft is phasing out basic SMTP authentication for many tenants — if authentication fails, confirm SMTP AUTH is enabled for this mailbox in the Microsoft 365 admin center.', 'chargeforms' ),
				'docs_url'   => 'https://learn.microsoft.com/en-us/exchange/mail-flow-best-practices/how-to-set-up-a-multifunction-device-or-application-to-send-email-using-microsoft-365-or-office-365',
			],
			'ses' => [
				'label'      => __( 'Amazon SES', 'chargeforms' ),
				'host'       => 'email-smtp.us-east-1.amazonaws.com',
				'port'       => 587,
				'encryption' => 'tls',
				'auth_note'  => __( 'Use your SES SMTP credentials (not your AWS access key/secret directly) — generate them from the SES console. Update the host if your SES account is in a different AWS region.', 'chargeforms' ),
				'docs_url'   => 'https://docs.aws.amazon.com/ses/latest/dg/smtp-credentials.html',
			],
			'sendgrid' => [
				'label'      => __( 'SendGrid SMTP', 'chargeforms' ),
				'host'       => 'smtp.sendgrid.net',
				'port'       => 587,
				'encryption' => 'tls',
				'auth_note'  => __( 'Username is literally the string "apikey" — the password field is your SendGrid API key.', 'chargeforms' ),
				'docs_url'   => 'https://docs.sendgrid.com/for-developers/sending-email/getting-started-smtp',
			],
			'mailgun' => [
				'label'      => __( 'Mailgun SMTP', 'chargeforms' ),
				'host'       => 'smtp.mailgun.org',
				'port'       => 587,
				'encryption' => 'tls',
				'auth_note'  => __( 'Use the SMTP credentials shown for your sending domain in the Mailgun dashboard, not your Mailgun account login.', 'chargeforms' ),
				'docs_url'   => 'https://documentation.mailgun.com/en/latest/user_manual.html#sending-via-smtp',
			],
			'brevo' => [
				'label'      => __( 'Brevo SMTP', 'chargeforms' ),
				'host'       => 'smtp-relay.brevo.com',
				'port'       => 587,
				'encryption' => 'tls',
				'auth_note'  => __( 'Use the SMTP key generated under SMTP & API settings, not your Brevo account password.', 'chargeforms' ),
				'docs_url'   => 'https://help.brevo.com/hc/en-us/articles/209462765',
			],
			'postmark' => [
				'label'      => __( 'Postmark SMTP', 'chargeforms' ),
				'host'       => 'smtp.postmarkapp.com',
				'port'       => 587,
				'encryption' => 'tls',
				'auth_note'  => __( 'Username and password are both your Postmark Server API token — enter the same token in both fields.', 'chargeforms' ),
				'docs_url'   => 'https://postmarkapp.com/support/article/1002-what-are-the-smtp-settings-for-postmark',
			],
			'zoho' => [
				'label'      => __( 'Zoho SMTP', 'chargeforms' ),
				'host'       => 'smtp.zoho.com',
				'port'       => 587,
				'encryption' => 'tls',
				'auth_note'  => __( 'If two-factor authentication is enabled, generate an application-specific password rather than using your normal Zoho login.', 'chargeforms' ),
				'docs_url'   => 'https://www.zoho.com/mail/help/zoho-smtp.html',
			],
		];
	}

	public static function get( $key ) {
		$all = self::all();
		return $all[ $key ] ?? $all['custom'];
	}
}
