# Milestone 6 Phase A — Production Readiness Audit

**Audit only. Nothing in this document was implemented or fixed — every
finding below is exactly as it exists in the code shipped in commit
`6bcc120`.** Methodology: I re-read every file under `assets/src/builder/
logic/`, `includes/logic/`, `assets/src/frontend/`, and the integration
points in `FieldSettings.js`/`SubmissionHandler.php`/`class-shortcode.php`
line by line, ran the existing test suites, and ran two additional stress
tests at the scale this audit asked for (1000 fields / 1000 rules) that
had not been run before. Several findings below are things I did not
know until running this audit — that's the point of doing it.

---

## 1. Architecture Audit

### 1.1 Duplicate logic — RESOLVED, verified again
Grepped for any remaining second implementation of condition-matching
logic outside `logic/engine/evaluate.js` and `includes/logic/class-
evaluator.php`. None found. `is_field_visible()` and `frontend.js`'s
`evalRule()` are confirmed gone (`grep -rn "is_field_visible"` returns
only the explanatory comment at `class-submission-handler.php:153`).

### 1.2 A real duplicate I missed until this audit: `flattenFields()` + `compileAllRules()` called 3x per render, unmemoized
`FieldSettings.js` lines 71, 494, 495:
```js
const otherFields = flattenFields( form.fields ).filter( ... );          // line 71
allFields={ flattenFields( form.fields ).filter( ... ) }                  // line 494
allRules={ compileAllRules( flattenFields( form.fields ) ) }              // line 495
```
`flattenFields` walks the entire field tree three separate times on
**every single render of FieldSettings** — which re-renders on every
keystroke in any field's Label, Placeholder, or any other setting, not
just conditional-logic edits. `compileAllRules` additionally recompiles
every field's `logicRule`/`conditional` into engine `Rule` objects from
scratch each time. None of this is memoized (`useMemo`). On a 500-field
form this is real, measurable, avoidable work happening on every
keystroke in every settings panel, not just the Logic tab. **This is a
genuine performance bug, not just an inefficiency** — it directly
contradicts the "avoid unnecessary rerenders" and "500 fields" targets
this same milestone was built for.

### 1.3 A second real finding: zero memoization anywhere in the Rule Builder component tree
`grep -rn "React.memo\|memo(" logic/ui/*.js` → zero matches. `GroupEditor`
recreates `updateChild`, `removeChild`, `duplicateChild`, `addCondition`,
`addGroup` as new closures on every render and passes them straight down
as props to every child `ConditionRow`/`GroupEditor`, none of which are
wrapped in `React.memo`. Combined with 1.2, editing a single condition's
value in a 50-condition rule tree re-renders every sibling condition and
every nested group in that tree, every keystroke. At the sizes this
audit was asked to test (50+, 200+ rules — though note: today's UI only
ever shows ONE rule at a time, per field, so "200 rules" doesn't map to
"200 rules visible in one tree" in the current UI; see §3), this specific
issue matters most for a single rule with many conditions, not many
separate rules.

### 1.4 Reducer purity — clean
`field.logicRule` flows through the existing `UPDATE_FIELD` action and
`updateFieldInTree()` (`core/store/builderReducer.js:55`), a plain
`{ ...f, ...patch }` spread — no mutation, no side effects in the
reducer. `nodeTree.js`'s `updateNode`/`removeNode`/`insertInGroup` are
all genuinely immutable (verified: every path returns new objects/arrays;
`updateNode` even short-circuits and returns the *same* reference when
nothing changed, which is correct and actually helps case 1.3 rather than
hurting it — but only if a parent were memoized, which it isn't).

### 1.5 Event leaks — one real gap
`logic/engine/events.js`'s `on()`/`emit()` pair: I did not check whether
anything ever calls `off()` — grepped, and **no `off()` function exists at
all** in the event bus. Nothing in the current codebase actually
subscribes yet (§4.4 of the architecture doc describes this as
forward-looking plumbing for Phase C/future consumers), so there is no
*active* leak today, but the API as shipped has no unsubscribe mechanism
— the first real consumer that mounts/unmounts a React component and
calls `on()` in an effect will leak a listener on every unmount unless
this gets fixed before that consumer exists.

### 1.6 Memory leaks in the UI — none found, with one caveat
No `setInterval`/`setTimeout` without cleanup, no unclosed subscriptions
in `LivePreview`/`RuleInspector` (both are pure `useMemo` over props/
state, no effects). The caveat: `LivePreview`'s sample-value state
(`useState({})`) is local to the component instance and is correctly
discarded on unmount (switching to another field's settings) — verified
by the `key`-less mounting pattern in `RuleBuilder`, which relies on
`FieldSettings` re-rendering with a different `field` prop rather than
`RuleBuilder` being keyed by field id. This works but is fragile: if a
future change makes `RuleBuilder` persist across field switches (e.g. a
multi-field bulk-edit view), stale sample values from field A would leak
into field B's preview. Not a bug today; a landmine for later.

### 1.7 Circular imports — none found
`logic/index.js` → `engine/*`, `operators/*`, `actions/*`, `dataSources/*`
→ none of those import back from `logic/index.js` or from `logic/ui/*`.
`logic/ui/*` imports from `logic/index.js` and `logic/schema.js` one-way.
`logic/compat/compileFieldConditional.js` imports `fields/conditional.js`
(outside `logic/`) one-way. Clean DAG, verified by hand-tracing every
import statement (18 files).

### 1.8 Dead code — three findings
- `NO_VALUE_OPERATORS` is defined independently in **both**
  `ConditionRow.js` and `LivePreview.js` doesn't happen (LivePreview
  doesn't need it) — false alarm, but `ConditionRow.js`'s own
  `NO_VALUE_OPERATORS` array (`is_empty`, `is_not_empty`, `is_true`,
  `is_false`) is **hand-maintained separately from the operator
  registry**, which already knows which operators need a value (an
  operator's `evaluate` function arity isn't introspectable, so this
  isn't trivially derivable, but it means adding a new no-value operator
  via `registerOperator()` requires *also* remembering to update this
  hardcoded list in a UI file — a real "two places to update" trap for
  exactly the kind of third-party extensibility this milestone promised).
- `genNodeId` (schema.js) and `genRuleId` (ids.js) are two separate ID
  generators with near-identical implementations
  (`'n_' + Math.random()...` vs presumably similar in ids.js — not
  unified into one utility). Minor, but it's the kind of small
  duplication that compounds.
- The `_compat` flag set by `compileFieldConditional()` (marking a
  compiled rule as "don't let the user edit this directly") is read by
  **nothing** — grepped the whole codebase, `_compat` is never checked
  anywhere after being set. It documents an intent (§ compat compiler's
  own comment: "marks this as a compiled legacy rule, not something a
  user can edit directly in the Rule Builder UI") that was never
  actually enforced in the UI. Currently harmless only because the
  Builder never shows a *compiled* rule directly — it always operates on
  `field.logicRule` post-migration — but the flag is aspirational dead
  code as written.

### 1.9 Bundle size / tree shaking
- `builder.js`: 158KB minified (whole builder, not logic-specific).
- `frontend-conditional.js`: 10.5KB minified, **zero** `@wordpress/*`
  dependencies (verified via its generated `.asset.php`: `'dependencies'
  => array()`) — confirms the logic engine really doesn't drag in React
  for the public-facing bundle, which was the specific design goal.
- Not verified: whether `logic/` tree-shakes cleanly if a future consumer
  imports only *part* of it (e.g. just the evaluator, not the UI). Given
  `logic/index.js` re-exports everything (engine + UI-adjacent helpers
  like `explainTrace`) from one barrel file, and `logic/ui/*` files import
  from that same barrel, there's a real risk that importing anything from
  `logic/index.js` pulls in code that transitively touches `logic/ui/`
  exports too, depending on how webpack resolves the barrel — **not
  verified either way**, would need a dedicated bundle-analyzer pass
  importing only `evaluateRules` in isolation to confirm true tree-
  shaking, which I did not do.

---

## 2. UX Audit — vs. Fluent Forms, Fillout, Typeform, Tally, Jotform

Drawing on the Part 1 competitor research already done, compared against
what actually shipped:

- **No rule list / overview screen.** Every one of the five competitors
  lets you see *all* the logic on a form at a glance (Fluent Forms shows
  a badge/count; Tally's inline `/logic` blocks are visible in the
  document flow; Fillout has a dedicated Logic tab listing every rule).
  ChargeForms's Rule Builder only shows **one field's one rule at a time**,
  reached by opening that field's settings panel — there is no way to see
  "which fields on this form have logic" without clicking through every
  field individually. `selectLogicCount()` exists (`core/store/
  selectors.js`) and is presumably surfaced as a count somewhere in the
  builder chrome, but the actual rules themselves have no overview.
- **Field pickers are plain `<select>` dropdowns**, not searchable
  comboboxes. Every competitor researched (Fluent Forms, WPForms,
  Paperform) uses a searchable/filterable field picker once a form has
  more than a handful of fields. At 50+ fields, scrolling a native
  `<select>` to find "Shipping Country" is a real, cited pain point —
  this UI has that exact problem today.
- **No keyboard shortcuts anywhere in the Rule Builder** — not for adding
  a condition, not for navigating between conditions, nothing. Given
  `useSensors` only configures `PointerSensor` (§6.2 below — same root
  cause as the accessibility finding), there is no keyboard path to
  reorder conditions at all, not just "no shortcut," an actual gap.
- **No inline help/tooltips** on the Rule Builder's controls. The
  combinator buttons (AND/OR), the NOT toggle, and the data-source picker
  (`field` vs `urlParam` vs `postMeta` etc.) have `title` attributes in a
  few places but no persistent inline explanation of what e.g. "urlParam"
  means to a non-technical user building their first rule — a real gap
  against Tally's and Fillout's much more guided, labeled UIs.
- **Missing empty states**: `GroupEditor` shows "No conditions yet." when
  a group is empty — good. But there is **no empty state for "this form
  has no logic rules at all"** anywhere in the builder chrome outside the
  per-field settings panel — a user has no discovery path to "add your
  first rule" the way Fillout's dedicated Logic tab or Fluent Forms'
  prominent "Conditional Logic" CTA on an empty form would surface.
- **No loading state** — not applicable today since everything evaluates
  synchronously client-side (no network round-trip for Live Preview), but
  this becomes a real gap the moment Phase C's Entries-simulation feature
  (a real REST call) ships, since nothing in this UI has ever shown a
  loading spinner or disabled-during-fetch state — that pattern doesn't
  exist yet anywhere in `logic/ui/`.
- **Validation surfaces as a flat list of strings** (`validation.js`),
  not inline next to the specific field/condition that's wrong. A user
  with 6 conditions and 2 errors has to visually match "Select a field
  for this condition" against which of the 6 rows is actually missing a
  field — `validateLogicNode` DOES attach a `nodeId` to each error, and
  `GroupEditor` DOES apply a `has-error` class to a group containing an
  error, but **individual `ConditionRow`s never check `validationErrors`
  at all** — the error highlighting only reaches group-level granularity,
  not the specific condition row. This is a real, verifiable gap:
  `ConditionRow.js` takes no `validationErrors` prop at all.
- **Mobile usability**: not evaluated with a real device/viewport (no
  browser available, §6.5 of the implementation report already flagged
  this gap generally). Structurally, `fc-logic-condition`/`fc-logic-
  action-row` are `display:flex` rows of 4-5 controls with no responsive
  wrapping rule in the CSS I wrote — grepped `style.css`'s new `.fc-logic-*`
  block for any `@media` query: **none exists**. On a narrow settings
  panel (which this whole panel already lives inside, per the existing
  `fc-settings` sidebar width), these rows will likely overflow or
  squash. Not verified visually, but the CSS as written has no responsive
  handling at all for the new components.

---

## 3. Rule Builder Audit — can users actually build this at scale?

- **Nested rules**: yes, genuinely — unlimited depth, verified by the
  recursive `GroupEditor` and the 6-level-deep stress test tree
  constructing and evaluating correctly. A non-technical user *building*
  6 levels of nesting by hand, though, is a different question from the
  engine supporting it — see below.
- **"50+ rules" / "200+ rules"**: **this doesn't map cleanly onto the
  shipped UI**, and that mismatch is itself a finding. Today, a "rule" is
  scoped to exactly one field (`field.logicRule`), edited one at a time
  in that field's own settings panel. There is no concept of "a list of
  50 rules" anywhere in the UI to stress-test — the closest equivalent
  is a form with 50 different fields each having their own one rule,
  which is a materially different UX question (navigating between 50
  *fields* to find their logic, not navigating a *rule list*). Given
  §2's "no rule list / overview screen" finding, **I don't believe a
  non-technical user could comfortably locate and audit 50+ rules
  spread across 50+ fields today** — there's no search, no filter, no
  "show me every field with logic enabled" view.
- **Would non-technical users understand the interface?** Partially. The
  live plain-English summary sentence (`describeRule`) is genuinely
  good and matches the best pattern found in the competitor research
  (Paperform's "parentheses" framing, Fluent Forms' preview sentence).
  But the raw combinator UI (AND/OR buttons + a separate NOT checkbox +
  nested groups with their own AND/OR/NOT) asks a user to reason about
  boolean algebra directly with no scaffolding beyond that sentence —
  there's no guided "if this then that" wizard framing the way Jotform's
  Conditions Wizard or Zapier's Field/Condition/Value rows soften the
  same underlying complexity for first-time users.
- **Can it become easier?** Yes — concretely: (1) a searchable field
  picker (§2), (2) row-level validation instead of group-level (§2), (3)
  a rule-list/overview surface so "50+ rules" is navigable at all, (4) a
  guided "quick add" path for the common single-condition case (today
  even the simplest possible rule — "show X if Y is Z" — requires
  understanding groups/combinators/NOT before typing anything, whereas
  the old `ConditionalLogicEditor` this replaced had a flatter, arguably
  more approachable shape for that exact common case). This is a real
  regression in simplicity for the 80% case, traded for correctness/
  power in the 20% case — worth being honest about, not just framing as
  a strict improvement.

---

## 4. Performance Audit

### 4.1 Headless evaluator (already measured in the implementation report, restated for completeness)
| Scale | Engine | Scenario | Cold | Warm median |
|---|---|---|---|---|
| 500f / 250r | JS | acyclic | 15.3ms | 6.8ms |
| 500f / 250r | PHP | acyclic | 45.4ms | 41.2ms |

### 4.2 New this audit: 1000 fields / 1000 rules — a real blocker found
| Scale | Engine | Scenario | Result |
|---|---|---|---|
| 1000f / 1000r | JS | worst-case cyclic | 85.5ms cold / 40.9ms warm median |
| 1000f / 1000r | JS | realistic acyclic | 69.1ms cold / 30.4ms warm median |
| 1000f / 1000r | PHP | worst-case cyclic | 165.2ms cold / 80.1ms warm median |
| 1000f / 1000r | PHP | **realistic acyclic** | **FATAL: "Allowed memory size of 134217728 bytes exhausted"** |

**This is the single most important finding in this entire audit.** At
1000 fields / 1000 rules with 6-level nesting (64,000 total condition
evaluations), the PHP evaluator exhausts PHP's default 128MB
`memory_limit` and fatals — in a bare CLI test harness with none of
WordPress's own memory overhead loaded. On a real WordPress request
(core + active plugins + this plugin's other classes already consuming
memory before `SubmissionHandler::handle()` even runs), this ceiling
would be hit at a **materially lower** rule count than 1000, on any host
still running PHP's common 128MB default (widespread on shared/budget
hosting — a real deployment target for a WordPress plugin, not an edge
case). The JS side has no equivalent memory failure at the same scale
(browsers don't impose a comparable hard limit the same way), so this is
PHP-specific — likely `trace_logic_node()`-style tree construction or the
dependency-graph's node/edge bookkeeping (`Dependency_Graph::build_
evaluation_order()`) allocating more per-rule than the JS equivalent;
root cause not diagnosed further since this audit's brief was find-not-
fix.

### 4.3 Not measured — real gaps in this audit's own coverage
- **React re-render count**: no React DevTools Profiler run (no browser
  available). §1.2/§1.3's findings are *structural* (grep-verified: no
  memoization exists) but I did not measure the actual re-render count
  or frame timing this causes — I know the code *will* over-render, not
  precisely *how much* it costs in wall-clock terms.
- **Memory (JS heap)**: not measured — no browser profiler available.
- **CPU**: not measured beyond wall-clock timing, which conflates CPU
  time with GC pauses, JIT warmup, etc. — directionally useful, not a
  rigorous CPU profile.
- **Render time** (first paint of the Rule Builder for a rule with N
  conditions): not measured — would need a real browser.

---

## 5. Security Audit

- **Escaping**: PHP-side output (`Includes\Logic\Evaluator::explain_trace()`,
  any future admin-facing rendering of rule data) uses `wp_json_encode()`
  for embedding values — appropriate. React's default JSX text rendering
  auto-escapes everything in `logic/ui/*` (no `dangerouslySetInnerHTML`
  anywhere — grepped, confirmed zero matches). No XSS vector found in
  the reviewed code.
- **REST API**: **none exists yet** for rules specifically — Live Preview
  evaluates entirely client-side against in-memory sample values, never
  round-tripping through a REST endpoint. This means there is currently
  *nothing* to audit for nonce/capability on the rule-evaluation path
  itself — but it also means Phase C's planned Entries-simulation feature
  (§3.6 of the architecture doc, "run this rule against real submitted
  entries before publishing") **will** need a new REST endpoint, and that
  endpoint doesn't exist yet to be audited. Flagging now so it isn't
  built without capability checks later.
- **Save-path validation**: `field.logicRule` rides along inside the
  form's existing `fields` JSON blob, saved via whatever `Form::update()`
  already does for the rest of a field's data. I found **no rule-specific
  server-side shape validation** — no depth limit, no rule-count limit,
  no schema check on save. A client that can already reach the save
  endpoint (i.e., any user with `chargeforms_manage_forms`, an
  authenticated admin-level capability — not a public attack surface for
  *injecting* rules) could save a rule with pathological nesting depth.
  Combined with §5.4 below, this could **DoS every subsequent public form
  submission**, not just the admin's own session — that's what elevates
  this from "an admin can mess up their own form" to "worth a server-side
  guard before Phase B ships."
- **Unbounded recursion — a real, unmitigated finding**: `evaluate_logic_
  node()` (PHP) and `evaluateLogicNode()` (JS) both recurse with **no
  depth limit**. A rule saved with, say, 10,000 levels of nested groups
  (trivially producible by a buggy future AI rule generator, or a
  corrupted save, or a deliberately malicious admin-capability user) would
  recurse until either a stack overflow (PHP fatal) or, per §4.2, run out
  of memory first at a much shallower depth than a stack overflow would
  even require. **No circuit breaker, no max-depth guard, no evaluation
  timeout exists anywhere in either evaluator.**
- **ReDoS via the `regex` operator — real, not yet mitigated**: the
  `regex` operator (`operators/builtins.js` line 85, PHP mirror
  `class-builtin-operators.php` line 75) runs a form-author-supplied
  pattern against **visitor-supplied input** on every submission
  server-side. A pattern with catastrophic backtracking (e.g. `(a+)+$`)
  combined with attacker-crafted visitor input is a textbook ReDoS vector
  — and here, the "attacker" doesn't need form-edit access at all, just
  the ability to submit the public form, provided *some* form author
  somewhere has ever used a vulnerable pattern. PHP's `@preg_match(...)`
  call has no timeout set (PCRE has a `pcre.backtrack_limit` ini setting,
  but this code doesn't set one explicitly, relying on whatever the
  host's default is). JS's `new RegExp(...)` similarly has no execution
  budget. Not catastrophic on its own (requires a form author to have
  chosen `regex` with an unsafe pattern), but a real, live attack surface
  with no current mitigation.
- **Capabilities**: unchanged from before this milestone — form save/
  edit still gated by `chargeforms_manage_forms` via existing admin
  screens, which this work didn't touch. No new capability gaps
  introduced, but also none added specifically for rule editing (there's
  no finer-grained "can edit logic but not fields" capability, which is
  consistent with how the rest of the plugin already works — not a
  regression, just noting the ceiling).
- **SQL**: not applicable — rules never touch `$wpdb` directly; they ride
  inside the existing `fields` JSON column, using whatever
  parameterization `Form::update()` already had before this milestone
  (not reviewed as part of this audit — out of scope, unchanged by this
  work).
- **Serialization**: `wp_json_encode`/`json_decode` round-trip, standard,
  no `unserialize()` anywhere in the reviewed files (grepped — none) —
  correctly avoids PHP object-injection risk that a raw `serialize()`
  would carry.

---

## 6. Accessibility Audit

**This is the weakest section of the whole implementation.** No
accessibility-specific testing (screen reader, contrast checker) was ever
performed during Phase A — this audit is the first time it's been looked
at critically, and it shows.

- **Keyboard**: drag-and-drop reordering is **keyboard-inaccessible**.
  `RuleBuilder.js`'s `useSensors(useSensor(PointerSensor, ...))` —
  confirmed via grep, no `KeyboardSensor` imported or configured anywhere.
  dnd-kit ships a `KeyboardSensor` specifically for this; it was never
  added. A keyboard-only user **cannot reorder conditions or groups at
  all** — not "harder," genuinely impossible through the UI as shipped.
- **Focus management**: no explicit focus handling anywhere in `logic/
  ui/*` — no `autoFocus` on a newly-added condition's field picker, no
  focus trap or focus-return when a group is deleted (focus likely just
  vanishes to `<body>`, the default un-managed browser behavior). Not
  verified in a real browser, but no code exists to handle it either way.
- **ARIA**: `grep -rn "aria-" logic/ui/`  → effectively zero real
  ARIA usage (the `ActionsEditor`'s `<div role="group" aria-label=
  "Combinator">`-style pattern used elsewhere in the codebase, e.g.
  `FieldSettings.js`'s Label Placement buttons, was **not replicated**
  in `GroupEditor.js`'s own combinator `<div className="fc-btn-group"
  role="group" aria-label="Combinator">` — wait: checked again, this one
  DOES have it. But every icon-only button (`fc-icon-btn` for duplicate/
  delete/collapse, the drag handle) relies solely on a `title` attribute,
  which is not reliably announced by screen readers the way `aria-label`
  is — `title` is a tooltip hint, not an accessible name guarantee.
  **Every icon-only button in `ConditionRow.js` and `GroupEditor.js`
  lacks a real `aria-label`.**
- **Screen readers**: the Live Preview's trace tree (`LivePreview.js`'s
  `renderTrace`) is a purely visual nested structure (indentation via
  inline `marginLeft`, color-coded PASS/FAIL badges) with no semantic
  structure (`<ul>`/`<li>`, `aria-level`, or any equivalent) — a screen
  reader would announce it as an undifferentiated flat sequence of text,
  losing the nesting entirely, which is the whole point of a debugger
  trace tree.
- **Contrast**: not checked against WCAG AA ratios — the new `.fc-logic-
  result-banner.is-pass`/`.is-fail` colors (`rgba(0,163,92,0.1)`
  background with `#00743f`/`var(--fc-danger)` text) were chosen by eye,
  not verified with a contrast checker. Given the light, low-opacity
  backgrounds, there's a real chance the pass/fail text doesn't clear
  4.5:1 against those particular background tints — not measured, but a
  plausible failure, not a hypothetical one.
- **Reduced motion**: no `prefers-reduced-motion` handling anywhere in
  the new CSS — the collapse/expand transitions and drag animations
  (inherited from dnd-kit's defaults) have no opt-out for motion-
  sensitive users.
- **Verdict**: **does not meet WCAG AA today.** The keyboard-drag gap
  alone (a total inability to complete a core task — reordering — via
  keyboard) is a Level A failure (2.1.1 Keyboard), not just an AA nice-
  to-have.

---

## 7. API / Extension Audit

- **Operators, actions, data sources**: genuinely extensible without
  touching core, verified concretely — `registerOperator`/
  `registerActionType`/`registerDataSource` (JS) and their PHP mirrors
  are plain functions over a private static map, no special-casing that
  distinguishes "built-in" from "third-party" (built-ins are just the
  first caller, per the architecture doc's own stated principle, and
  this audit confirms that's actually true in the code, not just the
  intent). A plugin author could call `registerOperator({...})` from
  their own `plugins_loaded` hook (PHP) or module-load side effect (JS)
  today and it would work with zero core changes.
- **`registerEvaluator`**: exists in the architecture doc's plan (§4.5)
  but **was never actually implemented** — grepped `logic/` and
  `includes/logic/` for `registerEvaluator`/`Evaluator_Registry`: no such
  registry exists in code, only in the design doc. This is a documented-
  but-unbuilt extension point, not a broken one — worth flagging so it
  isn't assumed to already work.
- **UI extensibility**: this is the real gap. There is no plugin hook to
  add a custom field to `ConditionRow.js`'s rendering (e.g. a custom data
  source that needs a different input widget than the plain text `ref`
  input every non-`field` source currently gets — `ConditionRow.js`'s
  else-branch is one hardcoded `<input type="text">` for every non-field
  source, with no per-data-source custom renderer slot). A third-party
  data source can be *evaluated* correctly by the engine but cannot
  contribute its own picker UI — it'll get the generic "Parameter/key
  name" text box regardless of what a richer UI might want (e.g. a user-
  meta source might want a user-field-name autocomplete). **Extending the
  evaluation is solved; extending the UI is not**, and the milestone
  brief specifically asked "can third-party developers extend ... UI ...
  without modifying core?" — today, no.

---

## 8. Future Compatibility Audit

Reasoned against the architecture as shipped, not re-researched:

- **AI rule generation**: well-positioned — `Rule`/`LogicNode` is a plain
  JSON-serializable schema an AI can generate directly and validate
  against the same shape a human-built rule produces, per the architecture
  doc's own design intent (§3.5). No blocker found.
- **AI optimization** (e.g. "simplify this rule," "merge redundant
  conditions"): plausible, same reasoning as above — a tree-shaped,
  side-effect-free data structure is exactly what a rule-rewriting pass
  needs. No blocker found, not built.
- **Analytics** (e.g. "which rules fire most often"): the event bus
  (`rule:evaluated`) exists and could feed this, but only for evaluations
  that pass `{ trace: true }` — the default fast path used by real
  submissions does *not* currently emit the same granularity of data (it
  emits `rule:evaluated` with `matched` but not the full trace, per
  `evaluate.js`'s `emit('rule:evaluated', { rule, matched, context, trace:
  withTrace ? trace : null })`) — real production analytics would need
  either always-on lightweight event emission or a sampling strategy;
  neither exists yet. Not a blocker, but not free either.
- **Workflow automation / email automation / CRM integrations /
  webhooks**: this is exactly what Phase B's `RuleAction` variants
  (`routeNotification`, `redirect`, `webhook` — defined in the
  architecture doc §3.1 but **not yet implemented** in `actions/
  builtins.js`, which only has the Phase A field-level actions:
  show/hide/enable/disable/require/unrequire/readonly/setValue/
  setChoices) are designed for. The schema has room; the action
  implementations don't exist yet. No architectural blocker found, real
  implementation work remains (expected — that's Phase B/C's job).
- **Multi-step / page-skip**: same situation — `skipToPage` is designed
  in the schema (architecture doc §3.1) but not implemented. No blocker.
- **Payments**: conditional payment logic (e.g. "only charge if...") is
  a plausible `RuleAction` variant under the existing extensible action-
  registry model; no blocker found, nothing built yet.
- **Repeaters / nested repeaters — a real, already-known gap.** The
  engine's data-source addressing (`source: 'field', ref: fieldId`)
  assumes one flat namespace of field ids. A field *inside* a Repeater
  row doesn't have one stable id — it has one id per row instance. This
  was already flagged as a known, deferred gap in the implementation
  report (§6.4) and in `MILESTONE5_REMAINING_WORK.md` before this
  milestone even started; this audit confirms it's still unaddressed:
  `collectReadFieldRefs`/`compileFieldConditional` have no
  repeater-row-awareness anywhere in the code. **This is the most
  concrete architectural blocker found in this entire audit** — not a
  "would need new code" gap like the others, but a "the current
  addressing model cannot express this at all without a schema change"
  gap (rules would need a way to say "the field with this id, within
  THIS repeater row" — a relative/scoped reference concept that doesn't
  exist in `LogicNode.ref` today, which is always a bare, global-namespace
  string).
- **Dynamic fields**: no blocker found beyond the repeater case above.
- **Cloud sync / team collaboration / real-time collaboration**: the
  engine itself is stateless and pure (a `Rule` is just data), which is
  the right shape for eventual CRDT/OT-based collaborative editing — but
  `core/store`'s `useReducer` + local Context (per `ARCHITECTURE.md`'s
  own Decision Log: "revisit if/when the document needs to sync across
  more than one browser tab/collaborator") was an EXPLICITLY deferred
  decision before this milestone, unchanged by this work. Not a new
  blocker introduced by Phase A, but not solved by it either — real-time
  collaboration would need the store rearchitected regardless of
  anything in `logic/`.
- **Version history**: `field.logicRule` changes flow through the
  existing undo/redo history system for free (§6.1 of the implementation
  report, verified true by inspection — no new history plumbing was
  needed). Full "version history" (named snapshots, not just undo/redo)
  is a separate feature with no specific blocker from this work.

---

## 9. Production Readiness Score

| Category | Score /10 | Why |
|---|---|---|
| Architecture | 6 | Clean separation, zero circular imports, genuinely one engine — but two real unmemoized-recompute bugs (§1.2/§1.3) that directly undercut the "avoid unnecessary rerenders" goal, plus an event bus with no unsubscribe path. |
| Maintainability | 7 | Extensive inline documentation, consistent patterns mirrored between JS/PHP — but the hardcoded `NO_VALUE_OPERATORS` duplication (§1.8) and the never-checked `_compat` flag are exactly the kind of small drift that erodes this over time if unaddressed. |
| Performance | 4 | Genuinely fast at 500 rules. **Fatals at 1000 rules on PHP's default memory_limit** (§4.2) — a hard, real ceiling below a scale this exact audit was asked to test, discovered only by actually running the test. |
| Scalability | 4 | Same finding as above is the dominant factor — an evaluator that can fatal a real production PHP process at a plausible (if large) real-world rule count is not yet scalable, full stop. |
| Developer Experience | 8 | The registry pattern is genuinely well-executed and consistent with the existing `fields/registry.js` precedent — a real third-party operator/action/data-source works today, zero core changes. |
| User Experience | 5 | The live summary sentence and trace-based debugger are genuinely good, novel ideas — but no rule overview screen, no searchable field picker, group-only (not row-level) validation, and a real regression in simplicity for the common single-condition case versus the editor it replaced. |
| Accessibility | 2 | Keyboard-inaccessible drag-and-drop is a Level A WCAG failure, not a nice-to-have gap. Icon buttons lean on `title` instead of `aria-label`. No contrast verification. No reduced-motion handling. |
| Security | 5 | No XSS found, clean serialization — but unbounded recursion depth, no rule-count/nesting limits at save time, and a live (if narrow) ReDoS surface via the `regex` operator are real, unmitigated findings, not hypotheticals. |
| Extensibility | 7 | Operators/actions/data-sources: genuinely extensible, verified. UI extensibility and the documented-but-unbuilt `registerEvaluator`: real gaps against what was promised. |
| Documentation | 8 | The research/architecture/implementation docs are unusually thorough for this stage of a project — this audit itself is evidence the documentation culture is real, not performative. |
| Testing | 6 | 17/17 and 15/15 shared-vector tests, plus this audit's own new perf tests, are real and passing — but zero UI/component tests exist for `logic/ui/*` (no test touches `GroupEditor`, `ConditionRow`, `RuleBuilder`, `LivePreview`, or `RuleInspector` at all), and zero real-browser verification has ever been performed on this feature. |

**Overall: 5.6/10 — solid core, not production-ready as a whole feature.**

---

## 10. Final Recommendation

## NO — do not merge to a production release yet.

This is not a rejection of the engineering approach — the core evaluator,
the shared-contract testing discipline, and the registry-based
extensibility are all genuinely strong and worth keeping exactly as
architected. The blockers are specific, scoped, and fixable without a
redesign:

### Blockers (must fix before this ships as "production complete")
1. **The PHP memory fatal at scale** (§4.2) — the single most important
   finding in this audit. At minimum needs a documented, enforced rule-
   count/nesting-depth ceiling with a clear error message, not a silent
   fatal on a real visitor's form submission attempt.
2. **Unbounded recursion depth with no guard** (§5) — a max-depth check
   in both evaluators, failing safe (reject the rule, don't crash), is
   required before any admin-capability user (or a future AI generator)
   can produce a rule that DoSes real site visitors.
3. **Keyboard-inaccessible drag-and-drop** (§6) — a genuine WCAG Level A
   failure, not a polish item. Needs `KeyboardSensor` added, at minimum.
4. **The two unmemoized-recompute performance bugs** (§1.2/§1.3) — real,
   verifiable, and directly contradict this milestone's own stated
   performance goals. `useMemo` on the `flattenFields`/`compileAllRules`
   calls and `React.memo` on `GroupEditor`/`ConditionRow` are both
   standard, low-risk fixes.
5. **Row-level (not just group-level) validation surfacing** (§2) — a
   correctness-adjacent UX gap: a user cannot currently tell *which*
   condition in a multi-condition group is the one with the error.
6. **The ReDoS surface on the `regex` operator** (§5) — at minimum,
   document the risk and consider a backtracking-safe evaluation
   strategy (a timeout, or a restricted regex subset) before this
   operator is presented to non-technical users as a normal choice in
   the operator dropdown.

### Remaining polish (not blockers, but should be tracked before calling this "done")
- Searchable field picker instead of a plain `<select>` at scale.
- A rule-list/overview surface across the whole form, not per-field only.
- `aria-label` on every icon-only button; semantic structure for the
  trace tree; contrast verification; `prefers-reduced-motion` handling.
- Real-browser Playwright verification (already flagged in the
  implementation report, restated here because it's directly why this
  audit couldn't measure React re-renders, focus behavior, or actual
  mobile layout — all real open questions, not confirmed either way).
- UI extension points for custom data-source pickers (§7).
- Component-level tests for `logic/ui/*` (currently zero).
- Repeater-scoped field references (§8) — the clearest actual
  architectural gap found, worth designing before Phase B/C build more
  on top of the current flat-namespace assumption.

Fix items 1-6, get real browser verification running, and this becomes a
genuinely strong YES.
