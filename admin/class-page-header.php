<?php

namespace ChargeForms\Admin;

use ChargeForms\Includes\Icon;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Renders the branded in-page top bar every ChargeForms screen shares
 * (logo, horizontal nav, Upgrade badge) — a second, prettier nav layered
 * on top of the plain-text WP sidebar submenu, same pattern the reference product
 * uses. Purely presentational; the real page routing still runs through
 * WordPress's own admin_menu / admin.php?page=... URLs.
 */
class Page_Header {

	public static function tabs() {
		return [
			// "New Form" is deliberately not a top-bar tab — it only lives in
			// the WP sidebar submenu (see Menu.php), matching the real
			// product's top nav (Forms/Entries/Reports/Settings/Tools/
			// Integrations/Support only).
			'chargeforms-dashboard'    => [ 'label' => __( 'Dashboard', 'chargeforms' ), 'icon' => 'dashboard' ],
			'chargeforms'              => [ 'label' => __( 'Forms', 'chargeforms' ), 'icon' => 'feedback' ],
			'chargeforms-entries'      => [ 'label' => __( 'Entries', 'chargeforms' ), 'icon' => 'list-view' ],
			'chargeforms-reports'      => [ 'label' => __( 'Reports', 'chargeforms' ), 'icon' => 'chart-bar' ],
			'chargeforms-payments'     => [ 'label' => __( 'Payments', 'chargeforms' ), 'icon' => 'money-alt' ],
			'chargeforms-settings'     => [ 'label' => __( 'Global Settings', 'chargeforms' ), 'icon' => 'admin-generic' ],
			'chargeforms-tools'        => [ 'label' => __( 'Tools', 'chargeforms' ), 'icon' => 'admin-tools' ],
			'chargeforms-integrations' => [ 'label' => __( 'Integrations', 'chargeforms' ), 'icon' => 'admin-plugins' ],
			'chargeforms-support'      => [ 'label' => __( 'Support', 'chargeforms' ), 'icon' => 'sos' ],
		];
	}

	public static function render( $active_slug ) {
		// Rendered unconditionally, even when the top nav bar itself is
		// switched off below — it's relied on site-wide by every delete
		// link (.chargeforms-confirm-delete in admin.js), so turning off
		// the nav must not silently turn off delete confirmation too.
		self::render_delete_confirm_modal();

		if ( ! \ChargeForms\Includes\Settings::get( 'admin_top_nav_enabled', true ) ) {
			return;
		}
		?>
		<div class="chargeforms-topbar">
			<a href="<?php echo esc_url( admin_url( 'admin.php?page=chargeforms' ) ); ?>" class="chargeforms-brand">
				<span class="chargeforms-brand-mark" aria-hidden="true">
					<svg width="17" height="17" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
						<path d="M13.3 6L8.9 12.7h3.2l-.65 4.3L15.9 10h-3.2l.6-4z" fill="#fff"/>
					</svg>
				</span>
				<span class="chargeforms-brand-text"><?php esc_html_e( 'ChargeForms', 'chargeforms' ); ?></span>
			</a>

			<?php $unread = \ChargeForms\Includes\Entry::count_unread(); ?>
			<nav class="chargeforms-topbar-nav">
				<?php foreach ( self::tabs() as $slug => $tab ) : ?>
					<a
						href="<?php echo esc_url( admin_url( 'admin.php?page=' . $slug ) ); ?>"
						class="<?php echo $slug === $active_slug ? 'is-active' : ''; ?>"
						title="<?php echo esc_attr( $tab['label'] ); ?><?php echo ( 'chargeforms-entries' === $slug && $unread > 0 ) ? ' (' . esc_attr( $unread ) . ' unread)' : ''; ?>"
					>
						<span class="chargeforms-topbar-nav-label"><?php echo esc_html( $tab['label'] ); ?></span>
						<?php if ( 'chargeforms-entries' === $slug && $unread > 0 ) : ?>
							<span class="chargeforms-nav-badge"><?php echo esc_html( $unread > 99 ? '99+' : $unread ); ?></span>
						<?php endif; ?>
					</a>
				<?php endforeach; ?>
			</nav>

			<?php
			/*
			 * Right side order matches design_handoff_chargeforms/README.md:
			 * "Ctrl+K search chip, then Upgrade." Collapse breakpoints hide
			 * kbd (1180), Upgrade label (1120), then whole action group +
			 * wordmark (1060).
			 */
			?>
			<a href="https://chargeforms.com/pricing" target="_blank" rel="noopener noreferrer" class="chargeforms-upgrade-btn" title="<?php esc_attr_e( 'Upgrade to Pro', 'chargeforms' ); ?>">
				<span class="chargeforms-upgrade-btn-label"><?php esc_html_e( 'Upgrade to ', 'chargeforms' ); ?></span><?php esc_html_e( 'Pro', 'chargeforms' ); ?>
			</a>

			<button type="button" class="chargeforms-search-trigger" id="chargeforms-search-trigger">
				<?php Icon::render( 'search' ); ?>
				<kbd>Ctrl K</kbd>
			</button>

		</div>

		<?php self::render_search_modal(); ?>
		<?php
	}

	/**
	 * Shared "Are you sure?" modal for every destructive/confirm-worthy
	 * action site-wide (deletes, cancellations, imports, bulk actions) —
	 * see the .chargeforms-confirm-delete / .chargeforms-confirm-action
	 * handler in admin.js. One modal in the DOM per page, populated and
	 * repositioned per-click rather than one modal per trigger.
	 */
	private static function render_delete_confirm_modal() {
		?>
		<div class="chargeforms-modal-overlay" id="chargeforms-delete-confirm-overlay" hidden>
			<div class="chargeforms-modal chargeforms-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="chargeforms-delete-confirm-title">
				<div class="chargeforms-modal-head">
					<h2 id="chargeforms-delete-confirm-title"><?php esc_html_e( 'Warning', 'chargeforms' ); ?></h2>
					<button type="button" class="chargeforms-modal-close" id="chargeforms-delete-confirm-close" title="<?php esc_attr_e( 'Close', 'chargeforms' ); ?>" aria-label="<?php esc_attr_e( 'Close', 'chargeforms' ); ?>">
						<?php Icon::render( 'no-alt' ); ?>
					</button>
				</div>
				<p class="chargeforms-confirm-modal-body">
					<?php Icon::render( 'warning' ); ?>
					<span id="chargeforms-delete-confirm-message"><?php esc_html_e( 'Are you sure you want to delete this?', 'chargeforms' ); ?></span>
				</p>
				<div class="chargeforms-modal-actions">
					<button type="button" class="button" id="chargeforms-delete-confirm-no"><?php esc_html_e( 'No', 'chargeforms' ); ?></button>
					<a class="button chargeforms-btn-danger" id="chargeforms-delete-confirm-yes" href="#"><?php esc_html_e( 'Yes, Delete', 'chargeforms' ); ?></a>
				</div>
			</div>
		</div>
		<?php
	}

	/**
	 * A global "search anything" command palette — Ctrl+K (or the topbar
	 * button) from any ChargeForms admin screen. The item index is built
	 * client-side (assets/js/admin.js): a static list of every known
	 * screen/section, plus real form titles fetched once from the REST API
	 * so "Forms -> {title}" entries link straight into the builder.
	 */
	private static function render_search_modal() {
		?>
		<div class="chargeforms-search-overlay" id="chargeforms-search-overlay" hidden>
			<div class="chargeforms-search-modal" role="dialog" aria-modal="true" aria-label="<?php esc_attr_e( 'Search ChargeForms', 'chargeforms' ); ?>">
				<div class="chargeforms-search-input-row">
					<?php Icon::render( 'search' ); ?>
					<input type="text" id="chargeforms-search-input" placeholder="<?php esc_attr_e( 'Search anything', 'chargeforms' ); ?>" autocomplete="off">
					<button type="button" class="chargeforms-search-close" id="chargeforms-search-close" title="<?php esc_attr_e( 'Close', 'chargeforms' ); ?>">
						<?php Icon::render( 'no-alt' ); ?>
					</button>
				</div>
				<div class="chargeforms-search-results" id="chargeforms-search-results"></div>
				<div class="chargeforms-search-footer">
					<span><kbd>Esc</kbd> <?php esc_html_e( 'to close', 'chargeforms' ); ?></span>
					<span><kbd>↓</kbd> <kbd>↑</kbd> <?php esc_html_e( 'Navigate', 'chargeforms' ); ?></span>
					<span><kbd>Tab</kbd> <?php esc_html_e( 'to focus search', 'chargeforms' ); ?></span>
					<span><kbd>Enter</kbd> <?php esc_html_e( 'to Select', 'chargeforms' ); ?></span>
				</div>
			</div>
		</div>
		<?php
	}
}
