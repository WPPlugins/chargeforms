import { defineFieldModule } from '../../shared/fieldModule';

/** Closes the specific gap noted in FEATURE_STATUS.md: Date and Time exist as separate fields but not combined — a real HTML5 datetime-local input, same native-control approach the existing Date/Time fields already use. */
function DateTimePreview() {
	return <input type="datetime-local" disabled />;
}

export default defineFieldModule( {
	type: 'datetime',
	meta: { label: 'Date & Time', icon: 'clock', group: 'general' },
	schemaVersion: 1,
	defaults: () => ( {} ),
	previewRenderer: DateTimePreview,
	settingsRenderer: {},
	frontendRenderer: 'class-shortcode.php render_field() case "datetime"',
} );
