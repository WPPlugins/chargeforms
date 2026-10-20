import { toastReducer, initialToastState, genToastId, MAX_VISIBLE_TOASTS } from './toastReducer';

const toast = ( id, overrides = {} ) => ( { id, type: 'info', message: `msg-${ id }`, duration: 4000, ...overrides } );

describe( 'toastReducer', () => {
	it( 'starts empty', () => {
		expect( initialToastState ).toEqual( { toasts: [] } );
	} );

	it( 'ADD_TOAST appends to the queue', () => {
		const state = toastReducer( initialToastState, { type: 'ADD_TOAST', toast: toast( 'a' ) } );
		expect( state.toasts ).toHaveLength( 1 );
		expect( state.toasts[ 0 ].id ).toBe( 'a' );
	} );

	it( 'ADD_TOAST preserves insertion order across multiple adds', () => {
		let state = initialToastState;
		state = toastReducer( state, { type: 'ADD_TOAST', toast: toast( 'a' ) } );
		state = toastReducer( state, { type: 'ADD_TOAST', toast: toast( 'b' ) } );
		expect( state.toasts.map( ( t ) => t.id ) ).toEqual( [ 'a', 'b' ] );
	} );

	it( 'caps the queue at MAX_VISIBLE_TOASTS, dropping the OLDEST first (FIFO)', () => {
		let state = initialToastState;
		const ids = [];
		for ( let i = 0; i < MAX_VISIBLE_TOASTS + 3; i++ ) {
			const id = `t${ i }`;
			ids.push( id );
			state = toastReducer( state, { type: 'ADD_TOAST', toast: toast( id ) } );
		}
		expect( state.toasts ).toHaveLength( MAX_VISIBLE_TOASTS );
		// The surviving toasts are the MOST RECENT ones, in original order.
		expect( state.toasts.map( ( t ) => t.id ) ).toEqual( ids.slice( -MAX_VISIBLE_TOASTS ) );
	} );

	it( 'DISMISS_TOAST removes only the matching id', () => {
		let state = initialToastState;
		state = toastReducer( state, { type: 'ADD_TOAST', toast: toast( 'a' ) } );
		state = toastReducer( state, { type: 'ADD_TOAST', toast: toast( 'b' ) } );
		state = toastReducer( state, { type: 'DISMISS_TOAST', id: 'a' } );
		expect( state.toasts.map( ( t ) => t.id ) ).toEqual( [ 'b' ] );
	} );

	it( 'DISMISS_TOAST for a non-existent id is a safe no-op', () => {
		const state = toastReducer( initialToastState, { type: 'ADD_TOAST', toast: toast( 'a' ) } );
		const next = toastReducer( state, { type: 'DISMISS_TOAST', id: 'does-not-exist' } );
		expect( next.toasts ).toHaveLength( 1 );
	} );

	it( 'DISMISS_ALL empties the queue', () => {
		let state = initialToastState;
		state = toastReducer( state, { type: 'ADD_TOAST', toast: toast( 'a' ) } );
		state = toastReducer( state, { type: 'ADD_TOAST', toast: toast( 'b' ) } );
		state = toastReducer( state, { type: 'DISMISS_ALL' } );
		expect( state.toasts ).toEqual( [] );
	} );

	it( 'an unknown action type returns the same state reference (no accidental mutation)', () => {
		const state = toastReducer( initialToastState, { type: 'ADD_TOAST', toast: toast( 'a' ) } );
		const next = toastReducer( state, { type: 'SOMETHING_ELSE' } );
		expect( next ).toBe( state );
	} );
} );

describe( 'genToastId', () => {
	it( 'produces a string starting with the t_ prefix', () => {
		expect( genToastId() ).toMatch( /^t_/ );
	} );

	it( 'produces different ids across calls', () => {
		const ids = new Set( Array.from( { length: 50 }, () => genToastId() ) );
		expect( ids.size ).toBe( 50 );
	} );
} );
