/**
 * Builds `context.extra` for the front-end evaluator — the client-side
 * half of wiring up the data sources that were registered but unwired in
 * Phase A (urlParam, currentUser, userRole, postMeta, userMeta, cookie,
 * query — see dataSources/builtins.js and the user guide's §5).
 *
 * Two different resolution strategies, deliberately:
 *  - `urlParam`/`query` and `cookie` are resolved LIVE, straight from
 *    the browser (`window.location.search`, `document.cookie`), every
 *    time a condition is evaluated — these need no server round-trip and
 *    embedding a copy at page-render time would go stale the moment the
 *    visitor's URL or cookies change without a full page reload.
 *  - `currentUser`, `userRole`, `postMeta`, `userMeta` can't be known
 *    client-side at all (there's no DOM API for "the logged-in user's
 *    email" or "this post's meta") — PHP embeds these into the form's
 *    own `data-fc-context` attribute at render time (see Shortcode::
 *    render_form_html(), which uses the SAME Includes\Logic\
 *    Context_Builder class this mirrors), scoped to only what the
 *    form's rules actually reference. Parsed once per form, not
 *    re-read on every evaluation (there's nothing live about it).
 */

function parseQueryString( search ) {
	var params = {};
	var query = ( search || '' ).replace( /^\?/, '' );
	if ( '' === query ) {
		return params;
	}
	query.split( '&' ).forEach( function ( pair ) {
		if ( '' === pair ) {
			return;
		}
		var eq = pair.indexOf( '=' );
		var key = decodeURIComponent( -1 === eq ? pair : pair.slice( 0, eq ) );
		var value = -1 === eq ? '' : decodeURIComponent( pair.slice( eq + 1 ).replace( /\+/g, ' ' ) );
		params[ key ] = value;
	} );
	return params;
}

function parseCookies() {
	var cookies = {};
	( document.cookie || '' ).split( ';' ).forEach( function ( pair ) {
		var trimmed = pair.trim();
		if ( '' === trimmed ) {
			return;
		}
		var eq = trimmed.indexOf( '=' );
		if ( -1 === eq ) {
			return;
		}
		var key = decodeURIComponent( trimmed.slice( 0, eq ) );
		var value = decodeURIComponent( trimmed.slice( eq + 1 ) );
		cookies[ key ] = value;
	} );
	return cookies;
}

/** Reads the server-embedded context (currentUser/userRoles/postMeta/userMeta) off the form element — a plain JSON attribute, parsed once. */
function readEmbeddedContext( form ) {
	var raw = form.getAttribute( 'data-fc-context' );
	if ( ! raw ) {
		return {};
	}
	try {
		return JSON.parse( raw );
	} catch ( e ) {
		return {};
	}
}

/** Builds the full extra context for one form — combines the live-resolved sources with whatever the server embedded. */
export function buildExtraContext( form ) {
	var urlParams = parseQueryString( window.location.search );
	return Object.assign(
		{ urlParams: urlParams, cookies: parseCookies() },
		readEmbeddedContext( form )
	);
}
