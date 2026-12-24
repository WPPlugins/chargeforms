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

	/** True when conditional logic has hidden the element or anything around it. */
	function isHidden( el ) {
		return !! el.closest( '[data-fc-hidden]' );
	}

	/** True when conditional logic leaves nothing to pay for, so the form submits like a plain form. */
	function paymentSkipped( form, mount ) {
		if ( isHidden( mount ) ) {
			return true;
		}
		var priced = Array.prototype.slice.call( form.querySelectorAll( '[data-fc-payment-amount], [data-fc-custom-amount], [data-fc-commerce-amount], [data-fc-commerce-qty], [data-fc-commerce-shipping]' ) );
		return priced.length > 0 && priced.every( isHidden );
	}

	function computeTotal( form ) {
		var total = 0;

		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-payment-amount]' ), function ( el ) {
			if ( isHidden( el ) ) {
				return;
			}
			total += parseFloat( el.getAttribute( 'data-fc-payment-amount' ) ) || 0;
		} );
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-custom-amount]' ), function ( el ) {
			if ( isHidden( el ) ) {
				return;
			}
			total += parseFloat( el.value ) || 0;
		} );

		return Math.round( total * 100 ) / 100;
	}

	function updateSummary( form ) {
		// With tax, discount or other commerce fields the main form script owns this
		// line; the sum below would leave them out.
		if ( form.querySelector( '[data-fc-commerce-amount], [data-fc-commerce-qty], [data-fc-commerce-shipping], [data-fc-tax-rate], [data-fc-discount], [data-fc-math], [data-fc-display]' ) ) {
			return;
		}
		var summary = form.querySelector( '[data-fc-payment-total] span' );
		if ( summary ) {
			summary.textContent = '$' + computeTotal( form ).toFixed( 2 );
		}
	}

	/** Same shape as stripe-payment.js's collectSubmittedValues() — the server-side commerce calculator (Commerce_Calculator::calculate_total()) needs quantity/shipping selections, not just custom_amount fields, to recompute the same total this form is displaying. */
	function collectSubmittedValues( form ) {
		var values = {};
		// Every visible value: the server needs the ones conditional logic reads.
		Array.prototype.forEach.call( form.querySelectorAll( '[name^="chargeforms_data["]' ), function ( el ) {
			var match = el.name.match( /chargeforms_data\[(.+?)\]/ );
			if ( ! match || el.disabled || 'file' === el.type || ( ( 'radio' === el.type || 'checkbox' === el.type ) && ! el.checked ) ) {
				return;
			}
			values[ match[ 1 ] ] = el.value;
		} );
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
		function syncSubmitButton() {
			if ( submitBtn ) {
				var skipped = paymentSkipped( form, mount );
				submitBtn.disabled = ! skipped;
				submitBtn.style.display = skipped ? '' : 'none';
			}
			updateSummary( form );
		}
		// Deferred so conditional logic has already applied the new visibility.
		setTimeout( syncSubmitButton, 0 );
		form.addEventListener( 'change', function () { setTimeout( syncSubmitButton, 0 ); } );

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
