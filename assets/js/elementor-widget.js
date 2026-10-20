/**
 * Elementor editor panel: keeps the "Edit Form" control link (rendered as
 * RAW_HTML with an empty href in class-elementor-widget.php) pointing at
 * whichever form is currently selected in the "Select a Form" dropdown —
 * Elementor re-renders the panel on every settings change, so this has to
 * run on each `elementor/element/before/render` firing, not just once.
 */
( function ( $ ) {
	'use strict';

	if ( typeof elementor === 'undefined' ) {
		return;
	}

	elementor.hooks.addAction( 'panel/open_editor/widget/chargeforms-form', function ( panel, model ) {
		var updateLink = function () {
			var formId = model.getSetting( 'form_id' );
			var $link  = panel.$el.find( '.chargeforms-elementor-edit-link' );

			if ( ! formId || ! $link.length ) {
				return;
			}

			$link.attr( 'href', window.ChargeFormsElementor.adminUrl + '?page=chargeforms-builder&form_id=' + formId );
			$link.attr( 'data-form-id', formId );
		};

		updateLink();
		model.on( 'change:settings', updateLink );
	} );
} )( jQuery );
