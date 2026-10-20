/**
 * One ID scheme for every Rule created client-side — same reasoning as
 * core/ids.js's genId() for fields (a single place to change if IDs ever
 * need to be collision-proof server-side instead of client-random).
 * Prefixed 'r_' (fields use 'f_') so a stray id string is unambiguous
 * about which kind of thing it names.
 */
export function genRuleId() {
	return 'r_' + Math.random().toString( 36 ).slice( 2, 10 );
}
