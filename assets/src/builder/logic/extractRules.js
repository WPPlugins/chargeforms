/**
 * Collects every field-scope rule from a (flattened) field list — trivial
 * extraction, no compilation. `field.logicRule` IS the engine's `Rule`
 * shape already; there is no second schema left to translate from
 * (`Rule_Migrator`, PHP, permanently converts the legacy
 * `field.conditional` shape into `field.logicRule` at the data layer, not
 * at read time — see `includes/logic/class-rule-migrator.php`). Mirrors
 * `Evaluator::extract_field_rules()` on the PHP side exactly, so both
 * languages answer "how do I get this form's rules" through one function
 * each, not by reaching into `field.logicRule` ad hoc at every call site.
 */
export function extractFieldRules( fields ) {
	return ( fields || [] )
		.map( ( field ) => field.logicRule )
		.filter( Boolean );
}
