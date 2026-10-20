<?php

namespace ChargeForms\Includes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Purges expired drafts — same boot()/schedule/unschedule cron shape as
 * Email_Summaries and Subscription_Reconciler (see those classes). Runs
 * daily; each expired draft is deleted via Draft::delete(), which also
 * removes its staged files (both the wp_chargeforms_draft_files rows and
 * the physical files under uploads/chargeforms-private/drafts/) — there is no
 * separate "purge orphaned files" pass, because every code path that
 * removes a draft row (this cron, Draft_Service::convert_to_entry(),
 * Draft_Service::discard()) already goes through the same Draft::delete()
 * that cleans up its files, so an orphan (a file with no owning row)
 * can't normally occur.
 */
class Draft_Cleanup {

	const CRON_HOOK = 'chargeforms_draft_cleanup';

	/** Capped per run, same reasoning as Subscription_Reconciler::BATCH_SIZE — a large site with many long-expired drafts catches up gradually across several daily runs instead of one run issuing an unbounded number of deletes (each of which may also touch the filesystem). */
	const BATCH_SIZE = 200;

	public static function boot() {
		add_action( 'init', [ __CLASS__, 'maybe_schedule' ] );
		add_action( self::CRON_HOOK, [ __CLASS__, 'run' ] );
	}

	public static function maybe_schedule() {
		if ( ! wp_next_scheduled( self::CRON_HOOK ) ) {
			wp_schedule_event( time(), 'daily', self::CRON_HOOK );
		}
	}

	public static function unschedule() {
		$timestamp = wp_next_scheduled( self::CRON_HOOK );
		if ( $timestamp ) {
			wp_unschedule_event( $timestamp, self::CRON_HOOK );
		}
	}

	public static function run() {
		foreach ( Draft::expired_ids( self::BATCH_SIZE ) as $id ) {
			Draft::delete( $id );
		}
	}
}
