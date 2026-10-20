import { useRef } from '@wordpress/element';
import QuickAddMenu from './QuickAddMenu';
import Tooltip from '../../shared/tooltip/Tooltip';

/** One "+" drop line between fields (and after the last one) — opens QuickAddMenu on click. `isOpen`/`onToggle` are lifted to Canvas so only one insert point's menu is open at a time. */
export default function InsertPoint( { index, isOpen, onToggle, onPick } ) {
	const btnRef = useRef( null );
	return (
		<div className="fc-canvas-dropline">
			<Tooltip content="Add a field here">
				<button
					ref={ btnRef }
					type="button"
					className={ `fc-insert-btn${ isOpen ? ' is-active' : '' }` }
					onClick={ () => onToggle( isOpen ? null : index ) }
					aria-label="Add a field here"
				>
					+
				</button>
			</Tooltip>
			{ isOpen && (
				<QuickAddMenu
					anchorEl={ btnRef.current }
					onPick={ ( type ) => { onPick( type, index ); onToggle( null ); } }
					onClose={ () => onToggle( null ) }
				/>
			) }
		</div>
	);
}
