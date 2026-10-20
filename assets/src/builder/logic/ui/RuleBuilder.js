import { DndContext, PointerSensor, useSensor, useSensors, closestCenter } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import GroupEditor from './GroupEditor.js';
import ActionsEditor from './ActionsEditor.js';
import LivePreview from './LivePreview.js';
import RuleInspector from './RuleInspector.js';
import { validateRule } from './validation.js';
import { describeRule } from './summary.js';
import { findNode, updateNode, buildParentIndex } from './nodeTree.js';

/**
 * The complete visual Rule Builder — replaces ConditionalLogicEditor.js.
 * Operates directly on the engine's Rule/LogicNode schema (milestone brief:
 * "The UI should be driven entirely by the engine schema. No duplicated
 * rule model.") — every field this component reads or writes (combinator,
 * not, source, ref, operator, value, actions) is a real property the
 * evaluator (logic/engine/evaluate.js) itself consumes, not a separate
 * UI-only shape that then gets translated.
 */
/**
 * Groups the fields a condition can target into "Same Row" (siblings
 * inside the same repeater as `field`, if any) vs. "Form Fields" — every
 * other repeater's children are excluded entirely rather than merely
 * regrouped: a repeater child's id only ever exists inside ITS OWN row's
 * own value array (see SubmissionHandler::validate_repeater_rows()' and
 * conditional.js's applyRowConditions()' overlay), never at root form
 * state, so a rule referencing some OTHER repeater's child (or a
 * repeater's child from a rule that isn't itself inside that repeater)
 * could never resolve to anything — offering it in the picker at all
 * would be a silently-broken target, not a real choice.
 */
function groupTargetableFields( field, allFields ) {
	const repeaterChildIds = new Set();
	allFields.forEach( ( f ) => {
		if ( 'repeat_container' === f.type ) {
			( f.children || [] ).forEach( ( c ) => repeaterChildIds.add( c.id ) );
		}
	} );

	const parentRepeater = allFields.find(
		( f ) => 'repeat_container' === f.type && ( f.children || [] ).some( ( c ) => c.id === field.id )
	);
	const siblingIds = parentRepeater
		? new Set( ( parentRepeater.children || [] ).map( ( c ) => c.id ) )
		: null;

	const sameRow = [];
	const global = [];
	allFields.forEach( ( f ) => {
		if ( f.id === field.id ) {
			return;
		}
		if ( siblingIds && siblingIds.has( f.id ) ) {
			sameRow.push( f );
			return;
		}
		if ( ! repeaterChildIds.has( f.id ) ) {
			global.push( f );
		}
	} );

	return { sameRow, global };
}

export default function RuleBuilder( { field, allFields, allRules, onChange } ) {
	const MAX_LOGIC_RULES = 100;
	const MAX_RULE_ACTIONS = 20;
	const rule = field.logicRule;
	const { sameRow, global } = groupTargetableFields( field, allFields );
	const otherFields = [ ...sameRow, ...global ];
	const fieldGroups = sameRow.length
		? [ { label: 'Same Row (Repeater Siblings)', fields: sameRow }, { label: 'Form Fields (Global)', fields: global } ]
		: null;

	const sensors = useSensors( useSensor( PointerSensor, { activationConstraint: { distance: 4 } } ) );

	if ( ! rule ) {
		return null; // FieldSettings only renders RuleBuilder once a rule exists — see its "Enable conditional logic" toggle, which creates one.
	}

	const setTrigger = ( trigger ) => onChange( { ...rule, trigger } );

	const handleDragEnd = ( event ) => {
		const { active, over } = event;
		if ( ! over || active.id === over.id ) {
			return;
		}
		const parentIndex = buildParentIndex( rule.trigger );
		const activeParentId = parentIndex.get( active.id );
		const overParentId = parentIndex.get( over.id );
		if ( ! activeParentId || activeParentId !== overParentId ) {
			return; // reordering is restricted to siblings within the same group — see nodeTree.js's moveNode() header comment.
		}
		const parentGroup = findNode( rule.trigger, activeParentId );
		const oldIndex = parentGroup.children.findIndex( ( c ) => c.id === active.id );
		const newIndex = parentGroup.children.findIndex( ( c ) => c.id === over.id );
		const reordered = arrayMove( parentGroup.children, oldIndex, newIndex );
		setTrigger( updateNode( rule.trigger, activeParentId, ( g ) => ( { ...g, children: reordered } ) ) );
	};

	const errors = validateRule( rule );
	const ruleCount = Array.isArray( allRules ) ? allRules.filter( ( candidate ) => candidate && candidate.enabled ).length : 0;
	const actionCount = Array.isArray( rule.actions ) ? rule.actions.length : 0;
	const ruleBudgetNearLimit = ruleCount >= MAX_LOGIC_RULES - 10;
	const actionBudgetNearLimit = actionCount >= MAX_RULE_ACTIONS - 2;

	return (
		<div className="fc-logic-rule-builder">
			<label className="fc-settings-row fc-settings-row-inline">
				<input type="checkbox" checked={ !! rule.enabled } onChange={ ( e ) => onChange( { ...rule, enabled: e.target.checked } ) } />
				<span>Rule enabled</span>
			</label>

			{ rule.enabled && (
				<>
					<label className="fc-settings-row">
						<span>Rule Name (optional)</span>
						<input type="text" value={ rule.name || '' } placeholder="e.g. Show VAT for EU countries" onChange={ ( e ) => onChange( { ...rule, name: e.target.value } ) } />
					</label>
					<label className="fc-settings-row">
						<span>Priority</span>
						<input type="number" min="-1000" max="1000" step="1" value={ Number.isFinite( rule.priority ) ? rule.priority : 0 } onChange={ ( e ) => onChange( { ...rule, priority: Math.max( -1000, Math.min( 1000, parseInt( e.target.value, 10 ) || 0 ) ) } ) } />
						<p className="fc-settings-hint">Higher-priority rules run later when multiple rules affect the same field.</p>
					</label>

					<p className="fc-logic-summary">{ describeRule( rule, allFields ) }</p>

					<div className="fc-logic-budget" role="status" aria-live="polite">
						<span>{ ruleCount } of { MAX_LOGIC_RULES } enabled rules used</span>
						<span>{ actionCount } of { MAX_RULE_ACTIONS } actions on this rule</span>
					</div>
					{ ( ruleBudgetNearLimit || actionBudgetNearLimit ) && (
						<p className="fc-logic-budget-warning">
							{ ruleBudgetNearLimit ? `You are close to the ${ MAX_LOGIC_RULES }-rule form limit. ` : '' }
							{ actionBudgetNearLimit ? `This rule is close to the ${ MAX_RULE_ACTIONS }-action limit.` : '' }
						</p>
					) }

					{ errors.length > 0 && (
						<ul className="fc-logic-validation-list">
							{ errors.map( ( err, i ) => <li key={ i } className="fc-logic-error">{ err.message }</li> ) }
						</ul>
					) }

					<DndContext sensors={ sensors } collisionDetection={ closestCenter } onDragEnd={ handleDragEnd }>
						<GroupEditor
							node={ rule.trigger }
							isRoot
							depth={ 0 }
							onChange={ setTrigger }
							otherFields={ otherFields }
							fieldGroups={ fieldGroups }
							validationErrors={ errors }
						/>
					</DndContext>

					<ActionsEditor
						actions={ rule.actions }
						otherFields={ allFields }
						onChange={ ( actions ) => onChange( { ...rule, actions } ) }
					/>

					<LivePreview rule={ rule } allFields={ allFields } otherFields={ allFields } />

					<RuleInspector rule={ rule } allRules={ allRules } allFields={ allFields } />
				</>
			) }
		</div>
	);
}
