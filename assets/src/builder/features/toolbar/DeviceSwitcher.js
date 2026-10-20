import { useBuilderStore } from '../../core/store/useBuilderStore';
import Icon from '../../shared/icon/Icon';

const DEVICES = [
	[ 'desktop', 'monitor', 'Desktop' ],
	[ 'tablet', 'tablet', 'Tablet' ],
	[ 'mobile', 'smartphone', 'Mobile' ],
];

/** The canvas responsive-preview width switcher — reads/writes `ui.device` directly via the store instead of prop drilling from App.js. */
export default function DeviceSwitcher() {
	const { ui, setUi } = useBuilderStore();

	return (
		<div className="fc-device-toggle" role="group" aria-label="Preview width">
			{ DEVICES.map( ( [ key, icon, label ] ) => (
				<button
					key={ key }
					type="button"
					className={ ui.device === key ? 'is-active' : '' }
					onClick={ () => setUi( { device: key } ) }
					title={ `Preview at ${ label } width` }
				>
					<Icon name={ icon } size={ 15 } /> <span className="fc-device-toggle-label">{ label }</span>
				</button>
			) ) }
		</div>
	);
}
