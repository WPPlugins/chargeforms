/**
 * Builds a visual reference library of Fluent Forms' UI from their public
 * documentation site (docs.fluentforms.com) — never the live app (behind a
 * WP login, not on the public site) and never their source code. For each
 * target doc page: downloads every embedded screenshot image, and takes a
 * full-page screenshot of the doc page itself for context.
 *
 * robots.txt for docs.fluentforms.com is `Allow: /` for all user agents —
 * confirmed before writing this. Rate-limited to ~1 request/sec between
 * page loads (real "requests" that matter for load, not every static
 * asset — image downloads for one page fire together after that page's
 * 1 req/sec-gated navigation).
 *
 * Usage: node docs/reference/scrape-fluent-docs.mjs
 * Requires: playwright (already resolvable via this repo's node_modules —
 * @wordpress/scripts pulls it in transitively; `npx playwright install
 * chromium` first if the browser binary isn't present).
 */

import { chromium } from 'playwright';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname( fileURLToPath( import.meta.url ) );
const OUT_DIR = path.join( __dirname, 'fluent-forms' );
const RATE_LIMIT_MS = 1000;

/**
 * One entry per target doc page. `chargeforms_screen` is a one-line note
 * on which of our own admin/builder screens this corresponds to — filled
 * in by hand per the actual page content, not guessed generically.
 */
const TARGETS = [
	{
		url: 'https://docs.fluentforms.com/user-interface',
		slug: 'builder-user-interface',
		chargeforms_screen: 'Builder shell — topbar, canvas, side panel (Palette/Settings/History)',
	},
	{
		url: 'https://docs.fluentforms.com/create-a-form',
		slug: 'builder-create-a-form',
		chargeforms_screen: 'New Form flow + builder editor default state',
	},
	{
		url: 'https://docs.fluentforms.com/form-fields-overview',
		slug: 'field-palette-overview',
		chargeforms_screen: 'Field Palette (assets/src/builder/features/palette/)',
	},
	{
		url: 'https://docs.fluentforms.com/adding-a-simple-text-input-field',
		slug: 'field-settings-simple-text',
		chargeforms_screen: 'Input Customization panel (FieldSettings.js) — representative field settings',
	},
	{
		url: 'https://docs.fluentforms.com/set-up-forms-with-conditional-logic',
		slug: 'conditional-logic-setup',
		chargeforms_screen: 'Rule Builder (assets/src/builder/logic/ui/RuleBuilder.js)',
	},
	{
		url: 'https://docs.fluentforms.com/conditional-confirmation-message',
		slug: 'conditional-confirmation',
		chargeforms_screen: 'Per-form Settings & Integrations → Confirmation tab',
	},
	{
		url: 'https://docs.fluentforms.com/notifications-confirmations-overview',
		slug: 'notifications-confirmations-overview',
		chargeforms_screen: 'Per-form Settings & Integrations → Confirmation/notification tabs',
	},
	{
		url: 'https://docs.fluentforms.com/setup-adminuser-email-notifications',
		slug: 'notifications-editor',
		chargeforms_screen: 'Notification email settings (currently: Global Settings notification_email + Cc/Bcc fields)',
	},
	{
		url: 'https://docs.fluentforms.com/managing-entries',
		slug: 'entries-table',
		chargeforms_screen: 'Entries screen (admin/class-entries-page.php)',
	},
	{
		url: 'https://docs.fluentforms.com/search-and-filter-form-entries',
		slug: 'entries-search-filter',
		chargeforms_screen: 'Entries Advanced Filter + search/filter toolbar',
	},
	{
		url: 'https://docs.fluentforms.com/edit-user-submitted-entries',
		slug: 'entries-single-entry-edit',
		chargeforms_screen: 'Single-entry detail/edit view',
	},
	{
		url: 'https://docs.fluentforms.com/visual-representation-of-form-entries',
		slug: 'entries-visual-report',
		chargeforms_screen: 'Reports Overview (admin/class-reports-page.php)',
	},
	{
		url: 'https://docs.fluentforms.com/form-layout-settings',
		slug: 'global-settings-layout',
		chargeforms_screen: 'Global Settings → Layout (admin/class-settings-page.php)',
	},
	{
		url: 'https://docs.fluentforms.com/integrations-overview',
		slug: 'integrations-grid',
		chargeforms_screen: 'Integrations screen (admin/class-integrations-page.php)',
	},
	{
		url: 'https://docs.fluentforms.com/reports-dashboard-overview',
		slug: 'reports-dashboard',
		chargeforms_screen: 'Reports Overview tab, stat tiles + charts',
	},
];

function sleep( ms ) {
	return new Promise( ( resolve ) => setTimeout( resolve, ms ) );
}

/** Real screenshot images live under /images/ on this site; logos and icons don't. */
function isContentScreenshot( src ) {
	return /\/images\//.test( src );
}

function extForUrl( url ) {
	const clean = url.split( '?' )[ 0 ];
	const ext = path.extname( clean ).toLowerCase();
	return [ '.png', '.jpg', '.jpeg', '.webp', '.gif' ].includes( ext ) ? ext : '.png';
}

async function downloadImage( url, destPath ) {
	const res = await fetch( url );
	if ( ! res.ok ) {
		throw new Error( `HTTP ${ res.status } fetching ${ url }` );
	}
	const buf = Buffer.from( await res.arrayBuffer() );
	await writeFile( destPath, buf );
	return buf.length;
}

async function main() {
	if ( ! existsSync( OUT_DIR ) ) {
		await mkdir( OUT_DIR, { recursive: true } );
	}

	const browser = await chromium.launch();
	const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );

	const indexRows = [];
	let totalBytes = 0;
	let totalImages = 0;

	for ( const target of TARGETS ) {
		console.log( `Fetching ${ target.url } ...` );
		await page.goto( target.url, { waitUntil: 'networkidle', timeout: 30000 } );

		// Full-page screenshot of the doc page itself, for context (shows
		// the surrounding explanation, not just the isolated screenshot).
		const pageShotName = `${ target.slug }--doc-page.png`;
		const pageShotPath = path.join( OUT_DIR, pageShotName );
		await page.screenshot( { path: pageShotPath, fullPage: true } );
		totalImages++;
		totalBytes += ( await stat( pageShotPath ) ).size;

		const imgs = await page.$$eval( 'img', ( els ) =>
			els.map( ( el ) => ( { src: el.currentSrc || el.src, alt: el.alt || '' } ) )
		);
		const contentImgs = imgs.filter( ( i ) => i.src && isContentScreenshot( i.src ) );

		let n = 1;
		const pageRows = [];
		for ( const img of contentImgs ) {
			const ext = extForUrl( img.src );
			const fileName = `${ target.slug }--${ String( n ).padStart( 2, '0' ) }.${ ext.replace( '.', '' ) }`;
			const destPath = path.join( OUT_DIR, fileName );
			try {
				const bytes = await downloadImage( img.src, destPath );
				totalBytes += bytes;
				totalImages++;
				pageRows.push( { fileName, alt: img.alt, src: img.src } );
				n++;
			} catch ( err ) {
				console.warn( `  skip (download failed): ${ img.src } -- ${ err.message }` );
			}
			// Only the page navigation itself is rate-limited to ~1/sec per
			// the task's instruction; image downloads for an already-loaded
			// page are not additional "requests" to the doc site's page
			// renderer in the same sense, but still throttled lightly here
			// to be a well-behaved crawler regardless.
			await sleep( 150 );
		}

		indexRows.push( { ...target, pageShotName, images: pageRows } );
		await sleep( RATE_LIMIT_MS );
	}

	await browser.close();

	// --- index.md ---
	const lines = [];
	lines.push( '# Fluent Forms Visual Reference Library' );
	lines.push( '' );
	lines.push(
		'Built from Fluent Forms’ public documentation site (docs.fluentforms.com) only — ' +
		'their embedded, annotated UI screenshots, never the live app (behind a WP login, not ' +
		'reachable) and never their source code. Regenerate with ' +
		'`node docs/reference/scrape-fluent-docs.mjs`.'
	);
	lines.push( '' );
	lines.push( `Total: ${ totalImages } files (embedded content screenshots + one full-page doc capture per target page), ${ ( totalBytes / 1024 / 1024 ).toFixed( 1 ) } MB on disk.` );
	lines.push( '' );

	for ( const row of indexRows ) {
		lines.push( `## ${ row.slug }` );
		lines.push( '' );
		lines.push( `- Source: ${ row.url }` );
		lines.push( `- Corresponds to: ${ row.chargeforms_screen }` );
		lines.push( `- Full doc page capture: \`${ row.pageShotName }\`` );
		if ( row.images.length ) {
			lines.push( '- Embedded screenshots:' );
			for ( const img of row.images ) {
				lines.push( `  - \`${ img.fileName }\`${ img.alt ? ` — ${ img.alt }` : '' }` );
			}
		} else {
			lines.push( '- Embedded screenshots: none found on this page.' );
		}
		lines.push( '' );
	}

	await writeFile( path.join( OUT_DIR, 'index.md' ), lines.join( '\n' ) );

	console.log( '' );
	console.log( `Done. ${ totalImages } images downloaded/captured, ${ ( totalBytes / 1024 / 1024 ).toFixed( 1 ) } MB total.` );
	console.log( `Saved to ${ OUT_DIR }` );
	console.log( 'index.md written. Images NOT committed automatically -- see the note in the task this script was written for.' );
}

main().catch( ( err ) => {
	console.error( err );
	process.exit( 1 );
} );
