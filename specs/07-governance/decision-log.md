# Decision Log
| ID | Date | Decision | By |
|---|---|---|---|
| D-001 | 2026-11-25 | Evolve Mannvaasam repo into WONDERIVA; legacy specs archived | Owner |
| D-002 | 2026-11-25 | `specs/` replaces OpenSpec as source of truth | Owner |
| D-003 | 2026-11-25 | Local database only; remote Supabase untouched | Owner |
| D-004 | 2026-11-25 | Drop legacy daily reel cap; keep no-ads/no-comments/no-autoplay-chain rules (assumption, reversible) | Assumed |
| D-005 | 2026-11-25 | URL scheme `/:ui/...` (ui language prefix); content language is a separate query/filter `?cl=ta` | Assumed |
| D-006 | 2026-11-25 | All sample content is original/CC0 text & procedurally generated media, flagged `is_sample=true` | Assumed |
| D-007 | 2026-11-25 | Superseded Mannvaasam tests updated (title, root route, gradient ban, profile picker at /). Legacy ChildHome/scene files remain on disk, unrouted; deletion deferred to owner (auto-mode blocked bulk delete, no git history) | Assumed |
| D-008 | 2026-11-25 | Owner granted autonomous delivery authority. Unrouted Mannvaasam scene/ChildHome/ObjectTile/Toast code removed after import-graph proof (supersedes D-007); recoverable from commit 546c248. | Owner |
| D-009 | 2026-11-25 | Keep grown-up account (`/parent`): required by MOD-PARENT (sign-in, delete account). Localized to 9 languages; privacy page discloses stored data. | Engineering |
| D-010 | 2026-11-25 | CSP tightened: no remote https images/media, no wasm-unsafe-eval (prod build has no PGlite). Test bootstrap mirrors Supabase default grants so RLS is the sole gate in tests. | Engineering |
| D-011 | 2026-11-25 | New migration `20261125120000_hardening.sql` (SVG ban, role cascade FK, parents.language widened to a code pattern). Role cascade via FK rather than trigger; language via pattern check rather than FK to `languages`. | Engineering |
| D-012 | 2026-11-26 | Product name changes to **WONDER** (working name; tagline "A Universe of Wonder"). Product-facing text only; technical identifiers (migration file names, `wonderiva.` storage prefix, repo/project names) unchanged; brand clearance pending (`docs/brand-clearance-report.md`). | Owner |
| D-013 | 2026-11-26 | AGE-1 age bands 0–3/4–6/7–9/10–12 via new migration `20261126100000_age_bands.sql` (overlap filter; children check keeps legacy values). New migration is pending staging approval together with the previous four. | Owner (requirement) / Engineering |
| D-014 | 2026-11-27 | Password recovery and ordinary password change are separate paths. `/parent/reset` accepts only a recovery session (supersedes "or signed-in" in ACC-3); ordinary changes require the current password in the app and on the server (ACC-7). | Owner |
| D-015 | 2026-11-27 | Intended Auth settings: minimum password length 8, email confirmation on, current password required. Declared in `supabase/config.jsonc`; applying them to staging needs separate approval. | Owner |
| D-016 | 2026-11-27 | Recovery state is kept in memory only (fail closed): a reload of the reset page needs a new link. | Engineering |
| D-017 | 2026-11-27 | New migration `20261127100000_explicit_grants.sql` (SEC-8, ADR-007): revoke all, then grant per need with column-level writes; no `service_role` table access; no automatic grants on new objects. | Owner (requirement) / Engineering |
| D-018 | 2026-11-27 | Under SEC-8, API writes to categories, countries, cultures, topics, languages and role assignment stay unavailable through the ordinary client API (previously granted to `authenticated` and limited by RLS). Roles are assigned in the SQL editor. CMS-3 is recorded as PARTIAL. | Owner |
| D-019 | 2026-11-27 | Future management of those tables and of roles requires a dedicated, secure administrative workflow, specified and approved first. RLS is not weakened and no unnecessary privilege is added. | Owner |
| D-020 | 2026-11-27 | Accounts older than the schema are completed by forward-only migration `20261127110000_backfill_parents.sql` (ACC-8). Rejected: letting API roles insert into `parents` (new privilege and policy), a security-definer "ensure row" function (new attack surface), editing migration 1. | Owner |
| D-021 | 2026-11-27 | The account-deletion placeholder shows only the literal word `DELETE`; the translated instruction stays in the label. No translation changed. | Engineering |
| D-022 | 2026-11-27 | Grant review: keep anonymous read of `languages`; remove signed-in read of `languages` and API delete of `content_items`; replace the translation timestamp grant with a database trigger. Implemented in migration `20261127120000`. | Owner |
| D-023 | 2026-11-27 | The edit-time trigger runs with the caller's rights (no `SECURITY DEFINER`), fires only when content or status changes, and has no `EXECUTE` grant. | Engineering |
| D-024 | 2026-11-27 | A language save is successful only when the account row returns the new value; otherwise the screen says so and restores the last confirmed language. | Owner (requirement) / Engineering |
| D-025 | 2026-11-27 | No server or database text is shown in the grown-up screens; existing localized strings are used now, specific messages are ACC-9. | Owner |
| D-026 | 2026-11-27 | A test that switches the interface language waits for the switch to be applied before asserting on it. The CI failure was fixed in the test, without changing timeouts, retries, the workflow or the application. | Engineering |
| D-027 | 2026-11-27 | (D1) A language that fails to load keeps the chosen address; the last loaded language stays, with a clear notice and Reload; recovery without reload where possible. | Owner |
| D-028 | 2026-11-27 | (D2) A language is saved only after it has loaded; "saved" only after the database confirms. | Owner |
| D-029 | 2026-11-27 | (D3) The saved preference applies to the grown-up screens and `/`; an explicit language in the address wins; unsupported prefixes keep browser detection. | Owner |
| D-030 | 2026-11-27 | (D4) The child-area header selector never changes the account preference. | Owner |
| D-031 | 2026-11-27 | (D5) Existing English values are not cleared and no historical intent is invented; "never chosen" must be distinguishable from chosen English; existing preferences are preserved. | Owner |
| D-032 | 2026-11-27 | (D6) The device copy holds only the language code, is validated, and is cleared at sign-out. | Owner |
| D-033 | 2026-11-27 | (D7) A failed preference read shows a grown-up-area notice with Retry and falls back without claiming restoration. | Owner |
| D-034 | 2026-11-27 | (D8) R-19 raised from Low to Medium. | Owner |
| D-035 | 2026-11-27 | After a failed bundle import the controller fetches the bundle as a file, so retry needs no reload in any tested engine. Rejected: reload only (the tested Chromium stayed stuck); loading every bundle as a file (would change offline precaching). | Engineering |
| D-036 | 2026-11-27 | The language notice sits after the page content and sticks to the bottom of the window: at 320 px a notice at the top was hidden under the sticky header. | Engineering |
| D-037 | 2026-11-27 | (D5) Old `en` values cannot be told from the default, so migration 9 adds `parents.language_selected_at`, set by a trigger, and rewrites nothing. An unmarked non-English value is applied; an unmarked English value is kept and not applied. Rejected: setting old `en` to null (destroys possible choices, forbidden); a nullable column alone (old defaults and later chosen English would become indistinguishable); letting clients write the marker (new grant). | Engineering, within the owner's D5 |
| D-038 | 2026-11-27 | `/` redirects at once to the best language known and corrects only its own history entry when the account answers; waiting for the account would block the start page. | Engineering, within D3 |
| D-039 | 2026-11-27 | At sign-out the screen keeps its language until it is left or reloaded; the device copy is removed immediately. | Engineering, within D6 |
| D-040 | 2026-11-28 | The saved language, the shown language, the unshown choice and the outstanding save are separate facts; the screen target is never taken from a refused language (milestone §13.2). Rejected: remembering "what was shown before" as a fallback (the cause of H-1). | Engineering |
| D-041 | 2026-11-28 | A fallback is put back at once with a controller `restore` that keeps a newer download and its failure notice. | Engineering; owner to confirm the reading of D1 (§13.3) |
| D-042 | 2026-11-28 | Leaving the grown-up screens gives up a choice that has not appeared (A-7). | Engineering |
| D-043 | 2026-11-28 | The account panel says "Saving your language…" while a shown language is unconfirmed (new string, native review needed). | Engineering; owner to confirm |
| D-044 | 2026-11-28 | Try again keeps the notice and focus while trying; after success focus moves to the language selector. The start-page correction keeps the page content and focus. | Engineering |
| D-045 | 2026-11-28 | Migration 9 is applied and checked strictly before the app version that reads it; the app is rolled back before the column is removed. | Engineering (runbook) |
