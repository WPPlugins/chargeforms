import { buildParentIndex, getChildren } from '../tree';

/**
 * Shift-click range selection — deliberately scoped to SIBLINGS sharing
 * the same parent (ARCHITECTURE.md's Milestone 3 selection model note).
 * "Select everything between this leaf field and that section header
 * three levels up" doesn't have an unambiguous meaning in a tree the way
 * it does in a flat list, so rather than guess, a shift-click across two
 * different parents falls back to selecting just the clicked node — the
 * caller (BuilderProvider.selectRange) already handles the `null` case
 * that way.
 */
export function computeSiblingRange( fields, fromId, toId ) {
	if ( fromId === toId ) {
		return [ toId ];
	}
	const parentIndex = buildParentIndex( fields );
	const fromParent = parentIndex.has( fromId ) ? parentIndex.get( fromId ) : null;
	const toParent = parentIndex.has( toId ) ? parentIndex.get( toId ) : null;
	if ( ! parentIndex.has( fromId ) || fromParent !== toParent ) {
		return null;
	}
	const siblings = getChildren( fields, fromParent );
	const fromIndex = siblings.findIndex( ( f ) => f.id === fromId );
	const toIndex = siblings.findIndex( ( f ) => f.id === toId );
	if ( -1 === fromIndex || -1 === toIndex ) {
		return null;
	}
	const [ start, end ] = fromIndex < toIndex ? [ fromIndex, toIndex ] : [ toIndex, fromIndex ];
	return siblings.slice( start, end + 1 ).map( ( f ) => f.id );
}
