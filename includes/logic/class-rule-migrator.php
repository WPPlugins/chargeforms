<?php

namespace ChargeForms\Includes\Logic;

use ChargeForms\Includes\Form;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * A ONE-TIME migration layer, not a permanent second schema — see the
 * Milestone 6 architecture doc's explicit requirement: "If backwards
 * compatibility is required, build a migration layer, not two permanent
 * systems." Converts every field's legacy `conditional` shape (`{
 * enabled, action, groups: [ { logic, rules: [ { field, operator, value
 * } ] } ] }`) into the engine's real `logicRule` (a `Rule`/`LogicNode`
 * tree), then DELETES the `conditional` key entirely. After this runs,
 * `field.conditional` no longer exists anywhere in stored data, and
 * every consumer (submission handler, front-end renderer, REST, exports,
 * the Builder) can assume `field.logicRule` unconditionally — no reader
 * anywhere needs to branch on "which shape is this field using."
 *
 * Deliberately preserves a *disabled* conditional (enabled: false) as a
 * disabled logicRule, not silently dropped, so a user's half-built rule
 * isn't lost by a migration they never asked for directly.
 *
 * Idempotent: a field with no `conditional` key at all, or an already-
 * migrated field with only `logicRule`, is left untouched.
 */
class Rule_Migrator {

	/** Translates one field's legacy `conditional` into a `logicRule` — the actual shape conversion. Returns null only when there is genuinely nothing to migrate (no conditional key present at all). */
	private static function compile_conditional( array $field ) {
		$cond = $field['conditional'] ?? null;
		if ( null === $cond ) {
			return null;
		}

		$raw_groups = ! empty( $cond['groups'] ) && is_array( $cond['groups'] )
			? $cond['groups']
			: ( ! empty( $cond['rules'] ) ? [ [ 'logic' => $cond['logic'] ?? 'all', 'rules' => $cond['rules'] ] ] : [] );

		$groups = [];
		foreach ( $raw_groups as $group ) {
			$rules = array_values( array_filter( $group['rules'] ?? [], fn( $r ) => ! empty( $r['field'] ) ) );
			if ( empty( $rules ) ) {
				continue;
			}
			$groups[] = [
				'id'         => 'g_' . substr( md5( $field['id'] . wp_json_encode( $group ) ), 0, 10 ),
				'type'       => 'group',
				'combinator' => 'any' === ( $group['logic'] ?? 'all' ) ? 'OR' : 'AND',
				'not'        => false,
				'children'   => array_map( fn( $r ) => [
					'id'       => 'c_' . substr( md5( $field['id'] . $r['field'] . ( $r['operator'] ?? '' ) . ( $r['value'] ?? '' ) ), 0, 10 ),
					'type'     => 'condition',
					'source'   => 'field',
					'ref'      => $r['field'],
					'operator' => $r['operator'] ?? 'is',
					'value'    => $r['value'] ?? '',
				], $rules ),
			];
		}

		$action = 'hide' === ( $cond['action'] ?? 'show' ) ? 'hide' : 'show';

		return [
			'id'            => 'rule_migrated_' . $field['id'],
			'schemaVersion' => 1,
			'name'          => '',
			// A disabled or genuinely empty (no real rules typed in yet)
			// conditional migrates to a disabled/empty-but-present rule —
			// preserved, not discarded, so re-opening the Rule Builder
			// shows exactly what the user had before migration.
			'enabled'       => ! empty( $cond['enabled'] ) && ! empty( $groups ),
			'scope'         => 'field',
			'trigger'       => [ 'id' => 'g_migrated_' . $field['id'], 'type' => 'group', 'combinator' => 'OR', 'not' => false, 'children' => $groups ],
			'actions'       => [ [ 'type' => $action, 'target' => $field['id'] ] ],
			'priority'      => 0,
		];
	}

	/** Migrates one field in place (returns a new array — never mutates the input): moves conditional -> logicRule (only when logicRule isn't already set — an already-migrated field is never overwritten) and always removes the legacy key. Recurses into container children. */
	public static function migrate_field( array $field ) {
		if ( isset( $field['conditional'] ) ) {
			if ( ! isset( $field['logicRule'] ) ) {
				$compiled = self::compile_conditional( $field );
				if ( $compiled ) {
					$field['logicRule'] = $compiled;
				}
			}
			unset( $field['conditional'] );
		}
		if ( ! empty( $field['children'] ) && is_array( $field['children'] ) ) {
			$field['children'] = array_map( [ __CLASS__, 'migrate_field' ], $field['children'] );
		}
		return $field;
	}

	/** Migrates a whole field tree — the shape Form::update()/Form::get() deal in. */
	public static function migrate_fields( array $fields ) {
		return array_map( [ __CLASS__, 'migrate_field' ], $fields );
	}

	/** True if this field tree has any legacy `conditional` key left anywhere (used to skip a form entirely when there's nothing to do). */
	private static function has_legacy_conditional( array $fields ) {
		foreach ( $fields as $field ) {
			if ( isset( $field['conditional'] ) ) {
				return true;
			}
			if ( ! empty( $field['children'] ) && is_array( $field['children'] ) && self::has_legacy_conditional( $field['children'] ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Batch-migrates every stored form in ONE synchronous pass. Kept as the
	 * direct, non-deferred entry point (e.g. for WP-CLI or a future manual
	 * "run migration now" admin action) — Install::maybe_upgrade() itself
	 * no longer calls this directly (see roadmap issue #17 and
	 * schedule_background_migration() below); only touches (and only
	 * calls Form::update() for) forms that actually still have a legacy
	 * `conditional` key somewhere — Form::create()/Form::update()
	 * themselves now always run every field through migrate_fields() at
	 * the write boundary (see class-form.php), so this job's real job by
	 * the time it runs is just "find the forms saved before that write-
	 * boundary guarantee existed, and re-save them once" — not the only
	 * place migration happens.
	 *
	 * @return int Number of forms actually rewritten.
	 */
	public static function migrate_all_forms() {
		$forms   = Form::all();
		$touched = 0;

		foreach ( $forms as $form ) {
			if ( empty( $form['fields'] ) || ! self::has_legacy_conditional( $form['fields'] ) ) {
				continue;
			}
			Form::update( $form['id'], [ 'fields' => $form['fields'] ] );
			$touched++;
		}

		return $touched;
	}

	const MIGRATE_CRON_HOOK = 'chargeforms_migrate_batch';
	const BATCH_SIZE        = 50;

	public static function boot() {
		add_action( self::MIGRATE_CRON_HOOK, [ __CLASS__, 'run_batch' ] );
	}

	/**
	 * Runs the FIRST batch synchronously, then defers any remaining
	 * batches to background WP-Cron — NOT a fully-deferred background job
	 * (roadmap issue #17's audit text suggests one, but that would break a
	 * real invariant this codebase depends on: every PHP consumer
	 * — the front-end renderer, the submission handler — reads
	 * `field.logicRule` unconditionally, with no fallback to the legacy
	 * `field.conditional` shape, on the assumption migration has already
	 * happened. Fully deferring to cron would leave any not-yet-migrated
	 * form's conditional logic silently inert (no rules extracted, ever)
	 * for however long WP-Cron takes to actually fire on a low-traffic
	 * site — a correctness regression, not just a slow request.
	 *
	 * Running batch 1 synchronously preserves the existing guarantee
	 * completely for the common case (a site with BATCH_SIZE or fewer
	 * forms finishes here, in the same request, same as before) and only
	 * defers the REMAINDER to the background for sites large enough that
	 * the original full-table scan was actually a problem — exactly where
	 * spreading the cost across several smaller requests is worth a
	 * temporary window where only the forms already processed are current.
	 */
	public static function schedule_background_migration() {
		self::run_batch( 1 );
	}

	/**
	 * Processes one page of Form::query()'s results and, if more remain,
	 * schedules the next page as its own cron event — each batch is its
	 * own request-sized unit of work rather than one unbounded scan, and
	 * idempotent: has_legacy_conditional() means re-running any batch
	 * (e.g. after a crashed/interrupted run) only re-touches forms that
	 * still need it, never double-migrates an already-clean form.
	 *
	 * @return int Number of forms actually rewritten in this batch.
	 */
	public static function run_batch( $page = 1 ) {
		$result  = Form::query( [ 'page' => $page, 'per_page' => self::BATCH_SIZE, 'status' => 'all' ] );
		$touched = 0;

		foreach ( $result['items'] as $form ) {
			if ( empty( $form['fields'] ) || ! self::has_legacy_conditional( $form['fields'] ) ) {
				continue;
			}
			Form::update( $form['id'], [ 'fields' => $form['fields'] ] );
			$touched++;
		}

		if ( $page < ( $result['pages'] ?? 1 ) ) {
			wp_schedule_single_event( time() + 5, self::MIGRATE_CRON_HOOK, [ $page + 1 ] );
		}

		return $touched;
	}
}
