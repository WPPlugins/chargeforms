/** Action-type registry — same pattern as operators/registry.js and fields/registry.js. See ARCHITECTURE.md §13 and the milestone doc §4.5 "developer extension points from day one." */
const actionTypes = new Map();

export function registerActionType( definition ) {
	if ( ! definition || ! definition.id || 'function' !== typeof definition.apply ) {
		throw new Error( 'registerActionType: definition must have an id and an apply(state, action, context) function.' );
	}
	actionTypes.set( definition.id, definition );
}

export function getActionType( id ) {
	return actionTypes.get( id ) || null;
}

export function getAllActionTypes() {
	return Array.from( actionTypes.values() );
}
