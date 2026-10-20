import { useBuilderStore } from '../../core/store/useBuilderStore';

/** A single undo/redo snapshot's field count, for the History tab's "what changed" summary — cheap enough for a form-sized field list, no need to diff. */
function summarize( snapshot ) {
	const count = snapshot.fields.length;
	return `${ count } field${ 1 === count ? '' : 's' }`;
}

/**
 * Edit-history list — lives inside the toolbar's History popover (see
 * Toolbar.js). timeline/currentSnapshotIndex/restoreSnapshot all come
 * straight from the store (BuilderProvider owns the undo/redo stacks).
 * `onJump` lets the popover close itself right after a jump instead of
 * staying open over the just-changed canvas.
 */
export default function HistoryPanel( { onJump } ) {
	const { timeline, currentSnapshotIndex, restoreSnapshot } = useBuilderStore();

	return (
		<div className="fc-history">
			<div className="fc-history-head">
				<h3>Edit history</h3>
				<p>Every change this session, oldest first. Click any point to jump straight to it.</p>
			</div>
			<ul className="fc-history-list">
				{ timeline.map( ( snapshot, i ) => (
					<li key={ i }>
						<button
							type="button"
							className={ i === currentSnapshotIndex ? 'is-current' : '' }
							onClick={ () => { restoreSnapshot( i ); onJump?.(); } }
						>
							<span className="fc-history-dot" />
							<span className="fc-history-label">
								{ 0 === i ? 'Initial state' : `Edit ${ i }` }
							</span>
							<span className="fc-history-meta">{ summarize( snapshot ) }</span>
						</button>
					</li>
				) ) }
			</ul>
		</div>
	);
}
