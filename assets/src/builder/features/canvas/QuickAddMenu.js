import { useRef, useEffect, useState, createPortal } from '@wordpress/element';
import FieldBrowser from './FieldBrowser';

const POPOVER_WIDTH = 420;
const POPOVER_MAX_HEIGHT = 420;

/**
 * The popover a "+" insert point opens — the reference product's real inserter has no
 * persistent field-palette sidebar at all; every insertion goes through this
 * kind of "+"-triggered modal (the plugin's internal reference-screenshot archive/builder-create-a-form--03.webp:
 * search box, Recent/General/Advanced/Container category pills, icon+label
 * grid). This absorbs what the old always-visible FieldPalette sidebar did
 * (full category browsing) so nothing is lost by retiring that sidebar.
 * The actual browsing UI lives in FieldBrowser.js, shared with the right
 * panel's "Input Fields" tab — this component only owns the popover's own
 * chrome/positioning and its outside-click/Escape-to-close behavior.
 *
 * Positioning matches the reference product's real editor-inserter.vue: it opens BELOW the
 * trigger by default but flips ABOVE when there isn't enough viewport room
 * underneath (the reference product's own `editorInserterPopup()` does the same 2/3-height
 * check against `window` height). ChargeForms previously always opened
 * below via static CSS (`top: calc(100% + 8px)`), so a "+" clicked near the
 * bottom of a tall canvas rendered the 420px popover partly or fully
 * offscreen — a real behavior gap, not just a visual one. `position: fixed`
 * + a portal to `document.body` follows the same reasoning already
 * established by FloatingToolbar.js/ProFieldModal in this file: a
 * container-relative position gets clipped by `.fc-canvas`'s own overflow
 * the instant the popover would need to extend past it.
 */
export default function QuickAddMenu( { anchorEl, onPick, onClose } ) {
	const ref = useRef( null );
	const [ pos, setPos ] = useState( null );

	useEffect( () => {
		if ( ! anchorEl ) {
			return undefined;
		}
		const compute = () => {
			const r = anchorEl.getBoundingClientRect();
			const spaceBelow = window.innerHeight - r.bottom;
			const flip = spaceBelow < POPOVER_MAX_HEIGHT && r.top > spaceBelow;
			let left = r.left + r.width / 2 - POPOVER_WIDTH / 2;
			left = Math.max( 8, Math.min( left, window.innerWidth - POPOVER_WIDTH - 8 ) );
			setPos( {
				left,
				top: flip ? undefined : r.bottom + 8,
				bottom: flip ? window.innerHeight - r.top + 8 : undefined,
			} );
		};
		compute();
		window.addEventListener( 'scroll', compute, true );
		window.addEventListener( 'resize', compute );
		return () => {
			window.removeEventListener( 'scroll', compute, true );
			window.removeEventListener( 'resize', compute );
		};
	}, [ anchorEl ] );

	useEffect( () => {
		function handleClick( e ) {
			// Real bug found live (user report): ProFieldModal (the Pro-lock
			// modal a locked field opens) is portaled straight to
			// document.body — it has to be, to escape this popover's own
			// clipping/transform (see that component's doc comment) — which
			// puts it outside `ref.current`'s DOM subtree even though it's
			// still a React child of this tree. Every click inside it,
			// including the "Upgrade to PRO" link itself, was reaching this
			// handler as an "outside click" and closing the WHOLE popover
			// (unmounting the modal with it) before the link's own
			// navigation could complete — from the user's side, clicking
			// Upgrade to PRO just closed the popover and went nowhere.
			if ( e.target.closest( '.fc-modal-overlay' ) ) {
				return;
			}
			if ( ref.current && ! ref.current.contains( e.target ) && e.target !== anchorEl ) {
				onClose();
			}
		}
		function handleKey( e ) {
			if ( 'Escape' === e.key ) {
				onClose();
			}
		}
		document.addEventListener( 'mousedown', handleClick );
		document.addEventListener( 'keydown', handleKey );
		return () => {
			document.removeEventListener( 'mousedown', handleClick );
			document.removeEventListener( 'keydown', handleKey );
		};
	}, [ onClose, anchorEl ] );

	if ( ! pos ) {
		return null;
	}

	return createPortal(
		<div
			className="fc-quick-add fc-quick-add--floating"
			ref={ ref }
			style={ { left: pos.left, top: pos.top, bottom: pos.bottom, width: POPOVER_WIDTH } }
		>
			<FieldBrowser onPick={ onPick } autoFocus />
		</div>,
		document.body
	);
}
