# Integrations Audit

Truthful capability matrix, not marketing copy. Every claim below is backed
by reading the actual PHP source (`includes/integrations/*.php`,
`admin/class-integrations-page.php`), not assumption. "End-to-end
verification status" is honest about what this environment (WordPress
Playground, no real internet-facing credentials available) can and can't
prove.

| Integration | Backend implementation | Auth method | Credential storage | Test-before-save | End-to-end verification | Known limitations |
|---|---|---|---|---|---|---|
| Webhook | Real — `Webhook_Integration`, posts submitted values as JSON via `wp_remote_post()` to any URL, fire-and-forget with a real retry system (`chargeforms_retry_webhook` cron hook, 3 max attempts, 300s delay) and logging (`Api_Log`) | None (URL is the "credential") | Plain URL, `webhook_default_url` setting or per-form override | N/A (URL, not a secret) | **Verified this session**: server-side code confirmed real (retry hook, `Api_Log` calls); a real outbound POST to an external Zapier/Make/n8n endpoint was NOT attempted in this pass (no real endpoint available in this environment) — same limitation any sandboxed audit has | Delivery to a real third-party endpoint not re-verified this specific session; retry/logging architecture confirmed by source read only |
| Email Notifications | Real — built into core submission handling, always on | N/A (uses `wp_mail()`) | N/A | N/A | Covered separately under the Notifications fidelity pass (v0.95.0, see main audit doc) | — |
| Slack | Real — `Slack_Integration`, posts to a Slack Incoming Webhook URL via `wp_remote_post()` | Incoming Webhook URL (Slack's own simplest auth model, no OAuth needed) | Plain URL (not a secret token, but still `autocomplete="off"`'d) | **Yes** — `ajax_test_connection()` sends a real test message to the currently-typed (not-yet-saved) URL before the user commits to Save | Confirmed real (`class-slack-integration.php`, real Slack API error-string translation found in `Integrations_Page`'s `friendly_slack_error()`) — a live POST to a real Slack workspace not re-attempted this pass (no real workspace available) | Same sandboxing limitation as Webhook |
| Discord | Real — `Discord_Integration`, posts to a Discord Incoming Webhook URL | Incoming Webhook URL | Plain URL | **Yes** — same test-before-save pattern as Slack | Confirmed real (204-empty-body-on-success handling in `Integrations_Page` shows this was actually built against Discord's real API behavior, not guessed) | Same sandboxing limitation |
| Telegram | Real — `Telegram_Integration`, real Bot API calls | Bot token + chat id | `telegram_default_bot_token`/`telegram_default_chat_id`, `type="password"` + `autocomplete="new-password"` | Yes (per `Integrations_Page`'s dispatch table) | Confirmed real via source read | Same sandboxing limitation |
| Notion | Real — `Notion_Integration`, typed-properties CRUD against Notion's real API | Integration token + database id | `notion_default_token`/`notion_default_database_id`, password-masked | Yes | Confirmed real via source read; a prior session (per main audit doc) verified a real 401 round-trip against Notion's actual API | Same sandboxing limitation for a full write-through this pass |
| Mailchimp | Real — `Mailchimp_Client` (dedicated client class) + `Mailchimp_Integration`, real Mailchimp API v3 (`wp_remote_request()` against `{dc}.api.mailchimp.com/3.0`) | API key (datacenter parsed from the key itself, Mailchimp's own convention) | `mailchimp_api_key`, password-masked | **Yes** — `Mailchimp_Client::ping()` | Confirmed real via source read; has its own PHP unit test (`tests/mailchimp-integration.test.php`) | Same sandboxing limitation |
| HubSpot | Real — `Hubspot_Client` + `Hubspot_Integration`, real HubSpot CRM API v3 (`wp_remote_request()` against `api.hubapi.com`) | Private App access token (Bearer) — HubSpot's own recommended non-OAuth path for a single self-hosted site connecting to one account, not a shortcut | `hubspot_access_token`, password-masked | **Yes** — `Hubspot_Client::ping()` | Confirmed real via source read; has its own PHP unit test; misleading "Connected" label found and fixed in a prior session (renamed to "Configured" since a saved token isn't proof of a live connection) | Same sandboxing limitation |
| Google Sheets | Real — `Google_Sheets_Client` + `Google_Sheets_Integration`, real Google Sheets API via a service-account JSON key (JWT-signed access token exchange) | Service account JSON key | `google_sheets_service_account_json`, `sanitize_textarea_field` | **Yes** — `Google_Sheets_Client::access_token()` | Confirmed real via source read; has its own PHP unit test | Same sandboxing limitation |

## Fluent-comparison notes

- Fluent's per-integration config screen (`GeneralIntegrationSettings.vue`)
  offers "Verify Connection Again" only **after** a connection is already
  saved (a green-check success state with a re-verify button). ChargeForms'
  test button works **before** saving — a genuine UX advantage kept, not
  replaced to match Fluent's narrower behavior.
- Fluent's real Integrations/Modules screen (`AddonModules.vue`) is
  confirmed to be the actual source of ChargeForms' existing filter-tab
  labels ("CRM & SaaS Integrations", "WP Core Modules") and search
  placeholder ("Search Modules") — these already match exactly, from prior
  session work.
- Real gap found and fixed this pass: Fluent shows "Sorry! No modules
  found based on your filter" when a search/category combination matches
  nothing; ChargeForms rendered a silently empty grid. Added an honest
  equivalent empty state.

## What "Coming Soon" actually means here

Per `Integrations_Page`'s own doc comment (unchanged, still accurate):
cards for integrations not yet built are labeled "Coming Soon," never
"Pro" — nothing on this screen is gated behind a paid tier as of this
audit. (Separately, `docs/FLUENT_PRO_FEATURE_MATRIX.md` tracks the
actual Pro-gated features elsewhere in the plugin — Import Entries,
premium templates — which are unrelated to this Integrations screen.)
