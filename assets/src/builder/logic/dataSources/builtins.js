import { registerDataSource } from './registry.js';

/**
 * Built-in data sources. `field` is the only one with real data behind it
 * in Phase A (a rule referencing another field on the same form — today's
 * entire capability, per the research doc's finding that 5 of 6 WordPress
 * competitors are limited to exactly this). The rest are registered now
 * (per the approved "developer extension points from day one" requirement
 * and JetFormBuilder's research finding — the richest data-source model of
 * any competitor studied) so the engine's public shape is complete and
 * stable from day one; they resolve to `undefined` until Phase B wires a
 * real PHP-side context builder that actually populates $_GET/postmeta/
 * usermeta/cookies into `context.extra`. A source resolving to `undefined`
 * is never a crash — every operator already treats `undefined` as "empty."
 */
registerDataSource( { id: 'field', label: 'Form Field', resolve: ( ref, context ) => context.fieldValues?.[ ref ] } );
registerDataSource( { id: 'hiddenField', label: 'Hidden Field', resolve: ( ref, context ) => context.fieldValues?.[ ref ] } );
registerDataSource( { id: 'urlParam', label: 'URL Parameter', resolve: ( ref, context ) => context.extra?.urlParams?.[ ref ] } );
registerDataSource( { id: 'currentUser', label: 'Current User', resolve: ( ref, context ) => context.extra?.currentUser?.[ ref ] } );
registerDataSource( { id: 'userRole', label: 'User Role', resolve: ( ref, context ) => context.extra?.userRoles } );
registerDataSource( { id: 'postMeta', label: 'Post Meta', resolve: ( ref, context ) => context.extra?.postMeta?.[ ref ] } );
registerDataSource( { id: 'userMeta', label: 'User Meta', resolve: ( ref, context ) => context.extra?.userMeta?.[ ref ] } );
registerDataSource( { id: 'cookie', label: 'Cookie', resolve: ( ref, context ) => context.extra?.cookies?.[ ref ] } );
registerDataSource( { id: 'query', label: 'Query String', resolve: ( ref, context ) => context.extra?.urlParams?.[ ref ] } );
