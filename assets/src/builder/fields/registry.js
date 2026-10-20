import { BUILTIN_FIELD_TYPES } from './builtins';

/**
 * The field-type registry — the plugin extensibility seam described in
 * ARCHITECTURE.md §13. Built-in types are registered at module load below;
 * nothing about the registry itself is builtin-specific. A future add-on
 * plugin registering a new field type calls `registerFieldType()` the exact
 * same way this file does for e.g. "text" — there's no separate "official"
 * registration path.
 */
const registry = new Map();

/**
 * The same definitions as the Map, kept as ONE array object that's mutated
 * in place (push/splice), never replaced with a new array. This is what
 * `FIELD_TYPES` (fields/index.js) re-exports, and every consumer
 * (FieldBrowser, CanvasField, FieldPreview, useCanvasDnd, App) imports that
 * binding once, at their own module's load time. An add-on's own script is
 * enqueued as a dependent of the builder bundle, so it always executes
 * LATER — after every one of those imports has already run. Because ES
 * module bindings to an object/array are live references, not value
 * copies, mutating THIS array is what those already-loaded consumers see;
 * exporting a brand-new array built from `registry.values()` (the previous
 * shape) hands them a reference they can never see again, which is exactly
 * why a field could register into `registry` correctly and still never
 * appear anywhere that reads `FIELD_TYPES`.
 */
const orderedList = [];

/** @param {{type: string, label: string, icon: string, group: string, locked?: boolean}} definition */
export function registerFieldType( definition ) {
	if ( ! definition || ! definition.type ) {
		throw new Error( 'registerFieldType: definition.type is required' );
	}

	const existingIndex = orderedList.findIndex( ( f ) => f.type === definition.type );
	if ( -1 === existingIndex ) {
		orderedList.push( definition );
	} else {
		// Re-registering an existing type (e.g. a HMR reload during
		// development) replaces it in place rather than appending a
		// duplicate entry the palette would then show twice.
		orderedList[ existingIndex ] = definition;
	}

	registry.set( definition.type, definition );
}

export function getFieldType( type ) {
	return registry.get( type );
}

/** A COPY of the live list, safe to filter/map — callers can't mutate the registry by accident through it. */
export function getAllFieldTypes() {
	return orderedList.slice();
}

/**
 * The live list itself — see the comment on `orderedList` above for why
 * this has to be the same array object forever, not a fresh snapshot.
 */
export const FIELD_TYPES = orderedList;

BUILTIN_FIELD_TYPES.forEach( registerFieldType );

export { GROUP_LABELS } from './builtins';
