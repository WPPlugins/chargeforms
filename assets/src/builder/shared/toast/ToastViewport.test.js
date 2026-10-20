import { render, screen, act, fireEvent } from '@testing-library/react';
import ToastProvider from './ToastProvider';
import ToastViewport from './ToastViewport';
import { useToast } from './useToast';

/** A tiny harness component so tests can trigger toast() calls from inside the provider tree, then assert on what ToastViewport rendered. Captures the hook's return value into the module-scoped `capturedToast` rather than reaching for a global, so it resets cleanly per test. */
let capturedToast = null;
function Harness() {
	capturedToast = useToast();
	return null;
}

function renderViewport() {
	return render(
		<ToastProvider>
			<Harness />
			<ToastViewport />
		</ToastProvider>
	);
}

beforeEach( () => {
	jest.useFakeTimers();
} );
afterEach( () => {
	act( () => jest.runOnlyPendingTimers() );
	jest.useRealTimers();
	capturedToast = null;
} );

describe( 'ToastViewport', () => {
	it( 'renders nothing when the queue is empty', () => {
		renderViewport();
		expect( screen.queryByRole( 'status' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
	} );

	it( 'renders a success toast with role="status" (the polite live region)', () => {
		renderViewport();
		act( () => capturedToast.success( 'Draft restored.' ) );
		expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Draft restored.' );
	} );

	it( 'renders an error toast with role="alert" (the assertive live region)', () => {
		renderViewport();
		act( () => capturedToast.error( 'Could not save this form.' ) );
		expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'Could not save this form.' );
	} );

	it( 'auto-dismisses a success toast after its duration elapses', () => {
		renderViewport();
		act( () => capturedToast.success( 'bye soon', { duration: 1000 } ) );
		expect( screen.getByRole( 'status' ) ).toBeInTheDocument();
		act( () => jest.advanceTimersByTime( 1000 ) );
		expect( screen.queryByRole( 'status' ) ).not.toBeInTheDocument();
	} );

	it( 'never auto-dismisses a sticky (duration: null) toast', () => {
		renderViewport();
		act( () => capturedToast.error( 'stays put' ) );
		act( () => jest.advanceTimersByTime( 60000 ) );
		expect( screen.getByRole( 'alert' ) ).toBeInTheDocument();
	} );

	it( 'pausing on hover (mouseenter) prevents the toast from auto-dismissing on schedule', () => {
		renderViewport();
		act( () => capturedToast.success( 'hover me', { duration: 1000 } ) );
		const toastEl = screen.getByRole( 'status' );
		fireEvent.mouseEnter( toastEl );
		act( () => jest.advanceTimersByTime( 1000 ) );
		expect( screen.getByRole( 'status' ) ).toBeInTheDocument();
	} );

	it( 'resuming after mouseleave re-arms the remaining time, not a fresh full duration', () => {
		renderViewport();
		act( () => capturedToast.success( 'resume me', { duration: 1000 } ) );
		const toastEl = screen.getByRole( 'status' );

		act( () => jest.advanceTimersByTime( 700 ) ); // 700ms elapsed, 300ms remaining
		fireEvent.mouseEnter( toastEl );
		act( () => jest.advanceTimersByTime( 5000 ) ); // paused — nothing should happen no matter how long
		expect( screen.getByRole( 'status' ) ).toBeInTheDocument();

		fireEvent.mouseLeave( toastEl );
		act( () => jest.advanceTimersByTime( 299 ) );
		expect( screen.getByRole( 'status' ) ).toBeInTheDocument(); // not yet — 1ms of the remaining 300ms left
		act( () => jest.advanceTimersByTime( 1 ) );
		expect( screen.queryByRole( 'status' ) ).not.toBeInTheDocument();
	} );

	it( 'clicking the dismiss button removes that toast immediately', () => {
		renderViewport();
		act( () => capturedToast.info( 'dismiss me' ) );
		fireEvent.click( screen.getByRole( 'button', { name: /dismiss notification/i } ) );
		expect( screen.queryByText( 'dismiss me' ) ).not.toBeInTheDocument();
	} );

	it( 'pressing Escape while a toast has focus dismisses it', () => {
		renderViewport();
		act( () => capturedToast.info( 'escape me' ) );
		const toastEl = screen.getByRole( 'status' );
		fireEvent.keyDown( toastEl, { key: 'Escape' } );
		expect( screen.queryByText( 'escape me' ) ).not.toBeInTheDocument();
	} );

	it( 'stacks multiple simultaneous toasts, most recent last in document order', () => {
		renderViewport();
		act( () => capturedToast.success( 'first' ) );
		act( () => capturedToast.success( 'second' ) );
		const items = screen.getAllByRole( 'status' );
		expect( items.map( ( el ) => el.textContent ) ).toEqual( [
			expect.stringContaining( 'first' ),
			expect.stringContaining( 'second' ),
		] );
	} );
} );
