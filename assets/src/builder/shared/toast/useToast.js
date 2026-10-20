import { useContext } from '@wordpress/element';
import { ToastContext } from './ToastProvider';

/**
 * `const toast = useToast(); toast.success('Form duplicated.');` — the one
 * way any feature surfaces transient feedback. Throws loudly if used
 * outside a ToastProvider rather than silently no-op'ing, so a missing
 * provider in the tree is caught in development, not as "toasts just don't
 * appear" in production.
 */
export function useToast() {
	const ctx = useContext( ToastContext );
	if ( ! ctx ) {
		throw new Error( 'useToast() must be used within a <ToastProvider>.' );
	}
	return ctx;
}
