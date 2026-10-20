import { useEffect, useRef, useState } from '@wordpress/element';
import { readDraft, writeDraft, clearDraft } from './draftStorage';

const DEBOUNCE_MS = 800;

/**
 * Debounced local-draft persistence for the current form. Separate from
 * (and unrelated to) the explicit "Save Form" server call — see
 * ARCHITECTURE.md §8. Returns crash-recovery info on mount so a future
 * milestone can surface a "Restore unsaved changes?" prompt; this
 * milestone ships the mechanism, not that UI.
 */
export function useAutosave( formId, form, { enabled = true } = {} ) {
	const [ recoverableDraft, setRecoverableDraft ] = useState( null );
	const timerRef = useRef( null );
	const skipNextRef = useRef( true ); // don't write a draft for the very first render (the form we just loaded)

	useEffect( () => {
		const draft = readDraft( formId );
		if ( draft && Array.isArray( draft.fields ) ) {
			setRecoverableDraft( draft );
		}
		skipNextRef.current = true;
		// Only re-check when the form we're editing changes identity, not on every field edit.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ formId ] );

	useEffect( () => {
		if ( ! enabled ) {
			return undefined;
		}
		if ( skipNextRef.current ) {
			skipNextRef.current = false;
			return undefined;
		}
		clearTimeout( timerRef.current );
		timerRef.current = setTimeout( () => writeDraft( formId, form ), DEBOUNCE_MS );
		return () => clearTimeout( timerRef.current );
	}, [ formId, form, enabled ] );

	const discardDraft = () => {
		clearDraft( formId );
		setRecoverableDraft( null );
	};

	const consumeDraftAfterSave = () => clearDraft( formId );

	return { recoverableDraft, discardDraft, consumeDraftAfterSave };
}
