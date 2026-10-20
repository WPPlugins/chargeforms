/**
 * Drives PayPal Smart Buttons + Orders v2 create/capture for any form with a
 * Payment Method field configured to use PayPal. Only enqueued on forms that
 * actually have one (see Shortcode::has_payment_field_for_gateway() in
 * public/class-shortcode.php). Unlike Stripe's embedded-card flow, PayPal's
 * buyer approves the order on PayPal's own hosted popup — this file never
 * touches card details at all — and the resulting order id is captured (not
 * just confirmed) server-side in SubmissionHandler::verify_payment() before
 * any entry is ever created. This file only drives the UI, it never decides
 * success.
 */
( function () {
	'use strict';

	function computeTotal( form ) {
		var total = 0;

		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-payment-amount]' ), function ( el ) {
			total += parseFloat( el.getAttribute( 'data-fc-payment-amount' ) ) || 0;
		} );
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-custom-amount]' ), function ( el ) {
			total += parseFloat( el.value ) || 0;
		} );

		return Math.round( total * 100 ) / 100;
	}

	function updateSummary( form ) {
		var summary = form.querySelector( '[data-fc-payment-total] span' );
		if ( summary ) {
			summary.textContent = '$' + computeTotal( form ).toFixed( 2 );
		}
	}

	/** Same shape as stripe-payment.js's collectSubmittedValues() — the server-side commerce calculator (Commerce_Calculator::calculate_total()) needs quantity/shipping selections, not just custom_amount fields, to recompute the same total this form is displaying. */
	function collectSubmittedValues( form ) {
		var values = {};
		function collect( selector, readValue ) {
			Array.prototype.forEach.call( form.querySelectorAll( selector ), function ( el ) {
				var match = el.name.match( /chargeforms_data\[(.+?)\]/ );
				if ( match ) {
					values[ match[ 1 ] ] = readValue( el );
				}
			} );
		}
		collect( '[data-fc-custom-amount]', function ( el ) { return el.value; } );
		collect( '[data-fc-commerce-qty]', function ( el ) { return el.value; } );
		collect( '[data-fc-commerce-shipping]:checked', function ( el ) { return el.value; } );
		return values;
	}

	function showError( mount, message ) {
		var box = mount.parentNode.querySelector( '.chargeforms-paypal-error' );
		if ( box ) {
			box.textContent = message;
		}
	}

	function initPaymentForm( form, mount ) {
		var config;
		try {
			config = JSON.parse( mount.getAttribute( 'data-fc-paypal-config' ) );
		} catch ( e ) {
			return;
		}

		if ( typeof paypal === 'undefined' || ! config.clientId ) {
			mount.innerHTML = '<p>Payments are not available right now.</p>';
			return;
		}

		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-custom-amount]' ), function ( el ) {
			el.addEventListener( 'input', function () { updateSummary( form ); } );
		} );
		updateSummary( form );

		var submitBtn = form.querySelector( '.chargeforms-submit' );
		// The form's own Submit button stays visible but is disabled — PayPal
		// needs its own button (it opens PayPal's hosted approval flow, a
		// plain form submit can't trigger that), same reasoning Stripe's flow
		// has for intercepting submit instead of using a second button: one
		// obvious next action, not two competing buttons doing different things.
		if ( submitBtn ) {
			submitBtn.disabled = true;
			submitBtn.style.display = 'none';
		}

		paypal.Buttons( {
			createOrder: function () {
				showError( mount, '' );
				return fetch( config.restUrl + '/forms/' + config.formId + '/create-paypal-order', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify( { submitted_values: collectSubmittedValues( form ) } ),
				} )
					.then( function ( response ) { return response.json().then( function ( data ) { return { ok: response.ok, data: data }; } ); } )
					.then( function ( result ) {
						if ( ! result.ok || ! result.data.order_id ) {
							throw new Error( ( result.data && result.data.message ) || 'Payment could not be started.' );
						}
						return result.data.order_id;
					} )
					.catch( function ( err ) {
						showError( mount, err.message );
						throw err;
					} );
			},
			onApprove: function ( data ) {
				var hidden = form.querySelector( 'input[name="chargeforms_paypal_order_id"]' );
				if ( hidden ) {
					hidden.value = data.orderID;
				}
				form.dataset.fcPaymentConfirmed = '1';
				form.submit();
			},
			onError: function ( err ) {
				showError( mount, ( err && err.message ) || 'Payment could not be completed.' );
			},
		} ).render( mount );
	}

	function init() {
		Array.prototype.forEach.call( document.querySelectorAll( '.chargeforms-form' ), function ( form ) {
			var mount = form.querySelector( '.chargeforms-paypal-mount' );
			if ( mount ) {
				initPaymentForm( form, mount );
			}
		} );
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
} )();
