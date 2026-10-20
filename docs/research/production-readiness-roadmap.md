# Production Readiness Implementation Roadmap

Source: `docs/research/production-readiness-audit.md`.

This roadmap prioritizes every audit issue into four implementation phases. It is intentionally planning-only: no implementation work should start until the team agrees on scope and ordering.

Release blocking means blocking ChargeForms v1.0. Phase 1 items additionally block any new feature milestone.

---

## Phase 1 - Critical Blockers

Must be fixed before Milestone 7, Formula Engine, Integrations, AI, or any other new product milestone. These items can cause data loss, exploitable behavior, fatal runtime failure, payment correctness problems, or unverified production behavior.

| Audit issue | Why this phase | Estimated time | Regression risk | Files affected | Dependencies | Blocks release |
|---|---|---:|---|---|---|---|
| 1. REST Form Save Accepts Unbounded, Weakly Validated Form JSON | Persistent form JSON is the root trust boundary for builder, frontend, submissions, migrations, imports, and future extensions. Without schema validation, every later system can be broken by malformed saved config. | 5-8 days | High | `includes/class-rest-api.php`, `includes/class-form.php`, `includes/logic/class-rule-migrator.php`, `assets/src/builder/fields/shared/fieldModule.js`, `assets/src/builder/logic/schema.js` | Establish field/rule/settings schema limits before tightening REST responses. | Yes |
| 2. Conditional Logic Has No Depth, Rule Count, or Execution Guard | Unbounded recursion can turn one saved rule into public frontend/submission failure. It must be fixed before more workflow logic is layered on top. | 3-5 days | Medium | `includes/logic/class-evaluator.php`, `assets/src/builder/logic/engine/evaluate.js`, `assets/src/builder/logic/ui/validation.js`, `includes/class-form.php` | Depends on or should be implemented alongside issue 1 so limits are enforced at save time. | Yes |
| 3. Regex Operator Creates a ReDoS Surface | The operator runs author patterns against visitor input on public paths. This is a live denial-of-service surface independent of admin UX. | 2-4 days | Medium | `includes/logic/class-builtin-operators.php`, `assets/src/builder/logic/operators/builtins.js`, `assets/src/builder/logic/ui/ConditionRow.js` | Depends on issue 1 for save-time regex limits/warnings; can ship a defensive evaluator guard first. | Yes |
| 4. Stripe Payment Amount Uses Legacy Field Types, Not New Commerce Fields | Payment correctness is non-negotiable. The amount charged must match the visible server-authoritative commerce model before payment forms can be trusted. | 7-12 days | High | `includes/class-stripe-gateway.php`, `includes/class-rest-api.php`, `public/class-submission-handler.php`, `public/class-shortcode.php`, `assets/js/frontend.js`, `assets/js/stripe-payment.js`, `assets/src/builder/fields/types/*` | Needs a canonical commerce field model and fixtures; issue 30 should be included if math affects totals. | Yes |
| 5. Builder Local Draft Silently Overwrites Server State | Current autosave recovery can silently replace newer server state and create data loss. This blocks safe editing before more builder features are added. | 2-4 days | Medium | `assets/src/builder/app/App.js`, `assets/src/builder/core/autosave/useAutosave.js`, `assets/src/builder/core/autosave/draftStorage.js` | None; pair with issue 6 for save/load UX coherence. | Yes |
| 6. Builder Save Has No Error Recovery UI | Failed saves can leave the editor ambiguous or stuck. This is a direct data-loss and trust problem in the primary product workflow. | 2-4 days | Low-Medium | `assets/src/builder/app/App.js`, `includes/class-rest-api.php`, `includes/class-form.php` | Benefits from issue 1 because validation errors need structured display. | Yes |
| 7. Accessibility Has Not Reached a v1.0 Bar | Accessibility is a release-quality requirement for both public forms and the builder, and it affects core interaction models such as DnD, tabs, validation, and modals. | 8-15 days for audit/fixes pass | Medium | `assets/src/builder/features/canvas/*`, `assets/src/builder/logic/ui/*`, `assets/src/builder/app/App.js`, `assets/js/frontend.js`, `public/class-shortcode.php`, `assets/src/vue-admin/forms-list/App.vue`, CSS files | Most effective after issues 5 and 6 stabilize save flows; issue 22 may be split out as implementation follow-up. | Yes |
| 8. Testing Coverage Is Not Production Adequate | The product has too many cross-runtime contracts to proceed without release-grade automated verification, especially after fixing blockers. | 7-14 days initial suite | Low | `tests/*`, `package.json`, `playground-blueprint.json`, `includes/*`, `public/*`, `assets/src/builder/*` | Requires agreement on CI/Playground strategy; should include fixtures from issues 1-7. | Yes |

### Phase 1 Exit Criteria

- Form save rejects invalid field/settings/rule payloads with structured errors.
- Conditional logic cannot exceed defined limits or trigger unsafe regex execution.
- Stripe/payment totals are server-authoritative and match rendered totals.
- Builder save/load/draft recovery cannot silently lose data.
- Accessibility audit has identified and fixed release-blocking barriers.
- Core Playground/Playwright/PHP/JS regression suite covers the fixed paths.

---

## Phase 2 - High Priority Improvements

These issues should follow Phase 1 immediately. They do not all block starting the next milestone, but most block a credible v1.0 release because they affect public endpoint abuse, field/runtime correctness, uploads, validation, authoring parity, or notification reliability.

| Audit issue | Why this phase | Estimated time | Regression risk | Files affected | Dependencies | Blocks release |
|---|---|---:|---|---|---|---|
| 9. Public REST Tracking Endpoint Can Be Abused for DB Write Amplification | Public write endpoint abuse can distort reports and create unnecessary database load. It should be hardened before marketing/public release. | 1-2 days | Low | `includes/class-rest-api.php`, `includes/class-form-start.php`, `public/class-shortcode.php` | None; rate-limit approach should align with public payment endpoint controls. | Yes |
| 10. Public Payment Intent Endpoint Needs Stronger Abuse Controls | Public Stripe intent creation can be abused and should be bound to rendered form/session/cart state after Phase 1 commerce work. | 2-4 days | Medium | `includes/class-rest-api.php`, `public/class-shortcode.php`, `assets/js/stripe-payment.js`, `includes/class-stripe-gateway.php` | Depends on issue 4 for cart hash/server amount model. | Yes |
| 11. Field Registry Can Advertise Unsupported Runtime Types | Prevents future broken field launches and aligns builder extensibility with PHP render/submit reality. | 4-7 days | Medium | `assets/src/builder/fields/registry.js`, `assets/src/builder/fields/shared/fieldModule.js`, `public/class-shortcode.php`, `public/class-submission-handler.php`, `admin/class-entries-page.php` | Depends on issue 1 schema inventory; should reference issue 32 validation contract. | Yes |
| 12. Repeater Row Semantics Are Incomplete | Repeaters are high-value and easy to misuse if validation/logic semantics are incomplete. Row behavior should be made honest before v1.0. | 6-10 days | High | `public/class-shortcode.php`, `public/class-submission-handler.php`, `assets/js/frontend.js`, `assets/src/builder/core/tree.js`, `assets/src/builder/logic/*` | Depends on issues 1, 2, and 32; row-scoped logic may require schema extension. | Yes |
| 13. Upload Allowlist and Privacy Model Need Hardening | Uploads are a major public attack/privacy surface and should be production-hardened before release. | 4-7 days | Medium | `public/class-submission-handler.php`, `public/class-shortcode.php`, `includes/class-entry.php`, `admin/class-entries-page.php` | Depends on product decision for public vs private file storage. | Yes |
| 14. HTML/Rich Text Builder Preview Uses Raw HTML | Admin-side stored HTML needs explicit sanitization before lower-privileged form managers/imports are supported. | 3-5 days | Medium | `assets/src/builder/features/canvas/FieldPreview.js`, `assets/src/builder/fields/types/rich_text/index.js`, `public/class-shortcode.php`, `includes/class-form.php` | Depends on issue 1 if sanitization happens at save boundary. | Yes |
| 19. Frontend Multi-Step Validation Is Browser-Only Between Steps | Validation UX and server behavior must match for public forms using steps, conditions, tabs, and repeaters. | 3-6 days | Medium | `assets/js/frontend.js`, `assets/src/frontend/conditional.js`, `public/class-submission-handler.php`, `public/class-shortcode.php` | Depends on issues 2, 12, and 32. | Yes |
| 20. Notifications Are Too Basic for Production Reliability | Notifications are core form functionality; admins need reliable delivery visibility even before advanced integrations. | 5-9 days | Medium | `public/class-submission-handler.php`, `includes/class-email-summaries.php`, `includes/class-activity-log.php`, `admin/class-form-settings-page.php`, `admin/class-settings-page.php` | Depends on product decision: simple retry queue vs full outgoing-event model. | Yes |
| 22. Drag & Drop Lacks Full Keyboard Alternative | This is the concrete implementation half of accessibility for authoring, and it unlocks non-pointer builder workflows. | 3-6 days | Low-Medium | `assets/src/builder/core/keyboard/*`, `assets/src/builder/features/canvas/FloatingToolbar.js`, `assets/src/builder/core/dnd/useCanvasDnd.js` | Depends on Phase 1 accessibility findings. | Yes |
| 29. Formula Field Is Visible but Explicitly Not Evaluated | User-facing field availability must not imply functionality that does not exist. This should be hidden/locked before broader testing. | 0.5-1 day | Low | `assets/src/builder/fields/types/formula/index.js`, `assets/src/builder/fields/builtins.js`, `public/class-shortcode.php` | None; temporary locking can be done before formula engine exists. | Yes |
| 30. Math Field Is Not Server-Authoritative | Computed values can be tampered with and should be recomputed server-side before relying on entries/notifications/payments. | 2-4 days | Medium | `assets/src/builder/fields/types/math_field/index.js`, `assets/js/frontend.js`, `public/class-submission-handler.php` | Depends on issue 4 if math participates in commerce totals; depends on issue 32 for validation behavior. | Yes |
| 32. Settings and Field Validation Are Not Unified | Field settings must correspond to real server enforcement. This is a core product trust issue. | 7-12 days | High | `public/class-submission-handler.php`, `assets/src/builder/fields/shared/fieldModule.js`, `assets/src/builder/features/settings-panel/FieldSettings.js`, `includes/class-settings.php` | Depends on issue 1 schemas and should coordinate with issue 12 repeater validation. | Yes |
| 38. REST Routes Lack `args` Schemas for Admin Endpoints | REST schemas make validation and client errors consistent after Phase 1 hardening. | 2-4 days | Low-Medium | `includes/class-rest-api.php` | Depends on issue 1 for form payload schema and issue 6 for frontend error display. | Yes |

### Phase 2 Exit Criteria

- Public REST endpoints have abuse controls and typed validation.
- Builder palette cannot expose fields without verified runtime support.
- Repeaters, math, formula visibility, and multi-step validation are honest and server-aligned.
- Uploads, HTML content, and notifications are hardened to v1.0 expectations.
- Keyboard authoring covers the critical non-pointer builder workflows.

---

## Phase 3 - Performance and Scalability

These issues address large-form, high-submission, and high-admin-activity usage. They should come after correctness/security blockers because optimization before stable contracts would cause rework.

| Audit issue | Why this phase | Estimated time | Regression risk | Files affected | Dependencies | Blocks release |
|---|---|---:|---|---|---|---|
| 15. History Stores Unlimited Full-Form Snapshots | Large editing sessions can consume unbounded memory. Optimize after save/draft correctness is fixed. | 2-4 days | Medium | `assets/src/builder/core/store/BuilderProvider.js`, `assets/src/builder/features/history/HistoryPanel.js` | Depends on issues 5 and 6 so history behavior aligns with recovered/saved states. | Yes |
| 16. Builder Save Payload Rewrites Entire Form | Full-document saves increase overwrite risk and payload size. Conflict prevention belongs after save error handling and schema validation. | 4-7 days | Medium | `assets/src/builder/app/App.js`, `includes/class-rest-api.php`, `includes/class-form.php` | Depends on issues 1 and 6; may share revision hash with autosave recovery. | Yes |
| 17. Migration Runs Global Form Scan on Version Change | Synchronous all-form scans can time out on large installs. Batched upgrades matter once schema validators and migrations stabilize. | 3-6 days | Medium | `includes/class-install.php`, `includes/logic/class-rule-migrator.php`, `includes/class-form.php`, `admin/class-tools-page.php` | Depends on issue 1 because migrations should validate output shape. | Yes |
| 18. Entries Export/Import Does Not Scale for Large Datasets | Large sites need streaming/background data operations to avoid request timeouts and memory pressure. | 4-8 days | Medium | `admin/class-entries-page.php`, `includes/class-entry.php`, `includes/class-rest-api.php` | Depends on issue 32 for validation of imported values; can be parallel to reports work. | Yes |
| 23. Canvas and Tree Operations Repeatedly Traverse Full Field Trees | The builder is architecturally clean but O(n) operations can become sluggish on large forms. Optimize after correctness and accessibility behavior are stable. | 4-7 days | Medium | `assets/src/builder/core/tree.js`, `assets/src/builder/core/store/BuilderProvider.js`, `assets/src/builder/features/canvas/*`, `assets/src/builder/features/settings-panel/FieldSettings.js` | Depends on issue 15 if history/timeline rendering changes selector shape. | No, unless large-form QA fails |
| 24. Conditional Logic Initial State Scan Regressed Performance | Known avoidable evaluator overhead should be optimized after safety limits are in place. | 2-4 days | Medium | `assets/src/builder/logic/engine/evaluate.js`, `includes/logic/class-evaluator.php`, `assets/src/builder/logic/extractRules.js` | Depends on issue 2; must preserve show-only default correctness. | No, unless performance budget fails |
| 27. Date Handling Mixes GMT and Site Time | Timezone consistency affects reports/entries/payments at scale and around boundaries. It is important but should follow core data safety work. | 2-5 days | Medium | `includes/class-entry.php`, `includes/class-form.php`, `admin/class-entries-page.php`, `admin/class-reports-page.php`, `admin/class-payments-page.php` | Needs test fixtures from issue 8. | Yes for international v1.0 quality |
| 28. Public JS Is Split Between Built and Unbuilt Sources | Consolidating public JS improves testability and bundle governance, but should wait until Phase 1/2 behavior is stable. | 4-7 days | Medium | `assets/js/frontend.js`, `assets/src/frontend/*`, `webpack.config.js`, `public/class-shortcode.php` | Depends on issues 4, 19, 24, and 30 to avoid moving unstable logic twice. | No |
| 33. Notifications and Webhooks Lack Strong Observability | Queue/status/replay becomes more important under production volume. Do after basic notification reliability decisions. | 5-8 days | Medium | `includes/integrations/class-webhook-integration.php`, `includes/integrations/class-integration-manager.php`, `includes/class-api-log.php`, `public/class-submission-handler.php` | Depends on issue 20 if notification queue and outgoing-event queue are unified. | No, unless integrations are marketed as production-grade |
| 34. API Log Pruning Runs on Every Log Insert | Avoids unnecessary DB work under integration volume. This is a scoped optimization. | 0.5-1 day | Low | `includes/class-api-log.php` | None; can be bundled with issue 33. | No |
| 36. Reports May Become Expensive on Large Entry Tables | Reporting aggregates need caching/query budgets for high-volume sites. Do after entry/export query patterns stabilize. | 4-8 days | Medium | `admin/class-reports-page.php`, `includes/class-entry.php`, `includes/class-form-start.php` | Depends on issues 9, 18, and 27 for clean event/date/data semantics. | No, unless reports are a v1.0 flagship claim |

### Phase 3 Exit Criteria

- Builder memory, save payloads, and tree operations have measured large-form budgets.
- Migrations, imports, exports, reports, logs, and public tracking avoid unbounded synchronous work.
- Timezone and public JS architecture are consistent enough to support long-term maintenance.

---

## Phase 4 - Nice-to-Have Improvements

These items improve polish, developer experience, release hygiene, and future maintainability. They should not distract from Phase 1-3 production readiness, but several are cheap enough to do opportunistically.

| Audit issue | Why this phase | Estimated time | Regression risk | Files affected | Dependencies | Blocks release |
|---|---|---:|---|---|---|---|
| 21. Builder Mobile UX Is Not Production-Competitive Yet | Important for premium product feel, but not as urgent as data safety, security, payments, or scalability. | 7-12 days | Medium | `assets/src/builder/app/App.js`, `assets/src/builder/features/*`, `assets/src/builder/style.css` | Depends on issue 7 findings and issue 22 keyboard/touch decisions. | No, unless mobile authoring is promised at v1.0 |
| 25. Vue Forms List Is Partial and Has UX Inconsistencies | Partial Vue migration can remain behind fallback; fix copy/parity opportunistically before committing to Vue as v1 runtime. | 1-3 days | Low | `assets/src/vue-admin/forms-list/App.vue`, `admin/class-menu.php`, `webpack.vue.config.js` | Depends on product decision: supported Vue screen vs experimental fallback. | No |
| 26. Form Query REST Does Not Return Entry Counts Reliably | The Vue screen can show misleading counts, but PHP fallback exists and this is not a core data integrity issue. | 1-2 days | Low | `includes/class-form.php`, `assets/src/vue-admin/forms-list/App.vue`, `includes/class-rest-api.php` | Best bundled with issue 25. | No |
| 31. Admin Tables Mix Concerns in Large PHP Page Classes | Service extraction improves maintainability and testability but should wait until behavior is stable from earlier phases. | 4-8 days | Medium | `admin/class-entries-page.php`, `includes/class-entry.php` | Depends on issue 18 so import/export boundaries are known. | No |
| 35. Import Paths Need Stronger File Validation | Useful hardening, but less urgent than public uploads and large export/import scalability. | 1-3 days | Low | `admin/class-entries-page.php`, `admin/class-tools-page.php` | Can be bundled with issue 18 or issue 32. | No, unless entry import is marketed heavily |
| 37. Frontend Signature UX and Storage Need Hardening | Signature quality matters for certain forms, but general upload/privacy hardening comes first. | 2-5 days | Medium | `assets/js/frontend.js`, `public/class-submission-handler.php`, `public/class-shortcode.php`, `admin/class-entries-page.php` | Depends on issue 13 upload/privacy decisions and issue 28 JS architecture if refactoring. | No, unless signatures are a v1.0 flagship field |
| 39. README/Feature Status Drift Risk Remains High | Documentation discipline is important but does not change runtime safety. Make it a release-process task. | 0.5-1 day per release | Low | `FEATURE_STATUS.md`, `CHANGELOG.md`, `readme.txt`, `docs/FIELD_COMPATIBILITY_MATRIX.md` | Depends on completed implementation phases so docs can be accurate. | No, but required before release packaging |
| 40. WordPress Coding Standards Are Not Automated | PHPCS improves future quality but can be introduced after blocker code paths stabilize. | 1-3 days | Low | `package.json`, future `phpcs.xml.dist`, PHP source files | None; use as CI advisory before making it mandatory. | No |
| 41. Built Assets and Node Modules Are Easy to Confuse During Audits/Releases | Release packaging hygiene is important, but it is a process/tooling improvement rather than a runtime blocker. | 1-2 days | Low | `package.json`, `.gitignore`, future release script, `webpack.config.js`, `webpack.vue.config.js` | Depends on decision for Vue bundle support and build artifacts. | No, but required for final release process |
| 42. Admin UX Has Some Copy/State Inconsistencies | Polish issue that improves trust, but should follow functional correctness work. | 1-2 days | Low | `admin/class-forms-list-page.php`, `admin/class-support-page.php`, `FEATURE_STATUS.md`, `readme.txt` | Depends on updated feature status after Phase 1-3 changes. | No |

### Phase 4 Exit Criteria

- Admin copy, docs, release packaging, coding-standard automation, and partial Vue behavior no longer create avoidable confusion.
- Remaining UX polish items have clear product decisions: v1.0 supported, experimental, hidden, or deferred.

---

## Cross-Phase Dependency Map

- **Schema first**: Issue 1 underpins issues 2, 3, 11, 12, 14, 16, 17, 32, and 38.
- **Commerce first**: Issue 4 underpins issues 10, 30, and any future payment-facing calculations.
- **Save/load first**: Issues 5 and 6 underpin issues 15 and 16.
- **Accessibility first**: Issue 7 informs issues 21, 22, tabs/accordion fixes, Vue interaction decisions, and public validation focus behavior.
- **Testing first for confidence**: Issue 8 must grow alongside every phase, not wait until the end.
- **Validation and repeaters together**: Issues 12 and 32 should be designed together so row validation is not bolted on twice.
- **Entries scalability together**: Issues 18, 27, 31, 35, and 36 share data/export/report query concerns.

---

## Release Blocking Summary

### Blocks Any New Milestone

- Issues 1-8.

### Blocks v1.0 Release

- Issues 1-20, 22, 27, 29, 30, 32, 38.
- Issues 15 and 16 if large-form editing or multi-admin editing is part of v1.0 expectations.
- Issues 39 and 41 as release-process gates, even though they are not runtime blockers.

### Does Not Block v1.0 Unless Marketed as a Promise

- Issues 21, 23-26, 28, 31, 33-37, 40, 42.

---

## Suggested Working Order Within Phase 1

1. Issue 1: form/rule/settings schema validator.
2. Issue 2: evaluator depth/node/rule limits.
3. Issue 3: regex safety guard.
4. Issues 5 and 6 together: draft recovery and save error UX.
5. Issue 4: authoritative commerce/payment calculator.
6. Issue 8: expand test coverage around the fixed contracts.
7. Issue 7: accessibility audit and release-blocking fixes.

This order minimizes rework: schema and evaluator limits stabilize the saved data model; save UX protects admins while the model tightens; commerce fixes then use the same validation/testing foundation; accessibility and tests verify the actual stabilized behavior.
