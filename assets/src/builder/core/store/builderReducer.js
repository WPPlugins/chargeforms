import { ActionTypes as T } from './actionTypes';
import {
	insertField,
	updateField as updateFieldInTree,
	removeField as removeFieldInTree,
	findField,
	insertAfter,
	moveField as moveFieldInTree,
	duplicateSubtree,
	getChildren,
	buildParentIndex,
} from '../tree';
import { createField } from '../../fields/createField';

export const initialFormState = { id: null, title: 'Untitled Form', fields: [] };

/**
 * Pure reducer over the document — { id, title, fields }: the same action
 * object always produces the same resulting state, no exceptions. This is
 * the only place `core/tree.js` is called from (ARCHITECTURE.md §5); no
 * feature component reshapes `fields` directly. Field construction
 * (createField/cloneField, both of which mint a random id) deliberately
 * does NOT happen here — it happens in the action creators
 * (core/store/actions.js), specifically so this function has zero
 * non-determinism. BuilderProvider's dispatch() relies on that purity: it
 * runs this reducer once to compute a synchronous return value, then hands
 * the same action to the real useReducer dispatch — if this function
 * generated its own ids, those two calls would disagree.
 */
export function builderReducer( state, action ) {
	switch ( action.type ) {
		case T.RESTORE:
			return action.payload;

		case T.LOAD_FORM:
			return {
				id: action.payload.form.id ?? state.id,
				title: action.payload.form.title ?? state.title,
				fields: action.payload.form.fields || [],
			};

		case T.SET_TITLE:
			return { ...state, title: action.payload.title };

		case T.ADD_FIELD:
			return { ...state, fields: [ ...state.fields, action.payload.field ], lastAddedId: action.payload.field.id };

		case T.INSERT_FIELD:
			return {
				...state,
				fields: insertField( state.fields, action.payload.field, action.payload.index, action.payload.parentId ),
				lastAddedId: action.payload.field.id,
			};

		case T.UPDATE_FIELD:
			return { ...state, fields: updateFieldInTree( state.fields, action.payload.id, ( f ) => ( { ...f, ...action.payload.patch } ) ) };

		case T.REMOVE_FIELD:
			return { ...state, fields: removeFieldInTree( state.fields, action.payload.id ) };

		case T.DUPLICATE_FIELD: {
			// Works at any depth, and deep — a container's whole subtree comes
			// with it (see core/tree.js's duplicateSubtree()). Inserted right
			// after the original, in whichever list (root or a container's
			// children) the original actually lives in.
			const node = findField( state.fields, action.payload.id );
			if ( ! node ) {
				return state;
			}
			const copy = duplicateSubtree( node, action.payload.seed );
			return { ...state, fields: insertAfter( state.fields, action.payload.id, copy ), lastAddedId: copy.id };
		}

		case T.MOVE_FIELD:
			return { ...state, fields: moveFieldInTree( state.fields, action.payload.id, action.payload.toParentId, action.payload.toIndex ) };

		case T.SPLIT_COLUMN: {
			const node = findField( state.fields, action.payload.id );
			if ( ! node || 'column' !== node.type ) {
				return state;
			}
			const shrunk = updateFieldInTree( state.fields, node.id, ( f ) => ( { ...f, width: action.payload.newWidth } ) );
			const newColumn = createField( 'column', action.payload.newColumnId );
			newColumn.width = action.payload.newWidth;
			return { ...state, fields: insertAfter( shrunk, node.id, newColumn ), lastAddedId: newColumn.id };
		}

		case T.REMOVE_FIELDS: {
			let fields = state.fields;
			for ( const id of action.payload.ids ) {
				fields = removeFieldInTree( fields, id );
			}
			return { ...state, fields };
		}

		case T.DUPLICATE_FIELDS: {
			let fields = state.fields;
			const newIds = [];
			action.payload.ids.forEach( ( id, i ) => {
				const node = findField( fields, id );
				if ( ! node ) {
					return;
				}
				const copy = duplicateSubtree( node, `${ action.payload.seed }_${ i }` );
				fields = insertAfter( fields, id, copy );
				newIds.push( copy.id );
			} );
			return { ...state, fields, lastAddedIds: newIds, lastAddedId: newIds[ newIds.length - 1 ] ?? state.lastAddedId };
		}

		case T.GROUP_FIELDS: {
			const { ids, containerId } = action.payload;
			if ( ids.length < 2 ) {
				return state;
			}
			const parentIndex = buildParentIndex( state.fields );
			const parents = new Set( ids.map( ( id ) => parentIndex.get( id ) ?? null ) );
			// Only same-parent siblings can be grouped — matches the design's
			// "Group in Container" being offered from a Shift-click selection,
			// which (per FloatingToolbar.js) only ever spans one drop zone at a
			// time. No-op rather than guessing a reparent for a cross-container
			// selection.
			if ( parents.size !== 1 ) {
				return state;
			}
			const parentId = [ ...parents ][ 0 ];
			const siblings = getChildren( state.fields, parentId );
			const orderedIds = siblings.filter( ( f ) => ids.includes( f.id ) ).map( ( f ) => f.id );
			if ( orderedIds.length < 2 ) {
				return state;
			}
			const insertIndex = siblings.findIndex( ( f ) => f.id === orderedIds[ 0 ] );
			const nodes = orderedIds.map( ( id ) => findField( state.fields, id ) );
			let fields = state.fields;
			for ( const id of orderedIds ) {
				fields = removeFieldInTree( fields, id );
			}
			const container = createField( 'container', containerId );
			container.children = nodes;
			fields = insertField( fields, container, insertIndex, parentId );
			return { ...state, fields, lastAddedId: container.id };
		}

		case T.SET_FIELDS_HIDDEN: {
			let fields = state.fields;
			for ( const id of action.payload.ids ) {
				fields = updateFieldInTree( fields, id, ( f ) => ( { ...f, isHidden: action.payload.isHidden } ) );
			}
			return { ...state, fields };
		}

		case T.PASTE_FIELDS: {
			const { fields: pasted, afterId, parentId } = action.payload;
			let fields = state.fields;
			if ( afterId && findField( fields, afterId ) ) {
				let anchor = afterId;
				for ( const field of pasted ) {
					fields = insertAfter( fields, anchor, field );
					anchor = field.id;
				}
			} else {
				const children = getChildren( fields, parentId );
				pasted.forEach( ( field, i ) => {
					fields = insertField( fields, field, children.length + i, parentId );
				} );
			}
			return { ...state, fields, lastAddedIds: pasted.map( ( f ) => f.id ), lastAddedId: pasted[ pasted.length - 1 ]?.id ?? state.lastAddedId };
		}

		default:
			return state;
	}
}
