# UX Gap Analysis vs. Fluent Forms

A screen-by-screen usability comparison against Fluent Forms (an open-source
competitor, used strictly as a UX/IX benchmark — no code, markup, or assets
were copied; see `DESIGN_GUIDELINES.md`, now superseded — Fluent Forms'
public UI is the current visual reference standard, and cosmetic parity is
in scope). Findings include usability problems — a control that goes
nowhere, feedback that's missing after an action, friction a user would
visibly notice — as well as cosmetic differences in color, spacing, and
type versus the reference screenshots in `docs/reference/fluent-forms/`.

## Fixed (this pass)

1. **Dead bulk-selection checkboxes on Entries and Payments.** Both screens
   rendered a "select all" + per-row checkboxes with no bulk action behind
   them. Added a bulk-action bar (`Entries_Page::handle_bulk_delete()`,
   `Payments_Page::handle_bulk_delete()`) that appears once a row is
   checked and deletes the selected entries/transactions.
2. **Vue Forms List dropped Preview/Settings/Export row actions and
   shortcode-copy** that the legacy PHP fallback table still has. Restored
   via a row dropdown menu (`assets/src/vue-admin/forms-list/App.vue`),
   fed nonce-protected URLs from `RestApi::query_forms()`, plus a
   click-to-copy shortcode button and a real empty-state with a
   "Clear filters" action.
3. **Payments page's Status/Type filters were permanently-disabled
   `<select>`s** styled identically to the working filters next to them —
   read as broken, not "not applicable yet." Replaced with a static
   label/value pair and an explanatory `title` attribute.
4. **Builder autosave reads as a full autosave guarantee but is
   `localStorage`-only** (no server persistence — see
   `core/autosave/useAutosave.js`). Added an honest "Autosaved to this
   browser" hint next to the Save button rather than reworking the
   mechanism itself.
5. **Save button gave no lasting "unsaved changes" signal** — identical
   whether 0 or 50 edits were pending. Added a dirty-state dot driven by
   comparing the store's edit-checkpoint counter (`currentSnapshotIndex`)
   against the value recorded at the last successful save.

## Deferred — backlog, not fixed here

These are real findings but are architectural (multi-screen rewrites, new
shared components) rather than contained UI fixes, so they weren't built
in this pass:

- **No toast/notification system anywhere in the builder.** Invalid or
  blocked actions currently give no feedback at all (already flagged in
  `DESIGN_SYSTEM.md` Slice 13). Needs one canonical toast primitive before
  any future validation has somewhere to surface itself.
- **No tooltip system anywhere** (builder or admin screens) — several
  existing icon-only controls (Payments "Source" column, Entries advanced
  filter operator picker) would benefit from one, but there's no in-house
  component to reach for yet.
- **Full-page-reload filtering** across Entries, Reports, Payments, and
  Settings — every filter tweak or save is a classic `<form>` round trip
  (scroll position and any open panel state reset each time), versus
  Fluent's in-place AJAX updates. The Reports page already has an unused
  `#chargeforms-ajax-region` wrapper that could be the starting point for
  this, extended to the other three screens.
- **No skeleton-loading states** — the only loading indicator anywhere is
  the builder's single full-page spinner. Lower priority than the AJAX
  item above since it mostly compounds that gap rather than being
  independent of it.
- **Starting a new form is a full page navigation**, losing the Forms
  list's filter/scroll state, instead of an in-context modal (Fluent's
  `CreateNewFormModal.vue` equivalent). Could reuse the builder's existing
  canonical `.fc-modal` component, extended plugin-wide.

## Screens checked with no meaningful gap

- **Conditional Logic UI** — ChargeForms's Rule Builder is ahead of Fluent's
  free-tier equivalent (plain-English rule summaries, inline validation,
  live preview, drag-reorderable groups vs. Fluent's plain `<select>` rows).
- **Entry-edit / single-entry view** — ChargeForms's edit-in-place and
  Prev/Next navigation are free; Fluent pro-gates the equivalent.
- **Templates gallery, Global Settings/Integrations/Tools** — already
  screenshot-verified against Fluent in `DESIGN_SYSTEM.md` Slices 10/12;
  no new interaction-level gap surfaced here beyond the full-reload item
  above.
