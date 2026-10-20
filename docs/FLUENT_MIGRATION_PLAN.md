# Fluent Migration Plan

Companion to `docs/FLUENT_BUILDER_COMPONENT_MAP.md` — that doc is the
evidence, this doc is the decision.

## The actual question: does the Builder need a full Vue rewrite?

**No.** Evidence, not assertion:

1. **What was actually inspected.** Fluent's `FormEditor.vue` and
   `components/includes/editor-inserter.vue` were read in full (cloned
   locally, not summarized from search results). Every real difference
   found — popover positioning/flip behavior, search-relevance matching —
   was a **behavior**, expressible independently of Vue vs. React. Nothing
   inspected so far depended on a Vue-specific capability (reactivity
   quirks, `v-model`, template directives) that React's own primitives
   (`useState`, controlled inputs, conditional rendering) can't express.

2. **ChargeForms' Builder already made and documented this exact call.**
   `assets/src/builder/ARCHITECTURE.md`'s "Decision log" section states,
   from a prior session, independently of this task: *"Builder stays on
   React + `@dnd-kit`, not migrated to the Vue 3 + Element Plus track the
   rest of the admin is moving to. Confirmed explicitly — dnd-kit's
   interaction model fits a drag canvas better than Vue's less mature drag
   ecosystem, and last session's rewrite onto dnd-kit is a real, working
   foundation, not something to discard."* That's a reasoned, specific,
   falsifiable claim (not "Vue is scary") already sitting in the repo
   before this task started. Discarding a working `@dnd-kit`-based
   drag/reorder/nesting system (with recursive multi-container drop
   resolution, already Playwright-verified across two milestones — see the
   Milestone 2/3 verification lists) to replace it with Vue's ecosystem
   would be a real regression risk for zero fidelity gain, since drag
   interaction *feel*, not framework identity, is what a user actually
   perceives.

3. **What would a Vue rewrite actually buy?** Fidelity to Fluent means:
   same DOM structure and CSS values (framework-independent), same
   positioning/flip/focus behavior (framework-independent, as demonstrated
   by this pass's actual port of the inserter-popover flip logic into
   React), same interaction sequencing (click → state → re-render — every
   framework does this). The one thing genuinely framework-coupled is
   *how* state changes trigger DOM updates, and ChargeForms' reducer +
   Context already does that correctly and is already more sophisticated
   than what a first read of Fluent's `data()` + global event bus
   (`FluentFormEditorEvents.$on(...)`) suggests — Fluent's approach is
   *older*, not more capable; a global Vue event bus for cross-component
   signaling is a pattern most Vue codebases have moved away from in
   favor of Vuex/Pinia, which is closer to what ChargeForms' Context
   already does.

If a later, deeper pass into the settings-panel/field-options area (item 2
in the component map's remaining work) finds something that genuinely
can't be expressed without Vue-specific machinery, that would change this
verdict for *that specific area* — but nothing found so far, across real
inspection of the Builder shell and its highest-traffic interaction (field
insertion), supports a full-Builder rewrite.

## Classification, per the task's own A–E scale

| Area | Classification | Why |
|---|---|---|
| Builder shell (4-zone layout, tabbed side panel) | **E — Keep ChargeForms** | Documented, considered divergence (`ARCHITECTURE.md` §7) responding to a real bug Fluent's simpler layout doesn't share the same constraint against. |
| Field-insertion trigger (`+` on drop lines) | **A — Direct port (of the pattern)** | Already matched before this pass; confirmed against Fluent's actual source, not just screenshots. |
| Field-insertion popover positioning | **A — Direct port (of the pattern)** | **Done this pass.** Fluent's flip-when-clipped behavior ported into React using this codebase's own existing `FloatingToolbar.js` positioning pattern — no new library, no rewrite. |
| Recent-fields logic | **E — Keep ChargeForms** | Cross-form persistence via `localStorage` avoids a cold-start problem Fluent's per-canvas-scan has; documented as intentional in the component map. |
| Search relevance (keyword tags) | **B — Component adaptation** | The *pattern* (a keyword dictionary per field, not just label substring match) is portable; the actual dictionary content must be authored for ChargeForms' own field set, not copied from Fluent's. Not yet implemented — tracked. |
| Canvas data model (tree vs. flat-list-with-embedded-columns) | **E — Keep ChargeForms** | `core/tree.js`'s "no stored `parentId`" rule is a stronger design than what Fluent's `columns`-embedded-in-dropzone-items approach appears to require; confirmed only at the shell level so far, not by reading Fluent's full `vddl`/nesting internals. |
| Field settings panel structure | **Not yet classified** | Fluent's `FieldOptionsSettings.vue` not yet read. Flagged as the next real inspection target, not guessed at. |
| Payment/commerce field UI | **E — Keep ChargeForms (functionally), adapt presentation** | Per project's own prior findings, ChargeForms' payment/subscription architecture is already ahead of Fluent's; task's own §9 applies directly. |
| Everything else (Entries, Payments, Reports, Integrations, Settings, Templates) | **Not yet classified** | Out of scope for this pass — the task's own priority order puts the Builder first; these get the same source-inspection treatment in a later pass. |

## What "smallest possible migration" looks like, concretely

Nothing this pass required new dependencies, new build tooling, or a
parallel Vue mount alongside the React one. The single implemented change
(`QuickAddMenu.js` positioning) touched 3 files (`QuickAddMenu.js`,
`InsertPoint.js`, `ContainerBody.js`) plus one CSS block, using patterns
(`getBoundingClientRect()`-based flip positioning, portal-to-`document.body`)
that were already established elsewhere in this exact codebase
(`FloatingToolbar.js`) before this task began. That's the shape every future
fidelity fix in this Builder should take unless a specific, evidenced case
proves otherwise — which is exactly the discipline `ARCHITECTURE.md`'s own
milestone process already enforces (regression baseline before changes,
Playwright verification after).

## Explicit remaining work

Same list as the component map's — not duplicated here. See
`docs/FLUENT_BUILDER_COMPONENT_MAP.md`'s "Explicit remaining work" section.
The field-settings-panel inspection (item 2 there) is the recommended next
session's starting point, since it's both the highest-priority unread area
per the task's own instructions and the one most likely to surface a real
classification-C or -D case if one exists anywhere in the Builder.
