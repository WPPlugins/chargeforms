<?php

namespace ChargeForms\Admin;

use ChargeForms\Frontend\LandingPage;
use ChargeForms\Includes\Form;
use ChargeForms\Includes\Icon;
use ChargeForms\Includes\Notification_List;
use ChargeForms\Includes\Settings;
use ChargeForms\Includes\Integrations\Mailchimp_Client;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Per-form Settings — reached from Forms > (row) Settings. Not shown in the
 * sidebar. Overrides that only apply to this one form; leave a field blank
 * to fall back to the ChargeForms > Global Settings default.
 *
 * Restructured from one long scrolling page (8 stacked `<h2>` sections, no
 * navigation) into a left-nav + card layout — reuses the exact
 * `.chargeforms-settings-shell`/`.chargeforms-settings-nav`/`.chargeforms-card`
 * components the Global Settings page (class-settings-page.php) already
 * has, rather than inventing a second styled pattern for the same "several
 * settings sections" problem.
 *
 * Because only the ACTIVE tab's fields are ever posted (unlike the old
 * one-giant-form version, where every field was always present),
 * handle_save() can no longer rebuild the whole `settings` blob from
 * $_POST on every save — Form::update() replaces the `settings` column
 * wholesale, so that would silently wipe out every other tab's settings.
 * handle_save() now starts from the form's EXISTING settings and only
 * overwrites the group that was actually submitted (gated on a hidden
 * `chargeforms_settings_tab` field), the same "only touch what was actually
 * submitted" discipline `Settings::update()` already uses site-wide via
 * its `chargeforms_settings_fields` whitelist.
 */
class Form_Settings_Page {

	const TABS = [ 'confirmation', 'notifications', 'layout', 'integrations', 'post-fields', 'restrictions' ];

	public function __construct() {
		add_action( 'admin_menu', [ $this, 'register' ] );
		add_action( 'admin_post_chargeforms_save_form_settings', [ $this, 'handle_save' ] );
		add_action( 'admin_post_chargeforms_send_test_notification', [ $this, 'handle_send_test' ] );
		add_action( 'admin_post_chargeforms_add_notification', [ $this, 'handle_add_notification' ] );
		add_action( 'admin_post_chargeforms_save_notification', [ $this, 'handle_save_notification' ] );
		add_action( 'admin_post_chargeforms_delete_notification', [ $this, 'handle_delete_notification' ] );
		add_action( 'admin_post_chargeforms_duplicate_notification', [ $this, 'handle_duplicate_notification' ] );
		add_action( 'admin_post_chargeforms_toggle_notification', [ $this, 'handle_toggle_notification' ] );
		add_action( 'wp_ajax_chargeforms_mailchimp_lists', [ $this, 'ajax_mailchimp_lists' ] );
	}

	/**
	 * Resolves what a notification row will actually do when it runs, using
	 * only real, already-stored state (this row + the Global Settings
	 * fallback + the form's own fields) — never a guess — so both the list
	 * view's "incomplete" flag and the editor's plain-language summary line
	 * describe the same real outcome `Notifications::send()` would produce.
	 */
	private static function describe_recipient( array $row, array $fields = [] ) {
		if ( 'field' === $row['send_to_type'] ) {
			foreach ( $fields as $field ) {
				if ( ( $field['id'] ?? '' ) === $row['send_to_field'] ) {
					return [
						'resolved' => true,
						/* translators: %s: form field label */
						'text'     => sprintf( __( 'whatever address the visitor enters in "%s"', 'chargeforms' ), $field['label'] ?? $field['id'] ),
					];
				}
			}
			return [
				'resolved' => false,
				'text'     => __( 'an email field that no longer exists on this form', 'chargeforms' ),
			];
		}

		if ( 'routing' === $row['send_to_type'] ) {
			foreach ( $fields as $field ) {
				if ( ( $field['id'] ?? '' ) === $row['routing_field'] ) {
					return [
						'resolved' => true,
						/* translators: %s: form field label */
						'text'     => sprintf( __( 'a different address depending on the picked option in "%s"', 'chargeforms' ), $field['label'] ?? $field['id'] ),
					];
				}
			}
			return [
				'resolved' => false,
				'text'     => __( 'a routing field that no longer exists on this form', 'chargeforms' ),
			];
		}

		$email = $row['email'] ?: Settings::get( 'notification_email', '' );
		if ( $email ) {
			return [ 'resolved' => true, 'text' => $email ];
		}

		return [ 'resolved' => false, 'text' => __( 'nowhere — no recipient is configured', 'chargeforms' ) ];
	}

	/** Populates the per-form Audience/List <select> — see admin.js's fetch on page load. */
	public function ajax_mailchimp_lists() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_ajax_referer( 'chargeforms_mailchimp_lists', 'nonce', false ) ) {
			wp_send_json_error( [ 'message' => __( 'Not allowed.', 'chargeforms' ) ], 403 );
		}

		$api_key = Settings::get( 'mailchimp_api_key', '' );
		if ( '' === $api_key ) {
			wp_send_json_error( [ 'message' => __( 'Connect Mailchimp under Integrations first.', 'chargeforms' ) ], 400 );
		}

		$lists = Mailchimp_Client::get_lists( $api_key );
		if ( is_wp_error( $lists ) ) {
			wp_send_json_error( [ 'message' => $lists->get_error_message() ], 400 );
		}

		wp_send_json_success( [ 'items' => $lists ] );
	}

	public function register() {
		add_submenu_page(
			null,
			__( 'Form Settings', 'chargeforms' ),
			__( 'Form Settings', 'chargeforms' ),
			'chargeforms_manage_forms',
			'chargeforms-form-settings',
			[ $this, 'render' ]
		);
	}

	private function tab_labels() {
		return [
			'confirmation'  => __( 'Confirmation', 'chargeforms' ),
			'notifications' => __( 'Email Notifications', 'chargeforms' ),
			'layout'        => __( 'Form Layout', 'chargeforms' ),
			'integrations'  => __( 'Integrations', 'chargeforms' ),
			'post-fields'  => __( 'Post Fields', 'chargeforms' ),
			'restrictions' => __( 'Restrictions', 'chargeforms' ),
		];
	}

	public function render() {
		$form_id = isset( $_GET['form_id'] ) ? (int) $_GET['form_id'] : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only page load, not a state-changing request; value is (int)-cast immediately.
		$form    = Form::get( $form_id );

		if ( ! $form ) {
			echo '<div class="wrap"><p>' . esc_html__( 'Form not found.', 'chargeforms' ) . '</p></div>';
			return;
		}

		$s = wp_parse_args( $form['settings'] ?: [], [
			'notification_email'      => '',
			'notification_cc'         => '',
			'notification_bcc'        => '',
			'notification_attach_uploads' => false,
			'notification_send_to_type'  => 'fixed', // fixed | field
			'notification_send_to_field' => '',
			'notification_subject'    => '',
			'notification_message'    => '',
			'receipt_enabled'         => false,
			'receipt_send_to_field'   => '',
			'receipt_subject'         => '',
			'receipt_message'         => '',
			'confirmation_type'       => 'message',
			'success_message'         => '',
			'redirect_url'            => '',
			'redirect_query_string'   => false,
			'double_optin'            => Settings::get( 'double_optin_enabled' ) ? 'on' : 'default',
			'landing_page_enabled'    => false,
			// the reference product parity (found live comparing its Form Settings nav,
			// "Conditional Confirmations"): a list of extra confirmations,
			// each with its own single field/operator/value condition,
			// checked in order at submit time — the first one whose
			// condition is true overrides the default confirmation above for
			// that one submission. Evaluated through the exact same
			// Includes\Logic\Evaluator engine a field's own conditional logic
			// uses (Submission_Handler::resolve_conditional_confirmation()),
			// not a second parallel condition-matching implementation.
			'confirmations'           => [],
			'require_login'           => false,
			'require_login_message'   => __( 'You must be logged in to submit this form.', 'chargeforms' ),
			'deny_empty_submission'   => false,
			'limit_entries_enabled'   => false,
			'limit_entries_count'     => 100,
			'limit_entries_message'   => __( 'This form is no longer accepting submissions — the entry limit has been reached.', 'chargeforms' ),
			'schedule_enabled'        => false,
			'schedule_start'          => '',
			'schedule_end'            => '',
			'schedule_pending_message' => __( 'This form is not open yet.', 'chargeforms' ),
			'schedule_expired_message' => __( 'This form is no longer accepting submissions.', 'chargeforms' ),
			// Real gap found live against the reference product's "Scheduling &
			// Restrictions" screen: its "Restrict Form Submission" toggle
			// exposes IP- and keyword-based blocking (plus a Country option
			// this plugin doesn't attempt, since it needs a geolocation
			// service ChargeForms doesn't ship). Enforced in
			// Includes\Restrictions — IP at the same render+submit checkpoint
			// as login/schedule/entry-limit, keyword only at submit time
			// (frontend/class-submission-handler.php), since it needs the
			// posted values.
			'restrict_ip_enabled'     => false,
			'restrict_ip_list'        => '',
			'restrict_ip_message'     => __( 'Submissions from your network are not accepted on this form.', 'chargeforms' ),
			'restrict_keyword_enabled' => false,
			'restrict_keyword_list'   => '',
			'restrict_keyword_message' => __( 'Your submission could not be accepted.', 'chargeforms' ),
			// the reference product parity ("Advanced Form Validation", its own screen
			// next to Scheduling & Restrictions) — a form-wide rule group
			// (All/Any of up to MAX_VALIDATION_RULES field conditions),
			// evaluated at submit time through the same Includes\Logic\Evaluator
			// group-node shape ('group'/'combinator'/'not'/children) field-level
			// Conditional Logic already uses. `validation_invert` mirrors
			// the reference product's own "Fail the submission if conditions met" vs "Let
			// submit if conditions are met" choice — the second is just the
			// first with `not: true` on the outer group.
			'validation_enabled'      => false,
			'validation_match'        => 'all',
			'validation_rules'        => [],
			'validation_invert'       => false,
			'validation_message'      => __( 'Your submission could not be accepted.', 'chargeforms' ),
			'delete_entry_data'       => false,
			'create_post_enabled'     => false,
			'create_post_type'        => 'post',
			'create_post_status'      => 'draft',
			// Real gap found live (user comparison against the reference product): this
			// form's own render path (frontend/class-shortcode.php) already
			// reads these four keys with a real "use the Global Settings
			// default" fallback — the render-layer support has existed all
			// along, there was just never an admin UI to actually set them
			// per form. 'default' is a genuine fourth option, not just an
			// empty string — it means "inherit", not "top"/"below"/etc.
			'label_placement'         => 'default',
			'help_placement'          => 'default',
			'error_placement'         => 'default',
			'asterisk_position'       => 'default',
			'extra_form_class'        => '',
			'submit_button_text'      => __( 'Submit', 'chargeforms' ),
			'conversational_mode'     => false,
		] );

		$mc = wp_parse_args( $form['settings']['integrations']['mailchimp'] ?? [], [
			'enabled'      => false,
			'list_id'      => '',
			'tags'         => '',
			'double_optin' => false,
		] );

		$slack = wp_parse_args( $form['settings']['integrations']['slack'] ?? [], [
			'enabled'          => false,
			'webhook_url'      => '',
			'message_template' => '',
		] );

		$discord = wp_parse_args( $form['settings']['integrations']['discord'] ?? [], [
			'enabled'          => false,
			'webhook_url'      => '',
			'message_template' => '',
		] );

		$telegram = wp_parse_args( $form['settings']['integrations']['telegram'] ?? [], [
			'enabled'          => false,
			'bot_token'        => '',
			'chat_id'          => '',
			'message_template' => '',
		] );

		$notion = wp_parse_args( $form['settings']['integrations']['notion'] ?? [], [
			'enabled'        => false,
			'token'          => '',
			'database_id'    => '',
			'title_property' => '',
		] );

		$hubspot = wp_parse_args( $form['settings']['integrations']['hubspot'] ?? [], [
			'enabled' => false,
		] );

		$sheets = wp_parse_args( $form['settings']['integrations']['sheets'] ?? [], [
			'enabled'        => false,
			'spreadsheet_id' => '',
			'sheet_name'     => '',
		] );

		$tab = isset( $_GET['section'] ) && in_array( $_GET['section'], self::TABS, true ) ? sanitize_key( $_GET['section'] ) : 'confirmation'; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		?>
		<div class="wrap chargeforms-wrap">
			<?php Page_Header::render( 'chargeforms' ); ?>
			<div class="chargeforms-form-settings-head">
				<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms' ) ); ?>" class="chargeforms-form-settings-back">&larr; <?php esc_html_e( 'Forms', 'chargeforms' ); ?></a>
				<div class="chargeforms-page-title-block">
					<h1>
						<?php
						/* translators: %s: form title */
						printf( esc_html__( 'Settings — %s', 'chargeforms' ), esc_html( $form['title'] ) );
						?>
					</h1>
					<div class="chargeforms-page-subtitle"><?php esc_html_e( 'Per-form overrides. Leave a field blank to fall back to the Global Settings default.', 'chargeforms' ); ?></div>
				</div>
			</div>

			<?php if ( isset( $_GET['chargeforms_notice'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
				<div class="notice notice-success is-dismissible"><p><?php esc_html_e( 'Settings saved.', 'chargeforms' ); ?></p></div>
			<?php endif; ?>

			<?php if ( isset( $_GET['chargeforms_test_sent'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
				<div class="notice notice-success is-dismissible">
					<p>
						<?php
						printf(
							/* translators: %s: link to the delivery status log */
							esc_html__( 'Test notification sent — check %s to confirm it was delivered.', 'chargeforms' ),
							'<a href="' . esc_url( admin_url( 'admin.php?page=chargeforms-tools&section=notifications' ) ) . '">' . esc_html__( 'Tools > Notifications', 'chargeforms' ) . '</a>'
						);
						?>
					</p>
				</div>
			<?php endif; ?>

			<?php
			// Same shell as Global Settings, but the design source gives
			// Form Settings a narrower 200px nav column against Global
			// Settings' 232px (design_handoff_chargeforms/ChargeForms
			// Screens.dc.html, `isFormSettings` vs `isSettings`) — the
			// modifier class is what selects that width.
			?>
			<div class="chargeforms-settings-shell chargeforms-form-settings-shell">
				<nav class="chargeforms-settings-nav">
					<?php foreach ( $this->tab_labels() as $key => $label ) : ?>
						<a
							href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=' . $key ) ); ?>"
							class="chargeforms-settings-nav-toplevel<?php echo $tab === $key ? ' is-active' : ''; ?>"
						>
							<?php echo esc_html( $label ); ?>
						</a>
					<?php endforeach; ?>
				</nav>

				<div class="chargeforms-settings-content">
					<?php if ( 'notifications' === $tab ) : ?>
						<?php $this->render_notifications( $s, $form['fields'], $form_id ); ?>
					<?php else : ?>
					<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-settings-form">
						<input type="hidden" name="action" value="chargeforms_save_form_settings">
						<input type="hidden" name="form_id" value="<?php echo (int) $form_id; ?>">
						<input type="hidden" name="chargeforms_settings_tab" value="<?php echo esc_attr( $tab ); ?>">
						<?php wp_nonce_field( 'chargeforms_save_form_settings_' . $form_id ); ?>

						<?php
						switch ( $tab ) {
							case 'layout':
								$this->render_layout( $s );
								break;
							case 'integrations':
								$this->render_marketing_integrations( $form['settings']['integrations'] ?? [] );
								$this->render_integrations( $mc, $slack, $discord, $telegram, $notion, $hubspot, $sheets );
								break;
							case 'post-fields':
								$this->render_post_fields( $s );
								break;
							case 'restrictions':
								$this->render_restrictions( $s, $form['fields'] );
								break;
							default:
								$this->render_confirmation( $s, $form['fields'], $form['title'], $form['id'] );
						}
						?>

						<?php submit_button( __( 'Save Settings', 'chargeforms' ) ); ?>
					</form>
					<?php endif; ?>

					<?php if ( 'notifications' === $tab && ! isset( $_GET['notification'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
						<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="margin-top: 12px;">
							<input type="hidden" name="action" value="chargeforms_send_test_notification">
							<input type="hidden" name="form_id" value="<?php echo (int) $form_id; ?>">
							<?php wp_nonce_field( 'chargeforms_send_test_notification_' . $form_id ); ?>
							<button type="submit" class="button"><?php esc_html_e( 'Send Test Email', 'chargeforms' ); ?></button>
							<p class="description"><?php esc_html_e( 'Sends every enabled notification above immediately, with placeholder values in place of real submission data, so you can confirm delivery without waiting for a real submission.', 'chargeforms' ); ?></p>
						</form>
					<?php endif; ?>
				</div>
			</div>
		</div>
		<?php
	}

	private function render_confirmation( array $s, array $fields = [], $form_title = '', $form_id = 0 ) {
		$email_fields = array_values( array_filter( $fields, fn( $f ) => 'email' === ( $f['type'] ?? '' ) && ! empty( $f['id'] ) ) );
		?>
		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Payment Receipt', 'chargeforms' ); ?></h2>
			<p class="description"><?php esc_html_e( 'A separate email sent to the payer (not the site owner) after a Stripe/PayPal payment on this form is verified. Only fires on a submission that actually paid — never sent for an unpaid or non-payment form.', 'chargeforms' ); ?></p>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Conversational Form', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="conversational_mode" value="1" <?php checked( ! empty( $s['conversational_mode'] ) ); ?>> <?php esc_html_e( 'Show one question at a time with a focused conversational flow', 'chargeforms' ); ?></label>
						<p class="description"><?php esc_html_e( 'Visitors move through each input with clear next and back controls. Submission validation remains unchanged.', 'chargeforms' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Send Receipt', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="receipt_enabled" value="1" <?php checked( $s['receipt_enabled'] ); ?>> <?php esc_html_e( 'Email the payer a receipt after a successful payment', 'chargeforms' ); ?></label>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="chargeforms_receipt_send_to_field"><?php esc_html_e( 'Send To', 'chargeforms' ); ?></label></th>
					<td>
						<select id="chargeforms_receipt_send_to_field" name="receipt_send_to_field">
							<option value=""><?php esc_html_e( '— Auto-detect (first Email field on this form) —', 'chargeforms' ); ?></option>
							<?php foreach ( $email_fields as $field ) : ?>
								<option value="<?php echo esc_attr( $field['id'] ); ?>" <?php selected( $s['receipt_send_to_field'], $field['id'] ); ?>><?php echo esc_html( $field['label'] ?? $field['id'] ); ?></option>
							<?php endforeach; ?>
						</select>
						<p class="description"><?php esc_html_e( 'Only needed if this form has more than one Email field and the payer\'s address isn\'t the first one.', 'chargeforms' ); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="chargeforms_receipt_subject"><?php esc_html_e( 'Subject', 'chargeforms' ); ?></label></th>
					<td><input type="text" id="chargeforms_receipt_subject" name="receipt_subject" class="regular-text" value="<?php echo esc_attr( $s['receipt_subject'] ); ?>" placeholder="<?php
						/* translators: %s: the form's title */
						echo esc_attr( sprintf( __( 'Your receipt for %s', 'chargeforms' ), $form_title ) );
					?>"></td>
				</tr>
				<tr>
					<th scope="row"><label for="chargeforms_receipt_message"><?php esc_html_e( 'Message', 'chargeforms' ); ?></label></th>
					<td>
						<?php
						wp_editor(
							$s['receipt_message'],
							'chargeforms_receipt_message',
							[
								'textarea_name' => 'receipt_message',
								'textarea_rows' => 8,
								'media_buttons' => false,
								'teeny'         => true,
								'quicktags'     => true,
							]
						);
						?>
						<p class="description">
							<?php esc_html_e( 'Leave blank for a simple default receipt.', 'chargeforms' ); ?>
							<?php esc_html_e( 'Extra merge tags available here:', 'chargeforms' ); ?>
							<code>{payment_amount}</code>, <code>{payment_date}</code>, <code>{payment_gateway}</code>, <code>{transaction_id}</code>
							<?php esc_html_e( '— plus every tag listed above.', 'chargeforms' ); ?>
						</p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="chargeforms_submit_button_text"><?php esc_html_e( 'Submit Button Text', 'chargeforms' ); ?></label></th>
					<td><input type="text" id="chargeforms_submit_button_text" name="submit_button_text" class="regular-text" value="<?php echo esc_attr( $s['submit_button_text'] ?? __( 'Submit', 'chargeforms' ) ); ?>" maxlength="80" placeholder="Submit"><p class="description"><?php esc_html_e( 'Customize the text visitors see on this form’s submit button.', 'chargeforms' ); ?></p></td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Confirmation', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'After Submission', 'chargeforms' ); ?></th>
					<td>
						<label style="margin-right:16px;"><input type="radio" name="confirmation_type" value="message" <?php checked( $s['confirmation_type'], 'message' ); ?>> <?php esc_html_e( 'Show a message', 'chargeforms' ); ?></label>
						<label><input type="radio" name="confirmation_type" value="redirect" <?php checked( $s['confirmation_type'], 'redirect' ); ?>> <?php esc_html_e( 'Redirect to a URL', 'chargeforms' ); ?></label>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="chargeforms_success_message"><?php esc_html_e( 'Success Message', 'chargeforms' ); ?></label></th>
					<td>
						<input type="text" id="chargeforms_success_message" name="success_message" class="large-text" value="<?php echo esc_attr( $s['success_message'] ); ?>" placeholder="<?php esc_attr_e( 'Thanks — your submission was received.', 'chargeforms' ); ?>">
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="chargeforms_redirect_url"><?php esc_html_e( 'Redirect URL', 'chargeforms' ); ?></label></th>
					<td>
						<input type="url" id="chargeforms_redirect_url" name="redirect_url" class="large-text" value="<?php echo esc_attr( $s['redirect_url'] ); ?>" placeholder="https://example.com/thank-you">
						<p>
							<label><input type="checkbox" name="redirect_query_string" value="1" <?php checked( $s['redirect_query_string'] ); ?>> <?php esc_html_e( 'Pass submitted field data as query string parameters on redirect (e.g. ?email=... — lets the destination page personalize or prefill itself)', 'chargeforms' ); ?></label>
						</p>
					</td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Double Opt-in', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Confirm by Email', 'chargeforms' ); ?></th>
					<td>
						<select name="double_optin">
							<option value="default" <?php selected( $s['double_optin'], 'default' ); ?>><?php esc_html_e( 'Use Global Settings default', 'chargeforms' ); ?></option>
							<option value="on" <?php selected( $s['double_optin'], 'on' ); ?>><?php esc_html_e( 'On — require email confirmation', 'chargeforms' ); ?></option>
							<option value="off" <?php selected( $s['double_optin'], 'off' ); ?>><?php esc_html_e( 'Off', 'chargeforms' ); ?></option>
						</select>
						<p class="description"><?php esc_html_e( 'When on, a submission is held as pending until the submitter clicks a confirmation link emailed to their address. Requires the form to have an Email field.', 'chargeforms' ); ?></p>
					</td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Landing Page', 'chargeforms' ); ?></h2>
			<p class="description"><?php esc_html_e( 'A standalone, no-theme public page for just this form — nothing else from your site around it. Useful in a bio link, a paid ad, or an email where a full page isn\'t wanted.', 'chargeforms' ); ?></p>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Enable Landing Page', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="landing_page_enabled" value="1" <?php checked( $s['landing_page_enabled'] ); ?>> <?php esc_html_e( 'Make this form available at its own public URL', 'chargeforms' ); ?></label>
						<?php if ( $s['landing_page_enabled'] && $form_id ) : ?>
							<p>
								<input type="text" readonly onclick="this.select();" class="large-text code" value="<?php echo esc_url( LandingPage::url( $form_id ) ); ?>">
							</p>
						<?php else : ?>
							<p class="description"><?php esc_html_e( 'Save with this checked to get the page\'s URL.', 'chargeforms' ); ?></p>
						<?php endif; ?>
					</td>
				</tr>
			</table>
		</div>

		<?php $this->render_conditional_confirmations( $s['confirmations'], $fields ); ?>
		<?php
	}

	/** Operators shared with field-level Conditional Logic (Includes\Logic\Builtin_Operators) — this deliberately exposes only the subset that reads naturally as a one-line "field / operator / value" sentence; `between`/`in_list`/`regex` etc. need a second value or a different input shape this simple per-row UI doesn't have room for. */
	const CONFIRMATION_OPERATORS = [
		'is'            => 'is',
		'is_not'        => 'is not',
		'contains'      => 'contains',
		'not_contains'  => 'does not contain',
		'is_empty'      => 'is empty',
		'is_not_empty'  => 'is not empty',
	];

	/**
	 * "Conditional Confirmations" (the reference product parity) — up to
	 * MAX_CONFIRMATIONS extra confirmations, each gated by one
	 * field/operator/value condition, checked in submission order by
	 * Submission_Handler::resolve_conditional_confirmation(). Fixed,
	 * always-rendered rows (same shape as the Bookings add-on's date
	 * override table) rather than a JS repeater — this classic PHP admin
	 * page has no repeater component of its own, and a blank row is simply
	 * ignored on save, so this needs no "add row" interaction to be usable.
	 */
	const MAX_CONFIRMATIONS = 5;

	private function render_conditional_confirmations( array $rows, array $fields ) {
		$rows = array_values( $rows );
		?>
		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Conditional Confirmations', 'chargeforms' ); ?></h2>
			<p class="description"><?php esc_html_e( 'Show a different confirmation when a field matches a condition — checked top to bottom; the first row that matches wins, overriding the Confirmation section above for that submission only. Leave a row\'s field on "— none —" to ignore it.', 'chargeforms' ); ?></p>
			<div class="chargeforms-table-scroll">
			<table class="widefat striped">
				<thead>
					<tr>
						<th><?php esc_html_e( 'If field', 'chargeforms' ); ?></th>
						<th><?php esc_html_e( 'Operator', 'chargeforms' ); ?></th>
						<th><?php esc_html_e( 'Value', 'chargeforms' ); ?></th>
						<th><?php esc_html_e( 'Then', 'chargeforms' ); ?></th>
						<th><?php esc_html_e( 'Message / Redirect URL', 'chargeforms' ); ?></th>
					</tr>
				</thead>
				<tbody>
					<?php for ( $i = 0; $i < self::MAX_CONFIRMATIONS; $i++ ) : ?>
						<?php $row = $rows[ $i ] ?? []; ?>
						<tr>
							<td>
								<select name="confirmations[<?php echo (int) $i; ?>][field_id]">
									<option value=""><?php esc_html_e( '— none —', 'chargeforms' ); ?></option>
									<?php foreach ( $fields as $field ) : ?>
										<?php if ( empty( $field['id'] ) ) { continue; } ?>
										<option value="<?php echo esc_attr( $field['id'] ); ?>" <?php selected( $row['field_id'] ?? '', $field['id'] ); ?>><?php echo esc_html( $field['label'] ?? $field['id'] ); ?></option>
									<?php endforeach; ?>
								</select>
							</td>
							<td>
								<select name="confirmations[<?php echo (int) $i; ?>][operator]">
									<?php foreach ( self::CONFIRMATION_OPERATORS as $op_key => $op_label ) : ?>
										<option value="<?php echo esc_attr( $op_key ); ?>" <?php selected( $row['operator'] ?? 'is', $op_key ); ?>><?php echo esc_html( $op_label ); ?></option>
									<?php endforeach; ?>
								</select>
							</td>
							<td><input type="text" name="confirmations[<?php echo (int) $i; ?>][value]" class="regular-text" value="<?php echo esc_attr( $row['value'] ?? '' ); ?>"></td>
							<td>
								<select name="confirmations[<?php echo (int) $i; ?>][type]">
									<option value="message" <?php selected( $row['type'] ?? 'message', 'message' ); ?>><?php esc_html_e( 'Show message', 'chargeforms' ); ?></option>
									<option value="redirect" <?php selected( $row['type'] ?? 'message', 'redirect' ); ?>><?php esc_html_e( 'Redirect', 'chargeforms' ); ?></option>
								</select>
							</td>
							<td>
								<input type="text" name="confirmations[<?php echo (int) $i; ?>][message]" class="regular-text" placeholder="<?php esc_attr_e( 'Message shown', 'chargeforms' ); ?>" value="<?php echo esc_attr( $row['message'] ?? '' ); ?>" style="margin-bottom:4px;">
								<input type="url" name="confirmations[<?php echo (int) $i; ?>][redirect_url]" class="regular-text" placeholder="<?php esc_attr_e( 'https://example.com/…', 'chargeforms' ); ?>" value="<?php echo esc_attr( $row['redirect_url'] ?? '' ); ?>">
							</td>
						</tr>
					<?php endfor; ?>
				</tbody>
			</table>
			</div>
		</div>
		<?php
	}

	/**
	 * Multiple Email Notifications — feature-parity gap found live (user
	 * comparison screenshot): a form used to support exactly one
	 * notification, driven by flat `notification_*` settings keys. Now a
	 * real list (Notification_List::from_settings()), same shape the reference product's
	 * own screen uses: a list view (status toggle + name + subject +
	 * edit/duplicate/delete) and a separate edit view for one row at a
	 * time, routed by `?notification=<id>` rather than one giant repeater
	 * form — simpler to keep the existing "which fields did this POST
	 * actually submit" save discipline this whole page already uses.
	 */
	private function render_notifications( array $settings, array $fields, $form_id ) {
		$editing_id = isset( $_GET['notification'] ) ? sanitize_text_field( wp_unslash( $_GET['notification'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$rows       = Notification_List::from_settings( $settings );

		if ( $editing_id ) {
			$row = Notification_List::find( $settings, $editing_id );
			if ( $row ) {
				$this->render_notification_edit( $row, $fields, $form_id );
				return;
			}
		}

		?>
		<div class="chargeforms-card">
			<div class="chargeforms-card-head-row">
				<h2><?php esc_html_e( 'Email Notifications', 'chargeforms' ); ?></h2>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
					<input type="hidden" name="action" value="chargeforms_add_notification">
					<input type="hidden" name="form_id" value="<?php echo (int) $form_id; ?>">
					<?php wp_nonce_field( 'chargeforms_add_notification_' . $form_id ); ?>
					<button type="submit" class="button button-primary"><?php Icon::render( 'plus' ); ?> <?php esc_html_e( 'Add Notification', 'chargeforms' ); ?></button>
				</form>
			</div>
			<?php if ( empty( $rows ) ) : ?>
				<div class="chargeforms-empty-state">
					<?php Icon::render( 'email' ); ?>
					<p><?php esc_html_e( 'No notifications yet', 'chargeforms' ); ?></p>
					<p class="description"><?php esc_html_e( 'Add one to email someone whenever this form is submitted.', 'chargeforms' ); ?></p>
				</div>
			<?php else : ?>
				<table class="chargeforms-notif-table">
					<thead>
						<tr>
							<th style="width:90px;"><?php esc_html_e( 'Status', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'Name', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'Recipient', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'Subject', 'chargeforms' ); ?></th>
							<th style="width:190px;"><?php esc_html_e( 'Actions', 'chargeforms' ); ?></th>
						</tr>
					</thead>
					<tbody>
						<?php foreach ( $rows as $row ) : ?>
							<?php
							$edit_url   = admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=notifications&notification=' . rawurlencode( $row['id'] ) );
							$toggle_url = wp_nonce_url( admin_url( 'admin-post.php?action=chargeforms_toggle_notification&form_id=' . $form_id . '&notification=' . rawurlencode( $row['id'] ) ), 'chargeforms_toggle_notification_' . $form_id . '_' . $row['id'] );
							$dup_url    = wp_nonce_url( admin_url( 'admin-post.php?action=chargeforms_duplicate_notification&form_id=' . $form_id . '&notification=' . rawurlencode( $row['id'] ) ), 'chargeforms_duplicate_notification_' . $form_id . '_' . $row['id'] );
							$del_url    = wp_nonce_url( admin_url( 'admin-post.php?action=chargeforms_delete_notification&form_id=' . $form_id . '&notification=' . rawurlencode( $row['id'] ) ), 'chargeforms_delete_notification_' . $form_id . '_' . $row['id'] );
							$recipient  = self::describe_recipient( $row, $fields );
							?>
							<tr>
								<td>
									<a href="<?php echo esc_url( $toggle_url ); ?>" class="chargeforms-toggle chargeforms-toggle-inline<?php echo $row['enabled'] ? ' is-on' : ''; ?>" title="<?php echo esc_attr( $row['enabled'] ? __( 'Click to disable', 'chargeforms' ) : __( 'Click to enable', 'chargeforms' ) ); ?>">
										<span class="chargeforms-toggle-track"><span class="chargeforms-toggle-thumb"></span></span>
									</a>
								</td>
								<td><a href="<?php echo esc_url( $edit_url ); ?>"><?php echo esc_html( $row['name'] ); ?></a></td>
								<td>
									<?php if ( $recipient['resolved'] ) : ?>
										<span class="chargeforms-notif-recipient"><?php echo esc_html( $recipient['text'] ); ?></span>
									<?php else : ?>
										<span class="chargeforms-notif-recipient chargeforms-notif-recipient-incomplete" data-tooltip="<?php echo esc_attr( $recipient['text'] ); ?>" aria-label="<?php echo esc_attr( $recipient['text'] ); ?>">
											<?php Icon::render( 'warning' ); ?> <?php esc_html_e( 'Incomplete', 'chargeforms' ); ?>
										</span>
									<?php endif; ?>
								</td>
								<td><?php echo esc_html( $row['subject'] ?: __( '(default subject)', 'chargeforms' ) ); ?></td>
								<td>
									<a href="<?php echo esc_url( $edit_url ); ?>" class="button button-small"><?php esc_html_e( 'Edit', 'chargeforms' ); ?></a>
									<a href="<?php echo esc_url( $dup_url ); ?>" class="button button-small"><?php esc_html_e( 'Duplicate', 'chargeforms' ); ?></a>
									<?php if ( count( $rows ) > 1 ) : ?>
										<a href="<?php echo esc_url( $del_url ); ?>" class="button button-small chargeforms-row-action-danger chargeforms-confirm-delete" data-confirm-title="<?php echo esc_attr( $row['name'] ); ?>"><?php esc_html_e( 'Delete', 'chargeforms' ); ?></a>
									<?php endif; ?>
								</td>
							</tr>
						<?php endforeach; ?>
					</tbody>
				</table>
			<?php endif; ?>
		</div>
		<?php
	}

	private function render_notification_edit( array $row, array $fields, $form_id ) {
		$email_fields    = array_values( array_filter( $fields, fn( $f ) => 'email' === ( $f['type'] ?? '' ) && ! empty( $f['id'] ) ) );
		$choice_fields   = array_values( array_filter( $fields, fn( $f ) => in_array( $f['type'] ?? '', [ 'select', 'radio', 'multiple_choice' ], true ) && ! empty( $f['id'] ) ) );
		$back_url        = admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=notifications' );
		$global_default  = Settings::get( 'notification_email', '' );
		$recipient       = self::describe_recipient( $row, $fields );
		?>
		<div class="chargeforms-card chargeforms-notif-editor">
			<a class="chargeforms-back-link" href="<?php echo esc_url( $back_url ); ?>">&larr; <?php esc_html_e( 'Back to Email Notifications', 'chargeforms' ); ?></a>

			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-settings-form">
				<input type="hidden" name="action" value="chargeforms_save_notification">
				<input type="hidden" name="form_id" value="<?php echo (int) $form_id; ?>">
				<input type="hidden" name="notification_id" value="<?php echo esc_attr( $row['id'] ); ?>">
				<?php wp_nonce_field( 'chargeforms_save_notification_' . $form_id . '_' . $row['id'] ); ?>

				<div class="chargeforms-notif-head">
					<input type="text" id="chargeforms_ntf_name" name="name" class="chargeforms-notif-name-input" value="<?php echo esc_attr( $row['name'] ); ?>" aria-label="<?php esc_attr_e( 'Notification name', 'chargeforms' ); ?>">
					<label class="chargeforms-switch chargeforms-notif-status-switch">
						<input type="checkbox" name="enabled" value="1" <?php checked( $row['enabled'] ); ?>>
						<span class="chargeforms-switch-track"><span class="chargeforms-switch-thumb"></span></span>
						<span class="chargeforms-notif-status-label"><?php esc_html_e( 'Enabled', 'chargeforms' ); ?></span>
					</label>
				</div>

				<p class="chargeforms-notif-summary<?php echo $recipient['resolved'] ? '' : ' is-incomplete'; ?>" id="chargeforms-notif-summary">
					<?php if ( $recipient['resolved'] ) : ?>
						<?php Icon::render( 'info' ); ?>
						<?php
						printf(
							/* translators: %s: resolved recipient description */
							esc_html__( 'When this form is submitted, ChargeForms emails %s.', 'chargeforms' ),
							'<strong id="chargeforms-notif-summary-recipient">' . esc_html( $recipient['text'] ) . '</strong>'
						);
						?>
					<?php else : ?>
						<?php Icon::render( 'warning' ); ?>
						<?php esc_html_e( 'This notification is incomplete — it currently has', 'chargeforms' ); ?>
						<strong id="chargeforms-notif-summary-recipient"><?php echo esc_html( $recipient['text'] ); ?></strong>
						<?php esc_html_e( 'to send to. Set a recipient below.', 'chargeforms' ); ?>
					<?php endif; ?>
				</p>

				<div class="chargeforms-notif-section">
					<h3><?php esc_html_e( 'Recipient', 'chargeforms' ); ?></h3>
					<div class="chargeforms-segmented" id="chargeforms-notif-sendto-segmented">
						<label class="<?php echo 'fixed' === $row['send_to_type'] ? 'is-active' : ''; ?>">
							<input type="radio" name="send_to_type" value="fixed" class="chargeforms-notification-sendto-radio" data-mode="fixed" <?php checked( $row['send_to_type'], 'fixed' ); ?>>
							<?php esc_html_e( 'A Fixed Email Address', 'chargeforms' ); ?>
						</label>
						<label class="<?php echo 'field' === $row['send_to_type'] ? 'is-active' : ''; ?><?php echo empty( $email_fields ) ? ' is-disabled' : ''; ?>">
							<input type="radio" name="send_to_type" value="field" class="chargeforms-notification-sendto-radio" data-mode="field" <?php checked( $row['send_to_type'], 'field' ); ?> <?php disabled( empty( $email_fields ) ); ?>>
							<?php esc_html_e( 'An Email Field on This Form', 'chargeforms' ); ?>
						</label>
						<label class="<?php echo 'routing' === $row['send_to_type'] ? 'is-active' : ''; ?><?php echo empty( $choice_fields ) ? ' is-disabled' : ''; ?>">
							<input type="radio" name="send_to_type" value="routing" class="chargeforms-notification-sendto-radio" data-mode="routing" <?php checked( $row['send_to_type'], 'routing' ); ?> <?php disabled( empty( $choice_fields ) ); ?>>
							<?php esc_html_e( 'Route by Field Value', 'chargeforms' ); ?>
						</label>
					</div>
					<?php if ( empty( $email_fields ) ) : ?>
						<p class="description"><?php esc_html_e( 'Add an Email field to this form to send to whatever address the visitor enters (e.g. an auto-reply/confirmation to the submitter).', 'chargeforms' ); ?></p>
					<?php endif; ?>
					<?php if ( empty( $choice_fields ) ) : ?>
						<p class="description"><?php esc_html_e( 'Add a Dropdown, Radio, or Multiple Choice field to this form to route to a different address based on which option the visitor picked (e.g. a "Department" field routing to sales@/support@/billing@).', 'chargeforms' ); ?></p>
					<?php endif; ?>

					<div class="chargeforms-notif-field-row" id="chargeforms-notification-sendto-fixed" style="<?php echo 'field' === $row['send_to_type'] ? 'display:none;' : ''; ?>">
						<label for="chargeforms_ntf_email"><?php echo 'routing' === $row['send_to_type'] ? esc_html__( 'Fallback Email', 'chargeforms' ) : esc_html__( 'Notification Email', 'chargeforms' ); ?></label>
						<input type="email" id="chargeforms_ntf_email" name="email" class="regular-text" value="<?php echo esc_attr( $row['email'] ); ?>" placeholder="<?php echo esc_attr( $global_default ?: __( 'No Global Settings default configured', 'chargeforms' ) ); ?>">
						<p class="description"><?php echo 'routing' === $row['send_to_type'] ? esc_html__( 'Used when the picked option has no routing rule below, or the field was left blank. Leave blank to use the Global Settings default.', 'chargeforms' ) : esc_html__( 'Leave blank to use the Global Settings default.', 'chargeforms' ); ?></p>
					</div>
					<div class="chargeforms-notif-field-row" id="chargeforms-notification-sendto-field" style="<?php echo 'field' !== $row['send_to_type'] ? 'display:none;' : ''; ?>">
						<label for="chargeforms_ntf_send_to_field"><?php esc_html_e( 'Send to Field', 'chargeforms' ); ?></label>
						<select id="chargeforms_ntf_send_to_field" name="send_to_field">
							<?php foreach ( $email_fields as $field ) : ?>
								<option value="<?php echo esc_attr( $field['id'] ); ?>" data-label="<?php echo esc_attr( $field['label'] ?? $field['id'] ); ?>" <?php selected( $row['send_to_field'], $field['id'] ); ?>><?php echo esc_html( $field['label'] ?? $field['id'] ); ?></option>
							<?php endforeach; ?>
						</select>
						<p class="description"><?php esc_html_e( 'If this field is left blank by the visitor, or contains something that isn\'t a valid email, the Notification Email above is used instead — a submission never silently goes nowhere.', 'chargeforms' ); ?></p>
					</div>
					<div class="chargeforms-notif-field-row" id="chargeforms-notification-sendto-routing" style="<?php echo 'routing' !== $row['send_to_type'] ? 'display:none;' : ''; ?>">
						<label for="chargeforms_ntf_routing_field"><?php esc_html_e( 'Route by Field', 'chargeforms' ); ?></label>
						<select id="chargeforms_ntf_routing_field" name="routing_field">
							<?php foreach ( $choice_fields as $field ) : ?>
								<option value="<?php echo esc_attr( $field['id'] ); ?>" <?php selected( $row['routing_field'], $field['id'] ); ?>><?php echo esc_html( $field['label'] ?? $field['id'] ); ?></option>
							<?php endforeach; ?>
						</select>
						<div class="chargeforms-table-scroll">
						<table class="widefat striped">
							<thead>
								<tr>
									<th><?php esc_html_e( 'When the picked option is', 'chargeforms' ); ?></th>
									<th><?php esc_html_e( 'Send to', 'chargeforms' ); ?></th>
								</tr>
							</thead>
							<tbody>
								<?php $routing_rows = array_values( $row['routing_rules'] ); ?>
								<?php for ( $i = 0; $i < self::MAX_VALIDATION_RULES; $i++ ) : ?>
									<?php $routing_row = $routing_rows[ $i ] ?? []; ?>
									<tr>
										<td><input type="text" name="routing_rules[<?php echo (int) $i; ?>][value]" class="regular-text" value="<?php echo esc_attr( $routing_row['value'] ?? '' ); ?>" placeholder="<?php esc_attr_e( 'e.g. Sales', 'chargeforms' ); ?>"></td>
										<td><input type="email" name="routing_rules[<?php echo (int) $i; ?>][email]" class="regular-text" value="<?php echo esc_attr( $routing_row['email'] ?? '' ); ?>" placeholder="sales@example.com"></td>
									</tr>
								<?php endfor; ?>
							</tbody>
						</table>
						</div>
						<p class="description"><?php esc_html_e( 'The option text must match exactly (case-insensitive). Unmatched options fall back to the Fallback Email above.', 'chargeforms' ); ?></p>
					</div>
				</div>

				<div class="chargeforms-notif-section">
					<h3><?php esc_html_e( 'Message', 'chargeforms' ); ?></h3>
					<div class="chargeforms-notif-field-row">
						<label for="chargeforms_ntf_subject"><?php esc_html_e( 'Subject', 'chargeforms' ); ?></label>
						<input type="text" id="chargeforms_ntf_subject" name="subject" class="large-text" value="<?php echo esc_attr( $row['subject'] ); ?>" placeholder="<?php
							/* translators: %s: a literal merge-tag placeholder shown to the admin, not a runtime value */
							echo esc_attr( sprintf( __( 'New submission: %s', 'chargeforms' ), '{form_title}' ) );
						?>">
					</div>
					<div class="chargeforms-notif-field-row">
						<label for="chargeforms_ntf_message"><?php esc_html_e( 'Message', 'chargeforms' ); ?></label>
						<?php
						wp_editor(
							$row['message'],
							'chargeforms_ntf_message',
							[
								'textarea_name' => 'message',
								'textarea_rows' => 8,
								'media_buttons' => true,
								'teeny'         => true,
								'quicktags'     => true,
							]
						);
						?>
						<p class="description"><?php esc_html_e( 'Leave blank to send the default list of every submitted field.', 'chargeforms' ); ?></p>
						<div class="chargeforms-notif-merge-tags">
							<span class="chargeforms-notif-merge-tags-label"><?php esc_html_e( 'Merge tags:', 'chargeforms' ); ?></span>
							<code>{form_title}</code>
							<code>{admin_email}</code>
							<code>{all_data}</code>
							<?php foreach ( $fields as $field ) : ?>
								<?php
								if ( empty( $field['id'] ) || in_array( $field['type'], [ 'section_break', 'page_break', 'html', 'rich_text', 'hidden', 'recaptcha', 'hcaptcha', 'turnstile', 'product', 'price', 'subtotal', 'tax', 'discount', 'total', 'formula', 'section', 'row', 'column', 'container' ], true ) ) {
									continue;
								}
								?>
								<code title="<?php echo esc_attr( $field['label'] ?? $field['id'] ); ?>">{field.<?php echo esc_html( $field['id'] ); ?>}</code>
							<?php endforeach; ?>
						</div>
						<p class="description"><?php esc_html_e( '{all_data} expands to the default "every field" list, so a customized message can still include everything alongside its own wording.', 'chargeforms' ); ?></p>
					</div>
				</div>

				<div class="chargeforms-notif-section">
					<h3><?php esc_html_e( 'Conditional Logic', 'chargeforms' ); ?></h3>
					<p class="description"><?php esc_html_e( 'Only send this specific notification when the submitted values match the rules below — every other notification on this form is unaffected.', 'chargeforms' ); ?></p>
					<div class="chargeforms-notif-field-row">
						<label class="chargeforms-switch">
							<input type="checkbox" name="condition_enabled" value="1" <?php checked( $row['condition_enabled'] ); ?>>
							<span class="chargeforms-switch-track"><span class="chargeforms-switch-thumb"></span></span>
							<span><?php esc_html_e( 'Only send this notification when conditions match', 'chargeforms' ); ?></span>
						</label>
					</div>
					<div class="chargeforms-notif-field-row">
						<label for="chargeforms_ntf_condition_match"><?php esc_html_e( 'Match', 'chargeforms' ); ?></label>
						<select id="chargeforms_ntf_condition_match" name="condition_match">
							<option value="all" <?php selected( $row['condition_match'], 'all' ); ?>><?php esc_html_e( 'All of the following match', 'chargeforms' ); ?></option>
							<option value="any" <?php selected( $row['condition_match'], 'any' ); ?>><?php esc_html_e( 'Any of the following match', 'chargeforms' ); ?></option>
						</select>
					</div>
					<div class="chargeforms-table-scroll">
					<table class="widefat striped">
						<thead>
							<tr>
								<th><?php esc_html_e( 'Field', 'chargeforms' ); ?></th>
								<th><?php esc_html_e( 'Operator', 'chargeforms' ); ?></th>
								<th><?php esc_html_e( 'Value', 'chargeforms' ); ?></th>
							</tr>
						</thead>
						<tbody>
							<?php $condition_rows = array_values( $row['condition_rules'] ); ?>
							<?php for ( $i = 0; $i < self::MAX_VALIDATION_RULES; $i++ ) : ?>
								<?php $condition_row = $condition_rows[ $i ] ?? []; ?>
								<tr>
									<td>
										<select name="condition_rules[<?php echo (int) $i; ?>][field_id]">
											<option value=""><?php esc_html_e( '— none —', 'chargeforms' ); ?></option>
											<?php foreach ( $fields as $field ) : ?>
												<?php if ( empty( $field['id'] ) ) { continue; } ?>
												<option value="<?php echo esc_attr( $field['id'] ); ?>" <?php selected( $condition_row['field_id'] ?? '', $field['id'] ); ?>><?php echo esc_html( $field['label'] ?? $field['id'] ); ?></option>
											<?php endforeach; ?>
										</select>
									</td>
									<td>
										<select name="condition_rules[<?php echo (int) $i; ?>][operator]">
											<?php foreach ( self::VALIDATION_OPERATORS as $op_key => $op_label ) : ?>
												<option value="<?php echo esc_attr( $op_key ); ?>" <?php selected( $condition_row['operator'] ?? 'is', $op_key ); ?>><?php echo esc_html( $op_label ); ?></option>
											<?php endforeach; ?>
										</select>
									</td>
									<td><input type="text" name="condition_rules[<?php echo (int) $i; ?>][value]" class="regular-text" value="<?php echo esc_attr( $condition_row['value'] ?? '' ); ?>"></td>
								</tr>
							<?php endfor; ?>
						</tbody>
					</table>
					</div>
				</div>

				<details class="chargeforms-notif-advanced">
					<summary><?php esc_html_e( 'Advanced options', 'chargeforms' ); ?> <span class="description"><?php esc_html_e( '(Cc, Bcc, attachments)', 'chargeforms' ); ?></span></summary>
					<div class="chargeforms-notif-field-row">
						<label for="chargeforms_ntf_cc"><?php esc_html_e( 'Cc', 'chargeforms' ); ?></label>
						<input type="text" id="chargeforms_ntf_cc" name="cc" class="regular-text" value="<?php echo esc_attr( $row['cc'] ); ?>" placeholder="<?php esc_attr_e( 'name@example.com, another@example.com', 'chargeforms' ); ?>">
						<p class="description"><?php esc_html_e( 'Comma-separated. Optional.', 'chargeforms' ); ?></p>
					</div>
					<div class="chargeforms-notif-field-row">
						<label for="chargeforms_ntf_bcc"><?php esc_html_e( 'Bcc', 'chargeforms' ); ?></label>
						<input type="text" id="chargeforms_ntf_bcc" name="bcc" class="regular-text" value="<?php echo esc_attr( $row['bcc'] ); ?>" placeholder="<?php esc_attr_e( 'name@example.com, another@example.com', 'chargeforms' ); ?>">
						<p class="description"><?php esc_html_e( 'Comma-separated. Optional.', 'chargeforms' ); ?></p>
					</div>
					<div class="chargeforms-notif-field-row">
						<label class="chargeforms-switch">
							<input type="checkbox" name="attach_uploads" value="1" <?php checked( $row['attach_uploads'] ); ?>>
							<span class="chargeforms-switch-track"><span class="chargeforms-switch-thumb"></span></span>
							<span><?php esc_html_e( 'Attach any files the visitor uploaded (File Upload, Image Upload, Signature) to this notification', 'chargeforms' ); ?></span>
						</label>
					</div>
				</details>

				<div class="chargeforms-notif-save-row">
					<?php submit_button( __( 'Save Notification', 'chargeforms' ), 'primary', 'submit', false ); ?>
				</div>
			</form>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="chargeforms-notif-test-form">
				<input type="hidden" name="action" value="chargeforms_send_test_notification">
				<input type="hidden" name="form_id" value="<?php echo (int) $form_id; ?>">
				<?php wp_nonce_field( 'chargeforms_send_test_notification_' . $form_id ); ?>
				<button type="submit" class="button"><?php esc_html_e( 'Send Test Email', 'chargeforms' ); ?></button>
				<p class="description"><?php esc_html_e( 'Sends every enabled notification on this form immediately, with placeholder values in place of real submission data.', 'chargeforms' ); ?></p>
			</form>
			<?php
			wp_localize_script( 'chargeforms-admin', 'ChargeFormsNotificationSummary', [
				'globalDefault'   => $global_default,
				'noRecipientText' => __( 'nowhere — no recipient is configured', 'chargeforms' ),
			] );
			wp_add_inline_script( 'chargeforms-admin', '			( function () {
				var recipientFieldSelect = document.getElementById( \'chargeforms_ntf_send_to_field\' );
				var radios   = document.querySelectorAll( \'.chargeforms-notification-sendto-radio\' );
				var fixedRow = document.getElementById( \'chargeforms-notification-sendto-fixed\' );
				var fieldRow = document.getElementById( \'chargeforms-notification-sendto-field\' );
				var routingRow = document.getElementById( \'chargeforms-notification-sendto-routing\' );
				var emailInput = document.getElementById( \'chargeforms_ntf_email\' );
				var routingFieldSelect = document.getElementById( \'chargeforms_ntf_routing_field\' );
				var summary  = document.getElementById( \'chargeforms-notif-summary\' );
				var summaryRecipient = document.getElementById( \'chargeforms-notif-summary-recipient\' );
				var globalDefault = window.ChargeFormsNotificationSummary ? window.ChargeFormsNotificationSummary.globalDefault : \'\';
				var noRecipientText = window.ChargeFormsNotificationSummary ? window.ChargeFormsNotificationSummary.noRecipientText : \'\';

				function currentMode() {
					var checked = document.querySelector( \'.chargeforms-notification-sendto-radio:checked\' );
					return checked ? checked.getAttribute( \'data-mode\' ) : \'fixed\';
				}

				function updateSummary() {
					if ( ! summary || ! summaryRecipient ) { return; }
					var mode = currentMode();
					var resolved = true;
					var text;
					if ( \'field\' === mode ) {
						var opt = recipientFieldSelect && recipientFieldSelect.selectedOptions[0];
						text = opt ? opt.getAttribute( \'data-label\' ) : \'\';
						resolved = !! text;
					} else if ( \'routing\' === mode ) {
						var routingOpt = routingFieldSelect && routingFieldSelect.selectedOptions[0];
						text = routingOpt ? routingOpt.textContent : \'\';
						resolved = !! text;
					} else {
						text = ( emailInput && emailInput.value.trim() ) || globalDefault;
						resolved = !! text;
					}
					summaryRecipient.textContent = resolved ? text : noRecipientText;
					summary.classList.toggle( \'is-incomplete\', ! resolved );
				}

				if ( radios.length && fixedRow && fieldRow ) {
					Array.prototype.forEach.call( radios, function ( radio ) {
						radio.addEventListener( \'change\', function () {
							if ( ! radio.checked ) { return; }
							var mode = radio.getAttribute( \'data-mode\' );
							fixedRow.style.display = \'field\' === mode ? \'none\' : \'\';
							fieldRow.style.display = \'field\' === mode ? \'\' : \'none\';
							if ( routingRow ) { routingRow.style.display = \'routing\' === mode ? \'\' : \'none\'; }
							radio.closest( \'.chargeforms-segmented\' ).querySelectorAll( \'label\' ).forEach( function ( l ) { l.classList.remove( \'is-active\' ); } );
							radio.closest( \'label\' ).classList.add( \'is-active\' );
							updateSummary();
						} );
					} );
				}
				if ( emailInput ) { emailInput.addEventListener( \'input\', updateSummary ); }
				if ( recipientFieldSelect ) { recipientFieldSelect.addEventListener( \'change\', updateSummary ); }
				if ( routingFieldSelect ) { routingFieldSelect.addEventListener( \'change\', updateSummary ); }
			} )();'
			);
			?>
		</div>
		<?php
	}

	/** Materializes Notification_List::from_settings() into a real settings['notifications'] array and persists it — the point where an un-migrated legacy form's one implicit notification becomes a real, independently-editable row for the first time. */
	private function save_notifications_list( $form_id, array $rows ) {
		$form     = Form::get( $form_id );
		$settings = is_array( $form['settings'] ?? null ) ? $form['settings'] : [];

		$settings['notifications'] = array_values( $rows );
		Form::update( $form_id, [ 'settings' => $settings ] );
	}

	public function handle_add_notification() {
		$form_id = isset( $_POST['form_id'] ) ? (int) $_POST['form_id'] : 0;
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_add_notification_' . $form_id ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}
		$form = Form::get( $form_id );
		if ( ! $form ) {
			wp_die( esc_html__( 'Form not found.', 'chargeforms' ), 404 );
		}

		$rows      = Notification_List::from_settings( $form['settings'] ?: [] );
		$new_id    = Notification_List::new_id();
		$new_row   = wp_parse_args( [ 'id' => $new_id, 'name' => __( 'New Notification', 'chargeforms' ) ], Notification_List::defaults() );
		$rows[]    = $new_row;
		$this->save_notifications_list( $form_id, $rows );

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=notifications&notification=' . rawurlencode( $new_id ) ) );
		exit;
	}

	public function handle_save_notification() {
		$form_id = isset( $_POST['form_id'] ) ? (int) $_POST['form_id'] : 0;
		$id      = isset( $_POST['notification_id'] ) ? sanitize_text_field( wp_unslash( $_POST['notification_id'] ) ) : '';
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_save_notification_' . $form_id . '_' . $id ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}
		$form = Form::get( $form_id );
		if ( ! $form ) {
			wp_die( esc_html__( 'Form not found.', 'chargeforms' ), 404 );
		}

		$data = wp_unslash( $_POST ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		$rows = Notification_List::from_settings( $form['settings'] ?: [] );
		foreach ( $rows as &$row ) {
			if ( $row['id'] !== $id ) {
				continue;
			}
			$row['name']           = sanitize_text_field( $data['name'] ?? $row['name'] );
			$row['enabled']        = ! empty( $data['enabled'] );
			$row['send_to_type']   = in_array( $data['send_to_type'] ?? '', [ 'field', 'routing' ], true ) ? $data['send_to_type'] : 'fixed';
			$row['send_to_field']  = sanitize_text_field( $data['send_to_field'] ?? '' );
			$row['email']          = ! empty( $data['email'] ) ? sanitize_email( $data['email'] ) : '';
			$row['routing_field']  = sanitize_text_field( $data['routing_field'] ?? '' );
			$routing_rules = [];
			foreach ( (array) ( $data['routing_rules'] ?? [] ) as $rule_row ) {
				$rule_value = sanitize_text_field( $rule_row['value'] ?? '' );
				$rule_email = ! empty( $rule_row['email'] ) ? sanitize_email( $rule_row['email'] ) : '';
				if ( '' === $rule_value || '' === $rule_email ) {
					continue;
				}
				$routing_rules[] = [ 'value' => $rule_value, 'email' => $rule_email ];
			}
			$row['routing_rules'] = $routing_rules;
			$row['cc']             = self::sanitize_email_list( $data['cc'] ?? '' );
			$row['bcc']            = self::sanitize_email_list( $data['bcc'] ?? '' );
			$row['subject']        = sanitize_text_field( $data['subject'] ?? '' );
			$row['message']        = wp_kses_post( $data['message'] ?? '' );
			$row['attach_uploads'] = ! empty( $data['attach_uploads'] );

			$row['condition_enabled'] = ! empty( $data['condition_enabled'] );
			$row['condition_match']   = 'any' === ( $data['condition_match'] ?? '' ) ? 'any' : 'all';
			$condition_rules = [];
			foreach ( (array) ( $data['condition_rules'] ?? [] ) as $rule_row ) {
				$field_id = sanitize_text_field( $rule_row['field_id'] ?? '' );
				if ( '' === $field_id ) {
					continue;
				}
				$condition_rules[] = [
					'field_id' => $field_id,
					'operator' => array_key_exists( $rule_row['operator'] ?? '', self::VALIDATION_OPERATORS ) ? $rule_row['operator'] : 'is',
					'value'    => sanitize_text_field( $rule_row['value'] ?? '' ),
				];
			}
			$row['condition_rules'] = $condition_rules;
			break;
		}
		unset( $row );

		$this->save_notifications_list( $form_id, $rows );

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=notifications&chargeforms_notice=1' ) );
		exit;
	}

	public function handle_delete_notification() {
		$form_id = isset( $_GET['form_id'] ) ? (int) $_GET['form_id'] : 0;
		$id      = isset( $_GET['notification'] ) ? sanitize_text_field( wp_unslash( $_GET['notification'] ) ) : '';
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ?? '' ) ), 'chargeforms_delete_notification_' . $form_id . '_' . $id ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}
		$form = Form::get( $form_id );
		if ( ! $form ) {
			wp_die( esc_html__( 'Form not found.', 'chargeforms' ), 404 );
		}

		$rows = array_values( array_filter( Notification_List::from_settings( $form['settings'] ?: [] ), fn( $row ) => $row['id'] !== $id ) );
		if ( $rows ) { // Never allow deleting the last remaining notification — a form must always have at least one, matching the list view's own "Delete" hide-when-only-one guard.
			$this->save_notifications_list( $form_id, $rows );
		}

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=notifications&chargeforms_notice=1' ) );
		exit;
	}

	public function handle_duplicate_notification() {
		$form_id = isset( $_GET['form_id'] ) ? (int) $_GET['form_id'] : 0;
		$id      = isset( $_GET['notification'] ) ? sanitize_text_field( wp_unslash( $_GET['notification'] ) ) : '';
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ?? '' ) ), 'chargeforms_duplicate_notification_' . $form_id . '_' . $id ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}
		$form = Form::get( $form_id );
		if ( ! $form ) {
			wp_die( esc_html__( 'Form not found.', 'chargeforms' ), 404 );
		}

		$rows     = Notification_List::from_settings( $form['settings'] ?: [] );
		$original = Notification_List::find( $form['settings'] ?: [], $id );
		if ( $original ) {
			$copy       = $original;
			$copy['id'] = Notification_List::new_id();
			/* translators: %s: original notification's name */
			$copy['name'] = sprintf( __( '%s (copy)', 'chargeforms' ), $original['name'] );
			$rows[]       = $copy;
			$this->save_notifications_list( $form_id, $rows );
		}

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=notifications&chargeforms_notice=1' ) );
		exit;
	}

	public function handle_toggle_notification() {
		$form_id = isset( $_GET['form_id'] ) ? (int) $_GET['form_id'] : 0;
		$id      = isset( $_GET['notification'] ) ? sanitize_text_field( wp_unslash( $_GET['notification'] ) ) : '';
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ?? '' ) ), 'chargeforms_toggle_notification_' . $form_id . '_' . $id ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}
		$form = Form::get( $form_id );
		if ( ! $form ) {
			wp_die( esc_html__( 'Form not found.', 'chargeforms' ), 404 );
		}

		$rows = Notification_List::from_settings( $form['settings'] ?: [] );
		foreach ( $rows as &$row ) {
			if ( $row['id'] === $id ) {
				$row['enabled'] = ! $row['enabled'];
				break;
			}
		}
		unset( $row );
		$this->save_notifications_list( $form_id, $rows );

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=notifications&chargeforms_notice=1' ) );
		exit;
	}

	/**
	 * Real gap found live (user comparison against the reference product): these
	 * four settings were already fully wired up on the render side
	 * (frontend/class-shortcode.php reads label_placement/help_placement/
	 * error_placement/asterisk_position from $form['settings'] with a real
	 * "fall back to Global Settings" chain) — there was just never an
	 * admin UI anywhere to actually set them per form. 'default' is a
	 * real fourth option each select offers, not just left blank.
	 */
	private function render_layout( array $s ) {
		?>
		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Form Layout', 'chargeforms' ); ?></h2>
			<p class="description"><?php esc_html_e( 'Overrides for this form only. Leave any of these on "Use Global Settings default" to inherit whatever Global Settings > Layout has configured.', 'chargeforms' ); ?></p>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Label Placement', 'chargeforms' ); ?></th>
					<td>
						<select name="label_placement">
							<option value="default" <?php selected( $s['label_placement'], 'default' ); ?>><?php esc_html_e( 'Use Global Settings default', 'chargeforms' ); ?></option>
							<option value="top" <?php selected( $s['label_placement'], 'top' ); ?>><?php esc_html_e( 'Top aligned', 'chargeforms' ); ?></option>
							<option value="left" <?php selected( $s['label_placement'], 'left' ); ?>><?php esc_html_e( 'Left aligned', 'chargeforms' ); ?></option>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Help Message Placement', 'chargeforms' ); ?></th>
					<td>
						<select name="help_placement">
							<option value="default" <?php selected( $s['help_placement'], 'default' ); ?>><?php esc_html_e( 'Use Global Settings default', 'chargeforms' ); ?></option>
							<option value="below" <?php selected( $s['help_placement'], 'below' ); ?>><?php esc_html_e( 'Below input', 'chargeforms' ); ?></option>
							<option value="tooltip" <?php selected( $s['help_placement'], 'tooltip' ); ?>><?php esc_html_e( 'Tooltip icon', 'chargeforms' ); ?></option>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Error Message Placement', 'chargeforms' ); ?></th>
					<td>
						<select name="error_placement">
							<option value="default" <?php selected( $s['error_placement'], 'default' ); ?>><?php esc_html_e( 'Use Global Settings default', 'chargeforms' ); ?></option>
							<option value="below" <?php selected( $s['error_placement'], 'below' ); ?>><?php esc_html_e( 'Below input element', 'chargeforms' ); ?></option>
							<option value="above" <?php selected( $s['error_placement'], 'above' ); ?>><?php esc_html_e( 'Above input element', 'chargeforms' ); ?></option>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Asterisk Position', 'chargeforms' ); ?></th>
					<td>
						<select name="asterisk_position">
							<option value="default" <?php selected( $s['asterisk_position'], 'default' ); ?>><?php esc_html_e( 'Use Global Settings default', 'chargeforms' ); ?></option>
							<option value="right" <?php selected( $s['asterisk_position'], 'right' ); ?>><?php esc_html_e( 'Right of label', 'chargeforms' ); ?></option>
							<option value="left" <?php selected( $s['asterisk_position'], 'left' ); ?>><?php esc_html_e( 'Left of label', 'chargeforms' ); ?></option>
						</select>
					</td>
				</tr>
			</table>

			<h2><?php esc_html_e( 'Other', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="chargeforms_extra_form_class"><?php esc_html_e( 'Extra Form CSS Class', 'chargeforms' ); ?></label></th>
					<td>
						<input type="text" id="chargeforms_extra_form_class" name="extra_form_class" class="regular-text" value="<?php echo esc_attr( $s['extra_form_class'] ); ?>" placeholder="my-custom-class">
						<p class="description"><?php esc_html_e( 'Added to the <form> element\'s class attribute — a hook for your own theme/plugin CSS to target this specific form.', 'chargeforms' ); ?></p>
					</td>
				</tr>
			</table>
		</div>
		<?php
	}

    private function render_marketing_integrations( array $integrations ) {
        foreach ( [ 'brevo' => 'Brevo', 'activecampaign' => 'ActiveCampaign' ] as $provider => $label ) {
            $config = wp_parse_args( $integrations[ $provider ] ?? [], [ 'enabled' => false, 'list_id' => '', 'first_attribute' => '', 'last_attribute' => '' ] );
            ?>
            <div class="chargeforms-card">
                <h2><?php echo esc_html( $label ); ?></h2>
                <p><label><input type="checkbox" name="<?php echo esc_attr( $provider . '_enabled' ); ?>" value="1" <?php checked( $config['enabled'] ); ?>> <?php esc_html_e( 'Synchronize contacts from this form', 'chargeforms' ); ?></label></p>
                <p class="description"><?php esc_html_e( 'Connect your account on the Integrations screen. Use this feed on forms where visitors agree to join the selected list. Email and name are read from this form’s Email and Name fields.', 'chargeforms' ); ?></p>
                <p><label><?php esc_html_e( 'List ID', 'chargeforms' ); ?> <input type="number" min="1" step="1" name="<?php echo esc_attr( $provider . '_list_id' ); ?>" value="<?php echo esc_attr( $config['list_id'] ); ?>"></label></p>
                <?php if ( 'brevo' === $provider ) : ?>
                    <p class="description"><?php esc_html_e( 'Optional name attributes must already exist in Brevo. Leave blank to synchronize email only.', 'chargeforms' ); ?></p>
                    <p><label><?php esc_html_e( 'First-name attribute', 'chargeforms' ); ?> <input type="text" name="brevo_first_attribute" value="<?php echo esc_attr( $config['first_attribute'] ); ?>" placeholder="FIRSTNAME"></label></p>
                    <p><label><?php esc_html_e( 'Last-name attribute', 'chargeforms' ); ?> <input type="text" name="brevo_last_attribute" value="<?php echo esc_attr( $config['last_attribute'] ); ?>" placeholder="LASTNAME"></label></p>
                <?php endif; ?>
            </div>
            <?php
        }
    }

	private function render_integrations( array $mc, array $slack, array $discord, array $telegram, array $notion, array $hubspot, array $sheets ) {
		?>
		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Mailchimp', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Subscribe to Audience', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="mailchimp_enabled" value="1" <?php checked( $mc['enabled'] ); ?>> <?php esc_html_e( 'Subscribe submitters to a Mailchimp audience when this form is submitted', 'chargeforms' ); ?></label>
						<?php if ( '' === Settings::get( 'mailchimp_api_key', '' ) ) : ?>
							<p class="description"><?php printf( /* translators: %s: link to Integrations page */ esc_html__( 'Connect a Mailchimp account under %s first.', 'chargeforms' ), '<a href="' . esc_url( admin_url( 'admin.php?page=chargeforms-integrations' ) ) . '">' . esc_html__( 'ChargeForms > Integrations', 'chargeforms' ) . '</a>' ); ?></p>
						<?php else : ?>
							<p>
								<label for="chargeforms-mailchimp-list-select"><?php esc_html_e( 'Audience:', 'chargeforms' ); ?></label>
								<select id="chargeforms-mailchimp-list-select" name="mailchimp_list_id" data-current-id="<?php echo esc_attr( $mc['list_id'] ); ?>" data-nonce="<?php echo esc_attr( wp_create_nonce( 'chargeforms_mailchimp_lists' ) ); ?>">
									<option value="<?php echo esc_attr( $mc['list_id'] ); ?>"><?php esc_html_e( 'Loading audiences…', 'chargeforms' ); ?></option>
								</select>
								<span id="chargeforms-mailchimp-list-status" class="chargeforms-mailchimp-list-status"></span>
							</p>
						<?php endif; ?>
						<p>
							<label for="chargeforms_mailchimp_tags"><?php esc_html_e( 'Tags:', 'chargeforms' ); ?></label>
							<input type="text" id="chargeforms_mailchimp_tags" name="mailchimp_tags" class="regular-text" value="<?php echo esc_attr( $mc['tags'] ); ?>" placeholder="<?php esc_attr_e( 'lead, website-form', 'chargeforms' ); ?>">
							<p class="description"><?php esc_html_e( 'Comma-separated. Optional — applied to every new subscriber from this form.', 'chargeforms' ); ?></p>
						</p>
						<p>
							<label><input type="checkbox" name="mailchimp_double_optin" value="1" <?php checked( $mc['double_optin'] ); ?>> <?php esc_html_e( 'Require the subscriber to confirm via a Mailchimp opt-in email before they count as subscribed', 'chargeforms' ); ?></label>
						</p>
						<p class="description"><?php esc_html_e( 'A form field of type "Email" supplies the address; a "Name" field, if present, is split into first/last name. A submission with no email value is skipped.', 'chargeforms' ); ?></p>
					</td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Slack', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Post to Slack', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="slack_enabled" value="1" <?php checked( $slack['enabled'] ); ?>> <?php esc_html_e( 'Post a message to Slack when this form is submitted', 'chargeforms' ); ?></label>
						<p>
							<label for="chargeforms_slack_webhook_url"><?php esc_html_e( 'Webhook URL:', 'chargeforms' ); ?></label>
							<input type="url" id="chargeforms_slack_webhook_url" name="slack_webhook_url" class="large-text" value="<?php echo esc_attr( $slack['webhook_url'] ); ?>" placeholder="<?php echo '' !== Settings::get( 'slack_default_webhook_url', '' ) ? esc_attr__( 'Leave blank to use the site-wide default', 'chargeforms' ) : esc_attr__( 'https://hooks.slack.com/services/…', 'chargeforms' ); ?>">
						</p>
						<p>
							<label for="chargeforms_slack_message_template"><?php esc_html_e( 'Message:', 'chargeforms' ); ?></label>
							<textarea id="chargeforms_slack_message_template" name="slack_message_template" rows="3" class="large-text" placeholder="<?php esc_attr_e( 'Leave blank for an auto-generated summary of every field, or write your own using {field_id} placeholders.', 'chargeforms' ); ?>"><?php echo esc_textarea( $slack['message_template'] ); ?></textarea>
						</p>
					</td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Discord', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Post to Discord', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="discord_enabled" value="1" <?php checked( $discord['enabled'] ); ?>> <?php esc_html_e( 'Post a message to Discord when this form is submitted', 'chargeforms' ); ?></label>
						<p>
							<label for="chargeforms_discord_webhook_url"><?php esc_html_e( 'Webhook URL:', 'chargeforms' ); ?></label>
							<input type="url" id="chargeforms_discord_webhook_url" name="discord_webhook_url" class="large-text" value="<?php echo esc_attr( $discord['webhook_url'] ); ?>" placeholder="<?php echo '' !== Settings::get( 'discord_default_webhook_url', '' ) ? esc_attr__( 'Leave blank to use the site-wide default', 'chargeforms' ) : esc_attr__( 'https://discord.com/api/webhooks/…', 'chargeforms' ); ?>">
						</p>
						<p>
							<label for="chargeforms_discord_message_template"><?php esc_html_e( 'Message:', 'chargeforms' ); ?></label>
							<textarea id="chargeforms_discord_message_template" name="discord_message_template" rows="3" class="large-text" placeholder="<?php esc_attr_e( 'Leave blank for an auto-generated summary of every field, or write your own using {field_id} placeholders.', 'chargeforms' ); ?>"><?php echo esc_textarea( $discord['message_template'] ); ?></textarea>
						</p>
					</td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Telegram', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Post to Telegram', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="telegram_enabled" value="1" <?php checked( $telegram['enabled'] ); ?>> <?php esc_html_e( 'Post a message to Telegram when this form is submitted', 'chargeforms' ); ?></label>
						<p>
							<label for="chargeforms_telegram_bot_token"><?php esc_html_e( 'Bot Token:', 'chargeforms' ); ?></label>
							<input type="password" id="chargeforms_telegram_bot_token" name="telegram_bot_token" class="large-text" autocomplete="new-password" value="<?php echo esc_attr( $telegram['bot_token'] ); ?>" placeholder="<?php echo '' !== Settings::get( 'telegram_default_bot_token', '' ) ? esc_attr__( 'Leave blank to use the site-wide default', 'chargeforms' ) : esc_attr__( 'Bot token from @BotFather…', 'chargeforms' ); ?>">
						</p>
						<p>
							<label for="chargeforms_telegram_chat_id"><?php esc_html_e( 'Chat ID:', 'chargeforms' ); ?></label>
							<input type="text" id="chargeforms_telegram_chat_id" name="telegram_chat_id" class="regular-text" value="<?php echo esc_attr( $telegram['chat_id'] ); ?>" placeholder="<?php echo '' !== Settings::get( 'telegram_default_chat_id', '' ) ? esc_attr__( 'Leave blank to use the site-wide default', 'chargeforms' ) : esc_attr__( '-1001234567890', 'chargeforms' ); ?>">
						</p>
						<p>
							<label for="chargeforms_telegram_message_template"><?php esc_html_e( 'Message:', 'chargeforms' ); ?></label>
							<textarea id="chargeforms_telegram_message_template" name="telegram_message_template" rows="3" class="large-text" placeholder="<?php esc_attr_e( 'Leave blank for an auto-generated summary of every field, or write your own using {field_id} placeholders.', 'chargeforms' ); ?>"><?php echo esc_textarea( $telegram['message_template'] ); ?></textarea>
						</p>
					</td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Notion', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Create Page', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="notion_enabled" value="1" <?php checked( $notion['enabled'] ); ?>> <?php esc_html_e( 'Create a page in a Notion database when this form is submitted', 'chargeforms' ); ?></label>
						<p>
							<label for="chargeforms_notion_token"><?php esc_html_e( 'Integration Token:', 'chargeforms' ); ?></label>
							<input type="password" id="chargeforms_notion_token" name="notion_token" class="large-text" autocomplete="new-password" value="<?php echo esc_attr( $notion['token'] ); ?>" placeholder="<?php echo '' !== Settings::get( 'notion_default_token', '' ) ? esc_attr__( 'Leave blank to use the site-wide default', 'chargeforms' ) : esc_attr__( 'secret_…', 'chargeforms' ); ?>">
						</p>
						<p>
							<label for="chargeforms_notion_database_id"><?php esc_html_e( 'Database ID:', 'chargeforms' ); ?></label>
							<input type="text" id="chargeforms_notion_database_id" name="notion_database_id" class="regular-text" value="<?php echo esc_attr( $notion['database_id'] ); ?>" placeholder="<?php echo '' !== Settings::get( 'notion_default_database_id', '' ) ? esc_attr__( 'Leave blank to use the site-wide default', 'chargeforms' ) : ''; ?>">
						</p>
						<p>
							<label for="chargeforms_notion_title_property"><?php esc_html_e( 'Title Property Name:', 'chargeforms' ); ?></label>
							<input type="text" id="chargeforms_notion_title_property" name="notion_title_property" class="regular-text" value="<?php echo esc_attr( $notion['title_property'] ); ?>" placeholder="Name">
							<p class="description"><?php esc_html_e( 'The name of your database\'s title column (Notion calls a new database\'s title column "Name" by default). Every other submitted field is written as a text property matching the field\'s own label — add matching columns to the database for the ones you want captured.', 'chargeforms' ); ?></p>
						</p>
					</td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'HubSpot', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Create/Update Contact', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="hubspot_enabled" value="1" <?php checked( $hubspot['enabled'] ); ?>> <?php esc_html_e( 'Create or update a HubSpot contact when this form is submitted', 'chargeforms' ); ?></label>
						<?php if ( '' === Settings::get( 'hubspot_access_token', '' ) ) : ?>
							<p class="description"><?php printf( /* translators: %s: link to Integrations page */ esc_html__( 'Connect a HubSpot account under %s first.', 'chargeforms' ), '<a href="' . esc_url( admin_url( 'admin.php?page=chargeforms-integrations' ) ) . '">' . esc_html__( 'ChargeForms > Integrations', 'chargeforms' ) . '</a>' ); ?></p>
						<?php endif; ?>
						<p class="description"><?php esc_html_e( 'A form field of type "Email" supplies the contact\'s email; a "Name" field, if present, sets first/last name. A submission with no email value is skipped.', 'chargeforms' ); ?></p>
					</td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Google Sheets', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Append to Sheet', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="sheets_enabled" value="1" <?php checked( $sheets['enabled'] ); ?>> <?php esc_html_e( 'Append a row to a Google Sheet when this form is submitted', 'chargeforms' ); ?></label>
						<?php if ( '' === Settings::get( 'google_sheets_service_account_json', '' ) ) : ?>
							<p class="description"><?php printf( /* translators: %s: link to Integrations page */ esc_html__( 'Connect a Google Sheets service account under %s first.', 'chargeforms' ), '<a href="' . esc_url( admin_url( 'admin.php?page=chargeforms-integrations' ) ) . '">' . esc_html__( 'ChargeForms > Integrations', 'chargeforms' ) . '</a>' ); ?></p>
						<?php endif; ?>
						<p>
							<label for="chargeforms_sheets_spreadsheet_id"><?php esc_html_e( 'Spreadsheet ID:', 'chargeforms' ); ?></label>
							<input type="text" id="chargeforms_sheets_spreadsheet_id" name="sheets_spreadsheet_id" class="regular-text" value="<?php echo esc_attr( $sheets['spreadsheet_id'] ); ?>" placeholder="<?php esc_attr_e( 'From the sheet\'s URL: …/d/THIS_PART/edit', 'chargeforms' ); ?>">
						</p>
						<p>
							<label for="chargeforms_sheets_sheet_name"><?php esc_html_e( 'Sheet/tab name:', 'chargeforms' ); ?></label>
							<input type="text" id="chargeforms_sheets_sheet_name" name="sheets_sheet_name" class="regular-text" value="<?php echo esc_attr( $sheets['sheet_name'] ); ?>" placeholder="Sheet1">
						</p>
						<p class="description"><?php esc_html_e( 'Don\'t forget to share the spreadsheet with the service account\'s email address (found in the JSON key as "client_email") — otherwise it can\'t write to it.', 'chargeforms' ); ?></p>
					</td>
				</tr>
			</table>
		</div>
		<?php
	}

	private function render_post_fields( array $s ) {
		?>
		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Post Fields', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Create WordPress Post', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="create_post_enabled" value="1" <?php checked( $s['create_post_enabled'] ); ?>> <?php esc_html_e( 'Create a post from this form\'s submitted Post Title / Post Content / Post Excerpt fields', 'chargeforms' ); ?></label>
						<p class="description"><?php esc_html_e( 'Add a Post Title and/or Post Content field to the form for this to have anything to create the post from.', 'chargeforms' ); ?></p>
						<p>
							<label><?php esc_html_e( 'Post Type:', 'chargeforms' ); ?>
								<select name="create_post_type">
									<option value="post" <?php selected( $s['create_post_type'], 'post' ); ?>><?php esc_html_e( 'Post', 'chargeforms' ); ?></option>
									<option value="page" <?php selected( $s['create_post_type'], 'page' ); ?>><?php esc_html_e( 'Page', 'chargeforms' ); ?></option>
								</select>
							</label>
							&nbsp;&nbsp;
							<label><?php esc_html_e( 'Status:', 'chargeforms' ); ?>
								<select name="create_post_status">
									<option value="draft" <?php selected( $s['create_post_status'], 'draft' ); ?>><?php esc_html_e( 'Draft', 'chargeforms' ); ?></option>
									<option value="pending" <?php selected( $s['create_post_status'], 'pending' ); ?>><?php esc_html_e( 'Pending Review', 'chargeforms' ); ?></option>
									<option value="publish" <?php selected( $s['create_post_status'], 'publish' ); ?>><?php esc_html_e( 'Published', 'chargeforms' ); ?></option>
								</select>
							</label>
						</p>
					</td>
				</tr>
			</table>
		</div>
		<?php
	}

	/** Same subset as CONFIRMATION_OPERATORS — see that constant's own comment for why the multi-value operators (between/in_list/regex) aren't offered in this one-line-per-row UI. */
	const VALIDATION_OPERATORS = self::CONFIRMATION_OPERATORS;

	const MAX_VALIDATION_RULES = 5;

	private function render_restrictions( array $s, array $fields = [] ) {
		?>
		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Restrictions', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Require Login', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="require_login" value="1" <?php checked( $s['require_login'] ); ?>> <?php esc_html_e( 'Only logged-in visitors can submit this form', 'chargeforms' ); ?></label>
						<p><input type="text" name="require_login_message" class="large-text" value="<?php echo esc_attr( $s['require_login_message'] ); ?>"></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Deny Empty Submissions', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="deny_empty_submission" value="1" <?php checked( $s['deny_empty_submission'] ); ?>> <?php esc_html_e( 'Reject a submission where every field was left blank', 'chargeforms' ); ?></label>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Limit Number of Entries', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="limit_entries_enabled" value="1" <?php checked( $s['limit_entries_enabled'] ); ?>> <?php esc_html_e( 'Stop accepting submissions after a maximum entry count', 'chargeforms' ); ?></label>
						<p>
							<label><?php esc_html_e( 'Max entries:', 'chargeforms' ); ?> <input type="number" min="1" name="limit_entries_count" value="<?php echo esc_attr( $s['limit_entries_count'] ); ?>" style="width:100px;"></label>
						</p>
						<p><input type="text" name="limit_entries_message" class="large-text" value="<?php echo esc_attr( $s['limit_entries_message'] ); ?>"></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Schedule Form', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="schedule_enabled" value="1" <?php checked( $s['schedule_enabled'] ); ?>> <?php esc_html_e( 'Only accept submissions within a date range', 'chargeforms' ); ?></label>
						<p>
							<label><?php esc_html_e( 'Start:', 'chargeforms' ); ?> <input type="datetime-local" name="schedule_start" value="<?php echo esc_attr( $s['schedule_start'] ); ?>"></label>
							&nbsp;&nbsp;
							<label><?php esc_html_e( 'End:', 'chargeforms' ); ?> <input type="datetime-local" name="schedule_end" value="<?php echo esc_attr( $s['schedule_end'] ); ?>"></label>
						</p>
						<p><?php esc_html_e( 'Before start:', 'chargeforms' ); ?> <input type="text" name="schedule_pending_message" class="large-text" value="<?php echo esc_attr( $s['schedule_pending_message'] ); ?>"></p>
						<p><?php esc_html_e( 'After end:', 'chargeforms' ); ?> <input type="text" name="schedule_expired_message" class="large-text" value="<?php echo esc_attr( $s['schedule_expired_message'] ); ?>"></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'IP Based Restriction', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="restrict_ip_enabled" value="1" <?php checked( $s['restrict_ip_enabled'] ); ?>> <?php esc_html_e( 'Block submissions from specific IP addresses', 'chargeforms' ); ?></label>
						<p>
							<textarea name="restrict_ip_list" class="large-text code" rows="3" placeholder="<?php esc_attr_e( "One IP address per line, e.g.\n203.0.113.4", 'chargeforms' ); ?>"><?php echo esc_textarea( $s['restrict_ip_list'] ); ?></textarea>
						</p>
						<p><input type="text" name="restrict_ip_message" class="large-text" value="<?php echo esc_attr( $s['restrict_ip_message'] ); ?>"></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Keyword Based Restriction', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="restrict_keyword_enabled" value="1" <?php checked( $s['restrict_keyword_enabled'] ); ?>> <?php esc_html_e( 'Reject a submission if any field contains one of these words', 'chargeforms' ); ?></label>
						<p>
							<textarea name="restrict_keyword_list" class="large-text code" rows="3" placeholder="<?php esc_attr_e( "One word or phrase per line — matched anywhere in any field, not case-sensitive.\ne.g.\nviagra\ncasino", 'chargeforms' ); ?>"><?php echo esc_textarea( $s['restrict_keyword_list'] ); ?></textarea>
						</p>
						<p><input type="text" name="restrict_keyword_message" class="large-text" value="<?php echo esc_attr( $s['restrict_keyword_message'] ); ?>"></p>
					</td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Advanced Form Validation', 'chargeforms' ); ?></h2>
			<p class="description"><?php esc_html_e( 'Set rules on submitted values and block the submission when they match — useful against spam/bot submissions a required-field check alone won\'t catch.', 'chargeforms' ); ?></p>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Status', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="validation_enabled" value="1" <?php checked( $s['validation_enabled'] ); ?>> <?php esc_html_e( 'Enable Advanced Form Validation', 'chargeforms' ); ?></label>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Match', 'chargeforms' ); ?></th>
					<td>
						<select name="validation_match">
							<option value="all" <?php selected( $s['validation_match'], 'all' ); ?>><?php esc_html_e( 'All of the following match', 'chargeforms' ); ?></option>
							<option value="any" <?php selected( $s['validation_match'], 'any' ); ?>><?php esc_html_e( 'Any of the following match', 'chargeforms' ); ?></option>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Conditions', 'chargeforms' ); ?></th>
					<td>
						<div class="chargeforms-table-scroll">
						<table class="widefat striped">
							<thead>
								<tr>
									<th><?php esc_html_e( 'Field', 'chargeforms' ); ?></th>
									<th><?php esc_html_e( 'Operator', 'chargeforms' ); ?></th>
									<th><?php esc_html_e( 'Value', 'chargeforms' ); ?></th>
								</tr>
							</thead>
							<tbody>
								<?php $validation_rows = array_values( $s['validation_rules'] ); ?>
								<?php for ( $i = 0; $i < self::MAX_VALIDATION_RULES; $i++ ) : ?>
									<?php $row = $validation_rows[ $i ] ?? []; ?>
									<tr>
										<td>
											<select name="validation_rules[<?php echo (int) $i; ?>][field_id]">
												<option value=""><?php esc_html_e( '— none —', 'chargeforms' ); ?></option>
												<?php foreach ( $fields as $field ) : ?>
													<?php if ( empty( $field['id'] ) ) { continue; } ?>
													<option value="<?php echo esc_attr( $field['id'] ); ?>" <?php selected( $row['field_id'] ?? '', $field['id'] ); ?>><?php echo esc_html( $field['label'] ?? $field['id'] ); ?></option>
												<?php endforeach; ?>
											</select>
										</td>
										<td>
											<select name="validation_rules[<?php echo (int) $i; ?>][operator]">
												<?php foreach ( self::VALIDATION_OPERATORS as $op_key => $op_label ) : ?>
													<option value="<?php echo esc_attr( $op_key ); ?>" <?php selected( $row['operator'] ?? 'is', $op_key ); ?>><?php echo esc_html( $op_label ); ?></option>
												<?php endforeach; ?>
											</select>
										</td>
										<td><input type="text" name="validation_rules[<?php echo (int) $i; ?>][value]" class="regular-text" value="<?php echo esc_attr( $row['value'] ?? '' ); ?>"></td>
									</tr>
								<?php endfor; ?>
							</tbody>
						</table>
						</div>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Validation Type', 'chargeforms' ); ?></th>
					<td>
						<label style="margin-right:16px;"><input type="radio" name="validation_invert" value="0" <?php checked( ! $s['validation_invert'] ); ?>> <?php esc_html_e( 'Fail the submission if conditions met', 'chargeforms' ); ?></label>
						<label><input type="radio" name="validation_invert" value="1" <?php checked( $s['validation_invert'] ); ?>> <?php esc_html_e( 'Let the submission through only if conditions met', 'chargeforms' ); ?></label>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Error Message', 'chargeforms' ); ?></th>
					<td><input type="text" name="validation_message" class="large-text" value="<?php echo esc_attr( $s['validation_message'] ); ?>"></td>
				</tr>
			</table>
		</div>

		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Compliance', 'chargeforms' ); ?></h2>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Delete Entry Data', 'chargeforms' ); ?></th>
					<td>
						<label><input type="checkbox" name="delete_entry_data" value="1" <?php checked( $s['delete_entry_data'] ); ?>> <?php esc_html_e( 'Delete the submitted field values right after this form processes them', 'chargeforms' ); ?></label>
						<p class="description"><?php esc_html_e( 'The entry still counts toward reports and any entry limit, and the notification/integrations above still run normally — only the stored field values are wiped afterward, so no personal data sits in the database at rest.', 'chargeforms' ); ?></p>
					</td>
				</tr>
			</table>
		</div>
		<?php
	}

	/** Comma-separated email list → comma-separated, each address individually validated, invalid ones silently dropped rather than rejecting the whole save. */
	private static function sanitize_email_list( $raw ) {
		$emails = array_filter( array_map( 'sanitize_email', array_map( 'trim', explode( ',', (string) $raw ) ) ) );
		return implode( ', ', $emails );
	}

	/**
	 * Rebuilt around the tab split (see class doc comment): starts from the
	 * form's EXISTING settings and only overwrites the group whose tab was
	 * actually submitted (`chargeforms_settings_tab`), rather than
	 * reconstructing the entire settings blob from $_POST every time —
	 * that would silently blank out every OTHER tab's settings, since only
	 * the active tab's fields are ever present in $_POST now.
	 */
	public function handle_save() {
		$form_id = isset( $_POST['form_id'] ) ? (int) $_POST['form_id'] : 0;

		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_save_form_settings_' . $form_id ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}

		$form = Form::get( $form_id );
		if ( ! $form ) {
			wp_die( esc_html__( 'Form not found.', 'chargeforms' ), 404 );
		}

		$data     = wp_unslash( $_POST ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		$tab      = isset( $data['chargeforms_settings_tab'] ) && in_array( $data['chargeforms_settings_tab'], self::TABS, true ) ? $data['chargeforms_settings_tab'] : 'confirmation';
		$settings = is_array( $form['settings'] ?? null ) ? $form['settings'] : [];

		if ( 'confirmation' === $tab ) {
			$settings['receipt_enabled']          = ! empty( $data['receipt_enabled'] );
			$settings['receipt_send_to_field']    = sanitize_text_field( $data['receipt_send_to_field'] ?? '' );
			$settings['receipt_subject']          = sanitize_text_field( $data['receipt_subject'] ?? '' );
			$settings['receipt_message']          = wp_kses_post( $data['receipt_message'] ?? '' );
			$settings['confirmation_type']        = in_array( $data['confirmation_type'] ?? '', [ 'message', 'redirect' ], true ) ? $data['confirmation_type'] : 'message';
			$settings['success_message']          = ! empty( $data['success_message'] ) ? sanitize_text_field( $data['success_message'] ) : '';
			$settings['redirect_url']             = ! empty( $data['redirect_url'] ) ? esc_url_raw( $data['redirect_url'] ) : '';
			$settings['redirect_query_string']    = ! empty( $data['redirect_query_string'] );
			$settings['double_optin']             = in_array( $data['double_optin'] ?? '', [ 'on', 'off', 'default' ], true ) ? $data['double_optin'] : 'default';
			$settings['landing_page_enabled']     = ! empty( $data['landing_page_enabled'] );

			$confirmations = [];
			foreach ( (array) ( $data['confirmations'] ?? [] ) as $row ) {
				$field_id = sanitize_text_field( $row['field_id'] ?? '' );
				if ( '' === $field_id ) {
					continue; // Blank row — the "— none —" placeholder, or never filled in.
				}
				$confirmations[] = [
					'field_id'     => $field_id,
					'operator'     => array_key_exists( $row['operator'] ?? '', self::CONFIRMATION_OPERATORS ) ? $row['operator'] : 'is',
					'value'        => sanitize_text_field( $row['value'] ?? '' ),
					'type'         => in_array( $row['type'] ?? '', [ 'message', 'redirect' ], true ) ? $row['type'] : 'message',
					'message'      => sanitize_text_field( $row['message'] ?? '' ),
					'redirect_url' => ! empty( $row['redirect_url'] ) ? esc_url_raw( $row['redirect_url'] ) : '',
				];
			}
			$settings['confirmations'] = $confirmations;
		} elseif ( 'layout' === $tab ) {
			$settings['label_placement']    = in_array( $data['label_placement'] ?? '', [ 'top', 'left' ], true ) ? $data['label_placement'] : 'default';
			$settings['help_placement']     = in_array( $data['help_placement'] ?? '', [ 'below', 'tooltip' ], true ) ? $data['help_placement'] : 'default';
			$settings['error_placement']    = in_array( $data['error_placement'] ?? '', [ 'below', 'above' ], true ) ? $data['error_placement'] : 'default';
			$settings['asterisk_position']  = in_array( $data['asterisk_position'] ?? '', [ 'right', 'left' ], true ) ? $data['asterisk_position'] : 'default';
			$settings['extra_form_class']   = sanitize_html_class( $data['extra_form_class'] ?? '' );
			$settings['submit_button_text'] = sanitize_text_field( $data['submit_button_text'] ?? __( 'Submit', 'chargeforms' ) );
			if ( '' === $settings['submit_button_text'] ) { $settings['submit_button_text'] = __( 'Submit', 'chargeforms' ); }
			$settings['conversational_mode'] = ! empty( $data['conversational_mode'] );
		} elseif ( 'integrations' === $tab ) {
			// Preserves any OTHER integration's per-form config that might
			// exist under settings.integrations beyond these four (none do
			// yet — Webhook is site-wide only) rather than blindly
			// replacing the whole `integrations` key.
			$existing_integrations = is_array( $settings['integrations'] ?? null ) ? $settings['integrations'] : [];

			$existing_integrations['mailchimp'] = [
				'enabled'      => ! empty( $data['mailchimp_enabled'] ),
				'list_id'      => sanitize_text_field( $data['mailchimp_list_id'] ?? '' ),
				'tags'         => sanitize_text_field( $data['mailchimp_tags'] ?? '' ),
				'double_optin' => ! empty( $data['mailchimp_double_optin'] ),
			];
			$existing_integrations['slack'] = [
				'enabled'          => ! empty( $data['slack_enabled'] ),
				'webhook_url'      => ! empty( $data['slack_webhook_url'] ) ? esc_url_raw( $data['slack_webhook_url'] ) : '',
				'message_template' => sanitize_textarea_field( $data['slack_message_template'] ?? '' ),
			];
			$existing_integrations['discord'] = [
				'enabled'          => ! empty( $data['discord_enabled'] ),
				'webhook_url'      => ! empty( $data['discord_webhook_url'] ) ? esc_url_raw( $data['discord_webhook_url'] ) : '',
				'message_template' => sanitize_textarea_field( $data['discord_message_template'] ?? '' ),
			];
			$existing_integrations['telegram'] = [
				'enabled'          => ! empty( $data['telegram_enabled'] ),
				'bot_token'        => sanitize_text_field( $data['telegram_bot_token'] ?? '' ),
				'chat_id'          => sanitize_text_field( $data['telegram_chat_id'] ?? '' ),
				'message_template' => sanitize_textarea_field( $data['telegram_message_template'] ?? '' ),
			];
			$existing_integrations['notion'] = [
				'enabled'        => ! empty( $data['notion_enabled'] ),
				'token'          => sanitize_text_field( $data['notion_token'] ?? '' ),
				'database_id'    => sanitize_text_field( $data['notion_database_id'] ?? '' ),
				'title_property' => sanitize_text_field( $data['notion_title_property'] ?? '' ),
			];
			$existing_integrations['hubspot'] = [
				'enabled' => ! empty( $data['hubspot_enabled'] ),
			];
			$existing_integrations['sheets'] = [
				'enabled'        => ! empty( $data['sheets_enabled'] ),
				'spreadsheet_id' => sanitize_text_field( $data['sheets_spreadsheet_id'] ?? '' ),
				'sheet_name'     => sanitize_text_field( $data['sheets_sheet_name'] ?? '' ),
			];

			foreach ( [ 'brevo', 'activecampaign' ] as $provider ) {
                $existing_integrations[ $provider ] = [
                    'enabled' => ! empty( $data[ $provider . '_enabled' ] ),
                    'list_id' => absint( $data[ $provider . '_list_id' ] ?? 0 ),
                    'first_attribute' => strtoupper( sanitize_key( $data[ $provider . '_first_attribute' ] ?? '' ) ),
                    'last_attribute' => strtoupper( sanitize_key( $data[ $provider . '_last_attribute' ] ?? '' ) ),
                ];
            }
			$settings['integrations'] = $existing_integrations;
		} elseif ( 'post-fields' === $tab ) {
			$settings['create_post_enabled'] = ! empty( $data['create_post_enabled'] );
			$settings['create_post_type']    = in_array( $data['create_post_type'] ?? '', [ 'post', 'page' ], true ) ? $data['create_post_type'] : 'post';
			$settings['create_post_status']  = in_array( $data['create_post_status'] ?? '', [ 'draft', 'pending', 'publish' ], true ) ? $data['create_post_status'] : 'draft';
		} elseif ( 'restrictions' === $tab ) {
			$settings['require_login']            = ! empty( $data['require_login'] );
			$settings['require_login_message']    = sanitize_text_field( $data['require_login_message'] ?? '' );
			$settings['deny_empty_submission']    = ! empty( $data['deny_empty_submission'] );
			$settings['limit_entries_enabled']    = ! empty( $data['limit_entries_enabled'] );
			$settings['limit_entries_count']      = max( 1, (int) ( $data['limit_entries_count'] ?? 100 ) );
			$settings['limit_entries_message']    = sanitize_text_field( $data['limit_entries_message'] ?? '' );
			$settings['schedule_enabled']         = ! empty( $data['schedule_enabled'] );
			$settings['schedule_start']           = sanitize_text_field( $data['schedule_start'] ?? '' );
			$settings['schedule_end']             = sanitize_text_field( $data['schedule_end'] ?? '' );
			$settings['schedule_pending_message'] = sanitize_text_field( $data['schedule_pending_message'] ?? '' );
			$settings['schedule_expired_message'] = sanitize_text_field( $data['schedule_expired_message'] ?? '' );
			$settings['restrict_ip_enabled']      = ! empty( $data['restrict_ip_enabled'] );
			$settings['restrict_ip_list']         = sanitize_textarea_field( $data['restrict_ip_list'] ?? '' );
			$settings['restrict_ip_message']      = sanitize_text_field( $data['restrict_ip_message'] ?? '' );
			$settings['restrict_keyword_enabled'] = ! empty( $data['restrict_keyword_enabled'] );
			$settings['restrict_keyword_list']    = sanitize_textarea_field( $data['restrict_keyword_list'] ?? '' );
			$settings['restrict_keyword_message'] = sanitize_text_field( $data['restrict_keyword_message'] ?? '' );

			$settings['validation_enabled'] = ! empty( $data['validation_enabled'] );
			$settings['validation_match']   = 'any' === ( $data['validation_match'] ?? '' ) ? 'any' : 'all';
			$settings['validation_invert']  = ! empty( $data['validation_invert'] );
			$settings['validation_message'] = sanitize_text_field( $data['validation_message'] ?? '' );
			$validation_rules = [];
			foreach ( (array) ( $data['validation_rules'] ?? [] ) as $row ) {
				$field_id = sanitize_text_field( $row['field_id'] ?? '' );
				if ( '' === $field_id ) {
					continue;
				}
				$validation_rules[] = [
					'field_id' => $field_id,
					'operator' => array_key_exists( $row['operator'] ?? '', self::VALIDATION_OPERATORS ) ? $row['operator'] : 'is',
					'value'    => sanitize_text_field( $row['value'] ?? '' ),
				];
			}
			$settings['validation_rules'] = $validation_rules;

			$settings['delete_entry_data']        = ! empty( $data['delete_entry_data'] );
		}

		Form::update( $form_id, [ 'settings' => $settings ] );

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=' . $tab . '&chargeforms_notice=1' ) );
		exit;
	}

	/**
	 * Roadmap issue #20 ("no... test email"): sends a real notification
	 * immediately, through the exact same Includes\Notifications::send()
	 * path (and Notification_Log record — visible at Tools > Notifications
	 * right after) a real submission would use, with placeholder values in
	 * place of actual entry data. entry_id is 0 (no real entry exists) —
	 * SubmissionHandler::send_entry_notification() accepts that as-is
	 * since it never does anything with entry_id besides pass it through
	 * to the log record.
	 */
	public function handle_send_test() {
		$form_id = isset( $_POST['form_id'] ) ? (int) $_POST['form_id'] : 0;

		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_send_test_notification_' . $form_id ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}

		$form = Form::get( $form_id );
		if ( ! $form ) {
			wp_die( esc_html__( 'Form not found.', 'chargeforms' ), 404 );
		}

		$sample_values = [];
		foreach ( $form['fields'] as $field ) {
			if ( ! empty( $field['id'] ) ) {
				$sample_values[ $field['id'] ] = __( '(sample value)', 'chargeforms' );
			}
		}

		\ChargeForms\Frontend\SubmissionHandler::send_entry_notification( $form, $sample_values, 0, '', true );

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-form-settings&form_id=' . $form_id . '&section=notifications&chargeforms_test_sent=1' ) );
		exit;
	}
}

