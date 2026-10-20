# ChargeForms — Field Compatibility Matrix

Honest snapshot of what every field type actually supports, as of
Milestone 5 (Advanced Field Engine). Verified against real code, not
assumed — see the "How this was verified" section at the bottom.

## Universal capabilities (apply the same way to every field type)

These aren't per-field features — they're properties of the shared
architecture every field type sits on top of, so they don't vary type by
type the way a per-field setting would:

| Capability | Support | Where it lives |
|---|---|---|
| Duplicate | ✓ all types, any depth | `core/store/actions.js#duplicateField`/`duplicateFields`, reducer case `DUPLICATE_FIELD(S)` |
| Copy / Paste | ✓ all types, any depth, cross-container | `BuilderProvider.js#copySelection`/`pasteClipboard`, reducer case `PASTE_FIELDS` |
| Delete | ✓ all types, any depth | `core/store/actions.js#removeField`/`removeFields` |
| Undo / Redo | ✓ every structural op (add/insert/remove/duplicate/move/paste) is one checkpoint; every value edit debounces into one checkpoint per burst | `BuilderProvider.js`'s history stack — see `meta.history` strategies in `core/history/historyTypes.js` |
| Serialization / Deserialization | ✓ the whole document is one JSON tree (`{id, title, fields}`), no per-field serialize step needed for the ~48 pre-Milestone-5 types; Milestone 5 field modules can override `serialize()`/`deserialize()` per type if their in-memory shape ever needs a JSON-safe transform (none currently do — a plain object is already JSON-safe) | `includes/class-form.php` (storage), `fields/shared/fieldModule.js` (per-type override hook) |
| Lock (`isLocked`) | ✓ all types — disables drag/duplicate/delete in the builder | `CanvasField.js`, `FloatingToolbar.js`, `FieldSettings.js`'s always-visible capability row |
| Hide (`isHidden`) | ✓ all types — excluded from front-end render and submission, dimmed/dashed in the builder | `class-shortcode.php render_field_row()`, `class-submission-handler.php flatten_submittable_fields()` |
| Read Only / Disabled | ✓ builder-side setting stored on all non-container types | `FieldSettings.js` — **not yet enforced on the front end** (see Known Gaps) |
| Tooltip | ✓ all types | `FieldSettings.js`'s Appearance section — **not yet rendered on the front end** (see Known Gaps) |
| Custom Attributes / HTML ID override | ✓ all types (Developer settings) | `CustomAttributesEditor.js` — **not yet applied to the actual front-end input** (see Known Gaps) |
| Validation rules (min/max/regex/length) | ✓ stored on applicable types | `FieldSettings.js`'s Validation section — **data only, not enforced** (Milestone 7's job by design, see below) |
| Nested Container Compatibility | ✓ every leaf type works inside Section/Container/Column/Tab Pane/Accordion Panel/Repeater — unlimited nesting, no depth cap (`core/tree.js`) | |

**Known gaps, honestly**: Read Only/Disabled/Tooltip/Custom Attributes/HTML ID are real, stored builder-side settings (Milestone 5's actual deliverable — the data model and settings UI) but **not yet wired into the PHP front-end renderer's ~30 field cases**. Doing that safely means touching every one of those cases individually — deliberately not attempted blind in this pass to avoid the same risk class the container-rendering rewrite in 5A was careful about (a typo in one case silently breaking an unrelated field type). Tracked as real follow-up work, not silently dropped.

## Per-type notes (only where a type deviates from the universal row above)

| Field type(s) | Deviation |
|---|---|
| `section`, `row`, `column`, `container`, `repeat_container`, `tabs`, `tab_pane`, `accordion`, `accordion_panel` | No "Required" checkbox, no visible `<label>` row, no Conditional Logic (a container's visibility doesn't map cleanly to "show/hide this input" the way a leaf field's does) |
| `product`, `price`, `subtotal`, `tax`, `discount`, `total`, `formula` | Display-only — no `name=` input, so nothing is collected on submit (`class-submission-handler.php`'s explicit skip list) and "Required" is meaningless |
| `repeat_container` | Its `children` are a TEMPLATE, not real submittable fields — collected as ONE array-of-rows value keyed by the repeater's own id, not per-child. Conditional logic referencing a field *inside* a repeater row is not supported (deferred, not guessed at) |
| `tabs` → `tab_pane`, `accordion` → `accordion_panel` | Pane children submit as ordinary flat fields (no array wrapping) — only Repeater's children get the array-of-rows treatment |
| `formula` | Stores an expression string referencing other fields by id but does **not** evaluate it — Milestone 8's Calculation Engine is where real expression parsing belongs |
| `math_field` | The one real (if simple) calculation in Milestone 5C — a live two-operand computation between two other fields, recomputed client-side on input |
| `coupon` | Captures a code with no discount validation/pricing — that's Payments/Automation territory, explicitly out of scope for the field engine |
| `hidden` | Not affected by `isHidden` in any special way — it was already an actual HTML `<input type="hidden">` before Milestone 5; `isHidden` is a *different*, newer capability (excluded from render entirely) that happens to apply to this type too, same as any other |

## New Milestone 5 field types (module-based)

Every type below is a self-contained module under `fields/types/<type>/`
(builder preview, settings UI, defaults, and a documented pointer to its
PHP render case) rather than another branch in a shared switch statement
— see `fields/shared/fieldModule.js`'s contract doc.

| Type | Phase | Real interactivity | PHP render location |
|---|---|---|---|
| `toggle` | 5B | Real checkbox under a CSS switch skin | `class-shortcode.php render_field()` |
| `image_choice` | 5B | Real radio/checkbox group, single or multi | `class-shortcode.php render_field()` |
| `datetime` | 5B | Native `<input type="datetime-local">` | `class-shortcode.php render_field()` |
| `rich_text` | 5B | Static content (formatting toolbar authors it) | `class-shortcode.php render_field_row()`, shares the `html` case |
| `product`, `price` | 5C | Static line, contributes to the live total | `class-shortcode.php render_field_row()` |
| `quantity` | 5C | Real number input, qty×unit-price live-computed | `class-shortcode.php render_field()` |
| `coupon` | 5C | Real text input, no pricing logic | `class-shortcode.php render_field()` |
| `shipping` | 5C | Real radio group of costed methods | `class-shortcode.php render_field()` |
| `tax`, `discount`, `subtotal`, `total` | 5C | Live-computed display lines | `class-shortcode.php render_field_row()` |
| `formula` | 5C | Static (unevaluated by design) | `class-shortcode.php render_field_row()` |
| `math_field` | 5C | Real live two-operand calculation | `class-shortcode.php render_field_row()` |
| `repeat_container` | 5D | Real add/remove row, array-indexed submission | `class-shortcode.php render_repeater()` |
| `tabs` / `tab_pane` | 5D | Real click-to-switch (JS), server-renders all panes | `class-shortcode.php render_tabs()` |
| `accordion` / `accordion_panel` | 5D | Real native `<details>/<summary>`, zero JS | `class-shortcode.php render_accordion()` |

## How this was verified

Every row above reflects behavior actually exercised in WordPress
Playground during Milestones 5A–5D — not assumed from reading the code.
Specifics:
- Nested Section→Row→Column rendering and submission: real front-end
  page, real POST, checked via the REST entries endpoint.
- Every Phase 5B/5C field type: rendered, live-computed (where
  applicable), submitted, and checked via the REST entries endpoint.
- Tabs/Accordion/Repeater: real front-end page driven by Playwright
  (tab switching, accordion expand/collapse, adding a repeater row),
  submitted, and the stored entry's shape checked (Repeater as a real
  array of row objects).
- All of the above confirmed zero PHP fatals/warnings/notices and zero
  JS console errors.
- Both existing Playwright regression suites (`tests/regression.playwright.js`,
  `tests/milestone3-features.playwright.js`) re-run after every phase and
  passed clean — no regression in the ~48 pre-Milestone-5 field types.
