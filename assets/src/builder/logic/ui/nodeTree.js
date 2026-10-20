/**
 * Tree utilities for editing a LogicNode tree in the Rule Builder UI —
 * same immutable-update shape as core/tree.js uses for the field tree
 * (return new arrays/objects along the changed path, reuse everywhere
 * else), so the Rule Builder's undo/redo integrates with the document's
 * existing history system for free instead of needing its own.
 */

export function findNode( node, id ) {
	if ( ! node ) {
		return null;
	}
	if ( node.id === id ) {
		return node;
	}
	if ( 'group' === node.type ) {
		for ( const child of node.children || [] ) {
			const found = findNode( child, id );
			if ( found ) {
				return found;
			}
		}
	}
	return null;
}

/** Replaces the node with the given id via an updater function. No-op (same reference) if not found. */
export function updateNode( node, id, updater ) {
	if ( node.id === id ) {
		return updater( node );
	}
	if ( 'group' !== node.type ) {
		return node;
	}
	let changed = false;
	const children = ( node.children || [] ).map( ( child ) => {
		const next = updateNode( child, id, updater );
		if ( next !== child ) {
			changed = true;
		}
		return next;
	} );
	return changed ? { ...node, children } : node;
}

/** Removes the node with the given id, wherever it lives. Never removes the root itself (callers should check parent-level removal separately if that's ever needed — the Rule Builder always keeps the root group). */
export function removeNode( node, id ) {
	if ( 'group' !== node.type ) {
		return node;
	}
	const children = ( node.children || [] )
		.filter( ( child ) => child.id !== id )
		.map( ( child ) => removeNode( child, id ) );
	return { ...node, children };
}

/** child id -> parent node id (null for the root), for every node in the tree — mirrors core/tree.js's buildParentIndex(). */
export function buildParentIndex( node, parentId = null, index = new Map() ) {
	index.set( node.id, parentId );
	if ( 'group' === node.type ) {
		for ( const child of node.children || [] ) {
			buildParentIndex( child, node.id, index );
		}
	}
	return index;
}

/** Inserts `newNode` into the named group's children at `index`. */
export function insertInGroup( node, groupId, newNode, index ) {
	return updateNode( node, groupId, ( group ) => {
		const children = [ ...( group.children || [] ) ];
		children.splice( index, 0, newNode );
		return { ...group, children };
	} );
}

/** Deep-clones a node with fresh ids at every level — backs "Duplicate group"/"Duplicate condition." */
export function duplicateNode( node ) {
	const clone = { ...node, id: 'n_' + Math.random().toString( 36 ).slice( 2, 10 ) };
	if ( node.children ) {
		clone.children = node.children.map( duplicateNode );
	}
	return clone;
}

/** Moves node `id` from wherever it is to `index` within `toGroupId`'s children — one atomic op backing drag-and-drop reorder. Reordering is restricted to siblings within the SAME group by the caller (see GroupEditor's onDragEnd) rather than allowed cross-group, which keeps the drag interaction predictable: a condition dragged within its own group's row order, not accidentally re-parented into a sibling group by an imprecise drop. */
export function moveNode( node, id, toGroupId, toIndex ) {
	const target = findNode( node, id );
	if ( ! target ) {
		return node;
	}
	const withoutNode = removeNode( node, id );
	return insertInGroup( withoutNode, toGroupId, target, toIndex );
}
