# ChargeForms Production Readiness Audit

Master checklist for ChargeForms v1.0 readiness. This audit reviews the actual implementation as of the current tree, not only `FEATURE_STATUS.md` or milestone reports.

Status legend:

- **Production Ready**: solid enough to ship broadly after normal regression testing.
- **Needs Improvement**: functional or architecturally promising, but has UX, scale, quality, or hardening work before v1.0.
- **Blocked**: should not be considered production-ready until one or more blocker issues are resolved.

Severity legend:

- **Critical**: data loss, payment correctness, exploitable security, fatal production failure, or v1.0 blocker.
- **High**: serious UX/security/performance/reliability risk likely to affect real users.
- **Medium**: important quality gap or maintainability risk, but not immediately catastrophic.
- **Low**: polish, consistency, documentation, or future-proofing.

---

## Executive Summary

ChargeForms has a strong foundation for a pre-v1 WordPress form platform: a dedicated capability, custom tables, a modern React builder, a field registry, nested layout support, server-side submission verification, payment anti-replay checks, CSV injection protection, and a recently unified conditional-logic engine shared across builder/frontend/PHP.

It is not yet v1.0 production ready. The biggest blockers are not missing headline features; they are production hardening and experience gaps:

1. REST write endpoints save large unvalidated JSON structures directly into persistent form configuration.
2. Conditional-logic evaluation supports unbounded recursion and author-supplied regex without a safe execution budget.
3. Payment calculation has two diverging commerce models: old Stripe charge fields vs new commerce fields shown in the builder/frontend.
4. The builder save/load path lacks robust error handling and silently auto-restores local drafts over server state.
5. Large-form scalability is constrained by full-form snapshots, repeated tree scans, recursive rendering/evaluation, and unlimited history.
6. Accessibility and keyboard support are partially implemented but not verified to a v1.0 quality bar.
7. Real WordPress Playground/browser/database verification remains incomplete for recent core systems.

Recommended order before any new milestone: close Critical/High blockers in REST validation, logic safety, payment correctness, builder save/draft UX, and verification automation.

---

## System Readiness Matrix

| System | Status | Notes |
|---|---|---|
| Builder | Needs Improvement | Strong architecture, but save errors, silent draft restore, history memory, and mobile UX need work. |
| Canvas | Needs Improvement | Recursive canvas works, but large nested forms and accessibility semantics need hardening. |
| Drag & Drop | Needs Improvement | Nested DnD is well-designed but pointer/touch-only interaction is not enough for v1.0. |
| Layout Engine | Production Ready | Section/row/column/container model is coherent and rendered/submitted server-side. |
| Nested Containers | Needs Improvement | Functional, but unbounded depth creates render/evaluation/stack risks. |
| Repeater | Needs Improvement | Rendering/storage exists, but row-scoped validation/conditional logic is explicitly missing. |
| Tabs | Needs Improvement | Frontend degradation is thoughtful, but builder/front-end accessibility and validation behavior need testing. |
| Accordion | Needs Improvement | Native details/summary is good; nested/conditional/repeater interactions need verification. |
| Field Modules | Needs Improvement | Registry/module contract is promising but only partially migrated and PHP runtime remains switch-based. |
| Field Registry | Needs Improvement | Builder registry can expose types before PHP render/submit support unless guarded. |
| Conditional Logic | Blocked | Unified engine exists, but unbounded recursion, regex ReDoS, no save-time schema/depth limits. |
| Rule Builder | Needs Improvement | Capable UI, but complex interaction/accessibility/validation lacks real browser verification. |
| Rule Inspector | Needs Improvement | Useful debugging surface, but depends on unbounded engine and lacks production telemetry. |
| Debugger | Needs Improvement | Good local trace model; no persisted/sampled production trace or entry simulation. |
| Commerce Fields | Blocked | New commerce display fields and Stripe charge calculation do not share one authoritative model. |
| Math Field | Needs Improvement | Simple frontend computation exists; server-side authoritative recomputation is incomplete. |
| Validation Settings | Needs Improvement | Many settings exist, but field-module validation contract is not fully enforced. |
| Submission Handler | Needs Improvement | Strong security posture overall, but validation, repeater rows, commerce, and file metadata need hardening. |
| REST API | Blocked | Permissions exist for admin routes, but args/schema validation and public endpoint abuse controls are insufficient. |
| Entries | Needs Improvement | Useful admin/export features; large exports/imports and JSON field filtering need scalability work. |
| Payments | Blocked | Stripe anti-replay is good, but amount model mismatch is a v1.0 blocker. |
| Notifications | Needs Improvement | Basic mail and failure logging exist; templating, escaping model, async/retry behavior need hardening. |
| Uploads | Needs Improvement | Uses WordPress upload APIs and denylist, but needs stricter allowlist, size, SVG, storage/privacy review. |
| Autosave | Blocked | Mechanism exists, but silently overwriting loaded server state is unsafe UX. |
| History | Needs Improvement | Undo/redo works, but unlimited full snapshots are a memory/scalability risk. |
| Undo | Needs Improvement | Functional in-session, but no cap/coalescing strategy for large forms. |
| Redo | Needs Improvement | Functional in-session, same memory caveats as undo. |
| Keyboard Navigation | Needs Improvement | Shortcuts and arrow navigation exist, but full keyboard builder/DnD parity is missing. |
| Accessibility | Blocked | No formal audit; builder, DnD, rule builder, tabs, modals, and frontend need WCAG verification. |
| Performance | Needs Improvement | Architecture is decent, but large-form bottlenecks are visible and not budgeted. |
| Security | Blocked | Good baseline, but rule JSON validation, regex safety, HTML preview, uploads, and public REST endpoints need hardening. |
| Builder Save/Load | Blocked | No robust failed-save recovery; local drafts can silently replace server copy. |
| Migration System | Needs Improvement | Rule migrator is focused/idempotent, but global upgrades scan all forms and lack batched recovery. |
| Vue Admin | Needs Improvement | Fallback design is good, but Vue screen is partial and delete confirmation UX is misleading. |
| Frontend Renderer | Needs Improvement | Broad coverage, but PHP switch duplication, accessibility, and commerce consistency need work. |
| Public JS | Needs Improvement | Dependency-free and scoped, but has rough masks, form.submit bypass caveat, and no module test suite. |
| Testing | Blocked | No unit suite for most systems; recent Phase A lacks required real Playground/browser/database verification. |

---

## Critical Issues

### 1. REST Form Save Accepts Unbounded, Weakly Validated Form JSON

- **Status**: Blocked
- **Description**: `RestApi::create_form()` and `RestApi::update_form()` pass request JSON directly to `Form::create()` / `Form::update()`. Those methods sanitize only a few top-level fields and JSON-encode `fields` and `settings` after running the rule migrator. There is no server-side schema validation for field shape, field count, nesting depth, rule count, condition depth, settings keys, field IDs, or per-field type contracts.
- **Why it matters**: Any authenticated user with `chargeforms_manage_forms` can persist malformed or pathological form definitions that later execute on public submissions/renders. This turns admin-side mistakes, buggy browser state, import bugs, or compromised lower-privileged form managers into public-site reliability and security problems.
- **Severity**: Critical
- **Estimated effort**: Large
- **Suggested implementation**: Add a `Form_Schema_Validator` service used by REST create/update, import, templates, and migrations. Validate max fields, max depth, valid field IDs, known field types, allowed keys, field-specific constraints, settings shape, conditional-logic schema, max logic depth/rule count, and allowed action/source/operator IDs. Return structured `WP_Error` responses instead of saving invalid shapes.
- **Files involved**: `includes/class-rest-api.php`, `includes/class-form.php`, `includes/logic/class-rule-migrator.php`, `assets/src/builder/fields/shared/fieldModule.js`, `assets/src/builder/logic/schema.js`
- **Risk of regression**: High. Existing templates/imports may rely on loose shapes; build migration/compatibility shims and fixtures before enforcing strict validation.

### 2. Conditional Logic Has No Depth, Rule Count, or Execution Guard

- **Status**: Blocked
- **Description**: The JS and PHP evaluators recursively evaluate arbitrary nested logic trees. The code still has no maximum nesting depth, node count, action count, or execution budget.
- **Why it matters**: A saved pathological rule can cause stack overflow, memory exhaustion, or severe latency on public submissions and frontend typing. Since rules are persisted form config, one bad save affects every visitor until corrected.
- **Severity**: Critical
- **Estimated effort**: Medium
- **Suggested implementation**: Enforce rule limits at save/import/migration boundaries and defensively inside evaluators. Suggested starting limits: 100 rules per form, 10 nested group depth, 500 logic nodes per form, 20 actions per rule. Return fail-safe hidden/disabled defaults only after logging an admin-visible error.
- **Files involved**: `includes/logic/class-evaluator.php`, `assets/src/builder/logic/engine/evaluate.js`, `includes/class-rest-api.php`, `includes/class-form.php`, `assets/src/builder/logic/ui/validation.js`
- **Risk of regression**: Medium. Existing extreme QA fixtures may need explicit opt-in or adjusted limits.

### 3. Regex Operator Creates a ReDoS Surface

- **Status**: Blocked
- **Description**: The `regex` operator accepts form-author-supplied patterns and applies them to visitor input in PHP via `@preg_match()` and in JS via `new RegExp()`. There is no pattern validation, length limit, backtracking budget, timeout, or safe-regex warning.
- **Why it matters**: A single catastrophic pattern such as `(a+)+$`, combined with attacker-controlled input, can create request-level denial of service on public submission and frontend evaluation paths.
- **Severity**: Critical
- **Estimated effort**: Medium
- **Suggested implementation**: Add regex pattern length limits, reject nested quantifier patterns where practical, expose author warnings, and set a conservative PHP `pcre.backtrack_limit` around evaluation. Consider making regex an advanced setting disabled by default until safe-regex validation exists.
- **Files involved**: `includes/logic/class-builtin-operators.php`, `assets/src/builder/logic/operators/builtins.js`, `assets/src/builder/logic/ui/ConditionRow.js`
- **Risk of regression**: Medium. Existing forms using complex regex may need migration warnings.

### 4. Stripe Payment Amount Uses Legacy Field Types, Not New Commerce Fields

- **Status**: Blocked
- **Description**: `Stripe_Gateway::calculate_total()` only considers `payment_item` and `custom_amount`. The newer commerce fields rendered by the builder/frontend (`product`, `price`, `quantity`, `subtotal`, `tax`, `discount`, `shipping`, `coupon`, `total`, `math_field`) are displayed and computed client-side but are not part of the Stripe server-side charge calculation.
- **Why it matters**: A form can visually show product totals that do not match what Stripe charges. This is a payment correctness blocker and a trust issue. The authoritative amount must be server-side and must match the visible checkout model.
- **Severity**: Critical
- **Estimated effort**: Large
- **Suggested implementation**: Create one `Commerce_Calculator` service shared by `RestApi::create_payment_intent()`, `SubmissionHandler::verify_payment()`, entries/payment metadata, and frontend data serialization. Support all commerce field types recursively through containers, including quantities, tax, discounts, shipping, coupons, and math fields where applicable. Frontend JS should display the same model but never be authoritative.
- **Files involved**: `includes/class-stripe-gateway.php`, `includes/class-rest-api.php`, `public/class-submission-handler.php`, `public/class-shortcode.php`, `assets/js/frontend.js`, `assets/js/stripe-payment.js`, `assets/src/builder/fields/types/*`
- **Risk of regression**: High. Payment behavior is sensitive; needs end-to-end Stripe test-mode fixtures.

### 5. Builder Local Draft Silently Overwrites Server State

- **Status**: Blocked
- **Description**: `App.js` auto-restores `recoverableDraft` after initial server load with no prompt, no diff, no timestamp comparison beyond draft existence, and no user choice. The comment acknowledges that confirmation UX is still out of scope.
- **Why it matters**: A stale local browser draft can silently replace a newer saved form when the editor opens and then be saved back to the server. On shared/team workflows this can cause real data loss.
- **Severity**: Critical
- **Estimated effort**: Medium
- **Suggested implementation**: Replace silent restore with a modal: compare draft `savedAt` to server `updated_at`, show both timestamps, offer Restore Draft / Discard Draft / Download Draft JSON. Never auto-apply a draft unless it is newer and user confirms.
- **Files involved**: `assets/src/builder/app/App.js`, `assets/src/builder/core/autosave/useAutosave.js`, `assets/src/builder/core/autosave/draftStorage.js`
- **Risk of regression**: Medium. Existing convenience behavior changes, but safer UX is required.

### 6. Builder Save Has No Error Recovery UI

- **Status**: Blocked
- **Description**: `save()` in `App.js` awaits `apiFetch()` without `try/catch`. Failed REST requests can leave `status` stuck at `saving`, with no error message, retry affordance, draft preservation notice, or conflict handling.
- **Why it matters**: Network failures, nonce expiration, validation failures, or PHP errors during save become silent/ambiguous data-loss risks.
- **Severity**: Critical
- **Estimated effort**: Medium
- **Suggested implementation**: Wrap save in `try/catch/finally`; show actionable errors; preserve draft; detect nonce failure with reload flow; add conflict detection using server `updated_at` or revision hash; disable save only during active request; expose retry.
- **Files involved**: `assets/src/builder/app/App.js`, `includes/class-rest-api.php`, `includes/class-form.php`
- **Risk of regression**: Low to Medium. Mostly additive UX/error handling.

### 7. Accessibility Has Not Reached a v1.0 Bar

- **Status**: Blocked
- **Description**: Keyboard selection exists and some ARIA attributes are present, but drag/drop, nested canvas, rule builder, inspector/debugger, side tabs, Vue table actions, modals, frontend tabs, accordions, repeaters, signatures, payment errors, and validation summaries have not been verified against WCAG or real screen readers.
- **Why it matters**: A form builder and public form renderer are accessibility-critical products. v1.0 cannot compete with premium SaaS tools if mouse/touch interaction is the only polished path.
- **Severity**: Critical
- **Estimated effort**: Large
- **Suggested implementation**: Run a full accessibility pass: keyboard-only builder authoring, roving tabindex, accessible drag alternatives, live regions for save/errors, correct tablist semantics, validation summary links, focus management on steps, labels/descriptions, contrast audit, reduced motion, and screen-reader tests.
- **Files involved**: `assets/src/builder/features/canvas/*`, `assets/src/builder/logic/ui/*`, `assets/src/builder/app/App.js`, `assets/js/frontend.js`, `public/class-shortcode.php`, `assets/src/vue-admin/forms-list/App.vue`, `assets/css/frontend.css`, `assets/src/builder/style.css`
- **Risk of regression**: Medium. Interaction behavior changes need browser regression coverage.

### 8. Testing Coverage Is Not Production Adequate

- **Status**: Blocked
- **Description**: Conditional-logic tests exist, and historical Playwright scripts exist, but there is no comprehensive unit/integration suite for REST saves, submissions, uploads, payments, admin handlers, entries, migrations, Vue admin, builder save/load, autosave, history, accessibility, or large-form performance. Recent Milestone 6 browser/database verification remains explicitly incomplete.
- **Why it matters**: The plugin has many interacting systems. Without automated coverage, production regressions are likely, especially around submissions, payments, migrations, and builder serialization.
- **Severity**: Critical
- **Estimated effort**: Large
- **Suggested implementation**: Establish a v1.0 test matrix: PHP tests for services, JS tests for reducers/tree/logic, Playwright against WordPress Playground for builder/frontend/submission/payment test-mode flows, migration fixtures, security regression cases, and large-form performance budgets.
- **Files involved**: `tests/*`, `package.json`, `playground-blueprint.json`, `includes/*`, `public/*`, `assets/src/builder/*`
- **Risk of regression**: Low. Tests are additive, but may expose current failures that require prioritization.

---

## High Severity Issues

### 9. Public REST Tracking Endpoint Can Be Abused for DB Write Amplification

- **Status**: Needs Improvement
- **Description**: `/forms/{id}/track-event` is public and writes view/start events. It validates event enum and form existence but has no nonce, origin check, bot filtering, dedupe, or rate limit.
- **Why it matters**: Attackers or crawlers can inflate analytics and create high-volume writes to `chargeforms_form_starts`.
- **Severity**: High
- **Estimated effort**: Medium
- **Suggested implementation**: Add lightweight per-IP/form/event transient rate limiting, optional session/day dedupe, bot filtering, and a no-store response. Consider using an anonymous event nonce rendered with the form.
- **Files involved**: `includes/class-rest-api.php`, `includes/class-form-start.php`, `public/class-shortcode.php`
- **Risk of regression**: Low. Analytics counts may decrease after dedupe, which is desirable.

### 10. Public Payment Intent Endpoint Needs Stronger Abuse Controls

- **Status**: Needs Improvement
- **Description**: `/create-payment-intent` is public and rate-limited per IP/form to 10 per minute. It does not require a rendered-form nonce, submission nonce, CAPTCHA pass, or cart hash.
- **Why it matters**: PaymentIntent creation hits Stripe and can be abused for API noise or costs. It also does not bind the initiated payment to an exact server-side cart snapshot.
- **Severity**: High
- **Estimated effort**: Medium
- **Suggested implementation**: Include a payment nonce generated in the rendered form, bind PaymentIntent metadata to a server-side amount/cart hash, lower configurable rate limits, and reject when restrictions/CAPTCHA gates would block the form.
- **Files involved**: `includes/class-rest-api.php`, `public/class-shortcode.php`, `assets/js/stripe-payment.js`, `includes/class-stripe-gateway.php`
- **Risk of regression**: Medium. Existing payment forms need updated frontend config.

### 11. Field Registry Can Advertise Unsupported Runtime Types

- **Status**: Needs Improvement
- **Description**: The JS registry controls builder palette availability, while PHP rendering/submission are large switches. The module `frontendRenderer` is only a documentation pointer, not an executable runtime hook or compatibility assertion.
- **Why it matters**: A field can be draggable/configurable in the builder but fail to render, validate, calculate, submit, or export correctly. This architectural split will worsen as more fields are added.
- **Severity**: High
- **Estimated effort**: Large
- **Suggested implementation**: Add a build-time/runtime field compatibility manifest generated from field modules and PHP support declarations. Block palette exposure unless render, submit, entries/export, and optional commerce/validation handlers are registered.
- **Files involved**: `assets/src/builder/fields/registry.js`, `assets/src/builder/fields/shared/fieldModule.js`, `public/class-shortcode.php`, `public/class-submission-handler.php`, `admin/class-entries-page.php`
- **Risk of regression**: Medium. Some currently visible fields may need to become locked/hidden until complete.

### 12. Repeater Row Semantics Are Incomplete

- **Status**: Needs Improvement
- **Description**: Repeaters render and store arrays, but submission comments explicitly say required/format validation per repeated row is not enforced. Conditional logic is not row-scoped.
- **Why it matters**: Repeaters are complex, high-value fields. Without row-level validation and logic, admins can build forms that appear constrained but accept invalid rows.
- **Severity**: High
- **Estimated effort**: Large
- **Suggested implementation**: Define row-scoped field references, validate each row against child schema, enforce min/max rows server-side, and support relative conditional references within a row.
- **Files involved**: `public/class-shortcode.php`, `public/class-submission-handler.php`, `assets/js/frontend.js`, `assets/src/builder/core/tree.js`, `assets/src/builder/logic/*`
- **Risk of regression**: High. Requires schema changes or careful backward compatibility.

### 13. Upload Allowlist and Privacy Model Need Hardening

- **Status**: Needs Improvement
- **Description**: Upload handling uses `wp_handle_upload()`, file size checks, extension denylist, and WordPress MIME checks. This is a good baseline, but production upload systems need stricter per-field allowlists, SVG handling, private/protected file options, cleanup behavior, and admin download authorization.
- **Why it matters**: File upload fields are a major attack and privacy surface. Publicly accessible uploads can expose sensitive form attachments.
- **Severity**: High
- **Estimated effort**: Medium to Large
- **Suggested implementation**: Enforce allowlist by MIME and extension, block SVG unless explicitly sanitized, store protected uploads outside public paths when privacy setting is enabled, add signed/admin-only download URLs, and document retention/deletion behavior.
- **Files involved**: `public/class-submission-handler.php`, `public/class-shortcode.php`, `includes/class-entry.php`, `admin/class-entries-page.php`
- **Risk of regression**: Medium. Existing uploaded file URLs may need migration/compatibility handling.

### 14. HTML/Rich Text Builder Preview Uses Raw HTML

- **Status**: Needs Improvement
- **Description**: Builder preview renders `field.content` via `dangerouslySetInnerHTML` for HTML and rich text fields. React text rendering is safe elsewhere, but this path deliberately injects saved/admin-authored HTML into wp-admin.
- **Why it matters**: Even admin-authored HTML can become unsafe if a lower-privileged form manager is granted `chargeforms_manage_forms`, if imports carry malicious HTML, or if saved form JSON is compromised.
- **Severity**: High
- **Estimated effort**: Medium
- **Suggested implementation**: Sanitize HTML before save using a WordPress `wp_kses` allowlist mirrored in frontend render. In builder preview, either sanitize client-side or render through a safe preview component. Clearly separate Custom HTML capability from Rich Text capability.
- **Files involved**: `assets/src/builder/features/canvas/FieldPreview.js`, `assets/src/builder/fields/types/rich_text/index.js`, `public/class-shortcode.php`, `includes/class-form.php`
- **Risk of regression**: Medium. Existing custom HTML may be stripped if allowlist is too strict.

### 15. History Stores Unlimited Full-Form Snapshots

- **Status**: Needs Improvement
- **Description**: Builder history stores full form snapshots in `pastRef`/`futureRef` with no cap. Timeline materializes `[...past, form, ...future]` for rendering.
- **Why it matters**: Large forms with nested containers and rich content can consume significant browser memory over a long editing session, causing sluggishness or tab crashes.
- **Severity**: High
- **Estimated effort**: Medium
- **Suggested implementation**: Cap history length, compress snapshots, store patches instead of full trees, and hide expensive timeline rendering behind virtualization or summary metadata.
- **Files involved**: `assets/src/builder/core/store/BuilderProvider.js`, `assets/src/builder/features/history/HistoryPanel.js`
- **Risk of regression**: Medium. Undo/redo expectations need careful test coverage.

### 16. Builder Save Payload Rewrites Entire Form

- **Status**: Needs Improvement
- **Description**: Builder saves `{ title, fields }` as a full document via PUT. There is no revision, ETag, conflict detection, partial patch, or lock.
- **Why it matters**: Two tabs/users editing the same form can overwrite each other. Full rewrites are also expensive for very large forms.
- **Severity**: High
- **Estimated effort**: Medium to Large
- **Suggested implementation**: Add form revision hashes or `updated_at` preconditions, warn on conflict, and eventually move to document patches. At minimum, reject stale saves unless explicitly confirmed.
- **Files involved**: `assets/src/builder/app/App.js`, `includes/class-rest-api.php`, `includes/class-form.php`
- **Risk of regression**: Medium. Requires frontend/server contract changes.

### 17. Migration Runs Global Form Scan on Version Change

- **Status**: Needs Improvement
- **Description**: `Install::maybe_upgrade()` calls `activate()`, legacy entry migration, and `Rule_Migrator::migrate_all_forms()`. The rule migration loads all forms and may update each touched form synchronously during admin load.
- **Why it matters**: On sites with many forms, admin requests can become slow or time out. Failed migrations have no resume/progress UI.
- **Severity**: High
- **Estimated effort**: Medium
- **Suggested implementation**: Convert migrations to versioned, batched background/admin-step jobs with progress and idempotent checkpoints. Log migration failures in Tools/System Status.
- **Files involved**: `includes/class-install.php`, `includes/logic/class-rule-migrator.php`, `includes/class-form.php`, `admin/class-tools-page.php`
- **Risk of regression**: Medium. Upgrade path must remain idempotent.

### 18. Entries Export/Import Does Not Scale for Large Datasets

- **Status**: Needs Improvement
- **Description**: CSV/JSON export writes all selected entries in one request; import loops through uploaded CSV synchronously. Entry REST route `list_entries()` returns all entries for a form.
- **Why it matters**: Large sites can hit memory/time limits. All-entries REST responses can be huge.
- **Severity**: High
- **Estimated effort**: Medium
- **Suggested implementation**: Stream exports in pages, add background export jobs, cap imports per request with resumable progress, and paginate REST entries.
- **Files involved**: `admin/class-entries-page.php`, `includes/class-entry.php`, `includes/class-rest-api.php`
- **Risk of regression**: Medium. Admin workflows and tests must be updated.

### 19. Frontend Multi-Step Validation Is Browser-Only Between Steps

- **Status**: Needs Improvement
- **Description**: Step navigation uses `form.reportValidity()` for the visible step. Server-side validation rechecks all submitted fields, which is good, but conditional/disabled step interactions and hidden required fields need full regression coverage.
- **Why it matters**: Browser validation UX can diverge from server behavior, especially with conditional logic, tabs, repeaters, and disabled fields.
- **Severity**: High
- **Estimated effort**: Medium
- **Suggested implementation**: Add a frontend validation controller that understands step scope, conditional visibility, repeaters, and server-side validation messages. Add Playwright coverage for disabled/hidden required fields.
- **Files involved**: `assets/js/frontend.js`, `assets/src/frontend/conditional.js`, `public/class-submission-handler.php`, `public/class-shortcode.php`
- **Risk of regression**: Medium. Validation behavior is user-visible.

### 20. Notifications Are Too Basic for Production Reliability

- **Status**: Needs Improvement
- **Description**: Owner notifications are plain text, immediate `wp_mail()` calls with basic failure logging. There is no queue, retry, per-notification templates, conditional routing, reply-to/from validation, or deliverability guidance beyond failure logs.
- **Why it matters**: Notifications are core form product functionality. Hosts often block mail; admins need confidence and visibility.
- **Severity**: High
- **Estimated effort**: Large
- **Suggested implementation**: Add notification records, async retry queue, template variables with escaping, test email, SMTP guidance, per-form notification rules, and admin-visible delivery status.
- **Files involved**: `public/class-submission-handler.php`, `includes/class-email-summaries.php`, `includes/class-activity-log.php`, `admin/class-form-settings-page.php`, `admin/class-settings-page.php`
- **Risk of regression**: Medium. Existing notification settings need migration.

---

## Medium Severity Issues

### 21. Builder Mobile UX Is Not Production-Competitive Yet

- **Status**: Needs Improvement
- **Description**: Device preview exists, but the builder itself is a desktop-style multi-column editor with drag/drop and side panels. Touch DnD has activation constraints, but mobile/tablet authoring is not a first-class flow.
- **Why it matters**: Modern SaaS competitors offer polished responsive editing. WordPress admins increasingly work on tablets/laptops with constrained widths.
- **Severity**: Medium
- **Estimated effort**: Large
- **Suggested implementation**: Design a responsive builder mode: bottom sheets for palette/settings, tap-to-insert alternatives, non-drag ordering controls, sticky save, compact canvas breadcrumbs, and touch target audit.
- **Files involved**: `assets/src/builder/app/App.js`, `assets/src/builder/features/*`, `assets/src/builder/style.css`
- **Risk of regression**: Medium.

### 22. Drag & Drop Lacks Full Keyboard Alternative

- **Status**: Needs Improvement
- **Description**: Keyboard selection and shortcuts exist, but there is no complete keyboard method to move fields into/out of containers, reorder across nested containers, or perform palette insertion without pointer DnD.
- **Why it matters**: Accessibility and power-user UX require non-pointer authoring parity.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Add Move Up/Down/Into/Out commands, command palette actions, insertion shortcuts, and accessible announcements.
- **Files involved**: `assets/src/builder/core/keyboard/*`, `assets/src/builder/features/canvas/FloatingToolbar.js`, `assets/src/builder/core/dnd/useCanvasDnd.js`
- **Risk of regression**: Low to Medium.

### 23. Canvas and Tree Operations Repeatedly Traverse Full Field Trees

- **Status**: Needs Improvement
- **Description**: Operations frequently call `flattenFields()`, `findField()`, `buildParentIndex()`, recursive insert/update/remove, and selector filtering. This is clean but O(n) per interaction, sometimes repeated in render.
- **Why it matters**: Large forms with hundreds of fields/nested containers will feel slower, especially while editing settings or dragging.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Add memoized selectors, derived indexes, component-level virtualization/collapsing, and performance budgets. Keep reducer pure but cache indexes in provider selectors.
- **Files involved**: `assets/src/builder/core/tree.js`, `assets/src/builder/core/store/BuilderProvider.js`, `assets/src/builder/features/canvas/*`, `assets/src/builder/features/settings-panel/FieldSettings.js`
- **Risk of regression**: Medium.

### 24. Conditional Logic Initial State Scan Regressed Performance

- **Status**: Needs Improvement
- **Description**: The milestone notes record a real performance regression from scanning rules/actions to compute show-only default state on every evaluation.
- **Why it matters**: Evaluation runs on frontend input/change and on submission. Extreme forms remain acceptable in tests, but v1.0 should avoid known avoidable costs.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Precompute per-rule-set metadata: target fields, show-only defaults, dependency graph, read refs, and action maps. Cache by stable rule hash.
- **Files involved**: `assets/src/builder/logic/engine/evaluate.js`, `includes/logic/class-evaluator.php`, `assets/src/builder/logic/extractRules.js`
- **Risk of regression**: Medium. Must preserve the show-only fix.

### 25. Vue Forms List Is Partial and Has UX Inconsistencies

- **Status**: Needs Improvement
- **Description**: Vue admin only covers the Forms list and falls back if bundle missing. The delete confirmation text says “Type the form's title” but the implementation uses a plain confirmation modal and does not actually require typing the title.
- **Why it matters**: Partial rewrites increase maintenance cost and inconsistent UX. Misleading destructive-action copy undermines trust.
- **Severity**: Medium
- **Estimated effort**: Small to Medium
- **Suggested implementation**: Either require typed confirmation or change copy. Add Vue parity checklist against PHP screen, and ensure build artifact shipping is part of release automation.
- **Files involved**: `assets/src/vue-admin/forms-list/App.vue`, `admin/class-menu.php`, `webpack.vue.config.js`
- **Risk of regression**: Low.

### 26. Form Query REST Does Not Return Entry Counts Reliably

- **Status**: Needs Improvement
- **Description**: Vue list maps `f.entries ?? 0`, but `Form::query()` returns hydrated form rows without entry counts.
- **Why it matters**: Vue Forms list can show `0` entries for forms that have entries, reducing admin trust.
- **Severity**: Medium
- **Estimated effort**: Small
- **Suggested implementation**: Add entry counts to `Form::query()` result via efficient grouped query, or have Vue fetch a stats endpoint.
- **Files involved**: `includes/class-form.php`, `assets/src/vue-admin/forms-list/App.vue`, `includes/class-rest-api.php`
- **Risk of regression**: Low.

### 27. Date Handling Mixes GMT and Site Time

- **Status**: Needs Improvement
- **Description**: Several query filters use `gmdate( ..., strtotime( current_time/local date strings ) )`, while stored timestamps use MySQL defaults and `current_time('mysql')` in places.
- **Why it matters**: Reports, entries filters, and payment totals can drift around timezone boundaries.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Standardize storage and query semantics: either UTC everywhere with conversion at display, or WordPress local time consistently. Add timezone fixtures.
- **Files involved**: `includes/class-entry.php`, `includes/class-form.php`, `admin/class-entries-page.php`, `admin/class-reports-page.php`, `admin/class-payments-page.php`
- **Risk of regression**: Medium.

### 28. Public JS Is Split Between Built and Unbuilt Sources

- **Status**: Needs Improvement
- **Description**: Conditional logic frontend is built from `assets/src/frontend`, while general frontend behavior lives in `assets/js/frontend.js` without a build/test pipeline.
- **Why it matters**: Shared logic and testability are uneven. Future refactors can accidentally duplicate behavior again.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Move public JS into source modules with one frontend build entry, tests for commerce/masks/repeaters/signatures/steps, and bundle size budget.
- **Files involved**: `assets/js/frontend.js`, `assets/src/frontend/*`, `webpack.config.js`, `public/class-shortcode.php`
- **Risk of regression**: Medium.

### 29. Formula Field Is Visible but Explicitly Not Evaluated

- **Status**: Needs Improvement
- **Description**: The formula field is available as a field module but intentionally stores/displays raw expressions without calculation.
- **Why it matters**: Even with honest notes, users may expect a field named Formula to work. This can create broken forms before the Formula Engine exists.
- **Severity**: Medium
- **Estimated effort**: Small
- **Suggested implementation**: Lock or label Formula as “Coming Soon / stores expression only” in the palette, or hide it until the engine ships. Keep Math Field as the working calculation field.
- **Files involved**: `assets/src/builder/fields/types/formula/index.js`, `assets/src/builder/fields/builtins.js`, `public/class-shortcode.php`
- **Risk of regression**: Low.

### 30. Math Field Is Not Server-Authoritative

- **Status**: Needs Improvement
- **Description**: Math Field is computed live client-side and submitted as its own value. There is no central server-side recomputation for storage, validation, payments, or tamper protection.
- **Why it matters**: Users can tamper with submitted math results. If math affects notifications, entries, or future payments, stored data becomes unreliable.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Recompute math fields in the submission handler from submitted source fields and saved field config before storing.
- **Files involved**: `assets/src/builder/fields/types/math_field/index.js`, `assets/js/frontend.js`, `public/class-submission-handler.php`
- **Risk of regression**: Medium.

### 31. Admin Tables Mix Concerns in Large PHP Page Classes

- **Status**: Needs Improvement
- **Description**: Admin page classes such as `Entries_Page` contain rendering, filtering, import/export, mutation handlers, CSV/JSON serialization, and business logic in one large file.
- **Why it matters**: Large page classes are difficult to test and increase regression risk.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Extract services: `Entry_Exporter`, `Entry_Importer`, `Entry_Admin_Actions`, `Entry_Table_Renderer`, and reusable admin notices.
- **Files involved**: `admin/class-entries-page.php`, `includes/class-entry.php`
- **Risk of regression**: Medium.

### 32. Settings and Field Validation Are Not Unified

- **Status**: Needs Improvement
- **Description**: Field modules expose `validate()`, global validation messages exist, and submission handler enforces a subset manually. There is no single validation engine used by builder preview, frontend, and PHP.
- **Why it matters**: Admins can configure validation expectations that are not enforced consistently.
- **Severity**: Medium
- **Estimated effort**: Large
- **Suggested implementation**: Before adding a full new Formula Engine or integrations, build a validation contract: per-field schema, frontend hints, PHP authoritative enforcement, repeaters, files, min/max, patterns, and localized messages.
- **Files involved**: `public/class-submission-handler.php`, `assets/src/builder/fields/shared/fieldModule.js`, `assets/src/builder/features/settings-panel/FieldSettings.js`, `includes/class-settings.php`
- **Risk of regression**: High. Validation changes affect live forms.

### 33. Notifications and Webhooks Lack Strong Observability

- **Status**: Needs Improvement
- **Description**: Webhook uses non-blocking `wp_remote_post()` and logs through `http_api_debug`; notifications call `wp_mail()` directly. Failure handling is partial and not tied to a retryable job model.
- **Why it matters**: Production integrations need reliable delivery, retries, and clear status.
- **Severity**: Medium
- **Estimated effort**: Medium to Large
- **Suggested implementation**: Add an `Outgoing_Event` queue/table with statuses, attempts, next retry, response excerpts, and manual replay.
- **Files involved**: `includes/integrations/class-webhook-integration.php`, `includes/integrations/class-integration-manager.php`, `includes/class-api-log.php`, `public/class-submission-handler.php`
- **Risk of regression**: Medium.

### 34. API Log Pruning Runs on Every Log Insert

- **Status**: Needs Improvement
- **Description**: `Api_Log::log()` calls `prune()`, which counts the full log table and deletes overflow rows every insert.
- **Why it matters**: Under webhook-heavy usage, this creates avoidable DB work on submission paths.
- **Severity**: Medium
- **Estimated effort**: Small
- **Suggested implementation**: Prune probabilistically, via cron, or only when an autoincrement threshold indicates likely overflow.
- **Files involved**: `includes/class-api-log.php`
- **Risk of regression**: Low.

### 35. Import Paths Need Stronger File Validation

- **Status**: Needs Improvement
- **Description**: Entry CSV import checks upload presence/error and reads the temp file with `fopen()`, but does not validate file extension/MIME, size cap, row cap, encoding, or malformed CSV behavior.
- **Why it matters**: Admin imports can exhaust memory/time or import bad data silently.
- **Severity**: Medium
- **Estimated effort**: Small to Medium
- **Suggested implementation**: Add max file size, extension/MIME checks, row limit with preview, encoding normalization, and import error report.
- **Files involved**: `admin/class-entries-page.php`, `admin/class-tools-page.php`
- **Risk of regression**: Low.

### 36. Reports May Become Expensive on Large Entry Tables

- **Status**: Needs Improvement
- **Description**: Reports compute counts, series, country breakdowns, top forms, and payment totals from custom tables. Some queries aggregate over date functions and JSON-derived values.
- **Why it matters**: Reports are admin-facing but can become slow on high-volume sites.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Add reporting summary tables or cached aggregates, date indexes aligned with queries, and report query budgets.
- **Files involved**: `admin/class-reports-page.php`, `includes/class-entry.php`, `includes/class-form-start.php`
- **Risk of regression**: Medium.

### 37. Frontend Signature UX and Storage Need Hardening

- **Status**: Needs Improvement
- **Description**: Signature captures a base64 PNG into a hidden input and PHP saves it as upload. This is functional but needs size limits, blank-signature detection, keyboard alternative, and mobile/stylus testing.
- **Why it matters**: Signature fields are often legally sensitive and mobile-heavy.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Detect blank canvas, limit encoded size, improve touch responsiveness, add clear/retry focus management, and show uploaded signature securely in entries.
- **Files involved**: `assets/js/frontend.js`, `public/class-submission-handler.php`, `public/class-shortcode.php`, `admin/class-entries-page.php`
- **Risk of regression**: Medium.

### 38. REST Routes Lack `args` Schemas for Admin Endpoints

- **Status**: Needs Improvement
- **Description**: Admin REST routes mostly rely on callback internals rather than `register_rest_route()` `args` with `sanitize_callback` and `validate_callback`.
- **Why it matters**: WordPress REST schemas improve security, client docs, validation errors, and compatibility.
- **Severity**: Medium
- **Estimated effort**: Medium
- **Suggested implementation**: Add route args/schema for all forms/query/status/update/create/delete/list entries endpoints and return typed errors.
- **Files involved**: `includes/class-rest-api.php`
- **Risk of regression**: Low to Medium.

---

## Low Severity Issues

### 39. README/Feature Status Drift Risk Remains High

- **Status**: Needs Improvement
- **Description**: The codebase moves quickly and feature docs have previously become stale.
- **Why it matters**: Honest docs are part of the project identity and reduce support burden.
- **Severity**: Low
- **Estimated effort**: Small
- **Suggested implementation**: Add a release checklist requiring `FEATURE_STATUS.md`, `CHANGELOG.md`, readme stable tag/version, and compatibility matrix updates.
- **Files involved**: `FEATURE_STATUS.md`, `CHANGELOG.md`, `readme.txt`, `docs/FIELD_COMPATIBILITY_MATRIX.md`
- **Risk of regression**: Low.

### 40. WordPress Coding Standards Are Not Automated

- **Status**: Needs Improvement
- **Description**: There is no configured PHPCS/WordPressCS script in `package.json` or visible composer tooling.
- **Why it matters**: Escaping, nonce, sanitization, and DB warnings are easier to catch continuously than manually.
- **Severity**: Low
- **Estimated effort**: Small to Medium
- **Suggested implementation**: Add PHPCS with WordPress rules, project-specific exclusions for dynamic table names where justified, and CI reporting.
- **Files involved**: `package.json`, future `phpcs.xml.dist`, PHP source files
- **Risk of regression**: Low.

### 41. Built Assets and Node Modules Are Easy to Confuse During Audits/Releases

- **Status**: Needs Improvement
- **Description**: The plugin tree contains source, built assets, and `node_modules` in the working directory. Generated code can obscure source review.
- **Why it matters**: Release packaging can accidentally include development dependencies or stale bundles.
- **Severity**: Low
- **Estimated effort**: Small
- **Suggested implementation**: Add explicit release packaging script that includes plugin runtime files, excludes `node_modules`, verifies build artifacts, and checks Vue fallback expectations.
- **Files involved**: `package.json`, `.gitignore`, future release script, `webpack.config.js`, `webpack.vue.config.js`
- **Risk of regression**: Low.

### 42. Admin UX Has Some Copy/State Inconsistencies

- **Status**: Needs Improvement
- **Description**: Example: preview sidebar still lists “Container / Repeater fields” under coming later despite container/repeater support existing elsewhere.
- **Why it matters**: Inconsistent copy makes the product feel less premium and can mislead testers.
- **Severity**: Low
- **Estimated effort**: Small
- **Suggested implementation**: Run a product copy audit across admin screens after the technical blocker pass.
- **Files involved**: `admin/class-forms-list-page.php`, `admin/class-support-page.php`, `FEATURE_STATUS.md`, `readme.txt`
- **Risk of regression**: Low.

---

## System-by-System Audit Detail

### Builder

- **Status**: Needs Improvement
- **Production-ready strengths**: Clear provider/reducer architecture, centralized actions, nested-tree operations, undo/redo, autosave, keyboard shortcuts, modern React composition, and separation of source modules.
- **Primary blockers**: silent draft restore, no save error recovery, full-document writes, no conflict detection, unlimited history, incomplete mobile/accessibility.
- **v1.0 checklist**: Resolve Critical Issues 5 and 6; cap or optimize snapshots; add save conflict protection; add keyboard alternatives for DnD; add mobile builder layout; add Playwright coverage for create/load/save/reload/draft/undo/redo.

### Canvas

- **Status**: Needs Improvement
- **Production-ready strengths**: Recursive rendering supports nested containers and memoized canvas fields.
- **Concerns**: Recursive rendering can become expensive; focus/selection model needs screen-reader verification; nested labels/roles need audit.
- **v1.0 checklist**: Add a 500-field performance budget, collapsed container virtualization, roving tabindex, and live announcements.

### Drag & Drop

- **Status**: Needs Improvement
- **Production-ready strengths**: Uses `@dnd-kit`, pointer/touch sensors, nested droppable resolution, and cycle guard through tree move logic.
- **Concerns**: No full keyboard drag/reorder equivalent; touch interaction needs real-device testing; nested collision behavior needs broad regression coverage.
- **v1.0 checklist**: Add keyboard move commands, touch QA, and nested container drag tests.

### Layout Engine and Nested Containers

- **Status**: Layout Engine: Production Ready; Nested Containers: Needs Improvement
- **Production-ready strengths**: Containers are real across builder, frontend render, and submission flattening.
- **Concerns**: Unlimited depth is a product and technical risk; container conditional logic inheritance and validation interactions need tests.
- **v1.0 checklist**: Add max nesting guard, container-level visibility semantics, and regression fixtures for nested rows/columns/tabs/accordions/repeaters.

### Repeater

- **Status**: Needs Improvement
- **Production-ready strengths**: Repeater row rendering and array storage exist.
- **Concerns**: No row-scoped conditional logic; limited per-row validation; min/max enforcement needs server-side proof.
- **v1.0 checklist**: Add row schema, row validation, relative refs, export display, and entry edit support.

### Tabs and Accordion

- **Status**: Needs Improvement
- **Production-ready strengths**: Tabs degrade server-rendered; accordion uses native details/summary.
- **Concerns**: Tablist semantics, keyboard arrow behavior, conditional hidden required fields, and step interactions need testing.
- **v1.0 checklist**: Implement WCAG tab/accordion patterns and add frontend validation coverage plus nested field submission tests.

### Field Modules and Registry

- **Status**: Needs Improvement
- **Production-ready strengths**: Extensible JS registry and module contract are good foundations.
- **Concerns**: PHP runtime remains switch-based; module `validate()` is not authoritative; registry can get ahead of render/submit support.
- **v1.0 checklist**: Add runtime support manifest, schema validator, module parity tests, and field compatibility matrix automation.

### Conditional Logic, Rule Builder, Inspector, Debugger

- **Status**: Conditional Logic: Blocked; UI tools: Needs Improvement
- **Production-ready strengths**: Unified schema/evaluator, shared JS/PHP vectors, dependency graph, context builder, rule UI, trace/debugger.
- **Concerns**: Depth/rule limits, regex ReDoS, repeater row scope, missing real browser/database verification, no production-safe trace sampling.
- **v1.0 checklist**: Fix Critical Issues 2 and 3, add save schema validation, run Playground verification, and add accessibility tests for rule UI.

### Commerce Fields, Math Field, Payments

- **Status**: Blocked / Needs Improvement
- **Production-ready strengths**: Stripe PaymentIntent verification checks status, metadata form ID, and anti-replay; frontend commerce display exists.
- **Concerns**: Authoritative amount mismatch, math tampering, old/new field model split, lack of cart hash, limited public endpoint abuse controls.
- **v1.0 checklist**: Add central commerce calculator, recursive field support, Stripe test-mode E2E, server-side math recompute, and payment metadata consistency.

### Validation Settings and Submission Handler

- **Status**: Needs Improvement
- **Production-ready strengths**: Nonce, rate limiting, restrictions, CAPTCHA verification, conditional visibility server recheck, file handling, payment verification, spam handling, and redirect safety are thoughtfully implemented.
- **Concerns**: Validation engine is manual/subset-based; repeater rows incomplete; commerce/math not authoritative; max field payload size and malformed arrays need limits.
- **v1.0 checklist**: Build unified validation engine, payload size caps, row validation, structured errors, and tests for tampered hidden/disabled/conditional fields.

### REST API

- **Status**: Blocked
- **Production-ready strengths**: Admin routes use `chargeforms_manage_forms`; public routes are intentionally scoped.
- **Concerns**: Form JSON validation missing, route arg schemas missing, public tracking/payment endpoints need stronger abuse controls, list entries returns all rows.
- **v1.0 checklist**: Add schema validation, route args, rate limits, pagination, and conflict-safe saves.

### Entries

- **Status**: Needs Improvement
- **Production-ready strengths**: Custom tables, dynamic columns, export/import, CSV injection mitigation, notes, status/star, print view.
- **Concerns**: Large dataset scalability, synchronous import/export, large page class, REST all-entry response, date/time consistency.
- **v1.0 checklist**: Add paginated APIs, streaming/background exports, import limits, service extraction, and timezone tests.

### Notifications

- **Status**: Needs Improvement
- **Production-ready strengths**: Basic owner notification and mail failure logging exist.
- **Concerns**: No queue/retry, limited templating/routing, plain-text-only, no delivery status per entry.
- **v1.0 checklist**: Add notification templates, retry queue, test email, entry delivery logs, and failure admin notices.

### Uploads

- **Status**: Needs Improvement
- **Production-ready strengths**: Uses WordPress upload APIs, validates size/type, denies dangerous extensions, handles signatures as files.
- **Concerns**: Needs stricter allowlist/privacy, SVG policy, protected downloads, retention/deletion model.
- **v1.0 checklist**: Add private upload mode, signed download, MIME allowlists, and retention settings.

### Autosave, History, Undo, Redo

- **Status**: Autosave Blocked; History/Undo/Redo Needs Improvement
- **Production-ready strengths**: Local draft persistence and in-session history exist.
- **Concerns**: Silent restore, unlimited snapshots, no cross-tab conflict model.
- **v1.0 checklist**: Add restore prompt, history cap, revision conflict warnings, and storage quota UX.

### Keyboard Navigation and Accessibility

- **Status**: Blocked for v1.0
- **Production-ready strengths**: Some keyboard shortcuts and focus movement exist.
- **Concerns**: Incomplete DnD parity, insufficient ARIA/focus patterns, no formal audit.
- **v1.0 checklist**: Run WCAG audit, keyboard authoring parity, screen-reader pass, and public-form validation/focus patterns.

### Performance

- **Status**: Needs Improvement
- **Production-ready strengths**: Custom tables, indexed common entry columns, scoped conditional context, no EAV field storage.
- **Concerns**: Full JSON documents, repeated recursive tree scans, full history snapshots, synchronous exports/imports/migrations, report aggregation costs.
- **v1.0 checklist**: Define budgets, add large-form fixtures, profile queries, cache/precompute, and move heavy work to background jobs.

### Security

- **Status**: Blocked until Critical issues close
- **Production-ready strengths**: Dedicated capability, nonces on admin-post handlers, REST permissions, submission nonce, server-side restriction/conditional/payment checks, CSV injection mitigation.
- **Concerns**: Unvalidated persistent JSON, regex ReDoS, upload privacy, raw HTML preview/content, public REST abuse, route schemas, and webhook SSRF posture need explicit limits/documentation.
- **v1.0 checklist**: Add schema validation, safe regex, upload hardening, HTML allowlists, public endpoint rate limits, and PHPCS/security CI.

### Builder Save/Load

- **Status**: Blocked
- **Production-ready strengths**: Simple REST load/save and local drafts.
- **Concerns**: Save failure UX, silent draft restore, full overwrites, no revision.
- **v1.0 checklist**: Add error states, restore modal, revision hash, and stale-save detection.

### Migration System

- **Status**: Needs Improvement
- **Production-ready strengths**: Idempotent rule migration and write-boundary migration are good design.
- **Concerns**: Synchronous all-form scan, no progress/retry UI, no validation after migration.
- **v1.0 checklist**: Add batched migrations, status reporting, dry-run/audit tool, and fixtures.

### Vue Admin

- **Status**: Needs Improvement
- **Production-ready strengths**: Bundle-existence fallback avoids blank screens; scoped styles considered.
- **Concerns**: Partial coverage only, parity drift, copy bug in delete confirmation, entry counts missing.
- **v1.0 checklist**: Decide whether Vue is v1 runtime or experimental; enforce bundle packaging; add parity tests.

### Frontend Renderer and Public JS

- **Status**: Needs Improvement
- **Production-ready strengths**: Broad renderer coverage, conditional bundle sharing, minimal dependencies, server-side rechecks.
- **Concerns**: Large PHP switch, commerce mismatch, accessibility patterns, rough input mask, mixed build model, no dedicated public JS tests.
- **v1.0 checklist**: Add renderer tests for every field, module migration plan, unified public JS build, and accessibility pass.

### Testing

- **Status**: Blocked
- **Production-ready strengths**: Conditional logic has meaningful shared tests; Playwright scripts exist.
- **Concerns**: Coverage is uneven and recent critical systems lack real Playground/browser/database verification.
- **v1.0 checklist**: Add CI with `npm run build`, JS tests, PHP tests, PHPCS, Playground Playwright, payment test-mode suite, and migration fixtures.

---

## Recommended v1.0 Production Blocker Order

1. Add server-side form/rule schema validation and evaluator safety limits.
2. Fix regex ReDoS exposure or disable advanced regex until guarded.
3. Build one authoritative commerce/payment calculator and align Stripe with visible totals.
4. Fix builder save failure handling and replace silent draft restore with user-controlled recovery.
5. Add public REST rate limits/deduping for tracking/payment endpoints.
6. Establish the Playground/Playwright regression suite for builder save/load, conditional logic, submissions, uploads, and payments.
7. Run and fix an accessibility audit across builder and frontend forms.
8. Add history caps, large-form performance budgets, and batched import/export/migration paths.

---

## Release Gate Checklist

Before ChargeForms v1.0, every item below should be green:

- [ ] REST form create/update validates form schema, field schema, settings schema, and conditional-logic schema.
- [ ] Conditional logic has depth/node/rule/action limits in save path and evaluator fallback.
- [ ] Regex operator is safe, limited, warned, or disabled by default.
- [ ] Stripe amount calculation uses the same server-side commerce model shown to visitors.
- [ ] Math/computed submitted values are recomputed server-side when stored or used.
- [ ] Builder save has robust error/retry/nonce-expired/conflict UX.
- [ ] Autosave restore requires explicit user choice.
- [ ] History is capped or patch-based and tested with large forms.
- [ ] Public tracking/payment REST endpoints have abuse controls.
- [ ] Uploads have strict allowlists and optional private/protected storage.
- [ ] HTML/rich text content is sanitized consistently before preview/render.
- [ ] Entry export/import works for large datasets without request timeouts.
- [ ] Migrations are batched/idempotent with progress/failure reporting.
- [ ] Vue admin either ships as a supported screen with parity tests or is explicitly experimental/fallback-only.
- [ ] Every field in the builder palette has verified renderer, submission, entries/export, and validation behavior.
- [ ] Builder and frontend pass keyboard-only and screen-reader accessibility checks.
- [ ] WordPress Playground end-to-end suite runs on CI or release checklist.
- [ ] `FEATURE_STATUS.md`, `CHANGELOG.md`, `readme.txt`, and compatibility docs match actual code.
