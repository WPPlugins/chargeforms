/**
 * Front-end conditional-logic visibility — built on the SAME shared
 * engine (assets/src/builder/logic/) the Builder and the PHP submission
 * handler both use. Reads each wrapper's `field.logicRule` VERBATIM from
 * `data-fc-rule` — no compilation step here at all, because there is no
 * second schema left to translate from: `Rule_Migrator` (PHP) permanently
 * converts the legacy `field.conditional` shape into `field.logicRule`
 * at the data layer (Install::maybe_upgrade() / form import), so by the
 * time a page renders, every field's rule is already in the engine's
 * native shape. This module used to call a compat compiler here (the
 * same one Includes\Logic\Legacy_Conditional_Compiler used to mirror);
 * both are gone now — one schema, one evaluator, one execution path, per
 * the Milestone 6 architecture requirement.
 *
 * Imported directly by frontend-entry.js (the `frontend` webpack entry,
 * see webpack.config.js) — both live in the same bundle, separate from
 * the `builder` entry, so this public-facing script never pulls in
 * React/@wordpress/element; the shared logic engine has zero framework
 * dependency (see its own ARCHITECTURE.md §4.3 note), so importing it
 * here doesn't change that. Previously bundled as its OWN separate
 * webpack entry and exposed as a `window.ChargeFormsConditional` global
 * for the (then hand-authored, unbuilt) frontend.js to reach into —
 * merged into one entry when that file moved into the build pipeline
 * (roadmap issue #28).
 */
import { evaluateRules, createContext } from '../builder/logic/index.js';
import { buildExtraContext } from './context.js';

function getValues( form ) {
	var values = {};
	var els = form.querySelectorAll( '[name^="chargeforms_data"]' );

	Array.prototype.forEach.call( els, function ( el ) {
		var match = el.name.match( /chargeforms_data\[(.+?)\]/ );
		if ( ! match ) {
			return;
		}
		var key = match[ 1 ];

		if ( el.type === 'checkbox' ) {
			values[ key ] = el.checked ? ( el.value || '1' ) : '';
		} else if ( el.type === 'radio' ) {
			if ( el.checked ) {
				values[ key ] = el.value;
			}
		} else {
			values[ key ] = el.value;
		}
	} );

	return values;
}

/**
 * One repeater ROW's own values, keyed by the child field's real schema
 * id — not the whole form's. Repeater child inputs are rendered once as a
 * template then name-rewritten per row (Shortcode::rewrite_repeater_names()):
 * `chargeforms_data[ID]` becomes `chargeforms_data[repeaterId][rowIndex][ID]`,
 * so the child's own id is always the THIRD bracket segment regardless of
 * which repeater/row it's in — this intentionally collapses a compound
 * field's own further-nested sub-parts (e.g. Address's `[...][street]`) to
 * that same one key, since a conditional rule targets the field as a
 * whole, never one of its sub-inputs.
 */
function getRowValues( row ) {
	var values = {};
	var els = row.querySelectorAll( '[name*="chargeforms_data["]' );
	var re = /chargeforms_data\[[^\]]+\]\[[^\]]+\]\[([^\]]+)\]/;

	Array.prototype.forEach.call( els, function ( el ) {
		var match = el.name.match( re );
		if ( ! match ) {
			return;
		}
		var key = match[ 1 ];

		if ( el.type === 'checkbox' ) {
			values[ key ] = el.checked ? ( el.value || '1' ) : '';
		} else if ( el.type === 'radio' ) {
			if ( el.checked ) {
				values[ key ] = el.value;
			}
		} else {
			values[ key ] = el.value;
		}
	} );

	return values;
}

function applyVisibility( wrappers, result ) {
	Array.prototype.forEach.call( wrappers, function ( wrap ) {
		var fieldId = wrap.getAttribute( 'data-fc-field-id' );
		var state = fieldId ? result.fieldState[ fieldId ] : null;
		var shouldShow = state ? !! state.visible : true;

		wrap.style.display = shouldShow ? '' : 'none';
		// Read by the price total and the payment scripts, which must ignore hidden fields.
		if ( shouldShow ) {
			wrap.removeAttribute( 'data-fc-hidden' );
		} else {
			wrap.setAttribute( 'data-fc-hidden', '1' );
		}

		var controls = wrap.querySelectorAll( 'input, textarea, select' );
		Array.prototype.forEach.call( controls, function ( input ) {
			if ( typeof input.dataset.fcRequired === 'undefined' ) {
				input.dataset.fcRequired = input.required ? '1' : '0';
			}
			input.required = shouldShow && input.dataset.fcRequired === '1';
			input.disabled = ! shouldShow;
		} );
	} );
}

/**
 * Collects the `[data-fc-rule]`/`[data-fc-field-id]` pairs found anywhere
 * within one element — shared by the top-level (whole `form`) and
 * row-scoped (one `.chargeforms-repeater-row`) collectors below, which
 * differ only in WHERE they look and what context they evaluate against.
 */
function collectRuleWrappers( root ) {
	var wrappers = root.querySelectorAll( '[data-fc-field-id]' );
	var fields = [];
	var rules = [];

	Array.prototype.forEach.call( wrappers, function ( wrap ) {
		var fieldId = wrap.getAttribute( 'data-fc-field-id' );
		if ( ! fieldId ) {
			return;
		}
		var rule;
		try {
			rule = JSON.parse( wrap.getAttribute( 'data-fc-rule' ) );
		} catch ( e ) {
			return;
		}
		fields.push( { id: fieldId } );
		if ( rule ) {
			rules.push( rule );
		}
	} );

	return { wrappers: wrappers, fields: fields, rules: rules };
}

/**
 * `wrappers`/`fields`/`rules` are parsed ONCE by initConditions() below and
 * reused on every call here — this used to re-query the DOM and
 * JSON.parse() every field's rule on every single 'input' event across
 * the whole form (roadmap issue #24), which is pure waste: the rule JSON
 * embedded in `data-fc-rule` is static HTML, never changing during the
 * page's lifetime. Only `context` (the visitor's current field values)
 * legitimately changes per keystroke, so that's the only thing rebuilt
 * here now. Passing the SAME `fields`/`rules` array references on every
 * call also lets evaluateRules()'s baseFieldState() memoize its own
 * (also-static) "which fields start hidden" computation instead of
 * recomputing it from scratch every time too.
 */
export function applyConditions( form, wrappers, fields, rules ) {
	if ( 0 === wrappers.length ) {
		return;
	}

	var context = createContext( { fieldValues: getValues( form ), extra: buildExtraContext( form ) } );
	var result = evaluateRules( rules, fields, context );
	applyVisibility( wrappers, result );
}

/**
 * Row-scoped conditional logic for one repeater ROW — mirrors
 * SubmissionHandler::validate_repeater_rows()'s exact overlay direction
 * (this row's own values layered on top of the whole form's root values,
 * so a same-row sibling reference resolves locally while any other
 * reference falls through to root state) so a visitor sees precisely
 * what the server will enforce, never a client-only approximation of it.
 */
export function applyRowConditions( form, row, fields, rules ) {
	var wrappers = row.querySelectorAll( '[data-fc-field-id]' );
	if ( 0 === wrappers.length ) {
		return;
	}

	var rowFieldValues = Object.assign( {}, getValues( form ), getRowValues( row ) );
	var context = createContext( { fieldValues: rowFieldValues, extra: buildExtraContext( form ) } );
	var result = evaluateRules( rules, fields, context );
	applyVisibility( wrappers, result );
}

/**
 * Wires one repeater row's own conditional fields — called once per
 * INITIAL row from initConditions() below, and again by
 * frontend-entry.js's initRepeaters() for every row a visitor adds
 * afterward, since a freshly-cloned row is a brand new DOM subtree with
 * its own wrapper elements (same field ids/rules — it's the same
 * schema — but the wrappers themselves are new nodes, so they need their
 * own listener registration and an immediate evaluation: a new row must
 * never flash a field its own just-cloned default values would
 * immediately hide, even before the visitor types anything in it).
 */
export function initRowConditions( form, row ) {
	var collected = collectRuleWrappers( row );
	if ( ! collected.fields.length ) {
		return;
	}

	var run = function () { applyRowConditions( form, row, collected.fields, collected.rules ); };
	run();
	form.addEventListener( 'input', run );
	form.addEventListener( 'change', run );
}

export function initConditions( form ) {
	// Repeater children are handled entirely by initRowConditions() below
	// (their own per-row context, not the form-wide one) — excluded here
	// so they're never ALSO evaluated against the wrong, non-row-scoped
	// context by this pass. .closest() correctly finds a repeater-row
	// ancestor at any nesting depth (a repeater inside a Section/Tabs
	// pane, etc.), not just a direct parent.
	// Includes fields with no rule of their own that another field's rule shows or hides.
	var allWrappers = form.querySelectorAll( '[data-fc-field-id]' );
	var wrappers = Array.prototype.filter.call( allWrappers, function ( wrap ) {
		return ! wrap.closest( '.chargeforms-repeater-row' );
	} );

	if ( wrappers.length ) {
		var fields = [];
		var rules = [];
		Array.prototype.forEach.call( wrappers, function ( wrap ) {
			var fieldId = wrap.getAttribute( 'data-fc-field-id' );
			if ( ! fieldId ) {
				return;
			}
			var rule;
			try {
				rule = JSON.parse( wrap.getAttribute( 'data-fc-rule' ) );
			} catch ( e ) {
				return;
			}
			fields.push( { id: fieldId } );
			if ( rule ) {
				rules.push( rule );
			}
		} );

		var run = function () { applyConditions( form, wrappers, fields, rules ); };
		run();
		form.addEventListener( 'input', run );
		form.addEventListener( 'change', run );
	}

	// Initial (server-rendered) repeater rows — a row added later via the
	// "Add Another" button is wired separately by frontend-entry.js's
	// initRepeaters(), which imports initRowConditions() directly.
	Array.prototype.forEach.call( form.querySelectorAll( '.chargeforms-repeater-row' ), function ( row ) {
		initRowConditions( form, row );
	} );
}
