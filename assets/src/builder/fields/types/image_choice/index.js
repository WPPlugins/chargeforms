import { defineFieldModule } from '../../shared/fieldModule';
import ImageChoiceOptionsEditor from './ImageChoiceOptionsEditor';

/** Non-interactive canvas preview — a real radiogroup/checkbox-group of image tiles, matching how the existing radio/checkbox-group previews (FieldPreview.js) use disabled native inputs for keyboard/AT semantics rather than div-built fakes. */
function ImageChoicePreview( { field } ) {
	const options = field.imageOptions?.length ? field.imageOptions : [ { label: 'Option 1', image: '' }, { label: 'Option 2', image: '' } ];
	const inputType = field.multiple ? 'checkbox' : 'radio';
	return (
		<div className="fc-preview-image-choice">
			{ options.map( ( opt, i ) => (
				<label key={ i } className="fc-preview-image-choice-item">
					<input type={ inputType } disabled />
					<span className="fc-preview-image-choice-thumb">
						{ opt.image
							? <img src={ opt.image } alt="" />
							: <span className="dashicons dashicons-format-image" /> }
					</span>
					<span>{ opt.label }</span>
				</label>
			) ) }
		</div>
	);
}

export default defineFieldModule( {
	type: 'image_choice',
	meta: { label: 'Image Choice', icon: 'format-gallery', group: 'choice' },
	schemaVersion: 1,
	defaults: () => ( {
		imageOptions: [ { label: 'Option 1', image: '' }, { label: 'Option 2', image: '' } ],
		multiple: false,
	} ),
	previewRenderer: ImageChoicePreview,
	settingsRenderer: {
		general: [
			{
				key: 'multiple',
				render: ( field, set ) => (
					<label className="fc-settings-row fc-settings-row-inline" key="multiple">
						<input type="checkbox" checked={ !! field.multiple } onChange={ ( e ) => set( 'multiple', e.target.checked ) } />
						<span>Allow Multiple Selections</span>
					</label>
				),
			},
			{
				key: 'imageOptions',
				render: ( field, set ) => <ImageChoiceOptionsEditor key="imageOptions" field={ field } set={ set } />,
			},
		],
	},
	frontendRenderer: 'class-shortcode.php render_field() case "image_choice"',
} );
