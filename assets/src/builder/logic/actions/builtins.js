import { registerActionType } from './registry.js';

/**
 * Phase A action types — field-level state toggles only (visibility,
 * enabled, required, read-only), per the approved Phase A scope. Each
 * `apply(state, action)` returns a NEW overlay object (never mutates
 * `state` in place) mapping fieldId -> { visible, enabled, required,
 * readonly } — the engine's *only* output for these action types; it is
 * the caller's job (core/store, the front-end renderer, PHP's submission
 * handler) to turn that overlay into actual DOM/HTML changes. This keeps
 * the engine itself free of any UI/rendering dependency — see the
 * milestone doc §4.3 "engine independence from the UI."
 *
 * Phase B adds workflow-level action types (setValue, skipToPage,
 * routeNotification, redirect, webhook) in their own registrations,
 * additive to this file — none of these Phase A types need to change.
 */
function withField( state, fieldId, patch ) {
	const current = state[ fieldId ] || {};
	return { ...state, [ fieldId ]: { ...current, ...patch } };
}

registerActionType( { id: 'show', label: 'Show', apply: ( state, action ) => withField( state, action.target, { visible: true } ) } );
registerActionType( { id: 'hide', label: 'Hide', apply: ( state, action ) => withField( state, action.target, { visible: false } ) } );
registerActionType( { id: 'enable', label: 'Enable', apply: ( state, action ) => withField( state, action.target, { enabled: true } ) } );
registerActionType( { id: 'disable', label: 'Disable', apply: ( state, action ) => withField( state, action.target, { enabled: false } ) } );
registerActionType( { id: 'require', label: 'Require', apply: ( state, action ) => withField( state, action.target, { required: true } ) } );
registerActionType( { id: 'unrequire', label: 'Make optional', apply: ( state, action ) => withField( state, action.target, { required: false } ) } );
registerActionType( { id: 'readonly', label: 'Make read-only', apply: ( state, action ) => withField( state, action.target, { readonly: true } ) } );
registerActionType( { id: 'editable', label: 'Make editable', apply: ( state, action ) => withField( state, action.target, { readonly: false } ) } );

/**
 * The overlay's starting point before any rule has run.
 *
 * A field targeted ONLY by 'show' actions (no 'hide' action anywhere
 * also targets it) starts HIDDEN, not visible — this is the whole point
 * of a "show field X if Y" rule: X should be absent until Y is true, not
 * visible-by-default with a rule that (before this fix) could only ever
 * make it *more* visible, never actually hide it when Y is false. A
 * field with a 'hide' action (or with both a 'show' and a 'hide' from
 * different rules) starts visible, matching "hide field X if Y" reading
 * as "visible by default, hidden when Y fires." This mirrors the
 * initial-inline-style heuristic `Shortcode::conditional_attrs()`
 * already used for the front-end's no-flash-of-content behavior — this
 * was the one place that same reasoning hadn't reached yet, silently
 * making every 'show'-only rule (the single most common case: "show this
 * field when...") never actually hide anything.
 */
// Memoized per (rules, fields) reference pair — see roadmap issue #24
// ("Conditional Logic Initial State Scan Regressed Performance"). This
// entire computation depends only on the RULE/FIELD STRUCTURE, never on
// runtime field values, yet evaluateRules() called it fresh on every
// single evaluation — on the front end that meant every keystroke across
// a form rescanned every rule and walked the whole field tree just to
// re-derive the exact same "which fields start hidden" answer. Callers
// that pass the SAME `rules`/`fields` array references across repeated
// evaluations (assets/src/frontend/conditional.js now does, having fixed
// the deeper issue of rebuilding those arrays from the DOM every time
// too) get this for free; callers whose fields/rules genuinely change
// reference every time (e.g. the builder canvas mid-edit) simply miss
// the cache and recompute, same as before — this never returns stale
// data, only skips redundant identical work.
const baseFieldStateCache = new WeakMap();

export function baseFieldState( fields, rules = [] ) {
	let byFields = baseFieldStateCache.get( rules );
	if ( byFields ) {
		const cached = byFields.get( fields );
		if ( cached ) {
			return cached;
		}
	} else {
		byFields = new WeakMap();
		baseFieldStateCache.set( rules, byFields );
	}

	const startsHidden = new Set();
	const hasHideAction = new Set();
	for ( const rule of rules ) {
		if ( false === rule.enabled ) {
			continue;
		}
		for ( const action of rule.actions || [] ) {
			if ( 'show' === action.type ) {
				startsHidden.add( action.target );
			}
			if ( 'hide' === action.type ) {
				hasHideAction.add( action.target );
			}
		}
	}
	for ( const id of hasHideAction ) {
		startsHidden.delete( id );
	}

	const state = {};
	const walk = ( list ) => {
		for ( const field of list ) {
			state[ field.id ] = { visible: ! startsHidden.has( field.id ), enabled: true, required: !! field.required, readonly: false };
			if ( field.children ) {
				walk( field.children );
			}
		}
	};
	walk( fields );

	byFields.set( fields, state );
	return state;
}
