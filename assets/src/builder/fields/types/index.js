/**
 * Milestone 5 — every field type built on the new per-field-module
 * contract (fields/shared/fieldModule.js) registers itself as an import
 * side effect; importing this barrel from fields/index.js is what
 * actually runs that registration before the palette/canvas/settings
 * panel first render. One line per field type, added here and nowhere
 * else — no separate "field type list" to keep in sync.
 */
import './toggle';
import './image_choice';
import './datetime';
import './rich_text';
import './product';
import './price';
import './quantity';
import './coupon';
import './shipping';
import './tax';
import './discount';
import './subtotal';
import './total';
import './formula';
import './math_field';
