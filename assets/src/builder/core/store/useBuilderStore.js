import { useContext } from '@wordpress/element';
import { BuilderContext } from './BuilderProvider';

/** The one hook every feature component uses to read the document and dispatch changes — see ARCHITECTURE.md §2. */
export function useBuilderStore() {
	const ctx = useContext( BuilderContext );
	if ( ! ctx ) {
		throw new Error( 'useBuilderStore() must be called within a <BuilderProvider>.' );
	}
	return ctx;
}
