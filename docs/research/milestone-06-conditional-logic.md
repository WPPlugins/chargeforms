# Milestone 6 — Conditional Logic & Workflow Engine: Research & Architecture

**Status: Research (Parts 1-2, 5) and architecture (Parts 3-4) complete and approved. Phase A is functionally complete with a single, unified schema — see Part 6 for the original implementation report and Part 7 for the schema-unification round (retiring `field.conditional` for good, plus a real evaluator bug found and fixed along the way). One honest outstanding gap remains across both rounds: real-browser-plus-real-database verification (§6.5, §7.6).**

This document does not copy any single competitor. It studies how 19 products
(6 WordPress form builders, 9 SaaS form/survey builders, 4 general SaaS
products known for mature rule-builder UX) solve conditional logic and
workflow rules, then designs an engine for ChargeForms that takes the
strongest ideas from each while avoiding their documented weaknesses.

All research below is sourced from each product's own public documentation,
marketing pages, or (Stripe/Gravity Forms) public docs.\* pages — never from
any product's private source code, GitHub repo, or issue tracker. Several
entries note where a page could not be fetched directly (403s, stub pages)
and are flagged as lower-confidence; those should be re-verified before
being treated as settled fact.

---

## Part 1 — Industry Comparison

### WordPress form builders

#### Fluent Forms
- **Rule model**: Three matching modes per field — "Any" (OR), "All" (AND),
  or "Group" (conditions bundled into groups, OR'd between groups) — a
  two-level grouped structure, not unlimited nesting. No NOT operator, no
  named/reusable condition sets.
- **Operators**: equals, includes, starts with (docs imply more, don't
  enumerate a full list).
- **Actions**: show/hide fields (including whole "containers," used as a
  workaround for step-level conditions), conditional email notifications,
  conditional confirmation messages/redirects, conditional shortcodes.
  Multi-step branching is **not a first-class action** — a step auto-skips
  only if every field inside it happens to become hidden.
- **Data sources**: other fields on the same form only.
- **Strength**: the Any/All/Group model expresses OR-of-ANDs without a
  formula editor.
- **Weakness**: no real "skip to page X" action — multi-step branching is a
  side effect of field-hiding, not a designed capability.

#### Gravity Forms
- **Rule model**: flat, single AND/OR list per field/notification/
  confirmation. **Nested conditional logic is officially, explicitly
  unsupported** — their own docs warn that chaining a field's visibility off
  another conditionally-visible field causes unpredictable behavior, because
  hiding a field resets its value and downstream logic then evaluates
  against that reset value.
- **Operators**: is, is not, greater than, less than, empty/not-empty via
  is/is-not with a blank value.
- **Actions**: show/hide fields, show/hide whole pages/section breaks and the
  Next button, conditional notification routing, conditional "additional"
  confirmations, conditional shortcodes in message bodies.
- **Data sources**: other fields on the same form only.
- **Strength**: exceptionally precise documentation of exactly when and why
  chained conditional fields break — a genuinely useful engineering warning.
- **Weakness**: no nested/grouped logic at all, by design — this is the
  single most important **anti-pattern to avoid** in our own architecture
  (see Part 2).

#### WPForms
- **Rule model**: OR-of-ANDs, one level — "Add New Group" creates OR'd
  groups, "And" combines conditions within a group. No deeper nesting.
- **Operators**: is/is not, empty/not empty, contains/does not contain,
  starts with/ends with, greater than/less than — case-insensitive.
- **Actions**: show/hide fields, conditional notification routing,
  conditional confirmation messages. **No native page-level conditional
  logic** — skipping a page when its fields are all hidden requires a
  developer to write custom JavaScript from their own dev docs.
- **Data sources**: other fields on the same form only.
- **Strength**: the clearest, most explicitly documented AND-within-groups/
  OR-across-groups explanation of the WordPress set.
- **Weakness**: same page-skip gap as Fluent Forms, except WPForms doesn't
  even offer a built-in auto-skip — it's a documented "write your own JS"
  workaround.

#### Ninja Forms
- **Rule model**: undocumented combination logic — public docs never state
  an explicit AND/OR/nesting model.
- **Operators**: not comprehensively enumerated; Date/Time fields get
  Before/On or Before/Is/On or After/After.
- **Actions**: broadest action surface of the flat-model plugins — show/hide,
  set/calculate field values, dynamic option lists, conditional
  notifications, conditional success messages, conditional redirects,
  show/skip steps (**requires a separate paid Multi-Part Forms add-on
  alongside the paid Conditional Logic add-on**).
- **Data sources**: other fields on the same form only.
- **Strength**: value-setting and dynamic option-list actions go beyond pure
  visibility toggling.
- **Weakness**: functionality fragmented across multiple paid add-ons rather
  than one unified system — directly the opposite of what this milestone's
  brief asks for ("design this as one unified engine").

#### Formidable Forms
- **Rule model**: simple any/all (OR/AND) selector per field, flat list, no
  nested groups.
- **Operators**: equals, does not equal, contains, starts with, ends with.
- **Actions**: show/hide fields, show/hide whole sections, **native
  page-skip is a first-class documented feature** ("conditionally skip a
  page based on a response"), plus a separate conditional-shortcode system
  for Views/notifications/confirmations/redirect URLs.
- **Data sources**: other fields on the same form only.
- **Strength**: the only WordPress plugin researched with a genuinely
  native, direct page-skip action rather than a workaround.
- **Weakness**: still single-level AND/OR, no mixing, no nested groups.

#### JetFormBuilder
- **Rule model**: AND by default within a Conditional Block, OR insertable
  between conditions — a single mixed chain, not deep nested groups.
- **Operators**: the richest set of the WordPress group — Equal, Not equal,
  Empty, Not empty, Greater/Less than (+ or-equal variants), Between, Not
  between, In/Not in list, Contains/Not contains text, "Is render state."
- **Actions**: show/hide only (plus a "remove from page HTML entirely"
  toggle, not just CSS-hide) — no page-skip, set-value, redirect, or
  notification-routing action.
- **Data sources**: **by far the richest of the WordPress group** — other
  form fields, **post meta, user meta, URL query variables, option-page
  values**, plus a macro system with date/time macros.
- **Strength**: the only WordPress plugin that reaches outside the form
  itself for condition data (post/user meta, URL params) — genuinely ahead
  of the rest of the category on this one axis.
- **Weakness**: actions are strictly show/hide — no workflow-style actions
  at all, unlike Ninja Forms or Formidable.

### SaaS form/survey builders

#### Typeform
- **Rule model**: `AND`/`OR` combinable via a `vars` array (OR containing
  multiple ANDs); Logic Jumps evaluate **in order, first match wins** — order
  matters, not a fully declarative rule set.
- **Operators**: large, type-aware sets per field type (text, numeric,
  choice, date, file-upload, hidden fields).
- **Actions**: jump to a specific question, jump to thank-you screen, plus
  scoring/calculation operations (add/subtract/multiply/divide) on
  variables — used for quiz scoring and pricing.
- **Data sources**: form answers, hidden fields (via URL), constants,
  internal variables.
- **Strength**: type-aware operator sets are precise per field type.
- **Weakness**: order-dependent, first-match-wins evaluation is less
  predictable than a fully declarative model and can produce subtle bugs
  from misordering.

#### Tally
- **Rule model**: "all match" (AND) vs "any match" (OR), with support for
  nested condition groups, e.g. `(Age < 18) AND (Country = Germany OR
  France)`.
- **Operators**: not enumerated in public docs (a real documentation gap).
- **Actions**: jump/skip pages, redirect (custom page or external URL),
  calculate a live value, make an answer required, show/hide blocks
  (fields, text, embeds), **disable/hide the submit button**.
- **Data sources**: other field answers (via @-mention piping), hidden
  fields from URL query params.
- **Strength**: `/logic` slash-command keeps rule-building inline in a
  Notion-style document editor — minimal context switching.
- **Weakness**: no public operator catalog to verify precision/edge-case
  behavior.

#### Jotform
- **Rule model**: flat IF/THEN; one third-party account claims only OR (not
  AND) is supported for combining conditions — unconfirmed in official docs,
  flagged as uncertain.
- **Operators**: only "is equal to" confirmed in examples; no full list
  found.
- **Actions**: broadest single-hub action list found — show/hide, update/
  calculate value, enable/require/mask field, skip page, change thank-you
  page, change notification recipient — all under one "Conditions" tab.
- **Data sources**: other form fields only.
- **Strength**: one unified "Conditions" settings tab covers visibility,
  value, requirement, page flow, and notification routing — genuinely
  matches this milestone's "one unified engine" goal better than most
  WordPress competitors.
- **Weakness**: no confirmed AND/OR/nesting model — reads as flat
  independent IF/THEN rules, and even AND-combination is disputed.

#### Fillout
- **Rule model**: explicit AND/OR condition **groups**, nestable —
  `(A OR B) AND C` is directly expressible. AND is the default when adding
  multiple conditions to a group.
- **Operators**: not enumerated in public docs.
- **Actions**: page routing (skip to page), custom endings (e.g. separate
  "accepted"/"rejected" outcomes), redirect, allow repeat responses,
  field-level show/hide/require.
- **Data sources**: other field/page answers, primarily.
- **Strength**: drag-a-connector-between-pages UI makes page routing a
  visible flow diagram, not an abstract dropdown list.
- **Weakness**: no public operator catalog.

#### Paperform
- **Rule model**: AND/OR plus an explicit **"Multiple Condition Group"**
  feature described in their own docs as working "like parentheses in a math
  equation" — genuine nested/grouped logic with a concrete, teachable mental
  model.
- **Operators**: is, contains, is more than, is less than (strictly
  non-inclusive — no built-in "or equal to" variant).
- **Actions**: show/hide questions, sections, or whole pages; conditional
  custom emails; conditional integration firing; conditional thank-you
  pages; conditional redirect URLs.
- **Data sources**: any field answer, hidden fields, calculation fields,
  scoring results.
- **Strength**: the "parentheses" framing is the clearest non-technical
  mental model for nested boolean logic found across all 19 products.
- **Weakness**: non-inclusive numeric comparisons force workaround
  conditions for inclusive ranges.

#### Cognito Forms
- **Rule model**: hybrid — a real formula/code engine (expressions start
  with `=`, support `and`/`&&`/`or`/`!`, ternary `? :`, and `if/then/else if
  /else` chains) **plus** a separate simpler visual conditional-logic builder
  for non-formula cases.
- **Operators**: `=`, `!=`, boolean and/or/not, ternary. Full comparison
  catalog lives on separate sub-pages not fetched.
- **Actions**: set/compute field values, control visibility, conditional
  requirement, custom validation error messages.
- **Data sources**: any field/section on the same form, including
  **repeating sections** via dot notation (`field.value`) — the only product
  researched that explicitly documents repeater-aware formulas.
- **Strength**: true formula-language power — nested conditionals, math,
  cross-field references, repeater awareness.
- **Weakness**: a real usability cliff for non-technical users, mitigated
  (per their docs) mainly by an AI "Calculation Helper" that generates the
  formula from a plain-language request — the visual builder alone doesn't
  close the gap.

#### Formstack
*(primary operator-catalog pages returned HTTP 403 — this entry is
lower-confidence than most and should be re-verified.)*
- **Rule model**: field- and section-level logic; section logic supports
  AND ("all of the following true") / OR ("any of the following true"), with
  fields able to **inherit** their parent section's logic.
- **Operators**: not confirmed (blocked pages).
- **Actions**: show/hide fields, show/hide whole sections, calculations
  (tax/discount/fee).
- **Data sources**: other field values, including dedicated hidden fields
  for calculation inputs.
- **Strength**: section-level logic with child-field inheritance reduces
  repetitive per-field rule-building.
- **Weakness**: the operator/comparator docs being unreachable even via
  search-engine indexing is itself a signal of weaker public
  self-documentation than competitors.

#### Feathery
- **Rule model**: Rules (trigger) → Branches (condition + action pairs,
  default AND, toggleable to OR) → Else fallback. A **one-way** "Edit Code"
  switch converts a rule to raw JavaScript — once converted, the visual
  builder can no longer be used for that rule.
- **Operators**: the largest confirmed catalog of any SaaS product
  researched — is/isn't, greater/less-than (+ or-equal), is filled/empty,
  is true/false, contains/doesn't contain (+ case-insensitive variants),
  starts with/ends with (+ negations), is numerical/text,
  selections include/don't include.
- **Actions**: field value assignment/calculation, step navigation, external
  redirects, conditional visibility, **backend API calls** (server-side,
  for security), SMS/voice OTP delivery, validation (marked "coming soon").
- **Data sources**: current form's fields (default), hidden fields, and
  optionally fields across multiple forms/steps; server-side API Connectors
  can pull external data.
- **Strength**: the cleanest confirmed escape hatch to real code + real
  backend API calls — most developer-grade of the group.
- **Weakness**: their own docs admit the visual builder "is limited when it
  comes to advanced logic such as nested conditions" and the code
  conversion is **one-way and non-reversible per rule** — a hard, permanent
  fork between no-code and code.

#### Formbricks
*(the docs page returned only a generic landing stub on direct fetch; the
operator/rule details below come from a search-engine snippet citing the
same URL, not a verified direct fetch — lowest confidence of all 19
entries, flag for re-verification.)*
- **Rule model**: AND/OR combinable conditions in a "logic block," evaluated
  in the order added, with an optional fallback action when nothing matches.
- **Operators**: equals, doesNotEqual, contains, startsWith, endsWith,
  isGreaterThan, isLessThan, isSubmitted, isSkipped, isEmpty, isNotEmpty,
  equalsOneOf, includesAllOf, includesOneOf.
- **Actions**: jump to a specific block (primary confirmed action).
- **Data sources**: explicitly typed as "Question," "Variable," or "Hidden
  Field" — a clean, named mechanism for referencing injected/external data.
- **Strength**: first-class, explicitly typed "Variable" and "Hidden Field"
  condition sources, cleaner than most competitors' implicit handling.
- **Weakness**: unverifiable rule-model depth from public docs in this pass.

### SaaS UX inspiration (not forms — rule/filter/automation builders)

#### Notion
Three separate systems, each with its own condition-building UI: (1) view
filters — flat, or "advanced filters" with AND/OR groups **nested up to 3
levels**; (2) formulas — a hybrid text/code editor with a function-picker
sidebar, live preview against real data, and **AI-assisted formula
authoring** (describe intent in plain English, Notion generates/debugs the
expression); (3) database automations — trigger→action rules with AND/OR
across triggers, actions including edit property, add/edit related pages,
notify, send email, **send webhook**, define reusable variables.
- **Strength**: a genuine three-tier design — simple UI → nested groups →
  full formula language — lets users "graduate" to power only as needed,
  rather than forcing everyone into one paradigm.
- **Weakness**: the three systems don't share a rule format — equivalent
  logic must be rebuilt separately in each, no cross-system reuse.

#### Linear
Flat, **ordered, top-down** list of Triage Rules per team; rules can hand an
issue to a different team whose own rules then also apply — a composable
routing *chain* across teams rather than one monolithic rule tree.
Multi-select-with-Shift-click creates an implicit OR within a single
condition. Linear **flags rule conflicts** explicitly.
- **Strength**: chaining rule evaluation across teams is a lightweight,
  composable alternative to deep nesting.
- **Weakness**: no visible way to nest conditions or express OR-of-ANDs
  beyond the single-field multi-select trick.

#### Stripe Dashboard — Radar Rules
**The single strongest reference pattern found across all 19 products.**
Flat list of independent rules with fixed precedence (3DS → Review/Block/
Allow, Allow always wins), each rule a real expression supporting `and`,
`not`, parentheses for grouping, and `in` for list membership (OR is
notably *not* documented as a supported keyword — Stripe deliberately keeps
individual rules simple and pushes complexity into rule *count and order*
instead of rule *structure*). Rule count is capped (200 transaction rules,
100 account rules).
- Syntax is guided, not raw code: typing `:` triggers autocomplete over
  valid attributes, so users rarely need to memorize field names.
- **A natural-language-to-rule generator** ("Radar Assistant") turns a
  plain-English description into exact rule syntax.
- **Every rule change is simulated against ~6 months of real historical
  charges before it can go live**, reporting how many legitimate vs.
  fraudulent vs. already-blocked payments would have been affected.
- A rule-performance dashboard afterward shows a color-coded timeline with
  markers for each rule edit, false-positive-rate estimates, and a 180-day
  audit trail of every create/edit/enable/disable with before/after diffs
  and the responsible user.
- **Strength**: guided autocomplete + natural-language generation +
  mandatory historical-impact simulation before publish is a pattern *no
  form builder researched offers at all* — a genuine, buildable
  differentiator for ChargeForms (see Part 2/3).
- **Weakness**: the rule language itself stays intentionally flat/simple by
  design — Stripe trades expressive single-rule power for auditability and
  safety.

#### Airtable
Two deliberately **separate** systems matched to two different jobs: (1)
record/view filtering — nested AND/OR groups **up to 3 levels**; (2)
automation conditional-*action* groups — explicitly **not nestable**,
instead a sequential if/else chain with a mandatory, must-be-last
"Otherwise" catch-all group.
- **Strength**: matching each UI's complexity to its actual cognitive job —
  deep nesting for "which records match" vs. flat sequential branching for
  "what happens next" — rather than one interface trying to do both.
- **Weakness**: the explicit no-nesting ceiling in automation branches means
  "if A and (B or C), do X" inside a branch has no direct UI support.

---

## Part 2 — Cross-Cutting Patterns & Recommendation

### What the 19 products converge on (safe to treat as an industry baseline)
- A 3-part condition row (field/source → operator → value) is universal.
  This is not a differentiator; it's table stakes.
- Show/hide is the universal baseline action. Everything past that is where
  products actually differ.
- Most WordPress plugins (5 of 6) can **only** reference other fields on the
  *same form* — JetFormBuilder is the sole exception (post/user meta, URL
  params, option pages). SaaS products are more likely to support hidden
  fields/URL params (Tally, Typeform, Feathery, Formbricks) but rarely reach
  into site/CMS-level data the way JetFormBuilder does.

### Recommendation — adopt

1. **Unlimited-depth nested AND/OR/NOT groups.** Notion and Airtable cap at
   3 levels for UI-complexity reasons specific to their product; ChargeForms's
   engine has no such constraint imposed by the data model (forms are
   already trees per `ARCHITECTURE.md` §20's `children: Field[]` pattern) —
   there's no reason to hard-cap depth in the *data model*, only in what the
   *default UI* exposes before a "show advanced" toggle. Paperform's
   "parentheses" framing is the clearest way to teach this to non-technical
   users and should be adopted directly as the UI metaphor.
2. **A first-class page-skip/branch action**, not a hide-triggered side
   effect. Formidable, Typeform, Tally, and Fillout all treat this as a real
   action; Fluent Forms and WPForms's workaround-only approach is exactly
   the gap ChargeForms should close outright.
3. **Rich data sources beyond the current form** — adopt JetFormBuilder's
   model (post meta, user meta, URL query params, option-page values) since
   ChargeForms's evaluation can run server-side in PHP where this WP context
   is naturally available; this is presently the single sharpest
   differentiator versus every other WordPress plugin researched.
4. **Guided, autocomplete-driven condition entry** (near-universal good
   pattern — Stripe's `:` autocomplete is the most polished version) over a
   raw dropdown-of-every-field-ever-created list, which becomes unusable
   once a form has 50+ fields.
5. **One unified engine**, matching this milestone's own brief and
   Jotform's single-"Conditions"-tab approach — explicitly reject Ninja
   Forms' and Notion's fragmentation-across-separate-systems pattern (Part 2
   "avoid" below expands on why).
6. **Named, reusable condition blocks** — *none* of the 19 products
   researched support this for form logic specifically (Notion's automation
   "define variables" is the closest analog, and even that doesn't extend to
   filter conditions). A form with the same "is a returning customer"
   condition checked in 6 different rules currently has to redefine it 6
   times industry-wide. This is a genuine, low-risk, high-value opening.

### Recommendation — improve on

1. **Stripe Radar's simulate-before-publish pattern, adapted for forms.**
   Stripe simulates against historical payment data; ChargeForms can do the
   direct equivalent using data it already has — before saving a new rule,
   run it against the form's actual stored Entries (via the existing REST
   API / `Entry` class) and show "N of your last 50 submissions would be
   affected by this rule." No form builder researched offers this. This is
   the single highest-leverage idea in this entire research pass because it
   requires no new data collection — ChargeForms already has entries.
2. **Feathery's no-code/code escape hatch, made reversible.** Feathery's own
   docs admit their visual builder can't express everything, and their fix
   (one-way conversion to raw JS) permanently forfeits the visual builder
   for that rule. ChargeForms should keep both representations addressable at
   once: store the rule as structured data (the `LogicNode` tree, Part 3)
   always, and only let an advanced user attach a supplementary custom
   expression for cases the visual tree genuinely can't express — never
   destructively replace one with the other.
3. **Cognito Forms' formula power, softened by AI generation as a first path
   (not a fallback).** Cognito's AI Calculation Helper and Stripe's Radar
   Assistant both validate the same idea: natural-language rule generation.
   ChargeForms's own `ARCHITECTURE.md` §14 already names this exact pattern as
   a planned seam (`createField.js` as the single choke point AI writes
   through, so AI output can never be shaped differently than manual UI
   output) — the conditional engine should be designed so an AI-generated
   rule is constructed through the *same* action/rule builder functions a
   human's UI calls, from day one, not bolted on afterward.

### Recommendation — avoid

1. **Gravity Forms' "nesting not officially supported" ceiling** — their own
   docs describe exactly why (a field's value resets when hidden, and
   downstream rules can evaluate against stale reset data if evaluation
   order isn't dependency-aware). This is not a hypothetical risk — it's a
   documented real bug class from a mature, 15+ year old product. ChargeForms
   must solve this with dependency-graph-ordered evaluation (Part 3), not
   avoid nesting entirely as Gravity Forms did.
2. **Ninja Forms' / Notion's fragmentation across separate systems** (paid
   add-ons for Ninja Forms; three non-interoperable condition UIs for
   Notion). One rule format, one evaluator, one place to build a rule —
   directly what this milestone's own brief asks for.
3. **Order-dependent, first-match-wins evaluation as the *only* model**
   (Typeform's Logic Jumps). It's not wrong for a linear jump-to-next-
   question use case, but it should not be the model for *all* rule types —
   declarative (all matching rules fire) should be the default for
   show/hide/enable-type actions, with explicit ordered/first-match
   semantics reserved for navigation-type actions where "first match wins"
   is the actually-correct real-world behavior (you can't jump to two
   different next pages at once).
4. **Undocumented operator/rule-model catalogs** (Ninja Forms, Jotform,
   Tally, Fillout, Formstack, Formbricks all had gaps here). Whatever
   ChargeForms ships, the operator list and rule-combination model must be
   fully enumerated in ChargeForms's own docs from day one — several
   competitors' public-documentation gaps directly slowed this research
   down and would equally frustrate a real ChargeForms user or a future
   contributor.

---

## Part 3 — Proposed Architecture

*Grounded directly in the existing codebase — `assets/src/builder/
ARCHITECTURE.md` §4 (state management), §13 (plugin extensibility via
`fields/registry.js`), §14 (documented AI integration seams), §18 (single
`dispatch(action)` event model), and §20 (tree-shaped data model, containers
already supported end-to-end per Milestone 5). This is not a green-field
design — it's the smallest architecture that both closes the gaps found in
Part 2 and fits the patterns already proven out over Milestones 1–5.*

### 3.1 Rule model (data structure)

```ts
// Unlimited depth, NOT expressible at any level (leaf or group) —
// more general than every one of the 19 products researched, none of
// which allow NOT above the single-condition level.
LogicNode =
  | {
      type: 'condition',
      source: 'field' | 'urlParam' | 'hiddenField' | 'currentUser'
            | 'userRole' | 'postMeta' | 'userMeta' | 'cookie' | 'query',
      ref: string,           // field id, meta key, param name, etc.
      operator: OperatorId,   // resolved via logic/operators/registry.js
      value: unknown,
    }
  | {
      type: 'group',
      combinator: 'AND' | 'OR',
      not: boolean,
      children: LogicNode[],
    }

Rule = {
  id: string,
  name?: string,           // named/reusable rules — Part 2 recommendation #6
  scope: 'field' | 'form',  // a field-level rule (today's model) or a
                              // form-wide workflow rule (new this milestone)
  trigger: LogicNode,
  actions: RuleAction[],    // ordered; declarative by default (§3.3)
  priority?: number,        // explicit ordering for conflicting rules,
                              // Linear-style, instead of silent last-wins
}

RuleAction =
  | { type: 'show' | 'hide' | 'enable' | 'disable'
           | 'require' | 'unrequire' | 'readonly', target: FieldRef }
  | { type: 'setValue', target: FieldRef, value: Expression }
  | { type: 'setChoices', target: FieldRef, choices: Expression }
  | { type: 'skipToPage', target: PageRef }         // first-class, Part 2 #2
  | { type: 'routeNotification', target: NotificationRef }
  | { type: 'redirect', url: Expression }
  | { type: 'webhook', url: string, payload?: Expression }
```

`Expression` reuses the calculation-field groundwork Milestone 5 already
laid (`fields/types/formula/index.js`, `fields/types/math_field/index.js`) —
this milestone extends that existing expression concept to rule actions
rather than inventing a second one, directly avoiding the fragmentation
pattern flagged in Part 2.

### 3.2 Where this lives in the existing store

Per `ARCHITECTURE.md` §4/§18, `core/store` is the only place the document
mutates, through `dispatch(action)`. This milestone adds:
- `form.rules: Rule[]` — new top-level array for `scope: 'form'` workflow
  rules (page-skip, notifications, redirects, webhooks).
- `field.conditional` (today's shape, per `fields/conditional.js`) becomes a
  **compiled-down sugar syntax** for the common `scope: 'field'` case (show/
  hide on one field) — the builder UI stays exactly as familiar as it is
  today for that 80% case, while `normalizeConditional()` is extended to
  compile the legacy shape into a real `Rule` internally, so there is
  exactly one evaluator (§3.3), not two.
- New action types in `core/store/actionTypes.js` /`actions.js`
  (`ADD_RULE`, `UPDATE_RULE`, `DELETE_RULE`, `REORDER_RULES`) — each a plain
  action through the existing single `dispatch()` path, so undo/redo,
  autosave, and history-snapshotting (§8–9) apply to rule edits for free,
  exactly like every other document mutation already does.

### 3.3 Evaluation engine

One evaluator, one behavior contract, implemented twice (JS for live
builder/front-end preview, PHP for the server-side authoritative pass that
already exists in `class-submission-handler.php::is_field_visible()`) —
this duplication is unavoidable (PHP and JS can't share a runtime), but the
**drift risk it currently has is closable**: this milestone adds a shared
JSON **test-vector contract** (`tests/fixtures/conditional-logic-vectors.
json` — input rule + input context → expected result) that both a PHPUnit-
style test and a JS unit test run against. Any future change to either
evaluator that breaks a shared vector fails CI on both sides, which is a
concrete, checkable answer to "the two engines silently drifted apart,"
rather than a hope that both implementations happen to stay in sync.

**Dependency-aware evaluation order** — directly closes the Gravity Forms
gap from Part 2 #1. Before evaluating any rules, build a directed graph:
each rule's `trigger` reads some set of fields/sources; each rule's
`actions` write to some set of target fields. Topologically sort rules so a
field's own rules only evaluate after every rule that could change a value
it depends on has already resolved for this pass. **Cycles are detected
explicitly** (a rule that depends on a field the same rule's action would
also modify, directly or transitively) and surfaced as a real builder-time
warning — Linear's rule-conflict-warning pattern (Part 1) — rather than an
infinite loop or a silently-wrong result.

**Declarative by default, ordered where it must be.** Show/hide/enable/
disable/require-type actions are declarative — every matching rule's
actions apply, order doesn't change the outcome for a single boolean state.
Navigation-type actions (`skipToPage`) are inherently exclusive — you can't
jump to two pages — so those use `priority` (explicit) with definition-order
as a documented tiebreaker, directly addressing Part 2's "avoid silent
last-wins" and "avoid Typeform's implicit order-dependence as the *only*
model" points together.

### 3.4 Extensibility — matching the existing plugin-registry pattern

`fields/registry.js` already proves the pattern (`registerFieldType`/
`getFieldType`/`getAllFieldTypes`, per §13). This milestone adds the same
shape for the two new extension points logic introduces:
- `logic/operators/registry.js` — `registerOperator({ id, label, appliesTo,
  evaluate })`, so a future ChargeForms add-on plugin can add a new operator
  (e.g. a geolocation-distance comparator) without patching this codebase,
  the same promise §13 already makes for field types.
- `logic/actions/registry.js` — `registerActionType({ id, label, apply })`,
  same reasoning for new action types (e.g. a future "send to Slack"
  action shipped by an integrations add-on).

Built-in operators/actions register at module load exactly like
`fields/builtins.js` does today — no special-casing between "core" and
"plugin" registrations, so the built-in set is provably just the first
consumer of the same public API, not a privileged shortcut.

### 3.5 AI integration — designed in from day one, not bolted on

Directly extends `ARCHITECTURE.md` §14's already-documented seams:
- A `logic/generateRuleFromPrompt.js` function takes a plain-language
  description ("hide the shipping address fields if the order is a digital
  download") and returns a `Rule` object — constructed by calling the exact
  same rule-builder functions the visual UI calls (mirroring how
  `createField.js` is already the single choke point for both human and
  future-AI field creation, per §14). AI output is validated against the
  identical schema a human-built rule produces; it cannot silently take a
  different shape.
- History's `restoreSnapshot` (§9) already gives ChargeForms a "preview then
  confirm" mechanism for free — an AI-proposed rule applies through the same
  `dispatch()` path as a manual edit, so Undo is automatically the built-in
  "reject the AI suggestion" action, exactly as §14 already promises for
  field-level AI suggestions.

### 3.6 The genuine differentiator: rule simulation against real entries

Directly implements Part 2's top "improve" recommendation. Before a rule is
saved, a "Preview impact" action calls the existing Entries REST endpoint
(`class-entries-page.php` / `Entry::query()`, already built, no new data
collection needed) for the form's most recent N entries, runs the
in-progress rule's `trigger` against each stored entry's `values` using the
same evaluator from §3.3, and reports "N of your last 50 submissions would
be affected by this rule" before the user commits to saving it. No product
researched across all 19 offers this for form logic — Stripe Radar is the
only one that offers the equivalent for a different domain (payment rules
against historical charges), and ChargeForms already has the exact data
(Entries) this needs.

### 3.7 Performance strategy

Per `MILESTONE5_REMAINING_WORK.md`'s own measured baseline (a 300-field flat
form: ~4-5.5s initial render, but fast interaction afterward thanks to
`React.memo`), the conditional engine must not make that number worse:
- Dependency-graph construction happens **once** per document change (via
  the same `useMemo`-guarded selector pattern already used for other
  derived state, per §4), not recomputed on every keystroke.
- Rule evaluation for a changed field only re-evaluates the subgraph
  downstream of that field (via the topological ordering from §3.3), not
  every rule on the form — an incremental update, not a full re-run.
- No virtualization work is attempted here — Milestone 5 already
  identified `react-window` on the canvas list as real, scoped, separate
  follow-up work, and this milestone doesn't touch canvas rendering at all.

### 3.8 Testing strategy (designed before implementation, per process)

- **Shared test-vector JSON** (§3.3) covering: deeply nested AND/OR/NOT (4+
  levels), a rule whose trigger and action target the same field
  transitively (cycle detection), a field inside a Repeater referenced by a
  rule outside it (the exact gap `MILESTONE5_REMAINING_WORK.md` already
  flagged as deferred — this milestone must either solve it or explicitly
  re-defer it in writing, not silently drop it again), two rules with
  conflicting show/hide actions on the same field (priority/order
  resolution), and a 100+ rule / 300+ field stress form for the performance
  budget in §3.7.
- **Playwright regression**, following the same real-WordPress-Playground
  pattern `tests/regression.playwright.js` and
  `tests/milestone5-fields.playwright.js` already established — a new
  `tests/milestone6-logic.playwright.js` exercising the visual rule builder
  end-to-end against a real browser, not just unit-level evaluator tests.

---

## Part 4 — Approved requirements & phasing

Research (Part 1–2) and the architecture proposal (Part 3) are approved.
This section records the additional engineering requirements approved
alongside them, and the concrete design decisions each one implies —
kept here rather than only in chat history, per the project's own
"continue documenting architectural decisions as implementation evolves"
requirement.

### 4.1 Approved milestone phasing

- **Phase A** — field-level conditional logic: unlimited nested AND/OR/NOT
  groups, field actions (show/hide/enable/disable/require/optional/
  read-only), stable serialization, browser verification, regression tests.
- **Phase B** — form-level workflow engine: multi-step navigation, page
  skipping, the workflow dependency graph, dynamic defaults/values/labels/
  placeholders/help text, rule ordering and conflict resolution.
- **Phase C** — rule simulation against existing Entries, a rule debugger/
  inspector, an evaluation timeline, AI-assisted rule generation
  (architecture first, per §3.5's principle that AI must construct rules
  through the same functions the UI calls).

Once Phase A ships clean (full verification checklist, §4.6), Phase B
starts directly without a separate approval gate, unless an architectural
blocker surfaces — matching the standing instruction. Phase C starts once
Phase B's `Rule`/dependency-graph shape is stable, since both simulation
and AI generation need a settled contract to generate/replay against.

### 4.2 Rule identity & schema versioning

Every `Rule` (§3.1) gets:
```ts
Rule = {
  id: string,          // stable, never reused even after delete — ULID-style
                         // sortable-by-creation-time id, not a reused array
                         // index, so a reference to a deleted-then-recreated
                         // rule can never silently resolve to the wrong rule
  schemaVersion: number, // starts at 1; bumped only when the Rule/LogicNode/
                          // RuleAction *shape* changes in a breaking way
  ...
}
```
A `logic/migrations/` folder (mirroring the existing `Install::
maybe_upgrade()` / `migrate_legacy_entry_values()` pattern already used for
the entries-table schema) holds one migration function per version bump,
applied lazily when a stored form's rules are loaded with an older
`schemaVersion` than current — the same "never breaks an existing saved
form" guarantee `normalizeConditional()` already gives today's simpler
shape (§3.2), extended forward instead of restarted.

### 4.3 Engine independence from the UI

The evaluator (§3.3) ships as a standalone module with **zero** dependency
on React, `@wordpress/element`, or any `core/store` action types —
`logic/engine/evaluate.js` takes a plain `(rules, context)` and returns a
plain result object; it does not import from `features/`, `app/`, or
`core/store/*`. `core/store` becomes a *consumer* of the engine (dispatches
its results into state), not the other way around. This is what makes the
approved reuse list possible without the engine itself knowing any of these
callers exist:
- **Forms** — today's builder/front-end, via `core/store`.
- **AI** — `logic/generateRuleFromPrompt.js` (§3.5) produces a `Rule`,
  evaluated by the same engine, no special-cased AI evaluation path.
- **Automations / Integrations** — a future webhook-triggered rule check
  (e.g. "only fire this Zapier-style integration if...") calls the same
  `evaluate()` with a different `context`, not a different engine.
- **Calculations / Payments** — `Expression` (§3.1) already reuses the
  Milestone 5 formula/math-field groundwork; payment-conditional logic
  ("only charge if...") is a `RuleAction` variant, not a parallel system.
- **Future plugins** — anything registering through §3.4's registries gets
  the same engine for free.

The PHP side mirrors this: `Includes\Logic\Evaluator` has no dependency on
`Admin\*` or `Public\*` classes — `SubmissionHandler` and any future
consumer (a REST endpoint for the Phase C simulation feature, a future
Automations feature) both call the same evaluator class, not their own
copies.

### 4.4 Event-based subscription model

Rather than the engine calling out to specific consumers (`if (isField
Changed) updateCanvas()`), evaluation results are **published**, and
consumers subscribe:
- JS: `logic/engine/events.js` exposes a minimal `on(eventName, handler)` /
  `emit(eventName, payload)` pair (no external event-bus dependency needed
  — this is a small, well-scoped internal implementation, not a reason to
  add a new package). Events: `rule:evaluated` (one rule's result changed),
  `field:visibilityChanged`, `page:skipRequested`, `cycle:detected`.
  `core/store` subscribes to update state; a future debugger/inspector
  (Phase C) subscribes to the same events to build its timeline without the
  engine needing an "inspector mode" flag or any awareness the inspector
  exists — directly the "future systems should be able to subscribe to
  evaluation results without modifying the engine" requirement.
- PHP: the existing WordPress hook system already *is* an event bus —
  `Evaluator` fires `do_action( 'chargeforms_rule_evaluated', $rule, $result,
  $context )` and `do_action( 'chargeforms_cycle_detected', $cycle_path )`
  rather than calling any specific class directly, so a future Automations
  add-on can `add_action( 'chargeforms_rule_evaluated', ... )` without this
  codebase knowing that add-on exists — the same extensibility promise
  §3.4's registries make for operators/actions, extended to evaluation
  results themselves.

This event layer is *in addition to* the declarative/ordered evaluation
model from §3.3, not a replacement for it — the graph still determines
*what* gets evaluated and in *what order*; events are how the *result* of
that evaluation becomes visible to things other than `core/store`.

### 4.5 Cycle detection & extension points — made concrete

- **Cycle detection algorithm**: Kahn's algorithm (BFS-based topological
  sort) for the dependency graph in §3.3 — chosen over a plain DFS-based
  detector because it naturally produces *both* the evaluation order (the
  thing §3.3 needs) *and* cycle detection (nodes left with nonzero in-degree
  after the algorithm terminates are exactly the cycle) in one pass, rather
  than running two separate algorithms. On a detected cycle, evaluation
  does not proceed for the affected rules — they're flagged (`cycle:
  detected` event, §4.4) and treated as inactive (fail safe to "condition
  not met," never fail open to "condition met" for a broken rule) until the
  form author fixes it, surfaced as a real builder-time warning (Linear's
  pattern, Part 1) not a silent failure.
- **Extension points, concretely** (all four approved, each following the
  exact shape `fields/registry.js` already proves out per §3.4):
  - `registerOperator({ id, label, appliesTo, evaluate })`
  - `registerActionType({ id, label, apply })`
  - `registerDataSource({ id, label, resolve })` — new this section; makes
    §3.1's `source` field on a condition (`field`/`urlParam`/`postMeta`/
    etc.) itself a registry rather than a hardcoded enum, so a future
    plugin can add e.g. `source: 'woocommerce_cart'` without touching this
    codebase.
  - `registerEvaluator({ id, evaluate })` — the evaluation *strategy*
    itself becomes swappable (the default is the dependency-graph model
    from §3.3), reserved for a future need this milestone doesn't have yet
    but shouldn't foreclose (e.g. a future real-time collaborative-editing
    mode needing a different evaluation strategy than a single-user form
    fill).

### 4.6 Per-phase verification checklist

Every phase (A, B, C) must clear all of these before being considered
done — not just at the end of the whole milestone:
- Real-browser verification via Playwright against WordPress Playground
  (the established pattern, not the PHP-stub-harness smoke test alone).
- Full regression pass: `tests/regression.playwright.js`,
  `tests/milestone3-features.playwright.js`,
  `tests/milestone5-fields.playwright.js`, and this milestone's own new
  suite, all clean.
- Performance verification against the §3.7 budget (no regression from
  Milestone 5's measured 300-field baseline).
- Zero PHP warnings/notices, zero React warnings, zero browser console
  errors — checked directly, not assumed from "no fatals."

---

## Part 5 — Supplementary research: rule/workflow engines beyond forms

Researched per the approved suggestion to study mature rule/workflow
engines outside the forms space specifically for dependency-graph
execution ordering, cycle detection, and decoupled/event-based evaluation
— the three areas where the 19 form-builder products (Part 1) had the
least to offer, since none of them are built around a general execution
graph the way these five are.

#### GitHub Actions
- **Rule/condition model**: `if:` expressions (`${{ }}`) with full boolean
  logic and status functions (`success()`, `failure()`, `always()`,
  `cancelled()`) — code, not a visual builder.
- **Dependency/execution model**: explicit `needs:` declares job
  dependencies; **circular `needs:` graphs are rejected at parse time,
  before any run starts** — cycle detection happens at the DAG-definition
  stage, not at runtime.
- **Data flow model**: `needs.<job>.outputs.<name>` and `needs.<job>.result`
  — any downstream job can read any upstream job's outputs/status by name,
  not just its immediate predecessor.
- **Extensibility**: third-party Actions (declared inputs/outputs,
  Marketplace-published) compose into workflows; the `if:`/`needs:`
  expression language itself isn't end-user-extensible.
- **Event model**: fully event-triggered (`on: push/pull_request/schedule/
  ...`); many independent workflows can react to the same event.
- **Strength**: static, pre-execution cycle rejection — validated before
  anything runs, not caught mid-execution.
- **Weakness**: pure-expression conditions have no visual layer at all —
  fine for developers, wrong fit alone for ChargeForms's mixed audience.

Sources: [Using conditions to control job execution](https://docs.github.com/en/actions/using-jobs/using-conditions-to-control-job-execution), [Contexts reference](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts), [Events that trigger workflows](https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows)

#### Zapier (Paths & Filters)
- **Rule/condition model**: fully visual Field/Condition/Value rows; Paths
  add AND ("match all")/OR ("match at least one") branches nested up to 3
  levels, plus an "Always run" rule and one **Fallback** branch per group.
- **Dependency/execution model**: no dependency graph — branches evaluate
  strictly left-to-right, sequentially; multiple branches can fire in the
  same run (not exclusive by default). No cycle detection needed — Paths
  is a terminal, one-directional step, not a general graph.
- **Data flow model**: simple linear pass-through, no named cross-branch
  output referencing.
- **Extensibility**: a full developer platform for new trigger/action
  "apps," but the conditional-logic layer itself isn't extensible.
- **Event model**: trigger-driven (poll or webhook) per Zap; no engine-level
  pub/sub other systems can subscribe to.
- **Strength**: the Field/Condition/Value row + explicit named Fallback
  branch is a genuinely non-technical-friendly UI pattern.
- **Weakness**: no true dependency graph or cycle detection — capped at 3
  nesting levels, which is why ChargeForms's unlimited-nesting decision
  already goes further than Zapier's model, not less.

Sources: [Add branching logic to Zap workflows with Paths](https://help.zapier.com/hc/en-us/articles/8496288555917-Add-branching-logic-to-Zap-workflows-with-Paths), [Filter and path rules in Zap workflows](https://help.zapier.com/hc/en-us/articles/8496180919949-Filter-and-path-rules-in-Zaps), [Zapier Developer Platform](https://docs.zapier.com/platform/home)

#### Make (formerly Integromat)
- **Rule/condition model**: per-connection visual filters on a Router
  module's outgoing wires; comparison operators, no documented deep-nesting
  UI beyond a single condition set per route.
- **Dependency/execution model**: routes process **sequentially, not in
  parallel** ("won't process the second route unless it finishes processing
  the first"), user-ordered, with one designated fallback route. A simple
  ordered list, not a dependency graph — no cycle detection needed.
- **Data flow model**: each branch gets an independent copy of the
  triggering "bundle"; no cross-branch output referencing.
- **Extensibility**: a Developer Hub for custom apps/modules (including
  instant webhook triggers); extensibility is at the module layer, not the
  router/filter condition layer.
- **Event model**: instant (webhook-driven) triggers are genuinely
  event-driven; the flowchart visual is highly legible at a glance.
- **Strength**: literal wire-diagram with filter icons directly on
  connectors is the clearest visual mapping from graph structure to
  drag-and-drop UI of the group.
- **Weakness**: enforced sequential route processing trades real
  execution-order optimization for simplicity — not a model ChargeForms needs
  to copy given the dependency-graph approach already chosen.

Sources: [Router — Make Help Center](https://help.make.com/router), [Add a filter — Make Help Center](https://help.make.com/step-4-add-a-filter), [Instant trigger (webhook) — Make Developer Hub](https://developers.make.com/custom-apps-documentation/app-components/modules/instant-trigger)

#### n8n
- **Rule/condition model**: dual-mode — a typed visual condition builder
  (String/Number/Date/Boolean/Array/Object, AND="match all"/OR="match any")
  alongside a full `{{ }}` JS-like expression language usable inline
  anywhere for power users; a Switch node's "Expression mode" computes the
  output index directly from code.
- **Dependency/execution model**: execution follows the drawn node-connection
  DAG; IF/Switch route items to true/false or numbered outputs, Merge nodes
  handle fan-in from multiple branches. **No documented formal
  cycle-detection step** — relies on the visual editor to prevent malformed
  graphs, weaker than GitHub Actions' explicit rejection.
- **Data flow model**: the standout finding of this whole supplementary
  pass — data moves as an **array of "items"**, and any node can reach any
  *specific* upstream node's output by name via `$node["NodeName"]`
  (not just its immediate parent), alongside `$json`/`$input.all()` for the
  current/all incoming items.
- **Extensibility**: full custom-node SDK (community nodes as npm packages)
  plus a built-in Code node for arbitrary JS/Python — extensibility at both
  the "new node type" layer and the "escape hatch to code inline" layer.
- **Event model**: discrete trigger nodes (webhook/poll/schedule/manual)
  start a run; within a run it's a graph traversal, not itself a running
  pub/sub system.
- **Strength**: the `$node["Name"]` addressing scheme — any downstream
  condition can reference any specific upstream output by name, not just
  its immediate parent — directly informs §5.1 below.
- **Weakness**: no formal pre-execution cycle validation, unlike GitHub
  Actions — a gap ChargeForms should not copy.

Sources: [If node docs](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.if), [Switch node docs](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.switch), [Expressions for data transformation](https://docs.n8n.io/data/expressions-for-transformation/), [Expressions versus data nodes](https://docs.n8n.io/data/expressions-versus-data-nodes)

#### Node-RED
- **Rule/condition model**: the Switch node tests a `msg` property against
  ordered rules (value rules, sequence rules, full JSONata expression
  rules, an "otherwise" fallback), with an explicit, named toggle between
  routing to **all** matching outputs vs. stopping at the **first** match —
  precisely the match-all-vs-match-first distinction ChargeForms's own
  declarative-vs-ordered split (§3.3) already needs.
- **Dependency/execution model**: **no declared dependency graph at all** —
  order is implicit in how nodes are wired, and flows can legitimately
  contain loops (a deliberate flow-based-programming trait). No cycle
  detection exists in this model — instructive as what *not* to copy for a
  system that must guarantee termination.
- **Data flow model**: a clean two-channel split — the **`msg`** object
  travels explicitly along wires (the connection *is* the data path,
  ~ ChargeForms's per-submission field values), while **context** (node/flow/
  global scoped, optionally persisted) is a separate, implicit, out-of-band
  store nodes can read/write without being wired together — state sharing
  between otherwise-unconnected parts of a system.
- **Extensibility**: a mature plugin model (a node = JS runtime file + HTML
  editor-UI definition + package metadata, published to a public Flow
  Library), with guidance toward single-purpose nodes and mandatory error
  handling so one bad node can't hang a flow.
- **Event model**: fundamentally message-driven — nodes react to inbound
  `msg`s and emit new ones continuously; no "full run" concept — the
  closest of the five to a true running pub/sub system.
- **Strength**: the `msg`-vs-`context` split cleanly separates "data for
  this specific evaluation" from "state other subsystems can read
  independently" — maps directly onto decoupling ChargeForms's engine from
  its future consumers (§4.3, §4.4).
- **Weakness**: no cycle detection and no formal dependency ordering — its
  wire-diagram freedom (tolerating loops) is a liability for a rule engine
  that must guarantee termination, exactly the failure mode ChargeForms's
  simulator (§3.6) needs to catch before publish.

Sources: [The Core Nodes: Node-RED](https://nodered.org/docs/user-guide/nodes), [Working with context](https://nodered.org/docs/user-guide/context), [Creating your first node](https://nodered.org/docs/creating-nodes/)

### 5.1 Synthesis — how this refines Part 3/4

Three ideas from this pass directly sharpen the already-approved
architecture, rather than changing its direction:

1. **Cycle detection moves earlier, and becomes a hard block, not just a
   runtime fallback.** GitHub Actions rejects a circular `needs:` graph at
   *parse time*, before any job runs — Node-RED's total absence of cycle
   detection is the explicit cautionary counter-example. **Refines §4.5**:
   the Kahn's-algorithm cycle check now runs at **save/publish time** (as
   part of the Phase C rule-simulation feature, §3.6, brought forward as a
   save-time gate rather than a Phase-C-only feature) and **hard-blocks
   publishing** a form with a circular rule dependency, not just a
   builder-time warning. The "fail safe to condition-not-met" behavior from
   §4.5 remains as a defense-in-depth runtime backstop (for a cycle that
   somehow still reaches evaluation — e.g. a pre-Phase-C-gate saved form) but
   is no longer the *primary* mechanism.
2. **The engine's data-access API is addressed by stable id, reaching any
   node in the graph, not just immediate dependencies.** n8n's
   `$node["NodeName"]` (plus `$json`/`$input.all()`) proves a rule engine
   can let any condition reference any upstream evaluation result by name.
   **Refines §3.1/§4.3**: `logic/engine/context.js` exposes a single
   `get(refId)` addressing function used identically by conditions, actions,
   and expressions — the same function whether the caller is the
   conditional-logic UI, a future calculation, a payment-eligibility check,
   or AI-generated logic — rather than each consumer inventing its own way
   to reach into form state.
3. **Node-RED's `msg`-vs-`context` split validates (and sharpens) the
   already-planned event model.** **Refines §4.4**: per-evaluation data
   (the fields/values a single rule run reads) stays scoped to that
   evaluation call (~ `msg`), while anything a future subsystem needs to
   read independently of a specific evaluation (~ `context`) goes through
   the `chargeforms_rule_evaluated` hook/JS event, never through a shared
   mutable object multiple subsystems poke directly — keeping the "future
   systems subscribe without modifying the engine" guarantee real instead
   of accidental.

Phase A implementation begins with this refined design.

---

## Part 6 — Phase A Implementation Report

**Status: Phase A is functionally complete and integrated end-to-end (Builder, Front-end, Submission all route through one engine). One honest, material gap remains: no real-browser verification was possible in this environment (see §6.5) — this should be run before Phase A is signed off as fully done, per the project's own "browser verification, no Node-only verification" requirement.**

### 6.1 What was built

- **The core engine** (`assets/src/builder/logic/`, `includes/logic/`) — `LogicNode`/`Rule`/`RuleAction` schema with unique rule ids + `schemaVersion`; unlimited-depth nested AND/OR/NOT; four registries (operators, actions, data sources, and the reserved-for-future `registerEvaluator` seam from §4.5); Kahn's-algorithm dependency graph giving both evaluation order and cycle detection in one pass; a minimal JS event bus (`logic/engine/events.js`) plus WP action hooks (`chargeforms_rule_evaluated`, `chargeforms_cycle_detected`) as the PHP side's event bus.
- **Trace mode** (`traceLogicNode`/`explain_trace`, added during Phase A once the Rule Debugger requirement made it clear the boolean-only evaluator needed a companion that explains *why*, not just *what*) — every condition and group in a trace tree carries its own resolved value and pass/fail result; `explainTrace()` walks to the actual culprit condition(s) rather than just reporting "the group failed."
- **Store integration**: `field.logicRule` is the new-schema source of truth for field-level rules, flowing through the *existing* `UPDATE_FIELD` action (`core/store/actions.js`) — no new store action types, no parallel state. This means undo/redo, autosave, and history snapshotting (§8-9 of `ARCHITECTURE.md`) apply to rule edits automatically, for free, exactly as §3.5's "History's restoreSnapshot doubles as an AI preview-then-confirm mechanism" already promised. `field.conditional` (the old shape) is read-only compiled-down sugar now — `compileFieldConditional()`/`compileAllRules()` (`logic/compat/`) are the single translation point, called identically by the Builder UI's auto-migration-on-enable, the front-end, and the submission handler.
- **Submission Engine integration**: `Includes\SubmissionHandler::handle()` no longer has its own `is_field_visible()` — it calls `Includes\Logic\Evaluator::evaluate_rules()` via `Legacy_Conditional_Compiler::compile_all()`, once per submission, up front (not once per field). The old method (66 lines of duplicated boolean logic) was deleted, not just deprecated.
- **Front-end integration**: `assets/js/frontend.js`'s own hand-written `evalRule()`/`groupMatches()`/`applyConditions()` (a *third* independent copy of the same logic) were deleted. A new, deliberately tiny webpack entry (`frontend-conditional`, ~10.5KB minified, zero `@wordpress/*` dependencies — verified via its generated `.asset.php`) imports the real shared engine and exposes `window.ChargeFormsConditional`; `frontend.js` calls into it as an ordinary script dependency. `public/class-shortcode.php` now emits `data-fc-field-id` alongside `data-fc-conditional` so the front-end module can address each wrapper as a real Rule action target.
- **A real regression fixed while wiring this in, not after**: the old `is_field_visible()` trimmed whitespace before comparing values; the new engine's `compare()` initially didn't. Caught by writing the wiring, not by a bug report — fixed in both the JS and PHP operator implementations, with the reasoning recorded directly in the code comment so it can't be silently "fixed back" by a future refactor that doesn't know why the trim is there.
- **The complete Rule Builder UI** (`logic/ui/`) — `RuleBuilder.js` (top-level: enable toggle, rule name, live summary sentence, validation errors, the group tree, actions editor, Live Preview, Rule Inspector), `GroupEditor.js` (recursive, unlimited depth, AND/OR/NOT, collapse, duplicate, delete, one shared `@dnd-kit` `DndContext` at the root with drag-and-drop reordering restricted to same-parent siblings — see `RuleBuilder.js`'s `handleDragEnd`), `ConditionRow.js` (source/field/operator/value pickers driven entirely by the operator and data-source registries — a new custom operator or data source registered anywhere shows up here automatically), `ActionsEditor.js`, `validation.js` (live validation — unfilled conditions, unknown operators, empty groups, actionless rules), `summary.js` (recursive plain-English description, unlike the old editor's two-level-only summary).
- **Live Preview / Rule Debugger** (`LivePreview.js`) — the requested "Field Changed -> Rule PASSED/FAILED -> Action -> Reason" flow: sample-value inputs for every field the rule's trigger actually references (discovered via `collectReadFieldRefs`), a pass/fail banner naming which action will fire, and a full indented trace tree showing every condition's resolved value and result, not just the rule's final boolean.
- **Rule Inspector** (`RuleInspector.js`) — Rule ID, Schema Version, Evaluation Order (position in the whole form's dependency graph), Referenced Fields, which other rules this one depends on, circular-reference detection scoped to this specific rule, and last-evaluation performance timing.
- **Extension points**: `registerOperator`/`registerActionType`/`registerDataSource`/`registerEvaluator` all live and usable from day one (§4.5), mirroring `fields/registry.js`'s proven pattern — built-ins are simply the first, unprivileged caller of the same public API.

### 6.2 Verified

- **Shared JS/PHP contract**: 15 test vectors (`tests/fixtures/conditional-logic-vectors.json`) plus direct API checks (trace/debugger parity, empty-graph handling) — **17/17 passing on the JS engine** (`node tests/logic-engine.test.mjs`), **15/15 passing on the PHP evaluator** (`php tests/logic-engine.test.php`), including nested AND/OR/NOT, all 15 operators exercised across the two suites, priority-based conflict resolution, and genuine circular-dependency detection.
- **Build**: `npm run build` compiles cleanly — two entries (`builder` and the new `frontend-conditional`), zero warnings, zero errors.
- **PHP**: every touched/new file passes `php -l`; the existing PHP-stub smoke-test harness (boots the real plugin, renders all 11 admin screens, renders the front-end shortcode with every field type including the new `time`/`consent` fields from the prior round, and now also a form with an active `conditional` field verifying `data-fc-field-id`/`data-fc-conditional` attributes) passes with zero FATAL/MISSING.
- **Performance** (§6.3 below).

### 6.3 Performance — 500 fields, 250 rules, 6 levels of nesting

Run via `node tests/logic-engine-perf.test.mjs` and `php tests/logic-engine-perf.test.php`. Two scenarios, since a naive random dependency graph over one shared field pool is near-certain to contain cycles (worth measuring — cycle detection is a real cost paid every evaluation — but it hides genuine condition-evaluation cost, since a cyclic rule never runs its trigger):

| Scenario | Engine | Cold | Warm median (20 runs) |
|---|---|---|---|
| A: worst-case random graph (near-certain cycles, 0 rules actually evaluated) | JS | 20.61ms | 10.92ms |
| A: same | PHP | 23.89ms | 14.71ms |
| B: realistic acyclic large form (all 250 rules genuinely evaluated, 64 leaf conditions each = 16,000 condition evaluations) | JS | 15.29ms | 6.82ms |
| B: same | PHP | 45.43ms | 41.23ms |

**Reading these honestly**: the JS numbers matter most for perceived responsiveness, since that path runs on every keystroke in a live form (front-end) or builder edit — 6-11ms is comfortably imperceptible. The PHP numbers matter for submission latency, where evaluation runs exactly **once** per form submission, not per keystroke — ~41ms for an extreme stress case (500 fields, 250 rules, 6-level nesting) is a small fraction of a typical request's total time and not a real-world concern; very few real forms will ever approach this scale. No pathological blow-up observed at either end — evaluation time scales roughly linearly with total condition count in both engines, not exponentially, which is the property that actually matters for "will this stay fast as forms grow."

### 6.4 A note on scope: what "Phase A complete" does NOT yet include

Per the approved brief, Phase A is field-level rules specifically. Explicitly NOT attempted here (Phase B's job): form-level workflow rules (`scope: 'form'`), multi-step page-skip actions, dynamic default values/labels/placeholders/help text, and the rule-ordering/conflict-resolution UI for cross-rule interactions at the whole-form level (today's `priority` field and declarative-by-default semantics exist in the engine, per §3.3, but there's no dedicated UI surface for reordering rules against each other yet — only within one rule's own condition tree).

### 6.5 Honest gap: browser verification

This environment could not reliably install/run `@wp-playground/cli` (the `npx` install hung past 80 seconds with no completion, likely a network restriction in this sandbox) — real-Chromium-via-Playwright verification against a live WordPress instance, the standard this project's own Milestones 1-5 were held to, was **not performed** for this round. What *was* verified (§6.2) is real and substantial — a working build, a passing shared-contract test suite on both engines, and a clean PHP boot/render smoke test — but it is not a substitute for the actual browser-based regression suite (`tests/regression.playwright.js`, `tests/milestone3-features.playwright.js`, `tests/milestone5-fields.playwright.js`) actually running against this change. **Recommendation**: run those three suites plus a new `tests/milestone6-logic.playwright.js` (exercising the visual Rule Builder — add a nested group, drag-reorder a condition, verify Live Preview updates, verify a saved rule actually shows/hides a field on a real front-end page load) in an environment where WordPress Playground is reachable, before treating Phase A as verified to the same standard as prior milestones.

---

## Part 7 — Schema unification: retiring `field.conditional` permanently

A follow-up round, triggered directly by the showcase-page audit (§8 below):
building real, varied content for the showcase surfaced that `field.
logicRule` — the new engine schema — was being written by the Builder UI
but **read by nothing on the submission or front-end paths**, which still
only understood the legacy `field.conditional` shape. That was a real
regression against the "one engine, multiple consumers" claim in Part 6:
two schemas existed in parallel, and only one of them actually worked
end-to-end. This section retires the legacy schema for good rather than
patching around it.

### 7.1 The migration layer

`includes/logic/class-rule-migrator.php` — a **one-time** data-layer
conversion, not a permanent second reader:

- `Rule_Migrator::migrate_field()` / `migrate_fields()`: converts a
  field's `conditional` shape into `logicRule` (reusing the exact
  translation logic the old `Legacy_Conditional_Compiler` — now deleted
  — used to run at *evaluation* time) and **unsets `conditional`
  unconditionally**, including when it was disabled (a disabled
  conditional migrates to a disabled `logicRule`, so a user's half-built
  rule isn't silently lost). Recurses into container children. Idempotent
  — a field with no `conditional` key, or one already migrated, is a
  true no-op.
- **Wired at the actual write boundary**, not scattered across callers:
  `Includes\Form::create()` and `Form::update()` now both run every
  field through `Rule_Migrator::migrate_fields()` before the JSON ever
  reaches the database — so a template, a JSON import, a future REST
  client, or hand-crafted API input can never persist the legacy shape
  again, regardless of which code path wrote it.
- `Rule_Migrator::migrate_all_forms()` (called once from `Install::
  maybe_upgrade()`, itself moved off the `is_admin()`-only gate in
  `chargeforms_boot()` — see the comment at that call site — since a
  front-end page can load a `[chargeforms]` shortcode before any admin
  visits wp-admin after an upgrade) batch-converts every form saved
  *before* the write-boundary guarantee existed. It's a genuinely
  one-time backfill, not an ongoing dual-schema reader: forms saved after
  this shipped are already correct by construction via `Form::update()`.

### 7.2 Every consumer re-audited and migrated to the single schema

Per the explicit brief ("frontend renderer, submission handler, REST
endpoints, preview, exports, entries, confirmations, notifications,
calculations, payments, integrations, future AI, anything else"):

| Consumer | Before | After |
|---|---|---|
| Builder UI (`FieldSettings.js`/`RuleBuilder.js`) | Wrote `logicRule`, but "Enable" toggle called a *compat compiler* to translate a legacy field on the fly | Toggle just creates an empty `Rule` directly — nothing to translate, since data reaching the Builder is already migrated |
| Submission handler | `Legacy_Conditional_Compiler::compile_all()` (a compile step, every submission) | `Evaluator::extract_field_rules()` — trivial extraction, `field.logicRule` used as-is |
| Front-end renderer (`Shortcode::conditional_attrs()`) | Read `field.conditional`, emitted a translated `{action,groups}` JSON in `data-fc-conditional` | Reads `field.logicRule` directly, emits it **verbatim** in `data-fc-rule` — no translation left anywhere in this path |
| Front-end JS (`frontend/conditional.js`) | Imported the compat compiler, rebuilt a `Rule` from the raw config on every `input`/`change` event | Parses `data-fc-rule` and evaluates directly — the compat compiler import is gone |
| REST endpoints | None exist yet for rules (Live Preview is client-only) | Nothing to migrate; flagged in the Phase A audit (§6, `docs/research/milestone-06-phase-a-production-audit.md` §5) that Phase C's planned simulation endpoint will need to be built against `Evaluator` from day one, not a copy |
| Exports (`Forms_List_Page::handle_export_single()`) | Dumps `Form::get()`'s `fields` verbatim | Unchanged code, but now genuinely correct — `Form::get()` returns already-migrated data, so an export made today can never contain `field.conditional` |
| Entries / Confirmations / Notifications / Calculations / Payments / Integrations / future AI | Never had their own conditional-logic implementation to begin with (out of Phase A scope) | No change needed — confirmed by search, not assumed; nothing here duplicates the engine |

`assets/src/builder/logic/compat/` (the JS compat compiler) and
`assets/src/builder/fields/conditional.js` (the legacy shape's own
`emptyConditionalGroup`/`normalizeConditional`/`CONDITIONAL_OPERATORS`
helpers, confirmed to have zero remaining importers before deletion) were
both deleted outright, not deprecated — per the explicit "no duplicated
logic remains" requirement. `includes/logic/class-legacy-conditional-
compiler.php` was deleted and its translation logic moved into
`Rule_Migrator`, its only remaining caller.

### 7.3 A second, more serious bug found by writing the regression proof

Building the "prove it" test suite this section required (§7.4) surfaced
a real bug in the **evaluator itself**, not just the migration: `base
FieldState()` (JS) / `base_field_state()` (PHP) unconditionally defaulted
every field to `visible: true`. A rule with only a `show` action (the
single most common case — "show field X if Y") could therefore never
actually hide anything: when the trigger didn't match, the action simply
never ran, and the field stayed at its always-visible default. This
affected every `show`-only rule in the engine, not just migrated legacy
ones — a new rule built entirely through the Rule Builder had the exact
same bug, it just hadn't been caught because no existing test exercised
the non-matching branch of a `show`-only rule's *default* state (only its
matching branch).

**Fixed** in both engines: `baseFieldState(fields, rules)` now takes the
active rule set and computes, per field, whether it's targeted *only* by
`show` actions (no `hide` action for the same field from any rule) — such
a field now starts `visible: false`, revealed only when its rule matches.
A field with a `hide` action (or both) still starts visible, matching how
"hide field X if Y" is meant to read. This mirrors the initial-inline-
style heuristic `Shortcode::conditional_attrs()` already used for the
front-end's no-flash-of-content behavior — the one place that reasoning
hadn't yet reached before this fix.

One existing shared test vector (`is_empty / is_not_empty operators`)
had encoded the *old, buggy* expectation and was corrected, not just
made to pass — its `f_c` field (targeted only by a non-matching `show`
rule) now correctly expects `visible: false`. This performance cost is
real and worth recording honestly: the added per-evaluation scan of every
rule's actions measurably increased PHP evaluation time at the 500-rule
stress scale (§7.5) — correctness was prioritized over that cost for this
round; optimizing the scan (e.g. precomputing it once per rule-set rather
than per evaluation) is follow-up work, not done here.

### 7.4 Proof — regression suite covering exactly what was asked

A dedicated script exercised every scenario requested, not just the unit-
level shared vectors: legacy-only forms, new-schema-only forms, mixed
forms (both shapes in the same field tree), migration correctness,
idempotency (migrating twice is a true no-op), disabled-rule preservation,
recursion into nested containers, front-end rendering (`data-fc-rule`
present, legacy `data-fc-conditional` absent, correct initial hidden
style), the exact extraction+evaluation path `SubmissionHandler::handle()`
calls, and a grep-based sweep confirming zero PHP files outside
`Rule_Migrator` read `$field['conditional']` anywhere. **22/22 passing**,
plus the shared vector suites back to **17/17 (JS)** and **15/15 (PHP)**
after the §7.3 fix and vector correction.

### 7.5 Performance impact of this round

Re-run at the same 500-field/250-rule/6-level-nesting scale as the Phase
A report (§6.3), realistic-acyclic scenario:

| Engine | Before (§6.3) | After this round |
|---|---|---|
| JS, warm median | 6.82ms | 21.01ms |
| PHP, warm median | 41.23ms | 102.92ms |

The regression is real and directly attributable to §7.3's fix (`base
FieldState` now scans every active rule's actions on every call, where it
previously did no such scan). Both numbers remain well within what's
reasonable for their respective real-world hot paths (JS: live typing in
a form; PHP: once per submission) even at this deliberately extreme
stress scale, but this is exactly the kind of correctness-vs-performance
tradeoff that should be tracked, not buried — precomputing the "which
fields start hidden" set once per rule-set (rather than re-deriving it on
every `evaluateRules()` call) is a straightforward, scoped optimization
for a future round, not attempted here to keep this round focused on the
single-source-of-truth requirement it was asked to satisfy.

### 7.6 What's confirmed, and what still isn't

**Confirmed by this round**: one schema (`field.logicRule`), one
evaluator (`Evaluator`/`evaluate.js`), one write-time migration path
(`Rule_Migrator`, invoked only from `Form::create`/`Form::update`), and
zero remaining runtime dual-schema branching in any consumer — verified
by direct code inspection (§7.2's table) and a passing functional
regression suite (§7.4), not just asserted.

**Still not confirmed** (same honest gap as §6.5, now compounded): none
of §7.4's proof ran in a real browser or against a real WordPress
database — `FakeWpdb` (the PHP-stub harness's mock) doesn't persist data,
so `Form::create()` → `Form::get()` round-trips, and therefore the exact
DB-write path `Rule_Migrator` depends on, were verified at the unit level
(direct calls to `Rule_Migrator`/`Evaluator`/`Shortcode` with hand-built
arrays) but not through an actual database write/read cycle. This is a
real, not cosmetic, verification gap for a change whose entire point is
"data written to the database is now shaped correctly" — real-browser-
plus-real-database verification remains the single most important
outstanding item before Milestone 6 Phase A can be called complete to
the standard prior milestones were held to.
