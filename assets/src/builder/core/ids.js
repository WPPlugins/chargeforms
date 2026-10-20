/**
 * One ID scheme for every field/copy created client-side, so there's a
 * single place to change if IDs ever need to be collision-proof
 * server-side instead of client-random. See ARCHITECTURE.md §5.
 */
export function genId() {
	return 'f_' + Math.random().toString( 36 ).slice( 2, 10 );
}
