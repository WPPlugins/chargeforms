<?php

namespace ChargeForms\Admin;

use ChargeForms\Includes\Email\Email_Log;
use ChargeForms\Includes\Email\Smtp_Connection;
use ChargeForms\Includes\Entry;
use ChargeForms\Includes\Form;
use ChargeForms\Includes\Form_Start;
use ChargeForms\Includes\Icon;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * ChargeForms > Dashboard — the product's landing/command-center screen.
 *
 * Deliberately built from ONLY data that already exists elsewhere in the
 * product (Form::/Entry::/Form_Start::/Smtp_Connection::/Email_Log:: — the
 * exact same classes Forms, Entries, Reports and Settings already read
 * from), never a new metric invented for this screen. Every number here is
 * something a user could already find by clicking into another screen;
 * this page's only job is answering "what's happening right now" without
 * making them do that clicking.
 *
 * Redesign (user feedback: "simple... not showing everything in a clean
 * and professional way... user gets benefit from it"). Two real gaps
 * closed rather than just re-skinned:
 *
 *  1. The Key Metrics row only ever showed raw counts with no sense of
 *     direction — a "12" tells you nothing about whether that's better or
 *     worse than last week. Reports_Page already solved exactly this
 *     (Entry::percent_change(), Form_Start::percent_change(), a real
 *     change-badge component) for its own Key Metrics; this screen adopts
 *     the identical pattern and the identical CSS classes
 *     (.chargeforms-stat-tile--metric.is-*, .chargeforms-stat-change) so
 *     it reads as the same product, not a second, older-looking design.
 *  2. Nothing on the old Dashboard told a user what to actually DO — every
 *     card was a passive report. "Needs Attention" is new: it surfaces
 *     only the conditions that are true right now (unread backlog, failed
 *     sends, no SMTP, a form that's never received a submission) with a
 *     direct link to fix each one, and says so plainly when there's
 *     nothing to act on rather than always rendering an empty shell.
 *
 * Not the literal click target of the top-level "ChargeForms" WP-admin
 * menu item — that's still Forms_List_Page (registered on the shared
 * 'chargeforms' slug, a WP-admin convention changing it would touch
 * every existing bookmark/redirect that expects page=chargeforms to be
 * the forms list). This screen is reachable from the in-page top nav
 * (Page_Header) and its own sidebar entry instead, positioned first.
 */
class Dashboard_Page {

	const CAPABILITY = 'chargeforms_manage_forms';

	public function __construct() {
		add_action( 'admin_menu', [ $this, 'register' ], 8 );
	}

	public function register() {
		add_submenu_page(
			'chargeforms',
			__( 'Dashboard', 'chargeforms' ),
			__( 'Dashboard', 'chargeforms' ),
			self::CAPABILITY,
			'chargeforms-dashboard',
			[ $this, 'render' ]
		);
	}

	public function render() {
		if ( ! current_user_can( self::CAPABILITY ) ) {
			wp_die( esc_html__( 'You do not have permission to access this page.', 'chargeforms' ) );
		}

		$form_count = Form::count();
		?>
		<div class="wrap chargeforms-wrap chargeforms-dashboard-wrap">
			<?php Page_Header::render( 'chargeforms-dashboard' ); ?>
			<h1 class="screen-reader-text"><?php esc_html_e( 'Dashboard', 'chargeforms' ); ?></h1>

			<?php if ( 0 === $form_count ) : ?>
				<?php $this->render_first_run(); ?>
			<?php else : ?>
				<?php $this->render_populated( $form_count ); ?>
			<?php endif; ?>
		</div>
		<?php
	}

	/**
	 * First-run state: a brand-new install has no forms, so every metric
	 * below would just be a wall of zeros — a bad first impression, and
	 * not useful information anyway. One clear next action instead.
	 */
	private function render_first_run() {
		?>
		<div class="chargeforms-page-head">
			<div class="chargeforms-page-head-text">
				<h1><?php esc_html_e( 'Welcome to ChargeForms', 'chargeforms' ); ?></h1>
				<p class="chargeforms-page-head-sub"><?php esc_html_e( 'Create your first form to start collecting submissions.', 'chargeforms' ); ?></p>
			</div>
			<div class="chargeforms-page-head-actions">
				<a class="button button-primary button-hero" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-new' ) ); ?>">
					<?php esc_html_e( '+ Create Your First Form', 'chargeforms' ); ?>
				</a>
			</div>
		</div>
		<div class="chargeforms-card chargeforms-dashboard-firstrun">
			<div class="chargeforms-empty-state">
				<?php Icon::render( 'feedback' ); ?>
				<p><?php esc_html_e( 'No forms yet', 'chargeforms' ); ?></p>
				<p class="description"><?php esc_html_e( 'Start from a blank form, or pick a ready-made template — every form comes with entry management, conditional logic, and payments built in.', 'chargeforms' ); ?></p>
				<a class="button button-primary" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-new' ) ); ?>"><?php esc_html_e( 'Create a Form', 'chargeforms' ); ?></a>
			</div>
		</div>
		<?php
	}

	/**
	 * The current 7/30-day window as [date_from, date_to] — governs both
	 * the Key Metrics row and the trend chart below it, one control
	 * instead of two screens' worth of numbers silently covering
	 * different windows.
	 */
	private function resolve_range() {
		$range     = isset( $_GET['range'] ) && in_array( $_GET['range'], [ '7', '30' ], true ) ? (int) $_GET['range'] : 7; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only view filter, no state change.
		$date_to   = current_time( 'Y-m-d', true );
		$date_from = gmdate( 'Y-m-d', strtotime( "-" . ( $range - 1 ) . " days" ) );
		return [ $range, $date_from, $date_to ];
	}

	/** Same current-vs-prior-equal-length-period math Reports_Page's own prior_period() uses, so a "+18%" here means the same thing it means there. */
	private function prior_period( $date_from, $date_to ) {
		$days     = max( 1, ( strtotime( $date_to ) - strtotime( $date_from ) ) / DAY_IN_SECONDS + 1 );
		$prior_to = gmdate( 'Y-m-d', strtotime( $date_from . ' -1 day' ) );
		return [ gmdate( 'Y-m-d', strtotime( $prior_to . ' -' . ( $days - 1 ) . ' days' ) ), $prior_to ];
	}

	private function render_populated( $form_count ) {
		list( $range, $date_from, $date_to ) = $this->resolve_range();
		list( $prior_from, $prior_to )       = $this->prior_period( $date_from, $date_to );

		$trend         = Entry::counts_by_day( $range );
		$submissions   = array_sum( $trend );
		$recent        = Entry::recent( 5 );
		$unread        = Entry::count_unread();
		$smtp_connected = Smtp_Connection::count() > 0;
		$failed_emails  = Email_Log::query( [ 'status' => 'failed', 'per_page' => 1 ] )['total'];

		$all_forms   = Form::all();
		$forms_by_id = [];
		foreach ( $all_forms as $form ) {
			$forms_by_id[ $form['id'] ] = $form['title'];
		}

		/*
		 * Key Metrics — the same four numbers, the same change-badge math,
		 * and the same CSS classes Reports_Page's own Key Metrics section
		 * uses (Entry::percent_change(), Form_Start's view/conversion
		 * tracking) rather than a second, invented metric set. Genuinely
		 * new information on THIS screen, not duplicated busywork: a user
		 * previously had no reason to click into Reports just to learn
		 * whether this week is trending up or down.
		 */
		$submissions_change = Entry::percent_change( 0, $date_from, $date_to );

		$views        = Form_Start::count_total( 0, $date_from, $date_to, 'view' );
		$views_change = Form_Start::percent_change( 0, $date_from, $date_to, 'view' );

		$conversion = $views > 0 ? round( ( $submissions / $views ) * 100, 1 ) : null;

		$prior_submissions = Entry::query( [ 'date_from' => $prior_from, 'date_to' => $prior_to, 'per_page' => 1 ] )['total'];
		$prior_views       = Form_Start::count_total( 0, $prior_from, $prior_to, 'view' );
		$prior_conversion  = $prior_views > 0 ? ( $prior_submissions / $prior_views ) * 100 : null;
		$conversion_change = ( null !== $conversion && null !== $prior_conversion && $prior_conversion > 0 )
			? round( ( ( $conversion - $prior_conversion ) / $prior_conversion ) * 100 )
			: null;

		$revenue        = Entry::payment_total( $date_from, $date_to );
		$prior_revenue  = Entry::payment_total( $prior_from, $prior_to );
		$revenue_change = $prior_revenue > 0 ? round( ( ( $revenue - $prior_revenue ) / $prior_revenue ) * 100 ) : null;

		// Two bulk lookups (not one per row) so flagging a "payment received"
		// row in the activity feed below never turns into N+1 queries — the
		// same idiom Entry::get_meta_bulk()'s own docblock prescribes.
		$recent_ids      = array_column( $recent, 'id' );
		$payment_txn_ids = $recent_ids ? Entry::get_meta_bulk( $recent_ids, 'payment_transaction_id' ) : [];
		$legacy_pi_ids   = $recent_ids ? Entry::get_meta_bulk( $recent_ids, 'stripe_payment_intent_id' ) : [];
		?>
		<div class="chargeforms-page-head">
			<div class="chargeforms-page-head-text">
				<h1><?php esc_html_e( 'Dashboard', 'chargeforms' ); ?></h1>
				<p class="chargeforms-page-head-sub">
					<?php
					printf(
						/* translators: %d: number of active forms */
						esc_html( _n( 'What’s happening across your %d form right now.', 'What’s happening across your %d forms right now.', $form_count, 'chargeforms' ) ),
						(int) $form_count
					);
					?>
				</p>
			</div>
			<div class="chargeforms-page-head-actions">
				<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-entries' ) ); ?>"><?php esc_html_e( 'View Entries', 'chargeforms' ); ?></a>
				<a class="button button-primary" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-new' ) ); ?>"><?php esc_html_e( '+ Create Form', 'chargeforms' ); ?></a>
			</div>
		</div>

		<div class="chargeforms-dashboard-range-row">
			<h2 class="chargeforms-dashboard-range-label"><?php esc_html_e( 'Key Metrics', 'chargeforms' ); ?></h2>
			<div class="chargeforms-segmented-nav">
				<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-dashboard&range=7' ) ); ?>" class="<?php echo 7 === $range ? 'is-active' : ''; ?>"><?php esc_html_e( '7 days', 'chargeforms' ); ?></a>
				<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-dashboard&range=30' ) ); ?>" class="<?php echo 30 === $range ? 'is-active' : ''; ?>"><?php esc_html_e( '30 days', 'chargeforms' ); ?></a>
			</div>
		</div>

		<div class="chargeforms-stat-grid chargeforms-stat-grid-4">
			<div class="chargeforms-stat-tile chargeforms-stat-tile--metric is-primary">
				<span class="chargeforms-stat-icon is-primary"><?php Icon::render( 'inbox', 18 ); ?></span>
				<span class="chargeforms-stat-label"><?php esc_html_e( 'Submissions', 'chargeforms' ); ?></span>
				<span class="chargeforms-stat-number"><?php echo (int) $submissions; ?></span>
				<?php $this->render_change_badge( $submissions_change ); ?>
			</div>
			<div class="chargeforms-stat-tile chargeforms-stat-tile--metric is-info">
				<span class="chargeforms-stat-icon is-info"><?php Icon::render( 'eye', 18 ); ?></span>
				<span class="chargeforms-stat-label"><?php esc_html_e( 'Form Views', 'chargeforms' ); ?></span>
				<span class="chargeforms-stat-number"><?php echo (int) $views; ?></span>
				<?php $this->render_change_badge( $views_change ); ?>
			</div>
			<div class="chargeforms-stat-tile chargeforms-stat-tile--metric is-success">
				<span class="chargeforms-stat-icon is-success"><?php Icon::render( 'trending-up', 18 ); ?></span>
				<span class="chargeforms-stat-label"><?php esc_html_e( 'Conversion', 'chargeforms' ); ?></span>
				<span class="chargeforms-stat-number"><?php echo null === $conversion ? '—' : esc_html( $conversion . '%' ); ?></span>
				<?php $this->render_change_badge( $conversion_change ); ?>
			</div>
			<div class="chargeforms-stat-tile chargeforms-stat-tile--metric is-warning">
				<span class="chargeforms-stat-icon is-warning"><?php Icon::render( 'dollar-sign', 18 ); ?></span>
				<span class="chargeforms-stat-label"><?php esc_html_e( 'Revenue', 'chargeforms' ); ?></span>
				<span class="chargeforms-stat-number"><?php echo esc_html( number_format_i18n( $revenue, 2 ) ); ?></span>
				<?php $this->render_change_badge( $revenue_change ); ?>
			</div>
		</div>

		<div class="chargeforms-dashboard-columns">
			<div class="chargeforms-dashboard-main">
				<div class="chargeforms-card">
					<h2><?php esc_html_e( 'Submissions', 'chargeforms' ); ?></h2>
					<?php if ( 0 === $submissions ) : ?>
						<div class="chargeforms-empty-state"><?php Icon::render( 'chart-bar' ); ?><p><?php
						/* translators: %d: number of days in the currently selected reporting range */
						echo esc_html( sprintf( __( 'No submissions in the last %d days', 'chargeforms' ), $range ) );
						?></p></div>
					<?php else : ?>
						<?php $this->render_trend_chart( $trend ); ?>
					<?php endif; ?>
				</div>

				<div class="chargeforms-card">
					<h2><?php esc_html_e( 'Recent Activity', 'chargeforms' ); ?></h2>
					<?php if ( empty( $recent ) ) : ?>
						<div class="chargeforms-empty-state"><?php Icon::render( 'feedback' ); ?><p><?php esc_html_e( 'No submissions yet', 'chargeforms' ); ?></p></div>
					<?php else : ?>
						<ul class="chargeforms-dashboard-activity">
							<?php foreach ( $recent as $entry ) : ?>
								<?php
								$is_payment = ! empty( $payment_txn_ids[ $entry['id'] ] ) || ! empty( $legacy_pi_ids[ $entry['id'] ] );
								?>
								<li>
									<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-entries&form_id=' . (int) $entry['form_id'] . '&entry_id=' . (int) $entry['id'] ) ); ?>">
										<span class="chargeforms-activity-icon" style="<?php echo $is_payment ? 'background:var(--fc-success-soft);color:var(--fc-success-dark);' : 'background:var(--fc-primary-tint-2);color:var(--fc-primary-500);'; ?>">
											<?php Icon::render( $is_payment ? 'dollar-sign' : 'inbox' ); ?>
										</span>
										<span class="chargeforms-dashboard-activity-text">
											<span class="chargeforms-dashboard-activity-form"><?php echo esc_html( $forms_by_id[ $entry['form_id'] ] ?? __( '(deleted form)', 'chargeforms' ) ); ?></span>
											<?php if ( $is_payment ) : ?>
												<br><span class="description"><?php esc_html_e( 'Payment received', 'chargeforms' ); ?></span>
											<?php endif; ?>
										</span>
										<span class="chargeforms-dashboard-activity-when"><?php echo esc_html( human_time_diff( strtotime( $entry['created_at'] ), current_time( 'timestamp', true ) ) . ' ' . __( 'ago', 'chargeforms' ) ); ?></span>
									</a>
								</li>
							<?php endforeach; ?>
						</ul>
					<?php endif; ?>
				</div>
			</div>

			<div class="chargeforms-dashboard-side">
				<?php $this->render_needs_attention( $unread, $failed_emails, $smtp_connected, $all_forms ); ?>

				<?php
				/**
				 * Extension point for an add-on to render its own card into
				 * the Dashboard's side column, real data and all, without
				 * this class ever needing to know the add-on exists or
				 * reach into its classes — same reason the builder exposes
				 * defineFieldModule() rather than Core special-casing
				 * "booking_calendar" by name. ChargeForms Bookings is the
				 * first (only) listener today, rendering a real Bookings
				 * summary here when it's active and has at least one real
				 * booking on record.
				 *
				 * @since 0.232.0
				 */
				do_action( 'chargeforms_dashboard_side_cards' );
				?>

				<div class="chargeforms-card">
					<h2><?php esc_html_e( 'Email Delivery', 'chargeforms' ); ?></h2>
					<div class="chargeforms-dashboard-status-row">
						<span class="chargeforms-status-dot <?php echo $smtp_connected ? 'is-good' : 'is-warn'; ?>" aria-hidden="true"></span>
						<span>
							<?php
							echo $smtp_connected
								? esc_html__( 'SMTP connected', 'chargeforms' )
								: esc_html__( 'No SMTP connection configured', 'chargeforms' );
							?>
						</span>
					</div>
					<p class="description" style="margin-top:10px;">
						<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-settings&section=email-delivery' ) ); ?>"><?php esc_html_e( 'Manage email settings →', 'chargeforms' ); ?></a>
					</p>
				</div>

				<?php $this->render_top_forms( $all_forms ); ?>

				<div class="chargeforms-card">
					<h2><?php esc_html_e( 'Quick Actions', 'chargeforms' ); ?></h2>
					<div class="chargeforms-dashboard-quick-actions">
						<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-new' ) ); ?>"><?php esc_html_e( 'Create a Form', 'chargeforms' ); ?></a>
						<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-reports' ) ); ?>"><?php esc_html_e( 'View Reports', 'chargeforms' ); ?></a>
						<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-integrations' ) ); ?>"><?php esc_html_e( 'Connect an Integration', 'chargeforms' ); ?></a>
					</div>
				</div>
			</div>
		</div>
		<?php
	}

	/**
	 * New: consolidates every condition on this site that's actually
	 * worth acting on into one place, each row a direct link to fix it —
	 * replacing the old Dashboard's habit of scattering one warning row
	 * inside "Email Delivery" and leaving everything else (an idle unread
	 * backlog, a form nobody's ever tested) entirely unsurfaced anywhere
	 * on this screen. Renders a plain "all clear" state rather than
	 * nothing at all when every condition is false — a dashboard that
	 * goes silent when things are fine is indistinguishable from one that
	 * forgot to check.
	 */
	private function render_needs_attention( $unread, $failed_emails, $smtp_connected, array $all_forms ) {
		$items = [];

		if ( $unread > 0 ) {
			$items[] = [
				'icon'  => 'mail',
				'tone'  => 'is-warn',
				'text'  => sprintf(
					/* translators: %d: number of unread entries */
					_n( '%d unread submission', '%d unread submissions', $unread, 'chargeforms' ),
					$unread
				),
				'url'   => admin_url( 'admin.php?page=chargeforms-entries&status=unread' ),
				'cta'   => __( 'Review', 'chargeforms' ),
			];
		}

		if ( ! $smtp_connected ) {
			$items[] = [
				'icon' => 'alert-triangle',
				'tone' => 'is-warn',
				'text' => __( 'No SMTP connection — notification emails may land in spam or fail silently', 'chargeforms' ),
				'url'  => admin_url( 'admin.php?page=chargeforms-settings&section=email-delivery' ),
				'cta'  => __( 'Connect', 'chargeforms' ),
			];
		}

		if ( $failed_emails > 0 ) {
			$items[] = [
				'icon' => 'alert-triangle',
				'tone' => 'is-error',
				'text' => sprintf(
					/* translators: %d: number of failed emails */
					_n( '%d email failed to send', '%d emails failed to send', $failed_emails, 'chargeforms' ),
					$failed_emails
				),
				'url'  => admin_url( 'admin.php?page=chargeforms-settings&section=email-delivery' ),
				'cta'  => __( 'Investigate', 'chargeforms' ),
			];
		}

		if ( count( $all_forms ) > 0 ) {
			$form_ids         = array_column( $all_forms, 'id' );
			$all_time_counts  = Entry::count_by_form( $form_ids );
			$untested         = array_values( array_filter( $all_forms, function ( $form ) use ( $all_time_counts ) {
				return empty( $all_time_counts[ $form['id'] ] );
			} ) );

			if ( ! empty( $untested ) ) {
				$names = array_slice( array_column( $untested, 'title' ), 0, 2 );
				$text  = 1 === count( $untested )
					? sprintf(
						/* translators: %s: form title */
						__( '"%s" has never received a submission', 'chargeforms' ),
						$names[0]
					)
					: sprintf(
						/* translators: %d: number of forms with zero submissions */
						_n( '%d form has never received a submission', '%d forms have never received a submission', count( $untested ), 'chargeforms' ),
						count( $untested )
					);
				$items[] = [
					'icon' => 'info',
					'tone' => 'is-neutral',
					'text' => $text,
					'url'  => admin_url( 'admin.php?page=chargeforms-entries&form_id=' . (int) $untested[0]['id'] ),
					'cta'  => __( 'View', 'chargeforms' ),
				];
			}
		}
		?>
		<div class="chargeforms-card chargeforms-dashboard-needs-attention">
			<h2><?php esc_html_e( 'Needs Attention', 'chargeforms' ); ?></h2>
			<?php if ( empty( $items ) ) : ?>
				<div class="chargeforms-dashboard-status-row">
					<span class="chargeforms-status-dot is-good" aria-hidden="true"></span>
					<span><?php esc_html_e( 'All clear — nothing needs your attention right now.', 'chargeforms' ); ?></span>
				</div>
			<?php else : ?>
				<ul class="chargeforms-dashboard-attention-list">
					<?php foreach ( $items as $item ) : ?>
						<li class="chargeforms-dashboard-attention-row">
							<span class="chargeforms-status-dot <?php echo esc_attr( $item['tone'] ); ?>" aria-hidden="true"></span>
							<span class="chargeforms-dashboard-attention-text"><?php echo esc_html( $item['text'] ); ?></span>
							<a class="chargeforms-dashboard-attention-cta" href="<?php echo esc_url( $item['url'] ); ?>"><?php echo esc_html( $item['cta'] ); ?> →</a>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
		</div>
		<?php
	}

	/**
	 * A smoothed SVG area/line chart built server-side from real per-day
	 * counts (no client-side charting library) — same $trend data the old
	 * CSS bar chart rendered, just a more legible shape for a 7-point
	 * series. Coordinates use a fixed 0-500 x-0-150 y viewBox; only the
	 * y-value of each point depends on real data.
	 */
	private function render_trend_chart( array $trend ) {
		$values = array_values( $trend );
		$days   = array_keys( $trend );
		$count  = count( $values );
		if ( $count < 2 ) {
			return;
		}

		$max      = max( 1, ...$values );
		$left     = 10;
		$right    = 490;
		$top      = 10;
		$baseline = 110;
		$step     = ( $right - $left ) / ( $count - 1 );

		$points = [];
		foreach ( $values as $i => $v ) {
			$points[] = [
				$left + $i * $step,
				$baseline - ( $v / $max ) * ( $baseline - $top ),
			];
		}

		$path = sprintf( 'M%.1F,%.1F', $points[0][0], $points[0][1] );
		for ( $i = 0; $i < $count - 1; $i++ ) {
			[ $x0, $y0 ] = $points[ $i ];
			[ $x1, $y1 ] = $points[ $i + 1 ];
			$dx    = ( $x1 - $x0 ) / 3;
			$path .= sprintf( ' C%.1F,%.1F %.1F,%.1F %.1F,%.1F', $x0 + $dx, $y0, $x1 - $dx, $y1, $x1, $y1 );
		}
		$area_path = $path . sprintf( ' L%.1F,%.1F L%.1F,%.1F Z', $right, $baseline, $left, $baseline );
		$last_idx  = $count - 1;
		?>
		<svg viewBox="0 0 500 150" class="chargeforms-dashboard-trend-svg">
			<defs>
				<linearGradient id="chargeformsTrendFill" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0%" stop-color="var(--fc-primary-500)" stop-opacity="0.22"/>
					<stop offset="100%" stop-color="var(--fc-primary-500)" stop-opacity="0"/>
				</linearGradient>
			</defs>
			<line x1="<?php echo esc_attr( $left ); ?>" y1="10" x2="<?php echo esc_attr( $right ); ?>" y2="10" stroke="var(--fc-border-light)" stroke-width="1"/>
			<line x1="<?php echo esc_attr( $left ); ?>" y1="60" x2="<?php echo esc_attr( $right ); ?>" y2="60" stroke="var(--fc-border-light)" stroke-width="1"/>
			<line x1="<?php echo esc_attr( $left ); ?>" y1="110" x2="<?php echo esc_attr( $right ); ?>" y2="110" stroke="var(--fc-border)" stroke-width="1"/>
			<path d="<?php echo esc_attr( $area_path ); ?>" fill="url(#chargeformsTrendFill)"/>
			<path d="<?php echo esc_attr( $path ); ?>" fill="none" stroke="var(--fc-primary-500)" stroke-width="2.5" stroke-linecap="round"/>
			<?php $show_dots = $count <= 14; ?>
			<?php foreach ( $points as $i => [ $x, $y ] ) : ?>
				<?php if ( $i === $last_idx ) : ?>
					<circle cx="<?php echo esc_attr( $x ); ?>" cy="<?php echo esc_attr( $y ); ?>" r="4.5" fill="var(--fc-surface)" stroke="var(--fc-primary-500)" stroke-width="2.5"/>
					<rect x="<?php echo esc_attr( $x - 14 ); ?>" y="<?php echo esc_attr( $y - 26 ); ?>" width="34" height="18" rx="5" fill="var(--fc-ink)"/>
					<text x="<?php echo esc_attr( $x + 3 ); ?>" y="<?php echo esc_attr( $y - 13 ); ?>" text-anchor="middle" font-size="10" font-weight="700" fill="#fff"><?php echo esc_html( $values[ $i ] ); ?></text>
				<?php elseif ( $show_dots ) : ?>
					<circle cx="<?php echo esc_attr( $x ); ?>" cy="<?php echo esc_attr( $y ); ?>" r="3" fill="var(--fc-primary-500)" opacity="0.55"/>
				<?php endif; ?>
			<?php endforeach; ?>
			<?php
			// Thin the x-axis labels for a longer range (30 real points would
			// otherwise overlap into an unreadable smear) — never more than
			// ~8 labels regardless of how many real data points feed the line.
			$label_step   = max( 1, (int) ceil( $count / 8 ) );
			$date_format  = $count > 7 ? 'M j' : 'D';
			?>
			<?php foreach ( $days as $i => $day ) : ?>
				<?php if ( 0 === $i % $label_step || $i === $last_idx ) : ?>
					<text x="<?php echo esc_attr( $left + $i * $step ); ?>" y="134" text-anchor="middle" font-size="10.5" fill="var(--fc-muted-light)"><?php echo esc_html( date_i18n( $date_format, strtotime( $day ) ) ); ?></text>
				<?php endif; ?>
			<?php endforeach; ?>
		</svg>
		<?php
	}

	/**
	 * A Key Metrics tile's change-vs-prior-period badge — identical
	 * shape/markup to Reports_Page's own render_change_badge(), duplicated
	 * rather than shared since the two pages don't otherwise share a base
	 * class and this is the only place Dashboard needs it.
	 */
	private function render_change_badge( $change ) {
		if ( null === $change ) {
			echo '<span class="chargeforms-stat-change is-flat">&middot; ' . esc_html__( 'No prior period', 'chargeforms' ) . '</span>';
			return;
		}
		$is_up = $change >= 0;
		printf(
			'<span class="chargeforms-stat-change %s">%s %s%%</span>',
			esc_attr( $is_up ? 'is-up' : 'is-down' ),
			wp_kses( Icon::html( $is_up ? 'trending-up' : 'trending-down', 12 ), Icon::allowed_svg_html() ),
			esc_html( ( $is_up ? '+' : '' ) . $change )
		);
	}

	/**
	 * Upgraded from the old donut-only "Forms by Submissions" (top 3,
	 * no links, no counts beyond a percentage) to the same ranked
	 * horizontal-bar list Reports_Page's "Top Performing Forms" already
	 * uses — same CSS classes, so this gets that component's exact
	 * polish (hover, staggered entrance animation, tooltips) for free.
	 * All-time counts, not range-scoped: matches this card's original
	 * intent ("which forms matter most, overall"), distinct from the
	 * period-scoped Key Metrics above it.
	 */
	private function render_top_forms( array $all_forms ) {
		if ( empty( $all_forms ) ) {
			return;
		}

		$form_ids = array_column( $all_forms, 'id' );
		$counts   = Entry::count_by_form( $form_ids );
		$total    = array_sum( $counts );

		?>
		<div class="chargeforms-card">
			<h2><?php esc_html_e( 'Top Forms', 'chargeforms' ); ?></h2>
			<?php if ( $total < 1 ) : ?>
				<div class="chargeforms-empty-state"><?php Icon::render( 'chart-bar' ); ?><p><?php esc_html_e( 'No submissions yet', 'chargeforms' ); ?></p></div>
			<?php else : ?>
				<?php
				arsort( $counts );
				$ranked          = array_slice( $counts, 0, 5, true );
				$max_submissions = max( 1, ...array_values( $ranked ) );
				?>
				<div class="chargeforms-hbar-chart">
					<?php foreach ( $ranked as $form_id => $count ) : ?>
						<?php
						$pct      = max( 3, round( ( $count / $max_submissions ) * 100 ) );
						$title    = $this->form_title( $all_forms, $form_id );
						$tooltip  = sprintf(
							/* translators: 1: form title, 2: submission count, 3: percentage of all submissions */
							__( '%1$s — %2$s submissions (%3$d%% of total)', 'chargeforms' ),
							$title,
							number_format_i18n( $count ),
							round( ( $count / max( 1, $total ) ) * 100 )
						);
						?>
						<div class="chargeforms-hbar-row" data-tooltip="<?php echo esc_attr( $tooltip ); ?>" aria-label="<?php echo esc_attr( $tooltip ); ?>">
							<a class="chargeforms-hbar-label" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-entries&form_id=' . (int) $form_id ) ); ?>"><?php echo esc_html( $title ); ?></a>
							<div class="chargeforms-hbar-track">
								<div class="chargeforms-hbar-fill" style="width: <?php echo esc_attr( $pct ); ?>%;"></div>
							</div>
							<span class="chargeforms-hbar-count"><?php echo (int) $count; ?></span>
						</div>
					<?php endforeach; ?>
				</div>
			<?php endif; ?>
		</div>
		<?php
	}

	/** Fallback label for a form_id that Entry::count_by_form() returned but that isn't in the passed-in $all_forms list for some reason (defensive only — should not happen in practice). */
	private function form_title( array $all_forms, $form_id ) {
		foreach ( $all_forms as $form ) {
			if ( $form['id'] === $form_id ) {
				return $form['title'];
			}
		}
		return __( '(deleted form)', 'chargeforms' );
	}
}
