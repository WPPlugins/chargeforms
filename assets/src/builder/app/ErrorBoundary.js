import { Component } from '@wordpress/element';

/**
 * Real gap found live (user report): the Builder had no error boundary
 * anywhere, so ANY uncaught render-phase error — from any cause, not just
 * one specific bug — unmounted the entire app to a blank white page with
 * nothing but the browser's own back button. Two real problems, not one:
 * the crash itself is unrecoverable without a full reload (losing the
 * in-progress edit), and there was no way to even see what had actually
 * thrown, which made every future report of "it went blank" nearly
 * undiagnosable without asking the reporter to manually open devtools.
 *
 * This does not replace fixing the underlying bugs it might catch — it's
 * a backstop so a mistake anywhere in this fairly large, actively-changing
 * tree degrades to a recoverable, self-explaining error screen instead of
 * a silent full crash, the same reasoning React's own docs give for using
 * error boundaries at all.
 */
export default class ErrorBoundary extends Component {
	constructor( props ) {
		super( props );
		this.state = { error: null };
	}

	static getDerivedStateFromError( error ) {
		return { error };
	}

	componentDidCatch( error, info ) {
		// componentStack is intentionally not shown in the UI (internal file/
		// line detail meaningless to a site owner) but is logged to the
		// console — exactly where anyone reporting a bug is already being
		// asked to look, so it lands right next to the browser's own error.
		// eslint-disable-next-line no-console
		console.error( 'ChargeForms Builder crashed:', error, info?.componentStack );
	}

	render() {
		if ( ! this.state.error ) {
			return this.props.children;
		}
		return (
			<div className="fc-crash-screen">
				<div className="fc-crash-card">
					<h2>Something went wrong in the Builder</h2>
					<p>Your form wasn't saved from this state — the last save you made is still safe. Reloading is the fastest way to recover.</p>
					<pre className="fc-crash-message">{ this.state.error.message || String( this.state.error ) }</pre>
					<div className="fc-crash-actions">
						<button type="button" className="button button-primary" onClick={ () => window.location.reload() }>Reload the Builder</button>
						<button
							type="button"
							className="button"
							onClick={ () => {
								navigator.clipboard?.writeText( ( this.state.error?.stack || String( this.state.error ) ) ).catch( () => {} );
							} }
						>
							Copy error details
						</button>
					</div>
				</div>
			</div>
		);
	}
}
