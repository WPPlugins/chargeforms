/**
 * localStorage draft persistence — answers "did the browser tab crash / did
 * I navigate away by accident?", independent of the explicit server save.
 * See ARCHITECTURE.md §8. Namespaced per form id so drafts for different
 * forms (or a brand-new unsaved form) never collide.
 */

function draftKey( formId ) {
	return `chargeforms_draft_${ formId || 'new' }`;
}

export function readDraft( formId ) {
	try {
		const raw = window.localStorage.getItem( draftKey( formId ) );
		return raw ? JSON.parse( raw ) : null;
	} catch ( e ) {
		return null;
	}
}

export function writeDraft( formId, form ) {
	try {
		window.localStorage.setItem( draftKey( formId ), JSON.stringify( { ...form, savedAt: Date.now() } ) );
	} catch ( e ) {
		// Quota exceeded or storage disabled — local draft is a convenience,
		// not the source of truth, so failing silently is correct here.
	}
}

export function clearDraft( formId ) {
	try {
		window.localStorage.removeItem( draftKey( formId ) );
	} catch ( e ) {
		// Same as above — nothing meaningful to recover from.
	}
}
