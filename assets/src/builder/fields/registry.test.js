import { registerFieldType, getFieldType, getAllFieldTypes, FIELD_TYPES } from './registry';

describe( 'field-type registry', () => {
	it( 'registerFieldType() requires a type', () => {
		expect( () => registerFieldType( {} ) ).toThrow( 'definition.type is required' );
		expect( () => registerFieldType( null ) ).toThrow( 'definition.type is required' );
	} );

	it( 'getFieldType() finds a registered type by its own type key', () => {
		registerFieldType( { type: 'test_alpha', label: 'Alpha', icon: 'star', group: 'general' } );
		expect( getFieldType( 'test_alpha' ) ).toEqual( { type: 'test_alpha', label: 'Alpha', icon: 'star', group: 'general' } );
	} );

	it( 'getAllFieldTypes() returns a COPY, not the live array — mutating the result can never corrupt the registry', () => {
		const before = getAllFieldTypes().length;
		const snapshot = getAllFieldTypes();
		snapshot.push( { type: 'should_not_register', label: 'x', icon: 'x', group: 'general' } );
		expect( getAllFieldTypes().length ).toBe( before );
		expect( getFieldType( 'should_not_register' ) ).toBeUndefined();
	} );

	/**
	 * The actual bug this file exists to guard against: a real-world add-on
	 * script imports `FIELD_TYPES` once, then registers a NEW type sometime
	 * later — e.g. ChargeForms Bookings' builder-field.js, enqueued as a
	 * dependent of this exact bundle so it always executes after every
	 * consumer (FieldBrowser, CanvasField, App, ...) has already imported
	 * this binding. If FIELD_TYPES were a snapshot array built once at
	 * import time, the add-on's field would register into the Map
	 * correctly and still never appear anywhere that reads FIELD_TYPES —
	 * which is exactly what happened before this fix. It must be the same
	 * object reference before and after a later registration.
	 */
	it( 'FIELD_TYPES reflects a registration made AFTER the binding was first imported, without re-importing', () => {
		const capturedBeforeRegistration = FIELD_TYPES;

		expect( capturedBeforeRegistration.some( ( f ) => 'test_beta' === f.type ) ).toBe( false );

		registerFieldType( { type: 'test_beta', label: 'Beta', icon: 'star', group: 'advanced' } );

		// Same reference captured before the registration — proving this
		// isn't just "a fresh import would see it," which a snapshot-based
		// implementation would also pass.
		expect( capturedBeforeRegistration ).toBe( FIELD_TYPES );
		expect( capturedBeforeRegistration.some( ( f ) => 'test_beta' === f.type ) ).toBe( true );
	} );

	it( 'a real component reading FIELD_TYPES.filter() at render time — not caching the result — sees a type registered by a later-executing add-on script', () => {
		// Simulates FieldBrowser.js's own `const selectable = FIELD_TYPES.filter(...)`,
		// evaluated fresh on every render call, exactly as a function
		// component body does — not memoized against a stale dependency list.
		const renderSelectable = () => FIELD_TYPES.filter( ( f ) => ! f.locked && ! f.paletteHidden );

		const firstRender = renderSelectable();
		expect( firstRender.some( ( f ) => 'test_gamma' === f.type ) ).toBe( false );

		registerFieldType( { type: 'test_gamma', label: 'Gamma', icon: 'star', group: 'advanced' } );

		const secondRender = renderSelectable();
		expect( secondRender.some( ( f ) => 'test_gamma' === f.type ) ).toBe( true );
	} );

	it( 'registering the same type twice replaces it in place rather than appending a duplicate', () => {
		registerFieldType( { type: 'test_delta', label: 'Delta v1', icon: 'star', group: 'general' } );
		const countAfterFirst = FIELD_TYPES.filter( ( f ) => 'test_delta' === f.type ).length;

		registerFieldType( { type: 'test_delta', label: 'Delta v2', icon: 'star', group: 'general' } );
		const matches = FIELD_TYPES.filter( ( f ) => 'test_delta' === f.type );

		expect( countAfterFirst ).toBe( 1 );
		expect( matches ).toHaveLength( 1 );
		expect( matches[ 0 ].label ).toBe( 'Delta v2' );
	} );

	it( 'built-in types (e.g. "name") are present in FIELD_TYPES from the start', () => {
		expect( FIELD_TYPES.some( ( f ) => 'name' === f.type ) ).toBe( true );
	} );
} );
