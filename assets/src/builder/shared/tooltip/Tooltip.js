import { useEffect, useLayoutEffect, useId, useRef, useState } from '@wordpress/element';
import { computeTooltipPosition } from './computeTooltipPosition';

const SHOW_DELAY_MS = 400;

/**
 * `<Tooltip content="Undo (Ctrl/Cmd+Z)"><button>…</button></Tooltip>` —
 * the one way any feature attaches a one-line explanation to a control,
 * replacing bare `title` attributes (a native browser tooltip: inconsistent
 * styling/delay across browsers, and — the actual accessibility problem —
 * many screen readers don't reliably announce `title` at all). This
 * component wires `aria-describedby` to real DOM content instead, which
 * is announced reliably, and shows on keyboard focus as well as hover so
 * a keyboard-only user gets the same information a mouse user does.
 *
 * The trigger is wrapped in a `<span style="display:contents">` rather
 * than cloning the child element — cloning would need to merge any
 * existing onMouseEnter/onFocus/ref the child already carries (easy to
 * get subtly wrong and silently clobber a handler); a wrapper span holds
 * this component's own listeners and never touches the child's own props
 * at all. `display: contents` keeps the wrapper invisible to layout, so
 * it doesn't affect flex/grid positioning of the trigger among its
 * siblings (e.g. Toolbar.js's `.fc-topbar-action-group`).
 *
 * Positioning follows the same hand-rolled viewport-rect approach
 * FloatingToolbar.js already established (ARCHITECTURE.md) rather than a
 * new positioning-library dependency — see computeTooltipPosition.js.
 */
export default function Tooltip( { content, placement = 'top', children, disabled = false } ) {
	const [ open, setOpen ] = useState( false );
	const [ coords, setCoords ] = useState( null );
	const wrapperRef = useRef( null );
	const bubbleRef = useRef( null );
	const showTimerRef = useRef( null );
	const id = useId();

	const clearShowTimer = () => {
		if ( showTimerRef.current ) {
			clearTimeout( showTimerRef.current );
			showTimerRef.current = null;
		}
	};

	const show = ( delay ) => {
		if ( disabled || ! content ) {
			return;
		}
		clearShowTimer();
		if ( 0 === delay ) {
			setOpen( true );
			return;
		}
		showTimerRef.current = setTimeout( () => setOpen( true ), delay );
	};
	const hide = () => {
		clearShowTimer();
		setOpen( false );
	};

	useEffect( () => clearShowTimer, [] );

	// Runs before paint (unlike useEffect) so the bubble is measured and
	// repositioned from its default off-screen coordinates without a
	// visible flash at the wrong spot.
	useLayoutEffect( () => {
		if ( ! open || ! wrapperRef.current || ! bubbleRef.current ) {
			return;
		}
		const triggerEl = wrapperRef.current.firstElementChild || wrapperRef.current;
		const triggerRect = triggerEl.getBoundingClientRect();
		const bubbleRect = bubbleRef.current.getBoundingClientRect();
		setCoords( computeTooltipPosition(
			triggerRect,
			{ width: bubbleRect.width, height: bubbleRect.height },
			{ width: window.innerWidth, height: window.innerHeight },
			placement
		) );
	}, [ open, placement, content ] );

	// Tooltips are short-lived (on-screen a few seconds at most); closing on
	// scroll rather than continuously re-tracking position on every scroll
	// event matches how native browser tooltips already behave, and avoids
	// an extra per-instance scroll listener staying attached for the
	// tooltip's full open duration.
	useEffect( () => {
		if ( ! open ) {
			return undefined;
		}
		const onScroll = () => hide();
		window.addEventListener( 'scroll', onScroll, true );
		return () => window.removeEventListener( 'scroll', onScroll, true );
	}, [ open ] );

	return (
		<>
			<span
				ref={ wrapperRef }
				style={ { display: 'contents' } }
				onMouseEnter={ () => show( SHOW_DELAY_MS ) }
				onMouseLeave={ hide }
				onFocus={ () => show( 0 ) }
				onBlur={ hide }
				onKeyDown={ ( e ) => { if ( 'Escape' === e.key ) hide(); } }
				aria-describedby={ open ? id : undefined }
			>
				{ children }
			</span>
			{ open && content && (
				<div
					ref={ bubbleRef }
					id={ id }
					role="tooltip"
					className={ `fc-tooltip${ coords ? ` is-${ coords.placement }` : ' is-measuring' }` }
					style={ coords ? { top: coords.top, left: coords.left } : { top: -9999, left: -9999 } }
				>
					{ content }
				</div>
			) }
		</>
	);
}
