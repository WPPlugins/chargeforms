/**
 * Drives the Stripe Elements card input + PaymentIntent confirmation for any
 * form with a Payment Method field. Only enqueued on forms that actually
 * have one (see Shortcode::has_payment_field() in public/class-shortcode.php).
 * Card details are entered directly into Stripe's own iframe (never touch
 * this site's server), and the resulting PaymentIntent id is re-verified
 * server-side in SubmissionHandler::verify_payment() before any entry is
 * ever created — this file only drives the UI, it never decides success.
 *
 * `config.billingType === 'recurring'` branches to the subscription flow
 * (RestApi::create_subscription()) instead of the one-time create-payment-
 * intent call — everything else (card element, total display, submitted-
 * value collection, the confirm-then-real-submit shape) is shared, since
 * a subscription's first charge is confirmed exactly like a one-time
 * PaymentIntent is; only which REST endpoint starts it, and which of
 * confirmCardPayment()/confirmCardSetup() finishes it (a free trial has
 * nothing to charge today, so Stripe hands back a SetupIntent instead of
 * a PaymentIntent — see create_subscription()'s own doc comment), differ.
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

	/**
	 * Every field value the server-side commerce calculator
	 * (Stripe_Gateway::calculate_total(), includes/class-stripe-gateway.php)
	 * needs to compute the SAME total this form is displaying — quantity
	 * selections and the chosen shipping option, not just custom_amount
	 * fields. Before this, only custom_amount values were sent here, so any
	 * form combining a Payment Method field with quantity/shipping fields
	 * had its Stripe charge silently miss those amounts (product/tax/
	 * discount fields don't need a submitted value — the server reads their
	 * price/rate directly off the saved form config).
	 */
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
		var box = mount.parentNode.querySelector( '.chargeforms-stripe-error' );
		if ( box ) {
			box.textContent = message;
		}
	}

	/** Best-effort — attaches an email to the Stripe Customer created for a subscription so it's identifiable in the Stripe Dashboard. Not required: create-subscription works without one, just with a blank customer record. */
	function findEmail( form ) {
		var el = form.querySelector( 'input[type="email"]' );
		return el ? el.value : '';
	}

	function initPaymentForm( form, mount ) {
		var config;
		try {
			config = JSON.parse( mount.getAttribute( 'data-fc-stripe-config' ) );
		} catch ( e ) {
			return;
		}

		if ( typeof Stripe === 'undefined' || ! config.publishableKey ) {
			mount.innerHTML = '<p>Payments are not available right now.</p>';
			return;
		}

		var stripe = Stripe( config.publishableKey );
		var elements = stripe.elements();
		var card = elements.create( 'card' );
		card.mount( mount );

		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-custom-amount]' ), function ( el ) {
			el.addEventListener( 'input', function () { updateSummary( form ); } );
		} );
		updateSummary( form );
		// Deferred so conditional logic has already applied the new visibility.
		form.addEventListener( 'change', function () { setTimeout( function () { updateSummary( form ); }, 0 ); } );

		form.addEventListener( 'submit', function ( e ) {
			if ( paymentSkipped( form, mount ) ) {
				return;
			}

			if ( form.dataset.fcPaymentConfirmed === '1' ) {
				return; // Already confirmed on a previous attempt — let the real POST through.
			}

			e.preventDefault();
			showError( mount, '' );

			var submitBtn = form.querySelector( '.chargeforms-submit' );
			var originalLabel = submitBtn ? submitBtn.textContent : '';
			if ( submitBtn ) {
				submitBtn.disabled = true;
				submitBtn.textContent = 'Processing payment…';
			}

			var isRecurring = config.billingType === 'recurring';
			var endpoint = isRecurring ? '/create-subscription' : '/create-payment-intent';
			var requestBody = { submitted_values: collectSubmittedValues( form ) };
			if ( isRecurring ) {
				requestBody.email = findEmail( form );
			}
			var subscriptionId = null;

			fetch( config.restUrl + '/forms/' + config.formId + endpoint, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify( requestBody ),
			} )
				.then( function ( response ) { return response.json().then( function ( data ) { return { ok: response.ok, data: data }; } ); } )
				.then( function ( result ) {
					if ( ! result.ok || ! result.data.client_secret ) {
						throw new Error( ( result.data && result.data.message ) || 'Payment could not be started.' );
					}
					if ( isRecurring ) {
						subscriptionId = result.data.subscription_id;
						// A free-trial subscription has nothing to charge today —
						// Stripe hands back a SetupIntent (collect + save a
						// payment method) instead of a PaymentIntent, so the
						// client must confirm the matching type or Stripe.js
						// rejects it outright.
						return 'setup' === result.data.intent_type
							? stripe.confirmCardSetup( result.data.client_secret, { payment_method: { card: card } } )
							: stripe.confirmCardPayment( result.data.client_secret, { payment_method: { card: card } } );
					}
					return stripe.confirmCardPayment( result.data.client_secret, { payment_method: { card: card } } );
				} )
				.then( function ( confirmResult ) {
					if ( confirmResult.error ) {
						throw new Error( confirmResult.error.message );
					}

					if ( isRecurring ) {
						var subHidden = form.querySelector( 'input[name="chargeforms_subscription_id"]' );
						if ( subHidden ) {
							subHidden.value = subscriptionId;
						}
					} else {
						var hidden = form.querySelector( 'input[name="chargeforms_payment_intent_id"]' );
						if ( hidden ) {
							hidden.value = confirmResult.paymentIntent.id;
						}
					}

					form.dataset.fcPaymentConfirmed = '1';
					form.submit();
				} )
				.catch( function ( err ) {
					showError( mount, err.message );
					if ( submitBtn ) {
						submitBtn.disabled = false;
						submitBtn.textContent = originalLabel;
					}
				} );
		} );
	}

	function init() {
		Array.prototype.forEach.call( document.querySelectorAll( '.chargeforms-form' ), function ( form ) {
			var mount = form.querySelector( '.chargeforms-stripe-mount' );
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
