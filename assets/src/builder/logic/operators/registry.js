/**
 * Operator registry — same shape as fields/registry.js (see
 * ARCHITECTURE.md §13), extended to the logic engine per the approved
 * "registry-based operators and actions" / "developer extension points
 * from day one" requirements. A future ChargeForms add-on plugin can
 * registerOperator() a new comparator (e.g. a geolocation-distance check)
 * without patching this codebase — built-in operators (builtins.js) are
 * simply the first, unprivileged consumer of this same API.
 */
const operators = new Map();

export function registerOperator( definition ) {
	if ( ! definition || ! definition.id || 'function' !== typeof definition.evaluate ) {
		throw new Error( 'registerOperator: definition must have an id and an evaluate(left, right) function.' );
	}
	operators.set( definition.id, definition );
}

export function getOperator( id ) {
	return operators.get( id ) || null;
}

export function getAllOperators() {
	return Array.from( operators.values() );
}

/** Operators applicable to a given value "kind" (text/number/date/boolean/list) — lets the rule-builder UI only offer relevant operators per field type, mirroring n8n's typed condition builder (research doc Part 5, n8n section). */
export function getOperatorsForKind( kind ) {
	return getAllOperators().filter( ( op ) => ! op.appliesTo || op.appliesTo.includes( kind ) );
}
