/**
 * ChargeForms > Global Settings > Email > Email Delivery — vanilla JS
 * against the REST routes in includes/email/class-email-manager.php.
 * No build step, no framework, matching every other plain-PHP admin
 * screen's JS in this plugin (see admin.js's own Test Connection code).
 *
 * State lives in one object, re-rendered wholesale on every change —
 * simple and correct for a screen this size; not worth a real framework
 * for one settings page.
 */
;( function () {
	'use strict';

	// The root element, parsed config and UI state are resolved per mount()
	// call below, NOT once at script load. admin.js's no-reload nav swaps
	// #chargeforms-ajax-region via innerHTML when you move between Global
	// Settings sections, and browsers never execute <script> tags injected
	// that way — so the only way this screen can come alive after arriving
	// here by clicking Email Delivery in the sidebar (the normal path, from
	// any other section) is for this file to already be loaded and to mount
	// against whatever root element exists at that moment. See the
	// chargeforms:ajax-region-swapped listener at the bottom.
	var root = null;
	var cfg = null;
	var state = null;

	// Config comes from a `data-config` attribute on the root element
	// (admin/class-settings-page.php's render_email_delivery()), NOT
	// wp_localize_script()'s separate inline <script> block — a real
	// live-site report (v0.148.0) traced a permanent "Loading…" hang to a
	// caching/JS-optimization plugin stripping or reordering that inline
	// block relative to this external file, so the config it depended on
	// simply never arrived. A `data-*` attribute has no such ordering
	// dependency: it's part of the exact same HTML response as the root
	// element itself, so nothing can separate the two. This is
	// belt-and-braces against that entire CLASS of caching-plugin
	// interference, not just the one report — the previous fix only made
	// the failure visible; this one removes the failure mode.
	function mount() {
		var el = document.getElementById( 'chargeforms-email-delivery-root' );
		if ( ! el || el.getAttribute( 'data-email-delivery-mounted' ) ) {
			return;
		}
		// One mount per root element — a repeat event (e.g. the region-swap
		// hook below firing after a direct mount) must not double-fetch.
		el.setAttribute( 'data-email-delivery-mounted', '1' );
		root = el;

		try {
			cfg = JSON.parse( root.getAttribute( 'data-config' ) || '' );
		} catch ( e ) {
			cfg = null;
		}
		if ( ! cfg ) {
			root.innerHTML =
				'<div class="chargeforms-ed-card chargeforms-ed-load-error">' +
				'<p>This screen didn’t receive its configuration from the server, ' +
				'so it can’t load. This is almost always a caching/minification ' +
				'plugin (or your host’s cache) interfering with this page’s ' +
				'markup — try clearing your site cache and reloading with a hard ' +
				'refresh (Ctrl+Shift+R). If that doesn’t fix it, disable any ' +
				'HTML “minify” or “optimize” setting for wp-admin pages.</p>' +
				'<button type="button" class="button button-primary" data-action="retry-render">Reload</button>' +
				'</div>';
			var cfgReloadBtn = root.querySelector( '[data-action="retry-render"]' );
			if ( cfgReloadBtn ) {
				cfgReloadBtn.addEventListener( 'click', function () { window.location.reload(); } );
			}
			return;
		}

		state = {
			loading: true,
			loadError: null,    // set if the initial /smtp/connections load fails — distinct from "loaded, zero connections"
			connections: [],
			logs: null,
			logFilter: { status: '', search: '' },
			expandedLogId: null,
			editing: null,      // null | 'new' | connection id
			draft: null,        // the form's current field values while editing
			testResult: null,   // last test result for the connection being edited
			testing: false,
		};
		loadConnections();
	}

	// A hung request (blocked route, host-level firewall, dead proxy) must
	// never leave this screen stuck on "Loading…" forever with no way out —
	// real case that motivated this: a live site where the REST call never
	// resolved and the visitor had no error, no retry, nothing. 20s is
	// generous for a same-origin admin-ajax-style call; a real SMTP test
	// send (a separate, slower request) has its own longer timeout below.
	var DEFAULT_TIMEOUT_MS = 20000;

	function api( path, options ) {
		options = options || {};
		options.headers = Object.assign( { 'Content-Type': 'application/json', 'X-WP-Nonce': cfg.nonce }, options.headers || {} );
		if ( options.body && 'string' !== typeof options.body ) {
			options.body = JSON.stringify( options.body );
		}
		var timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
		delete options.timeoutMs;

		var controller = ( 'undefined' !== typeof AbortController ) ? new AbortController() : null;
		if ( controller ) {
			options.signal = controller.signal;
		}
		var timer = controller ? setTimeout( function () { controller.abort(); }, timeoutMs ) : null;

		return fetch( cfg.restUrl + path, options ).then( function ( r ) {
			return r.json().then( function ( data ) {
				if ( ! r.ok ) {
					var err = new Error( ( data && data.message ) || 'Request failed' );
					err.data = data;
					err.status = r.status;
					throw err;
				}
				return data;
			} );
		} ).finally( function () {
			if ( timer ) { clearTimeout( timer ); }
		} ).catch( function ( err ) {
			if ( err && 'AbortError' === err.name ) {
				throw new Error( 'Request timed out — the server took too long to respond.' );
			}
			throw err;
		} );
	}

	function esc( s ) {
		var div = document.createElement( 'div' );
		div.textContent = null === s || undefined === s ? '' : String( s );
		return div.innerHTML;
	}

	function loadConnections() {
		state.loading = true;
		state.loadError = null;
		render();
		api( '/smtp/connections' )
			.then( function ( data ) {
				state.connections = data.connections || [];
				state.loading = false;
				render();
			} )
			.catch( function ( err ) {
				// Distinct from "loaded, zero connections configured" — a
				// failed load rendering identically to an empty list would
				// tell a site owner they have nothing set up when the real
				// problem is the request never completed at all.
				state.loadError = ( err && err.message ) || 'Something went wrong loading your email settings.';
				state.loading = false;
				render();
			} );
	}

	function loadLogs() {
		var qs = [];
		if ( state.logFilter.status ) { qs.push( 'status=' + encodeURIComponent( state.logFilter.status ) ); }
		if ( state.logFilter.search ) { qs.push( 'search=' + encodeURIComponent( state.logFilter.search ) ); }
		api( '/smtp/logs' + ( qs.length ? '?' + qs.join( '&' ) : '' ) )
			.then( function ( data ) {
				state.logs = data;
				render();
			} )
			.catch( function () { /* logs are supplementary — a failure here shouldn't block the rest of the screen */ } );
	}

	function newDraft( provider ) {
		var p = ( cfg.providers && cfg.providers[ provider ] ) || cfg.providers.custom;
		return {
			name: p ? p.label : '',
			provider: provider || 'custom',
			host: p ? p.host : '',
			port: p ? p.port : 587,
			encryption: p ? p.encryption : 'tls',
			auth_enabled: true,
			username: '',
			password: '',
			password_touched: false,
			from_email: cfg.adminEmail || '',
			from_name: '',
			reply_to: '',
			force_from_email: true,
			force_from_name: false,
			return_path_match_from: true,
			enabled: true,
		};
	}

	function startCreate() {
		state.editing = 'new';
		state.draft = newDraft( 'custom' );
		state.testResult = null;
		render();
	}

	function startEdit( conn ) {
		state.editing = conn.id;
		state.draft = {
			name: conn.name,
			provider: conn.provider,
			host: conn.host,
			port: conn.port,
			encryption: conn.encryption,
			auth_enabled: conn.auth_enabled,
			username: conn.username,
			password: '',
			password_touched: false,
			password_configured: conn.password_configured,
			from_email: conn.from_email,
			from_name: conn.from_name,
			reply_to: conn.reply_to,
			force_from_email: conn.force_from_email,
			force_from_name: conn.force_from_name,
			return_path_match_from: conn.return_path_match_from,
			enabled: conn.enabled,
		};
		state.testResult = null;
		render();
	}

	function cancelEdit() {
		state.editing = null;
		state.draft = null;
		state.testResult = null;
		render();
	}

	function draftToPayload() {
		var d = state.draft;
		var payload = {
			name: d.name, provider: d.provider, host: d.host, port: parseInt( d.port, 10 ) || 0,
			encryption: d.encryption, auth_enabled: d.auth_enabled, username: d.username,
			from_email: d.from_email, from_name: d.from_name, reply_to: d.reply_to, enabled: d.enabled,
			force_from_email: d.force_from_email, force_from_name: d.force_from_name,
			return_path_match_from: d.return_path_match_from,
		};
		if ( d.password_touched ) {
			payload.password = d.password;
		}
		return payload;
	}

	function saveDraft() {
		var payload = draftToPayload();
		var isNew = 'new' === state.editing;
		var req = isNew
			? api( '/smtp/connections', { method: 'POST', body: payload } )
			: api( '/smtp/connections/' + state.editing, { method: 'PUT', body: payload } );

		req.then( function () {
			state.editing = null;
			state.draft = null;
			loadConnections();
		} ).catch( function ( err ) {
			showFormError( err.message );
		} );
	}

	function showFormError( message ) {
		var el = root.querySelector( '.chargeforms-ed-form-error' );
		if ( el ) {
			el.textContent = message;
			el.hidden = false;
		}
	}

	function deleteConnection( id ) {
		if ( ! window.confirm( cfg.i18n.confirmDelete ) ) {
			return;
		}
		api( '/smtp/connections/' + id, { method: 'DELETE' } ).then( loadConnections );
	}

	function setDefault( id ) {
		api( '/smtp/connections/' + id + '/default', { method: 'POST' } ).then( loadConnections );
	}

	function runTest( recipient ) {
		state.testing = true;
		state.testResult = null;
		render();

		var payload = Object.assign( {}, draftToPayload(), { recipient: recipient } );

		var req = 'new' === state.editing
			? api( '/smtp/test-unsaved', { method: 'POST', body: payload } )
			: api( '/smtp/test-unsaved', { method: 'POST', body: Object.assign( { id: state.editing }, payload ) } );

		req.then( function ( result ) {
			state.testing = false;
			state.testResult = result;
			state.logs = null;
			render();
		} ).catch( function ( err ) {
			state.testing = false;
			state.testResult = ( err.data && err.data.data ) || { success: false, message: err.message };
			state.logs = null;
			render();
		} );
	}

	function retestSaved( conn ) {
		state.testing = true;
		render();
		api( '/smtp/connections/' + conn.id + '/test', { method: 'POST', body: { recipient: cfg.adminEmail } } )
			.then( function ( result ) {
				state.testing = false;
				state.testResult = result;
				state.logs = null;
				loadConnections();
			} )
			.catch( function ( err ) {
				state.testing = false;
				state.testResult = ( err.data && err.data.data ) || { success: false, message: err.message };
				state.logs = null;
				render();
			} );
	}

	// ---- rendering ----

	function render() {
		if ( state.loading ) {
			root.innerHTML = '<p class="chargeforms-email-delivery-loading">' + esc( 'Loading…' ) + '</p>';
			return;
		}

		if ( state.loadError ) {
			root.innerHTML =
				'<div class="chargeforms-ed-card chargeforms-ed-load-error">' +
				'<p>' + esc( 'Couldn’t load your email settings: ' + state.loadError ) + '</p>' +
				'<button type="button" class="button button-primary" data-action="retry-load">' + esc( 'Retry' ) + '</button>' +
				'</div>';
			var retryBtn = root.querySelector( '[data-action="retry-load"]' );
			if ( retryBtn ) {
				retryBtn.addEventListener( 'click', loadConnections );
			}
			return;
		}

		// A bug in one of the render*() calls below must never leave this
		// screen stuck showing stale/loading markup with no visible sign
		// anything went wrong — surface the actual error and a way to
		// retry instead, the same discipline as the network-failure path
		// above.
		try {
			var html = '';

			if ( state.editing ) {
				html += renderForm();
			} else {
				html += renderSummary();
				html += renderConnectionsList();
				html += renderLogs();
			}

			root.innerHTML = html;
			bindEvents();

			if ( ! state.editing && null === state.logs ) {
				loadLogs();
			}
		} catch ( err ) {
			root.innerHTML =
				'<div class="chargeforms-ed-card chargeforms-ed-load-error">' +
				'<p>' + esc( 'Something went wrong displaying this screen: ' + ( err && err.message ? err.message : err ) ) + '</p>' +
				'<button type="button" class="button button-primary" data-action="retry-render">' + esc( 'Reload' ) + '</button>' +
				'</div>';
			var reloadBtn = root.querySelector( '[data-action="retry-render"]' );
			if ( reloadBtn ) {
				reloadBtn.addEventListener( 'click', function () { window.location.reload(); } );
			}
		}
	}

	function renderSummary() {
		var def = null;
		state.connections.forEach( function ( c ) { if ( c.is_default ) { def = c; } } );

		if ( ! def ) {
			return (
				'<div class="chargeforms-ed-card chargeforms-ed-empty">' +
					'<span class="chargeforms-ed-empty-icon" aria-hidden="true"><span class="dashicons dashicons-email-alt"></span></span>' +
					'<h3>' + esc( 'Send reliably with SMTP' ) + '</h3>' +
					'<p>' + esc( 'No SMTP connection configured yet — your site is sending mail through the normal WordPress mail function.' ) + '</p>' +
					'<button type="button" class="button button-primary" data-action="create">' + esc( '+ Add SMTP Connection' ) + '</button>' +
				'</div>'
			);
		}

		// Statuses are exactly the 4 defined health states — Not Tested /
		// Connected / Failed / Disabled — never a permanent "Connected"
		// just because credentials were saved (spec §16).
		var healthState = ! def.enabled
			? 'disabled'
			: 'success' === def.last_test_status
				? 'connected'
				: 'failed' === def.last_test_status
					? 'failed'
					: 'not_tested';
		var statusLabel = {
			connected: '<span class="chargeforms-ed-badge is-success">' + esc( 'Connected' ) + '</span>',
			failed: '<span class="chargeforms-ed-badge is-failed">' + esc( 'Failed' ) + '</span>',
			disabled: '<span class="chargeforms-ed-badge is-neutral">' + esc( 'Disabled' ) + '</span>',
			not_tested: '<span class="chargeforms-ed-badge is-neutral">' + esc( 'Not Tested' ) + '</span>',
		}[ healthState ];

		// Every line below only renders when the underlying value is
		// actually stored — no fabricated timestamps or reasons (spec
		// §5/Phase 5: "Do not invent health data").
		var diagnostics = '';
		if ( def.last_tested_at ) {
			diagnostics += '<div class="chargeforms-ed-diag-row"><span>' + esc( 'Last tested:' ) + '</span> ' + esc( def.last_tested_at ) + '</div>';
		}
		if ( 'success' === def.last_test_status && def.last_tested_at ) {
			diagnostics += '<div class="chargeforms-ed-diag-row"><span>' + esc( 'Last successful test:' ) + '</span> ' + esc( def.last_tested_at ) + '</div>';
		}
		if ( 'failed' === def.last_test_status && def.last_error ) {
			diagnostics += '<div class="chargeforms-ed-diag-row"><span>' + esc( 'Last failure:' ) + '</span> ' + esc( def.last_error ) + '</div>';
		}

		return (
			'<div class="chargeforms-ed-card chargeforms-ed-summary">' +
				'<div class="chargeforms-ed-summary-head">' +
					'<div>' +
						'<div class="chargeforms-ed-summary-label">' + esc( 'Your WordPress emails are being sent through:' ) + '</div>' +
						'<div class="chargeforms-ed-summary-name">' + esc( def.name ) + ' ' + statusLabel + '</div>' +
						'<div class="chargeforms-ed-summary-email">' + esc( def.from_email ) + '</div>' +
					'</div>' +
					'<div class="chargeforms-ed-summary-actions">' +
						'<button type="button" class="button" data-action="edit" data-id="' + esc( def.id ) + '">' + esc( 'Edit Connection' ) + '</button>' +
						'<button type="button" class="button button-primary" data-action="retest" data-id="' + esc( def.id ) + '">' + esc( 'Send Test Email' ) + '</button>' +
						/*
						 * The only Delete control a Free-tier site with one
						 * connection ever sees — renderConnectionsList()
						 * deliberately skips its own table below 2
						 * connections on Free (the summary card above "already
						 * covers it," per that function's own comment), but
						 * that table was the ONLY place Delete lived. A site
						 * with exactly one connection — the common case —
						 * had no way to remove it from the UI at all, despite
						 * DELETE /smtp/connections/{id} and Smtp_Connection::
						 * delete() both being fully built. Reuses the exact
						 * same deleteConnection() the table's own row already
						 * calls — same confirm dialog, same endpoint, not a
						 * second delete path.
						 */
						'<button type="button" class="button-link chargeforms-ed-delete" data-action="delete" data-id="' + esc( def.id ) + '">' + esc( 'Remove' ) + '<span class="screen-reader-text"> ' + esc( def.name ) + '</span></button>' +
					'</div>' +
				'</div>' +
				( diagnostics ? '<div class="chargeforms-ed-diagnostics">' + diagnostics + '</div>' : '' ) +
				'<div aria-live="polite">' + renderTestResult() + '</div>' +
			'</div>'
		);
	}

	function renderConnectionsList() {
		if ( 0 === state.connections.length ) {
			// The empty-state card in renderSummary() already has its own
			// "+ Add SMTP Connection" CTA — don't show a second one.
			return '';
		}
		var rows = state.connections.map( function ( c ) {
			// The 4 canonical health states (spec §16/Phase 5) — never a
			// permanent "Connected" just because credentials were saved.
			// Only ever renders a value actually stored on the connection —
			// no fabricated "last checked" time when last_tested_at is null.
			var statusText = ! c.enabled ? 'Disabled' : 'success' === c.last_test_status ? 'Connected' : 'failed' === c.last_test_status ? 'Failed' : 'Not Tested';
			var statusCell = '<div>' + esc( statusText ) + '</div>' + ( c.last_tested_at ? '<div class="chargeforms-ed-muted">' + esc( c.last_tested_at ) + '</div>' : '' );
			var providerLabel = ( cfg.providers && cfg.providers[ c.provider ] ) ? cfg.providers[ c.provider ].label : c.provider;
			return (
				'<tr>' +
					'<td>' + esc( c.name ) + ( c.is_default ? ' <span class="chargeforms-ed-badge is-neutral">' + esc( 'Default' ) + '</span>' : '' ) + '</td>' +
					'<td>' + esc( providerLabel ) + '</td>' +
					'<td>' + esc( c.host ) + ':' + esc( c.port ) + '</td>' +
					'<td>' + esc( c.encryption.toUpperCase() ) + '</td>' +
					'<td>' + statusCell + '</td>' +
					'<td class="chargeforms-ed-row-actions">' +
						( c.is_default ? '' : '<button type="button" class="button-link" data-action="set-default" data-id="' + esc( c.id ) + '">' + esc( 'Make Default' ) + '<span class="screen-reader-text"> ' + esc( c.name ) + '</span></button>' ) +
						'<button type="button" class="button-link" data-action="edit" data-id="' + esc( c.id ) + '">' + esc( 'Edit' ) + '<span class="screen-reader-text"> ' + esc( c.name ) + '</span></button>' +
						'<button type="button" class="button-link chargeforms-ed-delete" data-action="delete" data-id="' + esc( c.id ) + '">' + esc( 'Delete' ) + '<span class="screen-reader-text"> ' + esc( c.name ) + '</span></button>' +
					'</td>' +
				'</tr>'
			);
		} ).join( '' );

		return (
			'<div class="chargeforms-ed-card">' +
				'<div class="chargeforms-ed-card-head">' +
					'<h3>' + esc( 'SMTP Connections' ) + '</h3>' +
					'<button type="button" class="button button-primary" data-action="create">' + esc( '+ Add Connection' ) + '</button>' +
				'</div>' +
				'<div class="chargeforms-table-scroll"><table class="widefat striped"><thead><tr>' +
					'<th>' + esc( 'Name' ) + '</th><th>' + esc( 'Provider' ) + '</th><th>' + esc( 'Host' ) + '</th><th>' + esc( 'Encryption' ) + '</th><th>' + esc( 'Status' ) + '</th><th><span class="screen-reader-text">' + esc( 'Actions' ) + '</span></th>' +
				'</tr></thead><tbody>' + rows + '</tbody></table></div>' +
			'</div>'
		);
	}

	function renderForm() {
		var d = state.draft;
		var providers = cfg.providers || {};
		// Visual provider grid (approved redesign — the picker was previously
		// a plain <select>, which hid the 9 real providers behind one click
		// to open instead of showing them all at a glance). data-provider
		// carries the key; bindEvents() applies the exact same host/port/
		// encryption preset logic a <select> change used to.
		var providerCards = Object.keys( providers ).map( function ( key ) {
			return '<button type="button" class="chargeforms-ed-provider-card' + ( key === d.provider ? ' is-active' : '' ) + '" data-provider="' + esc( key ) + '" aria-pressed="' + ( key === d.provider ? 'true' : 'false' ) + '"><span class="chargeforms-ed-provider-mark" aria-hidden="true">' + esc( String( providers[ key ].label || key ).charAt( 0 ).toUpperCase() ) + '</span><span class="chargeforms-ed-provider-name">' + esc( providers[ key ].label ) + '</span></button>';
		} ).join( '' );

		var domainWarning = '';
		if ( d.from_email && cfg.siteDomain ) {
			var emailDomain = d.from_email.split( '@' )[ 1 ] || '';
			if ( emailDomain && emailDomain.toLowerCase() !== String( cfg.siteDomain ).toLowerCase() ) {
				domainWarning = '<p class="chargeforms-ed-warning">' + esc( 'Your From address uses a different domain than this website (' + cfg.siteDomain + '). This can affect authentication and deliverability.' ) + '</p>';
			} else if ( emailDomain ) {
				domainWarning = '<p class="chargeforms-ed-note">' + esc( '✓ Sender domain matches site domain' ) + '</p>';
			}
		}

		var providerNote = providers[ d.provider ] ? '<p class="chargeforms-ed-hint">' + esc( providers[ d.provider ].auth_note ) + '</p>' : '';

		var passwordField = d.password_touched
			? '<input type="password" id="ced-password" value="' + esc( d.password ) + '" autocomplete="new-password">'
			: (
				d.password_configured
					// The masked state has no real input to label — the
					// label's `for` targets this button instead, so a
					// screen reader still lands somewhere meaningful
					// rather than on an orphaned reference.
					? '<div class="chargeforms-ed-password-masked"><span aria-hidden="true">••••••••••••••</span><span class="screen-reader-text">' + esc( 'Password is set.' ) + '</span><button type="button" id="ced-password" class="button-link" data-action="change-password">' + esc( 'Change Password' ) + '</button></div>'
					: '<input type="password" id="ced-password" value="" autocomplete="new-password">'
			);

		return (
			'<h2 class="chargeforms-ed-form-title">' + esc( 'new' === state.editing ? 'New SMTP Connection' : 'Edit SMTP Connection' ) + '</h2>' +
			'<p class="chargeforms-ed-form-error" role="alert" hidden></p>' +

			'<div class="chargeforms-ed-card">' +
				'<h3>' + esc( 'Sender Settings' ) + '</h3>' +
				'<div class="chargeforms-ed-row">' +
					'<div class="chargeforms-ed-field"><label for="ced-from-email">' + esc( 'From Email' ) + '</label><input type="email" id="ced-from-email" value="' + esc( d.from_email ) + '"></div>' +
					'<div class="chargeforms-ed-field"><label for="ced-from-name">' + esc( 'From Name' ) + '</label><input type="text" id="ced-from-name" value="' + esc( d.from_name ) + '"></div>' +
				'</div>' +
				domainWarning +
				'<div class="chargeforms-ed-field"><label class="chargeforms-ed-toggle-label" for="ced-force-from-email"><input type="checkbox" id="ced-force-from-email" ' + ( d.force_from_email ? 'checked' : '' ) + '> ' + esc( 'Force From Email' ) + '</label>' +
					'<p class="chargeforms-ed-hint">' + esc( 'Use this From Email for every email the site sends, even ones another plugin tries to send from a different address.' ) + '</p>' +
				'</div>' +
				'<div class="chargeforms-ed-field"><label class="chargeforms-ed-toggle-label" for="ced-force-from-name"><input type="checkbox" id="ced-force-from-name" ' + ( d.force_from_name ? 'checked' : '' ) + '> ' + esc( 'Force Sender Name' ) + '</label>' +
					'<p class="chargeforms-ed-hint">' + esc( 'Use this From Name for every email too, instead of letting each email choose its own.' ) + '</p>' +
				'</div>' +
				'<div class="chargeforms-ed-field"><label class="chargeforms-ed-toggle-label" for="ced-return-path"><input type="checkbox" id="ced-return-path" ' + ( d.return_path_match_from ? 'checked' : '' ) + '> ' + esc( 'Set the return-path to match the From Email' ) + '</label>' +
					'<p class="chargeforms-ed-hint">' + esc( 'Helps bounce handling and DMARC alignment — recommended for most senders.' ) + '</p>' +
				'</div>' +
				'<div class="chargeforms-ed-field"><label for="ced-reply-to">' + esc( 'Reply-To' ) + '</label><input type="email" id="ced-reply-to" value="' + esc( d.reply_to ) + '"></div>' +
			'</div>' +

			'<div class="chargeforms-ed-card">' +
				'<h3>' + esc( 'Connection' ) + '</h3>' +
				'<div class="chargeforms-ed-field"><label>' + esc( 'Provider' ) + '</label><div class="chargeforms-ed-provider-grid" role="group" aria-label="' + esc( 'Provider' ) + '">' + providerCards + '</div></div>' +
				providerNote +
				'<div class="chargeforms-ed-field"><label for="ced-name">' + esc( 'Connection Name' ) + '</label><input type="text" id="ced-name" value="' + esc( d.name ) + '"></div>' +
				'<div class="chargeforms-ed-row">' +
					'<div class="chargeforms-ed-field"><label for="ced-host">' + esc( 'SMTP Host' ) + '</label><input type="text" id="ced-host" value="' + esc( d.host ) + '"></div>' +
					'<div class="chargeforms-ed-field chargeforms-ed-field-narrow"><label for="ced-port">' + esc( 'Port' ) + '</label><input type="number" id="ced-port" value="' + esc( d.port ) + '" min="1" max="65535"></div>' +
				'</div>' +
				'<div class="chargeforms-ed-row">' +
					'<div class="chargeforms-ed-field"><label for="ced-encryption">' + esc( 'Encryption' ) + '</label><select id="ced-encryption">' +
						'<option value="none"' + ( 'none' === d.encryption ? ' selected' : '' ) + '>' + esc( 'None' ) + '</option>' +
						'<option value="tls"' + ( 'tls' === d.encryption ? ' selected' : '' ) + '>' + esc( 'TLS / STARTTLS' ) + '</option>' +
						'<option value="ssl"' + ( 'ssl' === d.encryption ? ' selected' : '' ) + '>' + esc( 'SSL' ) + '</option>' +
					'</select></div>' +
					'<div class="chargeforms-ed-field"><label for="ced-auth"><input type="checkbox" id="ced-auth" ' + ( d.auth_enabled ? 'checked' : '' ) + '> ' + esc( 'Authentication Enabled' ) + '</label></div>' +
				'</div>' +
				( d.auth_enabled ? (
					'<div class="chargeforms-ed-row">' +
						'<div class="chargeforms-ed-field"><label for="ced-username">' + esc( 'Username' ) + '</label><input type="text" id="ced-username" value="' + esc( d.username ) + '" autocomplete="off"></div>' +
						'<div class="chargeforms-ed-field"><label for="ced-password">' + esc( 'Password' ) + '</label>' + passwordField + '</div>' +
					'</div>'
				) : '' ) +
			'</div>' +

			'<div class="chargeforms-ed-card">' +
				'<div class="chargeforms-ed-form-actions">' +
					'<button type="button" class="button button-primary" data-action="save">' + esc( 'Save Connection Settings' ) + '</button>' +
					'<button type="button" class="button" data-action="cancel">' + esc( 'Cancel' ) + '</button>' +
				'</div>' +

				'<hr>' +
				'<h4>' + esc( 'Email Diagnostics' ) + '</h4>' +
				'<div class="chargeforms-ed-field"><label for="ced-test-recipient">' + esc( 'Send Test Email To' ) + '</label><input type="email" id="ced-test-recipient" value="' + esc( cfg.adminEmail || '' ) + '"></div>' +
				'<button type="button" class="button" data-action="test"' + ( state.testing ? ' disabled' : '' ) + '>' + esc( state.testing ? 'Testing…' : 'Send Test Email' ) + '</button>' +
				'<div aria-live="polite">' + renderTestResult() + '</div>' +
			'</div>'
		);
	}

	function renderTestResult() {
		if ( ! state.testResult ) {
			return '';
		}
		var r = state.testResult;
		if ( r.success ) {
			return (
				'<div class="chargeforms-ed-test-result is-success">' +
					'<strong>✓ SMTP connection successful</strong>' +
					'<p>' + esc( r.message ) + '</p>' +
					( r.duration_ms ? '<p class="chargeforms-ed-muted">' + esc( 'Response time: ' + r.duration_ms + ' ms' ) + '</p>' : '' ) +
				'</div>'
			);
		}
		return (
			'<div class="chargeforms-ed-test-result is-failed">' +
				'<strong>✕ SMTP test failed</strong>' +
				'<p>' + esc( r.message ) + '</p>' +
				( r.error_detail ? (
					'<details><summary>' + esc( 'Show Details' ) + '</summary>' +
						'<p><strong>' + esc( 'Error code:' ) + '</strong> ' + esc( r.error_category || 'unknown' ) + '</p>' +
						'<p><strong>' + esc( 'Detail:' ) + '</strong> ' + esc( r.error_detail ) + '</p>' +
					'</details>'
				) : '' ) +
			'</div>'
		);
	}

	/** Best-effort only — a log row's connection may since have been deleted, in which case there's no provider to show (never fabricated). */
	function providerForConnection( connectionId ) {
		var match = state.connections.filter( function ( c ) { return c.id === connectionId; } )[ 0 ];
		if ( ! match ) {
			return '';
		}
		return ( cfg.providers && cfg.providers[ match.provider ] ) ? cfg.providers[ match.provider ].label : match.provider;
	}

	function renderLogs() {
		if ( ! state.logs ) {
			return '<div class="chargeforms-ed-card"><h3>' + esc( 'Email Logs' ) + '</h3><p>' + esc( 'Loading…' ) + '</p></div>';
		}
		var rows = state.logs.items.map( function ( row ) {
			var isOpen = null !== state.expandedLogId && String( state.expandedLogId ) === String( row.id );
			var provider = providerForConnection( row.connection_id );
			var mainRow = (
				'<tr class="chargeforms-ed-log-row" data-log-toggle="' + esc( row.id ) + '" tabindex="0" role="button" aria-expanded="' + ( isOpen ? 'true' : 'false' ) + '">' +
					'<td><span class="chargeforms-ed-badge is-' + ( 'sent' === row.status ? 'success' : 'failed' ) + '">' + esc( 'sent' === row.status ? '✓ Sent' : '✕ Failed' ) + '</span></td>' +
					'<td>' + esc( row.recipient ) + '</td>' +
					'<td>' + esc( row.subject || '—' ) + '</td>' +
					'<td>' + esc( row.connection_name || '—' ) + '</td>' +
					'<td>' + esc( provider || '—' ) + '</td>' +
					'<td>' + esc( row.created_at ) + '</td>' +
				'</tr>'
			);
			if ( ! isOpen ) {
				return mainRow;
			}
			return mainRow + (
				'<tr class="chargeforms-ed-log-detail-row"><td colspan="6">' +
					'<div class="chargeforms-ed-log-detail">' +
						'<div><strong>' + esc( 'Recipient' ) + ':</strong> ' + esc( row.recipient ) + '</div>' +
						'<div><strong>' + esc( 'Subject' ) + ':</strong> ' + esc( row.subject || '—' ) + '</div>' +
						'<div><strong>' + esc( 'Connection' ) + ':</strong> ' + esc( row.connection_name || '—' ) + '</div>' +
						'<div><strong>' + esc( 'Provider' ) + ':</strong> ' + esc( provider || '—' ) + '</div>' +
						'<div><strong>' + esc( 'Timestamp' ) + ':</strong> ' + esc( row.created_at ) + '</div>' +
						'<div><strong>' + esc( 'Type' ) + ':</strong> ' + esc( row.email_type ) + '</div>' +
						'<div><strong>' + esc( 'Status' ) + ':</strong> ' + esc( 'sent' === row.status ? 'Sent' : 'Failed' ) + '</div>' +
						( row.error_category ? '<div><strong>' + esc( 'Failure category' ) + ':</strong> ' + esc( row.error_category ) + '</div>' : '' ) +
						( row.error_message ? '<div><strong>' + esc( 'Technical detail' ) + ':</strong> ' + esc( row.error_message ) + '</div>' : '' ) +
					'</div>' +
				'</td></tr>'
			);
		} ).join( '' );

		return (
			'<div class="chargeforms-ed-card">' +
				'<div class="chargeforms-ed-card-head"><h3>' + esc( 'Email Logs' ) + '</h3><span class="chargeforms-ed-muted">' + esc( 'Total ' + ( state.logs.total || 0 ) ) + '</span></div>' +
				'<div class="chargeforms-ed-log-filters" role="group" aria-label="' + esc( 'Filter email logs by status' ) + '">' +
					'<button type="button" class="button' + ( '' === state.logFilter.status ? ' button-primary' : '' ) + '" aria-pressed="' + ( '' === state.logFilter.status ? 'true' : 'false' ) + '" data-log-status="">' + esc( 'All' ) + '</button>' +
					'<button type="button" class="button' + ( 'sent' === state.logFilter.status ? ' button-primary' : '' ) + '" aria-pressed="' + ( 'sent' === state.logFilter.status ? 'true' : 'false' ) + '" data-log-status="sent">' + esc( 'Success' ) + '</button>' +
					'<button type="button" class="button' + ( 'failed' === state.logFilter.status ? ' button-primary' : '' ) + '" aria-pressed="' + ( 'failed' === state.logFilter.status ? 'true' : 'false' ) + '" data-log-status="failed">' + esc( 'Failed' ) + '</button>' +
					'<label class="screen-reader-text" for="ced-log-search">' + esc( 'Search email logs' ) + '</label>' +
					'<input type="search" id="ced-log-search" placeholder="' + esc( 'Search…' ) + '" value="' + esc( state.logFilter.search ) + '">' +
				'</div>' +
				( rows ? (
					'<div class="chargeforms-table-scroll"><table class="widefat striped"><thead><tr>' +
						'<th>' + esc( 'Status' ) + '</th><th>' + esc( 'Recipient' ) + '</th><th>' + esc( 'Subject' ) + '</th><th>' + esc( 'Connection' ) + '</th><th>' + esc( 'Provider' ) + '</th><th>' + esc( 'Date' ) + '</th>' +
					'</tr></thead><tbody>' + rows + '</tbody></table></div>'
				) : '<p class="chargeforms-ed-muted">' + esc( 'No email activity recorded yet.' ) + '</p>' ) +
			'</div>'
		);
	}

	// ---- events ----

	function bindEvents() {
		root.querySelectorAll( '[data-action]' ).forEach( function ( el ) {
			el.addEventListener( 'click', function ( e ) {
				handleAction( el.getAttribute( 'data-action' ), el.getAttribute( 'data-id' ) );
			} );
		} );

		root.querySelectorAll( '.chargeforms-ed-provider-card' ).forEach( function ( card ) {
			card.addEventListener( 'click', function () {
				var key    = card.getAttribute( 'data-provider' );
				var preset = ( cfg.providers || {} )[ key ];
				if ( preset ) {
					state.draft.provider = key;
					state.draft.host = preset.host || state.draft.host;
					state.draft.port = preset.port || state.draft.port;
					state.draft.encryption = preset.encryption || state.draft.encryption;
					if ( ! state.draft.name || Object.keys( cfg.providers ).some( function ( k ) { return cfg.providers[ k ].label === state.draft.name; } ) ) {
						state.draft.name = preset.label;
					}
				}
				render();
			} );
		} );

		bindFieldSync( 'ced-name', 'name' );
		bindFieldSync( 'ced-host', 'host' );
		bindFieldSync( 'ced-port', 'port' );
		bindFieldSync( 'ced-username', 'username' );
		bindFieldSync( 'ced-from-email', 'from_email', render );
		bindFieldSync( 'ced-from-name', 'from_name' );
		bindFieldSync( 'ced-reply-to', 'reply_to' );

		var encryptionSelect = document.getElementById( 'ced-encryption' );
		if ( encryptionSelect ) {
			encryptionSelect.addEventListener( 'change', function () { state.draft.encryption = encryptionSelect.value; } );
		}
		var authCheckbox = document.getElementById( 'ced-auth' );
		if ( authCheckbox ) {
			authCheckbox.addEventListener( 'change', function () { state.draft.auth_enabled = authCheckbox.checked; render(); } );
		}
		bindCheckboxSync( 'ced-force-from-email', 'force_from_email' );
		bindCheckboxSync( 'ced-force-from-name', 'force_from_name' );
		bindCheckboxSync( 'ced-return-path', 'return_path_match_from' );
		var passwordInput = document.getElementById( 'ced-password' );
		if ( passwordInput ) {
			passwordInput.addEventListener( 'input', function () {
				state.draft.password = passwordInput.value;
				state.draft.password_touched = true;
			} );
		}
		root.querySelectorAll( '[data-log-status]' ).forEach( function ( btn ) {
			btn.addEventListener( 'click', function () {
				state.logFilter.status = btn.getAttribute( 'data-log-status' );
				state.logs = null;
				render();
			} );
		} );

		var logSearch = document.getElementById( 'ced-log-search' );
		if ( logSearch ) {
			logSearch.addEventListener( 'change', function () {
				state.logFilter.search = logSearch.value;
				state.logs = null;
				render();
			} );
		}

		// Log rows are keyboard-operable (tabindex + role="button" in the
		// markup, Enter/Space here) — not just clickable, so a keyboard or
		// screen-reader user can open a row's detail too.
		root.querySelectorAll( '[data-log-toggle]' ).forEach( function ( row ) {
			var toggle = function () {
				var id = row.getAttribute( 'data-log-toggle' );
				state.expandedLogId = state.expandedLogId === id ? null : id;
				render();
			};
			row.addEventListener( 'click', toggle );
			row.addEventListener( 'keydown', function ( e ) {
				if ( 'Enter' === e.key || ' ' === e.key ) {
					e.preventDefault();
					toggle();
				}
			} );
		} );
	}

	function bindCheckboxSync( id, key ) {
		var el = document.getElementById( id );
		if ( ! el ) {
			return;
		}
		el.addEventListener( 'change', function () { state.draft[ key ] = el.checked; } );
	}

	function bindFieldSync( id, key, after ) {
		var el = document.getElementById( id );
		if ( ! el ) {
			return;
		}
		el.addEventListener( 'input', function () {
			state.draft[ key ] = el.value;
			if ( after ) { after(); }
		} );
	}

	function handleAction( action, id ) {
		switch ( action ) {
			case 'create':
				startCreate();
				break;
			case 'edit': {
				var conn = state.connections.filter( function ( c ) { return c.id === id; } )[ 0 ];
				if ( conn ) { startEdit( conn ); }
				break;
			}
			case 'cancel':
				cancelEdit();
				break;
			case 'save':
				saveDraft();
				break;
			case 'delete':
				deleteConnection( id );
				break;
			case 'set-default':
				setDefault( id );
				break;
			case 'change-password':
				state.draft.password_touched = true;
				state.draft.password = '';
				render();
				break;
			case 'test': {
				var recipientEl = document.getElementById( 'ced-test-recipient' );
				runTest( recipientEl ? recipientEl.value : cfg.adminEmail );
				break;
			}
			case 'retest': {
				var target = state.connections.filter( function ( c ) { return c.id === id; } )[ 0 ];
				if ( target ) { retestSaved( target ); }
				break;
			}
			default:
				break;
		}
	}

	// Mount right away when this screen was the section served on page
	// load (footer scripts run after the markup above them already
	// exists), and again whenever admin.js's no-reload nav swaps in a
	// fresh #chargeforms-email-delivery-root — i.e. when the user clicks
	// Email Delivery in the sidebar from another Global Settings section
	// without a full page reload. mount()'s own guard makes repeat calls
	// no-ops, so both paths are safe in any order.
	document.addEventListener( 'chargeforms:ajax-region-swapped', mount );

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', mount );
	} else {
		mount();
	}
} )();
