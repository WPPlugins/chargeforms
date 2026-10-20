# Fluent Forms Gap Roadmap

Derived from `fluent-forms-comparison.md`'s Missing/Partial items, ordered
by a mix of user-visible value and how much existing infrastructure each
one can reuse (lower-effort items that build on something already shipped
are prioritized over equally-valuable items that need new infrastructure
from scratch).

**Nothing here is implemented. This document only prioritizes.**

---

## Tier 1 — highest value, reuses existing infrastructure

1. **Multiple, conditionally-routed notifications** (4.1, 4.4). The
   biggest single gap in Notifications. `includes/class-notifications.php`'s
   delivery/logging/retry pipeline already exists and doesn't need to
   change — this is about the *authoring* side (multiple notification
   blocks per form) and extending the conditional-logic engine's
   application surface (6.3) to gate them. Doing both together is more
   efficient than two separate passes.
2. **Conditional confirmations** (5.2). Same conditional-logic
   application-surface extension as above — once the engine can gate a
   notification, gating a confirmation is the same mechanism, different
   target.
3. **Entries import/export parity** (8.4, 8.5): add XLSX export, named
   field mapping + replace-existing mode for CSV import. Extends
   `Entry_Exporter`/`Entry_Importer`, both already extracted into their
   own testable classes — no architectural change needed.
4. **Coupon real discount logic** (9.4). The Discount commerce field's
   math already exists in `includes/class-commerce-calculator.php` —
   applying it to Coupon is largely wiring, not new logic.

## Tier 2 — real value, needs new but bounded infrastructure

5. **Global Style Template** (11.1). Confirm current status post-redesign
   (was a disabled dropdown pre-rename) — either finish it or explicitly
   re-scope it.
6. **Durable Edit History** (1.4) — a persistent, timestamped restore log
   distinct from in-session undo/redo. Needs its own storage (new table
   or post-meta-style persistence), more work than Tier 1 items but
   self-contained.
7. **Second payment gateway for Subscriptions** (9.2) — extend the
   existing `Subscription_Gateway_Interface` (already abstracted for
   exactly this) to PayPal, which already has its own gateway class.
8. **PayPal recurring billing** and **inventory tracking** (9.5) — same
   reasoning, extends existing payment infrastructure rather than
   building a new system.

## Tier 3 — larger, multi-week efforts

9. **CRM/email-marketing integration breadth** (7.7, 7.8) — Salesforce,
   Pipedrive, Zoho, ActiveCampaign, ConvertKit, Brevo, etc. Each is
   roughly the same shape of work as the 4 integrations already built
   (Mailchimp/Slack/HubSpot/Google Sheets each got a `*_Client` +
   `*_Integration` pair) — real but repetitive, one PR-sized effort per
   integration rather than one big undertaking.
10. **Template library growth** (10.1) — 30+ to something closer to
    Fluent's 200+ is a content-authoring effort, not an engineering one.
11. **Smart Codes / dynamic default values** (3.5) — a real new
    token/expression system, more architecturally involved than it looks.
12. **Additional field types**: Chained Select, Checkable Grid, Dynamic
    Field, Quiz Score (+ its own module), Action Hook, Post Update, Tags.
    Each is bounded but there are 7 of them.

## Explicitly not prioritized (deliberate, not overlooked)

- **Repeater-row-scoped conditional logic** (6.5) — real architectural
  blocker (flat field-id namespace), needs a design pass before any
  implementation estimate is meaningful, not a roadmap-slottable task.
- **Real screen-reader / real mobile device verification** (13.4, 14.4)
  — blocked on environment access this project doesn't currently have,
  not on engineering effort.
- **AI-assisted form generation** (1.5) — a genuinely new capability
  (LLM integration), different category of work from the gaps above,
  worth its own separate scoping conversation rather than a roadmap line
  item.
