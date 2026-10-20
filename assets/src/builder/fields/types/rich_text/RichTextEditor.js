import { useRef } from '@wordpress/element';
import Tooltip from '../../../shared/tooltip/Tooltip';

/**
 * A minimal formatting toolbar over a plain <textarea> — wraps the current
 * selection in the matching HTML tag rather than using contentEditable/
 * document.execCommand, which are unreliable across browsers for this kind
 * of small embedded editor. Real HTML in, real HTML out — same storage
 * shape (`field.content`) the existing Custom HTML/Terms/GDPR/Consent
 * fields already use (see fields/classifications.js's CONTENT_TYPES).
 */
export default function RichTextEditor( { field, set } ) {
	const ref = useRef( null );

	const wrapSelection = ( before, after = before ) => {
		const el = ref.current;
		if ( ! el ) {
			return;
		}
		const { selectionStart, selectionEnd, value } = el;
		const selected = value.slice( selectionStart, selectionEnd );
		const next = value.slice( 0, selectionStart ) + before + selected + after + value.slice( selectionEnd );
		set( 'content', next );
		requestAnimationFrame( () => {
			el.focus();
			el.setSelectionRange( selectionStart + before.length, selectionEnd + before.length );
		} );
	};

	return (
		<div className="fc-richtext-editor">
			<div className="fc-richtext-toolbar">
				<Tooltip content="Bold">
					<button type="button" onClick={ () => wrapSelection( '<strong>', '</strong>' ) } aria-label="Bold"><strong>B</strong></button>
				</Tooltip>
				<Tooltip content="Italic">
					<button type="button" onClick={ () => wrapSelection( '<em>', '</em>' ) } aria-label="Italic"><em>I</em></button>
				</Tooltip>
				<Tooltip content="Link">
					<button type="button" onClick={ () => wrapSelection( '<a href="#">', '</a>' ) } aria-label="Link"><span className="dashicons dashicons-admin-links" aria-hidden="true" /></button>
				</Tooltip>
				<Tooltip content="Bulleted List">
					<button type="button" onClick={ () => wrapSelection( '<ul>\n\t<li>', '</li>\n</ul>' ) } aria-label="Bulleted List">•</button>
				</Tooltip>
			</div>
			<textarea
				ref={ ref }
				className="fc-richtext-textarea"
				value={ field.content || '' }
				onChange={ ( e ) => set( 'content', e.target.value ) }
				rows={ 8 }
			/>
		</div>
	);
}
