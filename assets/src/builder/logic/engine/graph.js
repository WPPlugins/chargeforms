/**
 * Dependency graph + cycle detection for a rule set — Kahn's algorithm
 * (BFS topological sort), chosen per the research doc §4.5/§5.1: one pass
 * produces both the evaluation order §3.3 needs AND cycle detection (any
 * node left with nonzero in-degree when the algorithm terminates is
 * exactly the cycle), rather than running two separate algorithms.
 *
 * A rule R1 has an edge to rule R2 when R1's actions write a field that
 * R2's trigger reads — R1 must evaluate before R2 can trust that field's
 * post-rule state. Only `source: 'field'` reads/writes participate in the
 * graph (the only source Phase A rules can act on); other sources
 * (urlParam, postMeta, ...) are read-only inputs from outside the rule
 * set and never create an edge.
 */
import { collectReadFieldRefs } from './readRefs.js';

function collectWriteFieldRefs( rule ) {
	const refs = new Set();
	for ( const action of rule.actions || [] ) {
		if ( action.target ) {
			refs.add( action.target );
		}
	}
	return refs;
}

/** Builds { order, cycle } — `order` is a valid evaluation sequence (rule ids) when no cycle exists; `cycle` lists the rule ids involved in a circular dependency, empty when the graph is acyclic. Never throws — a cycle is data to act on (hard-block publish, see §5.1 point 1), not an exception. */
export function buildEvaluationOrder( rules ) {
	const ids = rules.map( ( r ) => r.id );
	const writesBy = new Map(); // fieldId -> Set(ruleId) that write it
	const readsBy = new Map(); // ruleId -> Set(fieldId) it reads

	for ( const rule of rules ) {
		readsBy.set( rule.id, collectReadFieldRefs( rule.trigger ) );
		for ( const fieldId of collectWriteFieldRefs( rule ) ) {
			if ( ! writesBy.has( fieldId ) ) {
				writesBy.set( fieldId, new Set() );
			}
			writesBy.get( fieldId ).add( rule.id );
		}
	}

	const adjacency = new Map( ids.map( ( id ) => [ id, new Set() ] ) ); // ruleId -> Set(ruleId) it must run before
	const inDegree = new Map( ids.map( ( id ) => [ id, 0 ] ) );

	for ( const rule of rules ) {
		const reads = readsBy.get( rule.id );
		for ( const fieldId of reads ) {
			const writers = writesBy.get( fieldId );
			if ( ! writers ) {
				continue;
			}
			for ( const writerId of writers ) {
				if ( writerId === rule.id ) {
					continue; // a rule reading a field it also writes isn't a cross-rule dependency here.
				}
				if ( ! adjacency.get( writerId ).has( rule.id ) ) {
					adjacency.get( writerId ).add( rule.id );
					inDegree.set( rule.id, inDegree.get( rule.id ) + 1 );
				}
			}
		}
	}

	// Kahn's algorithm.
	const queue = ids.filter( ( id ) => 0 === inDegree.get( id ) );
	const order = [];
	while ( queue.length > 0 ) {
		const id = queue.shift();
		order.push( id );
		for ( const next of adjacency.get( id ) ) {
			inDegree.set( next, inDegree.get( next ) - 1 );
			if ( 0 === inDegree.get( next ) ) {
				queue.push( next );
			}
		}
	}

	const cycle = ids.filter( ( id ) => inDegree.get( id ) > 0 );
	return { order, cycle };
}
