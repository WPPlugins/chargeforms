<?php

namespace ChargeForms\Includes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Every file a visitor uploads through a `file`/`image_upload` field (final
 * submission or a Save & Resume draft) used to land in the standard public
 * uploads tree — a publicly guessable/indexable URL with zero access
 * control, so anyone who found or leaked the link could download it
 * directly. This redirects new uploads into a subfolder that's denied at
 * the web-server level and exposes them instead through a capability-
 * gated REST route (RestApi::protected_file()).
 *
 * Deliberately does NOT touch files already uploaded before this existed —
 * those stay at their current public URLs; only uploads from this point
 * forward are protected. No DB migration, no risk to existing entries.
 *
 * Apache-only protection: the .htaccess this writes is the same mechanism
 * WordPress core itself relies on elsewhere (e.g. wp-content/uploads/
 * sometimes, wp-content/plugins/*.php denials on some hosts) and is what
 * every "private uploads" WP plugin does — but it does nothing on Nginx,
 * which ignores .htaccess entirely. On Nginx the folder is unprotected at
 * the web-server level; the REST route is still the intended and only
 * documented access path, but a host misconfiguration could theoretically
 * expose the raw folder. This is a known, shared limitation of this
 * approach in the WordPress ecosystem, not something this class can fully
 * close without an Nginx-specific server-config step the plugin can't make
 * for the site owner.
 */
class Protected_Uploads {

	const SUBDIR = 'chargeforms-private';

	/** upload_dir filter — redirects wp_handle_upload() into uploads/chargeforms-private/<extra>/Y/m/ instead of the standard public year/month root. $extra lets callers keep drafts and final-submission files in separate sub-trees under the same protected root (both covered by the one .htaccess at the root). */
	public static function filter_upload_dir( array $dirs, $extra = '' ) {
		$prefix         = '/' . self::SUBDIR . ( $extra ? '/' . trim( $extra, '/' ) : '' );
		$dirs['subdir'] = $prefix . $dirs['subdir'];
		$dirs['path']   = $dirs['basedir'] . $dirs['subdir'];
		$dirs['url']    = $dirs['baseurl'] . $dirs['subdir'];
		return $dirs;
	}

	/** Writes the deny-all .htaccess (Apache 2.2 + 2.4 syntax, so it works either way) and a blank index.php once, at the protected root — idempotent, cheap to call on every upload since it no-ops after the first. */
	public static function ensure_protected_root() {
		$root = trailingslashit( wp_upload_dir()['basedir'] ) . self::SUBDIR;
		if ( ! file_exists( $root ) ) {
			wp_mkdir_p( $root );
		}
		$htaccess = $root . '/.htaccess';
		if ( ! file_exists( $htaccess ) ) {
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- one-time, plugin-controlled path, not user input.
			@file_put_contents( $htaccess, "<IfModule mod_authz_core.c>\n\tRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n\tOrder deny,allow\n\tDeny from all\n</IfModule>\n" );
		}
		$index = $root . '/index.php';
		if ( ! file_exists( $index ) ) {
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- one-time, plugin-controlled path, not user input.
			@file_put_contents( $index, "<?php\n// Silence is golden.\n" );
		}
	}

	/** Builds the REST proxy URL a browser/admin can actually fetch the file through (capability-gated at request time — see RestApi::protected_file()), from an absolute filesystem path returned by wp_handle_upload()'s 'file' key. */
	public static function mediated_url( $absolute_path ) {
		$basedir = wp_upload_dir()['basedir'];
		$rel     = ltrim( str_replace( wp_normalize_path( $basedir ), '', wp_normalize_path( $absolute_path ) ), '/' );
		return rest_url( 'chargeforms/v1/protected-file' ) . '?path=' . rawurlencode( $rel );
	}

	/**
	 * Resolves a caller-supplied relative path against the uploads basedir
	 * and confirms the result is really inside chargeforms-private/ — the
	 * one thing standing between this and an arbitrary-file-read via
	 * `../../../wp-config.php`-style path traversal. realpath() collapses
	 * any `..` segments before the prefix check runs, so a traversal
	 * attempt resolves outside the allowed prefix and is rejected here
	 * rather than relying on string-matching the un-resolved input.
	 */
	public static function resolve_protected_path( $relative ) {
		$basedir = wp_normalize_path( wp_upload_dir()['basedir'] );
		$allowed = $basedir . '/' . self::SUBDIR;
		$target  = wp_normalize_path( $basedir . '/' . ltrim( (string) $relative, '/' ) );
		$real    = realpath( $target );

		if ( false === $real ) {
			return null;
		}
		$real = wp_normalize_path( $real );
		if ( 0 !== strpos( $real, wp_normalize_path( $allowed ) . '/' ) ) {
			return null;
		}
		return $real;
	}
}
