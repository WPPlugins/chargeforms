<?php

namespace ChargeForms\Includes\Mcp;

use ChargeForms\Includes\Form;
use ChargeForms\Includes\Entry;
use ChargeForms\Includes\Activity_Log;
use ChargeForms\Includes\Integrations\Integration_Manager;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The tool registry an MCP client sees via `tools/list` and invokes via
 * `tools/call` — every tool here calls a REAL, already-existing ChargeForms
 * data method (Form::/Entry::/Activity_Log::), the same ones the admin
 * screens and REST API already use; this is a new transport onto existing
 * capabilities, not a second, parallel data layer.
 *
 * Every tool runs under whatever capability the calling WP user (resolved
 * from their Application Password by WP core — see Mcp_Server::handle())
 * actually has: `current_user_can( 'chargeforms_manage_forms' )`. ChargeForms
 * has no per-form ownership/ACL model today (RestApi::can_manage() gates
 * on this exact same single capability for every existing REST route) —
 * so "an agent can never reach a form its user can't" here means "a user
 * without chargeforms_manage_forms gets nothing," not per-form scoping,
 * which the underlying data model doesn't have to scope by.
 *
 * Every WRITE tool (marked 'write' => true) is defined as a `preview`
 * callable (read-only, describes the intended change) and an `execute`
 * callable (performs it) — Mcp_Server wraps these into the actual
 * preview-then-confirm flow via Mcp_Confirm; no tool handles that
 * mechanics itself.
 */
class Mcp_Tools {

	public static function all() {
		return [
			// --- Read tools ---
			[
				'name'        => 'get_forms_context',
				'description' => 'A quick overview of this site: how many forms exist (total/published), how many entries, and how many are unread. Good first call to orient before drilling into specific forms.',
				'write'       => false,
				'inputSchema' => [ 'type' => 'object', 'properties' => new \stdClass(), 'required' => [] ],
				'handler'     => [ __CLASS__, 'get_forms_context' ],
			],
			[
				'name'        => 'list_forms',
				'description' => 'Lists forms, paginated. Filter by status (published/draft/all) or a title search term.',
				'write'       => false,
				'inputSchema' => [
					'type'       => 'object',
					'properties' => [
						'status'   => [ 'type' => 'string', 'enum' => [ 'all', 'published', 'draft' ], 'description' => 'Defaults to all.' ],
						'search'   => [ 'type' => 'string', 'description' => 'Matches against the form title.' ],
						'page'     => [ 'type' => 'integer', 'minimum' => 1 ],
						'per_page' => [ 'type' => 'integer', 'minimum' => 1, 'maximum' => 100 ],
					],
					'required'   => [],
				],
				'handler'     => [ __CLASS__, 'list_forms' ],
			],
			[
				'name'        => 'get_form',
				'description' => 'Returns one form\'s full definition: title, status, fields, and settings.',
				'write'       => false,
				'inputSchema' => [ 'type' => 'object', 'properties' => [ 'form_id' => [ 'type' => 'integer' ] ], 'required' => [ 'form_id' ] ],
				'handler'     => [ __CLASS__, 'get_form' ],
			],
			[
				'name'        => 'validate_form_blueprint',
				'description' => 'Validates an AI-generated form field blueprint without saving it. Returns structured errors for invalid IDs, duplicate fields, missing labels, nested-field mistakes and Free/Pro or unavailable field types.',
				'write'       => false,
				'inputSchema' => [ 'type' => 'object', 'properties' => [ 'fields' => [ 'type' => 'array', 'description' => 'The proposed builder field tree.' ] ], 'required' => [ 'fields' ] ],
				'handler'     => [ __CLASS__, 'validate_form_blueprint' ],
			],
			[
				'name'        => 'list_submissions',
				'description' => 'Lists submitted entries, paginated. Filter by form_id and/or status (unread/read/spam).',
				'write'       => false,
				'inputSchema' => [
					'type'       => 'object',
					'properties' => [
						'form_id'  => [ 'type' => 'integer' ],
						'status'   => [ 'type' => 'string' ],
						'search'   => [ 'type' => 'string' ],
						'page'     => [ 'type' => 'integer', 'minimum' => 1 ],
						'per_page' => [ 'type' => 'integer', 'minimum' => 1, 'maximum' => 100 ],
					],
					'required'   => [],
				],
				'handler'     => [ __CLASS__, 'list_submissions' ],
			],
			[
				'name'        => 'get_submission',
				'description' => 'Returns one submission\'s full submitted values, status, and metadata.',
				'write'       => false,
				'inputSchema' => [ 'type' => 'object', 'properties' => [ 'submission_id' => [ 'type' => 'integer' ] ], 'required' => [ 'submission_id' ] ],
				'handler'     => [ __CLASS__, 'get_submission' ],
			],
			[
				'name'        => 'get_form_stats',
				'description' => 'Entry counts for one form: total and unread.',
				'write'       => false,
				'inputSchema' => [ 'type' => 'object', 'properties' => [ 'form_id' => [ 'type' => 'integer' ] ], 'required' => [ 'form_id' ] ],
				'handler'     => [ __CLASS__, 'get_form_stats' ],
			],
			[
				'name'        => 'list_integrations',
				'description' => 'Lists every available integration module (Webhook, Mailchimp, Slack, HubSpot, Google Sheets, ...) and whether each is site-wide connected.',
				'write'       => false,
				'inputSchema' => [ 'type' => 'object', 'properties' => new \stdClass(), 'required' => [] ],
				'handler'     => [ __CLASS__, 'list_integrations' ],
			],
			[
				'name'        => 'get_payment_summary',
				'description' => 'Total payment revenue collected, optionally within a date range (YYYY-MM-DD).',
				'write'       => false,
				'inputSchema' => [
					'type'       => 'object',
					'properties' => [
						'date_from' => [ 'type' => 'string' ],
						'date_to'   => [ 'type' => 'string' ],
					],
					'required'   => [],
				],
				'handler'     => [ __CLASS__, 'get_payment_summary' ],
			],
			[
				'name'        => 'get_activity_log',
				'description' => 'Recent site activity (forms created/updated/deleted, entries deleted, settings changed, ...), paginated.',
				'write'       => false,
				'inputSchema' => [
					'type'       => 'object',
					'properties' => [
						'page'     => [ 'type' => 'integer', 'minimum' => 1 ],
						'per_page' => [ 'type' => 'integer', 'minimum' => 1, 'maximum' => 100 ],
					],
					'required'   => [],
				],
				'handler'     => [ __CLASS__, 'get_activity_log' ],
			],

			// --- Write tools (preview-then-confirm) ---
			[
				'name'        => 'create_form',
				'description' => 'Creates a new form with a title and an optional list of fields.',
				'write'       => true,
				'inputSchema' => [
					'type'       => 'object',
					'properties' => [
						'title'  => [ 'type' => 'string' ],
						'fields' => [ 'type' => 'array', 'description' => 'Optional. Each item: { id, type, label, ... } — same shape the builder saves.' ],
					],
					'required'   => [ 'title' ],
				],
				'preview'     => [ __CLASS__, 'preview_create_form' ],
				'execute'     => [ __CLASS__, 'execute_create_form' ],
			],
			[
				'name'        => 'update_form_fields',
				'description' => 'Replaces a form\'s field list wholesale.',
				'write'       => true,
				'inputSchema' => [ 'type' => 'object', 'properties' => [ 'form_id' => [ 'type' => 'integer' ], 'fields' => [ 'type' => 'array' ] ], 'required' => [ 'form_id', 'fields' ] ],
				'preview'     => [ __CLASS__, 'preview_update_form_fields' ],
				'execute'     => [ __CLASS__, 'execute_update_form_fields' ],
			],
			[
				'name'        => 'update_submission_status',
				'description' => 'Marks one submission as read, unread, or spam.',
				'write'       => true,
				'inputSchema' => [ 'type' => 'object', 'properties' => [ 'submission_id' => [ 'type' => 'integer' ], 'status' => [ 'type' => 'string', 'enum' => [ 'unread', 'read', 'spam' ] ] ], 'required' => [ 'submission_id', 'status' ] ],
				'preview'     => [ __CLASS__, 'preview_update_submission_status' ],
				'execute'     => [ __CLASS__, 'execute_update_submission_status' ],
			],
			[
				'name'        => 'bulk_update_submission_status',
				'description' => 'Marks multiple submissions as read, unread, or spam in one call.',
				'write'       => true,
				'inputSchema' => [ 'type' => 'object', 'properties' => [ 'submission_ids' => [ 'type' => 'array', 'items' => [ 'type' => 'integer' ] ], 'status' => [ 'type' => 'string', 'enum' => [ 'unread', 'read', 'spam' ] ] ], 'required' => [ 'submission_ids', 'status' ] ],
				'preview'     => [ __CLASS__, 'preview_bulk_update_submission_status' ],
				'execute'     => [ __CLASS__, 'execute_bulk_update_submission_status' ],
			],
			[
				'name'        => 'delete_submission',
				'description' => 'Permanently deletes one submission. Cannot be undone.',
				'write'       => true,
				'inputSchema' => [ 'type' => 'object', 'properties' => [ 'submission_id' => [ 'type' => 'integer' ] ], 'required' => [ 'submission_id' ] ],
				'preview'     => [ __CLASS__, 'preview_delete_submission' ],
				'execute'     => [ __CLASS__, 'execute_delete_submission' ],
			],
			[
				'name'        => 'add_submission_note',
				'description' => 'Adds an internal note to a submission (visible to site admins only, never to the submitter).',
				'write'       => true,
				'inputSchema' => [ 'type' => 'object', 'properties' => [ 'submission_id' => [ 'type' => 'integer' ], 'note' => [ 'type' => 'string' ] ], 'required' => [ 'submission_id', 'note' ] ],
				'preview'     => [ __CLASS__, 'preview_add_submission_note' ],
				'execute'     => [ __CLASS__, 'execute_add_submission_note' ],
			],
		];
	}

	public static function find( $name ) {
		foreach ( self::all() as $tool ) {
			if ( $tool['name'] === $name ) {
				return $tool;
			}
		}
		return null;
	}

	// ---------------------------------------------------------------
	// Read tool handlers
	// ---------------------------------------------------------------

	public static function get_forms_context( array $args ) {
		return [
			'forms_total'     => Form::count(),
			'forms_published' => Form::count( 'published' ),
			'entries_total'   => Entry::count_all(),
			'entries_unread'  => Entry::count_unread(),
		];
	}

	public static function list_forms( array $args ) {
		return Form::query( [
			'status'   => $args['status'] ?? 'all',
			'search'   => $args['search'] ?? '',
			'page'     => $args['page'] ?? 1,
			'per_page' => $args['per_page'] ?? 20,
		] );
	}

	public static function get_form( array $args ) {
		$form = Form::get( (int) ( $args['form_id'] ?? 0 ) );
		return $form ? $form : new \WP_Error( 'chargeforms_mcp_not_found', __( 'Form not found.', 'chargeforms' ) );
	}

	public static function validate_form_blueprint( array $args ) {
		$fields = is_array( $args['fields'] ?? null ) ? $args['fields'] : [];
		return \ChargeForms\Includes\Field_Type_Gate::validate_blueprint( $fields );
	}

	public static function list_submissions( array $args ) {
		return Entry::query( [
			'form_id'  => $args['form_id'] ?? 0,
			'status'   => $args['status'] ?? 'all',
			'search'   => $args['search'] ?? '',
			'page'     => $args['page'] ?? 1,
			'per_page' => $args['per_page'] ?? 20,
		] );
	}

	public static function get_submission( array $args ) {
		$entry = Entry::get( (int) ( $args['submission_id'] ?? 0 ) );
		return $entry ? $entry : new \WP_Error( 'chargeforms_mcp_not_found', __( 'Submission not found.', 'chargeforms' ) );
	}

	public static function get_form_stats( array $args ) {
		$form_id = (int) ( $args['form_id'] ?? 0 );
		if ( ! Form::get( $form_id ) ) {
			return new \WP_Error( 'chargeforms_mcp_not_found', __( 'Form not found.', 'chargeforms' ) );
		}
		return [
			'form_id'      => $form_id,
			'total'        => Entry::count_for_form( $form_id ),
			'unread'       => Entry::query( [ 'form_id' => $form_id, 'status' => 'unread', 'per_page' => 1 ] )['total'],
		];
	}

	public static function list_integrations( array $args ) {
		$items = [];
		foreach ( Integration_Manager::all() as $key => $integration ) {
			$items[] = [
				'key'   => $key,
				'label' => $integration->label(),
			];
		}
		return [ 'items' => $items ];
	}

	public static function get_payment_summary( array $args ) {
		return [
			'total' => Entry::payment_total( $args['date_from'] ?? '', $args['date_to'] ?? '' ),
		];
	}

	public static function get_activity_log( array $args ) {
		return Activity_Log::query( [
			'page'     => $args['page'] ?? 1,
			'per_page' => $args['per_page'] ?? 20,
		] );
	}

	// ---------------------------------------------------------------
	// Write tool previews (read-only — describe, never perform)
	// ---------------------------------------------------------------

	public static function preview_create_form( array $args ) {
		$fields    = is_array( $args['fields'] ?? null ) ? $args['fields'] : [];
		$blueprint = \ChargeForms\Includes\Field_Type_Gate::validate_blueprint( $fields );
		return [
			'action'    => 'create_form',
			'title'     => sanitize_text_field( $args['title'] ?? '' ),
			'field_count' => $blueprint['field_count'],
			'fields'    => self::blueprint_summary( $fields ),
			'validation' => $blueprint,
			'will_write' => $blueprint['valid'],
		];
	}

	public static function preview_update_form_fields( array $args ) {
		$form = Form::get( (int) ( $args['form_id'] ?? 0 ) );
		if ( ! $form ) {
			return new \WP_Error( 'chargeforms_mcp_not_found', __( 'Form not found.', 'chargeforms' ) );
		}
		$fields    = is_array( $args['fields'] ?? null ) ? $args['fields'] : [];
		$blueprint = \ChargeForms\Includes\Field_Type_Gate::validate_blueprint( $fields, $form['fields'] ?? [] );
		return [
			'action'         => 'update_form_fields',
			'form_id'        => (int) $form['id'],
			'form_title'     => $form['title'],
			'current_count'  => count( $form['fields'] ),
			'field_count'    => $blueprint['field_count'],
			'fields'         => self::blueprint_summary( $fields ),
			'validation'     => $blueprint,
			'will_write'     => $blueprint['valid'],
		];
	}

	/** Compact, non-sensitive field metadata suitable for an AI confirmation UI. */
	private static function blueprint_summary( array $fields ) {
		$summary = [];
		$walk = function ( array $items, $depth = 0 ) use ( &$walk, &$summary ) {
			foreach ( $items as $field ) {
				if ( ! is_array( $field ) ) { continue; }
				$summary[] = [
					'id'    => sanitize_key( $field['id'] ?? '' ),
					'type'  => sanitize_key( $field['type'] ?? '' ),
					'label' => sanitize_text_field( $field['label'] ?? '' ),
					'depth' => (int) $depth,
				];
				if ( ! empty( $field['children'] ) && is_array( $field['children'] ) ) {
					$walk( $field['children'], $depth + 1 );
				}
			}
		};
		$walk( $fields );
		return $summary;
	}

	public static function preview_update_submission_status( array $args ) {
		$entry = Entry::get( (int) ( $args['submission_id'] ?? 0 ) );
		if ( ! $entry ) {
			return new \WP_Error( 'chargeforms_mcp_not_found', __( 'Submission not found.', 'chargeforms' ) );
		}
		/* translators: 1: submission id, 2: current status, 3: new status */
		return sprintf( __( 'Will change submission #%1$d from "%2$s" to "%3$s".', 'chargeforms' ), $entry['id'], $entry['status'], $args['status'] ?? '' );
	}

	public static function preview_bulk_update_submission_status( array $args ) {
		$ids = array_map( 'intval', $args['submission_ids'] ?? [] );
		/* translators: 1: number of submissions, 2: new status */
		return sprintf( __( 'Will mark %1$d submission(s) as "%2$s".', 'chargeforms' ), count( $ids ), $args['status'] ?? '' );
	}

	public static function preview_delete_submission( array $args ) {
		$entry = Entry::get( (int) ( $args['submission_id'] ?? 0 ) );
		if ( ! $entry ) {
			return new \WP_Error( 'chargeforms_mcp_not_found', __( 'Submission not found.', 'chargeforms' ) );
		}
		/* translators: %d: submission id */
		return sprintf( __( 'Will PERMANENTLY delete submission #%d. This cannot be undone.', 'chargeforms' ), $entry['id'] );
	}

	public static function preview_add_submission_note( array $args ) {
		$entry = Entry::get( (int) ( $args['submission_id'] ?? 0 ) );
		if ( ! $entry ) {
			return new \WP_Error( 'chargeforms_mcp_not_found', __( 'Submission not found.', 'chargeforms' ) );
		}
		/* translators: %d: submission id */
		return sprintf( __( 'Will add an internal note to submission #%d.', 'chargeforms' ), $entry['id'] );
	}

	// ---------------------------------------------------------------
	// Write tool executors (perform the actual change)
	// ---------------------------------------------------------------

	public static function execute_create_form( array $args ) {
		$fields = is_array( $args['fields'] ?? null ) ? $args['fields'] : [];
		$blueprint = \ChargeForms\Includes\Field_Type_Gate::validate_blueprint( $fields );
		if ( ! $blueprint['valid'] ) {
			return new \WP_Error( 'chargeforms_invalid_blueprint', __( 'The form blueprint is invalid. Validate it again and fix the reported fields before saving.', 'chargeforms' ), [ 'validation' => $blueprint ] );
		}

		// Same Pro/unbuilt-field-type gate the REST create_form route
		// enforces (\ChargeForms\Includes\Field_Type_Gate) — an MCP client
		// must not be able to insert a field type the admin UI itself
		// refuses to save.
		$gate = \ChargeForms\Includes\Field_Type_Gate::reject_locked_fields( $fields, [] );
		if ( is_wp_error( $gate ) ) {
			return $gate;
		}

		return Form::create( [
			'title'  => sanitize_text_field( $args['title'] ?? '' ),
			'fields' => $fields,
		] );
	}

	public static function execute_update_form_fields( array $args ) {
		$form_id = (int) ( $args['form_id'] ?? 0 );
		$existing = Form::get( $form_id );
		if ( ! $existing ) {
			return new \WP_Error( 'chargeforms_mcp_not_found', __( 'Form not found.', 'chargeforms' ) );
		}

		$fields = is_array( $args['fields'] ?? null ) ? $args['fields'] : [];
		$blueprint = \ChargeForms\Includes\Field_Type_Gate::validate_blueprint( $fields, $existing['fields'] ?? [] );
		if ( ! $blueprint['valid'] ) {
			return new \WP_Error( 'chargeforms_invalid_blueprint', __( 'The form blueprint is invalid. Validate it again and fix the reported fields before saving.', 'chargeforms' ), [ 'validation' => $blueprint ] );
		}
		$gate   = \ChargeForms\Includes\Field_Type_Gate::reject_locked_fields( $fields, $existing['fields'] ?? [] );
		if ( is_wp_error( $gate ) ) {
			return $gate;
		}

		return Form::update( $form_id, [ 'fields' => $fields ] );
	}

	public static function execute_update_submission_status( array $args ) {
		$id = (int) ( $args['submission_id'] ?? 0 );
		if ( ! Entry::get( $id ) ) {
			return new \WP_Error( 'chargeforms_mcp_not_found', __( 'Submission not found.', 'chargeforms' ) );
		}
		Entry::set_status( $id, sanitize_key( $args['status'] ?? '' ) );
		return Entry::get( $id );
	}

	public static function execute_bulk_update_submission_status( array $args ) {
		$status  = sanitize_key( $args['status'] ?? '' );
		$updated = [];
		foreach ( array_map( 'intval', $args['submission_ids'] ?? [] ) as $id ) {
			if ( Entry::get( $id ) ) {
				Entry::set_status( $id, $status );
				$updated[] = $id;
			}
		}
		return [ 'updated_ids' => $updated ];
	}

	public static function execute_delete_submission( array $args ) {
		$id = (int) ( $args['submission_id'] ?? 0 );
		if ( ! Entry::get( $id ) ) {
			return new \WP_Error( 'chargeforms_mcp_not_found', __( 'Submission not found.', 'chargeforms' ) );
		}
		Entry::delete( $id );
		return [ 'deleted' => true, 'submission_id' => $id ];
	}

	public static function execute_add_submission_note( array $args ) {
		$id = (int) ( $args['submission_id'] ?? 0 );
		if ( ! Entry::get( $id ) ) {
			return new \WP_Error( 'chargeforms_mcp_not_found', __( 'Submission not found.', 'chargeforms' ) );
		}
		$note = sanitize_textarea_field( $args['note'] ?? '' );
		if ( '' === $note ) {
			return new \WP_Error( 'chargeforms_mcp_invalid_args', __( 'Note text is required.', 'chargeforms' ) );
		}
		Entry::add_meta( $id, 'note', wp_json_encode( [ 'text' => $note, 'author' => __( 'AI Agent', 'chargeforms' ) ] ) );
		return [ 'added' => true, 'submission_id' => $id ];
	}
}
