/**
 * Address field autocomplete/geolocation/map. Vanilla JS, no build step and
 * no bundled mapping library — OpenStreetMap's Nominatim is called directly
 * over fetch(), and its map preview is a plain iframe embed (osm.org's own
 * public embed endpoint), so this file costs nothing beyond the small script
 * itself; only enqueued on pages with a form that actually resolved to an
 * autocomplete provider (see Shortcode::active_address_autocomplete_provider).
 */
( function () {
	'use strict';

	var CONFIG = window.ChargeFormsAddress || { provider: 'osm', apiKey: '' };
	var NOMINATIM_MIN_INTERVAL_MS = 1000; // Nominatim's public usage policy: max 1 request/second.
	var googleReadyCallbacks = [];
	var googleLoading = false;

	function debounce( fn, wait ) {
		var t;
		return function () {
			var args = arguments;
			clearTimeout( t );
			t = setTimeout( function () {
				fn.apply( null, args );
			}, wait );
		};
	}

	function fieldsIn( wrap ) {
		return {
			street: wrap.querySelector( 'input[name$="[street]"]' ),
			city: wrap.querySelector( 'input[name$="[city]"]' ),
			state: wrap.querySelector( 'input[name$="[state]"]' ),
			zip: wrap.querySelector( 'input[name$="[zip]"]' ),
			country: wrap.querySelector( 'select[name$="[country]"]' ),
			lat: wrap.querySelector( '.chargeforms-address-lat' ),
			lng: wrap.querySelector( '.chargeforms-address-lng' ),
		};
	}

	/** Fills in whatever sub-fields we can from a resolved place, without clobbering a field the visitor already hand-typed on their own street input. */
	function applyPlace( wrap, place ) {
		var f = fieldsIn( wrap );
		if ( f.city && place.city ) {
			f.city.value = place.city;
		}
		if ( f.state && place.state ) {
			f.state.value = place.state;
		}
		if ( f.zip && place.zip ) {
			f.zip.value = place.zip;
		}
		if ( f.country && place.country ) {
			var opt = Array.prototype.find.call( f.country.options, function ( o ) {
				return o.value === place.country;
			} );
			if ( opt ) {
				f.country.value = place.country;
			}
		}
		if ( f.lat && f.lng && place.lat && place.lng ) {
			f.lat.value = place.lat;
			f.lng.value = place.lng;
		}
		if ( wrap.hasAttribute( 'data-fc-address-map' ) && place.lat && place.lng ) {
			showMap( wrap, place.lat, place.lng );
		}
	}

	function showMap( wrap, lat, lng ) {
		var mapEl = wrap.querySelector( '.chargeforms-address-map' );
		if ( ! mapEl ) {
			return;
		}
		mapEl.hidden = false;
		if ( 'google' === CONFIG.provider && window.google && window.google.maps ) {
			mapEl.innerHTML = '';
			var map = new window.google.maps.Map( mapEl, { center: { lat: parseFloat( lat ), lng: parseFloat( lng ) }, zoom: 15 } );
			new window.google.maps.Marker( { position: { lat: parseFloat( lat ), lng: parseFloat( lng ) }, map: map } );
			return;
		}
		// OSM's public embed endpoint needs a small bounding box around the
		// point, not just the point itself.
		var d = 0.005;
		var bbox = [ parseFloat( lng ) - d, parseFloat( lat ) - d, parseFloat( lng ) + d, parseFloat( lat ) + d ].join( '%2C' );
		var src = 'https://www.openstreetmap.org/export/embed.html?bbox=' + bbox + '&marker=' + lat + '%2C' + lng + '&layer=mapnik';
		var iframe = mapEl.querySelector( 'iframe' );
		if ( ! iframe ) {
			iframe = document.createElement( 'iframe' );
			iframe.setAttribute( 'loading', 'lazy' );
			iframe.setAttribute( 'title', 'Map' );
			mapEl.appendChild( iframe );
		}
		iframe.src = src;
	}

	// ---- OpenStreetMap / Nominatim -----------------------------------------

	function nominatimSearch( query, cb ) {
		var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=' + encodeURIComponent( query );
		fetch( url, { headers: { Accept: 'application/json' } } )
			.then( function ( r ) { return r.ok ? r.json() : []; } )
			.then( cb )
			.catch( function () { cb( [] ); } );
	}

	function nominatimReverse( lat, lng, cb ) {
		var url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=' + lat + '&lon=' + lng;
		fetch( url, { headers: { Accept: 'application/json' } } )
			.then( function ( r ) { return r.ok ? r.json() : null; } )
			.then( function ( result ) { cb( result ? placeFromNominatim( result ) : null ); } )
			.catch( function () { cb( null ); } );
	}

	function placeFromNominatim( result ) {
		var a = result.address || {};
		return {
			street: [ a.house_number, a.road ].filter( Boolean ).join( ' ' ),
			city: a.city || a.town || a.village || a.hamlet || '',
			state: a.state || '',
			zip: a.postcode || '',
			country: a.country || '',
			lat: result.lat,
			lng: result.lon,
		};
	}

	function renderSuggestions( wrap, results ) {
		var box = wrap.querySelector( '.chargeforms-address-suggestions' );
		if ( ! box ) {
			return;
		}
		box.innerHTML = '';
		if ( ! results.length ) {
			box.hidden = true;
			return;
		}
		results.forEach( function ( result ) {
			var item = document.createElement( 'button' );
			item.type = 'button';
			item.className = 'chargeforms-address-suggestion';
			item.textContent = result.display_name;
			item.addEventListener( 'click', function () {
				var place = placeFromNominatim( result );
				var f = fieldsIn( wrap );
				if ( f.street ) {
					f.street.value = place.street || result.display_name.split( ',' )[ 0 ];
				}
				applyPlace( wrap, place );
				box.hidden = true;
			} );
			box.appendChild( item );
		} );
		box.hidden = false;
	}

	function initOsm( wrap ) {
		var f = fieldsIn( wrap );
		if ( ! f.street ) {
			return;
		}
		var lastCall = 0;
		var search = debounce( function () {
			var q = f.street.value.trim();
			if ( q.length < 3 ) {
				renderSuggestions( wrap, [] );
				return;
			}
			var now = Date.now();
			var wait = Math.max( 0, NOMINATIM_MIN_INTERVAL_MS - ( now - lastCall ) );
			setTimeout( function () {
				lastCall = Date.now();
				nominatimSearch( q, function ( results ) { renderSuggestions( wrap, results ); } );
			}, wait );
		}, 350 );
		f.street.addEventListener( 'input', search );
		document.addEventListener( 'click', function ( e ) {
			if ( ! wrap.contains( e.target ) ) {
				renderSuggestions( wrap, [] );
			}
		} );
		initGeolocation( wrap, function ( lat, lng, done ) {
			nominatimReverse( lat, lng, function ( place ) {
				if ( place ) {
					if ( f.street ) {
						f.street.value = place.street;
					}
					applyPlace( wrap, place );
				}
				done();
			} );
		} );
	}

	// ---- Google Maps Places -------------------------------------------------

	function loadGoogleMaps( cb ) {
		if ( window.google && window.google.maps && window.google.maps.places ) {
			cb();
			return;
		}
		googleReadyCallbacks.push( cb );
		if ( googleLoading || ! CONFIG.apiKey ) {
			return;
		}
		googleLoading = true;
		window.chargeformsGoogleMapsReady = function () {
			googleReadyCallbacks.forEach( function ( fn ) { fn(); } );
			googleReadyCallbacks = [];
		};
		var script = document.createElement( 'script' );
		script.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent( CONFIG.apiKey ) + '&libraries=places,geocoding&callback=chargeformsGoogleMapsReady';
		script.async = true;
		document.head.appendChild( script );
	}

	function placeFromGoogleComponents( components ) {
		var get = function ( type, useShort ) {
			var c = components.filter( function ( comp ) { return -1 !== comp.types.indexOf( type ); } )[ 0 ];
			return c ? ( useShort ? c.short_name : c.long_name ) : '';
		};
		var street = [ get( 'street_number' ), get( 'route' ) ].filter( Boolean ).join( ' ' );
		return {
			street: street,
			city: get( 'locality' ) || get( 'postal_town' ),
			state: get( 'administrative_area_level_1' ),
			zip: get( 'postal_code' ),
			country: get( 'country' ),
		};
	}

	function initGoogle( wrap ) {
		var f = fieldsIn( wrap );
		if ( ! f.street ) {
			return;
		}
		loadGoogleMaps( function () {
			var autocomplete = new window.google.maps.places.Autocomplete( f.street, { types: [ 'address' ] } );
			autocomplete.addListener( 'place_changed', function () {
				var place = autocomplete.getPlace();
				if ( ! place.address_components ) {
					return;
				}
				var resolved = placeFromGoogleComponents( place.address_components );
				if ( place.geometry && place.geometry.location ) {
					resolved.lat = place.geometry.location.lat();
					resolved.lng = place.geometry.location.lng();
				}
				applyPlace( wrap, resolved );
			} );

			initGeolocation( wrap, function ( lat, lng, done ) {
				var geocoder = new window.google.maps.Geocoder();
				geocoder.geocode( { location: { lat: lat, lng: lng } }, function ( results, status ) {
					if ( 'OK' === status && results[ 0 ] ) {
						var resolved = placeFromGoogleComponents( results[ 0 ].address_components );
						resolved.lat = lat;
						resolved.lng = lng;
						if ( f.street ) {
							f.street.value = resolved.street;
						}
						applyPlace( wrap, resolved );
					}
					done();
				} );
			} );
		} );
	}

	// ---- Geolocation (shared by both providers) ------------------------------

	function initGeolocation( wrap, reverseGeocode ) {
		var mode = wrap.getAttribute( 'data-fc-address-geolocation' ) || 'off';
		if ( 'off' === mode || ! navigator.geolocation ) {
			return;
		}
		var run = function () {
			navigator.geolocation.getCurrentPosition(
				function ( position ) {
					reverseGeocode( position.coords.latitude, position.coords.longitude, function () {} );
				},
				function () { /* Permission denied or unavailable — the visitor just fills the fields in by hand, same as before this feature existed. */ },
				{ timeout: 8000 }
			);
		};
		if ( 'on_load' === mode ) {
			run();
		} else if ( 'on_click' === mode ) {
			var btn = wrap.querySelector( '.chargeforms-address-geolocate-btn' );
			if ( btn ) {
				btn.addEventListener( 'click', run );
			}
		}
	}

	function init() {
		document.querySelectorAll( '.chargeforms-field-address.has-autocomplete' ).forEach( function ( wrap ) {
			var provider = wrap.getAttribute( 'data-fc-address-provider' );
			if ( 'google' === provider ) {
				initGoogle( wrap );
			} else if ( 'osm' === provider ) {
				initOsm( wrap );
			}
		} );
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', init );
	} else {
		init();
	}
} )();
