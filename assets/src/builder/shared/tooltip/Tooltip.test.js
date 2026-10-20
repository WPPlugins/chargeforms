import { render, screen, act, fireEvent } from '@testing-library/react';
import Tooltip from './Tooltip';

/** jsdom's getBoundingClientRect() always returns all-zeroes — real enough for computeTooltipPosition.test.js's own dedicated unit tests, but Tooltip.js also measures window.innerWidth/innerHeight, which jsdom does provide real (if small) defaults for, so no further mocking is needed here; these tests assert on show/hide behavior and wiring, not exact pixel output (that's computeTooltipPosition.test.js's job). */

beforeEach( () => {
	jest.useFakeTimers();
} );
afterEach( () => {
	act( () => jest.runOnlyPendingTimers() );
	jest.useRealTimers();
} );

describe( 'Tooltip', () => {
	it( 'does not render the bubble before any interaction', () => {
		render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
	} );

	it( 'shows after the hover delay elapses on mouseenter', () => {
		render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		fireEvent.mouseEnter( screen.getByRole( 'button' ) );
		expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
		act( () => jest.advanceTimersByTime( 400 ) );
		expect( screen.getByRole( 'tooltip' ) ).toHaveTextContent( 'Undo' );
	} );

	it( 'does NOT show before the hover delay has elapsed', () => {
		render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		fireEvent.mouseEnter( screen.getByRole( 'button' ) );
		act( () => jest.advanceTimersByTime( 399 ) );
		expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
	} );

	it( 'shows immediately (no delay) on keyboard focus — a keyboard user should not wait longer than a mouse user', () => {
		render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		fireEvent.focus( screen.getByRole( 'button' ) );
		expect( screen.getByRole( 'tooltip' ) ).toHaveTextContent( 'Undo' );
	} );

	it( 'hides on mouseleave', () => {
		render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		fireEvent.mouseEnter( screen.getByRole( 'button' ) );
		act( () => jest.advanceTimersByTime( 400 ) );
		expect( screen.getByRole( 'tooltip' ) ).toBeInTheDocument();
		fireEvent.mouseLeave( screen.getByRole( 'button' ) );
		expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
	} );

	it( 'hides on blur', () => {
		render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		fireEvent.focus( screen.getByRole( 'button' ) );
		expect( screen.getByRole( 'tooltip' ) ).toBeInTheDocument();
		fireEvent.blur( screen.getByRole( 'button' ) );
		expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
	} );

	it( 'hides on Escape', () => {
		render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		fireEvent.focus( screen.getByRole( 'button' ) );
		expect( screen.getByRole( 'tooltip' ) ).toBeInTheDocument();
		fireEvent.keyDown( screen.getByRole( 'button' ), { key: 'Escape' } );
		expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
	} );

	it( 'never shows when disabled', () => {
		render( <Tooltip content="Undo" disabled><button>Undo</button></Tooltip> );
		fireEvent.focus( screen.getByRole( 'button' ) );
		expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
	} );

	it( 'never shows for empty content', () => {
		render( <Tooltip content=""><button>Undo</button></Tooltip> );
		fireEvent.focus( screen.getByRole( 'button' ) );
		expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
	} );

	it( 'wires aria-describedby on the trigger wrapper to the open tooltip\'s id', () => {
		render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		fireEvent.focus( screen.getByRole( 'button' ) );
		const tooltip = screen.getByRole( 'tooltip' );
		const describedBy = screen.getByRole( 'button' ).parentElement.getAttribute( 'aria-describedby' );
		expect( describedBy ).toBe( tooltip.id );
	} );

	it( 'renders text content safely (no HTML injection) since children/content are plain React text', () => {
		render( <Tooltip content={ '<img src=x onerror=alert(1)>' }><button>Undo</button></Tooltip> );
		fireEvent.focus( screen.getByRole( 'button' ) );
		const tooltip = screen.getByRole( 'tooltip' );
		expect( tooltip.querySelector( 'img' ) ).toBeNull();
		expect( tooltip.textContent ).toContain( '<img src=x onerror=alert(1)>' );
	} );

	it( 'closes on scroll while open', () => {
		render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		fireEvent.focus( screen.getByRole( 'button' ) );
		expect( screen.getByRole( 'tooltip' ) ).toBeInTheDocument();
		fireEvent.scroll( window );
		expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
	} );

	it( 'cleans up its show-delay timer on unmount without throwing', () => {
		const { unmount } = render( <Tooltip content="Undo"><button>Undo</button></Tooltip> );
		fireEvent.mouseEnter( screen.getByRole( 'button' ) );
		expect( () => unmount() ).not.toThrow();
		// If the timer weren't cleared, advancing time after unmount would
		// call setState on an unmounted component and React would warn/throw.
		expect( () => act( () => jest.advanceTimersByTime( 400 ) ) ).not.toThrow();
	} );
} );
