/**
 * Small shared vanilla-JS behaviors for ChargeForms's plain-PHP admin screens.
 * Deliberately not part of the React builder bundle — this runs on every
 * ChargeForms admin page, most of which have no JS bundle otherwise.
 */
( function () {
	// Action icons live inside the Entries table's horizontal scroll surface;
	// native titles remain readable even when a CSS tooltip would be clipped by
	// that surface. Keep data-tooltip for the rest of the admin UI.
	document.querySelectorAll( '.chargeforms-icon-action[data-tooltip]' ).forEach( function ( el ) {
		if ( ! el.getAttribute( 'title' ) ) {
			el.setAttribute( 'title', el.getAttribute( 'data-tooltip' ) );
		}
	} );

	// Destructive/confirm-worthy action confirmation — a shared modal (one
	// instance in the DOM per page, see
	// Page_Header::render_delete_confirm_modal()) rather than the browser's
	// own confirm()/prompt(), so it matches the rest of ChargeForms's UI
	// instead of looking like a bare OS dialog. Two trigger classes share
	// it: .chargeforms-confirm-delete on a plain <a href> (the default
	// "delete this" wording/button), and .chargeforms-confirm-action for
	// anything else — links or a <form>'s submit <button> — which must
	// supply its own data-confirm-message and, usually, data-confirm-yes-label.
	var overlay = document.getElementById( 'chargeforms-delete-confirm-overlay' );
	if ( overlay ) {
		var messageEl = document.getElementById( 'chargeforms-delete-confirm-message' );
		var yesBtn = document.getElementById( 'chargeforms-delete-confirm-yes' );
		var noBtn = document.getElementById( 'chargeforms-delete-confirm-no' );
		var closeBtn = document.getElementById( 'chargeforms-delete-confirm-close' );
		var defaultYesLabel = yesBtn.textContent;
		var pendingSubmitForm = null;

		var closeConfirmModal = function () {
			overlay.hidden = true;
			pendingSubmitForm = null;
			document.body.classList.remove( 'chargeforms-modal-open' );
		};

		document.addEventListener( 'click', function ( e ) {
			var trigger = e.target.closest( '.chargeforms-confirm-delete, .chargeforms-confirm-action' );
			if ( ! trigger ) return;

			e.preventDefault();

			var message = trigger.getAttribute( 'data-confirm-message' );
			if ( ! message ) {
				var title = trigger.getAttribute( 'data-confirm-title' ) || '';
				message = title
					? 'Are you sure you want to delete "' + title + '"? This cannot be undone.'
					: 'Are you sure you want to delete this? This cannot be undone.';
			}
			messageEl.textContent = message;
			yesBtn.textContent = trigger.getAttribute( 'data-confirm-yes-label' ) || defaultYesLabel;

			// A bulk-action bar's "Delete Selected" is a form submit button,
			// not a link — clicking Yes must submit that form instead of
			// navigating the Yes button's own href.
			if ( 'BUTTON' === trigger.tagName && trigger.form ) {
				pendingSubmitForm = trigger.form;
				yesBtn.removeAttribute( 'href' );
			} else {
				pendingSubmitForm = null;
				yesBtn.setAttribute( 'href', trigger.getAttribute( 'href' ) );
			}

			overlay.hidden = false;
			// Belt-and-suspenders alongside the overlay's max z-index — other
			// plugins' own admin notices (cache-purge toasts, update
			// confirmations) were visually intruding into this dialog even
			// at a very high z-index, so notices are hidden outright for as
			// long as the modal is open rather than relying on stacking
			// order alone.
			document.body.classList.add( 'chargeforms-modal-open' );
		} );

		yesBtn.addEventListener( 'click', function ( e ) {
			if ( ! pendingSubmitForm ) return; // link case: default <a href> navigation proceeds.
			e.preventDefault();
			var form = pendingSubmitForm;
			closeConfirmModal();
			// requestSubmit(), not submit() — the latter is a real DOM quirk:
			// it bypasses the form's own 'submit' event entirely, which is
			// exactly where the Entries bulk-actions form populates its
			// entry_ids[] hidden inputs from the checked rows (below). Using
			// submit() here would silently send a bulk delete with zero ids
			// attached every time it went through this confirm-modal path.
			if ( 'function' === typeof form.requestSubmit ) {
				form.requestSubmit();
			} else {
				form.submit();
			}
		} );

		noBtn.addEventListener( 'click', closeConfirmModal );
		closeBtn.addEventListener( 'click', closeConfirmModal );
		overlay.addEventListener( 'click', function ( e ) {
			if ( e.target === overlay ) { closeConfirmModal(); }
		} );
		document.addEventListener( 'keydown', function ( e ) {
			if ( 'Escape' === e.key && ! overlay.hidden ) { closeConfirmModal(); }
		} );
	}

	// Global Settings accordion toggle. Delegated on document (not bound
	// per-element) so it keeps working after an AJAX region swap replaces
	// the nav's markup wholesale — an inline <script> on the page can't
	// survive that (browsers don't execute scripts inserted via
	// innerHTML), a document-level listener doesn't care.
	document.addEventListener( 'click', function ( e ) {
		var btn = e.target.closest( '.chargeforms-settings-nav-heading' );
		if ( ! btn ) return;
		var group = btn.closest( '.chargeforms-settings-nav-group' );
		if ( group ) { group.classList.toggle( 'is-expanded' ); }
	} );

	// Tools > Export Forms "Select All" — toggles every checkbox in the
	// target checklist; re-clicking after all are checked unchecks them.
	document.addEventListener( 'click', function ( e ) {
		var btn = e.target.closest( '.chargeforms-export-select-all' );
		if ( ! btn ) return;
		var list = document.getElementById( btn.getAttribute( 'data-target' ) );
		if ( ! list ) return;
		var boxes = list.querySelectorAll( 'input[type="checkbox"]' );
		var allChecked = Array.prototype.every.call( boxes, function ( b ) { return b.checked; } );
		Array.prototype.forEach.call( boxes, function ( b ) { b.checked = ! allChecked; } );
	} );
} )();

/**
 * No-reload navigation for "inner tabs" — Global Settings sections,
 * Reports/Payments sub-tabs, Integrations category filters. Each of
 * those pages wraps its swappable content in #chargeforms-ajax-region;
 * clicking a same-page link (same ?page=, differing only by section/
 * tab/category/etc.) fetches the target URL, swaps that region's
 * innerHTML instead of a full page reload, and keeps the URL/back-button
 * in sync via pushState/popstate. Falls back to a normal navigation on
 * any fetch failure or if the target page doesn't have the region.
 */
( function () {
	function getRegion() {
		return document.getElementById( 'chargeforms-ajax-region' );
	}
	if ( ! getRegion() ) { return; }

	function currentPage() {
		return new URLSearchParams( window.location.search ).get( 'page' );
	}

	function setLoading( isLoading ) {
		var region = getRegion();
		if ( region ) { region.classList.toggle( 'is-loading', isLoading ); }
	}

	function swapFrom( html, url ) {
		var region = getRegion();
		var doc = new DOMParser().parseFromString( html, 'text/html' );
		var newRegion = doc.getElementById( 'chargeforms-ajax-region' );
		if ( ! region || ! newRegion ) {
			window.location.href = url;
			return;
		}
		region.innerHTML = newRegion.innerHTML;
		var newTitle = doc.querySelector( 'title' );
		if ( newTitle ) { document.title = newTitle.textContent; }
		setLoading( false );
		window.scrollTo( 0, 0 );

		// Section-specific code has to be able to (re)mount after this
		// swap: browsers never execute <script> tags injected via
		// innerHTML, and the region HTML that was just fetched only
		// contains each section's server-rendered markup — not the
		// external script that animates it. Global Settings > Email
		// Delivery (the REST-driven SMTP screen) listens for this event
		// and mounts against the fresh #chargeforms-email-delivery-root;
		// any future per-section script should do the same instead of
		// expecting to have run at page load.
		document.dispatchEvent( new CustomEvent( 'chargeforms:ajax-region-swapped', { detail: { url: url } } ) );
	}

	function loadUrl( url, push ) {
		setLoading( true );
		fetch( url, { credentials: 'same-origin' } )
			.then( function ( r ) {
				if ( ! r.ok ) { throw new Error( 'chargeforms ajax nav failed: ' + r.status ); }
				return r.text();
			} )
			.then( function ( html ) {
				swapFrom( html, url );
				if ( push ) { history.pushState( { chargeformsAjax: true }, '', url ); }
			} )
			.catch( function () {
				window.location.href = url;
			} );
	}

	document.addEventListener( 'click', function ( e ) {
		var region = getRegion();
		var link = e.target.closest( 'a' );
		if ( ! link || ! region || ! region.contains( link ) ) { return; }

		var href = link.getAttribute( 'href' );
		if ( ! href || '_blank' === link.target ) { return; }

		var url;
		try {
			url = new URL( href, window.location.href );
		} catch ( err ) {
			return;
		}

		if ( url.origin !== window.location.origin ) { return; }
		if ( url.pathname !== window.location.pathname ) { return; }
		if ( url.searchParams.get( 'page' ) !== currentPage() ) { return; }

		e.preventDefault();
		loadUrl( url.href, true );
	} );

	window.addEventListener( 'popstate', function () {
		loadUrl( window.location.href, false );
	} );
} )();

/**
 * Global "search anything" command palette — Ctrl+K / Cmd+K from any
 * ChargeForms admin screen, or the topbar search button. Index is a static
 * list of every known destination plus real form titles fetched once from
 * the REST API (cached for the page's lifetime — forms don't change while
 * this panel is open).
 */
( function () {
	var cfg = window.ChargeFormsGlobalConfig;
	if ( ! cfg ) { return; }

	var overlay = document.getElementById( 'chargeforms-search-overlay' );
	var trigger = document.getElementById( 'chargeforms-search-trigger' );
	var input = document.getElementById( 'chargeforms-search-input' );
	var resultsEl = document.getElementById( 'chargeforms-search-results' );
	if ( ! overlay || ! input || ! resultsEl ) { return; }

	var STATIC_INDEX = [
		{ label: 'Forms', category: '', url: cfg.adminUrl + 'admin.php?page=chargeforms' },
		{ label: 'New Form', category: 'Forms ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-new' },
		{ label: 'Entries', category: '', url: cfg.adminUrl + 'admin.php?page=chargeforms-entries' },
		{ label: 'Reports', category: '', url: cfg.adminUrl + 'admin.php?page=chargeforms-reports' },
		{ label: 'Payments', category: '', url: cfg.adminUrl + 'admin.php?page=chargeforms-payments' },
		{ label: 'Tools', category: '', url: cfg.adminUrl + 'admin.php?page=chargeforms-tools' },
		{ label: 'Modules', category: 'Integrations ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-integrations' },
		{ label: 'Support', category: '', url: cfg.adminUrl + 'admin.php?page=chargeforms-support' },
		{ label: 'Layout', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=layout' },
		{ label: 'Email Summaries', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=email-summaries' },
		{ label: 'Integration Failure', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=integration-failure' },
		{ label: 'Validation Messages', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=validation-messages' },
		{ label: 'Default Style Template', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=style-template' },
		{ label: 'Miscellaneous', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=miscellaneous' },
		{ label: 'Payment Settings', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=payment-settings' },
		{ label: 'Payment Methods', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=payment-methods' },
		{ label: 'reCAPTCHA', category: 'Global Settings -> Security ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=recaptcha' },
		{ label: 'hCaptcha', category: 'Global Settings -> Security ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=hcaptcha' },
		{ label: 'Turnstile', category: 'Global Settings -> Security ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=turnstile' },
		{ label: 'CleanTalk', category: 'Global Settings -> Security ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=cleantalk' },
		{ label: 'Permissions', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=permissions' },
		{ label: 'Double Opt-in', category: 'Global Settings ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-settings&section=double-optin' },
		{ label: 'Export Forms', category: 'Tools ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-tools&section=export-forms' },
		{ label: 'Import Forms', category: 'Tools ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-tools&section=import-forms' },
		{ label: 'Import Entries', category: 'Tools ->', url: cfg.adminUrl + 'admin.php?page=chargeforms-tools&section=import-entries' }
	];

	var formsIndex = null; // populated lazily on first open
	var items = [];
	var activeIndex = -1;

	function fetchFormsOnce() {
		if ( formsIndex !== null ) { return Promise.resolve( formsIndex ); }
		return fetch( cfg.restUrl + '/forms', { headers: { 'X-WP-Nonce': cfg.nonce } } )
			.then( function ( r ) { return r.ok ? r.json() : []; } )
			.then( function ( forms ) {
				formsIndex = ( forms || [] ).map( function ( f ) {
					return {
						label: f.title,
						category: 'Forms ->',
						url: cfg.adminUrl + 'admin.php?page=chargeforms-builder&form_id=' + f.id
					};
				} );
				return formsIndex;
			} )
			.catch( function () { formsIndex = []; return formsIndex; } );
	}

	function render( list ) {
		items = list;
		activeIndex = list.length ? 0 : -1;
		if ( ! list.length ) {
			resultsEl.innerHTML = '<div class="chargeforms-search-empty">No matches.</div>';
			return;
		}
		resultsEl.innerHTML = list.map( function ( item, i ) {
			var cat = item.category ? '<span class="chargeforms-search-cat">' + escapeHtml( item.category ) + '</span> ' : '';
			return '<button type="button" class="chargeforms-search-row' + ( 0 === i ? ' is-active' : '' ) + '" data-index="' + i + '">' + cat + escapeHtml( item.label ) + '</button>';
		} ).join( '' );
	}

	function escapeHtml( s ) {
		var d = document.createElement( 'div' );
		d.textContent = s;
		return d.innerHTML;
	}

	function filterAndRender() {
		var q = input.value.trim().toLowerCase();
		var pool = STATIC_INDEX.concat( formsIndex || [] );
		var list = ! q ? pool : pool.filter( function ( item ) {
			return item.label.toLowerCase().indexOf( q ) !== -1 || item.category.toLowerCase().indexOf( q ) !== -1;
		} );
		render( list );
	}

	function setActive( index ) {
		var rows = resultsEl.querySelectorAll( '.chargeforms-search-row' );
		rows.forEach( function ( row ) { row.classList.remove( 'is-active' ); } );
		if ( rows[ index ] ) {
			rows[ index ].classList.add( 'is-active' );
			rows[ index ].scrollIntoView( { block: 'nearest' } );
		}
		activeIndex = index;
	}

	function navigate( index ) {
		if ( items[ index ] ) {
			window.location.href = items[ index ].url;
		}
	}

	function openModal() {
		overlay.hidden = false;
		document.body.style.overflow = 'hidden';
		document.body.classList.add( 'chargeforms-modal-open' );
		input.value = '';
		fetchFormsOnce().then( filterAndRender );
		setTimeout( function () { input.focus(); }, 10 );
	}

	function closeModal() {
		overlay.hidden = true;
		document.body.style.overflow = '';
		document.body.classList.remove( 'chargeforms-modal-open' );
	}

	if ( trigger ) {
		trigger.addEventListener( 'click', openModal );
	}

	document.addEventListener( 'keydown', function ( e ) {
		var isMeta = e.ctrlKey || e.metaKey;
		if ( isMeta && 'k' === e.key.toLowerCase() ) {
			e.preventDefault();
			overlay.hidden ? openModal() : closeModal();
			return;
		}
		if ( overlay.hidden ) { return; }

		if ( 'Escape' === e.key ) {
			closeModal();
		} else if ( 'ArrowDown' === e.key ) {
			e.preventDefault();
			setActive( Math.min( activeIndex + 1, items.length - 1 ) );
		} else if ( 'ArrowUp' === e.key ) {
			e.preventDefault();
			setActive( Math.max( activeIndex - 1, 0 ) );
		} else if ( 'Enter' === e.key ) {
			e.preventDefault();
			navigate( activeIndex );
		}
	} );

	input.addEventListener( 'input', filterAndRender );

	resultsEl.addEventListener( 'click', function ( e ) {
		var row = e.target.closest( '.chargeforms-search-row' );
		if ( row ) { navigate( parseInt( row.getAttribute( 'data-index' ), 10 ) ); }
	} );
	resultsEl.addEventListener( 'mouseover', function ( e ) {
		var row = e.target.closest( '.chargeforms-search-row' );
		if ( row ) { setActive( parseInt( row.getAttribute( 'data-index' ), 10 ) ); }
	} );

	overlay.addEventListener( 'click', function ( e ) {
		if ( ! e.target.closest( '.chargeforms-search-modal' ) ) { closeModal(); }
	} );

	var closeBtn = document.getElementById( 'chargeforms-search-close' );
	if ( closeBtn ) {
		closeBtn.addEventListener( 'click', closeModal );
	}
} )();

/**
 * Per-form Entries screen: Advanced Filter builder (AND within a group,
 * OR between groups) and the column-visibility/pin picker. Gated on
 * window.ChargeFormsEntriesFilterConfig, which class-entries-page.php only
 * localizes on the per-form Entries screen.
 */
( function () {
	var cfg = window.ChargeFormsEntriesFilterConfig;
	if ( ! cfg ) { return; }

	var groupsEl = document.getElementById( 'chargeforms-adv-filter-groups' );
	var panel = document.getElementById( 'chargeforms-adv-filter' );
	var toggleBtn = document.getElementById( 'chargeforms-adv-filter-toggle' );
	var hiddenInput = document.getElementById( 'chargeforms-filter-groups-input' );
	var form = document.getElementById( 'chargeforms-adv-filter-form' );
	if ( ! groupsEl || ! panel || ! toggleBtn || ! hiddenInput || ! form ) { return; }

	function allFields() {
		return [].concat( cfg.fields.inputs || [], cfg.fields.attrs || [], cfg.fields.user || [] );
	}
	function fieldById( id ) {
		var match = null;
		allFields().forEach( function ( f ) { if ( f.id === id ) { match = f; } } );
		return match;
	}

	function buildFieldSelect( selected ) {
		var select = document.createElement( 'select' );
		select.className = 'chargeforms-adv-filter-field';

		function addGroup( label, items ) {
			if ( ! items || ! items.length ) { return; }
			var optgroup = document.createElement( 'optgroup' );
			optgroup.label = label;
			items.forEach( function ( f ) {
				var opt = document.createElement( 'option' );
				opt.value = f.id;
				opt.textContent = f.label;
				if ( f.id === selected ) { opt.selected = true; }
				optgroup.appendChild( opt );
			} );
			select.appendChild( optgroup );
		}

		addGroup( 'Inputs', cfg.fields.inputs );
		addGroup( 'Entry Attributes', cfg.fields.attrs );
		addGroup( 'User', cfg.fields.user );
		return select;
	}

	function buildOperatorSelect( selected ) {
		var select = document.createElement( 'select' );
		select.className = 'chargeforms-adv-filter-operator';
		cfg.operators.forEach( function ( op ) {
			var opt = document.createElement( 'option' );
			opt.value = op.value;
			opt.textContent = op.label;
			if ( op.value === selected ) { opt.selected = true; }
			select.appendChild( opt );
		} );
		return select;
	}

	function buildValueInput( fieldId, operator, value ) {
		var noValueOps = [ 'is_empty', 'is_not_empty' ];
		if ( noValueOps.indexOf( operator ) !== -1 ) {
			var span = document.createElement( 'span' );
			return span;
		}

		var field = fieldById( fieldId );
		if ( field && field.choices && field.choices.length ) {
			var select = document.createElement( 'select' );
			select.className = 'chargeforms-adv-filter-value';
			var placeholder = document.createElement( 'option' );
			placeholder.value = '';
			placeholder.textContent = 'Select Option';
			select.appendChild( placeholder );
			field.choices.forEach( function ( choice ) {
				// A choice is either a plain string (used as both the value
				// and its own label — status/select-field options, where the
				// stored value already reads fine on screen) or a
				// {value, label} object for fields whose stored value is not
				// human-readable on its own (e.g. starred: '1'/'0').
				var choiceValue = ( choice && 'object' === typeof choice ) ? choice.value : choice;
				var choiceLabel = ( choice && 'object' === typeof choice ) ? choice.label : choice;
				var opt = document.createElement( 'option' );
				opt.value = choiceValue;
				opt.textContent = choiceLabel;
				if ( choiceValue === value ) { opt.selected = true; }
				select.appendChild( opt );
			} );
			return select;
		}

		var input = document.createElement( 'input' );
		input.type = 'text';
		input.className = 'chargeforms-adv-filter-value';
		input.placeholder = 'Condition Value';
		input.value = value || '';
		return input;
	}

	function buildRow( cond ) {
		cond = cond || {};
		var row = document.createElement( 'div' );
		row.className = 'chargeforms-adv-filter-row';

		var fieldSelect = buildFieldSelect( cond.field );
		var opSelect = buildOperatorSelect( cond.operator );
		var valueWrap = document.createElement( 'div' );
		valueWrap.className = 'chargeforms-adv-filter-value-wrap';
		valueWrap.appendChild( buildValueInput( fieldSelect.value, opSelect.value, cond.value ) );

		var removeBtn = document.createElement( 'button' );
		removeBtn.type = 'button';
		removeBtn.className = 'chargeforms-adv-filter-row-remove';
		removeBtn.title = 'Remove condition';
		removeBtn.innerHTML = '<span class="dashicons dashicons-trash"></span>';
		removeBtn.addEventListener( 'click', function () {
			var group = row.closest( '.chargeforms-adv-filter-group' );
			row.remove();
			if ( group && ! group.querySelector( '.chargeforms-adv-filter-row' ) ) { group.remove(); }
		} );

		function refreshValue() {
			valueWrap.innerHTML = '';
			valueWrap.appendChild( buildValueInput( fieldSelect.value, opSelect.value, '' ) );
		}
		fieldSelect.addEventListener( 'change', refreshValue );
		opSelect.addEventListener( 'change', refreshValue );

		row.appendChild( fieldSelect );
		row.appendChild( opSelect );
		row.appendChild( valueWrap );
		row.appendChild( removeBtn );
		return row;
	}

	function buildGroup( conditions ) {
		var group = document.createElement( 'div' );
		group.className = 'chargeforms-adv-filter-group';

		( conditions && conditions.length ? conditions : [ {} ] ).forEach( function ( cond ) {
			group.appendChild( buildRow( cond ) );
		} );

		var footer = document.createElement( 'div' );
		footer.className = 'chargeforms-adv-filter-group-footer';
		var addRowBtn = document.createElement( 'button' );
		addRowBtn.type = 'button';
		addRowBtn.className = 'button button-small';
		addRowBtn.innerHTML = '<span class="dashicons dashicons-plus"></span> Add';
		addRowBtn.addEventListener( 'click', function () {
			group.insertBefore( buildRow( {} ), footer );
		} );
		footer.appendChild( addRowBtn );
		group.appendChild( footer );

		return group;
	}

	function appendGroup( conditions ) {
		if ( groupsEl.children.length ) {
			var orLabel = document.createElement( 'div' );
			orLabel.className = 'chargeforms-adv-filter-group-or';
			orLabel.textContent = 'OR';
			groupsEl.appendChild( orLabel );
		}
		groupsEl.appendChild( buildGroup( conditions ) );
	}

	function renderActionsBar() {
		var actions = document.createElement( 'div' );
		actions.className = 'chargeforms-adv-filter-actions';

		var addGroupBtn = document.createElement( 'button' );
		addGroupBtn.type = 'button';
		addGroupBtn.className = 'button';
		addGroupBtn.innerHTML = '<span class="dashicons dashicons-plus-alt2"></span> Add OR Group';
		addGroupBtn.addEventListener( 'click', function () { appendGroup( [ {} ] ); } );

		var dupGroupBtn = document.createElement( 'button' );
		dupGroupBtn.type = 'button';
		dupGroupBtn.className = 'button';
		dupGroupBtn.innerHTML = '<span class="dashicons dashicons-admin-page"></span> Duplicate Group';
		dupGroupBtn.addEventListener( 'click', function () {
			var lastGroup = groupsEl.querySelector( '.chargeforms-adv-filter-group:last-of-type' );
			if ( ! lastGroup ) { return; }
			appendGroup( serializeGroup( lastGroup ) );
		} );

		actions.appendChild( addGroupBtn );
		actions.appendChild( dupGroupBtn );
		panel.querySelector( '.chargeforms-adv-filter-notice' ).insertAdjacentElement( 'afterend', actions );
	}

	function serializeGroup( group ) {
		var rows = group.querySelectorAll( '.chargeforms-adv-filter-row' );
		var conditions = [];
		rows.forEach( function ( row ) {
			var field = row.querySelector( '.chargeforms-adv-filter-field' ).value;
			var operator = row.querySelector( '.chargeforms-adv-filter-operator' ).value;
			var valueEl = row.querySelector( '.chargeforms-adv-filter-value' );
			conditions.push( { field: field, operator: operator, value: valueEl ? valueEl.value : '' } );
		} );
		return conditions;
	}

	function serializeAllGroups() {
		var groups = [];
		groupsEl.querySelectorAll( '.chargeforms-adv-filter-group' ).forEach( function ( group ) {
			var conditions = serializeGroup( group ).filter( function ( c ) { return c.field && c.operator; } );
			if ( conditions.length ) { groups.push( { conditions: conditions } ); }
		} );
		return groups;
	}

	// Initial render: pre-fill from whatever groups were already applied
	// via the URL (so reloading a filtered view doesn't reset the builder).
	if ( cfg.groups && cfg.groups.length ) {
		cfg.groups.forEach( function ( g ) { appendGroup( g.conditions || [] ); } );
	} else {
		appendGroup( [ {} ] );
	}
	renderActionsBar();

	toggleBtn.addEventListener( 'click', function () {
		var isHidden = panel.hasAttribute( 'hidden' );
		if ( isHidden ) { panel.removeAttribute( 'hidden' ); } else { panel.setAttribute( 'hidden', '' ); }
		toggleBtn.setAttribute( 'aria-expanded', isHidden ? 'true' : 'false' );
	} );

	form.addEventListener( 'submit', function () {
		hiddenInput.value = JSON.stringify( serializeAllGroups() );
	} );

	// Column visibility + pin — persisted per-form in localStorage so it
	// survives navigating away and back, not just this page load.
	var table = document.getElementById( 'chargeforms-entries-table' );
	var columnsToggle = document.getElementById( 'chargeforms-columns-toggle' );
	var columnsPanel = document.getElementById( 'chargeforms-columns-panel' );
	var pinCheckbox = document.getElementById( 'chargeforms-pin-id-column' );

	function readStoredColumns() {
		try {
			var raw = window.localStorage.getItem( cfg.storageKey );
			return raw ? JSON.parse( raw ) : {};
		} catch ( e ) {
			return {};
		}
	}
	function storeColumns( state ) {
		try { window.localStorage.setItem( cfg.storageKey, JSON.stringify( state ) ); } catch ( e ) {}
	}
	function applyColumnVisibility() {
		var state = readStoredColumns();
		document.querySelectorAll( '.chargeforms-column-toggle' ).forEach( function ( box ) {
			var key = box.getAttribute( 'data-column' );
			var visible = state[ key ] !== false;
			box.checked = visible;
			if ( table ) {
				table.querySelectorAll( '[data-column="' + key + '"]' ).forEach( function ( cell ) {
					cell.style.display = visible ? '' : 'none';
				} );
			}
		} );
		if ( pinCheckbox && table ) {
			pinCheckbox.checked = !! state.__pinId;
			table.classList.toggle( 'chargeforms-pin-id-col', !! state.__pinId );
		}
	}

	if ( columnsToggle && columnsPanel ) {
		columnsToggle.addEventListener( 'click', function () {
			columnsPanel.hidden = ! columnsPanel.hidden;
		} );
		document.addEventListener( 'click', function ( e ) {
			if ( ! columnsPanel.hidden && ! e.target.closest( '.chargeforms-columns-picker' ) ) {
				columnsPanel.hidden = true;
			}
		} );
	}
	document.querySelectorAll( '.chargeforms-column-toggle' ).forEach( function ( box ) {
		box.addEventListener( 'change', function () {
			var state = readStoredColumns();
			state[ box.getAttribute( 'data-column' ) ] = box.checked;
			storeColumns( state );
			applyColumnVisibility();
		} );
	} );
	if ( pinCheckbox ) {
		pinCheckbox.addEventListener( 'change', function () {
			var state = readStoredColumns();
			state.__pinId = pinCheckbox.checked;
			storeColumns( state );
			applyColumnVisibility();
		} );
	}
	applyColumnVisibility();

	// Form-switcher and kebab dropdowns — simple open/close toggles, same
	// click-outside-to-close pattern as the columns picker above.
	[ '.chargeforms-form-switcher', '.chargeforms-kebab-menu' ].forEach( function ( wrapperSelector ) {
		var wrapper = document.querySelector( wrapperSelector );
		if ( ! wrapper ) { return; }
		var toggle = wrapper.querySelector( 'button' );
		var menu = wrapper.querySelector( '[hidden], .chargeforms-form-switcher-menu, .chargeforms-kebab-panel' );
		if ( ! toggle || ! menu ) { return; }
		toggle.addEventListener( 'click', function () { menu.hidden = ! menu.hidden; } );
		document.addEventListener( 'click', function ( e ) {
			if ( ! menu.hidden && ! e.target.closest( wrapperSelector ) ) { menu.hidden = true; }
		} );
	} );

	// Quick Date Filter dropdown — same show/hide pattern the Entries
	// overview screen already uses for its own date-preset panel.
	var dateToggle = document.getElementById( 'chargeforms-entries-date-toggle' );
	var datePanel = document.getElementById( 'chargeforms-entries-date-panel' );
	if ( dateToggle && datePanel ) {
		dateToggle.addEventListener( 'click', function () {
			datePanel.style.display = 'none' === datePanel.style.display ? '' : 'none';
		} );
	}

	// Compact View — a density toggle, persisted per-form like the column
	// visibility state is.
	var compactToggle = document.getElementById( 'chargeforms-compact-view' );
	if ( compactToggle && table ) {
		var compactState = readStoredColumns();
		compactToggle.checked = !! compactState.__compact;
		table.classList.toggle( 'is-compact', !! compactState.__compact );
		compactToggle.addEventListener( 'change', function () {
			var state = readStoredColumns();
			state.__compact = compactToggle.checked;
			storeColumns( state );
			table.classList.toggle( 'is-compact', compactToggle.checked );
		} );
	}

	// Client-side sort for the dynamic form-field columns — these live
	// inside the response JSON blob, so a real cross-page SQL sort isn't
	// portable (see Entry::advanced_query()'s own comment on this); a
	// column click instead re-orders the current page's visible rows,
	// which is instant and correct for what's actually on screen.
	document.querySelectorAll( '.chargeforms-entries-sort-th' ).forEach( function ( th ) {
		var dir = 1;
		th.style.cursor = 'pointer';
		th.addEventListener( 'click', function () {
			var colKey = th.getAttribute( 'data-column' );
			var sortType = th.getAttribute( 'data-sort-type' );
			var tbody = table.querySelector( 'tbody' );
			var rows = Array.prototype.slice.call( tbody.querySelectorAll( 'tr' ) );

			rows.sort( function ( a, b ) {
				var aCell = a.querySelector( '[data-column="' + colKey + '"]' );
				var bCell = b.querySelector( '[data-column="' + colKey + '"]' );
				var aVal = aCell ? aCell.textContent.trim() : '';
				var bVal = bCell ? bCell.textContent.trim() : '';
				if ( 'number' === sortType ) {
					return ( parseFloat( aVal ) || 0 ) - ( parseFloat( bVal ) || 0 );
				}
				return aVal.localeCompare( bVal );
			} );
			if ( dir < 0 ) { rows.reverse(); }
			dir = -dir;

			rows.forEach( function ( row ) { tbody.appendChild( row ); } );
			document.querySelectorAll( '.chargeforms-sort-icon' ).forEach( function ( icon ) {
				icon.className = 'dashicons dashicons-sort chargeforms-sort-icon';
			} );
			var icon = th.querySelector( '.chargeforms-sort-icon' );
			if ( icon ) { icon.className = 'dashicons dashicons-' + ( dir < 0 ? 'arrow-down-alt2' : 'arrow-up-alt2' ) + ' chargeforms-sort-icon'; }
		} );
	} );
} )();

// Select-all checkbox for the row-level checkboxes, plus the bulk-action bar
// that appears once at least one row is checked. Both the per-form Entries
// screen and the all-forms Entries overview render this exact markup
// (checkbox column, #chargeforms-bulk-actions-form) — this used to live
// inside the Advanced-Filter IIFE above, which only runs when
// window.ChargeFormsEntriesFilterConfig is localized, which class-entries-
// page.php only does for the per-form screen. That meant every checkbox on
// the overview screen was rendered but never wired to anything (found live:
// clicking one did nothing, no bulk bar ever appeared). Standalone and
// unconditional here so it works on both screens — and any future one that
// reuses the same markup — the same way regardless of which JS bundle a
// page also happens to load.
( function () {
	var selectAll   = document.getElementById( 'chargeforms-select-all-rows' );
	var bulkForm    = document.getElementById( 'chargeforms-bulk-actions-form' );
	var bulkCount   = document.getElementById( 'chargeforms-bulk-bar-count' );
	var rowCheckSel = '.chargeforms-row-check';

	function updateBulkBar() {
		if ( ! bulkForm ) { return; }
		var checked = document.querySelectorAll( rowCheckSel + ':checked' );
		bulkForm.hidden = checked.length === 0;
		if ( bulkCount ) {
			bulkCount.textContent = checked.length + ' ' + ( checked.length === 1 ? bulkCount.getAttribute( 'data-label-singular' ) : bulkCount.getAttribute( 'data-label-plural' ) );
		}
	}

	if ( selectAll ) {
		selectAll.addEventListener( 'change', function () {
			document.querySelectorAll( rowCheckSel ).forEach( function ( box ) { box.checked = selectAll.checked; } );
			updateBulkBar();
		} );
	}
	document.querySelectorAll( rowCheckSel ).forEach( function ( box ) {
		box.addEventListener( 'change', updateBulkBar );
	} );
	if ( bulkForm ) {
		bulkForm.addEventListener( 'submit', function ( e ) {
			var select = document.getElementById( 'chargeforms-bulk-action-select' );
			if ( select && '' === select.value ) {
				e.preventDefault(); // Nothing chosen — matches the reference product's own no-op-until-an-action-is-picked behavior.
				return;
			}
			bulkForm.querySelectorAll( 'input[name="entry_ids[]"]' ).forEach( function ( input ) { input.remove(); } );
			document.querySelectorAll( rowCheckSel + ':checked' ).forEach( function ( box ) {
				var input = document.createElement( 'input' );
				input.type  = 'hidden';
				input.name  = 'entry_ids[]';
				input.value = box.value;
				bulkForm.appendChild( input );
			} );
		} );

		// Only "Delete Permanently" needs the shared confirm modal — the
		// other bulk actions (mark read/unread, favorite/unfavorite) are
		// non-destructive and reversible with another click, matching
		// the reference product's own bulk-actions bar (which doesn't confirm those
		// either). Toggling the trigger class/attrs on change, rather than
		// hardcoding two separate buttons, keeps this one Apply button
		// wired into the existing delegated confirm-modal click handler
		// above with no new modal-opening code path.
		var bulkActionSelect = document.getElementById( 'chargeforms-bulk-action-select' );
		var bulkApplyBtn     = document.getElementById( 'chargeforms-bulk-apply-btn' );
		if ( bulkActionSelect && bulkApplyBtn ) {
			var syncBulkApplyConfirm = function () {
				bulkApplyBtn.classList.toggle( 'chargeforms-confirm-action', 'delete' === bulkActionSelect.value );
			};
			bulkActionSelect.addEventListener( 'change', syncBulkApplyConfirm );
			syncBulkApplyConfirm();
		}
	}
	updateBulkBar();
} )();

// Generic "Export" dropdown toggle (per-form Entries screen) — delegated
// since the trigger only exists on that one screen.
( function () {
	document.addEventListener( 'click', function ( e ) {
		var toggle = e.target.closest( '.chargeforms-export-dropdown-toggle' );
		var openMenu = document.querySelector( '.chargeforms-export-dropdown-menu:not([hidden])' );

		if ( toggle ) {
			var menu = toggle.parentElement.querySelector( '.chargeforms-export-dropdown-menu' );
			if ( menu ) { menu.hidden = ! menu.hidden; }
			return;
		}
		if ( openMenu && ! e.target.closest( '.chargeforms-export-dropdown' ) ) {
			openMenu.hidden = true;
		}
	} );
} )();

// "Test Connection" / "Send Test Message" button on Global Settings >
// Integrations — shared by every credential-based card (Mailchimp, Slack,
// HubSpot, Google Sheets). Delegated, since these cards only exist on that
// one screen. Each card's field(s) carry a `.chargeforms-integration-field`
// class with `data-field` naming the POST param the server-side dispatcher
// (Integrations_Page::ajax_test_connection()) expects for that integration.
( function () {
	document.addEventListener( 'click', function ( e ) {
		var btn = e.target.closest( '.chargeforms-integration-test' );
		if ( ! btn || btn.disabled ) return;

		var form   = btn.closest( 'form' );
		var result = form ? form.querySelector( '.chargeforms-integration-test-result' ) : null;
		if ( ! form || ! result ) return;

		// Disable for the duration of the request — without this, a fast
		// double-click fires two overlapping test requests against the same
		// external API, and the result text flickers between whichever
		// response lands last.
		var originalLabel = btn.textContent;
		btn.disabled = true;
		btn.textContent = 'Testing…';
		result.textContent = '';
		result.className = 'chargeforms-integration-test-result';

		var body = new FormData();
		body.append( 'action', 'chargeforms_test_integration' );
		body.append( 'integration', btn.getAttribute( 'data-integration' ) );
		body.append( 'nonce', btn.getAttribute( 'data-nonce' ) );
		form.querySelectorAll( '.chargeforms-integration-field' ).forEach( function ( field ) {
			body.append( field.getAttribute( 'data-field' ), field.value );
		} );

		fetch( ajaxurl, { method: 'POST', credentials: 'same-origin', body: body } )
			.then( function ( r ) { return r.json(); } )
			.then( function ( res ) {
				result.textContent = ( res.data && res.data.message ) || ( res.success ? 'Connected.' : 'Failed.' );
				result.className = 'chargeforms-integration-test-result ' + ( res.success ? 'is-success' : 'is-error' );
			} )
			.catch( function () {
				result.textContent = 'Something went wrong.';
				result.className = 'chargeforms-integration-test-result is-error';
			} )
			.finally( function () {
				btn.disabled = false;
				btn.textContent = originalLabel;
			} );
	} );
} )();

// Mailchimp: per-form Settings screen — populates the Audience/List
// dropdown live from the site's connected Mailchimp account, rather than
// making the site owner paste a raw list ID by hand.
( function () {
	var select = document.getElementById( 'chargeforms-mailchimp-list-select' );
	if ( ! select ) return;

	var statusEl = document.getElementById( 'chargeforms-mailchimp-list-status' );
	var currentId = select.getAttribute( 'data-current-id' ) || '';
	var nonce = select.getAttribute( 'data-nonce' );

	var body = new FormData();
	body.append( 'action', 'chargeforms_mailchimp_lists' );
	body.append( 'nonce', nonce );

	fetch( ajaxurl, { method: 'POST', credentials: 'same-origin', body: body } )
		.then( function ( r ) { return r.json(); } )
		.then( function ( res ) {
			if ( ! res.success ) {
				if ( statusEl ) { statusEl.textContent = ( res.data && res.data.message ) || 'Could not load audiences.'; }
				return;
			}
			var lists = ( res.data && res.data.items ) || [];
			select.innerHTML = '';
			if ( 0 === lists.length ) {
				var opt = document.createElement( 'option' );
				opt.value = '';
				opt.textContent = 'No audiences found in this Mailchimp account';
				select.appendChild( opt );
				select.disabled = true;
				return;
			}
			lists.forEach( function ( list ) {
				var opt = document.createElement( 'option' );
				opt.value = list.id;
				opt.textContent = list.name;
				if ( list.id === currentId ) { opt.selected = true; }
				select.appendChild( opt );
			} );
			select.disabled = false;
			if ( statusEl ) { statusEl.textContent = ''; }
		} )
		.catch( function () {
			if ( statusEl ) { statusEl.textContent = 'Could not load audiences.'; }
		} );
} )();

/**
 * Toast — Phase 3 (docs/design/CHARGEFORMS_INTERACTION_PATTERNS.md §4:
 * "Save: inline/toast, not full-page reload"). Same visual contract and
 * type/duration behavior as the real, already-tested React toast system
 * at assets/src/builder/shared/toast/ — this is the equivalent for every
 * plain-PHP screen that isn't inside the Builder's own React tree, not a
 * competing design (see CHARGEFORMS_INTERACTION_PATTERNS.md §12 for the
 * same "two runtimes, one contract" reasoning already applied to the
 * Vue/React split).
 *
 * Usage: window.chargeformsToast.success( 'Saved.' )
 *        window.chargeformsToast.error( 'Could not save changes.' )
 */
( function () {
	// Errors default to sticky (no auto-dismiss) for the same reason the
	// React version does: a message the user needed to actually read
	// shouldn't be able to vanish before they've read it.
	var DEFAULT_DURATIONS = { success: 4000, info: 4000, warning: 6000, error: null };

	var ICONS = {
		success: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9 12l2 2 4-4"></path></svg>',
		error: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>',
		warning: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
		info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>'
	};

	var viewport = null;
	var timers = {};
	var nextId = 1;

	function getViewport() {
		if ( ! viewport ) {
			viewport = document.createElement( 'div' );
			viewport.className = 'fc-toast-viewport';
			viewport.setAttribute( 'role', 'status' );
			viewport.setAttribute( 'aria-live', 'polite' );
			document.body.appendChild( viewport );
		}
		return viewport;
	}

	function dismiss( id ) {
		var el = document.getElementById( id );
		if ( ! el ) { return; }
		if ( timers[ id ] ) {
			clearTimeout( timers[ id ] );
			delete timers[ id ];
		}
		el.parentNode.removeChild( el );
	}

	function dismissAll() {
		Object.keys( timers ).forEach( dismiss );
		getViewport().querySelectorAll( '.fc-toast' ).forEach( function ( el ) { dismiss( el.id ); } );
	}

	function show( type, message, options ) {
		options = options || {};
		var id = 'fc-toast-' + ( nextId++ );
		var duration = options.duration !== undefined ? options.duration : DEFAULT_DURATIONS[ type ];

		var el = document.createElement( 'div' );
		el.id = id;
		el.className = 'fc-toast fc-toast-' + type;

		var icon = document.createElement( 'span' );
		icon.className = 'fc-toast-icon';
		icon.setAttribute( 'aria-hidden', 'true' );
		icon.innerHTML = ICONS[ type ] || ICONS.info; // Fixed inline SVG strings only, never user input.
		el.appendChild( icon );

		var msg = document.createElement( 'span' );
		msg.className = 'fc-toast-message';
		msg.textContent = message;
		el.appendChild( msg );

		var closeBtn = document.createElement( 'button' );
		closeBtn.type = 'button';
		closeBtn.className = 'fc-toast-dismiss';
		closeBtn.setAttribute( 'aria-label', 'Dismiss' );
		closeBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
		closeBtn.addEventListener( 'click', function () { dismiss( id ); } );
		el.appendChild( closeBtn );

		getViewport().appendChild( el );

		if ( duration !== null ) {
			timers[ id ] = setTimeout( function () { dismiss( id ); }, duration );
		}

		return id;
	}

	window.chargeformsToast = {
		success: function ( message, options ) { return show( 'success', message, options ); },
		error: function ( message, options ) { return show( 'error', message, options ); },
		warning: function ( message, options ) { return show( 'warning', message, options ); },
		info: function ( message, options ) { return show( 'info', message, options ); },
		dismiss: dismiss,
		dismissAll: dismissAll
	};

	// Every settings/notification/tools form on these plain-PHP screens is a
	// full-page POST-redirect-GET — the ~1s round trip (measured live: full
	// nav ~1-1.2s) has zero loading feedback otherwise, which reads as "did
	// that work?" and invites a second click. the reference product's equivalent Save
	// actions are AJAX inside its SPA and show a spinner immediately; this
	// is the low-risk equivalent for a real page submit — disable the
	// clicked submit control and relabel it, without touching the actual
	// submission (disabling AFTER the browser has already captured the
	// submit doesn't cancel or exclude it). Scoped to POST forms only —
	// GET forms (search/filter) aren't "saving" anything.
	document.addEventListener( 'submit', function ( e ) {
		var form = e.target;
		if ( ! form.closest || ! form.closest( '.chargeforms-wrap' ) ) return;
		if ( 'post' !== ( form.getAttribute( 'method' ) || '' ).toLowerCase() ) return;
		if ( form.classList.contains( 'chargeforms-no-loading-state' ) ) return;

		var submitter = e.submitter || form.querySelector( 'button[type="submit"]:not([disabled]), input[type="submit"]:not([disabled])' );
		if ( ! submitter || submitter.disabled ) return;

		var prop = 'INPUT' === submitter.tagName ? 'value' : 'textContent';
		submitter.setAttribute( 'data-original-label', submitter[ prop ] );
		submitter[ prop ] = 'Saving…';
		submitter.disabled = true;
		submitter.classList.add( 'chargeforms-is-saving' );
	} );

	// A page restored from the browser's back-forward cache (Back button)
	// keeps whatever DOM state it had at navigation-away time — without
	// this, a form's Save button could be stuck disabled/relabeled forever
	// after the user hits Back.
	window.addEventListener( 'pageshow', function ( e ) {
		if ( ! e.persisted ) return;
		document.querySelectorAll( '.chargeforms-is-saving' ).forEach( function ( el ) {
			var prop = 'INPUT' === el.tagName ? 'value' : 'textContent';
			el[ prop ] = el.getAttribute( 'data-original-label' ) || el[ prop ];
			el.disabled = false;
			el.classList.remove( 'chargeforms-is-saving' );
		} );
	} );

	// Real bug found live: at ~1366px with the full 9-tab top nav, the
	// last 1-2 tabs scroll out of .chargeforms-topbar-nav's own
	// overflow-x:auto with no visible scrollbar (hidden by design) and no
	// other hint they exist. Toggles a fade-mask class at whichever
	// edge(s) actually have more content past them right now, from the
	// nav's own real scroll position — correct at any tab count or
	// viewport width, not tied to a breakpoint that drifts as tabs are
	// added or removed.
	var topbarNav = document.querySelector( '.chargeforms-topbar-nav' );
	if ( topbarNav ) {
		var updateTopbarNavFade = function () {
			var maxScroll = topbarNav.scrollWidth - topbarNav.clientWidth;
			topbarNav.classList.toggle( 'chargeforms-has-overflow-start', topbarNav.scrollLeft > 1 );
			topbarNav.classList.toggle( 'chargeforms-has-overflow-end', topbarNav.scrollLeft < maxScroll - 1 );
		};
		updateTopbarNavFade();
		topbarNav.addEventListener( 'scroll', updateTopbarNavFade, { passive: true } );
		window.addEventListener( 'resize', updateTopbarNavFade );
	}

	// Generic copy-to-clipboard: any button with data-copy-target="<id>"
	// copies that element's value/text and gives real, visible confirmation
	// ("Copy" -> "Copied!" for 1.5s) instead of a silent no-feedback click.
	// Shared rather than one-off since more than one screen has a "copy
	// this for support" block.
	document.querySelectorAll( '[data-copy-target]' ).forEach( function ( btn ) {
		var label = btn.querySelector( '.chargeforms-copy-btn-label' );
		btn.addEventListener( 'click', function () {
			var target = document.getElementById( btn.getAttribute( 'data-copy-target' ) );
			if ( ! target ) {
				return;
			}
			var text = 'value' in target ? target.value : target.textContent;
			var showCopied = function () {
				var copiedLabel = btn.getAttribute( 'data-copied-label' );
				var originalLabel = label ? label.textContent : '';
				if ( copiedLabel && label ) {
					label.textContent = copiedLabel;
				}
				btn.classList.add( 'is-copied' );
				setTimeout( function () {
					if ( label ) {
						label.textContent = originalLabel;
					}
					btn.classList.remove( 'is-copied' );
				}, 1500 );
			};
			var fallbackCopy = function () {
				// Fallback for a non-secure context/older browser where the
				// real Clipboard API isn't available, or where it exists but
				// is rejected (e.g. clipboard permission denied).
				target.select && target.select();
				document.execCommand( 'copy' );
				showCopied();
			};
			if ( navigator.clipboard && navigator.clipboard.writeText ) {
				navigator.clipboard.writeText( text ).then( showCopied, fallbackCopy );
			} else {
				fallbackCopy();
			}
		} );
	} );
} )();
