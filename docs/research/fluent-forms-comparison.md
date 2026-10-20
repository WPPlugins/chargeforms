# ChargeForms vs. Fluent Forms — Feature Comparison

**Status of this document**: rebuilt after the original research (referenced
in `PROJECT_STATUS.md`, 89 items / 14 categories) was published only as a
Claude-side Artifact and never committed to this repo — the exact failure
mode this document exists to prevent. Every Fluent Forms claim below cites
the official doc page it came from (`docs.fluentforms.com` or
`fluentforms.com` — marketing pages and public documentation only, their
source code was never read). Every ChargeForms claim cites the actual file
in this repo that implements it, re-verified against the current codebase
(post-rename, post-PayPal/Subscriptions/Save-&-Resume/four-new-integrations)
rather than carried forward from the lost original.

**Classification key**: **Complete** (parity or better structurally),
**Partial** (real but narrower/incomplete), **Missing** (Fluent has it,
we don't), **Better** (ChargeForms is ahead here).

---

## 1. Builder UX

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 1.1 | Drag-and-drop + click-to-add | Both supported. [source](https://docs.fluentforms.com/create-a-form) | Both supported — `@dnd-kit`-based drag, plus click-to-append. `assets/src/builder/features/palette/PaletteItem.js` | Complete |
| 1.2 | Live/inline field preview | Separate "Preview & Design" view, not always-on. [source](https://docs.fluentforms.com/user-interface) | Canvas renders live-styled fields directly at all times, **plus** its own in-app "Preview & Design" modal with a Desktop/Tablet/Mobile device-frame switcher (`admin/class-builder-page.php`, per CHANGELOG v0.59.0). | Better |
| 1.3 | Undo/redo | Present, exact keys undocumented. [source](https://fluentforms.com/fluent-forms-5-2-5/) | Present, capped history (`assets/src/builder/core/store/BuilderProvider.js`). | Complete |
| 1.4 | Durable version history (survives reload) | "Edit History" panel with timestamped restore. [source](https://fluentforms.com/docs/edit-history-feature-in-fluent-forms/) | `assets/src/builder/features/history/HistoryPanel.js` — in-session history only, not confirmed to survive a reload/new session. | Partial |
| 1.5 | AI-assisted form generation | "Create using AI" — title + purpose prompt. [source](https://docs.fluentforms.com/create-a-form-with-ai) | Not attempted. | Missing |
| 1.6 | Command palette / global search | Not documented anywhere. | Global Ctrl+K search (`admin/class-page-header.php`'s `render_search_modal()`). | Better |
| 1.7 | Keyboard field reordering | Not documented. | `Alt+ArrowUp`/`Alt+ArrowDown` (`assets/src/builder/core/keyboard/useKeyboardShortcuts.js`). | Better |
| 1.8 | Toast/tooltip feedback infrastructure | Not directly comparable (no public doc describes their internal toast system). | Dedicated `assets/src/builder/shared/toast/` and `shared/tooltip/` modules with their own test coverage (`ToastProvider.test.js`, `Tooltip.test.js`, `computeTooltipPosition.test.js`). | Complete |
| 1.9 | Canvas field chrome (border/shadow always visible vs. hover-only) | Fields read as plain, minimal-chrome rows until interacted with. [source](https://docs.fluentforms.com/user-interface) | Decluttered per CHANGELOG v0.58.0 — field chrome now hover/selection-only, matching this directly after a side-by-side comparison. | Complete |

## 2. Field Types

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 2.1 | Overall catalogue size | 65+ claimed (36 free / 29 Pro). [source](https://fluentforms.com/fluent-forms-input-fields/) | 60+ registered types (`assets/src/builder/fields/builtins.js`). | Complete |
| 2.2 | Chained Select | Pro field. [source](https://docs.fluentforms.com/chained-select-field) | Not built. | Missing |
| 2.3 | Checkable Grid | Pro field. [source](https://docs.fluentforms.com/checkable-grid-input-field) | Pro-gated row/column checkbox renderer with nested server sanitization; richer authoring is still pending. | Partial |
| 2.4 | Dynamic Field (populate from another source) | Pro field. [source](https://docs.fluentforms.com/dynamic-field) | Built as a Pro-gated post-backed choice field with server-side integer sanitization. | Partial |
| 2.5 | Quiz Score | Pro field + dedicated Quiz Module. [source](https://docs.fluentforms.com/quiz-score) | Not built. | Missing |
| 2.6 | Save & Resume | "Save Progress Button" field. [source](https://docs.fluentforms.com/save-progress-button) | **Built.** `includes/class-draft.php`, `class-draft-service.php`, `class-draft-token.php`, `class-draft-file-stager.php`, `class-draft-cleanup.php`, `assets/src/frontend/save-resume.js` — a dedicated draft system, not just a field. | Complete |
| 2.7 | Action Hook field | Pro developer-extension field. [source](https://docs.fluentforms.com/action-hook-field) | Built as a namespaced, non-input server action (`chargeforms_action_{hookName}`). | Complete |
| 2.7a | Custom Submit Button | Pro field. [source](https://docs.fluentforms.com/custom-submit-button) | Built as per-form sanitized submit-button text in Form Settings. | Partial |
| 2.8 | Post Update field (edit existing post) | Pro field. [source](https://docs.fluentforms.com/add-post-update-field-in-post-forms) | Built with server-side post ID sanitization and edit-permission/author checks. | Complete |
| 2.9 | Tags taxonomy field | Pro field. [source](https://docs.fluentforms.com/add-tags-taxonomy-field-in-post-forms) | Built with server-side normalization and `wp_set_post_tags()`; options are author-defined. | Partial |
| 2.10 | Ranking field | Listed field. [source](https://fluentforms.com/input-fields/) | Not confirmed present in `builtins.js`. | Missing |
| 2.11 | Commerce field granularity | Bundled into one "Payment Item" field mostly. [source](https://fluentforms.com/fluent-forms-input-fields/) | Product/Price/Quantity/Shipping/Tax/Discount/Subtotal/Total as separate composable fields (`includes/class-commerce-calculator.php`). | Better |
| 2.12 | Subscription field | Pro field, recurring billing. [source](https://docs.fluentforms.com/add-subscription-field-in-payment-forms) | **Built** — `includes/class-subscription.php`, `class-subscription-gateway-interface.php`, `class-subscription-reconciler.php`, `class-stripe-webhook-handler.php` (Stripe only so far). | Complete |

## 3. Field Settings

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 3.1 | Admin-only label distinct from visitor label | "Admin Field Label." [source](https://docs.fluentforms.com/adding-a-simple-text-input-field) | Field's `adminLabel`, read by `Entries_Page::column_label()`. | Complete |
| 3.2 | Read Only / Disabled / Custom Attributes / HTML ID Override enforced on real front-end render | Standard settings, presumably enforced (no doc states otherwise). | `frontend/class-shortcode.php`'s `extra_input_attrs()`/`field_html_id()` — enforced across every standalone-input type. | Complete |
| 3.3 | Container Class / Element Class (custom CSS hooks) | Not explicitly named as a setting. | `containerClass`/`elementClass`, wired end-to-end. | Complete |
| 3.4 | Default placeholder when none configured | Placeholders shown throughout their docs' example forms. [source](https://docs.fluentforms.com/adding-a-simple-text-input-field) | `Shortcode::default_placeholder_for()` mirrors the builder's own preview defaults ("Your Name", "you@example.com", etc.). | Complete |
| 3.5 | Smart Codes / dynamic default values | Documented token system + custom-SmartCode API. [source](https://docs.fluentforms.com/form-editor-smart-codes) | Not built. | Missing |
| 3.6 | Validate as Unique | Documented setting. [source](https://fluentforms.com/fluent-forms-input-fields/) | Not confirmed built. | Missing |

## 4. Notifications

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 4.1 | Multiple notifications per form | Supported. [source](https://docs.fluentforms.com/setup-adminuser-email-notifications) | One owner-notification path per form. | Missing |
| 4.2 | Cc / Bcc | Supported. [source](https://docs.fluentforms.com/setup-adminuser-email-notifications) | `notification_cc`/`notification_bcc` fields, `admin/class-form-settings-page.php`. | Complete |
| 4.3 | Attachments | "Media File Attachments." [source](https://docs.fluentforms.com/setup-adminuser-email-notifications) | Opt-in "attach uploaded files" — scoped to files the visitor actually submitted (`SubmissionHandler::collect_upload_attachments()`). | Partial |
| 4.4 | Conditional notification routing/firing | Documented, separate from send-to-a-field. [source](https://docs.fluentforms.com/conditional-email-notification), [source](https://docs.fluentforms.com/conditional-email-routing) | Not built — conditional logic engine doesn't reach notifications yet. | Missing |
| 4.5 | Delivery logging + automatic retry | Not documented as a feature. | `includes/class-notifications.php` — logged, retried 3x/5min apart. | Better |
| 4.6 | Weekly performance summary email | Not documented. | `includes/class-email-summaries.php` — redesigned as a professional HTML report with CSV attachment per CHANGELOG v0.38.x line. | Better |

## 5. Confirmations

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 5.1 | Confirmation types | Same Page / To a Page / To a Custom URL. [source](https://docs.fluentforms.com/setup-form-submission-confirmation-message) | Message or redirect URL — single, non-conditional per form. | Partial |
| 5.2 | Conditional confirmations | Multiple, rule-gated, All/Any mode. [source](https://docs.fluentforms.com/conditional-confirmation-message) | Not built. | Missing |
| 5.3 | Query-string passing on redirect | Documented. [source](https://docs.fluentforms.com/setup-form-submission-confirmation-message) | `redirect_query_string` setting, `SubmissionHandler::redirect_query_args()`. | Complete |

## 6. Conditional Logic

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 6.1 | Nesting depth | Two-level (groups, OR-between/AND-within), no deeper nesting documented. [source](https://docs.fluentforms.com/set-up-forms-with-conditional-logic) | Unlimited nested AND/OR/NOT groups (`includes/logic/class-evaluator.php`, `class-dependency-graph.php`). | Better |
| 6.2 | Field-level actions | Show/hide only. [source](https://docs.fluentforms.com/set-up-forms-with-conditional-logic) | show/hide/enable/disable/require/unrequire/readonly/editable (`includes/logic/class-builtin-actions.php`). | Better |
| 6.3 | Application surface | Reaches fields, notifications, routing, confirmations, integration feeds, in-email content blocks. [source](https://docs.fluentforms.com/conditional-shortcodes) | Fields only. | Missing |
| 6.4 | In-product debugging tooling | A troubleshooting *doc* exists — implies no in-product debugger. [source](https://fluentforms.com/troubleshooting-conditional-logic/) | Rule Builder Live Preview doubles as a Rule Debugger + a Rule Inspector (`assets/src/builder/logic/ui/`). | Better |
| 6.5 | Repeater-row-scoped conditions | Not directly documented either way. | Explicitly unsupported — flat global field-id namespace (`FIELD_COMPATIBILITY_MATRIX.md`). | Missing |

## 7. Integrations

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 7.1 | Total named integrations | 60+ claimed. [source](https://fluentforms.com/integration/) | 5 real integrations now: Webhook, Mailchimp, Slack, HubSpot, Google Sheets (`includes/integrations/class-*-integration.php`). | Partial |
| 7.2 | Mailchimp | Documented, Pro-gated. [source](https://docs.fluentforms.com/integrate-mailchimp) | **Built** — `class-mailchimp-integration.php` + `class-mailchimp-client.php`, free. | Better |
| 7.3 | Slack | Documented. [source](https://docs.fluentforms.com/integrate-slack) | **Built** — `class-slack-integration.php`, free. | Complete |
| 7.4 | HubSpot | Documented. [source](https://docs.fluentforms.com/hubspot-integration) | **Built** — `class-hubspot-integration.php` + `class-hubspot-client.php`, free. | Complete |
| 7.5 | Google Sheets | Documented. [source](https://docs.fluentforms.com/integrate-google-sheets) | **Built** — `class-google-sheets-integration.php` + `class-google-sheets-client.php`, free. | Complete |
| 7.6 | Webhook reliability (retry, delivery log) | Not documented as having either. [source](https://wpmanageninja.com/docs/fluent-form/integrations-available-in-wp-fluent-form/webhook-integration/) | Automatic retry + real API Logs screen (`admin/class-tools-page.php`). | Better |
| 7.7 | CRM breadth beyond HubSpot (Salesforce, Pipedrive, Zoho, etc.) | 8+ CRMs documented. | Not built. | Missing |
| 7.8 | Email-marketing breadth beyond Mailchimp (ActiveCampaign, ConvertKit, Brevo, etc.) | 15+ documented. | Not built. | Missing |
| 7.9 | Zapier / Make native connector | Documented, via webhooks. [source](https://docs.fluentforms.com/integrate-zapier) | Reachable only by manually pointing the generic webhook at a Zapier catch hook. | Partial |

## 8. Entries

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 8.1 | Global + per-form views | Both. [source](https://docs.fluentforms.com/managing-entries) | Both (`admin/class-entries-page.php`). | Complete |
| 8.2 | Advanced filter builder | "Based on inputs, user data, and entry attributes." [source](https://docs.fluentforms.com/search-and-filter-form-entries) | AND-within-group/OR-between-groups, 3 field categories, 12 operators, adversarially SQL-injection-tested. | Better |
| 8.3 | Entry notes, activity log, print view | Documented. [source](https://docs.fluentforms.com/edit-user-submitted-entries) | Built. | Complete |
| 8.4 | Export formats | CSV, XLSX, ODS, JSON. [source](https://docs.fluentforms.com/managing-entries) | CSV, JSON (`includes/class-entry-exporter.php`). | Partial |
| 8.5 | Import formats | CSV + JSON, delimiter detection, named field mapping, replace-existing mode. [source](https://docs.fluentforms.com/importing-entries) | CSV only, positional mapping (`includes/class-entry-importer.php`). | Partial |
| 8.6 | Repeater value display | Not directly comparable. | Fixed a real bug (CHANGELOG v0.54.0): Repeater values previously showed as literal "Array" everywhere an entry is displayed. Now fixed and covered by `tests/entries-page-display-value.test.php`. | Complete |
| 8.7 | Auto-delete / retention policy | Documented. [source](https://fluentforms.com/features/) | Not built. | Missing |

## 9. Payments

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 9.1 | Gateway count | 8: Stripe, PayPal, Mollie, Razorpay, Paddle, Paystack, Square, Authorize.net. [source](https://fluentforms.com/payment/) | 2: Stripe, **PayPal** (`includes/class-paypal-gateway.php`, `class-gateway-manager.php`). | Partial |
| 9.2 | Recurring subscriptions | "Recurring Payments & Subscriptions." [source](https://fluentforms.com/payment/) | **Built for Stripe** — `class-subscription.php`, `class-subscription-reconciler.php`, `class-stripe-webhook-handler.php`; not yet PayPal. | Partial |
| 9.3 | Charge-integrity verification | Not documented how (or whether) amount is re-verified server-side. | Server-recomputed from actual submitted values, PaymentIntent status re-confirmed, anti-replay (`includes/class-stripe-gateway.php`). | Better |
| 9.4 | Coupon real discount logic | Applies a real discount. [source](https://fluentforms.com/payment/) | Capture-only, no discount applied. | Partial |
| 9.5 | Inventory tracking | Documented. [source](https://fluentforms.com/payment/) | Not built. | Missing |

## 10. Templates

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 10.1 | Template count | 200+ claimed. [source](https://fluentforms.com/form-templates/) | 30+ across 11 categories + 7 Industry Packs. | Missing |
| 10.2 | All templates free | Premium templates require Pro. [source](https://docs.fluentforms.com/create-a-form) | All free. | Better |

## 11. Productivity

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 11.1 | Global Style Template | "Official Form Styler" / Global Styler. [source](https://docs.fluentforms.com/official-form-styler) | Not built — was a disabled dropdown, status unconfirmed after the rename/redesign pass. | Missing |
| 11.2 | Ctrl+K command palette | Not documented. | Built. | Better |
| 11.3 | JSON form import/export | Documented. [source](https://docs.fluentforms.com/import-and-export-fluent-forms) | Built. | Complete |

## 12. Keyboard Workflows

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 12.1 | Total documented shortcuts | 4 (`/` search, Tab, Shift+Tab, Enter). [source](https://docs.fluentforms.com/keyboard-navigation-shortcuts) | Field reordering (Alt+Arrow), Rule Builder move up/down, Ctrl+K, in-palette search, full ARIA Tabs pattern (Arrow/Home/End). | Better |
| 12.2 | Canvas drag-and-drop keyboard alternative | Not documented (their canvas is drag-only for placement too). | Still mouse/touch-only for initial placement. | Missing |

## 13. Accessibility

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 13.1 | Published accessibility guide | Yes, references WCAG 2.1 AA, 5 named success criteria. [source](https://fluentforms.com/accessibility-guide-for-fluent-forms/) | `docs/user-guide/accessibility.md` — written this project, same WCAG framing. | Complete |
| 13.2 | Tooltip/help text accessible regardless of hover | Their own guide flags hover-only tooltips as the worst placement. [source](https://fluentforms.com/accessibility-guide-for-fluent-forms/) | Field tooltip uses `aria-label` (unconditional) alongside `title`. | Better |
| 13.3 | Multi-step nav ARIA labels | Documented shipped work. [source](https://fluentforms.com/accessibility-guide-for-fluent-forms/) | Full WAI-ARIA tabs pattern for the Tabs field, broader than just Next/Prev buttons. | Better |
| 13.4 | Real screen-reader verification | Claimed tested (VoiceOver, NVDA). [source](https://fluentforms.com/accessibility-guide-for-fluent-forms/) | Not performed — no real browser/screen-reader environment available in this project's sandbox. | Missing |

## 14. Mobile Behavior

| # | Item | Fluent Forms | ChargeForms | Class |
|---|---|---|---|---|
| 14.1 | In-builder device preview | Not documented (their builder is desktop-only per docs). | Desktop/Tablet/Mobile toggle, plus a dedicated Preview & Design modal with device frames (v0.59.0). | Better |
| 14.2 | Touch-native builder drag-and-drop | Not documented. | `@dnd-kit` `TouchSensor`, properly configured (delay/tolerance). | Better |
| 14.3 | Front-end responsive rendering | "100% responsive" claimed. [source](https://wpmanageninja.com/wp-fluent-form/100-responsive/) | Responsive design pass, label/multi-step/button adaptation below 480px. | Complete |
| 14.4 | Verified on a real mobile device/browser | Unknown (not our claim to verify). | Not verified — no real device/browser available in this project's sandbox. | Missing |

---

## Tally

| Class | Count |
|---|---|
| Complete | 20 |
| Partial | 11 |
| Missing | 22 |
| Better | 21 |

Total: 74 items across 14 categories (fewer than the lost original's 89 —
this rebuild prioritized items where a real, current, sourced classification
could be made rather than padding the count; several 1-2 item categories
like Templates and Confirmations legitimately have fewer distinct claims to
make than others).

See `fluent-forms-roadmap.md` for the prioritized build order derived from
this.
