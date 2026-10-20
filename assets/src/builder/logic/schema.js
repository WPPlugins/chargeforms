/**
 * Rule/LogicNode shapes and schema-version constant — see
 * docs/research/milestone-06-conditional-logic.md §3.1, §4.2.
 *
 * schemaVersion starts at 1 and is bumped only when the Rule/LogicNode/
 * RuleAction *shape* changes in a breaking way, at which point a stored
 * form's rules would need their own migration path — the same one-time,
 * data-layer migration approach `Rule_Migrator` already established for
 * retiring the legacy `field.conditional` shape into `field.logicRule`
 * (see `includes/logic/class-rule-migrator.php`), not a permanent
 * runtime dual-schema reader.
 */
export const CURRENT_SCHEMA_VERSION = 1;

/** A short random id for a LogicNode (condition or group) — lets the Rule Builder UI address/drag/collapse a specific node without relying on array position, which shifts as siblings are added/removed/reordered. Purely a UI addressing concern; the evaluator (evaluate.js) never reads `node.id`. */
export function genNodeId() {
	return 'n_' + Math.random().toString( 36 ).slice( 2, 10 );
}

/** A single leaf condition — reads one value via a registered data source and compares it with a registered operator. */
export function emptyCondition() {
	return {
		id: genNodeId(),
		type: 'condition',
		source: 'field',
		ref: '',
		operator: 'is',
		value: '',
	};
}

/** A group of child nodes (conditions and/or nested groups) combined with AND/OR, optionally negated. Unlimited depth — see architecture doc §3.1/§4.1 "adopt: unlimited nested AND/OR/NOT groups." */
export function emptyGroup() {
	return {
		id: genNodeId(),
		type: 'group',
		combinator: 'AND',
		not: false,
		children: [ emptyCondition() ],
	};
}

/** A rule: a trigger (LogicNode tree) plus one or more actions that fire when it evaluates true. */
export function emptyRule( id, { scope = 'field' } = {} ) {
	return {
		id,
		schemaVersion: CURRENT_SCHEMA_VERSION,
		name: '',
		enabled: true, // an explicit gate, same UX as today's field.conditional.enabled checkbox — a disabled rule stays defined (so re-enabling doesn't lose the user's work) but never evaluates.
		scope, // 'field' (Phase A) | 'form' (Phase B — workflow rules)
		trigger: emptyGroup(),
		actions: [],
		priority: 0,
	};
}
