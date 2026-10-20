/** Data-source registry — makes a condition's `source` (field/urlParam/postMeta/...) itself extensible rather than a hardcoded enum, per the milestone doc §4.5. A future plugin can registerDataSource({ id: 'woocommerce_cart', ... }) without touching this codebase. */
const dataSources = new Map();

export function registerDataSource( definition ) {
	if ( ! definition || ! definition.id || 'function' !== typeof definition.resolve ) {
		throw new Error( 'registerDataSource: definition must have an id and a resolve(ref, context) function.' );
	}
	dataSources.set( definition.id, definition );
}

export function getDataSource( id ) {
	return dataSources.get( id ) || null;
}

export function getAllDataSources() {
	return Array.from( dataSources.values() );
}
