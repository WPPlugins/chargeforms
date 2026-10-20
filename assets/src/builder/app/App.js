import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { DndContext, DragOverlay } from '@dnd-kit/core';

import { BuilderProvider } from '../core/store/BuilderProvider';
import { useBuilderStore } from '../core/store/useBuilderStore';
import { loadForm, setTitle as setTitleAction, moveField as moveFieldAction, insertFieldAt } from '../core/store/actions';
import { useCanvasDnd } from '../core/dnd/useCanvasDnd';
import { useKeyboardShortcuts } from '../core/keyboard/useKeyboardShortcuts';
import { useAutosave } from '../core/autosave/useAutosave';
import { flattenFields, buildParentIndex, getChildren } from '../core/tree';
import { FIELD_TYPES } from '../fields';
import { lucideIconForType } from '../fields/lucideIcons';
import Icon from '../shared/icon/Icon';
import ToastProvider from '../shared/toast/ToastProvider';
import ToastViewport from '../shared/toast/ToastViewport';
import { useToast } from '../shared/toast/useToast';

import Toolbar from '../features/toolbar/Toolbar';
import DeviceSwitcher from '../features/toolbar/DeviceSwitcher';
import Canvas from '../features/canvas/Canvas';
import FieldSettings from '../features/settings-panel/FieldSettings';
import FloatingToolbar from '../features/canvas/FloatingToolbar';
import SidePanelTabs from '../features/settings-panel/SidePanelTabs';
import FieldBrowser from '../features/canvas/FieldBrowser';
import HistoryPanel from '../features/history/HistoryPanel';

const DEVICE_WIDTHS = { desktop: '720px', tablet: '560px', mobile: '380px' };

/**
 * Composition root — wires BuilderProvider + engine hooks (dnd, keyboard,
 * autosave) into the 4-zone layout. No document-mutation logic lives here
 * directly; everything goes through the store's actions. See
 * ARCHITECTURE.md §2–3. ToastProvider wraps BuilderProvider (not the other
 * way around) since a toast is cross-cutting UI feedback with no
 * dependency on the document store — see ARCHITECTURE.md's Toast +
 * Tooltip Infrastructure section.
 */
export default function App() {
	return (
		<ToastProvider>
			<BuilderProvider>
				<BuilderShell />
			</BuilderProvider>
			<ToastViewport />
		</ToastProvider>
	);
}

function BuilderShell() {
	const initialFormId = window.ChargeFormsConfig?.formId || null;
	const {
		form, selection, select, clearSelection,
		deleteSelection, duplicateSelection, copySelection, pasteClipboard,
		ui, setUi, dispatch, undo, redo, currentSnapshotIndex,
	} = useBuilderStore();

	// Roadmap gap analysis: the Save button previously looked identical
	// whether there were 0 or 50 unsaved edits pending, and gave no lasting
	// signal a user glancing back at the tab later could rely on.
	// currentSnapshotIndex increases by one per edit checkpoint (and
	// decreases on undo), so comparing it against the value it had right
	// after the last successful save is a reliable "has anything actually
	// changed since then" signal — cheaper than diffing the form itself.
	const savedSnapshotIndexRef = useRef( 0 );
	const isDirty = currentSnapshotIndex !== savedSnapshotIndexRef.current;

	const [ formId, setFormId ] = useState( initialFormId );
	const [ status, setStatus ] = useState( initialFormId ? 'loading' : 'idle' );
	const [ errorMessage, setErrorMessage ] = useState( '' );
	// Real bug found live: this used to be a plain const derived from
	// window.ChargeFormsConfig.previewBaseUrl, which is localized ONCE,
	// server-side, at page load — for a brand-new form (initialFormId
	// null) it's hardcoded to '' since no real id/nonce exists yet, and
	// never refreshes after a client-side save creates the form. Real
	// state now, updated by save() via /forms/{id}/preview-url right
	// after a successful create — see save()'s own comment.
	const [ previewUrl, setPreviewUrl ] = useState( window.ChargeFormsConfig?.previewBaseUrl || '' );

	// The right panel's tab bar (the reference product's real "Input Fields" / "Input
	// Customization" / "History" structure — see SidePanelTabs.js). the reference product's
	// own FormEditor.vue auto-switches to "edit" (our "customize") the
	// instant a field is selected/inserted, rather than leaving the user on
	// "Input Fields" looking at a panel that no longer matches what they
	// just clicked — mirrored here via the effect below.
	const [ sidebarTab, setSidebarTab ] = useState( 'fields' );
	useEffect( () => {
		if ( selection.activeId ) {
			setSidebarTab( 'customize' );
		}
	}, [ selection.activeId ] );
	// The `updated_at` this tab last saw (from load, or its own last
	// successful save) — sent back on every save as a precondition so the
	// server can detect a conflicting save from elsewhere in between
	// (roadmap issue #16). A ref, not state: it's write-only bookkeeping
	// for the next save() call, never itself rendered.
	const lastKnownUpdatedAtRef = useRef( null );

	const { recoverableDraft, discardDraft, consumeDraftAfterSave } = useAutosave( formId, form, { enabled: 'loading' !== status } );
	const appliedDraftRef = useRef( false );
	const toast = useToast();

	useEffect( () => {
		if ( ! initialFormId ) {
			return;
		}
		apiFetch( { path: `/chargeforms/v1/forms/${ initialFormId }` } )
			.then( ( loaded ) => {
				lastKnownUpdatedAtRef.current = loaded.updated_at;
				dispatch( loadForm( loaded ) );
				savedSnapshotIndexRef.current = 0;
				setStatus( 'idle' );
			} )
			.catch( ( error ) => {
				setErrorMessage( error.message || 'Could not load this form.' );
				setStatus( 'error' );
			} );
		// Only the initial load — the form is owned by the store after this.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ initialFormId ] );

	/**
	 * Restores a local draft over the server copy — the crash-recovery
	 * mechanism useAutosave built in Milestone 1 finally doing something
	 * with what it detects, rather than just detecting it. Explicit-only:
	 * this is never called automatically, only from the "Restore draft"
	 * button on the recoverable-draft banner below (a stale version of
	 * this comment once described an auto-apply-on-load behavior — that
	 * was corrected to a real confirm-first prompt; a stray reference to
	 * the old design here was a docs bug, not a data-loss bug, since the
	 * only actual call site was always the button). `appliedDraftRef`
	 * makes this a true one-shot: it must never re-fire later and clobber
	 * the user's own further edits just because `recoverableDraft` is
	 * still sitting in state.
	 */
	const restoreDraft = useCallback( () => {
		if ( recoverableDraft && 'idle' === status && ! appliedDraftRef.current ) {
			appliedDraftRef.current = true;
			dispatch( loadForm( recoverableDraft ) );
			discardDraft();
			toast.success( 'Draft restored.' );
		}
	}, [ recoverableDraft, status, dispatch, discardDraft, toast ] );

	// Gap analysis: clicking "Discard" on the recoverable-draft banner
	// previously gave no confirmation the click did anything besides the
	// banner disappearing, which reads as a glitch rather than a
	// completed action.
	const handleDiscardDraft = useCallback( () => {
		discardDraft();
		toast.info( 'Draft discarded.' );
	}, [ discardDraft, toast ] );

	const save = useCallback( async () => {
		try {
			setErrorMessage( '' );
			setStatus( 'saving' );
			const payload = formId
				? { title: form.title, fields: form.fields, expected_updated_at: lastKnownUpdatedAtRef.current }
				: { title: form.title, fields: form.fields };
			const saved = formId
				? await apiFetch( { path: `/chargeforms/v1/forms/${ formId }`, method: 'PUT', data: payload } )
				: await apiFetch( { path: '/chargeforms/v1/forms', method: 'POST', data: payload } );

			lastKnownUpdatedAtRef.current = saved.updated_at;
			// Real bug found live-verifying the topbar against the design bundle:
			// the URL stayed `form_id=new` after a brand-new form's first save
			// (setFormId() only updates React state, never the address bar) —
			// so a refresh or Back press right after that first save created a
			// SECOND new form instead of reopening the one just saved. Only
			// fires on the create path (formId was falsy going into this save);
			// an existing form's URL is already correct.
			if ( ! formId && saved.id ) {
				const url = new URL( window.location.href );
				url.searchParams.set( 'form_id', saved.id );
				window.history.replaceState( null, '', url );
				// Real bug, same root cause as the URL fix above: the
				// server-localized previewUrl is permanently '' for a form
				// that didn't exist yet at page load, since a signed preview
				// URL needs a server-generated nonce and can't be built
				// client-side. Fetch the real one now that the form exists —
				// best-effort: a failure here shouldn't fail the save itself,
				// it would just leave Preview & Design not-yet-working until
				// a manual reload, same as before this fix existed.
				apiFetch( { path: `/chargeforms/v1/forms/${ saved.id }/preview-url` } )
					.then( ( res ) => {
						if ( res?.preview_url ) {
							setPreviewUrl( res.preview_url );
						}
					} )
					.catch( () => {} );
			}
			setFormId( saved.id );
			consumeDraftAfterSave();
			savedSnapshotIndexRef.current = currentSnapshotIndex;
			setStatus( 'saved' );
			toast.success( 'Form saved.' );
			setTimeout( () => setStatus( 'idle' ), 1500 );
		} catch ( error ) {
			// A conflicting save from elsewhere (roadmap issue #16) gets its
			// own message rather than the generic save-failure one — this
			// isn't "something went wrong," it's "someone else's changes are
			// now on the server and yours haven't been saved over them."
			const isConflict = 'chargeforms_save_conflict' === error.code;
			const message = isConflict ? error.message : ( error.message || 'Could not save this form.' );
			setErrorMessage( message );
			setStatus( 'error' );
			// The save button's own error state (setErrorMessage) is easy to
			// miss if it isn't in the user's current viewport (e.g. they're
			// scrolled deep into a long form's settings panel) — a toast
			// surfaces the same failure wherever they're actually looking,
			// same reasoning as the draft restore/discard toasts just above.
			toast.error( message );
		}
	}, [ form, formId, consumeDraftAfterSave, currentSnapshotIndex, toast ] );

	const dnd = useCanvasDnd( { fields: form.fields, dispatch, select } );

	/**
	 * Moves the selection to the previous/next node in document order (a
	 * depth-first flatten of the whole tree — see core/tree.js's
	 * flattenFields) and moves real DOM focus there too, via the
	 * `data-field-id` attribute every CanvasField carries — a keyboard user
	 * arrowing through the canvas should see the same focus ring a mouse
	 * user sees on hover/select, not just a change in the settings panel
	 * with no visible on-canvas indicator of where they are.
	 */
	const moveSelection = useCallback( ( delta ) => {
		// Only hijack arrow keys while keyboard focus is actually inside the
		// canvas — otherwise Up/Down would steal normal page scrolling any
		// time nothing happens to be an <input> (focus on the Save button,
		// nothing focused at all, focus in the WP admin chrome, etc). Returns
		// whether it actually navigated, so the caller only preventDefault()s
		// when it did.
		if ( ! document.activeElement?.closest( '.fc-canvas' ) ) {
			return false;
		}
		const flat = flattenFields( form.fields );
		if ( ! flat.length ) {
			return false;
		}
		const currentIndex = flat.findIndex( ( f ) => f.id === selection.activeId );
		const nextIndex = -1 === currentIndex
			? ( delta > 0 ? 0 : flat.length - 1 )
			: Math.max( 0, Math.min( flat.length - 1, currentIndex + delta ) );
		const nextId = flat[ nextIndex ].id;
		select( nextId, { focusSettings: false } );
		document.querySelector( `[data-field-id="${ nextId }"]` )?.focus();
		return true;
	}, [ form.fields, selection.activeId, select ] );

	/**
	 * Keyboard alternative to drag-and-drop reordering (Alt+ArrowUp/Down —
	 * see roadmap issue #22): swaps the selected field with its previous/
	 * next sibling under the SAME parent, using the same moveField() tree
	 * op the DnD drag-end handler dispatches (core/dnd/useCanvasDnd.js).
	 * Reparenting (moving a field into a different container) has no
	 * keyboard equivalent yet — this covers same-level reordering, the
	 * most common authoring action. No-ops silently at either end of the
	 * sibling list, same convention as moveSelection() above.
	 */
	const moveSelected = useCallback( ( delta ) => {
		if ( ! document.activeElement?.closest( '.fc-canvas' ) ) {
			return false;
		}
		const id = selection.activeId;
		if ( ! id ) {
			return false;
		}
		const parentId = buildParentIndex( form.fields ).get( id ) ?? null;
		const siblings = getChildren( form.fields, parentId );
		const currentIndex = siblings.findIndex( ( f ) => f.id === id );
		const nextIndex = currentIndex + delta;
		if ( -1 === currentIndex || nextIndex < 0 || nextIndex >= siblings.length ) {
			return false;
		}
		dispatch( moveFieldAction( id, parentId, nextIndex ) );
		document.querySelector( `[data-field-id="${ id }"]` )?.focus();
		return true;
	}, [ form.fields, selection.activeId, dispatch ] );

	useKeyboardShortcuts( {
		undo,
		redo,
		save,
		duplicateSelected: duplicateSelection,
		deleteSelected: deleteSelection,
		copySelected: copySelection,
		pasteClipboard,
		deselect: clearSelection,
		selectPrevious: ( e ) => { if ( moveSelection( -1 ) ) e.preventDefault(); },
		selectNext: ( e ) => { if ( moveSelection( 1 ) ) e.preventDefault(); },
		moveSelectedUp: ( e ) => { if ( moveSelected( -1 ) ) e.preventDefault(); },
		moveSelectedDown: ( e ) => { if ( moveSelected( 1 ) ) e.preventDefault(); },
	} );

	const adminUrl = window.ChargeFormsConfig?.adminUrl || '';

	if ( 'loading' === status ) {
		// A skeleton mirroring the real shell's own proportions
		// (--fcb-topbar-height, --fcb-side-panel-width) reads as faster
		// than a bare spinner — it shows the SHAPE of what's arriving,
		// not just "something is happening." `role="status"` +
		// `aria-live="polite"` carry the accessible announcement; the
		// skeleton blocks themselves are `aria-hidden` since they convey
		// nothing a screen reader needs beyond "still loading."
		return (
			<div className={ `fc-app${ ui.isFullscreen ? ' is-fullscreen' : '' }` } role="status" aria-live="polite">
				<span className="screen-reader-text">Loading form…</span>
				<div className="fc-app-skeleton" aria-hidden="true">
					<div className="fc-skeleton-topbar">
						<span className="fc-skeleton-block" />
						<span className="fc-skeleton-block" />
						<span className="fc-skeleton-block" />
					</div>
					<div className="fc-skeleton-body">
						<div className="fc-skeleton-canvas">
							<span className="fc-skeleton-block" />
							<span className="fc-skeleton-block" />
							<span className="fc-skeleton-block" />
						</div>
						<div className="fc-skeleton-panel">
							<span className="fc-skeleton-block" />
							<span className="fc-skeleton-block" />
							<span className="fc-skeleton-block" />
							<span className="fc-skeleton-block" />
						</div>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className={ `fc-app${ ui.isFullscreen ? ' is-fullscreen' : '' }` }>
			{ errorMessage && <div className="fc-builder-alert" role="alert">{ errorMessage }</div> }
			{ recoverableDraft && ! appliedDraftRef.current && 'idle' === status && (
				<div className="fc-builder-alert fc-builder-alert-draft" role="status">
					<span>Unsaved local draft found.</span>
					<button type="button" onClick={ restoreDraft }>Restore draft</button>
					<button type="button" onClick={ handleDiscardDraft }>Discard</button>
				</div>
			) }
			<Toolbar
				formId={ formId }
				title={ form.title }
				onRenameCommit={ ( next ) => dispatch( setTitleAction( next ) ) }
				status={ status }
				isDirty={ isDirty }
				onSave={ save }
				adminUrl={ adminUrl }
				previewUrl={ previewUrl }
				isFullscreen={ ui.isFullscreen }
				onToggleFullscreen={ () => setUi( ( u ) => ( { isFullscreen: ! u.isFullscreen } ) ) }
			/>

			<DndContext
				sensors={ dnd.sensors }
				collisionDetection={ dnd.collisionDetection }
				accessibility={ { announcements: dnd.announcements } }
				onDragStart={ dnd.handleDragStart }
				onDragEnd={ dnd.handleDragEnd }
				onDragCancel={ dnd.handleDragCancel }
			>
				<div className="fc-builder-grid">
					<div className="fc-canvas-column">
						<DeviceSwitcher />
						<div className={ `fc-canvas-frame is-${ ui.device }` } style={ { '--fc-preview-width': DEVICE_WIDTHS[ ui.device ] } }>
							<Canvas />
						</div>
					</div>

					<div className="fc-side-panel">
						<SidePanelTabs active={ sidebarTab } onChange={ setSidebarTab } hasFields={ form.fields.length > 0 } />
						<div className="fc-side-panel-body">
							{ 'fields' === sidebarTab && (
								<FieldBrowser
									className="fc-field-browser-tab"
									onPick={ ( type ) => {
										const result = dispatch( insertFieldAt( type, form.fields.length ) );
										select( result.lastAddedId );
									} }
								/>
							) }
							{ 'customize' === sidebarTab && (
								selection.activeId ? (
									<FieldSettings />
								) : (
									<div className="fc-settings fc-settings-empty">
										<div className="fc-panel-kicker">Properties</div>
										<h3>No field selected</h3>
										<p>Select a field on the canvas to edit its labels, placeholder, validation, layout, and conditional logic here.</p>
									</div>
								)
							) }
							{ 'history' === sidebarTab && <HistoryPanel /> }
						</div>
					</div>
				</div>

				<DragOverlay dropAnimation={ { duration: 150 } }>
					{ dnd.activeDrag?.kind === 'palette' && ( () => {
						const def = FIELD_TYPES.find( ( f ) => f.type === dnd.activeDrag.fieldType );
						return def ? (
							<div className="fc-drag-ghost">
								<Icon name={ lucideIconForType( def.type ) } size={ 16 } /> { def.label }
							</div>
						) : null;
					} )() }
					{ dnd.activeDrag?.kind === 'field' && (
						<div className="fc-drag-ghost">
							<span className="dashicons dashicons-move" /> { dnd.activeDrag.field.label || dnd.activeDrag.field.type }
						</div>
					) }
				</DragOverlay>
			</DndContext>

			{ ! dnd.activeDrag && <FloatingToolbar /> }
		</div>
	);
}
