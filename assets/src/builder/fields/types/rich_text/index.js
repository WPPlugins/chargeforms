import { defineFieldModule } from '../../shared/fieldModule';
import RichTextEditor from './RichTextEditor';
import { sanitizeFieldHtml } from '../../../shared/sanitizeHtml';

/** Static rich content, not a visitor input — same rendering model as the existing 'html' field type (CONTENT_TYPES), just authored via a small formatting toolbar instead of hand-written markup. See fields/classifications.js's CONTENT_TYPES doc for why Rich Text needs to join that list (done via NO_CONDITIONAL_TYPES/NO_LABEL_TYPES membership checks in FieldSettings.js/CanvasField.js, which key off field TYPE strings already, so registering this type is enough — no separate list to update). */
function RichTextPreview( { field } ) {
	return field.content
		? <div className="fc-preview-html" dangerouslySetInnerHTML={ { __html: sanitizeFieldHtml( field.content ) } } />
		: <div className="fc-preview-html fc-preview-empty">Rich Text — add content in the settings panel.</div>;
}

export default defineFieldModule( {
	type: 'rich_text',
	meta: { label: 'Rich Text', icon: 'editor-paragraph', group: 'advanced' },
	schemaVersion: 1,
	defaults: () => ( { content: '<p>Start typing…</p>' } ),
	previewRenderer: RichTextPreview,
	settingsRenderer: {
		general: [
			{
				key: 'content',
				render: ( field, set ) => <RichTextEditor key="content" field={ field } set={ set } />,
			},
		],
	},
	frontendRenderer: 'class-shortcode.php render_field_row() case "rich_text" (shares the html-block renderer)',
} );
