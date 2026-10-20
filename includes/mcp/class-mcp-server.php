<?php

namespace ChargeForms\Includes\Mcp;

use ChargeForms\Includes\Settings;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * JSON-RPC 2.0 dispatch for the Model Context Protocol endpoint
 * (POST /chargeforms/v1/mcp — see RestApi::mcp()). Implements just the
 * three methods an MCP tool-calling client actually needs
 * (initialize, tools/list, tools/call) — no resources/prompts/sampling,
 * which ChargeForms has nothing to expose through yet.
 *
 * Every response is a well-formed JSON-RPC envelope, including for auth/
 * disabled-site failures (a JSON-RPC error object, never a bare WP REST
 * 401/404) — an MCP client only knows how to parse this shape.
 */
class Mcp_Server {

	const PROTOCOL_VERSION = '2024-11-05';

	/** @param int $user_id 0 if the request resolved to no authenticated WP user (e.g. no/invalid Application Password). */
	public static function handle( array $request, $user_id ) {
		$id     = $request['id'] ?? null;
		$method = $request['method'] ?? '';
		$params = is_array( $request['params'] ?? null ) ? $request['params'] : [];

		if ( ! Settings::get( 'mcp_enabled', false ) ) {
			return self::error( $id, -32000, __( 'MCP is not enabled for this site.', 'chargeforms' ) );
		}

		switch ( $method ) {
			case 'initialize':
				return self::result( $id, [
					'protocolVersion' => self::PROTOCOL_VERSION,
					'capabilities'    => [ 'tools' => new \stdClass() ],
					'serverInfo'      => [ 'name' => 'chargeforms', 'version' => defined( 'CHARGEFORMS_VERSION' ) ? CHARGEFORMS_VERSION : '0.0.0' ],
				] );

			case 'notifications/initialized':
				// A notification (no reply expected per JSON-RPC 2.0 — no
				// "id"), but if a client sent one anyway, ack it harmlessly.
				return null === $id ? null : self::result( $id, new \stdClass() );

			case 'ping':
				return self::result( $id, new \stdClass() );

			case 'tools/list':
				if ( ! self::authorized( $user_id ) ) {
					return self::error( $id, -32001, __( 'Unauthorized — connect with a WordPress Application Password for a user allowed to manage ChargeForms.', 'chargeforms' ) );
				}
				return self::result( $id, [ 'tools' => array_map( [ __CLASS__, 'describe_tool' ], Mcp_Tools::all() ) ] );

			case 'tools/call':
				if ( ! self::authorized( $user_id ) ) {
					return self::error( $id, -32001, __( 'Unauthorized — connect with a WordPress Application Password for a user allowed to manage ChargeForms.', 'chargeforms' ) );
				}
				return self::call_tool( $id, $params, $user_id );

			default:
				return self::error( $id, -32601, sprintf( /* translators: %s: JSON-RPC method name */ __( 'Unknown method "%s".', 'chargeforms' ), $method ) );
		}
	}

	private static function authorized( $user_id ) {
		return $user_id && user_can( $user_id, 'chargeforms_manage_forms' );
	}

	/** Strips internal keys (name, handler, preview, execute) down to the {name, description, inputSchema} shape an MCP client's tools/list expects. */
	private static function describe_tool( array $tool ) {
		return [
			'name'        => $tool['name'],
			'description' => $tool['description'],
			'inputSchema' => $tool['inputSchema'],
		];
	}

	/**
	 * Dispatches one tool call. Read tools execute immediately. Write
	 * tools go through Mcp_Confirm: no (valid) confirm_token yet ->
	 * returns a preview + a fresh token; a valid token -> performs the
	 * write. args passed to preview()/execute()/the read handler always
	 * excludes confirm_token itself, so it's never part of what gets
	 * hashed or acted on.
	 */
	private static function call_tool( $id, array $params, $user_id ) {
		$name = $params['name'] ?? '';
		$args = is_array( $params['arguments'] ?? null ) ? $params['arguments'] : [];

		$tool = Mcp_Tools::find( $name );
		if ( ! $tool ) {
			return self::error( $id, -32602, sprintf( /* translators: %s: tool name */ __( 'Unknown tool "%s".', 'chargeforms' ), $name ) );
		}

		$confirm_token = $args['confirm_token'] ?? null;
		unset( $args['confirm_token'] );

		if ( empty( $tool['write'] ) ) {
			return self::tool_result( $id, call_user_func( $tool['handler'], $args ) );
		}

		if ( $confirm_token && Mcp_Confirm::verify( $confirm_token, $name, $args, $user_id ) ) {
			$result = call_user_func( $tool['execute'], $args );
			return self::tool_result( $id, is_wp_error( $result ) ? $result : [ 'status' => 'completed', 'result' => $result ] );
		}

		$preview = call_user_func( $tool['preview'], $args );
		if ( is_wp_error( $preview ) ) {
			return self::tool_result( $id, $preview );
		}

		return self::tool_result( $id, [
			'status'        => 'confirmation_required',
			'preview'       => $preview,
			'confirm_token' => Mcp_Confirm::issue( $name, $args, $user_id ),
			'note'          => __( 'Call this tool again with these exact same arguments plus this confirm_token to perform the change.', 'chargeforms' ),
		] );
	}

	/** Wraps a tool's return value in MCP's { content: [ { type: 'text', text } ] } shape — a WP_Error becomes isError:true with its message as the text. */
	private static function tool_result( $id, $value ) {
		if ( is_wp_error( $value ) ) {
			return self::result( $id, [
				'content' => [ [ 'type' => 'text', 'text' => $value->get_error_message() ] ],
				'isError' => true,
			] );
		}
		return self::result( $id, [
			'content' => [ [ 'type' => 'text', 'text' => wp_json_encode( $value ) ] ],
		] );
	}

	private static function result( $id, $result ) {
		return [ 'jsonrpc' => '2.0', 'id' => $id, 'result' => $result ];
	}

	private static function error( $id, $code, $message ) {
		return [ 'jsonrpc' => '2.0', 'id' => $id, 'error' => [ 'code' => $code, 'message' => $message ] ];
	}
}
