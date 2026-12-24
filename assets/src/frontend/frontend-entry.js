/**
 * The public front end's interaction layer — multi-step (page break)
 * navigation, masking, signatures, commerce calculations, tabs, and
 * repeaters, plus conditional field visibility (delegated to
 * ./conditional.js so that one piece of logic is shared with the
 * Builder and the PHP submission handler instead of duplicated a third
 * time). Built via webpack — previously this file lived at
 * assets/js/frontend.js as hand-authored vanilla JS with no build step,
 * loading assets/build/frontend-conditional.js as a SEPARATE registered
 * script and reaching into it via a `window.ChargeFormsConditional`
 * global (roadmap issue #28: "Public JS Is Split Between Built and
 * Unbuilt Sources"). Merging both into one webpack entry means all
 * public-facing JS now goes through the same build/lint/bundle pipeline
 * as everything else in this plugin, and conditional.js's logic is
 * imported directly rather than read off a global at runtime. Still
 * only enqueued on forms that actually use one of these (see
 * Shortcode::render_assets() in public/class-shortcode.php).
 */
import { initConditions as initConditionsBundle, initRowConditions } from './conditional.js';
import { initSaveResume } from './save-resume.js';

( function () {
	'use strict';

	function initConditions( form ) {
		initConditionsBundle( form );
	}

	function fieldWrapper( control ) {
		return control.closest( '.chargeforms-field' );
	}

	// Strips the required-asterisk and tooltip-glyph spans out of a cloned
	// label before reading its text, so the error summary's field links say
	// "Email" rather than "Email *?".
	function fieldLabelText( control ) {
		var wrapper = fieldWrapper( control );
		var label = wrapper && wrapper.querySelector( 'label' );
		if ( ! label ) {
			return control.name || '';
		}
		var clone = label.cloneNode( true );
		Array.prototype.forEach.call( clone.querySelectorAll( '.req, .chargeforms-field-tooltip' ), function ( el ) {
			el.remove();
		} );
		return clone.textContent.trim();
	}

	// The error message span an invalid control gets is otherwise purely
	// visual — a red border plus a floating <span>, with nothing telling a
	// screen reader the control is invalid or what the message even says.
	// aria-invalid + aria-describedby (appended, not replacing whatever a
	// control's describedby already lists) closes that gap. The id is
	// memoized on the wrapper (not just read off the message node) so a
	// radio/checkbox group sharing one wrapper — and one error message
	// across several controls, since the native Constraint Validation API
	// marks every control in a required group invalid together — keeps
	// pointing at the same id even after the message node itself is
	// removed and later re-created for a different control in the group.
	function clearFieldError( control ) {
		var wrapper = fieldWrapper( control );
		if ( ! wrapper ) { return; }
		control.removeAttribute( 'aria-invalid' );
		var errorId = wrapper.dataset.fcErrorId;
		if ( errorId ) {
			var describedBy = ( control.getAttribute( 'aria-describedby' ) || '' ).split( ' ' ).filter( function ( id ) {
				return id && id !== errorId;
			} );
			if ( describedBy.length ) {
				control.setAttribute( 'aria-describedby', describedBy.join( ' ' ) );
			} else {
				control.removeAttribute( 'aria-describedby' );
			}
		}
		wrapper.classList.remove( 'is-invalid' );
		var msg = wrapper.querySelector( '.chargeforms-field-error' );
		if ( msg ) { msg.remove(); }
	}

	function showFieldError( control ) {
		var wrapper = fieldWrapper( control );
		if ( ! wrapper ) { return; }
		wrapper.classList.add( 'is-invalid' );
		var msg = wrapper.querySelector( '.chargeforms-field-error' );
		if ( ! msg ) {
			msg = document.createElement( 'span' );
			msg.className = 'chargeforms-field-error';
			msg.id = wrapper.dataset.fcErrorId || ( control.id || control.name || 'chargeforms-field' ) + '-error';
			wrapper.dataset.fcErrorId = msg.id;
			wrapper.appendChild( msg );
		}
		msg.textContent = control.validationMessage;
		control.setAttribute( 'aria-invalid', 'true' );
		var describedBy = ( control.getAttribute( 'aria-describedby' ) || '' ).split( ' ' ).filter( Boolean );
		if ( -1 === describedBy.indexOf( msg.id ) ) {
			describedBy.push( msg.id );
			control.setAttribute( 'aria-describedby', describedBy.join( ' ' ) );
		}
	}

	/**
	 * Validates a list of controls via the native Constraint Validation API
	 * (required / type=email / pattern / etc — whatever the browser already
	 * enforces) without ever letting it show its own popup UI, rendering the
	 * same styled inline errors this file uses everywhere a "field failed
	 * validation" moment can happen — both a multi-step "Next" click and the
	 * final submit end up looking and behaving identically.
	 */
	// the reference product parity: Shortcode::required_attr() prints
	// data-required-message on any required control, resolved server-side
	// from either the per-field Custom message or the site-wide Global one
	// (Global Settings > Validation Messages) — this applies it via the
	// Constraint Validation API's setCustomValidity() so both the native
	// popup and this file's own inline error (which just reads
	// control.validationMessage) show that configured text instead of the
	// browser's untranslated built-in ("Please fill out this field").
	// Cleared unconditionally first: setCustomValidity('') is the only way
	// to ask checkValidity() to re-evaluate every OTHER constraint (type,
	// pattern, min/max, ...) — a stale custom message would otherwise force
	// the control permanently invalid even after it's filled in.
	// Generalized (v0.218.0) to also cover Shortcode::render_text_like()'s
	// data-format-message on Email/Numeric/Url fields — same idea, different
	// validity state: a control with a value that's simply the WRONG SHAPE
	// (typeMismatch — email/url) or unparseable (badInput — number) rather
	// than missing entirely. Checked only when the value is non-empty so an
	// empty required field still gets the Required message above it, not a
	// confusing "must be a valid email" on a field the visitor hasn't
	// touched yet.
	// Digits (v0.219.0): an exact digit-COUNT constraint on a Numeric field
	// (data-digits, set only when field.validation.digits is configured) —
	// no native HTML5 validity state covers "has exactly N digits", so this
	// counts them directly rather than relying on the Constraint Validation
	// API alone. Only checked once the required/format checks above have
	// already passed, so a field that's simply empty or the wrong TYPE
	// entirely reports that error first, not a confusing digit-count one.
	function digitCount( value ) {
		return ( value.match( /\d/g ) || [] ).length;
	}

	function applyRequiredMessage( control ) {
		var requiredMessage = control.dataset.requiredMessage;
		var formatMessage = control.dataset.formatMessage;
		var digits = control.dataset.digits;
		control.setCustomValidity( '' );
		if ( requiredMessage && control.validity.valueMissing ) {
			control.setCustomValidity( requiredMessage );
		} else if ( formatMessage && control.value && ( control.validity.typeMismatch || control.validity.badInput ) ) {
			control.setCustomValidity( formatMessage );
		} else if ( digits && control.value && digitCount( control.value ) !== parseInt( digits, 10 ) ) {
			control.setCustomValidity( control.dataset.digitsMessage || 'Must be exactly ' + digits + ' digits.' );
		}
	}

	function validateControls( controls ) {
		var invalid = [];
		Array.prototype.forEach.call( controls, function ( control ) {
			var wrapper = fieldWrapper( control );
			// display:none fields (hidden by conditional logic, or a step
			// that isn't the current one) are excluded from constraint
			// validation by spec — offsetParent mirrors that here too.
			if ( ! wrapper || null === wrapper.offsetParent ) {
				return;
			}
			applyRequiredMessage( control );
			if ( control.checkValidity() ) {
				clearFieldError( control );
			} else {
				showFieldError( control );
				invalid.push( control );
			}
		} );
		return invalid;
	}

	function initSteps( form ) {
		var steps = form.querySelectorAll( '.chargeforms-step' );
		if ( steps.length < 2 ) {
			return;
		}

		var current = 0;
		var progressItems = form.querySelectorAll( '.chargeforms-progress-item' );
		var progressLines = form.querySelectorAll( '.chargeforms-progress-line' );
		var submitBtn = form.querySelector( '.chargeforms-submit' );

		// `dataset.fcCurrentStep` (read by save-resume.js when it saves a
		// draft) and the `chargeforms:goToStep` custom event (dispatched BY
		// save-resume.js when restoring a draft to jump straight to where
		// the visitor left off) are the only coupling between the two
		// modules — a DOM attribute and a DOM event, not a direct import,
		// so multi-step navigation has no idea Save & Resume exists at all
		// and keeps working exactly the same on a site with it disabled.
		function show( index, focusStep ) {
			Array.prototype.forEach.call( steps, function ( step, i ) {
				step.style.display = i === index ? '' : 'none';
			} );
			// Numbered-dot stepper: everything before `index` is "done"
			// (gets a checkmark, see frontend.css), `index` itself is
			// "active" (filled dot), everything after stays plain — same
			// three states design_handoff_chargeforms's stepper() defines.
			Array.prototype.forEach.call( progressItems, function ( item, i ) {
				var done = i < index;
				item.classList.toggle( 'is-done', done );
				item.classList.toggle( 'is-active', i === index );
				var dot = item.querySelector( '.chargeforms-progress-dot' );
				if ( dot ) {
					dot.textContent = done ? '✓' : dot.getAttribute( 'data-n' );
				}
			} );
			Array.prototype.forEach.call( progressLines, function ( line, i ) {
				line.classList.toggle( 'is-done', i < index );
			} );
			if ( submitBtn ) {
				submitBtn.style.display = index === steps.length - 1 ? '' : 'none';
			}
			form.dataset.fcCurrentStep = String( index );
			if ( false !== focusStep ) {
				var focusable = steps[ index ].querySelector( 'input, textarea, select' );
				if ( focusable ) {
					focusable.focus( { preventScroll: true } );
				}
			}
		}

		form.addEventListener( 'chargeforms:goToStep', function ( e ) {
			var index = Math.max( 0, Math.min( steps.length - 1, parseInt( e.detail && e.detail.step, 10 ) || 0 ) );
			current = index;
			show( index, false );
		} );

		Array.prototype.forEach.call( form.querySelectorAll( '.chargeforms-step-next' ), function ( btn ) {
			btn.addEventListener( 'click', function ( e ) {
				e.preventDefault();
				var stepControls = steps[ current ].querySelectorAll( 'input, select, textarea' );
				var invalid = validateControls( stepControls );
				if ( invalid.length ) {
					invalid[ 0 ].focus();
					return;
				}
				current = Math.min( current + 1, steps.length - 1 );
				show( current );
			} );
		} );

		Array.prototype.forEach.call( form.querySelectorAll( '.chargeforms-step-prev' ), function ( btn ) {
			btn.addEventListener( 'click', function ( e ) {
				e.preventDefault();
				current = Math.max( current - 1, 0 );
				show( current );
			} );
		} );

		show( current );
	}

	/** One-field-at-a-time presentation for forms opted into conversational mode. */
	function initConversational( form ) {
		if ( ! form.classList.contains( 'chargeforms-conversational' ) ) {
			return;
		}
		var fields = Array.prototype.filter.call( form.querySelectorAll( '.chargeforms-field' ), function ( field ) {
			return ! field.closest( '.chargeforms-field-layout' ) && field.querySelector( 'input:not([type="hidden"]), textarea, select' );
		} );
		if ( fields.length < 2 ) {
			return;
		}
		var index = 0;
		var controls = document.createElement( 'div' );
		controls.className = 'chargeforms-conversation-controls';
		controls.innerHTML = '<button type="button" class="chargeforms-conversation-back">' + ( window.ChargeFormsI18n && window.ChargeFormsI18n.back ? window.ChargeFormsI18n.back : 'Back' ) + '</button><button type="button" class="chargeforms-conversation-next">' + ( window.ChargeFormsI18n && window.ChargeFormsI18n.next ? window.ChargeFormsI18n.next : 'Continue' ) + '</button>';
		var submit = form.querySelector( '.chargeforms-submit' );
		if ( submit ) {
			submit.parentNode.insertBefore( controls, submit );
		}
		var back = controls.querySelector( '.chargeforms-conversation-back' );
		var next = controls.querySelector( '.chargeforms-conversation-next' );
		function show( nextIndex, focus ) {
			index = Math.max( 0, Math.min( fields.length - 1, nextIndex ) );
			fields.forEach( function ( field, fieldIndex ) {
				field.hidden = fieldIndex !== index;
				field.classList.toggle( 'is-conversation-active', fieldIndex === index );
			} );
			back.hidden = index === 0;
			next.hidden = index === fields.length - 1;
			if ( submit ) {
				submit.hidden = index !== fields.length - 1;
			}
			if ( focus ) {
				var input = fields[ index ].querySelector( 'input:not([type="hidden"]), textarea, select' );
				if ( input ) { input.focus( { preventScroll: true } ); }
			}
		}
		back.addEventListener( 'click', function () { show( index - 1, true ); } );
		next.addEventListener( 'click', function () {
			var input = fields[ index ].querySelector( 'input:not([type="hidden"]), textarea, select' );
			if ( input && ! input.checkValidity() ) { input.reportValidity(); return; }
			show( index + 1, true );
		} );
		show( 0, false );
	}

	/**
	 * Lightweight, dependency-free input mask (9 = digit, a = letter, * = any
	 * character, anything else is a literal). Strips non-alphanumerics from
	 * the raw typed value on every keystroke and reapplies the pattern —
	 * simple and dependency-free, but it doesn't track cursor position, so
	 * editing in the middle of an already-masked value is rougher than a
	 * full masking library would be. Good enough for phone/ID-style patterns
	 * typed left-to-right, which covers the common case.
	 */
	function applyMask( raw, pattern ) {
		var result = '';
		var ri = 0;
		for ( var pi = 0; pi < pattern.length && ri < raw.length; pi++ ) {
			var pc = pattern[ pi ];
			if ( pc === '9' || pc === 'a' || pc === '*' ) {
				var test = pc === '9' ? /[0-9]/ : ( pc === 'a' ? /[a-zA-Z]/ : /./ );
				while ( ri < raw.length && ! test.test( raw[ ri ] ) ) ri++;
				if ( ri >= raw.length ) break;
				result += raw[ ri ];
				ri++;
			} else {
				result += pc;
			}
		}
		return result;
	}

	function initMasks( form ) {
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-mask]' ), function ( input ) {
			var pattern = input.getAttribute( 'data-fc-mask' );
			if ( ! pattern ) {
				return;
			}
			input.addEventListener( 'input', function () {
				var raw = input.value.replace( /[^a-zA-Z0-9]/g, '' );
				input.value = applyMask( raw, pattern );
			} );
		} );
	}

	/**
	 * Signature pad — a real <canvas> the visitor draws on with mouse or
	 * touch, synced into the paired hidden input as a base64 PNG data URL
	 * after every stroke (so it's already there if they submit without
	 * lifting the pen, and Submission_Handler on the PHP side saves it as
	 * a real uploaded image rather than storing that data URL as-is).
	 */
	function initSignatures( form ) {
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-signature]' ), function ( pad ) {
			var canvas = pad.querySelector( '.chargeforms-signature-canvas' );
			var hiddenInput = pad.querySelector( 'input[type="hidden"]' );
			var clearBtn = pad.querySelector( '.chargeforms-signature-clear' );
			if ( ! canvas || ! hiddenInput ) { return; }

			var ctx = canvas.getContext( '2d' );
			var drawing = false;
			var hasStroke = false;

			// The canvas element's own width/height attributes set its
			// drawing-surface resolution; CSS can display it at any size,
			// so map pointer coordinates through the ratio between the two
			// rather than assuming a 1:1 pixel match.
			function pointerPos( e ) {
				var rect = canvas.getBoundingClientRect();
				var point = e.touches && e.touches[ 0 ] ? e.touches[ 0 ] : e;
				return {
					x: ( point.clientX - rect.left ) * ( canvas.width / rect.width ),
					y: ( point.clientY - rect.top ) * ( canvas.height / rect.height ),
				};
			}

			function start( e ) {
				drawing = true;
				hasStroke = true;
				var p = pointerPos( e );
				ctx.beginPath();
				ctx.moveTo( p.x, p.y );
				e.preventDefault();
			}
			function move( e ) {
				if ( ! drawing ) { return; }
				var p = pointerPos( e );
				ctx.lineTo( p.x, p.y );
				ctx.strokeStyle = '#1e1f21';
				ctx.lineWidth = 2;
				ctx.lineCap = 'round';
				ctx.stroke();
				e.preventDefault();
			}
			// hasStroke alone only proves the visitor pressed down at some
			// point — a stray tap that never actually moved the pen would
			// still set it, submitting a visually blank signature (roadmap
			// issue #37: "detect blank canvas"). Checking the canvas' own
			// pixels for any non-transparent ink is the real signal.
			function isCanvasBlank() {
				var data = ctx.getImageData( 0, 0, canvas.width, canvas.height ).data;
				for ( var i = 3; i < data.length; i += 4 ) {
					if ( 0 !== data[ i ] ) { return false; }
				}
				return true;
			}

			function end() {
				if ( ! drawing ) { return; }
				drawing = false;
				hiddenInput.value = ( hasStroke && ! isCanvasBlank() ) ? canvas.toDataURL( 'image/png' ) : '';
			}

			canvas.addEventListener( 'mousedown', start );
			canvas.addEventListener( 'mousemove', move );
			window.addEventListener( 'mouseup', end );
			canvas.addEventListener( 'touchstart', start, { passive: false } );
			canvas.addEventListener( 'touchmove', move, { passive: false } );
			canvas.addEventListener( 'touchend', end );

			if ( clearBtn ) {
				clearBtn.addEventListener( 'click', function () {
					ctx.clearRect( 0, 0, canvas.width, canvas.height );
					hasStroke = false;
					hiddenInput.value = '';
				} );
			}
		} );
	}

	/**
	 * Milestone 5C — a minimal, real running-total calculator for the
	 * commerce/calculation field types (Product, Quantity, Shipping, Tax,
	 * Discount, Subtotal, Total, Math Field). Deliberately a straight sum —
	 * not a formula parser/expression engine (that's the real Milestone 8
	 * Calculation Engine, tracked separately; Formula fields store an
	 * expression string but are NOT evaluated here, see
	 * fields/types/formula's own doc comment). Recomputes on any input
	 * change inside the form, same event-delegation pattern as
	 * initConditions() above rather than a per-field listener.
	 */
	function formatMoney( n ) {
		return '$' + ( Math.round( n * 100 ) / 100 ).toFixed( 2 );
	}

	function computeCommerce( form ) {
		var subtotal = 0;

		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-commerce-amount]' ), function ( el ) { if ( el.closest( '[data-fc-hidden]' ) ) { return; }
			subtotal += parseFloat( el.getAttribute( 'data-fc-commerce-amount' ) ) || 0;
		} );

		// Payment Items and Custom Amounts are part of the charged total too
		// (Commerce_Calculator::calculate_commerce_summary()).
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-payment-amount]' ), function ( el ) { if ( el.closest( '[data-fc-hidden]' ) ) { return; }
			subtotal += parseFloat( el.getAttribute( 'data-fc-payment-amount' ) ) || 0;
		} );
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-custom-amount]' ), function ( el ) { if ( el.closest( '[data-fc-hidden]' ) ) { return; }
			subtotal += Math.max( parseFloat( el.min ) || 0, parseFloat( el.value ) || 0 );
		} );

		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-commerce-qty]' ), function ( el ) { if ( el.closest( '[data-fc-hidden]' ) ) { return; }
			var qty = parseFloat( el.value ) || 0;
			var unit = parseFloat( el.getAttribute( 'data-fc-unit-price' ) ) || 0;
			subtotal += qty * unit;
		} );

		var shippingEl = form.querySelector( '[data-fc-commerce-shipping]:checked' );
		var shipping = shippingEl && ! shippingEl.closest( '[data-fc-hidden]' ) ? ( parseFloat( shippingEl.getAttribute( 'data-fc-cost' ) ) || 0 ) : 0;

		var taxTotal = 0;
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-tax-rate]' ), function ( el ) { if ( el.closest( '[data-fc-hidden]' ) ) { return; }
			taxTotal += subtotal * ( ( parseFloat( el.getAttribute( 'data-fc-tax-rate' ) ) || 0 ) / 100 );
		} );

		var discountTotal = 0;
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-discount]' ), function ( el ) { if ( el.closest( '[data-fc-hidden]' ) ) { return; }
			var val = parseFloat( el.getAttribute( 'data-fc-discount-value' ) ) || 0;
			discountTotal += 'percent' === el.getAttribute( 'data-fc-discount-type' ) ? subtotal * ( val / 100 ) : val;
		} );

		var total = Math.max( 0, subtotal + shipping + taxTotal - discountTotal );

		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-display="subtotal"]' ), function ( el ) { el.textContent = formatMoney( subtotal ); } );
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-display="tax"]' ), function ( el ) { el.textContent = formatMoney( taxTotal ); } );
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-display="shipping"]' ), function ( el ) { el.textContent = formatMoney( shipping ); } );
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-display="discount"]' ), function ( el ) { el.textContent = formatMoney( discountTotal ); } );
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-display="total"]' ), function ( el ) { el.textContent = formatMoney( total ); } );
		// Pre-Milestone-5 Payment Summary field — kept working the same way, just fed by the same real total now instead of a hardcoded $0.00.
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-payment-total] span' ), function ( el ) { el.textContent = formatMoney( total ); } );

		// Math Field — a real (if simple) two-operand calculation, distinct
		// from Formula's deliberately-unevaluated expression string.
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-math]' ), function ( el ) {
			var fieldA = form.querySelector( '[name="chargeforms_data[' + el.getAttribute( 'data-fc-math-a' ) + ']"]' );
			var fieldB = form.querySelector( '[name="chargeforms_data[' + el.getAttribute( 'data-fc-math-b' ) + ']"]' );
			var a = fieldA ? ( parseFloat( fieldA.value ) || 0 ) : 0;
			var b = fieldB ? ( parseFloat( fieldB.value ) || 0 ) : 0;
			var op = el.getAttribute( 'data-fc-math-op' );
			var result = 0;
			if ( '+' === op ) { result = a + b; }
			else if ( '-' === op ) { result = a - b; }
			else if ( '*' === op ) { result = a * b; }
			else if ( '/' === op ) { result = 0 !== b ? a / b : 0; }
			el.textContent = String( Math.round( result * 100 ) / 100 );
			var hidden = form.querySelector( '[name="chargeforms_data[' + el.getAttribute( 'data-fc-math-id' ) + ']"]' );
			if ( hidden ) { hidden.value = result; }
		} );
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-formula]' ), function ( el ) {
			var expression = el.getAttribute( 'data-fc-formula-expression' ) || '';
			expression = expression.replace(/\{([a-z][a-z0-9_-]{0,63})\}/gi, function ( _, id ) {
				var input = form.querySelector( '[name="chargeforms_data[' + id + ']"]' );
				return input && isFinite( parseFloat( input.value ) ) ? String( parseFloat( input.value ) ) : '0';
			} );
			if ( ! /^[0-9+\-*\/().\s]+$/.test( expression ) || expression.length > 500 ) { return; }
			try {
				var parts = expression.match(/\d+(?:\.\d+)?|[+\-*\/()]/g) || [];
				var output = [], ops = [], precedence = { '+': 1, '-': 1, '*': 2, '/': 2 };
				parts.forEach(function ( token ) { if (/^\d/.test(token)) { output.push(parseFloat(token)); } else if ('(' === token) { ops.push(token); } else if (')' === token) { while (ops.length && '(' !== ops[ops.length - 1]) { output.push(ops.pop()); } if (ops.length) { ops.pop(); } } else { while (ops.length && '(' !== ops[ops.length - 1] && precedence[ops[ops.length - 1]] >= precedence[token]) { output.push(ops.pop()); } ops.push(token); } });
				while (ops.length) { output.push(ops.pop()); }
				var stack = []; output.forEach(function ( token ) { if ('number' === typeof token) { stack.push(token); return; } var b = stack.pop(), a = stack.pop(); stack.push('+' === token ? a + b : ('-' === token ? a - b : ('*' === token ? a * b : (0 === b ? 0 : a / b)))); });
				var result = 1 === stack.length ? stack[0] : NaN;
				if ( ! isFinite( result ) ) { return; }
				result = Math.round( result * 100 ) / 100;
				el.textContent = String( result );
				var hidden = form.querySelector( '[name="chargeforms_data[' + el.getAttribute( 'data-fc-formula-id' ) + ']"]' );
				if ( hidden ) { hidden.value = result; }
			} catch ( err ) { /* Invalid expressions remain at their safe zero display. */ }
		} );
	}

	function initCommerce( form ) {
		var hasCommerceField = form.querySelector( '[data-fc-commerce-amount], [data-fc-commerce-qty], [data-fc-commerce-shipping], [data-fc-tax-rate], [data-fc-discount], [data-fc-math], [data-fc-display]' );
		if ( ! hasCommerceField ) {
			return;
		}
		computeCommerce( form );
		form.addEventListener( 'input', function () { computeCommerce( form ); } );
		form.addEventListener( 'change', function () { computeCommerce( form ); } );
	}

	function computeQuizScores( form ) {
		form.querySelectorAll( '[data-fc-quiz-score]' ).forEach( function ( el ) {
			var rules = [], results = [];
			try { rules = JSON.parse( el.getAttribute( 'data-fc-quiz-rules' ) || '[]' ); } catch ( error ) {}
			try { results = JSON.parse( el.getAttribute( 'data-fc-quiz-results' ) || '[]' ); } catch ( error ) {}
			var score = 0;
			rules.forEach( function ( rule ) {
				var input = form.querySelector( '[name="chargeforms_data[' + rule.field + ']"]' );
				if ( ! input ) { input = form.querySelector( '[name="chargeforms_data[' + rule.field + '][]"]' ); }
				var value = input ? input.value : '';
				var answers = Array.isArray( rule.answers ) ? rule.answers.map( String ) : [ String( rule.answer || '' ) ];
				if ( answers.indexOf( String( value ) ) !== -1 ) { score += parseFloat( rule.points ) || 0; }
			} );
			var value = el.querySelector( '[data-fc-quiz-value]' );
			if ( value ) { value.textContent = String( Math.round( score * 100 ) / 100 ); }
			var matched = results.filter( function ( result ) { return score >= ( parseFloat( result.min ) || 0 ); } ).sort( function ( a, b ) { return ( parseFloat( b.min ) || 0 ) - ( parseFloat( a.min ) || 0 ); } )[ 0 ];
			var result = el.querySelector( '[data-fc-quiz-result]' );
			if ( result ) { result.textContent = matched ? String( matched.label || '' ) : ''; }
		} );
	}

	function initRankings( form ) {
		form.querySelectorAll( '[data-fc-ranking]' ).forEach( function ( list ) {
			function sync() { Array.from( list.children ).forEach( function ( item, index ) { var input = item.querySelector( 'input[type="hidden"]' ); if ( input ) { input.name = input.name.replace( /\[\d+\]$/, '[' + index + ']' ); } } ); }
			function move( item, direction ) { var sibling = direction < 0 ? item.previousElementSibling : item.nextElementSibling; if ( sibling ) { list.insertBefore( direction < 0 ? item : sibling, direction < 0 ? sibling : item ); sync(); } }
			list.addEventListener( 'click', function ( event ) { var item = event.target.closest( 'li' ); if ( ! item ) { return; } if ( event.target.classList.contains( 'chargeforms-ranking-up' ) ) { move( item, -1 ); } if ( event.target.classList.contains( 'chargeforms-ranking-down' ) ) { move( item, 1 ); } } );
			list.addEventListener( 'dragstart', function ( event ) { var item = event.target.closest( 'li' ); if ( item ) { list._dragging = item; item.classList.add( 'is-dragging' ); } } );
			list.addEventListener( 'dragend', function () { if ( list._dragging ) { list._dragging.classList.remove( 'is-dragging' ); list._dragging = null; sync(); } } );
			list.addEventListener( 'dragover', function ( event ) { event.preventDefault(); var target = event.target.closest( 'li' ); if ( target && list._dragging && target !== list._dragging ) { var rect = target.getBoundingClientRect(); list.insertBefore( list._dragging, event.clientY < rect.top + rect.height / 2 ? target : target.nextSibling ); } } );
			sync();
		} );
	}

	/**
	 * Milestone 5D — Tabs. Server renders every pane's fields already (so
	 * the form still fully works with JS disabled — see
	 * public/class-shortcode.php's render_tabs() doc comment); this adds
	 * the click/keyboard-to-switch interaction, keeps aria-selected/
	 * tabindex in sync (WAI-ARIA APG tabs pattern — only the active tab is
	 * in the regular tab order, ArrowLeft/ArrowRight/Home/End move focus
	 * and activate), and hides the inactive panes, matching the
	 * class-toggle approach initSteps() already uses for multi-step forms.
	 */
	function initTabs( form ) {
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-tabs]' ), function ( tabs ) {
			var buttons = tabs.querySelectorAll( '.chargeforms-tab-btn' );
			var panels = tabs.querySelectorAll( '.chargeforms-tab-panel' );

			function activate( index, focusButton ) {
				Array.prototype.forEach.call( buttons, function ( b ) {
					var isActive = b.getAttribute( 'data-fc-tab-index' ) === index;
					b.classList.toggle( 'is-active', isActive );
					b.setAttribute( 'aria-selected', isActive ? 'true' : 'false' );
					b.setAttribute( 'tabindex', isActive ? '0' : '-1' );
					if ( isActive && focusButton ) { b.focus(); }
				} );
				Array.prototype.forEach.call( panels, function ( p ) {
					p.classList.toggle( 'is-active', p.getAttribute( 'data-fc-tab-panel' ) === index );
				} );
			}

			Array.prototype.forEach.call( buttons, function ( btn, i ) {
				btn.addEventListener( 'click', function () {
					activate( btn.getAttribute( 'data-fc-tab-index' ), false );
				} );
				btn.addEventListener( 'keydown', function ( event ) {
					var nextIndex = null;
					if ( 'ArrowRight' === event.key ) { nextIndex = ( i + 1 ) % buttons.length; }
					else if ( 'ArrowLeft' === event.key ) { nextIndex = ( i - 1 + buttons.length ) % buttons.length; }
					else if ( 'Home' === event.key ) { nextIndex = 0; }
					else if ( 'End' === event.key ) { nextIndex = buttons.length - 1; }
					if ( null === nextIndex ) { return; }
					event.preventDefault();
					activate( buttons[ nextIndex ].getAttribute( 'data-fc-tab-index' ), true );
				} );
			} );
		} );
	}

	function initRepeaters( form ) {
		Array.prototype.forEach.call( form.querySelectorAll( '[data-fc-repeater]' ), function ( repeater ) {
			var rowsEl = repeater.querySelector( '.chargeforms-repeater-rows' );
			var template = repeater.querySelector( '.chargeforms-repeater-template' );
			var addBtn = repeater.querySelector( '.chargeforms-repeater-add' );
			var minRows = parseInt( repeater.getAttribute( 'data-fc-repeater-min' ), 10 ) || 1;
			var maxRows = parseInt( repeater.getAttribute( 'data-fc-repeater-max' ), 10 ) || 10;

			function rowCount() {
				return rowsEl.querySelectorAll( '.chargeforms-repeater-row' ).length;
			}

			function refreshRemoveButtons() {
				var atMin = rowCount() <= minRows;
				Array.prototype.forEach.call( rowsEl.querySelectorAll( '.chargeforms-repeater-remove' ), function ( btn ) {
					btn.style.display = atMin ? 'none' : '';
				} );
				if ( addBtn ) {
					addBtn.style.display = rowCount() >= maxRows ? 'none' : '';
				}
			}

			function wireRemove( row ) {
				var btn = row.querySelector( '.chargeforms-repeater-remove' );
				if ( btn ) {
					btn.addEventListener( 'click', function () {
						if ( rowCount() <= minRows ) { return; }
						row.remove();
						refreshRemoveButtons();
					} );
				}
			}

			Array.prototype.forEach.call( rowsEl.querySelectorAll( '.chargeforms-repeater-row' ), wireRemove );
			refreshRemoveButtons();

			if ( addBtn && template ) {
				addBtn.addEventListener( 'click', function () {
					if ( rowCount() >= maxRows ) { return; }
					var index = rowCount();
					var html = template.innerHTML.split( '__INDEX__' ).join( String( index ) );
					var wrapper = document.createElement( 'div' );
					wrapper.innerHTML = html;
					var newRow = wrapper.firstElementChild;
					rowsEl.appendChild( newRow );
					wireRemove( newRow );
					refreshRemoveButtons();
					// A freshly-cloned row is a brand new DOM subtree — its own
					// row-scoped conditional logic (if this repeater's children
					// have any) needs wiring from scratch, and an immediate
					// evaluation so a field its own default values would hide
					// never flashes visible for a moment first.
					initRowConditions( form, newRow );
				} );
			}
		} );
	}

	function initChainedSelects( form ) {
		form.querySelectorAll( '.chargeforms-chained-select[data-chains]' ).forEach( function ( wrap ) {
			let chains;
			try { chains = JSON.parse( wrap.getAttribute( 'data-chains' ) || '[]' ); } catch ( error ) { chains = []; }
			const selects = Array.from( wrap.querySelectorAll( 'select' ) );
			function update( from ) {
				let parent = '';
				selects.forEach( function ( select, index ) {
					if ( index > from ) { select.value = ''; }
					const chain = chains[ index ] || {};
					const selected = index === 0 ? '' : parent;
					Array.from( select.options ).slice( 1 ).forEach( function ( option ) {
						const data = ( chain.options || [] ).find( ( item ) => String( item.value ) === option.value );
						option.hidden = index > 0 && ( ! data || String( data.parent || '' ) !== selected );
					} );
					select.disabled = index > 0 && ! parent;
					if ( select.value ) { parent = select.value; }
				} );
			}
			selects.forEach( ( select, index ) => select.addEventListener( 'change', () => update( index ) ) );
			update( -1 );
		} );
	}

	/**
	 * Custom submit-time validation UI — the form is rendered with
	 * `novalidate` (see frontend/class-shortcode.php) specifically so this
	 * replaces the browser's own unstyled required/type=email popups with
	 * the design's error-summary banner + inline field errors instead of
	 * layering on top of them. Server-side validation in
	 * SubmissionHandler still re-checks everything independently — this is
	 * purely a UX layer, not the security boundary.
	 */
	function initValidation( form ) {
		var controls = form.querySelectorAll( 'input, select, textarea' );
		var summary = null;

		function removeSummary() {
			if ( summary && summary.parentNode ) {
				summary.parentNode.removeChild( summary );
			}
			summary = null;
		}

		Array.prototype.forEach.call( controls, function ( control ) {
			control.addEventListener( 'input', function () {
				applyRequiredMessage( control );
				if ( control.checkValidity() ) {
					clearFieldError( control );
				}
			} );
		} );

		form.addEventListener( 'submit', function ( e ) {
			var invalid = validateControls( controls );

			if ( ! invalid.length ) {
				removeSummary();
				return;
			}

			e.preventDefault();
			removeSummary();

			summary = document.createElement( 'div' );
			summary.className = 'chargeforms-error-summary';
			summary.setAttribute( 'role', 'alert' );

			var icon = document.createElement( 'span' );
			icon.className = 'chargeforms-error-summary-icon';
			icon.setAttribute( 'aria-hidden', 'true' );
			icon.textContent = '⚠';
			summary.appendChild( icon );

			var body = document.createElement( 'div' );
			body.className = 'chargeforms-error-summary-body';

			var heading = document.createElement( 'p' );
			heading.textContent = 1 === invalid.length ?
				'Please fix 1 field before continuing.' :
				'Please fix ' + invalid.length + ' fields before continuing.';
			body.appendChild( heading );

			var list = document.createElement( 'ul' );
			Array.prototype.forEach.call( invalid, function ( control ) {
				var li = document.createElement( 'li' );
				var link = document.createElement( 'a' );
				link.href = '#';
				link.textContent = fieldLabelText( control ) || 'This field';
				link.addEventListener( 'click', function ( evt ) {
					evt.preventDefault();
					control.focus();
				} );
				li.appendChild( link );
				list.appendChild( li );
			} );
			body.appendChild( list );
			summary.appendChild( body );

			form.insertBefore( summary, form.firstChild );
			invalid[ 0 ].focus();
			summary.scrollIntoView( { behavior: 'smooth', block: 'start' } );
		} );
	}

	/**
	 * Backs Reports' "view"/"start" counts (Completion Rate, and the Top
	 * Performing Forms Views toggle) — both fire client-side via
	 * sendBeacon, never a synchronous server-side write during the form's
	 * own render. Reads the tracking endpoint off the form element's own
	 * data attribute (set server-side only when analytics are enabled for
	 * that render — see Shortcode::render()) instead of an inline
	 * per-instance <script> tag, so this ships as part of the one
	 * always-enqueued frontend bundle rather than requiring
	 * wp_add_inline_script() per form instance on the page.
	 */
	function initAnalyticsTracking( form ) {
		var base = form.getAttribute( 'data-chargeforms-track-url' );
		if ( ! base ) {
			return;
		}

		function send( type ) {
			var url = base + '?type=' + type;
			if ( navigator.sendBeacon ) {
				navigator.sendBeacon( url );
			} else {
				fetch( url, { method: 'POST', keepalive: true } ).catch( function () {} );
			}
		}

		send( 'view' );

		var started = false;
		function fireStart() {
			if ( started ) { return; }
			started = true;
			send( 'start' );
			form.removeEventListener( 'input', fireStart );
			form.removeEventListener( 'change', fireStart );
		}
		form.addEventListener( 'input', fireStart, { once: true } );
		form.addEventListener( 'change', fireStart, { once: true } );
	}

	// WordPress nonces live ~12-24h. A page cached by a caching plugin or
	// CDN serves the same server-rendered _wpnonce to every visitor until
	// the cache entry expires, after which every submission is rejected by
	// Submission_Handler::handle() ("Security check failed") with nothing
	// on screen explaining why. Fetch a fresh nonce on load so a cached
	// page still submits; on any failure the original nonce is left in
	// place (still correct unless it was stale, which is the one case
	// that cannot be fixed client-side). See RestApi::submit_nonce().
	function initSubmitNonce( form ) {
		var url = form.getAttribute( 'data-chargeforms-nonce-url' );
		var restNonce = form.getAttribute( 'data-chargeforms-rest-nonce' );
		var field = form.querySelector( 'input[name="_wpnonce"]' );
		if ( ! url || ! field ) {
			return;
		}
		// X-WP-Nonce keeps WP core's REST cookie check from resolving this
		// as anonymous, so the minted nonce belongs to the same user the
		// form POST will be verified as (see Shortcode::render_form_html()).
		window.fetch( url, {
			credentials: 'same-origin',
			headers: restNonce ? { 'X-WP-Nonce': restNonce } : {},
		} )
			.then( function ( response ) {
				return response.ok ? response.json() : null;
			} )
			.then( function ( data ) {
				if ( data && data.nonce ) {
					field.value = data.nonce;
				}
			} )
			.catch( function () {} );
	}

	function init() {
		var forms = document.querySelectorAll( '.chargeforms-form' );
		Array.prototype.forEach.call( forms, function ( form ) {
			initConditions( form );
			initSteps( form );
			initConversational( form );
			initMasks( form );
			initSignatures( form );
			initCommerce( form );
			computeQuizScores( form );
			initRankings( form );
			form.addEventListener( 'input', function () { computeQuizScores( form ); } );
			form.addEventListener( 'change', function () { computeQuizScores( form ); } );
			initTabs( form );
			initRepeaters( form );
			initChainedSelects( form );
			initValidation( form );
			initSaveResume( form );
			initSubmitNonce( form );
			initAnalyticsTracking( form );
		} );
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
} )();
