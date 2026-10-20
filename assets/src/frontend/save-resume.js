/**
 * Save & Resume — manual "Save Draft", background autosave, the resume
 * banner (both the emailed-link and logged-in-auto-detect paths), and
 * immediate file-upload staging. Only active on forms with a
 * `data-fc-draft-config` attribute (Shortcode only renders one when
 * Settings::get('save_resume_enabled') is true — see that class), so a
 * site with the feature off pays zero cost, not even an inert listener.
 *
 * Deliberately talks to the rest of frontend-entry.js through DOM state
 * only — `form.dataset.fcCurrentStep` (read) and the `chargeforms:goToStep`
 * custom event (dispatched to restore a step) — never a direct import of
 * initSteps()'s internals, so multi-step navigation has no idea this
 * module exists at all.
 */

function parseConfig( form ) {
	// Lives directly on the <form> element itself, same convention
	// class-shortcode.php already uses for data-fc-context (conditional
	// logic's extra data) — no separate mount element needed.
	if ( ! form.hasAttribute( 'data-fc-draft-config' ) ) {
		return null;
	}
	try {
		return JSON.parse( form.getAttribute( 'data-fc-draft-config' ) );
	} catch ( e ) {
		return null;
	}
}

/**
 * Reads every `chargeforms_data[...]` entry via the native FormData API
 * (so it sees exactly what a real submit would send — checkboxes, radios,
 * multi-selects, repeater rows, all included) and reshapes the bracket-
 * notation names into the same field-id-keyed structure PHP's own
 * automatic $_POST parsing already produces server-side. Only the four
 * name shapes this plugin's own renderer ever actually produces are
 * handled (see class-shortcode.php's render methods): plain, `[]`
 * (checkbox group / multi-select), `[sub]` (address), and
 * `[rowIndex][childId]` (repeater). File inputs are skipped entirely —
 * their value is a File object, not JSON-serializable, and file values
 * are staged through a completely separate endpoint (stageFile() below).
 */
function collectFormValues( form ) {
	var values = {};
	var formData = new FormData( form );

	formData.forEach( function ( value, key ) {
		if ( value instanceof File ) {
			return;
		}
		var match = key.match( /^chargeforms_data\[([^\]]+)\](.*)$/ );
		if ( ! match ) {
			return;
		}
		var fieldId = match[ 1 ];
		var rest = match[ 2 ];

		if ( '' === rest ) {
			values[ fieldId ] = value;
			return;
		}
		if ( '[]' === rest ) {
			if ( ! Array.isArray( values[ fieldId ] ) ) {
				values[ fieldId ] = [];
			}
			values[ fieldId ].push( value );
			return;
		}

		var subParts = ( rest.match( /\[([^\]]*)\]/g ) || [] ).map( function ( p ) { return p.slice( 1, -1 ); } );
		if ( 1 === subParts.length ) {
			if ( ! values[ fieldId ] || 'object' !== typeof values[ fieldId ] || Array.isArray( values[ fieldId ] ) ) {
				values[ fieldId ] = {};
			}
			values[ fieldId ][ subParts[ 0 ] ] = value;
		} else if ( 2 === subParts.length ) {
			var rowIndex = parseInt( subParts[ 0 ], 10 ) || 0;
			if ( ! Array.isArray( values[ fieldId ] ) ) {
				values[ fieldId ] = [];
			}
			if ( ! values[ fieldId ][ rowIndex ] ) {
				values[ fieldId ][ rowIndex ] = {};
			}
			values[ fieldId ][ rowIndex ][ subParts[ 1 ] ] = value;
		}
	} );

	return values;
}

/** The inverse of collectFormValues() — sets DOM field state from a restored draft's values. Repeater rows beyond what's already rendered are created by clicking the repeater's own "Add" button the needed number of times first, reusing its existing min/max-aware logic rather than duplicating row-creation here. */
function applyFormValues( form, values ) {
	Object.keys( values ).forEach( function ( fieldId ) {
		var value = values[ fieldId ];

		if ( Array.isArray( value ) && value.length && 'object' === typeof value[ 0 ] && null !== value[ 0 ] ) {
			applyRepeaterValue( form, fieldId, value );
			return;
		}

		var scalarInputs = form.querySelectorAll( '[name="chargeforms_data[' + fieldId + ']"], [name="chargeforms_data[' + fieldId + '][]"]' );
		if ( scalarInputs.length ) {
			applyScalarOrArray( scalarInputs, value );
			return;
		}

		// Address-style: chargeforms_data[fieldId][sub]
		if ( value && 'object' === typeof value && ! Array.isArray( value ) ) {
			Object.keys( value ).forEach( function ( sub ) {
				var el = form.querySelector( '[name="chargeforms_data[' + fieldId + '][' + sub + ']"]' );
				if ( el ) {
					el.value = value[ sub ];
				}
			} );
		}
	} );
}

function applyScalarOrArray( inputs, value ) {
	var first = inputs[ 0 ];
	var isMulti = Array.isArray( value );

	if ( 'checkbox' === first.type || 'radio' === first.type ) {
		Array.prototype.forEach.call( inputs, function ( el ) {
			el.checked = isMulti ? -1 !== value.indexOf( el.value ) : el.value === value;
		} );
		return;
	}
	if ( 'SELECT' === first.tagName && first.multiple ) {
		Array.prototype.forEach.call( first.options, function ( opt ) {
			opt.selected = isMulti && -1 !== value.indexOf( opt.value );
		} );
		return;
	}
	first.value = isMulti ? ( value[ 0 ] || '' ) : value;
}

function applyRepeaterValue( form, fieldId, rows ) {
	var repeater = form.querySelector( '[data-fc-repeater][data-fc-repeater-id="' + fieldId + '"]' ) || form.querySelector( '[data-fc-repeater-id="' + fieldId + '"]' );
	if ( ! repeater ) {
		return;
	}
	var rowsEl = repeater.querySelector( '.chargeforms-repeater-rows' );
	var addBtn = repeater.querySelector( '.chargeforms-repeater-add' );
	if ( ! rowsEl ) {
		return;
	}

	var existing = function () { return rowsEl.querySelectorAll( '.chargeforms-repeater-row' ).length; };
	var guard = 0;
	while ( existing() < rows.length && addBtn && guard < rows.length + 5 ) {
		addBtn.click();
		guard++;
	}

	var rowEls = rowsEl.querySelectorAll( '.chargeforms-repeater-row' );
	rows.forEach( function ( row, i ) {
		if ( ! rowEls[ i ] ) {
			return;
		}
		Object.keys( row ).forEach( function ( childId ) {
			var el = rowEls[ i ].querySelector( '[name$="[' + childId + ']"]' );
			if ( el ) {
				el.value = row[ childId ];
			}
		} );
	} );
}

function formatSavedAt( mysqlUtc ) {
	if ( ! mysqlUtc ) {
		return '';
	}
	var iso = mysqlUtc.replace( ' ', 'T' ) + 'Z';
	var d = new Date( iso );
	return isNaN( d.getTime() ) ? '' : d.toLocaleString();
}

export function initSaveResume( form ) {
	var config = parseConfig( form );
	if ( ! config || ! config.enabled ) {
		return;
	}

	var token = config.token || '';
	var lastSavedHash = '';
	var banner = form.querySelector( '[data-fc-draft-banner]' );
	var statusEl = form.querySelector( '[data-fc-draft-status]' );
	var saveBtn = form.querySelector( '[data-fc-draft-save]' );
	var emailBtn = form.querySelector( '[data-fc-draft-email-btn]' );
	var emailInput = form.querySelector( '[data-fc-draft-email-input]' );
	var tokenInput = form.querySelector( 'input[name="chargeforms_draft_token"]' );

	function syncTokenInput() {
		if ( tokenInput ) {
			tokenInput.value = token;
		}
	}
	syncTokenInput();

	function setStatus( text ) {
		if ( statusEl ) {
			statusEl.textContent = text;
		}
	}

	function currentStep() {
		return parseInt( form.dataset.fcCurrentStep || '0', 10 ) || 0;
	}

	function apiFetch( path, options ) {
		// The draft REST routes are public and rely on config.nonce (a
		// ChargeForms-specific action, sent in the JSON body below) for CSRF
		// protection — but WordPress core's own REST layer still silently
		// treats a request as anonymous for nonce-verification purposes
		// unless this standard header is present, even on a fully public
		// route. Without it, a LOGGED-IN visitor's browser would generate
		// config.nonce as themselves (an ordinary page render) but every
		// draft save would then fail "Security check failed" — verification
		// re-runs as anonymous inside the REST request. See
		// Shortcode::render_form_html()'s own comment on restNonce for the
		// full explanation (found via live testing, not something a unit
		// test with a stubbed wp_verify_nonce() could ever catch).
		var headers = { 'Content-Type': 'application/json' };
		if ( config.restNonce ) {
			headers[ 'X-WP-Nonce' ] = config.restNonce;
		}
		return fetch( config.restUrl + path, Object.assign( { headers: headers }, options ) )
			.then( function ( response ) {
				return response.json().then( function ( data ) { return { ok: response.ok, data: data }; } );
			} );
	}

	function save( manual ) {
		var values = collectFormValues( form );
		var payload = {
			nonce: config.nonce,
			token: token,
			values: values,
			current_step: currentStep(),
			manual: !! manual,
		};
		return apiFetch( '/forms/' + config.formId + '/draft', {
			method: 'POST',
			body: JSON.stringify( payload ),
		} ).then( function ( result ) {
			if ( ! result.ok ) {
				if ( manual ) {
					setStatus( ( result.data && result.data.message ) || 'Could not save draft.' );
				}
				return;
			}
			if ( result.data.token ) {
				token = result.data.token;
				syncTokenInput();
			}
			if ( ! result.data.unchanged ) {
				setStatus( manual ? 'Draft saved.' : 'Autosaved.' );
			}
		} ).catch( function () {
			if ( manual ) {
				setStatus( 'Could not save draft — check your connection.' );
			}
		} );
	}

	// --- background autosave: only bothers the server when something has
	// actually changed since the last tick (a cheap client-side hash check
	// avoids even making the request most of the time — the server has its
	// own, authoritative version of this same short-circuit via
	// Draft_Service's values_hash, this is purely to cut idle-tab network
	// traffic, not a security or correctness control) ---
	var autosaveMs = Math.max( 5, config.autosaveSeconds || 20 ) * 1000;
	setInterval( function () {
		var hash = JSON.stringify( collectFormValues( form ) ) + '|' + currentStep();
		if ( hash === lastSavedHash ) {
			return;
		}
		lastSavedHash = hash;
		save( false );
	}, autosaveMs );

	if ( saveBtn ) {
		saveBtn.addEventListener( 'click', function ( e ) {
			e.preventDefault();
			setStatus( 'Saving…' );
			save( true );
		} );
	}

	if ( emailBtn && emailInput ) {
		emailBtn.addEventListener( 'click', function ( e ) {
			e.preventDefault();
			if ( ! token ) {
				// Nothing saved yet — save first (rotates in a token), then email it.
				save( true ).then( function () { requestEmail(); } );
				return;
			}
			requestEmail();
		} );
	}
	function requestEmail() {
		var email = emailInput.value;
		setStatus( 'Sending…' );
		apiFetch( '/forms/' + config.formId + '/draft/email', {
			method: 'POST',
			body: JSON.stringify( { nonce: config.nonce, token: token, email: email } ),
		} ).then( function ( result ) {
			setStatus( result.ok ? 'Resume link sent — check your inbox.' : ( ( result.data && result.data.message ) || 'Could not send the resume link.' ) );
		} );
	}

	// --- file staging: every file/image_upload input is discovered
	// generically by its own name attribute (`chargeforms_data[fieldId]`,
	// the same pattern collectFormValues() itself parses) rather than
	// requiring class-shortcode.php's file-field renderer to be touched
	// with a new data attribute — this works for a file field wherever
	// it's rendered (top-level, inside a section/tabs/accordion pane)
	// with zero PHP template changes. A successful stage writes the
	// returned URL straight into the draft via the normal save() path
	// (as an ordinary value) so it survives a page reload without
	// depending on the file input itself (browsers never let JS
	// repopulate a file input's value — SubmissionHandler falls back to
	// the staged file at final submit if no NEW file is chosen instead,
	// see handle_file_upload()'s $draft parameter). ---
	Array.prototype.forEach.call( form.querySelectorAll( 'input[type="file"][name^="chargeforms_data["]' ), function ( input ) {
		var fieldMatch = input.name.match( /^chargeforms_data\[([^\]]+)\]$/ );
		if ( ! fieldMatch ) {
			return;
		}
		var fieldId = fieldMatch[ 1 ];
		var noteEl = document.createElement( 'span' );
		noteEl.className = 'chargeforms-draft-upload-note';
		input.insertAdjacentElement( 'afterend', noteEl );

		input.addEventListener( 'change', function () {
			if ( ! input.files || ! input.files[ 0 ] ) {
				return;
			}
			noteEl.textContent = 'Uploading…';

			function ensureToken() {
				return token ? Promise.resolve() : save( false );
			}

			ensureToken().then( function () {
				var formData = new FormData();
				formData.append( 'file', input.files[ 0 ] );
				return fetch( config.restUrl + '/forms/' + config.formId + '/draft/upload?nonce=' + encodeURIComponent( config.nonce ) + '&token=' + encodeURIComponent( token ) + '&field_id=' + encodeURIComponent( fieldId ), {
					method: 'POST',
					headers: config.restNonce ? { 'X-WP-Nonce': config.restNonce } : {},
					body: formData,
				} );
			} ).then( function ( response ) {
				return response.json().then( function ( data ) { return { ok: response.ok, data: data }; } );
			} ).then( function ( result ) {
				if ( noteEl ) {
					noteEl.textContent = result.ok ? ( 'Uploaded: ' + result.data.name ) : ( ( result.data && result.data.message ) || 'Upload failed.' );
				}
			} ).catch( function () {
				if ( noteEl ) {
					noteEl.textContent = 'Upload failed — check your connection.';
				}
			} );
		} );
	} );

	// --- resume banner: shown for an emailed-link token (?chargeforms_resume=)
	// or a logged-in visitor's auto-detected draft — server-side-validated
	// values are already embedded in config.resume, nothing is fetched
	// again just to render the banner; restore() only re-fetches if the
	// visitor actually clicks Resume, matching this feature's own
	// "Restore confirmation" requirement (never silently overwrite). ---
	if ( config.resume && banner ) {
		var resumeBtn = banner.querySelector( '[data-fc-draft-resume]' );
		var discardBtn = banner.querySelector( '[data-fc-draft-discard]' );
		var whenEl = banner.querySelector( '[data-fc-draft-saved-at]' );
		if ( whenEl ) {
			whenEl.textContent = formatSavedAt( config.resume.saved_at );
		}
		banner.hidden = false;

		if ( resumeBtn ) {
			resumeBtn.addEventListener( 'click', function ( e ) {
				e.preventDefault();
				applyFormValues( form, config.resume.values );
				form.dispatchEvent( new CustomEvent( 'chargeforms:goToStep', { detail: { step: config.resume.current_step } } ) );
				token = config.resume.token;
				syncTokenInput();
				lastSavedHash = JSON.stringify( collectFormValues( form ) ) + '|' + currentStep();
				banner.hidden = true;
			} );
		}
		if ( discardBtn ) {
			discardBtn.addEventListener( 'click', function ( e ) {
				e.preventDefault();
				apiFetch( '/forms/' + config.formId + '/draft', {
					method: 'DELETE',
					body: JSON.stringify( { nonce: config.nonce, token: config.resume.token } ),
				} );
				banner.hidden = true;
			} );
		}
	}
}
