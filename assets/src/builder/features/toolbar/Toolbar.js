import { useEffect, useRef, useState } from '@wordpress/element';
import { useBuilderStore } from '../../core/store/useBuilderStore';
import Tooltip from '../../shared/tooltip/Tooltip';

/**
 * The top toolbar — extracted from the old App.js's ~150 lines of inline
 * JSX into a real component (ARCHITECTURE.md §7). Rename-modal state stays
 * local here (it's a toolbar-owned UI concern, not document state); title
 * commits go through the store like any other edit.
 */
export default function Toolbar( { formId, title, onRenameCommit, status, isDirty, onSave, adminUrl, previewUrl, isFullscreen, onToggleFullscreen } ) {
	const { undo, redo, canUndo, canRedo } = useBuilderStore();
	const [ copied, setCopied ] = useState( false );
	const [ isRenaming, setIsRenaming ] = useState( false );
	const [ renameDraft, setRenameDraft ] = useState( '' );
	const renameInputRef = useRef( null );

	useEffect( () => {
		if ( isRenaming ) {
			renameInputRef.current?.focus();
			renameInputRef.current?.select();
		}
	}, [ isRenaming ] );

	const openRename = () => {
		setRenameDraft( title );
		setIsRenaming( true );
	};
	const confirmRename = () => {
		if ( renameDraft.trim() ) {
			onRenameCommit( renameDraft.trim() );
		}
		setIsRenaming( false );
	};

	const copyShortcode = () => {
		if ( ! formId ) {
			return;
		}
		const text = `[chargeforms id="${ formId }"]`;
		if ( navigator.clipboard ) {
			navigator.clipboard.writeText( text );
		}
		setCopied( true );
		setTimeout( () => setCopied( false ), 1500 );
	};
	return (
		<>
			<div className="fc-topbar">
				<div className="fc-topbar-main">
					<Tooltip content="Back to all forms">
						<a className="fc-back-link" href={ `${ adminUrl }admin.php?page=chargeforms` } aria-label="Back to all forms">
							<span className="dashicons dashicons-arrow-left-alt2" />
						</a>
					</Tooltip>
					<Tooltip content="Undo (Ctrl/Cmd+Z)">
						<button type="button" className="fc-icon-btn" onClick={ undo } disabled={ ! canUndo } aria-label="Undo">
							<span className="dashicons dashicons-undo" />
						</button>
					</Tooltip>
					<Tooltip content="Redo (Ctrl/Cmd+Shift+Z)">
						<button type="button" className="fc-icon-btn" onClick={ redo } disabled={ ! canRedo } aria-label="Redo">
							<span className="dashicons dashicons-redo" />
						</button>
					</Tooltip>
					<button type="button" className="fc-title-display" onClick={ openRename } title="Rename form">
						<span className="dashicons dashicons-edit" />
						<span className="fc-title-text">{ title }</span>
					</button>
				</div>

				{ formId && (
					<div className="fc-topbar-tabs">
						<span className="is-active">Editor</span>
						<a href={ `${ adminUrl }admin.php?page=chargeforms-form-settings&form_id=${ formId }` }>Settings &amp; Integrations</a>
						<a href={ `${ adminUrl }admin.php?page=chargeforms-entries&form_id=${ formId }` }>Entries</a>
					</div>
				) }

				<div className="fc-topbar-actions">
					{ formId && (
						<div className="fc-topbar-action-group">
							<button type="button" className={ `fc-shortcode-btn${ copied ? ' is-copied' : '' }` } onClick={ copyShortcode } title="Copy shortcode">
								<span className={ `dashicons dashicons-${ copied ? 'yes-alt' : 'clipboard' }` } aria-hidden="true" />
								{ copied ? 'Copied!' : `[chargeforms id="${ formId }"]` }
							</button>
							<a className="fc-preview-btn" href={ previewUrl } target="_blank" rel="noreferrer">
								<span className="dashicons dashicons-visibility" /> Preview &amp; Design
							</a>
						</div>
					) }

					<div className="fc-topbar-action-group">
						{ formId && (
							<Tooltip content="A local draft is saved to this browser as you edit, so a reload here won't lose your work — but it won't follow you to another browser or device until you click Save Form." placement="bottom">
								<span className="fc-autosave-hint" tabIndex={ 0 }>Autosaved to this browser</span>
							</Tooltip>
						) }
						<button type="button" className="fc-save-btn button-primary" onClick={ onSave } disabled={ status === 'saving' }>
							{ status === 'saving' ? 'Saving...' : status === 'saved' ? 'Saved' : 'Save Form' }
							{ isDirty && status !== 'saving' && <span className="fc-save-dirty-dot" aria-label="Unsaved changes" title="Unsaved changes" /> }
						</button>
						<Tooltip content={ isFullscreen ? 'Exit fullscreen' : 'Fullscreen' }>
							<button
								type="button"
								className="fc-icon-btn"
								onClick={ onToggleFullscreen }
								aria-label={ isFullscreen ? 'Exit fullscreen' : 'Fullscreen' }
							>
								<span className={ `dashicons dashicons-${ isFullscreen ? 'fullscreen-exit-alt' : 'fullscreen-alt' }` } />
							</button>
						</Tooltip>
					</div>
				</div>
			</div>

			{ isRenaming && (
				<div className="fc-modal-overlay" onClick={ ( e ) => { if ( e.target === e.currentTarget ) setIsRenaming( false ); } }>
					<div className="fc-modal" role="dialog" aria-modal="true" aria-label="Rename Form" onKeyDown={ ( e ) => { if ( 'Escape' === e.key ) setIsRenaming( false ); } }>
						<div className="fc-modal-head">
							<h2>Rename Form</h2>
							<button type="button" className="fc-icon-btn" onClick={ () => setIsRenaming( false ) } aria-label="Close" title="Close">
								<span className="dashicons dashicons-no-alt" />
							</button>
						</div>
						<label className="fc-modal-field">
							<span>Form Title</span>
							<input
								ref={ renameInputRef }
								type="text"
								value={ renameDraft }
								onChange={ ( e ) => setRenameDraft( e.target.value ) }
								onKeyDown={ ( e ) => { if ( 'Enter' === e.key ) confirmRename(); } }
							/>
						</label>
						<div className="fc-modal-actions">
							<button type="button" className="button" onClick={ () => setIsRenaming( false ) }>Cancel</button>
							<button type="button" className="button-primary" onClick={ confirmRename }>Rename</button>
						</div>
					</div>
				</div>
			) }
		</>
	);
}
