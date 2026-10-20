/**
 * The right panel's tab bar — the reference product's real structure (FormEditor.vue:
 * "Input Fields" / "Input Customization" / "History", `.nav-tab-list` in
 * nav.scss) is one panel with three tabs, not a separate always-visible
 * palette next to a separate settings panel. History only appears once the
 * form has at least one field, matching the reference product's own
 * `v-if="form.dropzone.length > 0"` guard on that tab.
 */
export default function SidePanelTabs( { active, onChange, hasFields } ) {
	const tabs = [
		{ key: 'fields', label: 'Input Fields' },
		{ key: 'customize', label: 'Input Customization' },
		...( hasFields ? [ { key: 'history', label: 'History' } ] : [] ),
	];

	return (
		<ul className="fc-side-panel-tabs" role="tablist">
			{ tabs.map( ( tab ) => (
				<li key={ tab.key } className={ active === tab.key ? 'is-active' : '' }>
					<button type="button" role="tab" aria-selected={ active === tab.key } onClick={ () => onChange( tab.key ) }>
						{ tab.label }
					</button>
				</li>
			) ) }
		</ul>
	);
}
