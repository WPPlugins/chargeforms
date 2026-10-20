import { useEffect, useLayoutEffect, useRef, useState } from '@wordpress/element';
import { useBuilderStore } from '../../core/store/useBuilderStore';
import { flattenFields, buildParentIndex } from '../../core/tree';
import Icon from '../../shared/icon/Icon';
import Tooltip from '../../shared/tooltip/Tooltip';

/**
 * Appears above the active selection whenever something's selected.
 * A single selected field gets the full Copy/Paste/Duplicate/Settings/
 * Delete bar; a Shift-click multi-selection swaps to the design's own
 * 4-action set instead — Duplicate/Group in Container/Hide/Delete (see
 * design_handoff_chargeforms's Interactions doc: "Shift-click fields →
 * Multi-select. Dark action bar appears: Duplicate, Group in Container,
 * Hide, Delete."). Positioned with `position: fixed` in real viewport
 * coordinates (not relative to the scrollable canvas frame) specifically
 * to sidestep overflow-clipping — a container-relative absolute position
 * would get cut off the instant the canvas frame scrolls the selected
 * field near its own edge.
 */
export default function FloatingToolbar() {
	const { selection, select, copySelection, pasteClipboard, duplicateSelection, groupSelection, hideSelection, deleteSelection, clipboard, form } = useBuilderStore();
	const [ rect, setRect ] = useState( null );
	const rootRef = useRef( null );

	/**
	 * Defensive backstop: if one of this toolbar's own buttons is focused
	 * right as we're about to remove ourselves (selection cleared, or our
	 * anchor field vanished — e.g. Undo right after Duplicate), blur it
	 * explicitly instead of trusting the browser to land focus somewhere
	 * harmless on removal. Done here (right before the `setRect(null)`
	 * that triggers the unmount) rather than in an unmount cleanup, which
	 * runs after the DOM node — and whatever focus the browser already
	 * reassigned — are gone.
	 */
	const blurIfFocused = () => {
		if ( rootRef.current?.contains( document.activeElement ) ) {
			document.activeElement.blur();
		}
	};

	useEffect( () => {
		// Every field has an "add a field here" insert point directly above
		// it in the DOM (Canvas.js wraps each as `.fc-canvas-slot > insert
		// point, then field`), and that insert point reveals itself on
		// `.fc-canvas-slot:hover` — which the field's own hover state also
		// triggers, since they share the same slot. So the instant the
		// floating toolbar renders 10px above a field the user just clicked
		// (mouse still resting on it), the insert point pops up directly
		// underneath the toolbar. Rather than guess a pixel threshold, mark
		// that specific insert point as covered so it stays hidden while
		// the toolbar occupies its space — restored the moment the toolbar
		// moves off it.
		let coveredDropline = null;
		const uncover = () => {
			coveredDropline?.classList.remove( 'is-toolbar-covered' );
			coveredDropline = null;
		};

		if ( ! selection.activeId ) {
			blurIfFocused();
			setRect( null );
			return undefined;
		}

		const update = () => {
			uncover();
			const el = document.querySelector( `[data-field-id="${ selection.activeId }"]` );
			if ( ! el ) {
				blurIfFocused();
				setRect( null );
				return;
			}
			const r = el.getBoundingClientRect();
			// Above the field is the default, but there isn't always room. A
			// fixed "near the viewport top" threshold (the original ~52px
			// check) missed a real case found during the responsive audit:
			// at narrower widths the device-preview switcher (Desktop/Tablet/
			// Mobile) sits directly above the canvas, and a field selected
			// near the top of the canvas had its toolbar render ON TOP of
			// that switcher — confirmed overlapping via getBoundingClientRect
			// (toolbar top/bottom 267–311 vs switcher's 260–298 at 1024px).
			// Measuring clearance against the switcher's own bottom edge
			// (when present) fixes the actual cause instead of guessing a
			// bigger constant that would still break at some other width.
			const deviceToggle = document.querySelector( '.fc-device-toggle' );
			const clearanceFloor = deviceToggle ? deviceToggle.getBoundingClientRect().bottom : 0;
			const flip = r.top < clearanceFloor + 46;
			if ( ! flip ) {
				const dropline = el.closest( '.fc-canvas-slot' )?.querySelector( ':scope > .fc-canvas-dropline' );
				if ( dropline ) {
					dropline.classList.add( 'is-toolbar-covered' );
					coveredDropline = dropline;
				}
			}
			setRect( { top: flip ? r.bottom : r.top, left: r.left + r.width / 2, flip } );
		};

		update();
		window.addEventListener( 'scroll', update, true );
		window.addEventListener( 'resize', update );
		return () => {
			window.removeEventListener( 'scroll', update, true );
			window.removeEventListener( 'resize', update );
			uncover();
		};
		// `form` is a dependency on purpose: editing the selected field's
		// settings (e.g. a longer label wrapping to two lines) can change
		// its height, which has to re-run the measurement — not just
		// scroll/resize.
	}, [ selection.activeId, form ] );

	/**
	 * `rect.left` anchors the toolbar's horizontal *center* on the selected
	 * field (see the CSS's `translate(-50%, ...)`), which is correct until
	 * the field itself sits close enough to a viewport edge that half the
	 * toolbar's real rendered width — 9 buttons wide for a single-selection
	 * bar — would go off-screen. That's a real case at the narrow widths
	 * the responsive audit targets (390–480px), not just a hypothetical:
	 * a field spanning nearly the full canvas width has its center only
	 * ~195px from the left edge, well inside the toolbar's own half-width.
	 * Measured after paint (so it accounts for however many buttons this
	 * selection actually renders) and applied as a small corrective shift
	 * layered on top of the existing -50% centering, rather than changing
	 * the anchor math itself.
	 */
	useLayoutEffect( () => {
		if ( ! rect || ! rootRef.current ) {
			return;
		}
		const el = rootRef.current;
		el.style.setProperty( '--fc-toolbar-shift', '0px' );
		const box = el.getBoundingClientRect();
		const margin = 8;
		let correction = 0;
		if ( box.left < margin ) {
			correction = margin - box.left;
		} else if ( box.right > window.innerWidth - margin ) {
			correction = ( window.innerWidth - margin ) - box.right;
		}
		if ( correction ) {
			el.style.setProperty( '--fc-toolbar-shift', `${ correction }px` );
		}
	}, [ rect ] );

	if ( ! rect || ! selection.activeId ) {
		return null;
	}

	const count = selection.selectedIds.length;
	// Locked is a per-instance capability (FieldSettings.js's "Locked"
	// toggle) — a locked field can still be selected/copied/pasted around,
	// but not duplicated or deleted from here, matching the same intent
	// CanvasField.js's disabled drag handle already protects. Checked
	// against every currently selected field, not just the active one —
	// duplicateSelection/deleteSelection act on the whole selection.
	const selectedFields = flattenFields( form.fields ).filter( ( f ) => selection.selectedIds.includes( f.id ) );
	const isLocked = selectedFields.some( ( f ) => f.isLocked );

	if ( count > 1 ) {
		// Group in Container only works on same-parent siblings (see
		// builderReducer.js's GROUP_FIELDS case) — disabled rather than
		// silently no-op'ing when the selection spans more than one parent.
		const parentIndex = buildParentIndex( form.fields );
		const parentIds = new Set( selection.selectedIds.map( ( id ) => parentIndex.get( id ) ?? null ) );
		const canGroup = 1 === parentIds.size;
		const allHidden = selectedFields.every( ( f ) => f.isHidden );

		return (
			<div ref={ rootRef } className={ `fc-floating-toolbar is-multi${ rect.flip ? ' is-flipped' : '' }` } style={ { top: rect.top, left: rect.left } } role="toolbar" aria-label="Selected fields actions">
				<span className="fc-floating-toolbar-count">{ count } selected</span>
				<Tooltip content={ isLocked ? 'Locked' : 'Duplicate (Ctrl/Cmd+D)' }>
					<button type="button" onClick={ duplicateSelection } disabled={ isLocked } aria-label={ isLocked ? 'Locked' : 'Duplicate' }>
						<Icon name="copy-plus" size={ 15 } />
					</button>
				</Tooltip>
				<Tooltip content={ canGroup ? 'Group in Container' : 'Group in Container (selection must share one parent)' }>
					<button type="button" onClick={ groupSelection } disabled={ ! canGroup } aria-label="Group in Container">
						<Icon name="box-select" size={ 15 } />
					</button>
				</Tooltip>
				<Tooltip content={ allHidden ? 'Unhide from visitors' : 'Hide from visitors' }>
					<button type="button" onClick={ () => hideSelection( ! allHidden ) } aria-label={ allHidden ? 'Unhide' : 'Hide' }>
						<Icon name={ allHidden ? 'eye' : 'eye-off' } size={ 15 } />
					</button>
				</Tooltip>
				<span className="fc-floating-toolbar-sep" aria-hidden="true" />
				<Tooltip content={ isLocked ? 'Locked' : 'Delete (Del)' }>
					<button type="button" onClick={ deleteSelection } disabled={ isLocked } aria-label={ isLocked ? 'Locked' : 'Delete' }>
						<Icon name="trash-2" size={ 15 } />
					</button>
				</Tooltip>
			</div>
		);
	}

	return (
		<div ref={ rootRef } className={ `fc-floating-toolbar${ rect.flip ? ' is-flipped' : '' }` } style={ { top: rect.top, left: rect.left } } role="toolbar" aria-label="Selected field actions">
			<Tooltip content="Copy (Ctrl/Cmd+C)">
				<button type="button" onClick={ copySelection } aria-label="Copy">
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<rect x="9" y="9" width="12" height="12" rx="2" />
						<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
					</svg>
				</button>
			</Tooltip>
			<Tooltip content="Paste (Ctrl/Cmd+V)">
				<button type="button" onClick={ pasteClipboard } disabled={ ! clipboard?.length } aria-label="Paste">
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<rect x="8" y="2" width="8" height="4" rx="1" />
						<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
					</svg>
				</button>
			</Tooltip>
			<Tooltip content={ isLocked ? 'Locked' : 'Duplicate (Ctrl/Cmd+D)' }>
				<button type="button" onClick={ duplicateSelection } disabled={ isLocked } aria-label={ isLocked ? 'Locked' : 'Duplicate' }>
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<rect x="3" y="3" width="18" height="18" rx="3" />
						<path d="M12 8v8M8 12h8" />
					</svg>
				</button>
			</Tooltip>
			<span className="fc-floating-toolbar-sep" aria-hidden="true" />
			<Tooltip content="Settings">
				<button type="button" onClick={ () => select( selection.activeId ) } aria-label="Field settings">
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<circle cx="12" cy="12" r="3" />
						<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
					</svg>
				</button>
			</Tooltip>
			<Tooltip content={ isLocked ? 'Locked' : 'Delete (Del)' }>
				<button type="button" onClick={ deleteSelection } disabled={ isLocked } aria-label={ isLocked ? 'Locked' : 'Delete' }>
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6h14Z" />
					</svg>
				</button>
			</Tooltip>
		</div>
	);
}
