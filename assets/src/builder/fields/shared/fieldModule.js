import { registerFieldType } from '../registry';

/**
 * Milestone 5 — the per-field-type module contract.
 *
 * A module is one object describing everything specific to one field
 * type: its registry definition, its default field-instance shape, its
 * canvas preview, its settings-panel rows (grouped by the settings
 * taxonomy — see FieldSettings.js), its validation-rule shape, and its
 * serialization/schema-migration behavior. `createField.js`,
 * `FieldPreview.js`, and `FieldSettings.js` each check
 * `getFieldModule(type)` first and only fall back to their pre-Milestone-5
 * switch/if-chain when no module is registered for that type — the ~48
 * field types that existed before Milestone 5 are deliberately NOT
 * migrated to this shape; only new Milestone 5 field types register a
 * module (see the Milestone 5 plan doc for why: an incremental migration
 * is lower-risk than a flag-day rewrite of code that's already shipped).
 *
 * Contract fields:
 * - `schemaVersion` (number, default 1) — bumped by a field type whenever
 *   its own saved-data shape changes incompatibly; `migration()` below is
 *   how an older saved field gets upgraded on load.
 * - `defaults()` — extra field-instance props beyond the universal shape
 *   (id/type/label/required/conditional/etc. are already applied by
 *   createField() before this runs).
 * - `serialize(field)` / `deserialize(raw)` — round-trip hooks for a field
 *   type whose in-memory shape isn't already the exact JSON-safe shape
 *   saved to the server (e.g. a Date object needing ISO-string storage).
 *   Both default to the identity function — most field types need
 *   neither, since a plain field object is already JSON-safe as-is.
 * - `validate(value, field)` — returns human-readable rule-violation
 *   strings. DATA-LEVEL only: nothing in this milestone wires it into
 *   actual required-field submission blocking — that's Milestone 7
 *   (Validation Engine), tracked separately, so a field's own settings UI
 *   can still expose validation-rule inputs today without this module
 *   pretending they're enforced yet.
 * - `migration(field, fromVersion)` — upgrades a field saved under an
 *   older schemaVersion to the current shape. Defaults to identity (no
 *   migration needed) — real migrations get written the first time a
 *   field type's schema actually changes after shipping.
 * - `previewRenderer` — the canvas card's non-interactive preview
 *   component, receives `{ field }`. This IS the builder's rendering of
 *   the field — there's no separate "live interactive" builder mode
 *   anywhere in this architecture (every canvas field renders disabled),
 *   so `builderRenderer` defaults to the SAME component reference rather
 *   than a second, duplicate implementation. A field type can pass its
 *   own distinct `builderRenderer` explicitly if it ever genuinely needs
 *   one; none do today.
 * - `settingsRenderer` — settings-panel rows grouped by taxonomy:
 *   `{ general?, appearance?, validation?, advanced? }`, each an array of
 *   `{ key, render(field, set) }`. `render` returns a React node.
 * - `frontendRenderer` — NOT executable JS. PHP (class-shortcode.php,
 *   class-submission-handler.php) is a separate runtime this module
 *   system cannot register into directly, so this is a plain string
 *   documenting exactly where the real front-end render/submit-handling
 *   code lives for this type (e.g.
 *   `'class-shortcode.php render_field() case "toggle"'`) — a
 *   traceability pointer, not a hook, so "every field is a self-contained
 *   module" stays honest about the one place this architecture is
 *   necessarily split across two languages.
 */

const moduleRegistry = new Map();

const identity = ( x ) => x;

/**
 * @param {object} def
 * @param {string} def.type
 * @param {{label:string, icon:string, group:string, locked?:boolean, paletteHidden?:boolean}} def.meta
 * @param {number} [def.schemaVersion]
 * @param {() => object} [def.defaults]
 * @param {(field:object) => object} [def.serialize]
 * @param {(raw:object) => object} [def.deserialize]
 * @param {(value:any, field:object) => string[]} [def.validate]
 * @param {(field:object, fromVersion:number) => object} [def.migration]
 * @param {import('react').ComponentType<{field:object}>} def.previewRenderer
 * @param {import('react').ComponentType<{field:object}>} [def.builderRenderer]
 * @param {{general?:Array,appearance?:Array,validation?:Array,advanced?:Array}} [def.settingsRenderer]
 * @param {string} [def.frontendRenderer] - documentation pointer only, see file doc above
 */
export function defineFieldModule( def ) {
	if ( ! def || ! def.type || ! def.meta || ! def.previewRenderer ) {
		throw new Error( 'defineFieldModule: type, meta, and previewRenderer are required' );
	}
	registerFieldType( {
		type: def.type,
		label: def.meta.label,
		icon: def.meta.icon,
		group: def.meta.group,
		locked: def.meta.locked,
		paletteHidden: def.meta.paletteHidden,
	} );

	const module = {
		schemaVersion: 1,
		defaults: () => ( {} ),
		serialize: identity,
		deserialize: identity,
		validate: () => [],
		migration: identity,
		settingsRenderer: {},
		frontendRenderer: null,
		...def,
	};
	module.builderRenderer = def.builderRenderer || def.previewRenderer;

	moduleRegistry.set( def.type, module );
	return module;
}

export function getFieldModule( type ) {
	return moduleRegistry.get( type );
}

/** Snapshot array, safe to filter/map — mirrors registry.js's getAllFieldTypes() contract. */
export function getAllFieldModules() {
	return Array.from( moduleRegistry.values() );
}
