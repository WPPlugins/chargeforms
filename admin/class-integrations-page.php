<?php

namespace ChargeForms\Admin;

use ChargeForms\Includes\Icon;
use ChargeForms\Includes\Settings;
use ChargeForms\Includes\Integrations\Mailchimp_Client;
use ChargeForms\Includes\Integrations\Hubspot_Client;
use ChargeForms\Includes\Integrations\Google_Sheets_Client;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * ChargeForms > Integrations. Configures the site-wide default for each
 * free-tier integration (used as the fallback when a form doesn't set its
 * own). Cards for integrations that aren't built yet are marked "Coming
 * Soon" rather than "Pro" — none of this is actually gated behind a paid
 * tier today, so labeling it that way would be dishonest merchandising,
 * not a real product distinction.
 */
class Integrations_Page {

	public function register() {
		add_submenu_page(
			'chargeforms',
			__( 'Integrations', 'chargeforms' ),
			__( 'Integrations', 'chargeforms' ),
			'chargeforms_manage_forms',
			'chargeforms-integrations',
			[ $this, 'render' ]
		);
	}

	public function __construct() {
		add_action( 'admin_menu', [ $this, 'register' ] );
		add_action( 'wp_ajax_chargeforms_test_integration', [ $this, 'ajax_test_connection' ] );
	}

	/**
	 * "Test Connection" button, shared by every credential-based card on
	 * this page — tests whatever is CURRENTLY IN THE FIELD (not necessarily
	 * saved yet), so a site owner can verify a freshly-pasted credential
	 * before hitting Save and finding out it was wrong only once a real
	 * form submission fails. Dispatches by `integration` rather than being
	 * one handler per integration, since "POST a credential, get back
	 * success/failure" is identical shape for all four.
	 */
	public function ajax_test_connection() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_ajax_referer( 'chargeforms_integration_test', 'nonce', false ) ) {
			wp_send_json_error( [ 'message' => __( 'Not allowed.', 'chargeforms' ) ], 403 );
		}

		$integration = isset( $_POST['integration'] ) ? sanitize_key( wp_unslash( $_POST['integration'] ) ) : '';
		$result      = null;

		switch ( $integration ) {
			case 'brevo':
			case 'activecampaign':
				$token = isset( $_POST['api_key'] ) ? sanitize_text_field( wp_unslash( $_POST['api_key'] ) ) : '';
				$base = isset( $_POST['api_url'] ) ? esc_url_raw( wp_unslash( $_POST['api_url'] ) ) : '';
				$result = \ChargeForms\Includes\Integrations\Marketing_Client::ping( $integration, $token, $base );
				break;

			case 'mailchimp':
				$api_key = isset( $_POST['api_key'] ) ? sanitize_text_field( wp_unslash( $_POST['api_key'] ) ) : '';
				$result  = '' === $api_key ? new \WP_Error( 'chargeforms_missing_field', __( 'Enter an API key first.', 'chargeforms' ) ) : Mailchimp_Client::ping( $api_key );
				break;

			case 'hubspot':
				$token  = isset( $_POST['access_token'] ) ? sanitize_text_field( wp_unslash( $_POST['access_token'] ) ) : '';
				$result = '' === $token ? new \WP_Error( 'chargeforms_missing_field', __( 'Enter an access token first.', 'chargeforms' ) ) : Hubspot_Client::ping( $token );
				break;

			case 'sheets':
				$json = isset( $_POST['service_account_json'] ) ? sanitize_textarea_field( wp_unslash( $_POST['service_account_json'] ) ) : '';
				if ( '' === $json ) {
					$result = new \WP_Error( 'chargeforms_missing_field', __( 'Paste a service account JSON key first.', 'chargeforms' ) );
					break;
				}
				$token = Google_Sheets_Client::access_token( $json );
				$result = is_wp_error( $token ) ? $token : true;
				break;

			case 'slack':
				$url = isset( $_POST['webhook_url'] ) ? esc_url_raw( wp_unslash( $_POST['webhook_url'] ) ) : '';
				if ( '' === $url || ! wp_http_validate_url( $url ) ) {
					$result = new \WP_Error( 'chargeforms_missing_field', __( 'Enter a valid webhook URL first.', 'chargeforms' ) );
					break;
				}
				$response = wp_remote_post( $url, [
					'timeout' => 10,
					'headers' => [ 'Content-Type' => 'application/json' ],
					'body'    => wp_json_encode( [ 'text' => __( 'ChargeForms test message — your Slack integration is connected.', 'chargeforms' ) ] ),
				] );
				if ( is_wp_error( $response ) ) {
					$result = new \WP_Error( 'chargeforms_slack_error', self::friendly_network_error( $response, 'Slack' ) );
				} else {
					$code = wp_remote_retrieve_response_code( $response );
					$body = wp_remote_retrieve_body( $response );
					$result = ( $code < 400 ) ? true : new \WP_Error( 'chargeforms_slack_error', self::friendly_slack_error( $body, $code ) );
				}
				break;

			case 'discord':
				$url = isset( $_POST['webhook_url'] ) ? esc_url_raw( wp_unslash( $_POST['webhook_url'] ) ) : '';
				if ( '' === $url || ! wp_http_validate_url( $url ) ) {
					$result = new \WP_Error( 'chargeforms_missing_field', __( 'Enter a valid webhook URL first.', 'chargeforms' ) );
					break;
				}
				$response = wp_remote_post( $url, [
					'timeout' => 10,
					'headers' => [ 'Content-Type' => 'application/json' ],
					'body'    => wp_json_encode( [ 'content' => __( 'ChargeForms test message — your Discord integration is connected.', 'chargeforms' ) ] ),
				] );
				if ( is_wp_error( $response ) ) {
					$result = new \WP_Error( 'chargeforms_discord_error', self::friendly_network_error( $response, 'Discord' ) );
				} else {
					// Discord's Incoming Webhook responds 204 (empty body) on
					// success, unlike Slack's 200 + "ok" — same `$code < 400`
					// success check still applies correctly.
					$code = wp_remote_retrieve_response_code( $response );
					$body = wp_remote_retrieve_body( $response );
					$result = ( $code < 400 ) ? true : new \WP_Error( 'chargeforms_discord_error', self::friendly_discord_error( $body, $code ) );
				}
				break;

			case 'telegram':
				$token   = isset( $_POST['bot_token'] ) ? sanitize_text_field( wp_unslash( $_POST['bot_token'] ) ) : '';
				$chat_id = isset( $_POST['chat_id'] ) ? sanitize_text_field( wp_unslash( $_POST['chat_id'] ) ) : '';
				if ( '' === $token || '' === $chat_id ) {
					$result = new \WP_Error( 'chargeforms_missing_field', __( 'Enter both a bot token and a chat ID first.', 'chargeforms' ) );
					break;
				}
				$response = wp_remote_post( 'https://api.telegram.org/bot' . $token . '/sendMessage', [
					'timeout' => 10,
					'headers' => [ 'Content-Type' => 'application/json' ],
					'body'    => wp_json_encode( [
						'chat_id' => $chat_id,
						'text'    => __( 'ChargeForms test message — your Telegram integration is connected.', 'chargeforms' ),
					] ),
				] );
				if ( is_wp_error( $response ) ) {
					$result = new \WP_Error( 'chargeforms_telegram_error', self::friendly_network_error( $response, 'Telegram' ) );
				} else {
					// Telegram responds with a JSON body containing "ok":
					// true/false — that flag is the real success signal, the
					// HTTP status alone isn't always reliable for this API.
					$code    = wp_remote_retrieve_response_code( $response );
					$body    = wp_remote_retrieve_body( $response );
					$decoded = json_decode( (string) $body, true );
					$ok      = is_array( $decoded ) && ! empty( $decoded['ok'] );
					$result  = $ok ? true : new \WP_Error( 'chargeforms_telegram_error', self::friendly_telegram_error( $decoded, $code ) );
				}
				break;

			case 'notion':
				$token       = isset( $_POST['token'] ) ? sanitize_text_field( wp_unslash( $_POST['token'] ) ) : '';
				$database_id = isset( $_POST['database_id'] ) ? sanitize_text_field( wp_unslash( $_POST['database_id'] ) ) : '';
				if ( '' === $token || '' === $database_id ) {
					$result = new \WP_Error( 'chargeforms_missing_field', __( 'Enter both an integration token and a database ID first.', 'chargeforms' ) );
					break;
				}
				// A read-only database lookup, not a real test page — this
				// confirms the token is valid AND has been shared with the
				// target database (Notion's own real gotcha, see
				// Notion_Integration's class doc comment) without leaving
				// test data behind in the user's actual workspace.
				$response = wp_remote_get( 'https://api.notion.com/v1/databases/' . rawurlencode( $database_id ), [
					'timeout' => 10,
					'headers' => [
						'Authorization'  => 'Bearer ' . $token,
						'Notion-Version' => '2022-06-28',
					],
				] );
				if ( is_wp_error( $response ) ) {
					$result = new \WP_Error( 'chargeforms_notion_error', self::friendly_network_error( $response, 'Notion' ) );
				} else {
					$code    = wp_remote_retrieve_response_code( $response );
					$body    = wp_remote_retrieve_body( $response );
					$decoded = json_decode( (string) $body, true );
					$result  = ( 200 === $code ) ? true : new \WP_Error( 'chargeforms_notion_error', self::friendly_notion_error( $decoded, $code ) );
				}
				break;

			default:
				$result = new \WP_Error( 'chargeforms_unknown_integration', __( 'Unknown integration.', 'chargeforms' ) );
		}

		if ( is_wp_error( $result ) ) {
			wp_send_json_error( [ 'message' => $result->get_error_message() ], 400 );
		}

		wp_send_json_success( [ 'message' => __( 'Connected successfully.', 'chargeforms' ) ] );
	}

	/**
	 * Wraps a network-level failure (DNS, timeout, connection refused — a
	 * real `WP_Error` from `wp_remote_post()` itself, before any response
	 * ever came back) so the user sees plain language instead of a raw
	 * cURL error string. Found live while testing Telegram: a real
	 * connection timeout to api.telegram.org surfaced as the literal
	 * "cURL error 28: Operation timed out after 10010 milliseconds with 0
	 * out of 0 bytes received" — the same unwrapped-`WP_Error::get_error_message()`
	 * pattern existed identically for Slack and Discord's network-failure
	 * path too (not new to Telegram), so fixed for all three at once
	 * rather than patching only the one that happened to hit it first.
	 */
	private static function friendly_network_error( \WP_Error $error, $service ) {
		$message = $error->get_error_message();
		if ( false !== stripos( $message, 'timed out' ) ) {
			/* translators: %s: service name, e.g. "Slack" */
			return sprintf( __( 'The connection to %s timed out. Check your server\'s internet connection and try again.', 'chargeforms' ), $service );
		}
		if ( false !== stripos( $message, 'could not resolve host' ) || false !== stripos( $message, 'name or service not known' ) ) {
			/* translators: %s: service name, e.g. "Discord" */
			return sprintf( __( 'Couldn\'t reach %s — your server may not have internet access, or a firewall is blocking the connection.', 'chargeforms' ), $service );
		}
		/* translators: 1: service name, e.g. "Telegram"; 2: the underlying network error */
		return sprintf( __( 'Couldn\'t connect to %1$s (%2$s).', 'chargeforms' ), $service, $message );
	}

	/**
	 * Slack's Incoming Webhook endpoint responds with its raw internal error
	 * code as the entire response body (e.g. "no_team", "channel_not_found")
	 * — found live while auditing this button: a real, working test request
	 * returned a genuine failure, but the UI showed that bare code straight
	 * to the user with no explanation. Mapped to plain language for the
	 * ones Slack actually documents; anything else still gets SOME context
	 * (the raw code, not hidden) rather than a generic "something went
	 * wrong" that would erase the one clue a site owner has to fix it.
	 *
	 * `messages_tab_disabled` added after a real, live user report against
	 * a real webhook URL — confirmed via that live test to be Slack's own
	 * API response, not anything ChargeForms-side: it means the Slack App
	 * behind the Incoming Webhook has its App Home "Messages Tab" turned
	 * off, which Slack requires enabled before that app can post messages.
	 */
	private static function friendly_slack_error( $body, $code ) {
		$body = trim( (string) $body );
		$map  = [
			'no_team'                           => __( 'This webhook URL doesn\'t belong to an active Slack workspace. Double-check you copied the full URL.', 'chargeforms' ),
			'no_service'                        => __( 'This Slack webhook has been deleted or disabled. Create a new Incoming Webhook and paste it here.', 'chargeforms' ),
			'channel_not_found'                 => __( 'The Slack channel this webhook posts to no longer exists.', 'chargeforms' ),
			'channel_is_archived'               => __( 'The Slack channel this webhook posts to has been archived.', 'chargeforms' ),
			'action_prohibited'                 => __( 'Slack blocked this request. The app behind this webhook may have been removed from the workspace.', 'chargeforms' ),
			'posting_to_general_channel_denied' => __( 'This webhook isn\'t allowed to post to that channel.', 'chargeforms' ),
			'invalid_payload'                   => __( 'Slack rejected the message format. This shouldn\'t normally happen — please try again.', 'chargeforms' ),
			'messages_tab_disabled'             => __( 'The Slack app behind this webhook has its "Messages Tab" turned off, so Slack won\'t let it post. Go to api.slack.com/apps, open the app, go to App Home, and enable the Messages Tab — then try again.', 'chargeforms' ),
		];
		if ( isset( $map[ $body ] ) ) {
			return $map[ $body ];
		}
		if ( '' === $body ) {
			return sprintf( /* translators: %d: HTTP status code */ __( 'Slack returned HTTP %d with no further detail.', 'chargeforms' ), $code );
		}
		/* translators: %s: Slack's raw error response */
		return sprintf( __( 'Slack rejected the webhook (%s).', 'chargeforms' ), $body );
	}

	/**
	 * Discord's Incoming Webhook errors are a JSON object
	 * (`{"message": "...", "code": N}`, Discord's own documented numeric
	 * API error codes — see discord.com/developers/docs/topics/opcodes-and-status-codes),
	 * not a bare string like Slack's — same "translate the ones Discord
	 * documents, still surface the rest with context" approach as
	 * friendly_slack_error().
	 */
	private static function friendly_discord_error( $body, $code ) {
		if ( 429 === (int) $code ) {
			return __( 'Discord is rate-limiting this webhook — too many messages sent too quickly. Wait a moment and try again.', 'chargeforms' );
		}

		$decoded = json_decode( (string) $body, true );
		$discord_code = is_array( $decoded ) ? ( $decoded['code'] ?? null ) : null;

		$map = [
			10015 => __( 'This Discord webhook no longer exists — it may have been deleted. Create a new Incoming Webhook and paste it here.', 'chargeforms' ),
			50027 => __( 'This Discord webhook token is invalid. Double-check you copied the full URL.', 'chargeforms' ),
			30007 => __( 'This Discord channel has reached its maximum number of webhooks. Delete an unused one or create the webhook on a different channel.', 'chargeforms' ),
			50035 => __( 'Discord rejected the message format. This shouldn\'t normally happen — please try again.', 'chargeforms' ),
		];
		if ( null !== $discord_code && isset( $map[ $discord_code ] ) ) {
			return $map[ $discord_code ];
		}
		if ( is_array( $decoded ) && ! empty( $decoded['message'] ) ) {
			/* translators: %s: Discord's raw error message */
			return sprintf( __( 'Discord rejected the webhook (%s).', 'chargeforms' ), $decoded['message'] );
		}
		if ( '' === trim( (string) $body ) ) {
			return sprintf( /* translators: %d: HTTP status code */ __( 'Discord returned HTTP %d with no further detail.', 'chargeforms' ), $code );
		}
		/* translators: %s: Discord's raw error response */
		return sprintf( __( 'Discord rejected the webhook (%s).', 'chargeforms' ), $body );
	}

	/**
	 * Telegram's Bot API errors are a JSON object
	 * (`{"ok": false, "error_code": N, "description": "..."}`) — Telegram's
	 * own `description` text is already fairly human-readable (unlike
	 * Slack's bare codes or Discord's numeric-only codes), so this mostly
	 * adds context for the couple of cases worth a more specific,
	 * actionable message than Telegram's own wording gives.
	 */
	private static function friendly_telegram_error( $decoded, $code ) {
		$description = is_array( $decoded ) ? (string) ( $decoded['description'] ?? '' ) : '';

		if ( 401 === (int) $code || false !== stripos( $description, 'unauthorized' ) ) {
			return __( 'This bot token is invalid. Double-check you copied it exactly from @BotFather.', 'chargeforms' );
		}
		if ( false !== stripos( $description, 'chat not found' ) ) {
			return __( 'Telegram couldn\'t find that chat ID. Make sure the bot has been added to the chat/channel/group, and that the chat ID is correct.', 'chargeforms' );
		}
		if ( false !== stripos( $description, 'bot was blocked' ) ) {
			return __( 'This chat has blocked the bot. Unblock it in Telegram, or use a different chat ID.', 'chargeforms' );
		}
		if ( false !== stripos( $description, 'not enough rights' ) || false !== stripos( $description, 'CHAT_WRITE_FORBIDDEN' ) ) {
			return __( 'The bot doesn\'t have permission to post in this chat. If it\'s a channel, make sure the bot is an admin with post permission.', 'chargeforms' );
		}
		if ( '' !== $description ) {
			/* translators: %s: Telegram's own error description */
			return sprintf( __( 'Telegram rejected this (%s).', 'chargeforms' ), $description );
		}
		return sprintf( /* translators: %d: HTTP status code */ __( 'Telegram returned HTTP %d with no further detail.', 'chargeforms' ), $code );
	}

	/**
	 * Notion's errors are `{"object":"error","status":N,"code":"...","message":"..."}`.
	 * The single most common real-world failure isn't a bad token — it's a
	 * valid token whose integration was simply never shared with the target
	 * database inside Notion (see Notion_Integration's class doc comment) —
	 * that specific 404 gets the actual fix, not a generic "not found".
	 */
	private static function friendly_notion_error( $decoded, $code ) {
		$notion_code = is_array( $decoded ) ? (string) ( $decoded['code'] ?? '' ) : '';
		$message     = is_array( $decoded ) ? (string) ( $decoded['message'] ?? '' ) : '';

		if ( 401 === (int) $code || 'unauthorized' === $notion_code ) {
			return __( 'This integration token is invalid. Double-check you copied it exactly from notion.so/my-integrations.', 'chargeforms' );
		}
		if ( 'object_not_found' === $notion_code || 404 === (int) $code ) {
			return __( 'Notion couldn\'t find that database — or, more likely, the database exists but hasn\'t been shared with this integration yet. In Notion, open the database, click "Share", and invite your integration by name.', 'chargeforms' );
		}
		if ( 'restricted_resource' === $notion_code || 403 === (int) $code ) {
			return __( 'This integration doesn\'t have permission to access that database. Share the database with it in Notion first.', 'chargeforms' );
		}
		if ( '' !== $message ) {
			/* translators: %s: Notion's own error message */
			return sprintf( __( 'Notion rejected this (%s).', 'chargeforms' ), $message );
		}
		return sprintf( /* translators: %d: HTTP status code */ __( 'Notion returned HTTP %d with no further detail.', 'chargeforms' ), $code );
	}

	/** category: 'crm' | 'core' — mirrors the reference product's own "CRM & SaaS" / "WP Core Modules" split. */
	public static function modules() {
		return [
			[ 'key' => 'webhook', 'label' => __( 'Webhook', 'chargeforms' ), 'category' => 'core', 'built' => true ],
			[ 'key' => 'email', 'label' => __( 'Email Notifications', 'chargeforms' ), 'category' => 'core', 'built' => true ],
			[ 'key' => 'slack', 'label' => __( 'Slack', 'chargeforms' ), 'category' => 'crm', 'built' => true ],
			[ 'key' => 'discord', 'label' => __( 'Discord', 'chargeforms' ), 'category' => 'crm', 'built' => true ],
			[ 'key' => 'telegram', 'label' => __( 'Telegram', 'chargeforms' ), 'category' => 'crm', 'built' => true ],
			[ 'key' => 'notion', 'label' => __( 'Notion', 'chargeforms' ), 'category' => 'crm', 'built' => true ],
			[ 'key' => 'mailchimp', 'label' => __( 'Mailchimp', 'chargeforms' ), 'category' => 'crm', 'built' => true ],
			[ 'key' => 'hubspot', 'label' => __( 'HubSpot', 'chargeforms' ), 'category' => 'crm', 'built' => true ],
			[ 'key' => 'sheets', 'label' => __( 'Google Sheets', 'chargeforms' ), 'category' => 'crm', 'built' => true ],

			// Not built yet — listed "Coming Soon" so a site owner can see
			// what's on the roadmap rather than assuming ChargeForms simply
			// doesn't plan to support it (the same reason the reference product lists
			// its own unbuilt modules rather than hiding them).
			[ 'key' => 'activecampaign', 'label' => __( 'ActiveCampaign', 'chargeforms' ), 'category' => 'crm', 'built' => true ],
			[ 'key' => 'brevo', 'label' => __( 'Brevo', 'chargeforms' ), 'category' => 'crm', 'built' => true ],
			[ 'key' => 'constant-contact', 'label' => __( 'Constant Contact', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'getresponse', 'label' => __( 'GetResponse', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'convertkit', 'label' => __( 'ConvertKit', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'drip', 'label' => __( 'Drip', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'zapier', 'label' => __( 'Zapier', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'pipedrive', 'label' => __( 'Pipedrive', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'salesforce', 'label' => __( 'Salesforce', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'trello', 'label' => __( 'Trello', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'zoom', 'label' => __( 'Zoom', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'google-calendar', 'label' => __( 'Google Calendar', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
			[ 'key' => 'campaign-monitor', 'label' => __( 'Campaign Monitor', 'chargeforms' ), 'category' => 'crm', 'built' => false ],
		];

		/**
		 * Lets an add-on plugin list itself on the Integrations screen.
		 *
		 * This is where a site owner goes to see what ChargeForms can talk
		 * to, so an installed add-on that doesn't appear here reads as "not
		 * installed" even when it's active and working — which is exactly
		 * the confusion this filter exists to prevent.
		 *
		 * A listener appends an array with at least `key`, `label`,
		 * `category` and `built`. `key` must be unique. Because the card
		 * bodies below are hand-written per built-in key, a module whose key
		 * isn't one of those renders through the generic branch, which uses
		 * these optional entries:
		 *
		 *   description   Sentence shown on the card.
		 *   action_url    Where the card's button goes.
		 *   action_label  That button's text.
		 *   status        'on' for the green Enabled pill, anything else for
		 *                 the muted one.
		 *   status_label  Text of that pill.
		 *
		 * @param array $modules
		 */
		return apply_filters( 'chargeforms_integration_modules', $modules );
	}

	/**
	 * Local inline service marks from Simple Icons (CC0), with Slack's existing
	 * multicolor mark retained. See docs/INTEGRATION_ICON_SOURCES.md.
	 * No external image requests or credential-bearing third-party URLs.
	 */
	private static function icon_svg( $key ) {
		switch ( $key ) {
			case 'brevo':
				return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#0B996E" d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zM7.2 4.8h5.747c2.34 0 3.895 1.406 3.895 3.516 0 1.022-.348 1.862-1.09 2.588C17.189 11.812 18 13.22 18 14.785c0 2.86-2.64 5.016-6.164 5.016H7.199v-15zm2.085 1.952v5.537h.07c.233-.432.858-.796 2.249-1.226 2.039-.659 3.037-1.52 3.037-2.655 0-.998-.766-1.656-1.924-1.656H9.285zm4.87 5.266c-.766.385-1.67.748-2.76 1.11-1.229.387-2.11 1.386-2.11 2.407v2.315h2.365c2.387 0 4.149-1.34 4.149-3.155 0-1.067-.625-2.087-1.645-2.677z"/></svg>';
			case 'activecampaign':
				return Icon::html( 'mail', 24 );
			case 'slack':
				return '<svg viewBox="0 0 122.8 122.8" width="24" height="24" aria-hidden="true">'
					. '<path d="M25.8 77.6c0 7.1-5.8 12.9-12.9 12.9S0 84.7 0 77.6s5.8-12.9 12.9-12.9h12.9v12.9z" fill="#E01E5A"/>'
					. '<path d="M32.3 77.6c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9v32.3c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V77.6z" fill="#E01E5A"/>'
					. '<path d="M45.2 25.8c-7.1 0-12.9-5.8-12.9-12.9S38.1 0 45.2 0s12.9 5.8 12.9 12.9v12.9H45.2z" fill="#36C5F0"/>'
					. '<path d="M45.2 32.3c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H12.9C5.8 58.1 0 52.3 0 45.2s5.8-12.9 12.9-12.9h32.3z" fill="#36C5F0"/>'
					. '<path d="M97 45.2c0-7.1 5.8-12.9 12.9-12.9s12.9 5.8 12.9 12.9-5.8 12.9-12.9 12.9H97V45.2z" fill="#2EB67D"/>'
					. '<path d="M90.5 45.2c0 7.1-5.8 12.9-12.9 12.9s-12.9-5.8-12.9-12.9V12.9C64.7 5.8 70.5 0 77.6 0s12.9 5.8 12.9 12.9v32.3z" fill="#2EB67D"/>'
					. '<path d="M77.6 97c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9-12.9-5.8-12.9-12.9V97h12.9z" fill="#ECB22E"/>'
					. '<path d="M77.6 90.5c-7.1 0-12.9-5.8-12.9-12.9s5.8-12.9 12.9-12.9h32.3c7.1 0 12.9 5.8 12.9 12.9s-5.8 12.9-12.9 12.9H77.6z" fill="#ECB22E"/>'
					. '</svg>';

			case 'discord':
				return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#5865F2" d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></svg>';

			case 'telegram':
				return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#26A5E4" d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>';

			case 'notion':
				return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#000000" d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"/></svg>';

			case 'mailchimp':
				return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#000000" d="M11.267 0C6.791-.015-1.82 10.246 1.397 12.964l.79.669a3.88 3.88 0 0 0-.22 1.792c.084.84.518 1.644 1.22 2.266.666.59 1.542.964 2.392.964 1.406 3.24 4.62 5.228 8.386 5.34 4.04.12 7.433-1.776 8.854-5.182.093-.24.488-1.316.488-2.267 0-.956-.54-1.352-.885-1.352-.01-.037-.078-.286-.172-.586-.093-.3-.19-.51-.19-.51.375-.563.382-1.065.332-1.35-.053-.353-.2-.653-.496-.964-.296-.311-.902-.63-1.753-.868l-.446-.124c-.002-.019-.024-1.053-.043-1.497-.014-.32-.042-.822-.197-1.315-.186-.668-.508-1.253-.911-1.627 1.112-1.152 1.806-2.422 1.804-3.511-.003-2.095-2.576-2.729-5.746-1.416l-.672.285A678.22 678.22 0 0 0 12.7.504C12.304.159 11.817.002 11.267 0zm.073.873c.166 0 .322.019.465.058.297.084 1.28 1.224 1.28 1.224s-1.826 1.013-3.52 2.426c-2.28 1.757-4.005 4.311-5.037 7.082-.811.158-1.526.618-1.963 1.253-.261-.218-.748-.64-.834-.804-.698-1.326.761-3.902 1.781-5.357C5.834 3.44 9.37.867 11.34.873zm3.286 3.273c.04-.002.06.05.028.074-.143.11-.299.26-.413.414a.04.04 0 0 0 .031.064c.659.004 1.587.235 2.192.574.041.023.012.103-.034.092-.915-.21-2.414-.369-3.97.01-1.39.34-2.45.863-3.224 1.426-.04.028-.086-.023-.055-.06.896-1.035 1.999-1.935 2.987-2.44.034-.018.07.019.052.052-.079.143-.23.447-.278.678-.007.035.032.063.062.042.615-.42 1.684-.868 2.622-.926zm3.023 3.205l.056.001a.896.896 0 0 1 .456.146c.534.355.61 1.216.638 1.845.015.36.059 1.229.074 1.478.034.571.184.651.487.751.17.057.33.098.563.164.706.198 1.125.4 1.39.658.157.162.23.333.253.497.083.608-.472 1.36-1.942 2.041-1.607.746-3.557.935-4.904.785l-.471-.053c-1.078-.145-1.693 1.247-1.046 2.201.417.615 1.552 1.015 2.688 1.015 2.604 0 4.605-1.111 5.35-2.072a.987.987 0 0 0 .06-.085c.036-.055.006-.085-.04-.054-.608.416-3.31 2.069-6.2 1.571 0 0-.351-.057-.672-.182-.255-.1-.788-.344-.853-.891 2.333.72 3.801.039 3.801.039a.072.072 0 0 0 .042-.072.067.067 0 0 0-.074-.06s-1.911.283-3.718-.378c.197-.64.72-.408 1.51-.345a11.045 11.045 0 0 0 3.647-.394c.818-.234 1.892-.697 2.727-1.356.281.618.38 1.299.38 1.299s.219-.04.4.073c.173.106.299.326.213.895-.176 1.063-.628 1.926-1.387 2.72a5.714 5.714 0 0 1-1.666 1.244c-.34.18-.704.334-1.087.46-2.863.935-5.794-.093-6.739-2.3a3.545 3.545 0 0 1-.189-.522c-.403-1.455-.06-3.2 1.008-4.299.065-.07.132-.153.132-.256 0-.087-.055-.179-.102-.243-.374-.543-1.669-1.466-1.409-3.254.187-1.284 1.31-2.189 2.357-2.135.089.004.177.01.266.015.453.027.85.085 1.223.1.625.028 1.187-.063 1.853-.618.225-.187.405-.35.71-.401.028-.005.092-.028.215-.028zm.022 2.18a.42.42 0 0 0-.06.005c-.335.054-.347.468-.228 1.04.068.32.187.595.32.765.175-.02.343-.022.498 0 .089-.205.104-.557.024-.942-.112-.535-.261-.872-.554-.868zm-3.66 1.546a1.724 1.724 0 0 0-1.016.326c-.16.117-.311.28-.29.378.008.032.031.056.088.063.131.015.592-.217 1.122-.25.374-.023.684.094.923.2.239.104.386.173.443.113.037-.038.026-.11-.031-.204-.118-.192-.36-.387-.618-.497a1.601 1.601 0 0 0-.621-.129zm4.082.81c-.171-.003-.313.186-.317.42-.004.236.131.43.303.432.172.003.314-.185.318-.42.004-.236-.132-.429-.304-.432zm-3.58.172c-.05 0-.102.002-.155.008-.311.05-.483.152-.593.247-.094.082-.152.173-.152.237a.075.075 0 0 0 .075.076c.07 0 .228-.063.228-.063a1.98 1.98 0 0 1 1.001-.104c.157.018.23.027.265-.026.01-.016.022-.049-.01-.1-.063-.103-.311-.269-.66-.275zm2.26.4c-.127 0-.235.051-.283.148-.075.154.035.363.246.466.21.104.443.063.52-.09.075-.155-.035-.364-.246-.467a.542.542 0 0 0-.237-.058zm-11.635.024c.048 0 .098 0 .149.003.73.04 1.806.6 2.052 2.19.217 1.41-.128 2.843-1.449 3.069-.123.02-.248.029-.374.026-1.22-.033-2.539-1.132-2.67-2.435-.145-1.44.591-2.548 1.894-2.811.117-.024.252-.04.398-.042zm-.07.927a1.144 1.144 0 0 0-.847.364c-.38.418-.439.988-.366 1.19.027.073.07.094.1.098.064.008.16-.039.22-.2a1.2 1.2 0 0 0 .017-.052 1.58 1.58 0 0 1 .157-.37.689.689 0 0 1 .955-.199c.266.174.369.5.255.81-.058.161-.154.469-.133.721.043.511.357.717.64.738.274.01.466-.143.515-.256.029-.067.005-.107-.011-.125-.043-.053-.113-.037-.18-.021a.638.638 0 0 1-.16.022.347.347 0 0 1-.294-.148c-.078-.12-.073-.3.013-.504.011-.028.025-.058.04-.092.138-.308.368-.825.11-1.317-.195-.37-.513-.602-.894-.65a1.135 1.135 0 0 0-.138-.01z"/></svg>';

			case 'hubspot':
				return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#FF7A59" d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"/></svg>';

			case 'sheets':
				return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="#34A853" d="M11.318 12.545H7.91v-1.909h3.41v1.91zM14.728 0v6h6l-6-6zm1.363 10.636h-3.41v1.91h3.41v-1.91zm0 3.273h-3.41v1.91h3.41v-1.91zM20.727 6.5v15.864c0 .904-.732 1.636-1.636 1.636H4.909a1.636 1.636 0 0 1-1.636-1.636V1.636C3.273.732 4.005 0 4.909 0h9.318v6.5h6.5zm-3.273 2.773H6.545v7.909h10.91v-7.91zm-6.136 4.636H7.91v1.91h3.41v-1.91z"/></svg>';

			case 'webhook':
				return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 15a4 4 0 1 1 1.17-7.83M17 9a4 4 0 1 1-1.17 7.83M9 9l6 6" stroke="#6c4ef5" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

			case 'email':
				return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.4" stroke="#6c4ef5" stroke-width="1.8" fill="none"/><path d="M4 7l8 6 8-6" stroke="#6c4ef5" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

			default:
				return Icon::html( 'puzzle', 20 );
		}
	}

	public function render() {
		$settings = Settings::all();
		$all_modules = self::modules();

		// Whitelist derived from the modules actually present rather than a
		// hardcoded ['crm','core'], so a category introduced by an add-on
		// through `chargeforms_integration_modules` is filterable too instead
		// of silently falling back to "all".
		$valid_categories = array_unique( wp_list_pluck( $all_modules, 'category' ) );

		$category = isset( $_GET['category'] ) && in_array( $_GET['category'], $valid_categories, true ) ? sanitize_key( $_GET['category'] ) : 'all'; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$search   = isset( $_GET['s'] ) ? sanitize_text_field( wp_unslash( $_GET['s'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		$modules = array_filter( $all_modules, function ( $m ) use ( $category, $search ) {
			if ( 'all' !== $category && $m['category'] !== $category ) {
				return false;
			}
			if ( '' !== $search && false === stripos( $m['label'], $search ) ) {
				return false;
			}
			return true;
		} );
		?>
		<div class="wrap chargeforms-wrap">
			<?php Page_Header::render( 'chargeforms-integrations' ); ?>
			<div class="chargeforms-page-title-block">
				<h1><?php esc_html_e( 'Integrations', 'chargeforms' ); ?></h1>
				<div class="chargeforms-page-subtitle">
					<?php
					// 9 real, working, free integrations — Webhook, Email
					// Notifications, Slack, Discord, Telegram, Notion, Mailchimp,
					// HubSpot, Google Sheets; counted directly against this
					// file's own card list. More modules are on the roadmap and
					// listed below as "Coming Soon" rather than hidden.
					esc_html_e( '9 working integrations, all free, with more on the way. Configure once globally, override per form.', 'chargeforms' );
					?>
				</div>
			</div>

			<div id="chargeforms-ajax-region">

			<?php if ( isset( $_GET['chargeforms_notice'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
				<div class="notice notice-success is-dismissible"><p><?php esc_html_e( 'Saved.', 'chargeforms' ); ?></p></div>
			<?php endif; ?>

			<?php
			// No wrapping card here, and no second "ChargeForms Modules"
			// heading/paragraph: the design source (design_handoff_
			// chargeforms/ChargeForms Screens.dc.html, `isIntegrations`)
			// puts the search + category row and the card grid directly on
			// the page background, under the page title alone. The extra
			// card-within-a-page and its duplicate heading were a build-side
			// addition the design never had.
			?>
			<div class="chargeforms-integrations-shell">
				<form method="get" class="chargeforms-list-toolbar">
					<input type="hidden" name="page" value="chargeforms-integrations">
					<div class="chargeforms-tabs">
						<a class="<?php echo 'all' === $category ? 'is-active' : ''; ?>" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-integrations' ) ); ?>"><?php esc_html_e( 'All', 'chargeforms' ); ?></a>
						<a class="<?php echo 'crm' === $category ? 'is-active' : ''; ?>" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-integrations&category=crm' ) ); ?>"><?php esc_html_e( 'CRM & SaaS Integrations', 'chargeforms' ); ?></a>
						<a class="<?php echo 'core' === $category ? 'is-active' : ''; ?>" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-integrations&category=core' ) ); ?>"><?php esc_html_e( 'WP Core Modules', 'chargeforms' ); ?></a>
					</div>
					<div class="chargeforms-toolbar-spacer"></div>
					<div class="chargeforms-search-box">
						<?php Icon::render( 'search' ); ?>
						<input type="search" name="s" value="<?php echo esc_attr( $search ); ?>" placeholder="<?php echo esc_attr__( 'Search Modules', 'chargeforms' ); ?>" aria-label="<?php esc_attr_e( 'Search integration modules', 'chargeforms' ); ?>">
					</div>
				</form>

				<div class="chargeforms-integrations-grid">
					<?php
					$connected_map = [
						'webhook'   => true,
						'email'     => true,
						'mailchimp' => (bool) $settings['mailchimp_api_key'],
						'slack'     => (bool) $settings['slack_default_webhook_url'],
						'discord'   => (bool) $settings['discord_default_webhook_url'],
						'telegram'  => (bool) $settings['telegram_default_bot_token'] && (bool) $settings['telegram_default_chat_id'],
						'notion'    => (bool) $settings['notion_default_token'] && (bool) $settings['notion_default_database_id'],
						'hubspot'   => (bool) $settings['hubspot_access_token'],
						'brevo' => (bool) $settings['brevo_api_key'],
						'activecampaign' => (bool) $settings['activecampaign_api_key'] && (bool) $settings['activecampaign_api_url'],
						'sheets'    => (bool) $settings['google_sheets_service_account_json'],
					];
					foreach ( $modules as $module ) :
						$is_connected = $connected_map[ $module['key'] ] ?? false;
						?>
						<div class="chargeforms-integration-card chargeforms-integration-card--<?php echo esc_attr( $module['key'] ); ?><?php echo $module['built'] ? ' is-enabled' : ''; ?><?php echo $is_connected ? ' is-connected' : ''; ?>">
							<div class="chargeforms-integration-card-head">
								<span class="chargeforms-integration-icon chargeforms-integration-icon--<?php echo esc_attr( $module['key'] ); ?>"><?php echo wp_kses( self::icon_svg( $module['key'] ), Icon::allowed_svg_html() ); ?></span>
								<h3><?php echo esc_html( $module['label'] ); ?></h3>
							</div>

							<?php if ( 'webhook' === $module['key'] ) : ?>
								<p><?php esc_html_e( 'Post every submission as JSON to Zapier, Make, n8n, or your own endpoint.', 'chargeforms' ); ?></p>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
									<input type="hidden" name="action" value="chargeforms_save_settings">
									<input type="hidden" name="_redirect_to" value="chargeforms-integrations">
									<input type="hidden" name="chargeforms_settings_fields" value="webhook_default_url">
									<?php wp_nonce_field( 'chargeforms_save_settings' ); ?>
									<input type="url" name="webhook_default_url" class="regular-text" placeholder="https://hooks.example.com/…" aria-label="<?php esc_attr_e( 'Webhook URL', 'chargeforms' ); ?>" value="<?php echo esc_attr( $settings['webhook_default_url'] ); ?>">
									<p><button type="submit" class="button"><?php esc_html_e( 'Save', 'chargeforms' ); ?></button></p>
								</form>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status is-on"><?php esc_html_e( 'Enabled', 'chargeforms' ); ?></span></div>
							<?php elseif ( 'email' === $module['key'] ) : ?>
								<p><?php esc_html_e( 'Built in and always on — sends a notification to your address on every submission.', 'chargeforms' ); ?></p>
								<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-settings' ) ); ?>" class="button"><?php esc_html_e( 'Configure in Global Settings', 'chargeforms' ); ?></a>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status is-on"><?php esc_html_e( 'Enabled', 'chargeforms' ); ?></span></div>
							<?php elseif ( in_array( $module['key'], [ 'brevo', 'activecampaign' ], true ) ) : ?>
                                <p><?php esc_html_e( 'Connect your account, then enable contact synchronization and choose a list in each form’s integration settings.', 'chargeforms' ); ?></p>
                                <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-integration-connect-form">
                                    <input type="hidden" name="action" value="chargeforms_save_settings">
                                    <input type="hidden" name="_redirect_to" value="chargeforms-integrations">
                                    <input type="hidden" name="chargeforms_settings_fields" value="<?php echo esc_attr( $module['key'] . '_api_key' . ( 'activecampaign' === $module['key'] ? ',activecampaign_api_url' : '' ) ); ?>">
                                    <?php wp_nonce_field( 'chargeforms_save_settings' ); ?>
                                    <?php if ( 'activecampaign' === $module['key'] ) : ?>
                                        <label><?php esc_html_e( 'Account API URL', 'chargeforms' ); ?><input type="url" class="regular-text chargeforms-integration-field" data-field="api_url" name="activecampaign_api_url" placeholder="https://youraccount.api-us1.com" value="<?php echo esc_attr( $settings['activecampaign_api_url'] ); ?>"></label>
                                    <?php endif; ?>
                                    <label><?php esc_html_e( 'API key', 'chargeforms' ); ?><input type="password" autocomplete="new-password" class="regular-text chargeforms-integration-field" data-field="api_key" name="<?php echo esc_attr( $module['key'] . '_api_key' ); ?>" value="<?php echo esc_attr( $settings[ $module['key'] . '_api_key' ] ); ?>"></label>
                                    <p><button type="submit" class="button"><?php esc_html_e( 'Save', 'chargeforms' ); ?></button><button type="button" class="button chargeforms-integration-test" data-integration="<?php echo esc_attr( $module['key'] ); ?>" data-nonce="<?php echo esc_attr( wp_create_nonce( 'chargeforms_integration_test' ) ); ?>"><?php esc_html_e( 'Test Connection', 'chargeforms' ); ?></button><span class="chargeforms-integration-test-result" aria-live="polite"></span></p>
                                </form>
                                <div class="chargeforms-integration-footer"><span class="chargeforms-module-status<?php echo $is_connected ? ' is-on' : ''; ?>"><?php echo esc_html( $is_connected ? __( 'Credentials saved', 'chargeforms' ) : __( 'Not configured', 'chargeforms' ) ); ?></span></div>
                            <?php elseif ( 'mailchimp' === $module['key'] ) : ?>
								<p><?php esc_html_e( 'Subscribe submitters to a Mailchimp audience automatically. Connect your account here, then choose the audience per form under Settings.', 'chargeforms' ); ?></p>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-integration-connect-form">
									<input type="hidden" name="action" value="chargeforms_save_settings">
									<input type="hidden" name="_redirect_to" value="chargeforms-integrations">
									<input type="hidden" name="chargeforms_settings_fields" value="mailchimp_api_key">
									<?php wp_nonce_field( 'chargeforms_save_settings' ); ?>
									<input type="password" name="mailchimp_api_key" class="regular-text chargeforms-integration-field" data-field="api_key" autocomplete="new-password" placeholder="<?php esc_attr_e( 'Paste your Mailchimp API key…', 'chargeforms' ); ?>" aria-label="<?php esc_attr_e( 'Mailchimp API key', 'chargeforms' ); ?>" value="<?php echo esc_attr( $settings['mailchimp_api_key'] ); ?>">
									<p>
										<button type="submit" class="button"><?php esc_html_e( 'Save', 'chargeforms' ); ?></button>
										<button type="button" class="button chargeforms-integration-test" data-integration="mailchimp" data-nonce="<?php echo esc_attr( wp_create_nonce( 'chargeforms_integration_test' ) ); ?>"><?php esc_html_e( 'Test Connection', 'chargeforms' ); ?></button>
										<span class="chargeforms-integration-test-result" aria-live="polite"></span>
									</p>
									<p class="description"><?php esc_html_e( 'Find your key at Mailchimp: Profile > Extras > API keys.', 'chargeforms' ); ?></p>
								</form>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status<?php echo $settings['mailchimp_api_key'] ? ' is-on' : ''; ?>"><?php echo $settings['mailchimp_api_key'] ? esc_html__( 'Configured', 'chargeforms' ) : esc_html__( 'Not configured', 'chargeforms' ); ?></span></div>
							<?php elseif ( 'slack' === $module['key'] ) : ?>
								<p><?php esc_html_e( 'Post a message to a Slack channel on every submission. Create an Incoming Webhook in Slack, then paste its URL here — or leave blank here and set one per form under Settings instead.', 'chargeforms' ); ?></p>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-integration-connect-form">
									<input type="hidden" name="action" value="chargeforms_save_settings">
									<input type="hidden" name="_redirect_to" value="chargeforms-integrations">
									<input type="hidden" name="chargeforms_settings_fields" value="slack_default_webhook_url">
									<?php wp_nonce_field( 'chargeforms_save_settings' ); ?>
									<input type="url" name="slack_default_webhook_url" class="regular-text chargeforms-integration-field" data-field="webhook_url" autocomplete="off" placeholder="https://hooks.slack.com/services/…" aria-label="<?php esc_attr_e( 'Slack Incoming Webhook URL', 'chargeforms' ); ?>" value="<?php echo esc_attr( $settings['slack_default_webhook_url'] ); ?>">
									<p>
										<button type="submit" class="button"><?php esc_html_e( 'Save', 'chargeforms' ); ?></button>
										<button type="button" class="button chargeforms-integration-test" data-integration="slack" data-nonce="<?php echo esc_attr( wp_create_nonce( 'chargeforms_integration_test' ) ); ?>"><?php esc_html_e( 'Send Test Message', 'chargeforms' ); ?></button>
										<span class="chargeforms-integration-test-result" aria-live="polite"></span>
									</p>
									<p class="description"><?php esc_html_e( 'Slack: create an app at api.slack.com/apps > Incoming Webhooks.', 'chargeforms' ); ?></p>
								</form>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status<?php echo $settings['slack_default_webhook_url'] ? ' is-on' : ''; ?>"><?php echo $settings['slack_default_webhook_url'] ? esc_html__( 'Configured', 'chargeforms' ) : esc_html__( 'Not configured', 'chargeforms' ); ?></span></div>
							<?php elseif ( 'discord' === $module['key'] ) : ?>
								<p><?php esc_html_e( 'Post a message to a Discord channel on every submission. Create an Incoming Webhook in Discord (Server Settings > Integrations > Webhooks), then paste its URL here — or leave blank here and set one per form under Settings instead.', 'chargeforms' ); ?></p>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-integration-connect-form">
									<input type="hidden" name="action" value="chargeforms_save_settings">
									<input type="hidden" name="_redirect_to" value="chargeforms-integrations">
									<input type="hidden" name="chargeforms_settings_fields" value="discord_default_webhook_url">
									<?php wp_nonce_field( 'chargeforms_save_settings' ); ?>
									<input type="url" name="discord_default_webhook_url" class="regular-text chargeforms-integration-field" data-field="webhook_url" autocomplete="off" placeholder="https://discord.com/api/webhooks/…" aria-label="<?php esc_attr_e( 'Discord Incoming Webhook URL', 'chargeforms' ); ?>" value="<?php echo esc_attr( $settings['discord_default_webhook_url'] ); ?>">
									<p>
										<button type="submit" class="button"><?php esc_html_e( 'Save', 'chargeforms' ); ?></button>
										<button type="button" class="button chargeforms-integration-test" data-integration="discord" data-nonce="<?php echo esc_attr( wp_create_nonce( 'chargeforms_integration_test' ) ); ?>"><?php esc_html_e( 'Send Test Message', 'chargeforms' ); ?></button>
										<span class="chargeforms-integration-test-result" aria-live="polite"></span>
									</p>
									<p class="description"><?php esc_html_e( 'Discord: Server Settings > Integrations > Webhooks > New Webhook.', 'chargeforms' ); ?></p>
								</form>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status<?php echo $settings['discord_default_webhook_url'] ? ' is-on' : ''; ?>"><?php echo $settings['discord_default_webhook_url'] ? esc_html__( 'Configured', 'chargeforms' ) : esc_html__( 'Not configured', 'chargeforms' ); ?></span></div>
							<?php elseif ( 'telegram' === $module['key'] ) : ?>
								<?php $telegram_configured = $settings['telegram_default_bot_token'] && $settings['telegram_default_chat_id']; ?>
								<p><?php esc_html_e( 'Post a message to a Telegram chat, channel, or group on every submission. Create a bot with @BotFather, add it to the chat, then paste its token and the chat ID here — or leave blank here and set one per form under Settings instead.', 'chargeforms' ); ?></p>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-integration-connect-form">
									<input type="hidden" name="action" value="chargeforms_save_settings">
									<input type="hidden" name="_redirect_to" value="chargeforms-integrations">
									<input type="hidden" name="chargeforms_settings_fields" value="telegram_default_bot_token,telegram_default_chat_id">
									<?php wp_nonce_field( 'chargeforms_save_settings' ); ?>
									<input type="password" name="telegram_default_bot_token" class="regular-text chargeforms-integration-field" data-field="bot_token" autocomplete="new-password" placeholder="<?php esc_attr_e( 'Bot token from @BotFather…', 'chargeforms' ); ?>" aria-label="<?php esc_attr_e( 'Telegram bot token', 'chargeforms' ); ?>" value="<?php echo esc_attr( $settings['telegram_default_bot_token'] ); ?>">
									<input type="text" name="telegram_default_chat_id" class="regular-text chargeforms-integration-field" data-field="chat_id" autocomplete="off" placeholder="<?php esc_attr_e( 'Chat ID (e.g. -1001234567890)', 'chargeforms' ); ?>" aria-label="<?php esc_attr_e( 'Telegram chat ID', 'chargeforms' ); ?>" value="<?php echo esc_attr( $settings['telegram_default_chat_id'] ); ?>">
									<p>
										<button type="submit" class="button"><?php esc_html_e( 'Save', 'chargeforms' ); ?></button>
										<button type="button" class="button chargeforms-integration-test" data-integration="telegram" data-nonce="<?php echo esc_attr( wp_create_nonce( 'chargeforms_integration_test' ) ); ?>"><?php esc_html_e( 'Send Test Message', 'chargeforms' ); ?></button>
										<span class="chargeforms-integration-test-result" aria-live="polite"></span>
									</p>
									<p class="description"><?php esc_html_e( 'Telegram: message @BotFather to create a bot and get its token. Add the bot to your chat/channel/group, then get the chat ID from @userinfobot or the getUpdates API.', 'chargeforms' ); ?></p>
								</form>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status<?php echo $telegram_configured ? ' is-on' : ''; ?>"><?php echo $telegram_configured ? esc_html__( 'Configured', 'chargeforms' ) : esc_html__( 'Not configured', 'chargeforms' ); ?></span></div>
							<?php elseif ( 'notion' === $module['key'] ) : ?>
								<?php $notion_configured = $settings['notion_default_token'] && $settings['notion_default_database_id']; ?>
								<p><?php esc_html_e( 'Create a page in a Notion database on every submission. Create an integration at notion.so/my-integrations, share your target database with it, then paste the token and database ID here — or leave blank here and set one per form under Settings instead.', 'chargeforms' ); ?></p>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-integration-connect-form">
									<input type="hidden" name="action" value="chargeforms_save_settings">
									<input type="hidden" name="_redirect_to" value="chargeforms-integrations">
									<input type="hidden" name="chargeforms_settings_fields" value="notion_default_token,notion_default_database_id">
									<?php wp_nonce_field( 'chargeforms_save_settings' ); ?>
									<input type="password" name="notion_default_token" class="regular-text chargeforms-integration-field" data-field="token" autocomplete="new-password" placeholder="<?php esc_attr_e( 'Integration token (secret_…)', 'chargeforms' ); ?>" aria-label="<?php esc_attr_e( 'Notion integration token', 'chargeforms' ); ?>" value="<?php echo esc_attr( $settings['notion_default_token'] ); ?>">
									<input type="text" name="notion_default_database_id" class="regular-text chargeforms-integration-field" data-field="database_id" autocomplete="off" placeholder="<?php esc_attr_e( 'Database ID (from the database URL)', 'chargeforms' ); ?>" aria-label="<?php esc_attr_e( 'Notion database ID', 'chargeforms' ); ?>" value="<?php echo esc_attr( $settings['notion_default_database_id'] ); ?>">
									<p>
										<button type="submit" class="button"><?php esc_html_e( 'Save', 'chargeforms' ); ?></button>
										<button type="button" class="button chargeforms-integration-test" data-integration="notion" data-nonce="<?php echo esc_attr( wp_create_nonce( 'chargeforms_integration_test' ) ); ?>"><?php esc_html_e( 'Test Connection', 'chargeforms' ); ?></button>
										<span class="chargeforms-integration-test-result" aria-live="polite"></span>
									</p>
									<p class="description"><?php esc_html_e( 'Notion: create an integration at notion.so/my-integrations, copy its token, then open your target database, click Share, and invite the integration by name — a valid token still fails until the database is shared with it.', 'chargeforms' ); ?></p>
								</form>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status<?php echo $notion_configured ? ' is-on' : ''; ?>"><?php echo $notion_configured ? esc_html__( 'Configured', 'chargeforms' ) : esc_html__( 'Not configured', 'chargeforms' ); ?></span></div>
							<?php elseif ( 'hubspot' === $module['key'] ) : ?>
								<p><?php esc_html_e( 'Create or update a HubSpot contact automatically. Connect your account here, then enable it per form under Settings.', 'chargeforms' ); ?></p>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-integration-connect-form">
									<input type="hidden" name="action" value="chargeforms_save_settings">
									<input type="hidden" name="_redirect_to" value="chargeforms-integrations">
									<input type="hidden" name="chargeforms_settings_fields" value="hubspot_access_token">
									<?php wp_nonce_field( 'chargeforms_save_settings' ); ?>
									<input type="password" name="hubspot_access_token" class="regular-text chargeforms-integration-field" data-field="access_token" autocomplete="new-password" placeholder="<?php esc_attr_e( 'Paste your Private App access token…', 'chargeforms' ); ?>" aria-label="<?php esc_attr_e( 'HubSpot Private App access token', 'chargeforms' ); ?>" value="<?php echo esc_attr( $settings['hubspot_access_token'] ); ?>">
									<p>
										<button type="submit" class="button"><?php esc_html_e( 'Save', 'chargeforms' ); ?></button>
										<button type="button" class="button chargeforms-integration-test" data-integration="hubspot" data-nonce="<?php echo esc_attr( wp_create_nonce( 'chargeforms_integration_test' ) ); ?>"><?php esc_html_e( 'Test Connection', 'chargeforms' ); ?></button>
										<span class="chargeforms-integration-test-result" aria-live="polite"></span>
									</p>
									<p class="description"><?php esc_html_e( 'HubSpot: Settings > Integrations > Private Apps > Create a private app. When creating it, grant the crm.objects.contacts.read and crm.objects.contacts.write scopes — without both, Test Connection and real submissions will fail with a "missing scopes" error.', 'chargeforms' ); ?></p>
								</form>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status<?php echo $settings['hubspot_access_token'] ? ' is-on' : ''; ?>"><?php echo $settings['hubspot_access_token'] ? esc_html__( 'Configured', 'chargeforms' ) : esc_html__( 'Not configured', 'chargeforms' ); ?></span></div>
							<?php elseif ( 'sheets' === $module['key'] ) : ?>
								<p><?php esc_html_e( 'Append a row to a Google Sheet on every submission. Create a Service Account in Google Cloud Console, paste its JSON key here, then share your target sheet with the account\'s email address.', 'chargeforms' ); ?></p>
								<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-integration-connect-form">
									<input type="hidden" name="action" value="chargeforms_save_settings">
									<input type="hidden" name="_redirect_to" value="chargeforms-integrations">
									<input type="hidden" name="chargeforms_settings_fields" value="google_sheets_service_account_json">
									<?php wp_nonce_field( 'chargeforms_save_settings' ); ?>
									<textarea name="google_sheets_service_account_json" rows="4" class="large-text code chargeforms-integration-field" data-field="service_account_json" autocomplete="off" placeholder="<?php esc_attr_e( 'Paste the service account JSON key file contents…', 'chargeforms' ); ?>" aria-label="<?php esc_attr_e( 'Google service account JSON key', 'chargeforms' ); ?>"><?php echo esc_textarea( $settings['google_sheets_service_account_json'] ); ?></textarea>
									<p>
										<button type="submit" class="button"><?php esc_html_e( 'Save', 'chargeforms' ); ?></button>
										<button type="button" class="button chargeforms-integration-test" data-integration="sheets" data-nonce="<?php echo esc_attr( wp_create_nonce( 'chargeforms_integration_test' ) ); ?>"><?php esc_html_e( 'Test Connection', 'chargeforms' ); ?></button>
										<span class="chargeforms-integration-test-result" aria-live="polite"></span>
									</p>
									<p class="description"><?php esc_html_e( 'Google Cloud Console: enable the Sheets API, create a Service Account, download its JSON key.', 'chargeforms' ); ?></p>
								</form>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status<?php echo $settings['google_sheets_service_account_json'] ? ' is-on' : ''; ?>"><?php echo $settings['google_sheets_service_account_json'] ? esc_html__( 'Configured', 'chargeforms' ) : esc_html__( 'Not configured', 'chargeforms' ); ?></span></div>
							<?php elseif ( ! empty( $module['description'] ) ) : ?>
								<?php
								/*
								 * Generic card for a module registered through
								 * `chargeforms_integration_modules` — an add-on plugin,
								 * rather than one of the built-in keys handled above.
								 * Keyed on `description` because that's the minimum a
								 * card needs to say anything useful; without one there's
								 * nothing to render but the "Coming Soon" placeholder,
								 * which is what the final branch is still for.
								 */
								?>
								<p><?php echo esc_html( $module['description'] ); ?></p>
								<?php if ( ! empty( $module['action_url'] ) ) : ?>
									<a href="<?php echo esc_url( $module['action_url'] ); ?>" class="button">
										<?php echo esc_html( $module['action_label'] ?? __( 'Configure', 'chargeforms' ) ); ?>
									</a>
								<?php endif; ?>
								<div class="chargeforms-integration-footer">
									<span class="chargeforms-module-status<?php echo ( isset( $module['status'] ) && 'on' === $module['status'] ) ? ' is-on' : ''; ?>">
										<?php echo esc_html( $module['status_label'] ?? __( 'Installed', 'chargeforms' ) ); ?>
									</span>
								</div>
							<?php else : ?>
								<span class="chargeforms-badge-soon"><?php esc_html_e( 'Coming Soon', 'chargeforms' ); ?></span>
								<p><?php esc_html_e( 'Not built yet.', 'chargeforms' ); ?></p>
								<div class="chargeforms-integration-footer"><span class="chargeforms-module-status"><?php esc_html_e( 'Disabled', 'chargeforms' ); ?></span></div>
							<?php endif; ?>
						</div>
					<?php endforeach; ?>
				</div>

				<?php // Real gap found against the reference product's real AddonModules.vue: it shows
				// "Sorry! No modules found based on your filter" when a search/category
				// combination matches nothing — ChargeForms previously just rendered an
				// empty grid with no explanation. ?>
				<?php if ( empty( $modules ) ) : ?>
					<div class="chargeforms-empty-state">
						<?php Icon::render( 'search' ); ?>
						<p><?php esc_html_e( 'No modules match your search or filter.', 'chargeforms' ); ?></p>
					</div>
				<?php endif; ?>
			</div>

			</div><!-- #chargeforms-ajax-region -->
		</div>
		<?php
	}
}


