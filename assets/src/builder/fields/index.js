/**
 * Stable import surface for the field-type system — feature components
 * import from `../../fields` (this barrel), never reach into
 * `registry.js`/`builtins.js`/etc. directly, so those internals can be
 * reshaped without touching every consumer.
 */
export { registerFieldType, getFieldType, getAllFieldTypes, FIELD_TYPES, GROUP_LABELS } from './registry';
export { defineFieldModule, getFieldModule, getAllFieldModules } from './shared/fieldModule';
export { createField, cloneField, createColumn, createRowWithColumns } from './createField';
export { COUNTRIES } from './countries';
export {
	CHOICE_TYPES,
	TEXT_LIKE_TYPES,
	TEXTAREA_LIKE_TYPES,
	TEXT_VALUE_TYPES,
	NO_LABEL_TYPES,
	NO_CONDITIONAL_TYPES,
	NO_REQUIRED_TYPES,
	SCALE_TYPES,
	CONTENT_TYPES,
	CONTAINER_TYPES,
	FIELD_DROPPABLE_CONTAINER_TYPES,
	COLUMN_WIDTH_PRESETS,
	COLUMN_DEVICE_LABELS,
	COLUMN_WIDTH_KEYS,
} from './classifications';

// Milestone 5 field-module registrations — a pure import side effect (each
// file calls defineFieldModule(), which calls registerFieldType()).
// Ordering relative to the FIELD_TYPES re-export above no longer matters:
// FIELD_TYPES is the registry's own live array (see registry.js), not a
// snapshot taken at some point in this file's evaluation, so a type
// registered here — or by an add-on's script, running later still — is
// visible to every existing consumer without anything needing to
// re-import it.
import './types';
