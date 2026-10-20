import { createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import App from './app/App';
import ErrorBoundary from './app/ErrorBoundary';
import { registerFieldType, getFieldType, getAllFieldTypes, defineFieldModule, getFieldModule } from './fields';
import './style.css';

apiFetch.use( apiFetch.createNonceMiddleware( window.ChargeFormsConfig?.nonce || '' ) );

/**
 * Public add-on API — the `window.chargeformsBuilder` global ARCHITECTURE.md
 * §13 names as the extensibility seam. The registry itself has always been
 * real and is what the builtins themselves register through
 * (fields/registry.js); what was missing was exposing it outside the bundle,
 * which §13 deliberately deferred because a public global is a support
 * surface (docs + versioning promises), not just code.
 *
 * Wired now because a separate add-on plugin (ChargeForms Bookings) needs to
 * add a field type without patching this codebase — the exact case §13
 * describes, and the same pattern Gutenberg uses for third-party blocks.
 *
 * Contract for add-ons:
 *
 *   window.chargeformsBuilder.registerFieldType( {
 *     type: 'booking_calendar',   // required, unique
 *     label: 'Booking Calendar',
 *     icon: 'calendar',           // a Lucide name from shared/icon/Icon.js
 *     group: 'advanced',
 *   } );
 *
 * `apiVersion` is here so an add-on can feature-detect rather than guess:
 * it changes only when this contract changes shape, independently of the
 * plugin's own release version.
 *
 * `defineFieldModule`/`getFieldModule` — added without bumping apiVersion
 * (an addition to the contract, not a change to anything already in it,
 * per this file's own versioning promise above). Lets an add-on register
 * the SAME richer module shape Milestone-5 built-in field types use —
 * a real canvas preview (`previewRenderer`) and settings-panel rows
 * (`settingsRenderer`) — instead of only a palette entry. Needed because
 * `registerFieldType` alone left ChargeForms Bookings' own field type
 * rendering as a bare disabled text input on canvas with no way to add
 * its own settings: FieldPreview.js/FieldSettings.js already checked
 * `getFieldModule(type)` first for every field (see fields/shared/
 * fieldModule.js), but nothing exposed that half of the registry outside
 * this bundle. `previewRenderer` is plain React — an add-on without its
 * own React build calls `wp.element.createElement` directly, the same
 * global this bundle itself depends on and that WordPress already
 * guarantees is loaded first via the `chargeforms-builder` script
 * dependency every add-on field script declares.
 *
 * Assigned at module scope (not inside DOMContentLoaded) so an add-on script
 * enqueued after the builder bundle can register during its own top-level
 * execution, before the app mounts and first reads the registry.
 */
window.chargeformsBuilder = window.chargeformsBuilder || {};
window.chargeformsBuilder.apiVersion = 1;
window.chargeformsBuilder.registerFieldType = registerFieldType;
window.chargeformsBuilder.getFieldType = getFieldType;
window.chargeformsBuilder.getAllFieldTypes = getAllFieldTypes;
window.chargeformsBuilder.defineFieldModule = defineFieldModule;
window.chargeformsBuilder.getFieldModule = getFieldModule;

document.addEventListener( 'DOMContentLoaded', () => {
	const el = document.getElementById( 'chargeforms-app' );
	if ( el ) {
		createRoot( el ).render( <ErrorBoundary><App /></ErrorBoundary> );
	}
} );
