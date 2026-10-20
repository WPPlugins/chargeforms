/**
 * The only code allowed to reshape a form's `fields` array — see
 * ARCHITECTURE.md §5 and §20. Every function here operates on a *tree* (a
 * field may carry a `children: Field[]` array) — as of Milestone 2
 * (section/row/column/container), real nodes populate it.
 *
 * All functions are pure: they return new arrays/objects along the path
 * that changed and reuse references everywhere else (standard immutable-
 * update shape), never a deep clone of the whole tree.
 *
 * Architectural rule (Milestone 2): a node knows only its children, never
 * its parent — nothing in this file (or the data model) stores a parentId
 * on a node. Parent relationships are computed on demand via
 * `buildParentIndex()` and thrown away — simpler updates, no dual-
 * bookkeeping to keep in sync, and undo/redo/serialization stay trivial
 * (a snapshot is just the tree, nothing referential to fix up).
 */

/** Depth-first find by id. */
export function findField( fields, id ) {
	for ( const field of fields ) {
		if ( field.id === id ) {
			return field;
		}
		if ( field.children ) {
			const found = findField( field.children, id );
			if ( found ) {
				return found;
			}
		}
	}
	return null;
}

/** Replaces the field with the given id, wherever it lives in the tree, via an updater function. No-op (returns the same array reference) if the id isn't found. */
export function updateField( fields, id, updater ) {
	let changed = false;
	const next = fields.map( ( field ) => {
		if ( field.id === id ) {
			changed = true;
			return updater( field );
		}
		if ( field.children ) {
			const children = updateField( field.children, id, updater );
			if ( children !== field.children ) {
				changed = true;
				return { ...field, children };
			}
		}
		return field;
	} );
	return changed ? next : fields;
}

/** Removes the field with the given id, wherever it lives in the tree. */
export function removeField( fields, id ) {
	return fields
		.filter( ( field ) => field.id !== id )
		.map( ( field ) => ( field.children ? { ...field, children: removeField( field.children, id ) } : field ) );
}

/**
 * Inserts `field` at `index` — at the top level when `parentId` is null,
 * or inside the named container's `children` otherwise. The `parentId`
 * argument exists today purely as the seam nested-container drag-drop
 * will call into; every current caller passes `null`.
 */
export function insertField( fields, field, index, parentId = null ) {
	if ( ! parentId ) {
		const next = [ ...fields ];
		next.splice( index, 0, field );
		return next;
	}
	return fields.map( ( f ) => {
		if ( f.id === parentId ) {
			const children = [ ...( f.children || [] ) ];
			children.splice( index, 0, field );
			return { ...f, children };
		}
		if ( f.children ) {
			return { ...f, children: insertField( f.children, field, index, parentId ) };
		}
		return f;
	} );
}

/** Depth-first flatten — every field in the tree as one array, containers included alongside their children. Used for cross-tree lookups (counts, "other fields" pickers) where nesting doesn't matter. */
export function flattenFields( fields ) {
	const out = [];
	for ( const field of fields ) {
		out.push( field );
		if ( field.children ) {
			out.push( ...flattenFields( field.children ) );
		}
	}
	return out;
}

/** The children array a given parent id owns — the root's own top-level `fields` array when `parentId` is null. Never mutates; callers treat the result as read-only. */
export function getChildren( fields, parentId ) {
	if ( ! parentId ) {
		return fields;
	}
	const parent = findField( fields, parentId );
	return parent?.children || [];
}

/**
 * child id -> parent id (`null` for a top-level node), for every node in
 * the tree — built fresh on demand (cheap: one pass, form-sized trees),
 * never stored on a node. This is the *only* sanctioned way to answer
 * "what's this node's parent" — see the architectural rule in this file's
 * header comment.
 */
export function buildParentIndex( fields, parentId = null, index = new Map() ) {
	for ( const field of fields ) {
		index.set( field.id, parentId );
		if ( field.children ) {
			buildParentIndex( field.children, field.id, index );
		}
	}
	return index;
}

/** True if `id` is `ancestorId` itself or lives anywhere in its subtree — the cycle guard `moveField` needs before reparenting (a container can't be dropped inside its own descendant). */
export function isSameOrDescendant( fields, ancestorId, id ) {
	const ancestor = findField( fields, ancestorId );
	if ( ! ancestor ) {
		return false;
	}
	if ( ancestor.id === id ) {
		return true;
	}
	return !! ( ancestor.children && findField( ancestor.children, id ) );
}

/** Splices `newNode` immediately after `siblingId`, wherever that sibling lives in the tree — used by duplicate (insert the copy right next to the original) and split-column (insert the new column next to the one being split). */
export function insertAfter( fields, siblingId, newNode ) {
	const index = fields.findIndex( ( f ) => f.id === siblingId );
	if ( -1 !== index ) {
		const next = [ ...fields ];
		next.splice( index + 1, 0, newNode );
		return next;
	}
	return fields.map( ( f ) => {
		if ( f.children ) {
			const children = insertAfter( f.children, siblingId, newNode );
			if ( children !== f.children ) {
				return { ...f, children };
			}
		}
		return f;
	} );
}

/**
 * Removes `id` from wherever it currently lives and re-inserts the SAME
 * node (children intact) at `toIndex` under `toParentId` — one atomic tree
 * op backing both "reorder within a container" and "move to a different
 * container" (the drag-end handler resolves same-parent index adjustment
 * before calling this — see core/dnd/useCanvasDnd.js). No-op if `id`
 * doesn't exist, or if `toParentId` is `id` itself or one of its own
 * descendants (would create a cycle).
 */
export function moveField( fields, id, toParentId, toIndex ) {
	const node = findField( fields, id );
	if ( ! node ) {
		return fields;
	}
	if ( toParentId && isSameOrDescendant( fields, id, toParentId ) ) {
		return fields;
	}
	return insertField( removeField( fields, id ), node, toIndex, toParentId );
}

/**
 * Deep-clones `node` and every descendant with a fresh id at every level —
 * `seed` (a random string minted once by the action creator, see
 * core/store/actions.js) makes this deterministic: `seed + '_' + originalId`
 * always produces the same new id for the same input, so calling this
 * twice with the same (node, seed) — which BuilderProvider's dispatch()
 * does, once for its synchronous return value and once via the real
 * reducer dispatch — yields identical results. Keeps the reducer pure
 * despite duplication needing "new" ids; see ARCHITECTURE.md's purity note
 * in builderReducer.js.
 */
export function duplicateSubtree( node, seed ) {
	const clone = { ...node, id: `${ seed }_${ node.id }` };
	if ( node.children ) {
		clone.children = node.children.map( ( child ) => duplicateSubtree( child, seed ) );
	}
	return clone;
}
