/** Walks a LogicNode tree and collects every field id it reads (source: 'field' conditions only — other sources are external inputs, not part of the in-form dependency graph). Shared by graph.js (dependency edges) and evaluate.js callers that need to know "what does this rule depend on." */
export function collectReadFieldRefs( node, out = new Set() ) {
	if ( ! node ) {
		return out;
	}
	if ( 'condition' === node.type ) {
		if ( 'field' === node.source && node.ref ) {
			out.add( node.ref );
		}
		return out;
	}
	if ( 'group' === node.type ) {
		for ( const child of node.children || [] ) {
			collectReadFieldRefs( child, out );
		}
	}
	return out;
}
