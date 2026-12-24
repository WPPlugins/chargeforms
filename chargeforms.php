<?php
/**
 * Plugin Name:       ChargeForms
 * Plugin URI:         https://chargeforms.com
 * Description:        A fast, free drag-and-drop form builder for WordPress — conditional logic, entry management, and payments, built in.
 * Version:            0.270.17
 * Requires at least:  6.2
 * Requires PHP:       7.4
 * Author:             ChargeForms
 * License:             GPL v2 or later
 * License URI:         https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:         chargeforms
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit; // No direct access.
}

define( 'CHARGEFORMS_VERSION', get_file_data( __FILE__, [ 'Version' => 'Version' ] )['Version'] );
define( 'CHARGEFORMS_FILE', __FILE__ );
define( 'CHARGEFORMS_PATH', plugin_dir_path( __FILE__ ) );
define( 'CHARGEFORMS_URL', plugin_dir_url( __FILE__ ) );
define( 'CHARGEFORMS_BASENAME', plugin_basename( __FILE__ ) );

spl_autoload_register( function ( $class ) {
	if ( strpos( $class, 'ChargeForms\\' ) !== 0 ) {
		return;
	}

	$relative = substr( $class, strlen( 'ChargeForms\\' ) );
	$parts    = explode( '\\', $relative );
	$class_name = array_pop( $parts );

	$dir = CHARGEFORMS_PATH;
	if ( ! empty( $parts ) ) {
		$dir .= strtolower( implode( '/', $parts ) ) . '/';
	} else {
		$dir .= 'includes/';
	}

	$kebab = preg_replace( '/(?<!^)[A-Z]/', '-$0', $class_name );
	$kebab = str_replace( '_', '-', $kebab );
	$kebab = strtolower( preg_replace( '/-+/', '-', $kebab ) );

	$file = $dir . 'class-' . $kebab . '.php';

	if ( file_exists( $file ) ) {
		require_once $file;
	}
} );

register_activation_hook( __FILE__, [ 'ChargeForms\\Includes\\Install', 'activate' ] );
register_deactivation_hook( __FILE__, [ 'ChargeForms\\Includes\\Install', 'deactivate' ] );

function chargeforms_boot() {
	\ChargeForms\Includes\Logic\Rule_Migrator::boot();
	\ChargeForms\Includes\Install::maybe_upgrade();

	new \ChargeForms\Includes\RestApi();
	\ChargeForms\Includes\Email\Email_Manager::boot();
	\ChargeForms\Includes\Integrations\Integration_Manager::boot();
	\ChargeForms\Includes\Email_Summaries::boot();
	\ChargeForms\Includes\Elementor_Integration::boot();
	\ChargeForms\Includes\Notifications::boot();
	\ChargeForms\Includes\Integrations\Webhook_Integration::boot();
	\ChargeForms\Includes\Integrations\Mailchimp_Integration::boot();
	\ChargeForms\Includes\Integrations\Slack_Integration::boot();
	\ChargeForms\Includes\Integrations\Discord_Integration::boot();
	\ChargeForms\Includes\Integrations\Telegram_Integration::boot();
	\ChargeForms\Includes\Integrations\Notion_Integration::boot();
	\ChargeForms\Includes\Integrations\Hubspot_Integration::boot();
	\ChargeForms\Includes\Integrations\Marketing_Integration::boot();
	\ChargeForms\Includes\Integrations\Google_Sheets_Integration::boot();
	\ChargeForms\Includes\Subscription_Reconciler::boot();
	\ChargeForms\Includes\Subscription_Portal::boot();
	\ChargeForms\Includes\Draft_Cleanup::boot();
	\ChargeForms\Includes\License_Cron::boot();
	new \ChargeForms\Frontend\Shortcode();
	new \ChargeForms\Frontend\SubmissionHandler();
	new \ChargeForms\Frontend\LandingPage();

	if ( is_admin() ) {
		new \ChargeForms\Admin\Menu();
		new \ChargeForms\Admin\Dashboard_Page();
		new \ChargeForms\Admin\Forms_List_Page();
		new \ChargeForms\Admin\New_Form_Page();
		new \ChargeForms\Admin\Builder_Page();
		new \ChargeForms\Admin\Form_Settings_Page();
		new \ChargeForms\Admin\Entries_Page();
		new \ChargeForms\Admin\Reports_Page();
		new \ChargeForms\Admin\Payments_Page();
		new \ChargeForms\Admin\Settings_Page();
		new \ChargeForms\Admin\Tools_Page();
		new \ChargeForms\Admin\Integrations_Page();
		new \ChargeForms\Admin\Support_Page();
		new \ChargeForms\Admin\Delivery_Health_Notice();
		new \ChargeForms\Admin\Competing_Plugin_Notice();
		new \ChargeForms\Admin\Review_Notice();
	}
}
add_action( 'plugins_loaded', 'chargeforms_boot' );


