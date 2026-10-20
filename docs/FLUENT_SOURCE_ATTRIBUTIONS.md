# Fluent Source Attributions

Tracks every case where Fluent Forms' actual source was inspected and used
to inform ChargeForms code, per the license terms confirmed below. Update
this file every time a new Fluent file is read and something derived from
it lands in this repo — not just at the end of a session.

## License

Confirmed directly from the source, not assumed:

```
$ gh api repos/fluentform/fluentform/contents/readme.txt --jq '.content' | base64 -d | head -10
=== Fluent Forms – Customizable Contact Forms, Survey, Quiz, & Conversational Form Builder ===
...
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html
```

GPLv2-or-later is copyleft: adapting/reusing Fluent's code is permitted,
but a derivative work that includes their actual source must itself be
GPL-licensed and must not strip their copyright notices. ChargeForms is
itself a GPL-licensed WordPress plugin (standard for the ecosystem), so the
license compatibility question is moot for straightforward reuse — the
open question per file is only ever "was actual Fluent *code* copied
in, or just an observed *behavior* reimplemented independently," because
those carry different practical obligations (the former needs a notice;
the latter, implementing an independently-arrived-at equivalent, doesn't
require one, the same way two developers independently writing a debounce
function isn't "copying").

## Standing practice this project follows

Per direct instruction earlier in this project's history (and unchanged by
this task): large blocks of Fluent's actual source are not pasted
verbatim into this codebase. What happens instead, and what's logged
below, is **inspected, then reimplemented** — the *pattern* (e.g. "flip a
popover above its trigger when there's no room below, using
`getBoundingClientRect()`") is reproduced in original ChargeForms code,
written in this codebase's own idiom (React hooks vs. Vue's Options API,
`--fc-*` design tokens vs. Fluent's own SCSS variables). This is `adapted`/
`inspired`, not `copied`, for every row below — flagged explicitly if that
ever changes.

## Log

| Fluent source file | ChargeForms destination | Relationship | Notes |
|---|---|---|---|
| `resources/assets/admin/views/FormEditor.vue` | (reference only — no code landed from this file this pass) | inspected | Read to understand Builder shell/framework choices (Vue + Element UI + `vddl`). Informed the migration-verdict analysis in `FLUENT_MIGRATION_PLAN.md`; nothing copied. |
| `resources/assets/admin/components/includes/editor-inserter.vue` | `assets/src/builder/features/canvas/QuickAddMenu.js`, `InsertPoint.js`, `ContainerBody.js` | **adapted (pattern only)** | The *behavior* — popover opens below by default, flips above when insufficient viewport room remains, positioned in real coordinates, tracks scroll — was reimplemented in React using `getBoundingClientRect()` and this codebase's own already-established `FloatingToolbar.js` positioning convention. No Vue template syntax, no Fluent variable/function names, no Fluent CSS carried over. The specific pixel thresholds (444×370 popover, `event.clientY + 20` offset, `2/3` height check) were **not** copied verbatim — ChargeForms uses its own existing popover dimensions (420×420, already in `style.css` before this pass) and its own flip condition tuned to that size. |
| `readme.txt` (license header) | (this file) | inspected | License terms only, no code. |

## What's explicitly NOT in this log yet

Everything else referenced in `docs/FLUENT_BUILDER_COMPONENT_MAP.md`'s
"not yet inspected" rows (`FieldOptionsSettings.vue`, Element UI's
selection/hover conventions, the `vddl` nesting internals, payment/
commerce field Vue components) — because they haven't been read yet this
project. Add a row here the session they actually get inspected, not
before.
