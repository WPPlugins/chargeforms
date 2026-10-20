/**
 * A minimal internal pub/sub — no external event-bus package, this is
 * small and well-scoped enough not to need one. Lets future consumers
 * (a Phase C debugger/inspector, core/store's own subscription) react to
 * evaluation results without evaluate.js needing to know they exist — see
 * milestone doc §4.4 "future systems should be able to subscribe to
 * evaluation results without modifying the engine."
 *
 * Events emitted by evaluate.js: 'rule:evaluated', 'field:visibilityChanged',
 * 'cycle:detected'. Phase B adds 'page:skipRequested' additively.
 */
const listeners = new Map();

export function on( eventName, handler ) {
	if ( ! listeners.has( eventName ) ) {
		listeners.set( eventName, new Set() );
	}
	listeners.get( eventName ).add( handler );
	return () => off( eventName, handler );
}

export function off( eventName, handler ) {
	listeners.get( eventName )?.delete( handler );
}

export function emit( eventName, payload ) {
	for ( const handler of listeners.get( eventName ) || [] ) {
		handler( payload );
	}
}
