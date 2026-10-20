import Tooltip from '../../../shared/tooltip/Tooltip';

/** Label/image-URL pairs, add/remove rows — mirrors the pattern CustomAttributesEditor.js already established for array-of-object field settings. */
export default function ImageChoiceOptionsEditor( { field, set } ) {
	const options = field.imageOptions || [];

	const updateRow = ( index, patch ) => {
		set( 'imageOptions', options.map( ( row, i ) => ( i === index ? { ...row, ...patch } : row ) ) );
	};
	const removeRow = ( index ) => set( 'imageOptions', options.filter( ( _, i ) => i !== index ) );
	const addRow = () => set( 'imageOptions', [ ...options, { label: `Option ${ options.length + 1 }`, image: '' } ] );

	return (
		<div className="fc-settings-row">
			<span>Choices</span>
			{ options.map( ( row, i ) => (
				<div className="fc-attr-row" key={ i }>
					<input type="text" aria-label="Choice label" placeholder="Label" value={ row.label } onChange={ ( e ) => updateRow( i, { label: e.target.value } ) } />
					<input type="text" aria-label="Choice image URL" placeholder="Image URL" value={ row.image } onChange={ ( e ) => updateRow( i, { image: e.target.value } ) } />
					<Tooltip content="Remove">
						<button type="button" className="fc-attr-row-remove" onClick={ () => removeRow( i ) } aria-label="Remove choice">
							<span className="dashicons dashicons-no-alt" />
						</button>
					</Tooltip>
				</div>
			) ) }
			<button type="button" className="fc-attr-add" onClick={ addRow }>
				<span className="dashicons dashicons-plus-alt2" /> Add Choice
			</button>
		</div>
	);
}
