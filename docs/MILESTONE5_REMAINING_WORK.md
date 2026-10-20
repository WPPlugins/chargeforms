# Milestone 5 — Advanced Field Engine — Remaining Work

**Status: Milestone 5 (Phases 5A–5E) is complete.** All items below that
were originally planned as "not yet done" are now done and verified. This
file is kept as the historical record of what Phase 5E covered and
exactly how, plus the real, intentionally-deferred gaps for whoever picks
up the next milestone. See `docs/FIELD_COMPATIBILITY_MATRIX.md` for the
full capability-by-type breakdown.

## Phase 5E — done

1. **Expanded Playwright coverage** — `tests/milestone5-fields.playwright.js`
   adds every Phase 5B/5C field type via the palette and asserts each
   renders with its correct CSS class, then drives Tabs' "Add Tab" and
   Accordion's "Add Panel" twice each and asserts 2 panes/panels exist,
   adds a Repeater, and confirms Undo/Redo work correctly across the new
   types. Runs clean: `FC_TEST_PORT=9711 node tests/milestone5-fields.playwright.js`
   (targets form_id=3 — the other two suites own form_id=1/2).

   While building this test, tracked down what first looked like a real
   bug — "Add Tab" appeared to do nothing when clicked via Playwright.
   Root cause was in the TEST, not the product: pane nodes render via
   their own `.fc-pane` wrapper, not as a `.fc-canvas-field-tab_pane` —
   exactly mirroring how `column` nodes already aren't CanvasField-wrapped
   either (see `ContainerBody.js`'s `PaneSlot`/`ColumnSlot`). Confirmed via
   a temporary debug log that the reducer state was updating correctly
   the whole time; fixed the test's selector, not the component.

2. **Performance check at scale** — generated a real 300-field flat form
   via the REST API and loaded it in the builder under Playwright.
   Results: **initial render takes ~4-5.5 seconds** (confirms
   `ARCHITECTURE.md`'s "never profiled past ~100 fields, no
   virtualization" statement was accurate, and quantifies the actual
   cost) — but once loaded, interaction stays fast: selecting a field
   ~71ms, typing into a settings input ~166ms, scrolling ~110ms, zero
   console errors. So `React.memo` genuinely protects interaction-time
   performance; the real, unsolved cost is the initial full-tree paint.
   **Not fixed in this milestone** — a virtualization pass (e.g.
   `react-window` on the root canvas list) is real, scoped follow-up
   work, not attempted blind here since it would touch the same
   `CanvasField`/`ContainerBody` recursion this milestone spent 5A-5D
   building on top of.

3. **Final full regression pass** — all three Playwright suites
   (`regression.playwright.js`, `milestone3-features.playwright.js`,
   `milestone5-fields.playwright.js`) pass 100% clean, zero console
   errors, zero failed network requests, confirming no regression across
   the ~48 pre-Milestone-5 field types or the 15 new ones.

4. **Completion report** — delivered in the chat response that closes out
   this milestone (implementation summary, architectural improvements,
   bugs found/fixed, performance observations, remaining limitations,
   suggested next milestone).

## Real, known gaps surfaced during 5A–5D (not blockers, but real)

These are honestly documented in `docs/FIELD_COMPATIBILITY_MATRIX.md`'s
"Known Gaps" section already; listed again here so they're not lost:

- ~~**Read Only / Disabled / Tooltip / Custom Attributes / HTML ID** are
  real stored settings (builder-side, Milestone 5's actual scope) but
  not yet enforced/rendered on the PHP front end.~~ **Stale — this is
  done.** Verified directly against `frontend/class-shortcode.php` in a
  later pass: `field_html_id()` (line 97) uses `htmlId` when set,
  `extra_input_attrs()` (line 114) emits `readonly`/`disabled` and every
  custom attribute (name validated against a safe pattern before
  output), and `render_field_row()`'s label block (~line 895) already
  renders the `tooltip` setting as an accessible `?` icon. This item was
  left in the doc after the actual fix shipped in an earlier,
  undocumented pass — corrected here rather than re-implemented blind.
- **Validation rules** (min/max/regex/length) are stored per-field but
  not enforced anywhere (client or server) — intentional, that's
  Milestone 7 (Validation Engine) by the roadmap's own design, not an
  oversight here.
- **Formula fields** store an expression string but don't evaluate it —
  intentional, Milestone 8 (Calculation Engine)'s job.
- **Conditional logic referencing a field inside a Repeater row** isn't
  supported — deferred, not guessed at.
- **The admin Preview action** (`Forms_List_Page::handle_preview()`)
  builds its own minimal HTML document and never calls `wp_print_scripts()`
  — enqueued JS (conditional logic, multi-step, mask input, the new
  commerce calculator, Tabs switching, Repeater add/remove) silently
  doesn't run there. Pre-existing, unrelated to Milestone 5, but Milestone
  5C/5D both add more JS-dependent behavior that inherits this same gap.
  Verification this session used a real published page instead
  (`wp-json/wp/v2/pages` + the `[chargeforms id="N"]` shortcode) specifically
  to route around it.
- **Entries table/notification email don't recurse into containers.**
  A Repeater's row data and any field nested inside Section/Tabs/
  Accordion *are* collected and stored correctly (verified), but the
  Entries admin table's dynamic-column logic and the submission
  notification email body both still read `$form['fields']` flat — a
  nested field won't get its own column/line. Explicitly out of scope
  (Entries is excluded from Milestone 5 per the original brief), but
  worth flagging as the natural next gap once Entries work resumes.

## What's already fully done (context, not action items)

Phases 5A (field-module foundation + real nested-container rendering,
fixing a pre-existing gap), 5B (Toggle/Image Choice/DateTime/Rich Text),
5C (11 commerce/calculation fields + a real live-total calculator), 5D
(Repeater/Tabs/Accordion), and 5E (compatibility matrix, expanded
automated test coverage, a real performance measurement, and this
report) are all committed and released. See
`docs/FIELD_COMPATIBILITY_MATRIX.md` for the full capability-by-type
breakdown and exactly how each phase was verified.

## Suggested next milestone

Per the roadmap this milestone was built against: **Milestone 6 —
Conditional Logic Engine** (AND/OR groups, nested conditions, show/hide,
enable/disable, skip logic, dynamic values) is the natural next step —
every new field type already carries a `conditional` prop compatible
with the existing engine (see `fields/conditional.js`), so extending that
engine doesn't require touching the field types built this milestone.
Repeater-row conditional logic (deferred here) would be a good real-world
test case for that engine's nesting story specifically.
