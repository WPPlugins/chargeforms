<?php

namespace ChargeForms\Admin;

use ChargeForms\Includes\Entry_Exporter;
use ChargeForms\Includes\Entry_Importer;
use ChargeForms\Includes\Form;
use ChargeForms\Includes\Icon;
use ChargeForms\Includes\Activity_Log;
use ChargeForms\Includes\Api_Log;
use ChargeForms\Includes\Import_Validator;
use ChargeForms\Includes\Migrator;
use ChargeForms\Includes\Notification_Log;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * ChargeForms > Tools — a left-nav sidebar of sections (Export Forms, Import
 * Forms, Import Entries, Migrator, Activity Logs, API Logs), matching the reference product
 * Forms' own Tools screen.
 */
class Tools_Page {

	const SECTIONS = [ 'overview', 'export-forms', 'import-forms', 'import-entries', 'migrator', 'activity-logs', 'api-logs', 'notifications' ];

	public function __construct() {
		add_action( 'admin_menu', [ $this, 'register' ] );
		add_action( 'admin_post_chargeforms_export_forms', [ $this, 'handle_export' ] );
		add_action( 'admin_post_chargeforms_import_forms', [ $this, 'handle_import' ] );
		add_action( 'admin_post_chargeforms_tools_import_entries', [ $this, 'handle_import_entries' ] );
		add_action( 'admin_post_chargeforms_migrate_import', [ $this, 'handle_migrate_import' ] );
	}

	public function register() {
		add_submenu_page(
			'chargeforms',
			__( 'Tools', 'chargeforms' ),
			__( 'Tools', 'chargeforms' ),
			'chargeforms_manage_forms',
			'chargeforms-tools',
			[ $this, 'render' ]
		);
	}

	private function current_section() {
		$section = isset( $_GET['section'] ) ? sanitize_key( wp_unslash( $_GET['section'] ) ) : 'overview'; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return in_array( $section, self::SECTIONS, true ) ? $section : 'overview';
	}

	private function section_labels() {
		return [
			'overview'       => __( 'Overview', 'chargeforms' ),
			'export-forms'   => __( 'Export Forms', 'chargeforms' ),
			'import-forms'   => __( 'Import Forms', 'chargeforms' ),
			'import-entries' => __( 'Import Entries', 'chargeforms' ),
			'migrator'       => __( 'Migrator', 'chargeforms' ),
			'activity-logs'  => __( 'Activity Logs', 'chargeforms' ),
			'api-logs'       => __( 'API Logs', 'chargeforms' ),
			'notifications'  => __( 'Notifications', 'chargeforms' ),
		];
	}

	private function section_icons() {
		return [
			'overview'       => 'admin-home',
			'export-forms'   => 'database-export',
			'import-forms'   => 'database-import',
			'import-entries' => 'upload',
			'migrator'       => 'migrate',
			'activity-logs'  => 'clock',
			'api-logs'       => 'networking',
			'notifications'  => 'email-alt',
		];
	}

	private function section_descriptions() {
		return [
			'overview'       => __( 'A quick look at export/import, migration, and recent activity', 'chargeforms' ),
			'export-forms'   => __( 'Save forms as a portable JSON file', 'chargeforms' ),
			'import-forms'   => __( 'Bring in forms from a ChargeForms export', 'chargeforms' ),
			'import-entries' => __( 'Bulk-add submissions from a CSV', 'chargeforms' ),
			'migrator'       => __( 'Bring forms in from other builders', 'chargeforms' ),
			'activity-logs'  => __( 'Who changed what, and when', 'chargeforms' ),
			'api-logs'       => __( 'Outgoing integration request history', 'chargeforms' ),
			'notifications'  => __( 'Owner-notification delivery status', 'chargeforms' ),
		];
	}

	public function render() {
		global $wpdb;
		$section = $this->current_section();
		?>
		<div class="wrap chargeforms-wrap">
			<?php Page_Header::render( 'chargeforms-tools' ); ?>
			<div class="chargeforms-page-title-block">
				<h1><?php esc_html_e( 'Tools', 'chargeforms' ); ?></h1>
				<div class="chargeforms-page-subtitle"><?php esc_html_e( 'Move forms and entries in and out, and see what the plugin has been doing.', 'chargeforms' ); ?></div>
			</div>

			<?php if ( isset( $_GET['chargeforms_imported'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
				<div class="notice notice-success is-dismissible">
					<p>
						<?php
						printf(
							/* translators: %d: number of items imported */
							esc_html__( 'Imported %d.', 'chargeforms' ),
							(int) $_GET['chargeforms_imported'] // phpcs:ignore WordPress.Security.NonceVerification.Recommended, WordPress.Security.ValidatedSanitizedInput
						);
						?>
					</p>
				</div>
			<?php endif; ?>

			<?php if ( isset( $_GET['chargeforms_error'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
				<div class="notice notice-error is-dismissible">
					<p>
						<?php
						$error_message = sanitize_text_field( wp_unslash( $_GET['chargeforms_error'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
						// '1' is the legacy flag value still used by handle_migrate_import()'s generic failure redirect.
						echo esc_html( ( $error_message && '1' !== $error_message ) ? $error_message : __( 'That file could not be imported. Make sure it is the right format.', 'chargeforms' ) );
						?>
					</p>
				</div>
			<?php endif; ?>

			<div class="chargeforms-tools-shell">
				<nav class="chargeforms-tools-nav" aria-label="<?php esc_attr_e( 'Tools sections', 'chargeforms' ); ?>">
					<?php
					$icons = $this->section_icons();
					$descs = $this->section_descriptions();
					foreach ( $this->section_labels() as $key => $label ) :
						?>
						<a
							href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-tools&section=' . $key ) ); ?>"
							class="chargeforms-tools-nav-link<?php echo $section === $key ? ' is-active' : ''; ?>"
							<?php if ( $section === $key ) : ?>aria-current="page"<?php endif; ?>
						>
							<span class="chargeforms-tools-nav-icon"><?php Icon::render( $icons[ $key ] ); ?></span>
							<span class="chargeforms-tools-nav-text">
								<span class="chargeforms-tools-nav-label"><?php echo esc_html( $label ); ?></span>
								<span class="chargeforms-tools-nav-desc"><?php echo esc_html( $descs[ $key ] ); ?></span>
							</span>
						</a>
					<?php endforeach; ?>
				</nav>

				<div class="chargeforms-tools-content">
					<?php
					switch ( $section ) {
						case 'export-forms':
							$this->render_export_forms();
							$this->render_system_status( $wpdb );
							break;
						case 'import-forms':
							$this->render_import_forms();
							break;
						case 'import-entries':
							$this->render_import_entries();
							break;
						case 'migrator':
							$this->render_migrator();
							break;
						case 'activity-logs':
							$this->render_activity_logs();
							break;
						case 'api-logs':
							$this->render_api_logs();
							break;
						case 'notifications':
							$this->render_notifications();
							break;
						default:
							$this->render_overview( $wpdb );
					}
					?>
				</div>
			</div>
		</div>
		<?php
	}

	/**
	 * Tools > Overview — the design's single-page dashboard
	 * (design_handoff_chargeforms's Tools screen: a 2-col tool-card grid,
	 * Migrator, Activity/API log summaries side by side, System Status).
	 * Deliberately additive, not a replacement: every existing full
	 * section (Export Forms, Import Forms, Import Entries, Migrator,
	 * Activity Logs, API Logs, Notifications) keeps its own real,
	 * full-featured page and every existing deep link
	 * (`?section=import-entries` etc., used elsewhere in the admin) keeps
	 * working exactly as before — this only adds the landing view the
	 * design shows, with each card linking to the real thing rather than
	 * duplicating its UI.
	 */
	private function render_overview( $wpdb ) {
		$tool_cards = [
			[
				'icon'   => 'database-export',
				'label'  => __( 'Export Forms', 'chargeforms' ),
				'desc'   => __( 'Save forms as a portable JSON file.', 'chargeforms' ),
				'href'   => admin_url( 'admin.php?page=chargeforms-tools&section=export-forms' ),
				'action' => __( 'Export Forms', 'chargeforms' ),
			],
			[
				'icon'   => 'database-import',
				'label'  => __( 'Import Forms', 'chargeforms' ),
				'desc'   => __( 'Bring in forms from a ChargeForms export.', 'chargeforms' ),
				'href'   => admin_url( 'admin.php?page=chargeforms-tools&section=import-forms' ),
				'action' => __( 'Import Forms', 'chargeforms' ),
			],
			[
				'icon'   => 'upload',
				'label'  => __( 'Import Entries', 'chargeforms' ),
				'desc'   => __( 'Bulk-add submissions to a form from a CSV file.', 'chargeforms' ),
				'href'   => admin_url( 'admin.php?page=chargeforms-tools&section=import-entries' ),
				'action' => __( 'Import Entries', 'chargeforms' ),
			],
		];
		?>
		<div class="chargeforms-tools-overview">
			<div class="chargeforms-tools-card-grid">
				<?php foreach ( $tool_cards as $card ) : ?>
					<div class="chargeforms-tools-overview-card">
						<div class="chargeforms-tools-overview-card-head">
							<span class="chargeforms-tools-overview-card-icon"><?php Icon::render( $card['icon'] ); ?></span>
							<div class="chargeforms-tools-overview-card-label"><?php echo esc_html( $card['label'] ); ?></div>
						</div>
						<p class="chargeforms-tools-overview-card-desc"><?php echo esc_html( $card['desc'] ); ?></p>
						<a class="button" href="<?php echo esc_url( $card['href'] ); ?>"><?php echo esc_html( $card['action'] ); ?></a>
					</div>
				<?php endforeach; ?>
			</div>

			<?php $this->render_migrator(); ?>

			<div class="chargeforms-tools-log-summaries">
				<?php $this->render_activity_log_summary(); ?>
				<?php $this->render_api_log_summary(); ?>
			</div>

			<?php $this->render_system_status( $wpdb ); ?>
		</div>
		<?php
	}

	/** Overview's condensed Activity Logs card — 5 most recent, no pagination, a "View all" link to the real full page. Shares Activity_Log::query() and activity_icon()/activity_icon_tone() with render_activity_logs() rather than reimplementing the row logic. */
	private function render_activity_log_summary() {
		$result = Activity_Log::query( [ 'page' => 1, 'per_page' => 5 ] );
		?>
		<div class="chargeforms-tool-card">
			<div class="chargeforms-tool-card-head-row">
				<h2><?php esc_html_e( 'Activity Logs', 'chargeforms' ); ?></h2>
				<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-tools&section=activity-logs' ) ); ?>"><?php esc_html_e( 'View all', 'chargeforms' ); ?></a>
			</div>
			<?php if ( empty( $result['items'] ) ) : ?>
				<div class="chargeforms-empty-state"><?php Icon::render( 'clock' ); ?><p><?php esc_html_e( 'Nothing logged yet — this fills in as you use ChargeForms.', 'chargeforms' ); ?></p></div>
			<?php else : ?>
				<ul class="chargeforms-activity-list">
					<?php foreach ( $result['items'] as $row ) : ?>
						<?php $user = $row['user_id'] ? get_userdata( $row['user_id'] ) : false; ?>
						<li>
							<?php Icon::render( $this->activity_icon( $row['action'] ), 16, 'chargeforms-activity-icon ' . $this->activity_icon_tone( $row['action'] ) ); ?>
							<span class="chargeforms-activity-body">
								<span class="chargeforms-activity-desc"><?php echo esc_html( $row['description'] ); ?></span>
								<span class="chargeforms-activity-meta">
									<?php echo esc_html( $user ? $user->display_name : __( 'System', 'chargeforms' ) ); ?>
									&middot;
									<?php echo esc_html( human_time_diff( strtotime( $row['created_at'] ), current_time( 'timestamp', true ) ) ); ?>
									<?php esc_html_e( 'ago', 'chargeforms' ); ?>
								</span>
							</span>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
		</div>
		<?php
	}

	/** Overview's condensed API Logs card — 5 most recent outgoing webhook calls, no pagination, matching render_activity_log_summary()'s pattern. */
	private function render_api_log_summary() {
		$result = Api_Log::query( [ 'page' => 1, 'per_page' => 5 ] );
		$forms  = Form::all();
		$by_id  = [];
		foreach ( $forms as $form ) {
			$by_id[ $form['id'] ] = $form['title'];
		}
		?>
		<div class="chargeforms-tool-card">
			<div class="chargeforms-tool-card-head-row">
				<h2><?php esc_html_e( 'API Logs', 'chargeforms' ); ?></h2>
				<span class="chargeforms-tool-card-head-note"><?php esc_html_e( 'Outgoing webhook calls', 'chargeforms' ); ?></span>
			</div>
			<?php if ( empty( $result['items'] ) ) : ?>
				<div class="chargeforms-empty-state"><?php Icon::render( 'networking' ); ?><p><?php esc_html_e( 'No outgoing requests logged yet.', 'chargeforms' ); ?></p></div>
			<?php else : ?>
				<ul class="chargeforms-api-log-summary-list">
					<?php foreach ( $result['items'] as $row ) : ?>
						<?php
						$code    = $row['response_code'] ? (int) $row['response_code'] : null;
						$is_ok   = $code && $code < 400;
						$pill    = $code ? $code : __( 'No response', 'chargeforms' );
						$pill_cl = $code ? ( $is_ok ? 'is-ok' : ( 429 === $code ? 'is-warning' : 'is-missing' ) ) : 'is-missing';
						?>
						<li>
							<span class="chargeforms-status-pill <?php echo esc_attr( $pill_cl ); ?>" title="<?php echo esc_attr( $row['response_excerpt'] ); ?>">
								<?php Icon::render( $is_ok ? 'check' : 'x' ); ?><?php echo esc_html( $pill ); ?>
							</span>
							<span class="chargeforms-api-log-summary-url" title="<?php echo esc_attr( $row['request_url'] ); ?>"><?php echo esc_html( $row['request_url'] ); ?></span>
							<span class="chargeforms-api-log-summary-meta"><?php echo esc_html( human_time_diff( strtotime( $row['created_at'] ), current_time( 'timestamp', true ) ) . ' ' . __( 'ago', 'chargeforms' ) ); ?></span>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
		</div>
		<?php
	}

	/** Shared card-header markup — icon tile + title (+ optional badge) + description — every Tools section opens with this. */
	private function render_card_head( $icon, $title, $description, $badge = '', $logo = '' ) {
		?>
		<div class="chargeforms-tool-card-head">
			<?php if ( $logo ) : ?>
				<span class="chargeforms-tool-card-icon chargeforms-tool-card-icon-logo"><img src="<?php echo esc_url( $logo ); ?>" alt="" width="32" height="32" loading="lazy"></span>
			<?php else : ?>
				<span class="chargeforms-tool-card-icon"><?php Icon::render( $icon ); ?></span>
			<?php endif; ?>
			<div>
				<h2><?php echo esc_html( $title ); ?> <?php echo esc_html( $badge ); ?></h2>
				<p><?php echo esc_html( $description ); ?></p>
			</div>
		</div>
		<?php
	}

	private function render_export_forms() {
		$forms = Form::all();
		?>
		<div class="chargeforms-tool-card">
			<?php
			$this->render_card_head(
				'database-export',
				__( 'Export Forms', 'chargeforms' ),
				__( 'Select the forms you would like to export. ChargeForms will create a JSON file you can save and later bring back in with Import Forms.', 'chargeforms' )
			);
			?>

			<?php if ( empty( $forms ) ) : ?>
				<div class="chargeforms-empty-state"><?php Icon::render( 'media-default' ); ?><p><?php esc_html_e( 'No forms to export yet.', 'chargeforms' ); ?></p></div>
			<?php else : ?>
				<form method="get" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
					<input type="hidden" name="action" value="chargeforms_export_forms">
					<?php echo wp_kses( wp_nonce_field( 'chargeforms_export_forms', '_wpnonce', true, false ), [ 'input' => [ 'type' => true, 'id' => true, 'name' => true, 'value' => true ] ] ); ?>

					<div class="chargeforms-export-select-head">
						<span class="chargeforms-tool-field-label"><?php esc_html_e( 'Select Forms', 'chargeforms' ); ?></span>
						<button type="button" class="button chargeforms-export-select-all" data-target="chargeforms-export-checklist"><?php Icon::render( 'yes' ); ?> <?php esc_html_e( 'Select All', 'chargeforms' ); ?></button>
					</div>
					<ul class="chargeforms-export-checklist" id="chargeforms-export-checklist">
						<?php foreach ( $forms as $form ) : ?>
							<li>
								<label>
									<input type="checkbox" name="form_ids[]" value="<?php echo (int) $form['id']; ?>">
									<span><?php echo esc_html( $form['title'] ); ?></span>
								</label>
							</li>
						<?php endforeach; ?>
					</ul>

					<button type="submit" class="button button-primary chargeforms-tool-submit">
						<?php Icon::render( 'download' ); ?> <?php esc_html_e( 'Export Forms', 'chargeforms' ); ?>
					</button>
				</form>
			<?php endif; ?>
		</div>
		<?php
	}

	private function render_import_forms() {
		?>
		<div class="chargeforms-tool-card">
			<?php
			$this->render_card_head(
				'database-import',
				__( 'Import Forms', 'chargeforms' ),
				__( 'Upload a ChargeForms export file. Imported forms are added as new forms — nothing existing is overwritten.', 'chargeforms' )
			);
			?>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" enctype="multipart/form-data">
				<input type="hidden" name="action" value="chargeforms_import_forms">
				<?php wp_nonce_field( 'chargeforms_import_forms' ); ?>
				<label class="chargeforms-tool-dropzone">
					<?php Icon::render( 'cloud-upload' ); ?>
					<span class="chargeforms-tool-dropzone-text"><?php esc_html_e( 'Choose a .json export file', 'chargeforms' ); ?></span>
					<input type="file" name="chargeforms_import_file" accept="application/json" required>
				</label>
				<button type="submit" class="button button-primary chargeforms-tool-submit"><?php Icon::render( 'upload' ); ?> <?php esc_html_e( 'Import', 'chargeforms' ); ?></button>
			</form>
		</div>
		<?php
	}

	private function render_import_entries() {
		$forms = Form::all();
		?>
		<div class="chargeforms-tool-card">
			<?php
			$this->render_card_head(
				'upload',
				__( 'Import Entries', 'chargeforms' ),
				__( 'Upload a CSV in the same format ChargeForms exports — a "Date" column followed by one column per form field, in field order.', 'chargeforms' )
			);
			?>
			<?php if ( empty( $forms ) ) : ?>
				<div class="chargeforms-empty-state"><?php Icon::render( 'media-default' ); ?><p><?php esc_html_e( 'No forms to import entries into yet — create one first.', 'chargeforms' ); ?></p></div>
			<?php else : ?>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" enctype="multipart/form-data">
					<input type="hidden" name="action" value="chargeforms_tools_import_entries">
					<?php wp_nonce_field( 'chargeforms_tools_import_entries' ); ?>
					<label for="chargeforms-tools-import-form" class="chargeforms-tool-field-label"><?php esc_html_e( 'Target Form', 'chargeforms' ); ?></label>
					<select name="form_id" id="chargeforms-tools-import-form" class="chargeforms-tool-select" required>
						<option value=""><?php esc_html_e( '— Select a form —', 'chargeforms' ); ?></option>
						<?php foreach ( $forms as $form ) : ?>
							<option value="<?php echo (int) $form['id']; ?>"><?php echo esc_html( $form['title'] ); ?></option>
						<?php endforeach; ?>
					</select>
					<label class="chargeforms-tool-dropzone">
						<?php Icon::render( 'cloud-upload' ); ?>
						<span class="chargeforms-tool-dropzone-text"><?php esc_html_e( 'Choose a .csv file', 'chargeforms' ); ?></span>
						<input type="file" name="chargeforms_import_file" accept=".csv,text/csv" required>
					</label>
					<button type="submit" class="button button-primary chargeforms-tool-submit"><?php Icon::render( 'upload' ); ?> <?php esc_html_e( 'Import Entries', 'chargeforms' ); ?></button>
				</form>
			<?php endif; ?>
		</div>
		<?php
	}

	private function render_migrator() {
		$source = isset( $_GET['migrate_source'] ) ? sanitize_key( wp_unslash( $_GET['migrate_source'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$sources = Migrator::detect_sources();

		if ( $source && isset( $sources[ $source ] ) ) {
			$this->render_migrator_source( $source, $sources[ $source ] );
			return;
		}

		?>
		<div class="chargeforms-tool-card">
			<?php $this->render_card_head( 'migrate', __( 'Migrator', 'chargeforms' ), __( 'Bring forms in from another plugin already on this site. ChargeForms looks for real data — nothing here is guessed.', 'chargeforms' ) ); ?>

			<?php if ( isset( $_GET['chargeforms_migrated'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
				<div class="notice notice-success is-dismissible"><p><?php esc_html_e( 'Form imported. It now appears on the Forms screen — review it before publishing.', 'chargeforms' ); ?></p></div>
			<?php endif; ?>

			<div class="chargeforms-migrator-grid">
				<?php foreach ( $sources as $key => $info ) : ?>
					<a class="chargeforms-migrator-source<?php echo 0 === $info['count'] ? ' is-empty' : ''; ?>" href="<?php echo esc_url( add_query_arg( [ 'page' => 'chargeforms-tools', 'section' => 'migrator', 'migrate_source' => $key ], admin_url( 'admin.php' ) ) ); ?>">
						<?php $this->render_source_icon( $info ); ?>
						<span class="chargeforms-migrator-source-label"><?php echo esc_html( $info['label'] ); ?></span>
						<span class="chargeforms-migrator-source-status">
							<?php if ( $info['count'] > 0 ) : ?>
								<?php
								printf(
									/* translators: %d: number of forms detected */
									esc_html( _n( '%d form found', '%d forms found', $info['count'], 'chargeforms' ) ),
									(int) $info['count']
								);
								?>
							<?php else : ?>
								<?php esc_html_e( 'Not detected on this site', 'chargeforms' ); ?>
							<?php endif; ?>
						</span>
						<?php if ( ! $info['buildable'] ) : ?>
							<span class="chargeforms-badge-soon"><?php esc_html_e( 'Coming Soon', 'chargeforms' ); ?></span>
						<?php endif; ?>
					</a>
				<?php endforeach; ?>

				<a class="chargeforms-migrator-source" href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms-tools&section=import-forms' ) ); ?>">
					<span class="chargeforms-migrator-source-icon"><?php Icon::render( 'database-import' ); ?></span>
					<span class="chargeforms-migrator-source-label"><?php esc_html_e( 'Other', 'chargeforms' ); ?></span>
					<span class="chargeforms-migrator-source-status"><?php esc_html_e( 'Import a ChargeForms JSON export', 'chargeforms' ); ?></span>
				</a>
			</div>
		</div>
		<?php
	}

	/** The official plugin icon WordPress.org serves for that listing, falling back to a dashicon when there isn't one (Gravity Forms has no free WordPress.org listing). */
	private function render_source_icon( array $info ) {
		if ( ! empty( $info['logo'] ) ) {
			?>
			<span class="chargeforms-migrator-source-icon chargeforms-migrator-source-icon-logo">
				<img src="<?php echo esc_url( $info['logo'] ); ?>" alt="" width="28" height="28" loading="lazy">
			</span>
			<?php
			return;
		}
		?>
		<span class="chargeforms-migrator-source-icon"><?php Icon::render( $info['icon'] ); ?></span>
		<?php
	}

	private function render_migrator_source( $source, array $info ) {
		$back_url = admin_url( 'admin.php?page=chargeforms-tools&section=migrator' );
		?>
		<div class="chargeforms-tool-card">
			<a href="<?php echo esc_url( $back_url ); ?>" class="chargeforms-back-link">&larr; <?php esc_html_e( 'All sources', 'chargeforms' ); ?></a>
			<?php $this->render_card_head( $info['icon'], $info['label'], __( 'Each form imports as a new, separate ChargeForms form — nothing on the original plugin is changed or removed.', 'chargeforms' ), '', $info['logo'] ?? '' ); ?>

			<?php if ( ! $info['buildable'] ) : ?>
				<div class="chargeforms-empty-state">
					<?php Icon::render( 'clock' ); ?>
					<?php
					if ( $info['count'] > 0 ) {
						printf(
							'<p>' . esc_html(
								/* translators: 1: number of forms detected, 2: source plugin name */
								_n( '%1$d %2$s form was detected, but the field-mapping for this source isn\'t built yet.', '%1$d %2$s forms were detected, but the field-mapping for this source isn\'t built yet.', $info['count'], 'chargeforms' )
							) . '</p>',
							(int) $info['count'],
							esc_html( $info['label'] )
						);
					} else {
						printf( '<p>%s</p>', esc_html__( 'Not detected on this site, and the field-mapping for this source isn\'t built yet either way.', 'chargeforms' ) );
					}
					?>
				</div>
			<?php else : ?>
				<?php $forms = Migrator::forms_for( $source ); ?>
				<?php if ( empty( $forms ) ) : ?>
					<div class="chargeforms-empty-state"><?php Icon::render( 'info-outline' ); ?><p><?php esc_html_e( 'No forms found from this source.', 'chargeforms' ); ?></p></div>
				<?php else : ?>
					<ul class="chargeforms-migrator-list">
						<?php foreach ( $forms as $form ) : ?>
							<li>
								<span class="chargeforms-migrator-list-title"><?php echo esc_html( $form['title'] ?: __( '(untitled)', 'chargeforms' ) ); ?></span>
								<a
									class="button button-primary chargeforms-confirm-action"
									href="<?php echo esc_url( wp_nonce_url( admin_url( 'admin-post.php?action=chargeforms_migrate_import&source=' . $source . '&source_id=' . (int) $form['id'] ), 'chargeforms_migrate_import' ) ); ?>"
									data-confirm-message="<?php echo esc_attr__( 'Import this form into ChargeForms as a new form?', 'chargeforms' ); ?>"
									data-confirm-yes-label="<?php echo esc_attr__( 'Yes, Import', 'chargeforms' ); ?>"
								>
									<?php Icon::render( 'download' ); ?> <?php esc_html_e( 'Import', 'chargeforms' ); ?>
								</a>
							</li>
						<?php endforeach; ?>
					</ul>
				<?php endif; ?>
			<?php endif; ?>
		</div>
		<?php
	}

	private function render_activity_logs() {
		$forms  = Form::all();
		$by_id  = [];
		foreach ( $forms as $form ) {
			$by_id[ $form['id'] ] = $form['title'];
		}
		$page   = isset( $_GET['paged'] ) ? max( 1, (int) $_GET['paged'] ) : 1; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$result = Activity_Log::query( [ 'page' => $page, 'per_page' => 20 ] );
		?>
		<div class="chargeforms-tool-card">
			<?php $this->render_card_head( 'clock', __( 'Activity Logs', 'chargeforms' ), __( 'Who changed what across ChargeForms — forms created/edited/deleted, entries deleted, and settings saves.', 'chargeforms' ) ); ?>

			<?php if ( empty( $result['items'] ) ) : ?>
				<div class="chargeforms-empty-state"><?php Icon::render( 'clock' ); ?><p><?php esc_html_e( 'Nothing logged yet — this fills in as you use ChargeForms.', 'chargeforms' ); ?></p></div>
			<?php else : ?>
				<ul class="chargeforms-activity-list">
					<?php foreach ( $result['items'] as $row ) : ?>
						<?php $user = $row['user_id'] ? get_userdata( $row['user_id'] ) : false; ?>
						<li>
							<?php Icon::render( $this->activity_icon( $row['action'] ), 16, 'chargeforms-activity-icon ' . $this->activity_icon_tone( $row['action'] ) ); ?>
							<span class="chargeforms-activity-body">
								<span class="chargeforms-activity-desc"><?php echo esc_html( $row['description'] ); ?></span>
								<span class="chargeforms-activity-meta">
									<?php echo esc_html( $user ? $user->display_name : __( 'System', 'chargeforms' ) ); ?>
									&middot;
									<?php echo esc_html( human_time_diff( strtotime( $row['created_at'] ), current_time( 'timestamp', true ) ) ); // created_at is GMT (roadmap issue #27) — compare against GMT "now". ?>
									<?php esc_html_e( 'ago', 'chargeforms' ); ?>
								</span>
							</span>
						</li>
					<?php endforeach; ?>
				</ul>
				<?php $this->render_simple_pagination( $result, [ 'page' => 'chargeforms-tools', 'section' => 'activity-logs' ] ); ?>
			<?php endif; ?>
		</div>
		<?php
	}

	private function activity_icon( $action ) {
		$map = [
			'form_created'     => 'plus-alt2',
			'form_updated'     => 'edit',
			'form_deleted'     => 'trash',
			'entry_deleted'    => 'trash',
			'settings_updated' => 'admin-generic',
		];
		return $map[ $action ] ?? 'marker';
	}

	/** Which of the semantic tints (success/danger/info) an activity's icon tile gets — a deletion should read as a warning-toned action at a glance, not visually identical to a routine edit. */
	private function activity_icon_tone( $action ) {
		$map = [
			'form_created'     => 'is-success',
			'form_updated'     => 'is-info',
			'form_deleted'     => 'is-danger',
			'entry_deleted'    => 'is-danger',
			'settings_updated' => 'is-info',
		];
		return $map[ $action ] ?? '';
	}

	private function render_api_logs() {
		$page   = isset( $_GET['paged'] ) ? max( 1, (int) $_GET['paged'] ) : 1; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$result = Api_Log::query( [ 'page' => $page, 'per_page' => 20 ] );
		$forms  = Form::all();
		$by_id  = [];
		foreach ( $forms as $form ) {
			$by_id[ $form['id'] ] = $form['title'];
		}
		?>
		<div class="chargeforms-tool-card">
			<?php $this->render_card_head( 'networking', __( 'API Logs', 'chargeforms' ), __( 'Every outgoing webhook request ChargeForms has made, and how the endpoint responded — the last 500 calls are kept.', 'chargeforms' ) ); ?>

			<?php if ( empty( $result['items'] ) ) : ?>
				<div class="chargeforms-empty-state"><?php Icon::render( 'networking' ); ?><p><?php esc_html_e( 'No outgoing requests logged yet — this fills in once a form with a webhook configured is submitted.', 'chargeforms' ); ?></p></div>
			<?php else : ?>
				<div class="chargeforms-table-scroll">
				<table class="wp-list-table widefat fixed striped">
					<thead>
						<tr>
							<th><?php esc_html_e( 'Integration', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'Form', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'URL', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'Status', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'Time', 'chargeforms' ); ?></th>
						</tr>
					</thead>
					<tbody>
						<?php foreach ( $result['items'] as $row ) : ?>
							<?php
							$code    = $row['response_code'] ? (int) $row['response_code'] : null;
							$is_ok   = $code && $code < 400;
							$pill    = $code ? $code : __( 'No response', 'chargeforms' );
							$pill_cl = $code ? ( $is_ok ? 'is-ok' : 'is-missing' ) : 'is-missing';
							?>
							<tr>
								<td><?php echo esc_html( ucfirst( $row['integration'] ) ); ?></td>
								<td><?php echo esc_html( $by_id[ $row['form_id'] ] ?? __( '(deleted form)', 'chargeforms' ) ); ?></td>
								<td class="chargeforms-truncate" title="<?php echo esc_attr( $row['request_url'] ); ?>"><?php echo esc_html( $row['request_url'] ); ?></td>
								<td>
									<span class="chargeforms-status-pill <?php echo esc_attr( $pill_cl ); ?>" title="<?php echo esc_attr( $row['response_excerpt'] ); ?>">
										<?php Icon::render( $is_ok ? 'check' : 'x' ); ?><?php echo esc_html( $pill ); ?>
									</span>
								</td>
								<td><?php echo esc_html( human_time_diff( strtotime( $row['created_at'] ), current_time( 'timestamp', true ) ) . ' ' . __( 'ago', 'chargeforms' ) ); // created_at is GMT (roadmap issue #27) — compare against GMT "now". ?></td>
							</tr>
						<?php endforeach; ?>
					</tbody>
				</table>
				</div>
				<?php $this->render_simple_pagination( $result, [ 'page' => 'chargeforms-tools', 'section' => 'api-logs' ] ); ?>
			<?php endif; ?>
		</div>
		<?php
	}

	/** Admin-visible delivery status for owner notifications (roadmap issue #20) — every attempt Includes\Notifications::send() has logged, including retries still pending and ones that exhausted MAX_ATTEMPTS. */
	private function render_notifications() {
		$page   = isset( $_GET['paged'] ) ? max( 1, (int) $_GET['paged'] ) : 1; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$result = Notification_Log::query( [ 'page' => $page, 'per_page' => 20 ] );
		$forms  = Form::all();
		$by_id  = [];
		foreach ( $forms as $form ) {
			$by_id[ $form['id'] ] = $form['title'];
		}
		$status_labels = [
			'pending'  => __( 'Pending', 'chargeforms' ),
			'sent'     => __( 'Sent', 'chargeforms' ),
			'retrying' => __( 'Retrying', 'chargeforms' ),
			'failed'   => __( 'Failed', 'chargeforms' ),
		];
		?>
		<div class="chargeforms-tool-card">
			<?php $this->render_card_head( 'email-alt', __( 'Notifications', 'chargeforms' ), __( 'Every owner-notification email ChargeForms has attempted to send, including automatic retries — a failed send is retried up to 3 times, 5 minutes apart, before being marked Failed for good.', 'chargeforms' ) ); ?>

			<?php if ( empty( $result['items'] ) ) : ?>
				<div class="chargeforms-empty-state"><?php Icon::render( 'email-alt' ); ?><p><?php esc_html_e( 'No notification emails logged yet — this fills in the first time a form with an owner-notification email configured is submitted.', 'chargeforms' ); ?></p></div>
			<?php else : ?>
				<div class="chargeforms-table-scroll">
				<table class="wp-list-table widefat fixed striped">
					<thead>
						<tr>
							<th><?php esc_html_e( 'Form', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'To', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'Status', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'Attempts', 'chargeforms' ); ?></th>
							<th><?php esc_html_e( 'Time', 'chargeforms' ); ?></th>
						</tr>
					</thead>
					<tbody>
						<?php foreach ( $result['items'] as $row ) : ?>
							<?php
							$is_ok   = 'sent' === $row['status'];
							$pill_cl = $is_ok ? 'is-ok' : ( 'failed' === $row['status'] ? 'is-missing' : '' );
							?>
							<tr>
								<td><?php echo esc_html( $by_id[ $row['form_id'] ] ?? __( '(deleted form)', 'chargeforms' ) ); ?></td>
								<td><?php echo esc_html( $row['to_email'] ); ?></td>
								<td>
									<span class="chargeforms-status-pill <?php echo esc_attr( $pill_cl ); ?>" title="<?php echo esc_attr( $row['last_error'] ?? '' ); ?>">
										<?php Icon::render( $is_ok ? 'check' : ( 'failed' === $row['status'] ? 'x' : 'clock' ) ); ?><?php echo esc_html( $status_labels[ $row['status'] ] ?? $row['status'] ); ?>
									</span>
								</td>
								<td><?php echo esc_html( $row['attempts'] ); ?></td>
								<td><?php echo esc_html( human_time_diff( strtotime( $row['created_at'] ), current_time( 'timestamp', true ) ) . ' ' . __( 'ago', 'chargeforms' ) ); // created_at is GMT (roadmap issue #27) — compare against GMT "now". ?></td>
							</tr>
						<?php endforeach; ?>
					</tbody>
				</table>
				</div>
				<?php $this->render_simple_pagination( $result, [ 'page' => 'chargeforms-tools', 'section' => 'notifications' ] ); ?>
			<?php endif; ?>
		</div>
		<?php
	}

	private function render_simple_pagination( array $result, array $base_args ) {
		$pages = max( 1, (int) ceil( $result['total'] / $result['per_page'] ) );
		if ( $pages <= 1 ) {
			return;
		}
		?>
		<div class="chargeforms-pagination">
			<span class="chargeforms-pagination-total">
				<?php
				printf(
					/* translators: 1: current page, 2: total pages */
					esc_html__( 'Page %1$d of %2$d', 'chargeforms' ),
					(int) $result['page'],
					(int) $pages
				);
				?>
			</span>
			<span class="chargeforms-pagination-links">
				<?php if ( $result['page'] > 1 ) : ?>
					<a class="button" href="<?php echo esc_url( add_query_arg( array_merge( $base_args, [ 'paged' => $result['page'] - 1 ] ), admin_url( 'admin.php' ) ) ); ?>">&lsaquo; <?php esc_html_e( 'Previous', 'chargeforms' ); ?></a>
				<?php endif; ?>
				<?php if ( $result['page'] < $pages ) : ?>
					<a class="button" href="<?php echo esc_url( add_query_arg( array_merge( $base_args, [ 'paged' => $result['page'] + 1 ] ), admin_url( 'admin.php' ) ) ); ?>"><?php esc_html_e( 'Next', 'chargeforms' ); ?> &rsaquo;</a>
				<?php endif; ?>
			</span>
		</div>
		<?php
	}

	private function render_system_status( $wpdb ) {
		$tables = [ 'chargeforms_forms', 'chargeforms_entries', 'chargeforms_entry_meta' ];
		?>
		<div class="chargeforms-tool-card chargeforms-status-card">
			<?php $this->render_card_head( 'admin-tools', __( 'System Status', 'chargeforms' ), __( 'A quick health check of this install — useful to paste into a support request.', 'chargeforms' ) ); ?>

			<div class="chargeforms-status-grid">
				<div class="chargeforms-status-row">
					<span class="chargeforms-status-label"><?php esc_html_e( 'ChargeForms Version', 'chargeforms' ); ?></span>
					<span class="chargeforms-status-value"><?php echo esc_html( CHARGEFORMS_VERSION ); ?></span>
				</div>
				<div class="chargeforms-status-row">
					<span class="chargeforms-status-label"><?php esc_html_e( 'WordPress Version', 'chargeforms' ); ?></span>
					<span class="chargeforms-status-value"><?php echo esc_html( get_bloginfo( 'version' ) ); ?></span>
				</div>
				<div class="chargeforms-status-row">
					<span class="chargeforms-status-label"><?php esc_html_e( 'PHP Version', 'chargeforms' ); ?></span>
					<span class="chargeforms-status-value"><?php echo esc_html( PHP_VERSION ); ?></span>
				</div>
				<div class="chargeforms-status-row">
					<span class="chargeforms-status-label"><?php esc_html_e( 'Database Tables', 'chargeforms' ); ?></span>
					<span class="chargeforms-status-pills">
						<?php
						foreach ( $tables as $table ) {
							$full_name = $wpdb->prefix . $table;
							$exists    = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $full_name ) ) === $full_name; // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
							printf(
								'<span class="chargeforms-status-pill %1$s">%2$s%3$s</span>',
								esc_attr( $exists ? 'is-ok' : 'is-missing' ),
								wp_kses( Icon::html( $exists ? 'check' : 'x' ), Icon::allowed_svg_html() ),
								esc_html( $table )
							);
						}
						?>
					</span>
				</div>
			</div>
		</div>
		<?php
	}

	public function handle_export() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ?? '' ) ), 'chargeforms_export_forms' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}

		$form_ids = isset( $_GET['form_ids'] ) ? array_map( 'intval', (array) $_GET['form_ids'] ) : [];
		$forms    = Form::all();

		if ( ! empty( $form_ids ) ) {
			$forms = array_values( array_filter( $forms, function ( $form ) use ( $form_ids ) {
				return in_array( (int) $form['id'], $form_ids, true );
			} ) );
		}

		$export = array_map( function ( $form ) {
			return [
				'title'    => $form['title'],
				'fields'   => $form['fields'],
				'settings' => $form['settings'],
			];
		}, $forms );

		nocache_headers();
		header( 'Content-Type: application/json; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="chargeforms-export-' . gmdate( 'Y-m-d' ) . '.json"' );
		echo wp_json_encode( $export, JSON_PRETTY_PRINT );
		exit;
	}

	public function handle_import() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_import_forms' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}

		$error = Import_Validator::validate(
			$_FILES['chargeforms_import_file'] ?? [], // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Import_Validator::validate() itself is the sanitization/validation step for this raw upload array.
			[ 'json' ],
			[ 'application/json', 'text/plain' ],
			5 * MB_IN_BYTES
		);
		if ( $error ) {
			wp_safe_redirect( add_query_arg( 'chargeforms_error', rawurlencode( $error ), admin_url( 'admin.php?page=chargeforms-tools&section=import-forms' ) ) );
			exit;
		}

		// tmp_name is PHP's own upload-tmp-dir path, not attacker-supplied content — Import_Validator::validate() above already checked type/size.
		$contents = isset( $_FILES['chargeforms_import_file']['tmp_name'] ) ? file_get_contents( $_FILES['chargeforms_import_file']['tmp_name'] ) : false; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		$data     = json_decode( $contents, true );

		if ( ! is_array( $data ) ) {
			wp_safe_redirect( add_query_arg( 'chargeforms_error', rawurlencode( __( 'That file is not a valid ChargeForms export.', 'chargeforms' ) ), admin_url( 'admin.php?page=chargeforms-tools&section=import-forms' ) ) );
			exit;
		}

		$imported = 0;
		foreach ( $data as $item ) {
			if ( ! is_array( $item ) || empty( $item['title'] ) ) {
				continue;
			}

			$form = Form::create( [
				'title'    => $item['title'],
				'fields'   => $item['fields'] ?? [],
				'settings' => $item['settings'] ?? [],
			] );

			if ( is_wp_error( $form ) ) {
				continue;
			}
			$imported++;
		}

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-tools&section=import-forms&chargeforms_imported=' . $imported ) );
		exit;
	}

	/**
	 * Delegates the actual CSV parsing to Entry_Importer::import_csv() —
	 * the same class Entries_Page::handle_import() uses — instead of a
	 * second, drifting copy of the row-parsing loop. Only the nonce and
	 * redirect target differ between the two screens.
	 */
	public function handle_import_entries() {
		$form_id = isset( $_POST['form_id'] ) ? (int) $_POST['form_id'] : 0;

		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_tools_import_entries' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}

		$form = Form::get( $form_id );
		if ( ! $form ) {
			wp_die( esc_html__( 'Form not found.', 'chargeforms' ), 404 );
		}

		$error = Import_Validator::validate(
			$_FILES['chargeforms_import_file'] ?? [], // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Import_Validator::validate() itself is the sanitization/validation step for this raw upload array.
			[ 'csv' ],
			[ 'text/csv', 'text/plain', 'application/csv', 'application/vnd.ms-excel' ],
			25 * MB_IN_BYTES
		);
		if ( $error ) {
			wp_die( esc_html( $error ), 400 );
		}

		$csv_fields = Entry_Exporter::data_fields_for( $form );

		// tmp_name is PHP's own upload-tmp-dir path, not attacker-supplied content — Import_Validator::validate() above already checked type/size.
		$handle = isset( $_FILES['chargeforms_import_file']['tmp_name'] ) ? fopen( $_FILES['chargeforms_import_file']['tmp_name'], 'r' ) : false; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		if ( ! $handle ) {
			wp_die( esc_html__( 'Could not read the uploaded file.', 'chargeforms' ), 400 );
		}

		$imported = Entry_Importer::import_csv( $form_id, $csv_fields, $handle );
		fclose( $handle ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-tools&section=import-entries&chargeforms_imported=' . $imported ) );
		exit;
	}

	public function handle_migrate_import() {
		if ( ! current_user_can( 'chargeforms_manage_forms' ) || ! check_admin_referer( 'chargeforms_migrate_import' ) ) {
			wp_die( esc_html__( 'Not allowed.', 'chargeforms' ), 403 );
		}

		$source    = isset( $_GET['source'] ) ? sanitize_key( wp_unslash( $_GET['source'] ) ) : '';
		$source_id = isset( $_GET['source_id'] ) ? (int) $_GET['source_id'] : 0;
		$sources   = Migrator::detect_sources();

		if ( ! $source_id || ! isset( $sources[ $source ] ) || ! $sources[ $source ]['buildable'] ) {
			wp_die( esc_html__( 'That migration source is not available.', 'chargeforms' ), 400 );
		}

		$result = Migrator::import_from( $source, $source_id );

		if ( is_wp_error( $result ) ) {
			wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-tools&section=migrator&migrate_source=' . $source . '&chargeforms_error=1' ) );
			exit;
		}

		// Form::create() already logs a generic "Created form" activity entry — no need to double-log here.

		wp_safe_redirect( admin_url( 'admin.php?page=chargeforms-tools&section=migrator&chargeforms_migrated=1' ) );
		exit;
	}
}

