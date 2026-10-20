import { registerOperator } from './registry.js';

/** Numeric-aware compare: both sides parse as numbers -> numeric compare; otherwise case-insensitive, whitespace-trimmed string compare. Matches the "not case-sensitive" behavior WPForms documents (research doc Part 1), avoids the common "10" &lt; "9" string-sort bug a naive implementation would have, and preserves a real prior behavior: the old per-field Includes\SubmissionHandler::is_field_visible() this engine replaces always trimmed both sides before comparing (so " Germany " matched "Germany") — dropping that silently while wiring the new engine in would have been a real regression, not just a refactor. */
function toComparable( value ) {
	if ( '' === value || null == value ) {
		return { num: null, str: '' };
	}
	const trimmed = String( value ).trim();
	const num = Number( trimmed );
	return { num: Number.isFinite( num ) && '' !== trimmed ? num : null, str: trimmed.toLowerCase() };
}

function compare( a, b ) {
	const ca = toComparable( a );
	const cb = toComparable( b );
	if ( null !== ca.num && null !== cb.num ) {
		return ca.num < cb.num ? -1 : ca.num > cb.num ? 1 : 0;
	}
	return ca.str < cb.str ? -1 : ca.str > cb.str ? 1 : 0;
}

function isEmptyValue( v ) {
	return null == v || '' === v || ( Array.isArray( v ) && 0 === v.length );
}

const MAX_REGEX_LENGTH = 200;

function isSafeRegexPattern( pattern ) {
	const raw = String( pattern ?? '' );
	if ( ! raw || raw.length > MAX_REGEX_LENGTH ) {
		return false;
	}
	return ! /\([^)]*[+*][^)]*\)\s*[+*{]/.test( raw );
}

/**
 * Built-in operator set — the union of the strongest operator catalogs
 * found in research (JetFormBuilder's Between/Not between/In list/Not in
 * list, WPForms' case-insensitive contains/starts/ends, Feathery's
 * is-numerical-style empty/not-empty, plus regex and boolean per the
 * approved milestone brief). Registered at module load exactly like
 * fields/builtins.js registers built-in field types — see registry.js's
 * header comment on why built-ins aren't a privileged special case.
 */
registerOperator( { id: 'is', label: 'is', appliesTo: [ 'text', 'number', 'date', 'boolean', 'choice' ], evaluate: ( a, b ) => 0 === compare( a, b ) } );
registerOperator( { id: 'is_not', label: 'is not', appliesTo: [ 'text', 'number', 'date', 'boolean', 'choice' ], evaluate: ( a, b ) => 0 !== compare( a, b ) } );

registerOperator( { id: 'contains', label: 'contains', appliesTo: [ 'text', 'list' ], evaluate: ( a, b ) => Array.isArray( a ) ? a.map( String ).includes( String( b ) ) : String( a ?? '' ).toLowerCase().includes( String( b ?? '' ).toLowerCase() ) } );
registerOperator( { id: 'not_contains', label: 'does not contain', appliesTo: [ 'text', 'list' ], evaluate: ( a, b ) => Array.isArray( a ) ? ! a.map( String ).includes( String( b ) ) : ! String( a ?? '' ).toLowerCase().includes( String( b ?? '' ).toLowerCase() ) } );

registerOperator( { id: 'starts_with', label: 'starts with', appliesTo: [ 'text' ], evaluate: ( a, b ) => String( a ?? '' ).toLowerCase().startsWith( String( b ?? '' ).toLowerCase() ) } );
registerOperator( { id: 'not_starts_with', label: 'does not start with', appliesTo: [ 'text' ], evaluate: ( a, b ) => ! String( a ?? '' ).toLowerCase().startsWith( String( b ?? '' ).toLowerCase() ) } );
registerOperator( { id: 'ends_with', label: 'ends with', appliesTo: [ 'text' ], evaluate: ( a, b ) => String( a ?? '' ).toLowerCase().endsWith( String( b ?? '' ).toLowerCase() ) } );
registerOperator( { id: 'not_ends_with', label: 'does not end with', appliesTo: [ 'text' ], evaluate: ( a, b ) => ! String( a ?? '' ).toLowerCase().endsWith( String( b ?? '' ).toLowerCase() ) } );

registerOperator( { id: 'greater_than', label: 'greater than', appliesTo: [ 'number', 'date' ], evaluate: ( a, b ) => compare( a, b ) > 0 } );
registerOperator( { id: 'greater_or_equal', label: 'greater than or equal to', appliesTo: [ 'number', 'date' ], evaluate: ( a, b ) => compare( a, b ) >= 0 } );
registerOperator( { id: 'less_than', label: 'less than', appliesTo: [ 'number', 'date' ], evaluate: ( a, b ) => compare( a, b ) < 0 } );
registerOperator( { id: 'less_or_equal', label: 'less than or equal to', appliesTo: [ 'number', 'date' ], evaluate: ( a, b ) => compare( a, b ) <= 0 } );

registerOperator( {
	id: 'between', label: 'is between', appliesTo: [ 'number', 'date' ],
	evaluate: ( a, range ) => {
		const [ lo, hi ] = Array.isArray( range ) ? range : String( range ?? '' ).split( ',' );
		return compare( a, lo ) >= 0 && compare( a, hi ) <= 0;
	},
} );
registerOperator( {
	id: 'not_between', label: 'is not between', appliesTo: [ 'number', 'date' ],
	evaluate: ( a, range ) => {
		const [ lo, hi ] = Array.isArray( range ) ? range : String( range ?? '' ).split( ',' );
		return ! ( compare( a, lo ) >= 0 && compare( a, hi ) <= 0 );
	},
} );

registerOperator( { id: 'is_empty', label: 'is empty', appliesTo: [ 'text', 'number', 'date', 'list', 'choice' ], evaluate: ( a ) => isEmptyValue( a ) } );
registerOperator( { id: 'is_not_empty', label: 'is not empty', appliesTo: [ 'text', 'number', 'date', 'list', 'choice' ], evaluate: ( a ) => ! isEmptyValue( a ) } );

registerOperator( {
	id: 'in_list', label: 'is one of', appliesTo: [ 'text', 'number', 'choice' ],
	evaluate: ( a, list ) => {
		const items = Array.isArray( list ) ? list : String( list ?? '' ).split( ',' ).map( ( s ) => s.trim() );
		return items.some( ( item ) => 0 === compare( a, item ) );
	},
} );
registerOperator( {
	id: 'not_in_list', label: 'is not one of', appliesTo: [ 'text', 'number', 'choice' ],
	evaluate: ( a, list ) => {
		const items = Array.isArray( list ) ? list : String( list ?? '' ).split( ',' ).map( ( s ) => s.trim() );
		return ! items.some( ( item ) => 0 === compare( a, item ) );
	},
} );

registerOperator( {
	id: 'regex', label: 'matches pattern (regex)', appliesTo: [ 'text' ],
	evaluate: ( a, pattern ) => {
		if ( ! isSafeRegexPattern( pattern ) ) {
			return false;
		}
		try {
			return new RegExp( String( pattern ?? '' ) ).test( String( a ?? '' ) );
		} catch ( e ) {
			return false; // an invalid pattern never matches, rather than throwing mid-evaluation.
		}
	},
} );

registerOperator( { id: 'is_true', label: 'is checked / true', appliesTo: [ 'boolean' ], evaluate: ( a ) => true === a || '1' === a || 'true' === a } );
registerOperator( { id: 'is_false', label: 'is unchecked / false', appliesTo: [ 'boolean' ], evaluate: ( a ) => ! ( true === a || '1' === a || 'true' === a ) } );
