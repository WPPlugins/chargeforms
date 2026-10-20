<?php

namespace ChargeForms\Includes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Weekly "how are your forms doing" digest email (Global Settings > Email
 * Summaries). WP-Cron has no built-in "weekly, on a specific day" schedule,
 * so this runs a lightweight daily check instead: if today matches the
 * configured day and this week's summary hasn't gone out yet, send it.
 * Simpler and more robust than juggling reschedule-on-setting-change logic.
 *
 * The email itself is a real HTML report (inline-styled table markup, since
 * email clients don't reliably support <style> blocks or external CSS) with
 * a CSV attachment carrying the same per-form numbers — previously this was
 * a bare plain-text paragraph with no attachment at all.
 */
class Email_Summaries {

	const CRON_HOOK = 'chargeforms_daily_summary_check';
	const LAST_SENT_OPTION = 'chargeforms_last_summary_sent_week';

	public static function boot() {
		add_action( 'init', [ __CLASS__, 'maybe_schedule' ] );
		add_action( self::CRON_HOOK, [ __CLASS__, 'maybe_send' ] );
		add_action( 'admin_post_chargeforms_send_test_summary', [ __CLASS__, 'handle_send_test' ] );
	}

	/**
	 * "Send me a test" button on the Email Summaries screen (mockup:
	 * design_handoff_chargeforms/ChargeForms Screens.dc.html, "What gets
	 * sent" card) — fires the real report immediately to whatever
	 * recipient is currently configured, bypassing the once-a-week dedupe
	 * gate maybe_send() uses, so a site owner can preview it without
	 * waiting for the scheduled day.
	 */
	public static function handle_send_test() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_send_test_summary' ) ) {
			wp_die( esc_html__( 'You are not allowed to do that.', 'chargeforms' ) );
		}

		self::send();

		wp_safe_redirect( add_query_arg( 'chargeforms_test_summary', '1', wp_get_referer() ?: admin_url( 'admin.php?page=chargeforms-settings' ) ) );
		exit;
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

	public static function maybe_send() {
		if ( ! Settings::get( 'email_summaries_enabled' ) ) {
			return;
		}

		$today      = strtolower( current_time( 'l' ) ); // e.g. "monday"
		$target_day = Settings::get( 'email_summaries_day', 'monday' );

		if ( $today !== $target_day ) {
			return;
		}

		$this_week = current_time( 'oW' ); // ISO year+week, e.g. "202629" — stable dedupe key
		if ( get_option( self::LAST_SENT_OPTION ) === $this_week ) {
			return; // Already sent this week (e.g. cron ran twice the same day).
		}

		self::send();
		update_option( self::LAST_SENT_OPTION, $this_week );
	}

	private static function send() {
		$to = 'custom' === Settings::get( 'email_summaries_send_to' )
			? Settings::get( 'email_summaries_custom_email' )
			: get_option( 'admin_email' );

		if ( ! $to || ! is_email( $to ) ) {
			return;
		}

		$now   = current_time( 'mysql', true );
		$since = gmdate( 'Y-m-d 00:00:00', strtotime( '-6 days' ) );
		$forms = Form::all();

		$form_ids     = array_column( $forms, 'id' );
		$weekly_counts = Entry::count_by_form( $form_ids, $since, $now );
		$total_counts  = Entry::count_by_form( $form_ids );
		$total_week    = Entry::count_since( $since );
		// Sums across every gateway/currency an entry paid in — displayed
		// under the site's own configured currency, same "one currency
		// assumed" convention the Payments admin page already uses for its
		// own totals; a genuinely multi-currency site's number here is
		// only as accurate as that existing assumption already was.
		$revenue_week  = Entry::payment_total( $since, $now );

		// Only forms with at least one entry, ever — an all-zero row for a
		// form nobody has ever submitted is noise in a "how are things
		// going" digest, not signal. Sorted by this week's volume (most
		// active form first) so the report leads with what actually
		// changed, not alphabetical order.
		$rows = [];
		foreach ( $forms as $form ) {
			$total = $total_counts[ $form['id'] ] ?? 0;
			if ( $total < 1 ) {
				continue;
			}
			$rows[] = [
				'title'       => $form['title'],
				'this_week'   => $weekly_counts[ $form['id'] ] ?? 0,
				'all_time'    => $total,
			];
		}
		usort( $rows, fn( $a, $b ) => $b['this_week'] <=> $a['this_week'] );

		$site_name  = wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES );
		$entries_url = admin_url( 'admin.php?page=chargeforms-entries' );
		$date_range  = sprintf(
			/* translators: 1: start date, 2: end date */
			__( '%1$s – %2$s', 'chargeforms' ),
			date_i18n( get_option( 'date_format' ), strtotime( $since ) ),
			date_i18n( get_option( 'date_format' ) )
		);

		$subject = Settings::get( 'email_summaries_subject', __( 'Your weekly ChargeForms report', 'chargeforms' ) );
		$body    = self::render_html( $site_name, $date_range, $total_week, $revenue_week, $rows, $entries_url );

		$csv_path    = self::build_csv( $rows, $date_range );
		$attachments = $csv_path ? [ $csv_path ] : [];

		wp_mail( $to, $subject, $body, [ 'Content-Type: text/html; charset=UTF-8' ], $attachments );

		if ( $csv_path && file_exists( $csv_path ) ) {
			wp_delete_file( $csv_path );
		}
	}

	/**
	 * A real CSV, not just a nicer-looking email — the "proper file" a site
	 * owner can open in a spreadsheet, forward, or archive, matching what
	 * the Entries screen's own Export already produces for a single form's
	 * submissions. Written to a temp file (wp_tempnam(), the same approach
	 * core itself uses for mail attachments) since wp_mail() attachments
	 * must be real filesystem paths, not in-memory strings; deleted right
	 * after send() hands off to wp_mail() since nothing needs it afterward.
	 */
	private static function build_csv( array $rows, $date_range ) {
		// wp_tempnam() lives in wp-admin/includes/file.php, which is only
		// autoloaded in wp-admin requests — this whole class runs from
		// WP-Cron (a background, non-admin context), so without this it's
		// a hard fatal (Call to undefined function) the very first time the
		// weekly cron actually fires, never during any admin-side testing
		// that happens to load wp-admin's own includes incidentally.
		if ( ! function_exists( 'wp_tempnam' ) ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
		}
		$path = wp_tempnam( 'chargeforms-weekly-report.csv' );
		if ( ! $path ) {
			return null;
		}

		$handle = fopen( $path, 'w' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen
		if ( ! $handle ) {
			return null;
		}

		// A UTF-8 BOM so Excel (the most common opener for a mailed CSV)
		// renders non-ASCII form titles correctly instead of mangling them.
		fwrite( $handle, "\xEF\xBB\xBF" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite
		fputcsv( $handle, [ __( 'ChargeForms Weekly Report', 'chargeforms' ) ] );
		fputcsv( $handle, [ $date_range ] );
		fputcsv( $handle, [] );
		fputcsv( $handle, [ __( 'Form', 'chargeforms' ), __( 'Entries This Week', 'chargeforms' ), __( 'Entries All-Time', 'chargeforms' ) ] );
		// A form title is user-controlled (whoever built the form named it) —
		// csv_safe_cell() is the same OWASP-recommended CSV-injection guard
		// Entry_Exporter already applies to every exported cell, reused here
		// rather than a second copy of the same formula-prefix check.
		foreach ( $rows as $row ) {
			fputcsv( $handle, array_map( [ Entry_Exporter::class, 'csv_safe_cell' ], [ $row['title'], $row['this_week'], $row['all_time'] ] ) );
		}
		fclose( $handle ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose

		return $path;
	}

	/**
	 * Inline-styled table markup, not a <style> block — Gmail, Outlook, and
	 * most other mail clients strip <style> tags or apply them
	 * inconsistently, so every real transactional-email template (the kind
	 * this needs to read as "professional," not just "renders") inlines
	 * every rule directly on the element. Deliberately plain, table-based
	 * layout for the same reason: flexbox/grid support across mail clients
	 * is still unreliable in a way it hasn't been in browsers for a decade.
	 */
	private static function render_html( $site_name, $date_range, $total_week, $revenue_week, array $rows, $entries_url ) {
		$accent      = '#6c4ef5';
		$accent_dark = '#5636d6';
		$ink         = '#1e1f21';
		$muted       = '#6b7280';
		$border      = '#e5e7eb';
		$bg          = '#f5f7fa';

		ob_start();
		?>
		<!DOCTYPE html>
		<html <?php language_attributes(); ?>>
		<head>
			<meta charset="<?php bloginfo( 'charset' ); ?>">
			<meta name="viewport" content="width=device-width, initial-scale=1">
			<title><?php esc_html_e( 'Your weekly ChargeForms report', 'chargeforms' ); ?></title>
		</head>
		<body style="margin:0; padding:0; background:<?php echo esc_attr( $bg ); ?>; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
			<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:<?php echo esc_attr( $bg ); ?>; padding:32px 16px;">
				<tr>
					<td align="center">
						<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px; max-width:100%; background:#ffffff; border-radius:10px; overflow:hidden; box-shadow:0 1px 3px rgba(15,23,42,0.08);">

							<!-- Header -->
							<tr>
								<td style="background:linear-gradient(135deg, <?php echo esc_attr( $accent_dark ); ?>, <?php echo esc_attr( $accent ); ?>); padding:28px 32px;">
									<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
										<tr>
											<td style="font-size:15px; font-weight:700; color:#ffffff; letter-spacing:0.02em;">
												ChargeForms
											</td>
											<td align="right" style="font-size:12px; font-weight:600; color:rgba(255,255,255,0.85); text-transform:uppercase; letter-spacing:0.06em;">
												<?php esc_html_e( 'Weekly Report', 'chargeforms' ); ?>
											</td>
										</tr>
									</table>
								</td>
							</tr>

							<!-- Hero stat -->
							<tr>
								<td style="padding:32px 32px 24px;">
									<p style="margin:0 0 4px; font-size:13px; color:<?php echo esc_attr( $muted ); ?>;">
										<?php echo esc_html( sprintf( /* translators: %s: site name */ __( '%s — submissions summary', 'chargeforms' ), $site_name ) ); ?>
									</p>
									<p style="margin:0 0 2px; font-size:36px; font-weight:800; color:<?php echo esc_attr( $ink ); ?>; line-height:1.2;">
										<?php echo esc_html( number_format_i18n( $total_week ) ); ?>
									</p>
									<p style="margin:0; font-size:14px; color:<?php echo esc_attr( $muted ); ?>;">
										<?php
										printf(
											/* translators: %s: date range, e.g. "Jan 1 – Jan 7, 2026" */
											esc_html__( 'new submissions · %s', 'chargeforms' ),
											esc_html( $date_range )
										);
										?>
									</p>
								</td>
							</tr>

							<?php if ( $revenue_week > 0 ) : ?>
							<!-- Revenue hero stat — omitted entirely for a site with no payments this week, same "no noise for what isn't happening" reasoning as the per-form table below only listing forms with real entries. -->
							<tr>
								<td style="padding:0 32px 24px;">
									<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:<?php echo esc_attr( $bg ); ?>; border-radius:8px;">
										<tr>
											<td style="padding:16px 20px;">
												<p style="margin:0 0 2px; font-size:11px; font-weight:700; color:<?php echo esc_attr( $muted ); ?>; text-transform:uppercase; letter-spacing:0.05em;">
													<?php esc_html_e( 'Revenue this week', 'chargeforms' ); ?>
												</p>
												<p style="margin:0; font-size:24px; font-weight:800; color:<?php echo esc_attr( $accent_dark ); ?>;">
													<?php echo esc_html( strtoupper( Settings::get( 'stripe_currency', 'usd' ) ) . ' ' . number_format_i18n( $revenue_week, 2 ) ); ?>
												</p>
											</td>
										</tr>
									</table>
								</td>
							</tr>
							<?php endif; ?>

							<!-- Per-form table -->
							<tr>
								<td style="padding:0 32px 8px;">
									<?php if ( empty( $rows ) ) : ?>
										<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:<?php echo esc_attr( $bg ); ?>; border-radius:8px;">
											<tr>
												<td style="padding:20px; font-size:13px; color:<?php echo esc_attr( $muted ); ?>; text-align:center;">
													<?php esc_html_e( 'No forms have any entries yet.', 'chargeforms' ); ?>
												</td>
											</tr>
										</table>
									<?php else : ?>
										<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
											<tr>
												<td style="padding:8px 0; font-size:11px; font-weight:700; color:<?php echo esc_attr( $muted ); ?>; text-transform:uppercase; letter-spacing:0.05em; border-bottom:2px solid <?php echo esc_attr( $border ); ?>;">
													<?php esc_html_e( 'Form', 'chargeforms' ); ?>
												</td>
												<td align="right" style="padding:8px 0; font-size:11px; font-weight:700; color:<?php echo esc_attr( $muted ); ?>; text-transform:uppercase; letter-spacing:0.05em; border-bottom:2px solid <?php echo esc_attr( $border ); ?>; white-space:nowrap;">
													<?php esc_html_e( 'This Week', 'chargeforms' ); ?>
												</td>
												<td align="right" style="padding:8px 0; font-size:11px; font-weight:700; color:<?php echo esc_attr( $muted ); ?>; text-transform:uppercase; letter-spacing:0.05em; border-bottom:2px solid <?php echo esc_attr( $border ); ?>; white-space:nowrap;">
													<?php esc_html_e( 'All-Time', 'chargeforms' ); ?>
												</td>
											</tr>
											<?php foreach ( $rows as $row ) : ?>
												<tr>
													<td style="padding:12px 0; font-size:14px; color:<?php echo esc_attr( $ink ); ?>; font-weight:600; border-bottom:1px solid <?php echo esc_attr( $border ); ?>;">
														<?php echo esc_html( $row['title'] ); ?>
													</td>
													<td align="right" style="padding:12px 0; font-size:14px; color:<?php echo $row['this_week'] > 0 ? esc_attr( $accent_dark ) : esc_attr( $muted ); ?>; font-weight:700; border-bottom:1px solid <?php echo esc_attr( $border ); ?>;">
														<?php echo esc_html( number_format_i18n( $row['this_week'] ) ); ?>
													</td>
													<td align="right" style="padding:12px 0; font-size:14px; color:<?php echo esc_attr( $muted ); ?>; border-bottom:1px solid <?php echo esc_attr( $border ); ?>;">
														<?php echo esc_html( number_format_i18n( $row['all_time'] ) ); ?>
													</td>
												</tr>
											<?php endforeach; ?>
										</table>
									<?php endif; ?>
								</td>
							</tr>

							<!-- CTA -->
							<tr>
								<td style="padding:24px 32px 32px;">
									<table role="presentation" cellpadding="0" cellspacing="0">
										<tr>
											<td style="border-radius:6px; background:<?php echo esc_attr( $accent ); ?>;">
												<a href="<?php echo esc_url( $entries_url ); ?>" style="display:inline-block; padding:11px 22px; font-size:13px; font-weight:700; color:#ffffff; text-decoration:none;">
													<?php esc_html_e( 'View All Entries', 'chargeforms' ); ?>
												</a>
											</td>
										</tr>
									</table>
									<p style="margin:14px 0 0; font-size:12px; color:<?php echo esc_attr( $muted ); ?>;">
										<?php esc_html_e( 'A full CSV breakdown of the numbers above is attached to this email.', 'chargeforms' ); ?>
									</p>
								</td>
							</tr>

							<!-- Footer -->
							<tr>
								<td style="padding:18px 32px; background:<?php echo esc_attr( $bg ); ?>; border-top:1px solid <?php echo esc_attr( $border ); ?>;">
									<p style="margin:0; font-size:11px; color:<?php echo esc_attr( $muted ); ?>; text-align:center;">
										<?php
										printf(
											/* translators: %s: site name */
											esc_html__( 'Sent by ChargeForms on %s. Manage this report under ChargeForms → Global Settings → Email Summaries.', 'chargeforms' ),
											esc_html( $site_name )
										);
										?>
									</p>
								</td>
							</tr>

						</table>
					</td>
				</tr>
			</table>
		</body>
		</html>
		<?php
		return ob_get_clean();
	}
}
