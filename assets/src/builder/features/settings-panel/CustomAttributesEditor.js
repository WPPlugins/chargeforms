import Tooltip from '../../shared/tooltip/Tooltip';

/**
 * Milestone 5 — arbitrary key/value HTML attribute pairs on a field's
 * rendered input (Developer settings). Stored as `field.customAttributes:
 * Array<{key,value}>` rather than an object, so the array form can hold a
 * blank in-progress row while it's being typed without a key collision
 * silently dropping it.
 */
export default function CustomAttributesEditor( { field, set } ) {
	const rows = field.customAttributes || [];

	const updateRow = ( index, patch ) => {
		const next = rows.map( ( row, i ) => ( i === index ? { ...row, ...patch } : row ) );
		set( 'customAttributes', next );
	};
	const removeRow = ( index ) => set( 'customAttributes', rows.filter( ( _, i ) => i !== index ) );
	const addRow = () => set( 'customAttributes', [ ...rows, { key: '', value: '' } ] );

	return (
		<div className="fc-settings-row">
			<span>Custom Attributes</span>
			{ rows.map( ( row, i ) => (
				<div className="fc-attr-row" key={ i }>
					<input type="text" aria-label="Attribute name" placeholder="attribute" value={ row.key } onChange={ ( e ) => updateRow( i, { key: e.target.value } ) } />
					<input type="text" aria-label="Attribute value" placeholder="value" value={ row.value } onChange={ ( e ) => updateRow( i, { value: e.target.value } ) } />
					<Tooltip content="Remove">
						<button type="button" className="fc-attr-row-remove" onClick={ () => removeRow( i ) } aria-label="Remove attribute">
							<span className="dashicons dashicons-no-alt" />
						</button>
					</Tooltip>
				</div>
			) ) }
			<button type="button" className="fc-attr-add" onClick={ addRow }>
				<span className="dashicons dashicons-plus-alt2" /> Add Attribute
			</button>
		</div>
	);
}
