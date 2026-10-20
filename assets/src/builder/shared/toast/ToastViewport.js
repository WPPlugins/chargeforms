import { useContext, useEffect, useRef } from '@wordpress/element';
import { ToastContext } from './ToastProvider';
import Icon from '../icon/Icon';

const TYPE_ICONS = {
	success: 'circle-check',
	error: 'alert-triangle',
	warning: 'alert-triangle',
	info: 'info',
};

/**
 * One item's own auto-dismiss timer, paused while the pointer or keyboard
 * focus is on it (a toast that vanishes while you're mid-read is worse
 * than one that never auto-dismisses) and always cleaned up on unmount —
 * this is the one place in the toast system that touches a real timer, so
 * it's the one place that can leak one if it's wrong.
 */
function ToastItem( { toast, onDismiss } ) {
	const timerRef = useRef( null );
	const remainingRef = useRef( toast.duration );
	const startedAtRef = useRef( null );

	const clear = () => {
		if ( timerRef.current ) {
			clearTimeout( timerRef.current );
			timerRef.current = null;
		}
	};

	const arm = ( ms ) => {
		clear();
		if ( ms === null || ms === undefined ) {
			return; // sticky — no auto-dismiss
		}
		startedAtRef.current = Date.now();
		timerRef.current = setTimeout( () => onDismiss( toast.id ), ms );
	};

	useEffect( () => {
		arm( remainingRef.current );
		return clear;
		// Intentionally only re-arms if the toast identity changes (new id) —
		// pause/resume below manages the timer for the *same* toast without
		// re-running this effect.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ toast.id ] );

	const pause = () => {
		if ( ! timerRef.current || startedAtRef.current === null ) {
			return;
		}
		remainingRef.current = Math.max( 0, remainingRef.current - ( Date.now() - startedAtRef.current ) );
		clear();
	};
	const resume = () => arm( remainingRef.current );

	return (
		<div
			className={ `fc-toast fc-toast-${ toast.type }` }
			role={ 'error' === toast.type ? 'alert' : 'status' }
			onMouseEnter={ pause }
			onMouseLeave={ resume }
			onFocus={ pause }
			onBlur={ resume }
			onKeyDown={ ( e ) => { if ( 'Escape' === e.key ) onDismiss( toast.id ); } }
		>
			<Icon name={ TYPE_ICONS[ toast.type ] || 'info' } size={ 16 } className="fc-toast-icon" />
			<span className="fc-toast-message">{ toast.message }</span>
			<button type="button" className="fc-toast-dismiss" onClick={ () => onDismiss( toast.id ) } aria-label="Dismiss notification">
				<Icon name="x" size={ 14 } />
			</button>
		</div>
	);
}

/**
 * The rendered stack — mounted once near the app root (see app/App.js).
 * `position: fixed` in the stylesheet, not a DOM portal: `@wordpress/element`
 * doesn't re-export `createPortal`, and importing `react-dom` directly here
 * would risk pulling in a second ReactDOM instance alongside whatever
 * `wp.element` already loaded on the page. FloatingToolbar.js already
 * established that `position: fixed` alone is sufficient to escape the
 * canvas frame's own overflow/scroll — same reasoning applies here, and
 * `.fc-app` has no transform/contain rule that would break it (verified:
 * grepped style.css for any `.fc-app` rule setting those, none exist).
 *
 * Two live regions, not one: routine feedback (success/info/warning) is
 * `aria-live="polite"` so a screen reader finishes its current sentence
 * first; errors get their own `aria-live="assertive"` region so a blocked
 * or failed action is announced immediately, matching the semantics the
 * gap analysis called for ("invalid actions get no explanation").
 */
export default function ToastViewport() {
	const { toasts, dismiss } = useContext( ToastContext ) || {};

	if ( ! toasts ) {
		return null;
	}

	const errors = toasts.filter( ( t ) => 'error' === t.type );
	const rest = toasts.filter( ( t ) => 'error' !== t.type );

	return (
		<div className="fc-toast-viewport">
			<div className="fc-toast-region" aria-live="polite" aria-atomic="false">
				{ rest.map( ( t ) => <ToastItem key={ t.id } toast={ t } onDismiss={ dismiss } /> ) }
			</div>
			<div className="fc-toast-region" aria-live="assertive" aria-atomic="false">
				{ errors.map( ( t ) => <ToastItem key={ t.id } toast={ t } onDismiss={ dismiss } /> ) }
			</div>
		</div>
	);
}
