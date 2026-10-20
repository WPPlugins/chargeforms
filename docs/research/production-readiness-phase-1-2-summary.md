# Production Readiness — Phase 1 & Phase 2 Summary

Source audit: `docs/research/production-readiness-audit.md`. Source plan:
`docs/research/production-readiness-roadmap.md`. This document is the
single reference point for what was actually done across both phases —
the CHANGELOG.md entries for each shipped version are the authoritative
"what changed, why" record; this doc exists to answer "where do things
stand overall" without reading every version's entry individually.

Versions covered: v0.29.0 through the version shipping this document.

## How to read this

Every issue below is marked one of:

- **Closed** — a real, tested fix or a verified-already-correct finding.
- **Closed, bounded** — a real, tested fix for the concrete gap the audit
  named, but NOT the full, larger system the audit's own "Suggested
  implementation" envisioned. The remaining larger vision is noted.
- **Not attempted** — genuinely out of scope for this pass; reason given.

## Phase 1 — Critical Blockers (8 issues)

| # | Issue | Status |
|---|---|---|
| 1 | REST form save unbounded/unvalidated | Closed — `Form_Validator`, save-time limits, caller `WP_Error` handling |
| 2 | Conditional logic no depth/rule/execution guard | Closed — runtime evaluator guards (JS + PHP) |
| 3 | Regex ReDoS in conditional logic | Closed — pattern heuristic + PCRE backtrack-limit guard |
| 4 | Stripe uses legacy fields, not commerce fields | Closed — `calculate_commerce_summary()` rewrite |
| 5 | Builder draft silently overwrites server state | Closed — explicit Restore/Discard prompt |
| 6 | Builder save has no error recovery UI | Closed — error banner + try/catch |
| 7 | Accessibility not at v1.0 bar | Closed, bounded — see below |
| 8 | Testing coverage not production-adequate | Closed, bounded — see below |

**Issue 7 (Accessibility), what was actually fixed**: public Tabs field
(full WAI-ARIA tablist/tab/tabpanel semantics + keyboard nav), a real
keyboard alternative to drag-and-drop for both canvas field reordering
(Alt+Arrow) and Rule Builder condition/group reordering (Move up/down
buttons — this is also roadmap issue #22, addressed here), accessible
names on icon-only buttons and unlabeled inputs across the Field
Palette, Settings Panel, canvas toolbar, and Rule Builder, and an
Escape-to-close + accessible name fix on the Rename Form dialog.
**Not done**: a full screen-reader pass, contrast audit, reduced-motion
support, and keyboard coverage for every remaining builder interaction
not explicitly listed above.

**Issue 8 (Testing), what was actually fixed**: `tests/form-create-
validation.test.php`, `tests/submission-handler.test.php`, `tests/rest-
api-form-save.test.php`, `tests/rule-migrator.test.php`, `tests/
builder-keyboard-reorder.test.mjs`, plus later `tests/field-validator.
test.php` and `tests/notifications.test.php` — around 140 new
assertions across the session. **Not done**: payments, uploads,
migrations-at-scale, autosave/history, and any browser-level
(Playwright/Playground) coverage — WordPress Playground has been
confirmed unavailable in this sandbox across multiple sessions.

## Phase 2 — High Priority (13 issues)

| # | Issue | Status |
|---|---|---|
| 9 | Public tracking endpoint write amplification | Closed — verified existing per-IP+form+day dedup actually works (new test), no code change needed |
| 10 | Payment intent endpoint abuse controls | Closed — plus a real bug found: the endpoint's submitted values were stale relative to the Phase 1 commerce rewrite (see below) |
| 11 | Field registry can advertise unsupported types | Closed, bounded — static consistency test, not the full compatibility-manifest system |
| 12 | Repeater row semantics incomplete | Closed, bounded — server-side min/max rows + required-per-row; row-scoped conditional logic still open |
| 13 | Upload allowlist/privacy hardening | Closed, bounded — SVG/HTML denylisted, default extension allowlist; private storage/signed URLs still open |
| 14 | HTML/Rich Text builder preview uses raw HTML | Closed — DOMPurify sanitization in the wp-admin preview |
| 19 | Multi-step validation browser-only | Closed — audited both sides, found already correct, no fix needed |
| 20 | Notifications too basic for reliability | Closed, bounded — see below |
| 22 | Drag & drop lacks keyboard alternative | Closed — addressed as part of Phase 1 issue #7's accessibility work |
| 29 | Formula field visible but not evaluated | Closed — locked in palette, no longer renders raw expression on the front end |
| 30 | Math field not server-authoritative | Closed — recomputed server-side from real operand values |
| 32 | Settings/field validation not unified | Closed, bounded — see below |
| 38 | REST routes lack args schemas | Closed — schemas added to previously-unvalidated routes |

**The real bug found under issue #10**: `stripe-payment.js` only ever
collected `custom_amount` field values when building the payment-intent
request — a leftover from before quantity/shipping/tax/discount fields
existed. Every form combining a Payment Method field with those newer
commerce fields was charging the wrong amount via Stripe, silently.
Fixed the collector (`collectSubmittedValues()`), and closed the deeper
gap that let it go unnoticed: nothing previously re-verified the Stripe
PaymentIntent's charged amount against the visitor's actual final
submission. `SubmissionHandler::verify_payment()` now recomputes the
expected total from the real submitted values and rejects the entry if
it doesn't match, in cents.

**Issue 20 (Notifications), what was actually built**: a real delivery
log (`chargeforms_notification_log` table, `Notification_Log` class) and
an automatic retry layer (`Notifications` class) — every owner-
notification send is logged, a failure schedules a WP-Cron retry (up to
3 total attempts, 5 minutes apart) before being marked permanently
failed, and Tools > Notifications shows the full delivery history with
per-attempt status. A "Send Test Email" button on the per-form Settings
page sends a real notification immediately (through the same log+retry
path) with placeholder values. **Not done**: per-notification HTML
templates with merge-tag escaping beyond what already existed, per-form
conditional routing rules, and SMTP-configuration guidance in the admin
UI — this is a real reliability layer, not the full notification
platform the audit's "Suggested implementation" describes.

**Issue 32 (Unified Validation), what was actually built**: `field.
validation` (minLength, regex, numeric min/max, a custom override
message) — settings a form author could already configure in the
builder, but that were enforced NOWHERE (FieldSettings.js's own doc
comment admitted this) — are now enforced identically on both sides:
`Field_Validator` (PHP) is the one authoritative place these four rules
are checked server-side, and `class-shortcode.php` mirrors the same
rules as native HTML5 constraint attributes (`minlength`, `pattern`,
`min`, `max`) so the browser enforces the same thing before a visitor
even submits. The regex rule gets the same save-time ReDoS guard as
conditional-logic regex conditions. **Not done**: the full "Milestone 7
Validation Engine" the codebase's own comments name as a separate future
effort — per-field-type JS `validate()` hooks, builder live-preview of
violations, and validation for repeaters/files beyond what Phase 2 issue
#12 already covers.

## What remains after Phase 1 + Phase 2

**Phase 3 — Performance and Scalability (10 issues)**: history snapshot
limits, full-document save payload size/conflict detection, migration
batch scans, entries export/import scaling, canvas/tree traversal cost,
the already-known conditional-logic initial-scan performance regression,
timezone (GMT vs. site time) consistency, public JS build consolidation,
notification/webhook observability beyond what issue #20 added, API log
pruning cost. **Untouched.**

**Phase 4 — Nice-to-Have (10 issues)**: builder mobile UX, Vue forms-list
parity gaps, entry counts in the Vue screen, admin PHP class
decomposition (`Entries_Page` mixing concerns), stronger import file
validation, signature UX/storage hardening, README/FEATURE_STATUS drift,
PHPCS automation, build-artifact/release hygiene, admin copy
consistency. **Untouched.**

## Test suites added this round (Phase 1 + Phase 2 combined)

`tests/form-create-validation.test.php`, `tests/submission-handler.
test.php` (grew from a smaller initial version), `tests/rest-api-form-
save.test.php`, `tests/rule-migrator.test.php`, `tests/form-start-dedup.
test.php`, `tests/builder-keyboard-reorder.test.mjs`, `tests/field-
registry-render-coverage.test.mjs`, `tests/field-validator.test.php`,
`tests/notifications.test.php` — alongside the pre-existing `tests/
logic-engine.test.php`/`.mjs`, `tests/form-validator.test.php`, and
`tests/commerce-calculator.test.php`. All run clean as of this
document's version; run them all before trusting this doc's claims —
this is a snapshot, not a live status page.
