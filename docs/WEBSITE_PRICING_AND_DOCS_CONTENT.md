# ChargeForms — Website Pricing & Docs Content (handoff)

Written for: another Claude agent building/updating the chargeforms.com
marketing site (pricing page + docs section). Everything below is sourced
directly from the plugin's real code and `readme.txt` as of v0.239.0 — not
invented. Where a real number (price, exact plan name) doesn't exist in
the codebase, it's marked `[FILL IN]` rather than guessed — the pricing
backend/checkout lives outside this repo.

Source of truth if this ever needs re-verifying: `readme.txt` (Description
+ Pro section), `admin/class-license-page.php`'s `render_what_pro_adds()`
(the in-app "What Pro adds" card — the single authoritative list of real
gates), and `docs/FLUENT_PRO_FEATURE_MATRIX.md`.

---

## 1. Pricing page content

### Headline / positioning

ChargeForms is a free, drag-and-drop WordPress form builder. Unlike most
"freemium" form plugins, payments are NOT a paywalled feature — Stripe
and PayPal, including recurring Stripe subscriptions, work on the free
plan with no submission cap and no time limit.

Suggested one-line positioning: **"Free for real form-building — including
payments. Pro is a handful of convenience upgrades, not a paywall."**

### Free plan — full feature list (verbatim from readme.txt, verified against code)

- Drag-and-drop form builder with 30+ field types (text, address, ratings,
  file upload, and more)
- Conditional logic — show/hide fields based on other answers, with
  nested AND/OR/NOT groups (ahead of Fluent Forms' own free tier, which
  has no nested groups)
- Multi-step forms with a progress bar and per-step validation
- **Stripe and PayPal payments** — including Stripe recurring
  subscriptions (monthly/yearly plans, free trials, cancellation),
  Payment Item, Custom Amount, Payment Method, and Payment Summary
  fields. Fully free, no submission or revenue cap.
- Entry management dashboard — view, edit, filter, export, and manage
  every submission from wp-admin
- Email notifications on new submissions, with delivery logging and
  automatic retry
- Native SMTP email delivery — connect Gmail, Microsoft 365, Amazon SES,
  SendGrid, Mailgun, Brevo, Postmark, Zoho, or any custom SMTP server;
  encrypted credentials, real test-email sending, full delivery log
  (1 connection free)
- Webhook integration — send every submission as JSON to Zapier, Make,
  n8n, or your own endpoint
- Direct integrations: Slack, Discord, Telegram, Notion, Mailchimp,
  HubSpot, Google Sheets — each with real API calls and a "test before
  you save" connection check
- Honeypot spam protection, reCAPTCHA / hCaptcha / Cloudflare Turnstile,
  double opt-in
- Lightweight front-end rendering — visitors never load an admin-sized
  JS bundle

### Pro plan — the actual 4 gates (nothing more, nothing invented)

Every item below corresponds to a real `Settings::has_pro()` check in the
codebase — this list is intentionally short:

1. **CSV Entry Import** — bulk-add submissions to a form from a CSV file.
2. **Industry Pack form templates** — curated template sets for Real
   Estate, Healthcare, Education, Legal, Restaurant, Events, and
   Non-profit. Every general-purpose template stays free (16 of 27
   templates).
3. **Save & Resume button field** — the front-end field a visitor clicks
   to save partial progress and finish later from an emailed link. The
   underlying save/resume engine (draft storage, tokens, cleanup) already
   runs free for everyone — only the button field itself is Pro.
4. **Multiple SMTP connections** — connect more than one email service at
   once (e.g. one for notifications, a separate one for receipts). One
   fully-functional SMTP connection is always free.

A Pro license also raises how many sites a single key can be active on:
Single Site / Agency / Unlimited. `[FILL IN: exact per-tier site counts
and prices — set in the external billing/license backend, not in the
plugin codebase]`.

### Suggested pricing table structure

| | Free | Pro |
|---|---|---|
| Price | $0 forever | `[FILL IN]` |
| Sites | 1 | Single Site: 1 · Agency: `[FILL IN]` · Unlimited: unlimited |
| Form builder, 30+ fields | ✓ | ✓ |
| Conditional logic (nested AND/OR/NOT) | ✓ | ✓ |
| Multi-step forms | ✓ | ✓ |
| Stripe & PayPal payments + subscriptions | ✓ | ✓ |
| Entry management, export | ✓ | ✓ |
| SMTP email delivery | 1 connection | Unlimited connections |
| Webhook + 7 direct integrations | ✓ | ✓ |
| Spam protection (honeypot/captcha) | ✓ | ✓ |
| CSV entry import | — | ✓ |
| Industry Pack templates | — | ✓ |
| Save & Resume (front-end field) | — | ✓ |

### FAQ items worth adding to the pricing page

- **"Is payment processing really free?"** — Yes. Stripe, PayPal, and
  Stripe recurring subscriptions all work on the free plan with no
  revenue share, no submission cap, and no time limit.
- **"What does a license actually unlock?"** — Four specific features
  (listed above) plus how many sites one key can run on. It's not a
  feature-crippled free tier — every core form-building, payment, and
  logic capability is unconditionally free.
- **"Does upgrading later keep my existing forms working?"** — Yes. A
  form already using a Pro field (e.g. Save & Resume) before a license
  lapses keeps working; only *adding* one of the 4 gated things to a form
  that doesn't already have it requires an active license.

---

## 2. Docs section content outline

Suggested top-level docs structure, with what each page should cover
(sourced from the plugin's real feature set — write full prose per page
based on this outline, don't publish the outline itself as the page):

### Getting Started
- Install & activate (from WordPress.org directory or manual zip upload)
- Build your first form: drag fields onto the canvas, save, get the
  `[chargeforms id="X"]` shortcode
- Embed the shortcode in any page/post, or use the standalone Landing
  Page URL for a no-theme, shareable form link

### Building Forms
- Field types reference (30+ types: text, address, ratings, file upload,
  signature, range slider, NPS, terms/GDPR/consent, hidden fields, etc.)
- Multi-step forms & progress bar
- Conditional Logic — nested AND/OR/NOT groups, the Rule Inspector/
  Debugger
- Per-field settings: Read Only, Disabled, Tooltip, Custom Attributes,
  HTML ID Override
- Form-level Custom CSS/JS (scoped per form, auto-wired `form` JS
  variable)
- Save & Resume (Pro): turning on the engine (free) vs. adding the
  button field (Pro)

### Payments
- Connecting Stripe / connecting PayPal
- Payment Item, Custom Amount, Payment Method, Payment Summary fields
- Stripe recurring subscriptions: plans, free trials, cancellation,
  the customer's self-service "Manage your subscription" portal link
- Payment Receipt emails (separate from the owner notification, sent to
  the payer)

### Notifications & Confirmations
- Multiple email notifications per form, with Cc/Bcc/attachments
- Conditional Logic on individual notifications
- Configure Routing (recipient depends on a field's answer)
- Confirmations: message vs. redirect, Conditional Confirmations,
  query-string passing

### Entries
- The Entries dashboard: filter, search, favorite, trash/restore
- Bulk actions
- CSV/JSON export
- Advanced Filter

### Email Delivery (SMTP)
- Connecting Gmail / Microsoft 365 / Amazon SES / SendGrid / Mailgun /
  Brevo / Postmark / Zoho / custom SMTP
- Test-email sending & the delivery log
- Multiple connections (Pro)

### Integrations
- Webhook (Zapier/Make/n8n/custom endpoint)
- Slack, Discord, Telegram, Notion, Mailchimp, HubSpot, Google Sheets —
  one page per integration: what it needs (token/webhook URL/etc.), what
  it sends, how to test it

### Security & Spam Protection
- Honeypot (on by default)
- reCAPTCHA / hCaptcha / Cloudflare Turnstile setup
- Double opt-in
- IP-based and keyword-based submission restriction
- Disposable email blocking

### Templates
- 27 templates, 16 free / general-purpose, 11 Industry Pack (Pro)

### License & Pro
- Activating/deactivating a license key
- What Pro unlocks (the 4-item list above — keep this page in lockstep
  with the pricing page and the in-app License screen; don't let it drift)
- Single Site / Agency / Unlimited plans

### Developer / Advanced
- REST API reference (`chargeforms/v1`)
- MCP server / tools (for AI-agent integration)
- Elementor widget + style panel

---

## 3. Things NOT to claim on the website (guardrails for whoever writes this)

- Don't say "conversational forms" or "AI form generation" as shipped —
  both are listed as *planned for future releases* in `readme.txt`, not
  live features.
- Don't list CRM/marketing-platform integrations beyond the 7 named above
  (Slack, Discord, Telegram, Notion, Mailchimp, HubSpot, Google Sheets)
  plus generic Webhook — anything else (Zapier/Make/n8n are reached via
  the generic Webhook, not a dedicated native integration) is not built.
- Don't invent specific Pro-tier prices or exact Agency-tier site counts
  — those live in the external billing system, not this repo; get them
  from whoever owns chargeforms.com's checkout before publishing.
