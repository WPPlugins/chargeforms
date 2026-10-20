<?php

namespace ChargeForms\Includes\Logic;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * PHP mirror of assets/src/builder/logic/dataSources/builtins.js — same
 * camelCase key names in `$context['extra']` as the JS side
 * (`urlParams`/`currentUser`/`userRoles`/`postMeta`/`userMeta`/
 * `cookies`), not PHP-conventional snake_case. This was a real,
 * previously-inert bug: an earlier version of this file read
 * `url_params`/`current_user`/`user_roles`/`post_meta`/`user_meta`
 * (snake_case) while every populator of `extra` — this class's own JS
 * mirror, and Includes\Logic\Context_Builder — always wrote camelCase.
 * The mismatch went unnoticed because nothing populated `extra` at all
 * until Context_Builder existed, so every one of these sources silently
 * resolved to nothing regardless of which case convention "won." Found
 * by actually wiring real data through and testing end-to-end, not by
 * inspection — a reminder that a mirrored-but-never-exercised code path
 * can drift silently. Keys must match `Context_Builder::build_extra()`'s
 * output exactly, always.
 */
class Builtin_Data_Sources {

	private static $registered = false;

	public static function register_all() {
		if ( self::$registered ) {
			return;
		}
		self::$registered = true;

		Data_Source_Registry::register( [ 'id' => 'field', 'label' => 'Form Field', 'resolve' => fn( $ref, $context ) => $context['field_values'][ $ref ] ?? null ] );
		Data_Source_Registry::register( [ 'id' => 'hiddenField', 'label' => 'Hidden Field', 'resolve' => fn( $ref, $context ) => $context['field_values'][ $ref ] ?? null ] );
		Data_Source_Registry::register( [ 'id' => 'urlParam', 'label' => 'URL Parameter', 'resolve' => fn( $ref, $context ) => $context['extra']['urlParams'][ $ref ] ?? null ] );
		Data_Source_Registry::register( [ 'id' => 'currentUser', 'label' => 'Current User', 'resolve' => fn( $ref, $context ) => $context['extra']['currentUser'][ $ref ] ?? null ] );
		Data_Source_Registry::register( [ 'id' => 'userRole', 'label' => 'User Role', 'resolve' => fn( $ref, $context ) => $context['extra']['userRoles'] ?? null ] );
		Data_Source_Registry::register( [ 'id' => 'postMeta', 'label' => 'Post Meta', 'resolve' => fn( $ref, $context ) => $context['extra']['postMeta'][ $ref ] ?? null ] );
		Data_Source_Registry::register( [ 'id' => 'userMeta', 'label' => 'User Meta', 'resolve' => fn( $ref, $context ) => $context['extra']['userMeta'][ $ref ] ?? null ] );
		Data_Source_Registry::register( [ 'id' => 'cookie', 'label' => 'Cookie', 'resolve' => fn( $ref, $context ) => $context['extra']['cookies'][ $ref ] ?? null ] );
		Data_Source_Registry::register( [ 'id' => 'query', 'label' => 'Query String', 'resolve' => fn( $ref, $context ) => $context['extra']['urlParams'][ $ref ] ?? null ] );
	}
}
