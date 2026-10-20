import { findField, flattenFields } from '../tree.js';
import { CONTAINER_TYPES } from '../../fields/classifications.js';

/** Pure derived-data functions — kept out of components so the same count logic can't drift between e.g. the topbar stat and a future reports panel. */

/**
 * The Toolbar's three live stats (field/required/logic counts) in ONE
 * flatten + one pass instead of three independent flattenFields() calls
 * over the same tree (roadmap issue #23) — Toolbar re-renders on every
 * form edit, so this was tripling the traversal cost of something
 * displayed on essentially every render. Field count excludes page
 * breaks (a layout marker, not a field) and container nodes themselves
 * (a Row isn't a field the visitor fills out) — flattened because
 * Milestone 2 nesting means a field can live inside a section/row/column.
 */
export function selectFormStats( form ) {
	const flat = flattenFields( form.fields );
	let fieldCount = 0;
	let requiredCount = 0;
	let logicCount = 0;
	for ( const field of flat ) {
		if ( 'page_break' !== field.type && ! CONTAINER_TYPES.includes( field.type ) ) {
			fieldCount++;
		}
		if ( field.required ) {
			requiredCount++;
		}
		if ( field.logicRule?.enabled ) {
			logicCount++;
		}
	}
	return { fieldCount, requiredCount, logicCount };
}

export function selectActiveField( form, activeId ) {
	return activeId ? findField( form.fields, activeId ) : null;
}
