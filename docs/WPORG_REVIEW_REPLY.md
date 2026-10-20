# WordPress.org plugin review — reply draft

Status: **DRAFT — not sent.** Prepared 2026-10-05.
Submission under review: `v0.263.0` (`plugin/chargeforms/`, tag `v0.263.0`).
Review thread ID pattern: `R chargeforms/uzairrehman/19Sep26/...`

This draft covers the two open items that have to go together:

1. Re-raising the **ownership / brand verification** for `chargeforms.com` and
   asking for the slug + display name to be switched from `chargeforms`
   to `chargeforms`.
2. Answering the reviewer's **"This plugin is using the domain 'chargeforms'
   for 2 element(s)"** finding with the search evidence.

---

## Evidence gathered 2026-10-05 (your reference — do not paste into the email)

**DNS TXT record is live.** Verified against Google Public DNS, Cloudflare, and
both authoritative nameservers (Hostinger: `lunar.dns-parking.com`,
`solar.dns-parking.com`):

    chargeforms.com.  TXT  "wordpressorg-uzairrehman-verification"

Check it yourself with any of:

    Resolve-DnsName chargeforms.com -Type TXT -Server 8.8.8.8
    Resolve-DnsName chargeforms.com -Type TXT -Server 1.1.1.1
    Resolve-DnsName chargeforms.com -Type TXT -Server lunar.dns-parking.com
    https://dns.google/query?name=chargeforms.com&type=TXT

**Text-domain audit of the submitted tree (v0.263.0).** WP.org's "using the
domain X for N element(s)" wording refers to text-domain usage in i18n calls
(e.g. `__( 'text', 'chargeforms' )`). In the current tree:

- The plugin header says `Text Domain: chargeforms`.
- Every i18n call site in PHP and JS passes `'chargeforms'`.
- Zero i18n calls pass `'chargeforms'` as the text domain — searched both
  quote styles, in source and in `assets/build/`, including gitignored files.
- The only remaining `chargeforms` string literals are non-i18n, back-compat
  identifiers: the `[chargeforms]` shortcode tag, the wp-admin menu/page slug
  `chargeforms`, the REST namespace `chargeforms/v1`, and the Elementor
  category id.

Conclusion: the "2 element(s)" result is not reproducible against the current
submission — most likely a cached scan of an earlier revision. Ask the reviewer
to re-scan, and offer to fix the specific elements if they can point at them.

**Two genuine leftovers found during this audit** (neither is the reviewer's
finding, both worth cleaning up):

- `plugin/chargeforms/phpcs.xml.dist` still declared
  `<element value="chargeforms"/>` under the `WordPress.WP.I18n` `text_domain`
  property — a leftover from the rename, now corrected to
  `chargeforms`. This file is excluded from the release zip, so it was
  never visible to the WP.org scanner.
- `readme.txt` line 2 lists `Contributors: chargeforms, uzairrehman`. If the
  `chargeforms` WordPress.org account is not one you control, that username
  should be dropped — see "Open item" at the bottom.

---

## Draft email

**Subject:** Re: WordPress.org plugin review — chargeforms: ownership verification for chargeforms.com, and the 2 remaining "domain" elements

Hello,

Thank you for the third review pass. Two items to close out.

**1. Brand / domain ownership verification for chargeforms.com**

The TXT record you asked for is published and live. I re-verified it today
against the domain's authoritative nameservers (Hostinger: lunar.dns-parking.com
and solar.dns-parking.com) as well as Google Public DNS and Cloudflare, and it
resolves as:

    chargeforms.com  TXT  "wordpressorg-uzairrehman-verification"

Please re-run the ownership check on chargeforms.com, and once it is confirmed,
switch the plugin slug and display name from `chargeforms` to
`chargeforms`.

**2. "This plugin is using the domain 'chargeforms' for 2 element(s)"**

I have not been able to reproduce this against the current submission, and I
would like to make sure I fix what you are actually seeing rather than guess.

The text domain is `chargeforms` throughout: the plugin header reads
`Text Domain: chargeforms`, and every i18n call site in both PHP and
JavaScript passes `'chargeforms'`. There are no i18n calls anywhere in
the submission that pass `'chargeforms'` as the text domain — I searched both
quote styles across the source and the built bundles.

The only places the `chargeforms` string remains are non-i18n, backwards-
compatible identifiers that are deliberately not the text domain:

- the `[chargeforms id="X"]` shortcode tag (changing it would break existing
  forms on users' sites),
- the wp-admin menu/page slug `chargeforms` (affects admin URLs),
- the REST namespace `chargeforms/v1`,
- the Elementor widget category id.

Could the `2 element(s)` be from a cached scan of an earlier revision? If not,
could you point me to the specific files or elements so I can correct them
directly?

Thank you,
Uzair Rehman

---

## Optional extra paragraph (add only if you want to pre-empt it)

These sanitization/escaping items have been re-flagged in each cycle; they are
the same spots we have verified safe, where the `phpcs:ignore` comments are not
honored by the automated scanner but the code is correct (fixed per-field
sanitizer allowlists; `$wpdb->prepare()` placeholder binding against
whitelisted columns; pre-escaped helper-function returns):

> Separately, the sanitization and escaping findings flagged again in this pass
> are the same known-safe spots from the previous cycles. Each one is either a
> fixed per-field allowlist, a `$wpdb->prepare()` placeholder bound against a
> whitelisted column name, or an already-escaped value returned by a helper.
> I am happy to walk through any specific instance if it would help.

---

## Open item for you (product decision, not made here)

`readme.txt` line 2 is `Contributors: chargeforms, uzairrehman`. WordPress.org
validates each contributor against a real .org account. If the `chargeforms`
account is not one you control, remove it and keep only `uzairrehman` before the
next submission — otherwise it will keep drawing attention during the ownership
review.

## After sending

- [ ] Send the email (reply on the existing `R chargeforms/uzairrehman/19Sep26/...` thread).
- [ ] Watch for the reviewer's reply confirming either the ownership check or
      the specific files behind the `2 element(s)` finding.
- [ ] If they confirm ownership: confirm the slug/display-name switch to
      `ChargeForms` and update any release tooling that assumes the slug.
- [ ] Commit the `phpcs.xml.dist` fix (currently uncommitted).