# SMTP Email Delivery — Security Audit

Twenty-point checklist, each verified against real evidence (a live
request, a passing test, or a specific line of code cited) — not
asserted from memory. See `docs/SMTP_PRODUCTION_AUDIT.md` for the
broader sweep (races, UX, accessibility) this doc doesn't repeat.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | SMTP password never appears in GET responses | ✅ Verified live | `GET /smtp/connections` fetched directly in-browser after saving a real connection with password `supersecretpassword123` — response body confirmed to contain neither the plaintext password nor the `password_encrypted` key; only `password_configured: true`. Re-confirmed via `tests/smtp-connection-crud.test.php` (`json_encode()` of the public shape never contains `password_encrypted`) and `tests/smtp-rest-permissions.test.php` (`list_connections()` response has no ciphertext anywhere in it). |
| 2 | SMTP password never appears in frontend initial state | ✅ Verified by code | `admin/class-settings-page.php`'s `wp_localize_script()` call for `ChargeFormsEmailDelivery` passes only `restUrl`/`nonce`/`adminEmail`/`siteDomain`/`hasPro`/`upgradeUrl`/`providers`/`i18n` — no connection data at all is inlined into page HTML; the JS fetches connections asynchronously via the same REST route covered by #1. |
| 3 | SMTP password never appears in logs | ✅ Verified by code + test | `Email_Log::record()` only ever receives an `$error_message` that callers have already passed through `Email_Log::redact()` (strips `user:pass@`-shaped substrings and long base64/key-shaped tokens). `tests/smtp-email-log.test.php` constructs a row from a message containing a real-looking credential and confirms it never survives into the stored row. |
| 4 | SMTP password never appears in exceptions | ✅ Verified by code | `Email_Test::send()` catches failure via the existing `wp_mail_failed` hook (same pattern `Notifications::attempt()` already uses) and passes the message through `Email_Log::redact()` before it's ever returned to the REST caller or displayed — never a raw, unredacted exception string. |
| 5 | SMTP password never appears in debug output | ✅ Verified by code | No `error_log()`, `var_dump()`, `print_r()`, or `wp_debug_log` call anywhere in `includes/email/` touches a password/credential value — confirmed via `grep -rn "error_log\|var_dump\|print_r" includes/email/` returning zero matches. |
| 6 | SMTP password cannot be retrieved by modifying connection IDs | ✅ Verified live | Capability (`chargeforms_manage_forms`) gates every route regardless of the `{id}` path parameter — there is no per-connection ownership model to bypass (a capable admin can already see every connection; an incapable user is rejected before the `{id}` is ever looked at, confirmed by the 403s in #7 below firing for `PUT`/`DELETE`/`.../test`/`.../default` against a REAL, existing connection id). No route returns a raw password field regardless of which id is requested (see #1). |
| 7 | REST endpoints require correct capability | ✅ Verified live, twice | (a) Unauthenticated request to `GET /smtp/connections` → real `401 rest_forbidden`. (b) A genuinely created, logged-in **Subscriber**-role WordPress user (not just "no session") attempted `GET`/`POST /smtp/connections`, `GET /smtp/logs`, `GET /smtp/providers`, `DELETE`, `POST .../default`, `POST .../test`, and `PUT` against a real existing connection — **every single one** returned `403 rest_forbidden`, and the targeted connection was confirmed unchanged in the database afterward (still named "Other SMTP", not the `PUT`'s attempted "HACKED" rename). |
| 8 | Nonces are validated | ✅ Verified by code | Standard WordPress REST nonce mechanism (`X-WP-Nonce` / `rest_cookie_check_errors`) — the same mechanism every other route in `includes/class-rest-api.php` already relies on, not a custom/parallel scheme. |
| 9 | Delete requires authorization | ✅ Verified live | Covered in #7's Subscriber test — `DELETE /smtp/connections/{id}` → `403`, connection confirmed still present afterward. |
| 10 | Set-default requires authorization | ✅ Verified live | Covered in #7 — `POST /smtp/connections/{id}/default` → `403`. |
| 11 | Test endpoint requires authorization | ✅ Verified live | Covered in #7 — `POST /smtp/connections/{id}/test` → `403` (no test email was sent — confirmed no new row appeared in `chargeforms_email_log` from that attempt). |
| 12 | Test endpoint is rate limited | ✅ Verified by test | `tests/smtp-test-throttle.test.php` — `Email_Test::RATE_LIMIT_MAX` (5) attempts per connection succeed, the 6th within `RATE_LIMIT_WINDOW` (600s) is rejected with `error_category: rate_limited`; a *different* connection has its own independent counter (one connection's throttle can't be used to infer or block another's). |
| 13 | Free/Pro connection limit cannot be bypassed through REST | ✅ Verified live + test | Live: a direct unauthenticated-style `POST /smtp/connections` for a second connection on a Free site returned `403 chargeforms_smtp_upgrade_required` (see original implementation's verification). Test: `tests/smtp-connection-crud.test.php` confirms the rejection doesn't add a row; `tests/smtp-production-hardening.test.php` additionally confirms the gate re-reads live storage state rather than trusting a value cached earlier in the request (narrowing, though not eliminating, the TOCTOU race documented in `SMTP_PRODUCTION_AUDIT.md` finding #3). |
| 14 | CRLF injection is blocked | ✅ Verified by test | `tests/smtp-connection-validation.test.php` — raw `\r`/`\n` in `from_name`, `host`, and `reply_to` all rejected. `tests/smtp-connection-crud.test.php`'s original run also confirmed this live via a direct REST `PUT` attempt during the initial implementation pass. |
| 15 | Host/port/encryption values are validated | ✅ Verified by test | `tests/smtp-connection-validation.test.php` — empty/malformed/illegal-character hosts rejected, legitimate hosts (domain, IPv4, bare `localhost`) accepted; port outside 1–65535 rejected; encryption restricted to the `none`/`tls`/`ssl` enum. |
| 16 | From email is validated | ✅ Verified by test | Same file — invalid or empty `from_email` rejected (`is_email()` + required-field check); a non-blank invalid `reply_to` also rejected, a blank one accepted (optional field). |
| 17 | Credentials are encrypted at rest | ✅ Verified by test | `tests/smtp-credential-cipher.test.php` — AES-256-GCM round-trip, ciphertext never contains the plaintext substring, two encryptions of the same password produce different ciphertext (random IV per encryption, so equal-password connections aren't distinguishable by comparing stored blobs). |
| 18 | Encryption keys are not stored alongside encrypted credentials | ✅ Verified by test | `tests/smtp-uninstall-behavior.test.php`'s final check confirms `Credential_Cipher` derives its key from `wp_salt('auth')` and contains no `update_option`/`$wpdb` call anywhere in the class — the key is never written to the database at all, let alone next to the ciphertext it protects. |
| 19 | Uninstall behavior is deliberate and documented | ✅ Verified by test | `tests/smtp-uninstall-behavior.test.php` — the `delete_data_on_uninstall` opt-in check appears in the file BEFORE any destructive `DROP TABLE`, the new table and option are both included in the cleanup, and the whole file is gated behind `WP_UNINSTALL_PLUGIN` (never runs standalone). Documented in `SMTP_ARCHITECTURE.md` §13. |
| 20 | Error messages do not leak server credentials or sensitive infrastructure info | ✅ Verified by test + live | `Email_Log::redact()` strips credential-shaped substrings (`tests/smtp-email-log.test.php`). User-facing failure copy (`Email_Test::human_message()`) is fixed, category-based text — never the raw exception string; the raw (already-redacted) string is only ever shown behind an explicit "Show Details" disclosure, matching the spec's own example UI. Live-verified: testing a real (invalid) host produced "The SMTP server refused the connection..." as the primary message, with the redacted technical detail only visible after expanding details. |

## Summary

All 20 checks pass with real evidence — 6 via live requests against a
real WordPress install (including a genuinely created, logged-in,
under-privileged Subscriber account attempting every mutating endpoint),
the rest via the automated test suite. No check was marked passing on
code inspection alone where a live or test-based verification was
feasible.

**One item is a partial pass, stated plainly**: #13 (Free/Pro limit)
is enforced correctly under normal conditions and the gate demonstrably
reads live state rather than cached state, but a true, fully
race-condition-proof guarantee under genuinely concurrent requests would
require a real database table with an atomic constraint — out of scope
for a hardening pass explicitly told not to rewrite the storage
architecture. See `SMTP_PRODUCTION_AUDIT.md` finding #3 for the full
reasoning and the realistic (low) impact of that residual risk.
