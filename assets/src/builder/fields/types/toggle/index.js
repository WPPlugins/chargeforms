import { defineFieldModule } from '../../shared/fieldModule';

/** Non-interactive canvas preview — a real <input type="checkbox"> under a switch-shaped label, so keyboard/screen-reader semantics come from the native control rather than a div-built fake toggle. */
function TogglePreview( { field } ) {
	return (
		<label className="fc-preview-toggle">
			<input type="checkbox" disabled checked={ !! field.default } readOnly />
			<span className="fc-preview-toggle-track"><span className="fc-preview-toggle-thumb" /></span>
			<span className="fc-preview-toggle-label">{ field.default ? ( field.onLabel || 'Yes' ) : ( field.offLabel || 'No' ) }</span>
		</label>
	);
}

export default defineFieldModule( {
	type: 'toggle',
	meta: { label: 'Toggle', icon: 'controls-repeat', group: 'choice' },
	schemaVersion: 1,
	defaults: () => ( { onLabel: 'Yes', offLabel: 'No', default: false } ),
	previewRenderer: TogglePreview,
	settingsRenderer: {
		general: [
			{
				key: 'onLabel',
				render: ( field, set ) => (
					<label className="fc-settings-row" key="onLabel">
						<span>On Label</span>
						<input type="text" value={ field.onLabel || '' } onChange={ ( e ) => set( 'onLabel', e.target.value ) } />
					</label>
				),
			},
			{
				key: 'offLabel',
				render: ( field, set ) => (
					<label className="fc-settings-row" key="offLabel">
						<span>Off Label</span>
						<input type="text" value={ field.offLabel || '' } onChange={ ( e ) => set( 'offLabel', e.target.value ) } />
					</label>
				),
			},
			{
				key: 'default',
				render: ( field, set ) => (
					<label className="fc-settings-row fc-settings-row-inline" key="default">
						<input type="checkbox" checked={ !! field.default } onChange={ ( e ) => set( 'default', e.target.checked ) } />
						<span>Checked by Default</span>
					</label>
				),
			},
		],
	},
	frontendRenderer: 'class-shortcode.php render_field() case "toggle"',
} );
