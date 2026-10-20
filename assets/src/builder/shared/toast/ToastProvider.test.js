import { renderHook, act } from '@testing-library/react';
import ToastProvider from './ToastProvider';
import { useToast } from './useToast';

const wrapper = ( { children } ) => <ToastProvider>{ children }</ToastProvider>;

describe( 'useToast() outside a provider', () => {
	it( 'throws a clear error instead of silently no-op-ing', () => {
		// Swallow the expected React error-boundary console.error noise for this one case.
		const spy = jest.spyOn( console, 'error' ).mockImplementation( () => {} );
		expect( () => renderHook( () => useToast() ) ).toThrow( /ToastProvider/ );
		spy.mockRestore();
	} );
} );

describe( 'useToast()', () => {
	it( 'success()/error()/warning()/info() each add a toast of the matching type', () => {
		const { result } = renderHook( () => useToast(), { wrapper } );

		act( () => { result.current.success( 'ok' ); } );
		act( () => { result.current.error( 'bad' ); } );
		act( () => { result.current.warning( 'careful' ); } );
		act( () => { result.current.info( 'fyi' ); } );

		const types = result.current.toasts.map( ( t ) => t.type );
		const messages = result.current.toasts.map( ( t ) => t.message );
		expect( types ).toEqual( [ 'success', 'error', 'warning', 'info' ] );
		expect( messages ).toEqual( [ 'ok', 'bad', 'careful', 'fyi' ] );
	} );

	it( 'error() defaults to sticky (duration null) — a message that needs reading should not vanish on its own', () => {
		const { result } = renderHook( () => useToast(), { wrapper } );
		act( () => { result.current.error( 'bad' ); } );
		expect( result.current.toasts[ 0 ].duration ).toBeNull();
	} );

	it( 'success()/info()/warning() default to a real (non-null) auto-dismiss duration', () => {
		const { result } = renderHook( () => useToast(), { wrapper } );
		act( () => { result.current.success( 'ok' ); } );
		act( () => { result.current.info( 'fyi' ); } );
		act( () => { result.current.warning( 'careful' ); } );
		result.current.toasts.forEach( ( t ) => expect( typeof t.duration ).toBe( 'number' ) );
	} );

	it( 'an explicit duration option overrides the per-type default', () => {
		const { result } = renderHook( () => useToast(), { wrapper } );
		act( () => { result.current.error( 'bad', { duration: 1234 } ); } );
		expect( result.current.toasts[ 0 ].duration ).toBe( 1234 );
	} );

	it( 'dismiss(id) removes exactly that toast', () => {
		const { result } = renderHook( () => useToast(), { wrapper } );
		let firstId;
		act( () => { firstId = result.current.success( 'one' ); } );
		act( () => { result.current.success( 'two' ); } );
		act( () => { result.current.dismiss( firstId ); } );
		expect( result.current.toasts.map( ( t ) => t.message ) ).toEqual( [ 'two' ] );
	} );

	it( 'dismissAll() clears every toast', () => {
		const { result } = renderHook( () => useToast(), { wrapper } );
		act( () => { result.current.success( 'one' ); } );
		act( () => { result.current.error( 'two' ); } );
		act( () => { result.current.dismissAll(); } );
		expect( result.current.toasts ).toEqual( [] );
	} );

	it( 'each call returns the new toast\'s id', () => {
		const { result } = renderHook( () => useToast(), { wrapper } );
		let id;
		act( () => { id = result.current.success( 'ok' ); } );
		expect( typeof id ).toBe( 'string' );
		expect( result.current.toasts[ 0 ].id ).toBe( id );
	} );
} );
