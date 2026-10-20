/**
 * The engine's single addressing API — every condition, action, and (in
 * Phase B) expression reads data through this one `get(refId, context)`
 * function, never inventing its own lookup. Modeled on n8n's
 * `$node["NodeName"]` pattern (research doc Part 5, n8n section /
 * §5.1 point 2) — any rule can address any data source by a stable id,
 * not just "the nearest field."
 *
 * `refId` shape: `"<source>:<ref>"`, e.g. `"field:f_abc123"`,
 * `"urlParam:utm_campaign"`. A bare ref with no `:` defaults to the
 * `field` source, since that covers the overwhelming majority of
 * real-world rules (see research doc Part 1 — 5 of 6 WordPress
 * competitors support *only* this).
 */
import { getDataSource } from '../dataSources/registry.js';

export function parseRefId( refId ) {
	const idx = refId.indexOf( ':' );
	if ( -1 === idx ) {
		return { source: 'field', ref: refId };
	}
	return { source: refId.slice( 0, idx ), ref: refId.slice( idx + 1 ) };
}

/**
 * Builds an evaluation context. `fieldValues` is the current submission's
 * field-id -> value map; `extra` carries whatever Phase B/future callers
 * supply (urlParams, currentUser, postMeta, userMeta, cookies) — absent
 * keys simply resolve to `undefined`, never a crash (see dataSources/
 * builtins.js's header comment).
 */
export function createContext( { fieldValues = {}, extra = {} } = {} ) {
	return { fieldValues, extra };
}

/** Resolves a value given an explicit (source, ref) pair — what a LogicNode condition's own `{ source, ref }` fields call directly. */
export function getFromSource( source, ref, context ) {
	const dataSource = getDataSource( source );
	if ( ! dataSource ) {
		return undefined;
	}
	return dataSource.resolve( ref, context );
}

/** The combined-string convenience form ("field:f_abc123") — what RuleAction targets and (Phase B) expressions address by, so a single addressing syntax works everywhere a condition, action, or expression needs to name a piece of data. Delegates to getFromSource(); see this file's header comment. */
export function get( refId, context ) {
	const { source, ref } = parseRefId( refId );
	return getFromSource( source, ref, context );
}
