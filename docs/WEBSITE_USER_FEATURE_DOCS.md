# ChargeForms — User-Facing Feature Documentation (handoff)

Written for: another Claude agent building the chargeforms.com Docs
section. This is real, how-to documentation for end users of the plugin
— what each feature is, where to find it in wp-admin, and how to use it.
Sourced from the actual plugin code (menu structure, field types, real
gates) as of v0.239.0, not invented. Adapt tone/formatting to the site's
own docs template; the content and steps below should stay accurate to
what the plugin actually does.

Real admin menu, for consistent navigation instructions throughout:
**ChargeForms > Dashboard, Forms, New Form, Entries, Reports, Payments,
Integrations, Global Settings, Tools, Support.** A form's own Builder and
Form Settings screens open from the Forms list.

---

## 1. Getting Started

**Install & activate**
1. From your WordPress admin, go to Plugins > Add New, search
   "ChargeForms", and click Install then Activate — or upload the zip
   manually under Plugins > Add New > Upload Plugin.
2. A new **ChargeForms** menu appears in your admin sidebar.

**Build your first form**
1. Go to ChargeForms > New Form. Pick a blank form or one of 27 templates
   (16 general-purpose, free; 11 Industry Pack templates require Pro).
2. The Builder opens: drag fields from the left palette onto the canvas
   in the middle, click any field to edit its settings in the right
   panel, and click Save when done.
3. Every form gets a shortcode, shown at the top of the Builder and on
   the Forms list: `[chargeforms id="X"]`.

**Publish it**
- Paste the shortcode into any page or post's content.
- Or use the Landing Page feature (Form Settings > Confirmation Settings)
  to get a standalone, no-theme public URL for the form on its own —
  useful for a bio link, an ad, or an email campaign.
- The Forms list has a "Find shortcode location" tool that scans your
  site and tells you which pages actually use a given form.

---

## 2. The Form Builder

**Field types.** 30+ field types across several groups: standard inputs
(text, textarea, email, number, phone, address, dropdown, radio,
checkboxes, date/time, file upload), advanced (terms & conditions, GDPR
agreement, consent, reCAPTCHA/hCaptcha/Turnstile, range slider, ratings,
NPS, custom HTML, section/page breaks, hidden field), payment fields
(Payment Item, Custom Amount, Payment Method, Payment Summary — all
free), post-submission fields (Post Title, Post Content, Post Excerpt),
and a Social Media Links field (any platform, not a fixed list).

**Per-field settings**, available on most fields via the right-hand
settings panel:
- **General** — label, placeholder, required/optional, default value
  (including `{query.param_name}` to pre-fill from the page's own URL).
- **Appearance** — width, layout.
- **Validation** — built-in rules (Required, Email, Numeric, URL, Digits
  for exact digit counts on Numeric fields) each with their own custom
  error message, plus Advanced Form Validation (up to 5 field/operator/
  value conditions, All/Any matching, block-or-allow-only-if-matched).
- **Conditional Logic** — see section 3 below.
- **Advanced Options** — Read Only, Disabled, Custom Attributes, HTML ID
  Override, Tooltip (announced to screen readers, not just a hover
  title).
- **Accessibility** — labels, ARIA wiring.
- **Developer** — raw field id/name for anyone integrating externally.

**Multi-step forms.** Add a Page Break field anywhere to split a form
into steps; visitors see a progress bar and each step validates before
they can continue.

**Reordering & editing shortcuts.** Right-click any field on the canvas
for Move Up / Move Down / Duplicate / Delete. Fields and rules can also
be reordered with the keyboard. Copy/paste and multi-select work across
the canvas.

**Per-form Custom CSS/JS.** Form Settings > Custom CSS/JS: CSS is scoped
automatically to that form (`.chargeforms-form-{id}`), and JS is wrapped
with a ready-to-use `form` variable bound to that exact form element —
safe even with more than one copy of the same form on one page.

**Per-form layout overrides.** Form Settings > Form Layout: override the
site-wide default for Label/Help/Error Message placement, Asterisk
Position, and add an Extra Form CSS Class.

---

## 3. Conditional Logic

Show or hide any field based on another field's answer. Supports nested
**AND / OR / NOT** groups — not just a flat list of conditions, so you
can build logic like "show this field if (Country is USA AND State is
California) OR VIP is checked."

- Set it per field under that field's **Conditional Logic** tab.
- The **Rule Debugger** traces exactly why a rule did or didn't fire
  (e.g. `"f_age greater than "18" = FALSE (actual: "16")"`), useful when
  a form's logic isn't behaving as expected.
- Logic is re-evaluated server-side at submission time too, not just in
  the browser — a visitor can't bypass a hidden-field rule by editing
  the page.
- The same logic engine also powers **Conditional Confirmations** (up to
  5 extra confirmation messages/redirects per form, evaluated in order,
  first match wins) and **per-notification Conditional Logic** (send a
  specific email notification only when its own condition matches).

---

## 4. Payments (Stripe & PayPal — fully free)

Unlike most form plugins, payment processing is not a paid feature.

**Setup:** Global Settings > Payment Settings — connect your Stripe
and/or PayPal account. Then Global Settings > Payment Methods to control
which are offered.

**Payment fields** (drag onto any form, same builder as any other field):
- **Payment Item** — a fixed-price line item added to the form's total.
- **Custom Amount** — let the visitor enter their own amount, with an
  optional minimum.
- **Payment Method** — collects a real card via Stripe, or routes to
  PayPal, to charge the total the form built up.
- **Payment Summary** — a live running total shown to the visitor as
  they fill in priced fields.

**Stripe subscriptions.** Set up recurring plans (monthly/yearly), free
trials, and cancellation — all through the same Payment Method field.
A paying customer gets a self-service "Manage your subscription" link
(in their receipt email, and visible to you on the Payments page) that
opens Stripe's own hosted billing portal to update their card, view
invoices, or cancel — no admin involvement needed.

**Payment Receipt email.** Form Settings > Payment Receipt (off by
default): a separate email sent to the payer (not the site owner) after
a payment is verified, with merge tags `{payment_amount}`,
`{payment_date}`, `{payment_gateway}`, `{transaction_id}`.

**Where to see payments.** ChargeForms > Payments lists every
transaction with a brand-colored gateway badge (Stripe purple, PayPal
blue) and real status.

---

## 5. Entry Management

ChargeForms > Entries (all forms) or a form's own Entries tab.

- View, filter, search, and sort every submission.
- Mark read/unread, favorite/unfavorite, single or in bulk.
- **Trash**, not permanent delete by default — a dedicated Trash tab with
  Restore / Delete Permanently as separate, explicit actions. Trashed
  entries never count toward totals or limits.
- **Advanced Filter** — filter by any field value, favorite status, or
  read state.
- **Export** to CSV or JSON.
- **Import from CSV** (Pro) — bulk-add submissions to a form.
- Entry Detail view: full submitted data, a raw "View as JSON" toggle,
  Notes, delivery Logs, Resend Email Notification, Print, and a
  clickable IP-to-geolocation link.

---

## 6. Notifications & Confirmations

**Email Notifications** (Form Settings > Email Notifications): unlimited
notifications per form, each independently enabled/disabled, with its
own recipient (a fixed address or a form field), subject, rich-text
(HTML) message, Cc/Bcc, and file attachments (including an opt-in to
attach the visitor's own uploaded files).

- **Configure Routing** — send to a different recipient depending on
  which option a visitor picked in a Dropdown/Radio/Multiple Choice
  field, with a fallback address for anything unmatched.
- **Per-notification Conditional Logic** — gate an individual
  notification on its own rule, independent of the form's other
  notifications.
- Merge tags available in the message: `{form_title}`, `{admin_email}`,
  `{all_data}`, `{field.ID}`, plus the payment tags listed above when
  relevant.

**Confirmations** (Form Settings > Confirmation Settings): the default
message or redirect shown after submission, plus:
- **Conditional Confirmations** — up to 5 alternate confirmations, each
  gated by its own condition.
- **Query-string passing** — an opt-in setting to pass submitted field
  values through to a redirect confirmation's URL.
- **Landing Page** — a standalone public URL for the form alone.

---

## 7. Email Delivery (Native SMTP)

Global Settings > Email > Email Delivery.

Connect Gmail, Microsoft 365, Amazon SES, SendGrid, Mailgun, Brevo,
Postmark, Zoho, or any custom SMTP server. Once connected, **every**
email WordPress sends — not just ChargeForms' own — routes through it
automatically.

- Credentials are encrypted at rest.
- **Send Test Email** gives an honest, specific failure reason
  (authentication failed, connection refused, timeout, TLS failure —
  never a bare "SMTP Error").
- A full delivery log, click-to-expand for recipient/subject/connection/
  provider/timestamp/failure detail.
- **Free:** 1 connection, fully functional. **Pro:** connect more than
  one at once (e.g. a separate connection for receipts).

**Email Summaries** (Global Settings > Email > Email Summaries): an
optional weekly digest email with submission counts and revenue for the
week, only sent when there's actually something to report.

---

## 8. Integrations

ChargeForms > Integrations — a searchable, filterable grid.

**Direct integrations** (each with real API calls and a "test before you
save" connection check, global default plus a per-form override):
Slack, Discord, Telegram, Notion, Mailchimp, HubSpot, Google Sheets.

**Webhook** — send every submission as JSON to any endpoint (Zapier,
Make, n8n, or your own server). Includes automatic retry (3 attempts, 5
minutes apart) if the destination is briefly unreachable.

**Integration Failure Notification** (Global Settings > Email >
Integration Failure): get emailed when an integration fails to deliver,
with the entry id and error — always available, no license needed.

**Roadmap cards** shown in the grid but not yet built (so you can see
what's coming): ActiveCampaign, Constant Contact, GetResponse,
ConvertKit, Drip, Pipedrive, Salesforce, Trello, Zoom, Google Calendar,
Campaign Monitor.

---

## 9. Security & Spam Protection

Global Settings > Security, plus Miscellaneous:

- **Honeypot** — invisible-to-humans spam trap, on by default.
- **reCAPTCHA / hCaptcha / Cloudflare Turnstile** — pick one, add your
  site/secret keys, and add the matching field to any form.
- **Double opt-in** — require email confirmation before a submission
  counts.
- **IP-based and keyword-based restriction** — block a form from
  specific IPs, or reject any submission containing a banned word,
  with a custom block message.
- **Disposable email blocking** — reject submissions using a known
  temporary-inbox domain (mailinator, 10minutemail, etc.).
- **Delete Entry Data** (compliance) — wipe submitted values immediately
  after notifications/integrations run, keeping the entry row for
  counting only, for sites that don't want to retain personal data.
- File uploads are stored outside the public uploads folder and served
  through an authenticated route, not a guessable direct URL.

---

## 10. Save & Resume

Global Settings > Advanced > Save & Resume: turn on the underlying
engine (autosave, a resume link emailed to the visitor, automatic
cleanup) — this part is free for everyone. Adding the actual **Save &
Resume button field** to a form is a Pro feature; a form built with it
while licensed keeps working even if the license later lapses.

---

## 11. Reports

ChargeForms > Reports: Key Metrics (Submissions, Form Views, Conversion
Rate, Revenue), a date-range picker (including Last 3/6 months, Last
Year), Field Analytics (every chartable field on a form shown as its own
card), Device and Browser Breakdown, Top Performing Forms, and an
Integration Deliveries chart (daily success/failure per integration).

---

## 12. Global Settings reference

Global Settings is organized into: **General** (Layout, Validation
Messages, Style Template, Miscellaneous), **Payment** (Payment Settings,
Payment Methods), **Security** (reCAPTCHA, hCaptcha, Turnstile,
CleanTalk), **Email** (Email Delivery, Email Summaries, Integration
Failure, Double Opt-in), **Advanced** (Permissions, Save & Resume, MCP
Server, Address Autocomplete, Configure Integrations), and **License**.

**Address Autocomplete** — type-ahead address suggestions (free
OpenStreetMap Nominatim, or Google Maps Places with your own API key)
that auto-fill city/state/zip/country, with optional "Use my location"
geolocation and a map preview. Site-wide default, with a per-field
override in the Builder.

**MCP Server** — exposes ChargeForms to AI agent tools (create/update
forms, list entries, check stats) via the Model Context Protocol, for
sites that want an AI assistant to manage forms directly.

---

## 13. License & Pro

Global Settings > License. Paste a key, click Activate. A license does
exactly two things:
1. Unlocks 4 specific features: CSV Entry Import, Industry Pack
   templates, the Save & Resume button field, and multiple SMTP
   connections (see the in-app "What Pro adds" card for the current
   list — it's kept deliberately short and in sync with what's actually
   gated in the code).
2. Raises how many sites one key can be active on (Single Site / Agency
   / Unlimited).

Everything else — core form-building, conditional logic, multi-step
forms, Stripe/PayPal payments and subscriptions, entry management, SMTP
(1 connection), all 7 direct integrations plus Webhook, and every spam-
protection tool — is unconditionally free, no time limit, no submission
cap.

---

## 14. Elementor support

If Elementor is active, ChargeForms' widget goes beyond "pick a form
from a dropdown": a full Style tab lets you restyle Title & Description,
the Form Container, Labels, Inputs & Textarea (including focus states),
Placeholder text, Radio & Checkbox, the Submit Button (including hover),
Success Message, and Error Messages — all from inside the Elementor
editor. Field logic itself still lives in the ChargeForms Builder (a
direct "Edit Form" link is provided in the widget panel).

---

## Guardrails for whoever writes the published docs pages

- Don't document "conversational forms" or "AI form generation" as
  shipped — both are `readme.txt`'s explicit *planned for future
  releases*, not live.
- Don't imply payments require Pro anywhere — they're unconditionally
  free (a real bug to this effect existed briefly in the code and was
  fixed in v0.239.0; don't reintroduce the confusion in docs copy).
- Keep the "What's Pro" list here in lockstep with `readme.txt`'s Pro
  section and the in-app License screen — if a future release adds or
  removes a gate, this doc (and the pricing content doc) need the same
  update, not just the code.
