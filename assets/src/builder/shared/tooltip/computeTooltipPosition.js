/**
 * Pure viewport-coordinate placement math — no DOM reads inside this
 * function itself, just plain rect arithmetic, so it's directly unit
 * testable without rendering anything (mirrors why toastReducer.js is
 * split out from ToastViewport.js the same way). The caller supplies the
 * measured rects; this only decides where the tooltip goes.
 *
 * Tries `preferred` first, flips to the opposite side if there isn't room
 * in the viewport, then clamps the cross-axis so the tooltip never runs
 * off-screen — the same "flip if clipped, otherwise trust the preferred
 * side" shape FloatingToolbar.js already uses for its own placement
 * (ARCHITECTURE.md's "Floating context toolbar" section), reused here
 * instead of pulling in a positioning library for a second, inconsistent
 * approach.
 *
 * @param {{top:number,left:number,width:number,height:number}} triggerRect getBoundingClientRect() of the trigger element
 * @param {{width:number,height:number}} tooltipSize measured tooltip size
 * @param {{width:number,height:number}} viewport window.innerWidth/innerHeight
 * @param {'top'|'bottom'|'left'|'right'} preferred
 * @param {number} gap px between trigger and tooltip
 * @param {number} margin px minimum distance kept from the viewport edge
 */
export function computeTooltipPosition( triggerRect, tooltipSize, viewport, preferred = 'top', gap = 8, margin = 8 ) {
	const fitsAbove = triggerRect.top - tooltipSize.height - gap >= margin;
	const fitsBelow = triggerRect.top + triggerRect.height + tooltipSize.height + gap <= viewport.height - margin;
	const fitsLeft = triggerRect.left - tooltipSize.width - gap >= margin;
	const fitsRight = triggerRect.left + triggerRect.width + tooltipSize.width + gap <= viewport.width - margin;

	let placement = preferred;
	if ( 'top' === preferred && ! fitsAbove && fitsBelow ) {
		placement = 'bottom';
	} else if ( 'bottom' === preferred && ! fitsBelow && fitsAbove ) {
		placement = 'top';
	} else if ( 'left' === preferred && ! fitsLeft && fitsRight ) {
		placement = 'right';
	} else if ( 'right' === preferred && ! fitsRight && fitsLeft ) {
		placement = 'left';
	}

	const clamp = ( value, size, viewportSize ) => Math.min( Math.max( value, margin ), viewportSize - size - margin );

	let top;
	let left;

	if ( 'top' === placement || 'bottom' === placement ) {
		top = 'top' === placement
			? triggerRect.top - tooltipSize.height - gap
			: triggerRect.top + triggerRect.height + gap;
		left = clamp( triggerRect.left + triggerRect.width / 2 - tooltipSize.width / 2, tooltipSize.width, viewport.width );
	} else {
		left = 'left' === placement
			? triggerRect.left - tooltipSize.width - gap
			: triggerRect.left + triggerRect.width + gap;
		top = clamp( triggerRect.top + triggerRect.height / 2 - tooltipSize.height / 2, tooltipSize.height, viewport.height );
	}

	// Top/bottom placements can still clip vertically off either edge on a
	// very short viewport (e.g. a small embedded iframe) — clamp same as
	// the cross axis rather than letting the tooltip render off-screen.
	if ( 'top' === placement || 'bottom' === placement ) {
		top = Math.min( Math.max( top, margin ), viewport.height - tooltipSize.height - margin );
	} else {
		left = Math.min( Math.max( left, margin ), viewport.width - tooltipSize.width - margin );
	}

	return { top, left, placement };
}
