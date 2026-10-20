<?php

namespace ChargeForms\Includes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * the reference product-style numbered pagination (total/sizes/prev/pager/next/jumper) —
 * extracted from Entries_Page::render_entries_pagination()/render_pager_numbers()
 * so every admin table that lists paginated results (Entries, Payments,
 * Reports, ...) renders the exact same control instead of each screen
 * growing its own slightly-different pager. Screens that don't need the
 * per-page selector or jumper (their result sets are always small) can
 * keep a simpler prev/next — this is for tables that genuinely paginate.
 */
class Pagination_Helper {

	/**
	 * @param array $result    Must have: page, pages, total, per_page.
	 * @param array $base_args Query args to preserve across page links (page slug, filters, ...) — 'paged'/'per_page' are added automatically, don't include them.
	 * @param array $args      Optional: 'jumper_id' (unique DOM id when >1 pager renders on a page), 'show_per_page' (bool, default true).
	 */
	public static function render( array $result, array $base_args, array $args = [] ) {
		$jumper_id     = $args['jumper_id'] ?? 'chargeforms-pagination-jumper';
		$show_per_page = $args['show_per_page'] ?? true;

		$first = $result['total'] ? ( $result['page'] - 1 ) * $result['per_page'] + 1 : 0;
		$last  = min( $result['page'] * $result['per_page'], $result['total'] );
		?>
		<div class="chargeforms-pagination">
			<span class="chargeforms-pagination-total">
				<?php
				printf(
					/* translators: 1: first item number, 2: last item number, 3: total items */
					esc_html__( 'Showing %1$d–%2$d of %3$d', 'chargeforms' ),
					(int) $first,
					(int) $last,
					(int) $result['total']
				);
				?>
			</span>

			<?php if ( $show_per_page ) : ?>
				<form method="get" class="chargeforms-per-page-form">
					<?php foreach ( $base_args as $key => $value ) : ?>
						<?php if ( 'per_page' !== $key ) : ?>
							<input type="hidden" name="<?php echo esc_attr( $key ); ?>" value="<?php echo esc_attr( $value ); ?>">
						<?php endif; ?>
					<?php endforeach; ?>
					<select name="per_page" onchange="this.form.submit()">
						<?php foreach ( [ 10, 20, 50, 100 ] as $option ) : ?>
							<option value="<?php echo (int) $option; ?>" <?php selected( $result['per_page'], $option ); ?>><?php echo (int) $option; ?>/page</option>
						<?php endforeach; ?>
					</select>
				</form>
			<?php endif; ?>

			<div class="chargeforms-pagination-nav">
				<a
					class="chargeforms-page-btn<?php echo 1 === $result['page'] ? ' is-disabled' : ''; ?>"
					href="<?php echo esc_url( add_query_arg( array_merge( $base_args, [ 'paged' => max( 1, $result['page'] - 1 ) ] ), admin_url( 'admin.php' ) ) ); ?>"
					aria-label="<?php esc_attr_e( 'Previous page', 'chargeforms' ); ?>"
				>&lsaquo;</a>

				<?php self::render_pager_numbers( $result, $base_args ); ?>

				<a
					class="chargeforms-page-btn<?php echo $result['page'] >= $result['pages'] ? ' is-disabled' : ''; ?>"
					href="<?php echo esc_url( add_query_arg( array_merge( $base_args, [ 'paged' => min( $result['pages'], $result['page'] + 1 ) ] ), admin_url( 'admin.php' ) ) ); ?>"
					aria-label="<?php esc_attr_e( 'Next page', 'chargeforms' ); ?>"
				>&rsaquo;</a>

				<form method="get" class="chargeforms-pagination-jumper">
					<?php foreach ( $base_args as $key => $value ) : ?>
						<input type="hidden" name="<?php echo esc_attr( $key ); ?>" value="<?php echo esc_attr( $value ); ?>">
					<?php endforeach; ?>
					<label for="<?php echo esc_attr( $jumper_id ); ?>"><?php esc_html_e( 'Go to', 'chargeforms' ); ?></label>
					<input
						type="number"
						id="<?php echo esc_attr( $jumper_id ); ?>"
						name="paged"
						min="1"
						max="<?php echo (int) $result['pages']; ?>"
						value="<?php echo (int) $result['page']; ?>"
						onchange="this.value=Math.min(Math.max(1,this.value||1),<?php echo (int) $result['pages']; ?>);this.form.submit()"
					>
				</form>
			</div>
		</div>
		<?php
	}

	/** the reference product-style numbered pager: first, last, current neighbors, with ellipsis for the gaps. */
	private static function render_pager_numbers( array $result, array $base_args ) {
		$current = (int) $result['page'];
		$total   = (int) $result['pages'];

		if ( $total <= 1 ) {
			return;
		}

		$pages = array_unique( array_filter( [ 1, $current - 1, $current, $current + 1, $total ], static function ( $p ) use ( $total ) {
			return $p >= 1 && $p <= $total;
		} ) );
		sort( $pages );

		$prev_page = null;
		foreach ( $pages as $p ) {
			if ( null !== $prev_page && $p - $prev_page > 1 ) {
				echo '<span class="chargeforms-page-ellipsis">&hellip;</span>';
			}
			printf(
				'<a class="chargeforms-page-number%s" href="%s">%d</a>',
				$p === $current ? ' is-current' : '',
				esc_url( add_query_arg( array_merge( $base_args, [ 'paged' => $p ] ), admin_url( 'admin.php' ) ) ),
				(int) $p
			);
			$prev_page = $p;
		}
	}
}
