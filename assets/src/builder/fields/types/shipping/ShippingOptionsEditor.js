import Tooltip from '../../../shared/tooltip/Tooltip';

export default function ShippingOptionsEditor( { field, set } ) {
	const options = field.shippingOptions || [];

	const updateRow = ( index, patch ) => {
		set( 'shippingOptions', options.map( ( row, i ) => ( i === index ? { ...row, ...patch } : row ) ) );
	};
	const removeRow = ( index ) => set( 'shippingOptions', options.filter( ( _, i ) => i !== index ) );
	const addRow = () => set( 'shippingOptions', [ ...options, { label: 'Standard', cost: 0 } ] );

	return (
		<div className="fc-settings-row">
			<span>Shipping Methods</span>
			{ options.map( ( row, i ) => (
				<div className="fc-attr-row" key={ i }>
					<input type="text" aria-label="Shipping method label" placeholder="Label" value={ row.label } onChange={ ( e ) => updateRow( i, { label: e.target.value } ) } />
					<input type="number" min="0" step="0.01" aria-label="Shipping method cost" placeholder="Cost" value={ row.cost } onChange={ ( e ) => updateRow( i, { cost: parseFloat( e.target.value ) || 0 } ) } />
					<Tooltip content="Remove">
						<button type="button" className="fc-attr-row-remove" onClick={ () => removeRow( i ) } aria-label="Remove shipping method">
							<span className="dashicons dashicons-no-alt" />
						</button>
					</Tooltip>
				</div>
			) ) }
			<button type="button" className="fc-attr-add" onClick={ addRow }>
				<span className="dashicons dashicons-plus-alt2" /> Add Shipping Method
			</button>
		</div>
	);
}
