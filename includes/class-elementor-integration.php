<?php

namespace ChargeForms\Includes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers a ChargeForms widget in Elementor's page builder — only if
 * Elementor is actually installed and active. Our autoloader only parses a
 * class file when something references that class, so as long as nothing
 * here unconditionally references Elementor_Widget (which extends a class
 * that doesn't exist without Elementor), sites without Elementor never hit
 * a fatal "class not found" error.
 */
class Elementor_Integration {

	public static function boot() {
		add_action( 'elementor/widgets/register', [ __CLASS__, 'register_widget' ] );
		add_action( 'elementor/elements/categories_registered', [ __CLASS__, 'register_category' ] );
		add_action( 'elementor/editor/before_enqueue_scripts', [ __CLASS__, 'enqueue_editor_assets' ] );
	}

	public static function enqueue_editor_assets() {
		wp_enqueue_script(
			'chargeforms-elementor-widget',
			CHARGEFORMS_URL . 'assets/js/elementor-widget.js',
			[ 'jquery', 'elementor-editor' ],
			CHARGEFORMS_VERSION,
			true
		);
		wp_localize_script( 'chargeforms-elementor-widget', 'ChargeFormsElementor', [
			'adminUrl' => esc_url_raw( admin_url( 'admin.php' ) ),
		] );
	}

	public static function register_category( $elements_manager ) {
		$elements_manager->add_category( 'chargeforms', [
			'title' => __( 'ChargeForms', 'chargeforms' ),
			'icon'  => 'fa fa-plug',
		] );
	}

	public static function register_widget( $widgets_manager ) {
		require_once __DIR__ . '/elementor/class-elementor-widget.php';
		$widgets_manager->register( new \ChargeForms\Includes\Elementor\Elementor_Widget() );
	}
}
