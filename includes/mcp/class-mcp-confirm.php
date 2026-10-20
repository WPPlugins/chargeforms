<?php

namespace ChargeForms\Includes\Mcp;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Stateless preview-then-confirm tokens for write tools. An AI agent
 * calling a write tool (create_form, delete_submission, ...) without a
 * confirm_token gets back a description of what WOULD happen plus a fresh
 * token; only a second call, echoing that exact token back, actually
 * performs the write. This is the concrete mechanism behind "tools that
 * change data require a preview-then-confirm step before they write" —
 * an agent (or a prompt-injected instruction hidden inside form data it
 * read) can never cause a write with a single call.
 *
 * Deterministic and stateless — no database row to create/clean up — the
 * same "hash the exact operation, verify by re-hashing" shape Draft_Token
 * and SubmissionHandler::optin_token() already use elsewhere in this
 * codebase, bound to the tool name, its exact arguments, and the calling
 * user id so a token can't be replayed against different arguments or by
 * a different user than the one it was issued to.
 */
class Mcp_Confirm {

	const TTL_SECONDS = 300;

	/** Deterministic signature over (tool, args, user, expiry) — never includes confirm_token itself, which callers must strip from $args before hashing on both issue and verify. */
	private static function signature( $tool, array $args, $user_id, $expires ) {
		ksort( $args );
		return wp_hash( 'chargeforms_mcp|' . $tool . '|' . wp_json_encode( $args ) . '|' . (int) $user_id . '|' . (int) $expires );
	}

	/** Issues a fresh token for this exact (tool, args, user) — call this to build the "preview" response. */
	public static function issue( $tool, array $args, $user_id ) {
		$expires = time() + self::TTL_SECONDS;
		return $expires . '.' . self::signature( $tool, $args, $user_id, $expires );
	}

	/** True only if $token was issued for this exact (tool, args, user) and hasn't expired. */
	public static function verify( $token, $tool, array $args, $user_id ) {
		if ( ! is_string( $token ) || false === strpos( $token, '.' ) ) {
			return false;
		}
		list( $expires, $signature ) = explode( '.', $token, 2 );
		if ( ! ctype_digit( $expires ) || (int) $expires < time() ) {
			return false;
		}
		return hash_equals( self::signature( $tool, $args, $user_id, (int) $expires ), $signature );
	}
}
