import { useState } from '@wordpress/element';
import { FIELD_TYPES, GROUP_LABELS } from '../../fields';
import { lucideIconForType } from '../../fields/lucideIcons';
import Icon from '../../shared/icon/Icon';

/** The "Recent" tab's seed before any real usage exists. */
const QUICK_ADD_TYPES = [ 'name', 'email', 'text', 'textarea', 'number', 'phone', 'select', 'checkbox', 'radio', 'date' ];

const RECENT_STORAGE_KEY = 'chargeforms_builder_recent_fields';
const MAX_RECENT = 10;

function readRecent() {
	try {
		const stored = JSON.parse( window.localStorage.getItem( RECENT_STORAGE_KEY ) || '[]' );
		return Array.isArray( stored ) ? stored : [];
	} catch ( e ) {
		return [];
	}
}

export function pushRecent( type ) {
	try {
		const current = readRecent().filter( ( t ) => t !== type );
		current.unshift( type );
		window.localStorage.setItem( RECENT_STORAGE_KEY, JSON.stringify( current.slice( 0, MAX_RECENT ) ) );
	} catch ( e ) {
		// localStorage unavailable (private browsing, quota) — Recent tab just falls back to the seed list, not fatal.
	}
}

/**
 * The search + category-tabs + grid browsing UI shared by the "+" popover
 * (QuickAddMenu.js) and the right panel's "Input Fields" tab
 * (the plugin's internal reference-screenshot archive/builder-create-a-form--03.webp) — same data,
 * same Recent-tracking, two different chrome/positioning wrappers around it
 * rather than two copies of the same logic.
 */
export default function FieldBrowser( { onPick, autoFocus, className } ) {
	const [ search, setSearch ] = useState( '' );
	const [ activeGroup, setActiveGroup ] = useState( 'recent' );
	const handlePick = ( field ) => {
		pushRecent( field.type );
		onPick( field.type );
	};

	const term = search.trim().toLowerCase();
	// Genuinely unbuilt fields stay out of the palette until they have a
	// complete render, validation, and storage path.
	const selectable = FIELD_TYPES.filter( ( f ) => ! f.locked && ! f.paletteHidden );

	let results;
	if ( term ) {
		results = selectable.filter( ( f ) => f.label.toLowerCase().includes( term ) || f.type.includes( term ) );
	} else if ( 'recent' === activeGroup ) {
		const recentTypes = readRecent();
		const fromHistory = recentTypes.map( ( type ) => selectable.find( ( f ) => f.type === type ) ).filter( Boolean );
		results = fromHistory.length ? fromHistory : QUICK_ADD_TYPES.map( ( type ) => selectable.find( ( f ) => f.type === type ) ).filter( Boolean );
	} else {
		results = selectable.filter( ( f ) => f.group === activeGroup );
	}

	const groupKeys = [ 'recent', ...Object.keys( GROUP_LABELS ) ];

	return (
		<div className={ className || '' }>
			<div className="fc-quick-add-search">
				<span className="fc-search-icon" aria-hidden="true">
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<circle cx="11" cy="11" r="7" />
						<path d="m20 20-3.5-3.5" />
					</svg>
				</span>
				<input
					// eslint-disable-next-line jsx-a11y/no-autofocus
					autoFocus={ !! autoFocus }
					type="text"
					placeholder="Search for a field…"
					value={ search }
					onChange={ ( e ) => setSearch( e.target.value ) }
				/>
			</div>
			{ ! term && (
				<div className="fc-quick-add-tabs" aria-label="Field categories">
					{ groupKeys.map( ( group ) => (
						<button
							type="button"
							key={ group }
							className={ activeGroup === group ? 'is-active' : '' }
							aria-pressed={ activeGroup === group }
							onClick={ () => setActiveGroup( group ) }
						>
							{ group === 'recent' ? 'Recent' : GROUP_LABELS[ group ].replace( ' Fields', '' ) }
						</button>
					) ) }
				</div>
			) }
			<div className="fc-quick-add-grid">
				{ results.length === 0 && <p className="fc-quick-add-empty">No fields match "{ search }".</p> }
				{ results.map( ( f ) => (
					<button
						type="button"
						key={ f.type }
						className="fc-quick-add-item"
						onClick={ () => handlePick( f ) }
						aria-label={ f.label }
					>
						<span className="fc-quick-add-item-icon">
							<Icon name={ lucideIconForType( f.type ) } size={ 17 } />
						</span>
						<span>{ f.label }</span>
					</button>
				) ) }
			</div>
		</div>
	);
}
