import { computeTooltipPosition } from './computeTooltipPosition';

const viewport = { width: 1000, height: 800 };
const tooltipSize = { width: 100, height: 30 };

describe( 'computeTooltipPosition', () => {
	it( 'places above the trigger when preferred is "top" and there is room', () => {
		const trigger = { top: 400, left: 400, width: 40, height: 20 };
		const result = computeTooltipPosition( trigger, tooltipSize, viewport, 'top' );
		expect( result.placement ).toBe( 'top' );
		expect( result.top ).toBe( trigger.top - tooltipSize.height - 8 );
	} );

	it( 'flips to "bottom" when "top" is preferred but the trigger is near the top edge', () => {
		const trigger = { top: 10, left: 400, width: 40, height: 20 };
		const result = computeTooltipPosition( trigger, tooltipSize, viewport, 'top' );
		expect( result.placement ).toBe( 'bottom' );
		expect( result.top ).toBe( trigger.top + trigger.height + 8 );
	} );

	it( 'flips to "top" when "bottom" is preferred but the trigger is near the bottom edge', () => {
		const trigger = { top: 790, left: 400, width: 40, height: 20 };
		const result = computeTooltipPosition( trigger, tooltipSize, viewport, 'bottom' );
		expect( result.placement ).toBe( 'top' );
	} );

	it( 'flips "left" to "right" when there is no room on the left', () => {
		const trigger = { top: 400, left: 5, width: 40, height: 20 };
		const result = computeTooltipPosition( trigger, tooltipSize, viewport, 'left' );
		expect( result.placement ).toBe( 'right' );
	} );

	it( 'flips "right" to "left" when there is no room on the right', () => {
		const trigger = { top: 400, left: 950, width: 40, height: 20 };
		const result = computeTooltipPosition( trigger, tooltipSize, viewport, 'right' );
		expect( result.placement ).toBe( 'left' );
	} );

	it( 'clamps horizontally so a top-placed tooltip never runs off the left edge', () => {
		const trigger = { top: 400, left: 0, width: 10, height: 20 };
		const result = computeTooltipPosition( trigger, tooltipSize, viewport, 'top' );
		expect( result.left ).toBeGreaterThanOrEqual( 8 );
	} );

	it( 'clamps horizontally so a top-placed tooltip never runs off the right edge', () => {
		const trigger = { top: 400, left: 995, width: 10, height: 20 };
		const result = computeTooltipPosition( trigger, tooltipSize, viewport, 'top' );
		expect( result.left + tooltipSize.width ).toBeLessThanOrEqual( viewport.width - 8 );
	} );

	it( 'stays centered on the trigger when there is ample room on all sides', () => {
		const trigger = { top: 400, left: 400, width: 40, height: 20 };
		const result = computeTooltipPosition( trigger, tooltipSize, viewport, 'top' );
		expect( result.left ).toBe( trigger.left + trigger.width / 2 - tooltipSize.width / 2 );
	} );

	it( 'never returns a negative top or left', () => {
		const trigger = { top: 2, left: 2, width: 5, height: 5 };
		const result = computeTooltipPosition( trigger, tooltipSize, viewport, 'top' );
		expect( result.top ).toBeGreaterThanOrEqual( 0 );
		expect( result.left ).toBeGreaterThanOrEqual( 0 );
	} );
} );
