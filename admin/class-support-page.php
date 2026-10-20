<?php

namespace ChargeForms\Admin;

use ChargeForms\Includes\Icon;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * ChargeForms > Support. Self-contained help content plus a system info
 * block a user can paste into a support request. No external links or
 * media are fabricated here — no promotional video (ChargeForms doesn't have
 * one), only mailto: to the site's own admin email.
 */
class Support_Page {

	public function __construct() {
		add_action( 'admin_menu', [ $this, 'register' ] );
	}

	public function register() {
		add_submenu_page(
			'chargeforms',
			__( 'Support', 'chargeforms' ),
			__( 'Support', 'chargeforms' ),
			'chargeforms_manage_forms',
			'chargeforms-support',
			[ $this, 'render' ]
		);
	}

	/** Topic => docs anchor slug — the "User Guides" list, each linking out to the full doc on chargeforms.com. */
	private function guides() {
		return [
			__( 'Adding a new form', 'chargeforms' )                     => 'adding-a-new-form',
			__( 'Setting up form submission confirmation', 'chargeforms' ) => 'form-submission-confirmation',
			__( 'Form layout settings', 'chargeforms' )                  => 'form-layout-settings',
			__( 'Conditional logic', 'chargeforms' )                     => 'conditional-logic',
			__( 'Managing form submissions', 'chargeforms' )             => 'managing-form-submissions',
			__( 'Setting up email notifications', 'chargeforms' )        => 'email-notifications',
			__( 'Webhook integration', 'chargeforms' )                   => 'webhook-integration',
			__( 'Form restrictions and scheduling', 'chargeforms' )      => 'form-restrictions-and-scheduling',
			__( 'Double opt-in confirmation', 'chargeforms' )            => 'double-opt-in-confirmation',
			__( 'Available field types', 'chargeforms' )                 => 'available-field-types',
		];
	}

	public function render() {
		?>
		<div class="wrap chargeforms-wrap">
			<?php Page_Header::render( 'chargeforms-support' ); ?>
			<div class="chargeforms-page-title-block">
				<h1><?php esc_html_e( 'Support', 'chargeforms' ); ?></h1>
				<div class="chargeforms-page-subtitle"><?php esc_html_e( 'Get a form live in four steps, or find what broke.', 'chargeforms' ); ?></div>
			</div>

			<div class="chargeforms-support-columns">
				<div class="chargeforms-support-card">
					<div class="chargeforms-support-card-head">
						<span class="chargeforms-support-card-icon" style="background:#6c4ef51a;color:#6c4ef5;"><?php Icon::render( 'sparkles', 16 ); ?></span>
						<h2><?php esc_html_e( 'Get Started with ChargeForms', 'chargeforms' ); ?></h2>
					</div>
					<p><?php esc_html_e( 'Getting started with ChargeForms is easier than you\'d think — you don\'t need to be a developer.', 'chargeforms' ); ?></p>
					<ol class="chargeforms-support-steps">
						<li><span><?php esc_html_e( 'ChargeForms > New Form to pick a template and open the builder.', 'chargeforms' ); ?></span></li>
						<li><span><?php esc_html_e( 'Click the + button on the canvas (or the "Input Fields" tab on the right) to add a field, then click a field to edit its settings on the right.', 'chargeforms' ); ?></span></li>
						<li><span><?php esc_html_e( 'Save Form, then copy the shortcode shown at the top of the builder.', 'chargeforms' ); ?></span></li>
						<li><span><?php esc_html_e( 'Paste the shortcode into any page or post to display the form.', 'chargeforms' ); ?></span></li>
						<li><span><?php esc_html_e( 'Submissions appear under ChargeForms > Entries.', 'chargeforms' ); ?></span></li>
					</ol>
				</div>

				<div class="chargeforms-support-card">
					<div class="chargeforms-support-card-head">
						<span class="chargeforms-support-card-icon" style="background:#1a7efb1a;color:#1a7efb;"><?php Icon::render( 'book-open', 16 ); ?></span>
						<h2><?php esc_html_e( 'User Guides', 'chargeforms' ); ?></h2>
					</div>
					<p><?php esc_html_e( 'Click a topic below to open the full guide on chargeforms.com.', 'chargeforms' ); ?></p>
					<div class="chargeforms-guide-list" id="chargeforms-guide-list">
						<?php foreach ( $this->guides() as $topic => $slug ) : ?>
							<a class="chargeforms-guide-item" href="<?php echo esc_url( 'https://chargeforms.com/docs#' . $slug ); ?>" target="_blank" rel="noopener noreferrer">
								<span><?php echo esc_html( $topic ); ?></span>
								<?php Icon::render( 'external-link', 14 ); ?>
							</a>
						<?php endforeach; ?>
					</div>
				</div>
			</div>

			<div class="chargeforms-support-columns">
				<div class="chargeforms-support-card">
					<div class="chargeforms-support-card-head">
						<span class="chargeforms-support-card-icon" style="background:#fcbe2d1a;color:#c58a00;"><?php Icon::render( 'wrench', 16 ); ?></span>
						<h2><?php esc_html_e( 'Troubleshooting', 'chargeforms' ); ?></h2>
					</div>
					<ul>
						<li><?php esc_html_e( "Not receiving notification emails? Check ChargeForms > Global Settings for the notification address, and confirm your host's mail delivery works (wp_mail depends on it).", 'chargeforms' ); ?></li>
						<li><?php esc_html_e( 'Form not showing on the page? Make sure the shortcode ID matches the form and the form status is Published.', 'chargeforms' ); ?></li>
						<li><?php esc_html_e( 'Webhook not firing? Check the URL under ChargeForms > Integrations and confirm the target endpoint accepts POST requests with a JSON body.', 'chargeforms' ); ?></li>
					</ul>
				</div>

				<div class="chargeforms-support-card">
					<div class="chargeforms-support-card-head">
						<span class="chargeforms-support-card-icon" style="background:#00b27f1a;color:#00b27f;"><?php Icon::render( 'mail', 16 ); ?></span>
						<h2><?php esc_html_e( 'Contact & System Info', 'chargeforms' ); ?></h2>
					</div>
					<p><?php esc_html_e( 'For help with this installation, reach your site administrator:', 'chargeforms' ); ?></p>
					<p>
						<a href="mailto:<?php echo esc_attr( get_option( 'admin_email' ) ); ?>"><?php echo esc_html( get_option( 'admin_email' ) ); ?></a>
					</p>
					<p class="description">
						<?php esc_html_e( 'For ChargeForms product support, email', 'chargeforms' ); ?>
						<a href="mailto:info@chargeforms.com">info@chargeforms.com</a>.
					</p>
					<p class="description"><?php esc_html_e( 'Include this when reporting an issue:', 'chargeforms' ); ?></p>
					<div class="chargeforms-system-info-wrap">
						<textarea readonly rows="4" class="chargeforms-system-info" id="chargeforms-system-info"><?php
							printf(
								"ChargeForms: %s\nWordPress: %s\nPHP: %s\nSite URL: %s\n",
								esc_html( CHARGEFORMS_VERSION ),
								esc_html( get_bloginfo( 'version' ) ),
								esc_html( PHP_VERSION ),
								esc_html( home_url() )
							);
						?></textarea>
						<button type="button" class="button chargeforms-copy-btn" id="chargeforms-copy-system-info" data-copy-target="chargeforms-system-info" data-copied-label="<?php esc_attr_e( 'Copied!', 'chargeforms' ); ?>">
							<?php Icon::render( 'clipboard', 13 ); ?>
							<span class="chargeforms-copy-btn-label"><?php esc_html_e( 'Copy', 'chargeforms' ); ?></span>
						</button>
					</div>
				</div>
			</div>
		</div>
		<?php
	}
}
