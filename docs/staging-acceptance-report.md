# WONDER — consolidated local verification and staging readiness report

Date: 2026-11-27 (replaces the 2026-11-26 edition). Repository HEAD `fca10f8`, equal to `origin/main`, plus the work in §D, which the owner approved for a **local commit** on 2026-11-27 (checks in §F). No migration, deployment, Auth change or push was made. The dry run did use a temporary database login on staging (§E and `docs/supabase-login-role-report.md`). **Latest results are in §L**; §K records the CI failure and fix, §J describes `5fcef4a`, §I is its first half, §H describes `ea74541`, §G `56f8eb6`, and §A–§F `54c9d19`. **Added 2026-11-28: §N corrects statements in §L and §M.**

## A. Local verification results (actual exit codes)
Runner: `node scripts/verify-local.mjs` (records real child exit codes and logs in `verification-logs/`, git-ignored). Run on 2026-11-27, overall exit **0**.

| Step | Command | Exit | Time | Result |
|---|---|---|---|---|
| Lint, format, token gate, typecheck, unit, DB | `npm run check` | **0** | 70 s | lint 0 errors / 5 warnings (`react-refresh/only-export-components`) · **186** unit/component tests in 22 files · **52** DB tests in 4 files (real SQL + RLS, PGlite) |
| Production build | `npm run build -w apps/web` | **0** | 15 s | built; PWA precache 63 entries; Vite warns that the main chunk exceeds 500 kB (606 kB minified, 176 kB gzip) |
| Bundle size | `npm run weight -w apps/web` | **0** | 1 s | **242,325 B / 256,000 B** first load |
| Chromium (full) | `playwright test --project=chromium` | **0** | 464 s | **170 passed** |
| Firefox (journeys, keyboard, bidi) | same, `--workers=1` | **0** | 132 s | **20 passed** |
| WebKit (journeys, keyboard, bidi) | same, `--workers=1` | **0** | 140 s | **18 passed, 2 skipped** (J2 song playback: no WebAudio in this build; skip link: WebKit does not Tab to links by default) |

Notes:
- The run started on the tree as found. Afterwards only this report, `brand.md`, the execution controller, the approval register, `docs/verification-report.md`, `requirements.md` and `supabase/config.jsonc` were edited (some while browser tests were still running). No application, test or migration file changed; `npm run check` does not read the edited files. `config.jsonc` passes `supabase config validate`.
- Slow-network check: app shell usable after 8.8 s on the throttled connection.
- `npm audit`: 4 moderate build-time advisories, already accepted (R-12).
- **CI differs from this run.** `.github/workflows` runs `npm run test:e2e` (all three engines together, 2 workers). On 2026-11-26, Firefox/WebKit timed out intermittently with 2 workers (4 and 2 failures, different tests each run) because each page starts Postgres in WASM. CI may therefore fail intermittently after a push. This has not been observed in CI.

### Account recovery lifecycle (simulated auth server; hosted behaviour NOT verified)
| # | Step | Local evidence | Hosted staging |
|---|---|---|---|
| 1 | Forgot-password request from sign-in | E2E `recovery` (UI + request body) | not verified |
| 2 | Non-enumerating response | identical notice for existing and unknown emails (E2E) | not verified (Supabase returns success for unknown emails; to be confirmed) |
| 3 | Recovery email delivery | **cannot be tested locally** | **not verified** (needs staging SMTP/default mailer + inbox) |
| 4 | Redirect to `/parent/reset` | request carries `redirect_to=<origin>/parent/reset` (E2E, U) | **not verified**: staging allow-list is empty |
| 5 | Recovery token/session validation | recovery hash accepted by the client, form shown only with session (E2E, U) | not verified (real token validation is server-side) |
| 6 | Password update | `updateUser({password})` sent once; short password rejected locally (E2E, U) | not verified |
| 7 | Expired/invalid link | error hash and missing hash → "invalid or expired", no form (E2E) | not verified |
| 8 | Login with the new password | simulated server accepts only the new one; old refused (E2E) | not verified |
| 9 | Nine languages | headings, validation text and invalid-link text equal each locale's string; no English fallback; dir ltr/rtl (E2E ×18) | strings machine-quality, native review pending |
| 10 | Mobile/desktop | 360 px and 1280 px, no overflow | — |

Screenshots from the running application are git-ignored under `apps/web/screenshots/`.

## B. Supabase staging readiness
- **Identity:** project `wonder-staging` (named `wonderiva-staging` until 2026-11-27), ref `htvwbvkeeyghsknocxbl`, region `ap-southeast-1`, status healthy, Postgres 17; it is the linked project. The preflight guard refuses the legacy ref in `apps/web/.env.local`.
- **Remote state:** migration history empty (2026-11-27). No user tables and no storage buckets/objects as of 2026-11-26; not re-checked.
- **Dry run (2026-11-27) lists 5 pending migrations:** `20261007120000_parent_child`, `20261125100000_wonderiva_catalogue`, `20261125110000_media_storage`, `20261125120000_hardening`, `20261126100000_age_bands`. Seeds: none. Roles: none.
- **SQL impact:** creates 12 tables, 8 indexes, 7 functions, 3 triggers (incl. the `auth.users` insert trigger), ~23 RLS policies, `pg_trgm`, the public `media` bucket + 4 storage policies. Mutating statements act only on objects the same run creates: `hardening` (delete orphan `user_roles`; remove SVG from the bucket's allow-list; replace one CHECK; add FK to `auth.users`), `age_bands` (replace `children_age_range_check`, drop and recreate `search_content` with two extra optional parameters; grants re-applied).
- **Existing-data impact:** none expected (empty project as of 2026-11-26).
- **Blocker found 2026-11-27:** default table grants were revoked on staging; applied as they are, the migrations would leave signed-in parents without access to `parents` and `children` (local simulation, `docs/supabase-login-role-report.md`).
- **Rollback/recovery:** fresh project → drop the created objects or recreate the project. Before any later migration on a populated project: enable backups/PITR and run `pg_dump`. Never edit an applied migration.
- **Auth settings (read 2026-11-27, unchanged):** Site URL `http://localhost:3000`; redirect allow-list empty; email confirmation on; OTP length 8; resend interval 60 s; minimum password length 6. The app needs `/parent` and `/parent/reset` allow-listed for each origin used. The default mailer rate limit will throttle tests (not read from the project). Current password for changes: **not required** (read later the same day).
- **Storage:** bucket `media` public-read, staff-write, SVG excluded, 50 MB, MIME allow-list; real upload/download/deny tests pending.
- **RLS:** verified on local Postgres only (52 tests); hosted verification pending (`scripts/staging-smoke.mjs`, `docs/staging-checklist.md`).
- **Account deletion:** cascade verified locally; `delete-account` edge function has no recorded deployment or run.

## C. Outstanding risks and findings
- Legal/privacy review (COPPA, GDPR-K, DPDP, UK Children's Code), brand clearance for WONDER, native translation review, licensed media and logo artwork are not done.
- SPA-only SEO (ADR-006 pending). No screen-reader, real-device or real-Safari testing. Accessibility verified by axe + keyboard tests only.
- Hosted auth, email, storage and RLS are unverified. **No compliance claim is made.**
- **Password length:** the app and `config.jsonc` require 8; staging is set to **6** (`config diff`, 2026-11-27), so a direct API call could set a shorter password until operation 3 is done.
- **Password change:** fixed in the follow-up (§G). Server enforcement needs `require_current_password` on staging. Sessions from other emailed links may be exempt on the server.
- **Recovery link token in browser history:** left there by the auth library; the simulated server rejects it after sign-out, hosted behaviour unverified. A sign-out that fails to reach the server would leave the token usable until it expires.
- **Reload on the reset page** now needs a new link (D-016).
- **`supabase config push` hazard:** it would apply every local default that differs from staging, for example turning TOTP MFA off (email confirmation is now declared on; §E, §G).
- **Stale local install:** `node_modules/web` is a Windows junction created 2026-11-25 11:29 that stores the absolute path `…/web/thinnai-kids/apps/web`. That folder no longer exists, most likely because the project folder was renamed to `Wonder` afterwards. It is the only link at the top level of `node_modules`; nothing imports through it and no `.bin` shim refers to it. npm currently detects no workspace and reports packages as extraneous. `node_modules` is not committed. Not repaired; `npm install` should recreate the link.
- `scripts/staging-preflight.mjs` uses the deprecated `--linked` flag and describes itself as read-only (see §E).

## D. Commit set (approved 2026-11-27; not pushed)
One commit on the current branch (`master`, tracking `origin/main`): **74 files = 58 modified + 16 new**, which is everything `git add -A` would pick up.

**Application source (28 modified, 3 new)** under `apps/web/src/`:
- Modified: `App.tsx`, `auth/AuthContext.tsx`, `components/Button.tsx`, `content/{localRepository,supabaseRepository,types}.ts`, `create/Create.tsx`, `i18n/locales/{ar,en,es,fr,hi,ja,ml,ta,zh}/common.json`, `index.css`, `lib/{auth,seo,types}.ts`, `pages/{Catalogue,Home,Parents}.tsx`, `routes/{ParentArea,SignInScreen}.tsx`, `styles/{tokens,wonderiva}.css`, `test/fakes.ts`
- New: `lib/ageBands.ts`, `lib/authMessage.ts`, `routes/ResetPassword.tsx`

**Tests (12 modified, 3 new)** under `apps/web/`:
- Modified: `src/App.test.tsx`, `src/i18n/locales.test.ts`, `src/lib/{auth,children,seo,types}.test.ts`, `src/lintGate.test.ts`, `src/routes/routes.test.tsx`, `tests/e2e/{account-i18n,journeys,pwa,smoke}.spec.ts`
- New: `src/routes/recovery.test.tsx`, `tests/db/agebands.test.ts`, `tests/e2e/recovery.spec.ts`

**Web config and public assets (7 modified):** `apps/web/{.prettierignore,index.html,playwright.config.ts,vite.config.ts}`, `apps/web/public/{health.json,robots.txt,sitemap.xml}` (sitemap: domain change only)

**Database (1 new):** `supabase/migrations/20261126100000_age_bands.sql`

**Tooling and CLI (4 modified, 4 new):** `.gitignore`, `package.json`, `package-lock.json` (dev dependency `supabase` 3.4.0 and its dependencies), `scripts/gen-sitemap.mjs`; new `scripts/{staging-preflight,verify-local}.mjs`, `supabase/{.gitignore,config.jsonc}`

**Docs and specs (7 modified, 5 new):** `CHANGELOG.md`, `README.md`, `docs/verification-report.md`, `specs/01-requirements/requirements.md`, `specs/03-design/design-system.md`, `specs/07-governance/{constitution,decision-log}.md`; new `docs/{brand-clearance-report,staging-acceptance-report}.md`, `specs/03-design/brand.md`, `specs/05-implementation/execution-controller.md`, `specs/07-governance/approval-register.md`

**Excluded (git-ignored):** `apps/web/.env.local` (legacy project key), `supabase/.temp/`, `verification-logs/`, `apps/web/{dist,dist-e2e,screenshots,test-results}/`, `node_modules/`, `.opencode/` local files, `dev-server.log`.

**Secret scan of the 74 files:** no JWT, Supabase secret/publishable/access token, private key, credentialed database URL, AWS or GitHub token pattern found. Email addresses are test placeholders. The staging project ref appears in docs and `config.jsonc`; it is an identifier, not a credential.

**Corrections to the 2026-11-26 edition:** it listed updates to the staging checklist and `gen-translation-review.mjs`; neither file is modified, so neither is in the set.

Commit message: `WONDER rename, age bands, account recovery, staging tooling and records`. A commit cannot contain its own hash: see `git log`. The hash and post-commit evidence are in `verification-logs/commit-record.md` (git-ignored).

## E. Staging investigation (2026-11-27)
### Why the CLI says "production"
The label describes the **kind of target**, not its purpose or name.
- CLI 3.4.0 (strings in the installed binary) gives a target the environment `production`, `branch` or `unverified`: a project is `production`, a preview branch is `branch`.
- `supabase branches list` returns no branches for this project, so the linked ref is the project's main branch.
- Supabase's [dashboard branching guide](https://supabase.com/docs/guides/deployment/branching/dashboard) says the branch dropdown shows `main / PRODUCTION` on every project.

Consequence: the label cannot tell staging from a live system. Check the project ref before any hosted change. Renaming the project does not change the label.

### `supabase/config.jsonc`
- Base `project_id` stays `thinnai-kids`: it identifies the local stack ("A string used to distinguish different Supabase projects on the same host", [CLI config reference](https://supabase.com/docs/guides/local-development/cli/config)), not the hosted project.
- Added `remotes.staging.project_id = htvwbvkeeyghsknocxbl` (matches the local link file and `supabase projects list`).
- `auth.site_url`: `http://127.0.0.1:3000` → `http://localhost:5173` (Vite dev server). `additional_redirect_urls`: `/parent` and `/parent/reset` on ports 5173 and 4173. No hosted staging front end exists, so no staging origin could be verified or added.
- `auth.minimum_password_length`: 6 → 8, matching the app.
- `supabase config diff` after the edits: 15 differences (12 update, 3 local-only): minimum password length (local 8, remote 6), redirect URLs, Site URL, email confirmation (local off, remote on), resend interval, OTP length, TOTP enrol/verify, SMS confirmation, pooler pool size and max clients, vector storage and its two limits, password requirements. 12 declared properties are not compared by the CLI.

### Remote calls made
`projects list`, `branches list`, `config diff`, `logs sources`, `logs` (database and pooler), and once `scripts/staging-preflight.mjs` (`migration list`, `db push --dry-run`).

### Temporary login role: confirmed
- **Mechanism (CLI 3.4.0 binary):** when no database password is supplied, the CLI prints `Initialising login role...` and calls `POST /v1/projects/{ref}/cli/login-role` with `read_only: false`. The response is a role name, password and lifetime.
- **Staging database logs:** user `cli_login_postgres` appears on 2026-11-25 at 12:28 UTC, 2026-11-26 at 08:12 UTC and 2026-11-27 at 03:51 UTC (two entries each, consistent with `migration list` plus dry run). The 2026-11-27 pair is the preflight run by the assistant. The entries are "migration history table does not exist" errors, expected on an empty history.
- **Lifetime and cleanup:** Supabase's [troubleshooting guide](https://supabase.com/docs/guides/troubleshooting/permission-denied-when-deleting-the-cli_login_postgres-role-808bae) calls the role temporary, says such roles are typically set to expire "within a few hundred seconds of creation", and gives a Management API call that removes the role. Whether the role record still exists was **not checked** (that needs a database connection). The log entries read did not include the statement that first created it. **No cleanup was performed.**
- **Avoiding it:** set `SUPABASE_DB_PASSWORD` on the owner's machine before running the preflight. The script changes no schema or data, but without the password it is not free of remote side effects.

## F. Pre-commit checks (2026-11-27)
| Check | Result |
|---|---|
| Change set | 74 files = 58 modified + 16 new |
| Secrets and private values | 6 token/key patterns and 7 private values (including the values in `.env.local`, the legacy ref, organization id and local paths): **0 hits** |
| Leftovers | no conflict markers, focused tests, `debugger`, `console.log` in app source or TODO/FIXME flagged; no binary files; all JSON parses |
| Migration history | the 4 existing migrations are byte-identical to `fca10f8`; one new migration, sorting after them; remote history untouched |
| Password change needs a session or token | real `@supabase/supabase-js` 2.117.2 against a stubbed server: no token, forged token, expired token and error link give no session and **no password request is sent**; a valid recovery token allows the update; after sign-out the update is refused. App tests cover the invalid-link screen. Server-side token validation on hosted Supabase is **not verified** |
| Password length | app (`PASSWORD_MIN_LENGTH = 8`), all 9 locale messages, requirements and `config.jsonc` say 8; hosted staging says 6 |

## G. Follow-up: password security (2026-11-27, after `54c9d19`)
Approved scope: local engineering only. No push, migration, Auth change, function deployment or other remote change; the hosted calls were read-only (`logs`, `config diff`).

**Changes**
- Reset form only in the recovery session; recovery state tied to the user and cleared on sign-out, save, other sign-in, reload and back/forward-cache restore (ACC-3).
- New "Change password" panel in the grown-up area requiring the current password (ACC-7); nine languages (machine quality).
- `config.jsonc`: email confirmation on, `require_current_password` on (minimum length 8 already declared).

**Regression tests, run against the old code first:** 8 of 13 recovery unit/component tests, 4 of 9 targeted browser tests and 2 of 5 configuration tests failed; they pass after the change. The browser Back case reproduced in the same-document path.

**Complete local suite** (`node scripts/verify-local.mjs`; afterwards no application, test or migration file changed; one comment in `config.jsonc` was reworded and `npm run check` re-run)
| Step | Exit | Result |
|---|---|---|
| `npm run check` | 0 | 0 lint errors / 5 existing warnings · **208** unit/component tests in 23 files · **52** DB tests |
| Build | 0 | built |
| Bundle size | 0 | **242,826 B / 256,000 B** |
| Chromium | 0 | **176 passed** |
| Firefox | 0 | **20 passed** |
| WebKit, first run | **1** | 17 passed, **1 failed** (J9 admin), 2 skipped |
| WebKit, J9 alone ×6 | 0 | 6 passed |
| WebKit, step re-run | 0 | **18 passed, 2 skipped** |

**The J9 failure:** at "Create draft" the slug field was empty, so the form showed its validation message. The admin page and its test are unchanged since `54c9d19`. Treated as intermittent; **root cause not established**, and it could recur locally or in CI. Trace and logs: `verification-logs/follow-up/`.

**Limits:** auth is simulated in tests. Hosted behaviour of recovery, the current-password rule and token revocation is unverified (`docs/staging-checklist.md` §B).

## H. Grants, admin test and Malayalam layout (2026-11-27, after `56f8eb6`; commit approved)
Approved scope: local work only. No push, migration, Auth change, function deployment, database role change or other remote change. Hosted calls were read-only (`logs`); no database connection was opened.

### Staging permission revocation
- Logged 2026-11-25 11:40:25 UTC (source "api"). It matches Supabase's documented default for new projects ([changelog](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically)); the log does not show whether a person or platform setup issued it. No later grant or revoke statement in the Postgres log up to 05:09 UTC on 27 November.
- Reproduced locally: without migration 6, a signed-in parent gets `permission denied` on `parents` and `children`.
- Migration `20261127100000_explicit_grants.sql` (SEC-8) is the **6th** migration. Privileges and reasons: `docs/api-and-database.md`. Rollback: `docs/deployment.md`. The five earlier migration files are unchanged.

### WebKit admin slug field
- **Evidence (saved trace):** the fill was issued while the in-browser database was starting; the page was frozen for about 4.7 s, the content list rendered during the fill, the fill reported success and the field was empty (still focused in the next video frame).
- **Not established:** why the engine lost the text. Not reproduced in 313 further attempts (192 instrumented repeats including CPU load and tracing, 61 timed insertions across the load, 60 runs of an instrumented copy of the test).
- **Change:** the test waits for the content list (database ready) before typing and asserts both field values. No timeout was changed. It then passed 20/20 repeats and the full run. Local data source only; production has no in-browser database. Tracked as R-13.

### Malayalam buttons
- Cause: the buttons' minimum width let the non-wrapping row shrink them below their text. Before: the account-deletion cancel button was clipped at 320 and 360 px, and the page was 36 px wider than a 320 px screen (Chromium; 15 px in WebKit).
- Fix: both button rows wrap. After: no clipped button and no sideways scroll in Chromium, Firefox and WebKit at 320 and 360 px. New test: 9 languages × 2 widths.
- Screenshots: `verification-logs/screenshots-ml/` (`before-*`, `after-*`). Not changed: the placeholder in the DELETE input is cut off on narrow screens (R-14). Measured in three engines: Tamil at 320 and 360 px; Malayalam at 320 px, and at 360 px in Firefox; the other seven languages fit. The label shows the full text.

### Complete local suite (`node scripts/verify-local.mjs`; no code, test or migration file changed afterwards)
| Step | Exit | Time | Result |
|---|---|---|---|
| `npm run check` (lint, format, token gate, typecheck, unit, DB) | 0 | 51 s | 0 lint errors / 5 existing warnings · **208** unit/component tests · **198** DB tests |
| Build | 0 | 5 s | built; local database code not in the production bundle |
| Bundle size | 0 | 1 s | **242,851 B / 256,000 B** |
| Chromium | 0 | 413 s | **194 passed** |
| Firefox (journeys, keyboard, bidi; 1 worker) | 0 | 114 s | **20 passed** |
| WebKit (same; 1 worker) | 0 | 143 s | **18 passed, 2 skipped** |

Retries: 0 configured, none needed; no failures in this run. Skipped in WebKit: J2 song playback (no WebAudio in this build) and the skip-link keyboard test (WebKit does not Tab to links by default). Logs: `verification-logs/grants-change/`.

### Not verified
Real Supabase and PostgREST behaviour of the grants (including the upsert column grants), Storage uploads, and CI.

### Pre-commit checks (all local)
| Check | Result |
|---|---|
| Reviewed change set | 25 files, byte-identical to the proposal before any edit; afterwards only documentation and specs in that set changed |
| Six migrations in sequence over existing data (both baselines) | pass. Migration 3 adds the media bucket; 4 removes the one orphaned role and the SVG type, as designed; 1, 2, 5 and 6 change no existing row; 6 can be re-run |
| RLS | 31 policies identical before and after migration 6 (27 public, 4 storage); RLS on 12/12 tables |
| Parent isolation, anon, `service_role` | cross-parent read, change and delete refused or empty; anon and `service_role` refused on private tables |
| Least privilege | 65 of 69 grants needed by an app operation; the four others are listed with reasons in `docs/api-and-database.md` |
| Found | an account that predates migration 1 cannot add child profiles (R-15) |

Evidence: `verification-logs/grants-change/precommit-db.{mjs,log}`, `precommit-db-tests.log`, `placeholder.log`. App queries were modelled in SQL; real PostgREST is unverified.

## I. Post-commit readiness review (2026-11-27, after `ea74541`; committed with §J)
Scope: local repository and local tests only. No Supabase or GitHub call, push, migration to a hosted project, Auth change, function deployment, data change or database role action.

### Existing accounts (ACC-8)
- **Cause:** migration 1 creates `parents` rows only from an `AFTER INSERT` trigger on `auth.users` and never fills in existing accounts. Adding a child then violates `children_parent_id_fkey`; saving a language updates no row. Not a privilege or RLS refusal: the table owner gets the same error.
- **Fix:** migration `20261127110000_backfill_parents.sql` (**7th**; data only). The six earlier files are unchanged.
- **Tests** (`backfill.test.ts`, both default-privilege baselines): defect reproduced; fresh project; one run of all migrations over existing accounts; upgrade from migration 6; soft-deleted accounts skipped; existing rows unchanged; cross-parent read, insert, change and delete denied or empty; anon and API inserts refused; re-run; cascade on deletion.
- **Grants and RLS before (6) and after (7):** 69 anon/authenticated grants, 31 policies (27 public, 4 storage), RLS on 12/12 tables, default privileges and function definitions identical on both baselines.

### Account-deletion placeholder
- Before: 10 of 54 cases (3 engines × 320/360 px × 9 languages) clipped, all Tamil or Malayalam. After: 0 of 54; typing `DELETE` enables the button in 54 of 54; smallest field 212 px wide, 44 px high; no sideways scroll; no outside network request.
- Fix: the placeholder is the literal word `DELETE`; the translated instruction remains in the label.
- Screenshots from the running test build: `verification-logs/screenshots-delete/{before,after}/` (git-ignored).

### Grant review
Recommendations in `docs/api-and-database.md`; nothing changed (D-022). Evidence: `verification-logs/grant-review/`.

### Complete local suite
Command: `node scripts/verify-local.mjs` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set to fake local values. No code, test or migration file changed afterwards.
| Step | Command | Exit | Time | Result |
|---|---|---|---|---|
| Lint, format, token gate, typecheck, unit, DB | `npm run check` | 0 | 59 s | 0 lint errors / 5 warnings (`react-refresh/only-export-components`) · **208** unit/component · **220** DB |
| Build | `npm run build -w apps/web` | 0 | 5 s | warning: a chunk exceeds 500 kB minified |
| Bundle size | `npm run weight -w apps/web` | 0 | 1 s | **242,835 B / 256,000 B** |
| Chromium | `playwright test --project=chromium` | 0 | 402 s | **194 passed** |
| Firefox | `… --project=firefox --workers=1` | 0 | 135 s | **38 passed** |
| WebKit | `… --project=webkit --workers=1` | 0 | 168 s | **36 passed, 2 skipped** (J2 song playback: no WebAudio; skip link: WebKit does not Tab to links) |
| Clean clone of `ea74541` plus these changes | `npm ci`, check, build, weight | 0 each | — | 208 unit, 220 DB, 242,801 B; browser tests not run there |

No retries or failures. Firefox and WebKit now also run the 18 narrow-screen tests. CI has not run.

### Not verified
Hosted Supabase behaviour of any migration, including whether the migration role can read `auth.users`; real devices; CI.

## J. Final local migration and UI cleanup (2026-11-27; commit approved)
Extends §I (same uncommitted tree) and is committed with it. No GitHub or Supabase contact, push, hosted migration, Auth change, function deployment, data change or login-role action.

- **Migration 7** (existing accounts): unchanged since §I.
- **Migration 8** `20261127120000_grant_cleanup_and_translation_time.sql`: removes signed-in `SELECT languages`, API `DELETE content_items` and `UPDATE (updated_at)` on translations; adds trigger `content_translations_touch` (caller's rights, fires only on content or status change, no `EXECUTE` grant). Anonymous language read kept.
- **Compared with `ea74541` (6 migrations),** both default-privilege baselines, fresh and upgraded: 31 policies identical; RLS 12/12; grants 69 → 66, exactly those three removed and none added; child profiles and translations unchanged; documented check queries give the expected answers.
- **Language saving:** success only when the account row returns the new value; failure is localized, restores the last confirmed language and can be retried; the selector shows the language in use.
- **Errors:** no database or server text in the grown-up screens. Remaining English app messages are the next localization work item (ACC-9).
- **Delete box:** 0 of 54 cases clipped on the final code; typing `DELETE` enables deletion in 54 of 54; no outside request. `before/`, `after/` and `final/` screenshots are kept in `verification-logs/screenshots-delete/`.
- **Tests written first and seen failing:** backfill, migration 8, language saving and raw-text cases.
- **Earlier expectations changed on purpose:** admin delete through the API and signed-in language read are now refused.

### Complete local suite
`node scripts/verify-local.mjs` with fake local Supabase values. No code, test or migration file changed afterwards.
| Step | Command | Exit | Time | Result |
|---|---|---|---|---|
| Lint, format, token gate, typecheck, unit, DB | `npm run check` | 0 | 61 s | 0 lint errors / 5 warnings (`react-refresh/only-export-components`) · **224** unit/component · **283** DB |
| Build | `npm run build -w apps/web` | 0 | 5 s | warning: a chunk exceeds 500 kB minified |
| Bundle size | `npm run weight -w apps/web` | 0 | 1 s | **243,071 B / 256,000 B** |
| Chromium | `playwright test --project=chromium` | 0 | 424 s | **194 passed** |
| Firefox | `… --project=firefox --workers=1` | 0 | 166 s | **38 passed** |
| WebKit | `… --project=webkit --workers=1` | 0 | 173 s | **36 passed, 2 skipped** (J2 song playback: no WebAudio; skip link: WebKit does not Tab to links) |

No retries or failures. CI had not run when this was written (see §K). Hosted Supabase behaviour is unverified.

## K. CI failure on `5fcef4a` and its fix (2026-11-27; committed as `f3e1105`, CI passed)
While the fix was prepared, GitHub Actions was read only, in the browser, with no push, repository or workflow setting change, Supabase action or deployment. The fix was then committed with the owner's approval and pushed to `main`; the result is under "CI result on `f3e1105`" below.

### What failed
Run [45969270738](https://github.com/RejiKumar/Wonderiva/actions/runs/45969270738) (push to `main`, commit `5fcef4a`), job `check`, step `npm run check`:
- `src/App.test.tsx` › content language is independent of interface language (I18N-2) › Tamil content stays Tamil after switching the interface language
- `AssertionError: expected 'en' to be 'ml'` at `src/App.test.tsx:138`
- 1 failed, 223 passed (224). Exit code 1.

Skipped as a result: the database tests, build, bundle gate, browser install and browser tests. The same assertion failed in run 45612185455 (`fca10f8`).

### Cause
`loadLanguage` imports the Malayalam bundle on demand and sets `<html lang>` only after it arrives. The test read the attribute straight after choosing the language; the queries before it found elements without waiting for that import. It passed when the import was quick (local runs) and failed when it was slow. For the same reason the content assertions could run before the interface had changed. Reproduced locally: the unchanged test with the import delayed by 300 ms gives the same error on the same line.

### Fix
`App.test.tsx` only: wait (`waitFor`) for `<html lang="ml">` directly after switching, before the unchanged checks that the content filter and the Tamil card stayed the same. No assertion removed, no timeout, retry, workflow or application change.

| Check of the fixed test | Result |
|---|---|
| `App.test.tsx`, normal | 10 / 10 passed |
| Malayalam and Arabic imports delayed 300, 1500, 3000 ms | 10 / 10 passed each time |
| Malayalam import never finishes (the test must fail) | failed (timed out at the default 5 s) |
| 20 repeated runs of the file | 20 / 20 passed |

### Replay of the CI steps
Fresh clone of `5fcef4a` plus the fix, LF checkout, `npm ci --offline`, `CI=1`, no Supabase variables, on Windows with Node 24. Browsers were already installed, so the install step was not run. Documents were edited afterwards; no code, test or migration file changed.

| Command | Exit | Time | Result |
|---|---|---|---|
| `npm run check` | 0 | 52 s | 0 lint errors / 5 warnings; formatting, token gate and typecheck passed; **224** unit/component; **283** DB |
| `npm run test -w apps/web -- --maxWorkers=2` (extra) | 0 | 37 s | 224 passed |
| `npm run build -w apps/web` | 0 | 5 s | warning: a chunk exceeds 500 kB minified |
| `npm run weight -w apps/web` | 0 | 1 s | **243,038 B / 256,000 B** (§J's 243,071 B was built with fake Supabase values) |
| `npm run test:e2e` (three engines together, 2 workers) | 0 | 666 s | **268 passed, 2 skipped**: Chromium 194, Firefox 38, WebKit 36 + the 2 known skips |

A first replay stopped at the format check because Windows Git checked the clone out with CRLF line endings; that was the replay's setup, and it was repeated with LF.

### CI result on `f3e1105` (read 2026-11-27)
Run [45978872373](https://github.com/RejiKumar/Wonderiva/actions/runs/45978872373) (CI #4), push to `main`, commit `f3e1105848ae2a0c803495a358b9a5142a4a7af3`: **Success**, total 24 m 22 s, no artifacts. One job, `check` ([140437406721](https://github.com/RejiKumar/Wonderiva/actions/runs/45978872373/job/140437406721)): **success**, 24 m 19 s.

| Step of `check` | Conclusion | Time |
|---|---|---|
| Set up job, checkout, setup-node | success | 3 s |
| `npm ci` | success | 10 s |
| `npm run check` | success | 1 m 26 s |
| `npm run build -w apps/web` | success | 3 s |
| `npm run weight -w apps/web` (**243,038 B / 256,000 B**) | success | under 1 s |
| `npx playwright install --with-deps chromium firefox webkit` | success | 1 m 10 s |
| `npm run test:e2e` | success | 21 m 20 s |
| Post steps and job completion | success | 4 s |

| Tests in CI | Result |
|---|---|
| Unit/component | **224** passed of 224, 24 files |
| Database | **283** passed of 283, 7 files |
| Browser, 270 tests with 2 workers | **269 passed, 1 skipped**, none failed: Chromium 194, Firefox 38, WebKit 37 + 1 skipped (skip link: WebKit does not Tab to links) |

- WebKit ran J2 song playback and passed it on this runner; the Windows runs above skip it.
- Annotations: 6 warnings. Five are the `react-refresh/only-export-components` lint warnings; one says `actions/checkout@v4` and `actions/setup-node@v4` target Node.js 20, which GitHub is deprecating.
- Speed: the slowest Chromium responsive audits took about 54 to 60 s on the runner, against a 90 s test limit.
- No earlier CI run for `fca10f8` or any later commit had reached the build, bundle or browser steps. `54c9d19` to `ea74541` have no run of their own. One passing run does not show that intermittent failures are gone.

### Still open
- R-19, **open application defect, not fixed**. Reproduced at loader level only: with the Malayalam bundle delayed, `loadLanguage('ml')` followed by `loadLanguage('en')` ends in `ml`. Inferred from the code and **not reproduced in the interface**: choosing a second language while the first is downloading would leave the interface in the first, with the address and selector showing the second. (Reproduced in the interface later the same day, after this run: `specs/05-implementation/milestone-language-reliability.md` §3.1.)
- R-13 (WebKit admin test) and R-18 (saved language not read back) are unchanged.
- The Node.js 20 deprecation notice above.
- Hosted Supabase behaviour is unverified.

## L. Language reliability, R-19 and R-18 (2026-11-27; committed locally, not pushed)
> **Correction, 2026-11-28:** a pre-push review of `14e9870..5e85d3e` found that A-8 did not hold and that B-6, B-7 and B-16 had no browser test. The results below are kept as run; see §M.
No push, GitHub or Supabase contact, hosted migration, Auth change, deployment or data change. Browser tests use a simulated account on a local build.

| Commit | Content |
|---|---|
| `d688131` | Plan and the owner's decisions D1–D8 |
| `da9f600` | I18N-9: reliable language switching (R-19) |
| `21ce60f` | Migration 9 `20261127130000_language_choice.sql` and its tests (D5) |
| `81817f4` | ACC-10: saved language restored (R-18) |
| `c3b4955` | Records |
| `bf645ee` | A-8 fix: the saved language returns after a failed save and a failed download |
| `107ac5e` | R-23 fix in the browser test helper |
| the commit after these | Records (this text) |

The migration precedes the application part of ACC-10 because the app reads the new column.

### Replay of the CI steps
Fresh clone each time, LF checkout, `npm ci --offline`, `CI=1`, no `VITE_` variables, Windows, Node 24; browser install skipped (already installed).

Final code, `107ac5e`:
| Command | Exit | Time | Result |
|---|---|---|---|
| `npm run check` | 0 | 77 s | 0 lint errors / 5 existing warnings; formatting, token gate, typecheck; **331** unit/component (30 files); **313** database (8 files) |
| `npm run build -w apps/web` | 0 | 6 s | existing warning: a chunk exceeds 500 kB minified |
| `npm run weight -w apps/web` | 0 | 1 s | **245,546 B / 256,000 B** (baseline 243,038; 10,454 B left) |
| `npm run test:e2e` | 0 | 757 s | **326 passed, 2 skipped**: Chromium 214, Firefox 57, WebKit 55 + 2 known skips (J2 song playback on this Windows build; skip link) |

Slowest browser test: Chromium 34.7 s of 90 s, WebKit 48.6 s of 180 s. Slow-network shell 8.7 s. No retry, timeout, worker or budget setting changed.

All four replays:
| # | Commit | Check, build, weight | Browser tests |
|---|---|---|---|
| 1 | `81817f4` | passed | **failed**: 324 passed, 2 WebKit failed (R-23) |
| 2 | `81817f4` | passed | 326 passed, 2 skipped |
| 3 | `bf645ee` | passed | **failed**: 325 passed, 1 WebKit failed (R-23) |
| 4 | `107ac5e` | passed | 326 passed, 2 skipped |

### R-23: intermittent WebKit hang in the test helper (cause established, fixed)
Two `language-switch.spec` cases (both in run 1, one of them again in run 3) stopped at 180 s inside `page.evaluate(() => import(chunkUrl))`. The first run's traces were lost and about 290 repeats did not reproduce it; the replay script was changed to keep traces. The third run did, and its trace shows:
- the application's request for the held Tamil chunk was released and the page was fully in Tamil;
- the helper's own `import()` made WebKit request the chunk a second time;
- the helper was still holding requests, so that second request was never answered.

A defect in the test helper; the application behaved correctly. `107ac5e`: after a release every later request for the bundle goes through, and the helper first waits for the application's request to finish. Assertions unchanged. Afterwards: 198 of 198 repeated language tests in three engines, all 11 still failing for the original reason on `d688131`, and replay 4.

### A-8 defect found in final review (fixed)
If the save of one choice failed while a later choice was downloading, and that download then failed, the grown-up screen stayed on a language the account did not hold. Before `bf645ee` a test failed when the save failed first (the other order passed); both orders pass after.

### Evidence that the tests detect the defects
| Run on the earlier code | Failed as expected |
|---|---|
| Task A unit/component tests | 26 |
| `language-switch.spec` on `d688131` (Chromium) | 11 of 11 |
| `languageChoice.test` without migration 9 | 22 failed, 6 not run |
| Task B unit/component tests | 59 |
| `saved-language.spec` on `21ce60f` (Chromium) | 8 of 8 |

Unit suite repeated 16 times on the Task B tree (default, 2 and 32 workers): 329 passed every time; 6 more times with the A-8 fix: 331 passed. Full browser runs also passed on the Task A tree (302 + 2 skipped) and the Task B tree (326 + 2 skipped).

### Changes to earlier tests
- `parentArea.test` "lets only the latest choice decide": waits for the first choice to appear before the second (writes are sequential, D2). Assertions unchanged.
- `routes.test` "creates a profile": waits for the name it asserts. The race was reproduced on earlier code with a 20 ms delay.
- Shared fake account: can be read; `getUser` follows the session. Browser sign-in helper: simulates the account row every account has (ACC-8).
- `cleanup.test`: 9 migrations.
- `playwright.config.ts`: Firefox and WebKit also run `language-switch` and `saved-language`.

### Not verified
CI on these commits; hosted Supabase (reading, writing, RLS, migration 9); real devices and screen readers; installed Safari and Chrome versions' handling of a failed import; behaviour after a real redeployment; native review of the new strings (`common.languageFailed`, `common.reload`, `parentArea.languageNotLoaded`).

## M. Pre-push corrections (2026-11-28; local commit, not pushed)
No push, fetch, GitHub or Supabase contact, hosted migration, Auth change, deployment or data change. Browser tests use a simulated account on a local build. Findings and state model: `milestone-language-reliability.md` §13.

### Review run before the corrections (on `5e85d3e`)
`npm run check`, build and weight passed (331, 313, 245,546 B). The first browser run **did not start**: the test web server's build exited 3221225477 and no test ran. The second passed: 326 + 2 skipped. Five probes reproduced H-1 and L-1, L-2.

### Seen failing first
| Run on the earlier code | Result |
|---|---|
| New component and controller tests (34) | 29 failed; the 5 that passed guard behaviour that already worked |
| `language-switch` and `saved-language` specs, three engines | 20 failed, 82 passed |
| "later visit" browser test after adding a settle step, 5 repeats × 3 engines | 15 of 15 failed |
| "gives the choice up" component test (C-1), added when C-1 was found | failed |

One new browser test first passed on the unfixed code in Firefox by seeing the notice just before it was removed; it now asserts again after the page settles. The account-area browser tests were strengthened after these red runs (the settle step, and a wait for the child page); their final versions ran in the breakage checks and the full verification, not again against the unfixed code.

### A failure during the correction
The first browser run of the corrected code: 101 passed, **1 failed** (WebKit, "later visit"). The retained trace showed the address already at `/es` while the child page had not yet asked for its language; the released Hindi download was still the latest choice, was shown and saved, and `/` moved to `/hi`. An application defect (C-1), fixed. Afterwards 30 of 30 repeats passed in three engines.

### Do the browser tests for existing behaviour detect a break?
In a scratch copy, each behaviour was broken on purpose (Chromium). All were caught: saved language put back over a newer choice (M-1; the two "both are said" tests fail); recovery page without the saved language (B-16); signed-out visitor given the stored copy (B-6); account queried while signed out (B-6); late answer overriding a newer save (B-7); late answer moving the screen after a failed choice (B-7); start-page correction taking focus (L-3); no saving status. The first version of the signed-out query break sent no request, because the read function also refuses; the break was corrected, not the test.

### Random sequences
A temporary probe ran seeded random sequences of choices, download and save results, leaving, returning and Try again, and checked the rules after each settled. Corrected code: **1800 sequences (1173 refused saves), 0 violations**. The same probe on `5e85d3e`, first 600: **17 violations**. A first, stricter rule flagged 6 sequences in which a choice failed before the saved language had appeared; that is the D1/B-7 behaviour, and the rule was narrowed to refused languages. One run of 4000 exceeded the probe's own 900 s limit and gave no result.

### Full verification
Fresh clone of `5e85d3e` plus the changes, LF checkout, `CI=1`, no `VITE_` variables, Windows, Node 24; browser install skipped (already installed).

| Command | Exit | Time | Result |
|---|---|---|---|
| `npm ci --offline --no-audit --no-fund` | 0 | 21 s | installed |
| `npm run check` | 0 | 87 s | 0 lint errors / 5 existing warnings; formatting, token gate, typecheck; **366** unit/component (32 files); **317** database (9 files) |
| `npm run build -w apps/web` | 0 | 7 s | existing warning: a chunk exceeds 500 kB minified |
| `npm run weight -w apps/web` | 0 | 1 s | **246,051 B / 256,000 B** (was 245,546; 9,949 B left) |
| `npm run test:e2e` | 0 | 846 s | **371 passed, 2 skipped**: Chromium 229, Firefox 72, WebKit 70 + 2 known skips (J2 song playback on this Windows build; skip link) |

Slowest browser test: Chromium 33.7 s of 90 s, WebKit 47.0 s of 180 s. No retry, timeout, worker, budget, CI or Playwright setting changed.
The full verification passed on its first run. The browser-build crash seen in the review did not recur, including in 20 further repeats of that build.

### Changes to earlier tests
No earlier test or assertion was removed or changed. The shared browser helper gained held reads, held writes, a held-download failure, a settle step and an accessibility scan; the simulated account answers as before when nothing is held.

### Not verified
CI on these commits; hosted Supabase (reading, writing, RLS, migration 9, API schema refresh); real devices and screen readers; installed Safari and Chrome; behaviour after a real redeployment; native review of four strings.

## N. Corrections to §L and §M (2026-11-28; records only, state of `47a4e77`)
§L and §M are kept as written. Their command results stand as the record of those runs; the statements below about what the results show were wrong or overstated. Details: `milestone-language-reliability.md` §14.

| Where | Statement | Correction |
|---|---|---|
| §M "Changes to earlier tests" | "No earlier test or assertion was removed or changed" | Literally true, but the `account-i18n` Arabic selector test had been vacuous since `81817f4`: its simulated account answers the read with Arabic, so it passes without the selector (T-3). The browser pass counts in §L and §M include it |
| §M C-1 | "An application defect (C-1), fixed" | Partly fixed: a download ending between the address change and the removal of the account screen is still shown and saved (F2) |
| Milestone §13.1 C-2 (cited by §M) | sign-out and account change, found by new tests and corrected | The account-change half has no test that fails when its check is removed (T-4) |
| §M random sequences | 1800 sequences, 0 violations | The probe is not committed, and its description includes neither the account-read Retry (F3) nor a browser router (F2) |
| §L, §M "Not verified" | native review of three, then four, strings | All 259 translated strings per non-English locale are unreviewed (`docs/localization.md`) |
| Milestone §13.5, R-25 (cited by §M) | choosing again or reloading recovers a stalled operation | Choosing again does not |

### Checks run for this correction
Scratch clone of `47a4e77`, Windows. Temporary probe tests and one-line source changes were removed afterwards.

| Command | Exit | Result |
|---|---|---|
| `npm ci --offline --no-audit --no-fund` | 0 | installed |
| `npx vitest run` (in `apps/web`), unchanged code | 0 | 366 of 366 passed (32 files) |
| same, account check removed from `follow` | 1 | 365 passed, 1 failed (sign-out test) |
| same, release of the kept language removed from `leave()` | 0 | 366 passed |
| same, release removed from `retryRead` | 0 | 366 passed |
| 8 probe cases, first run: stalled download, save and read; Retry during a save; account change; router timing (2); second account | 1 | 5 ran to completion; the router and second-account cases did not, because of faults in the probe (a wrong link selector; a timeout, cause not established) |
| corrected probe, the 3 remaining cases (`-t "F2|L-1"`, 20 s probe timeout) | 0 | 3 ran |
| corrected probe, all 8 cases, default timeout | 0 | 8 of 8 ran. The probes log state instead of asserting it: the logs show R1, R2 (F2), F3, R5 and the correct account change |
| probe: account change with the check removed | 0 | the next account showed the earlier account's language |

Not run for this correction: browser tests, database tests, build, weight, CI, any hosted check. **R-18 and R-19 remain open and unverified in CI and hosted environments.**

## O. Release-review remediation (2026-12-02; local, uncommitted, on `47a4e77`)
Records and evidence for the fixes in `specs/05-implementation/milestone-language-reliability.md` §15, `docs/accessibility-testing.md`, `docs/release-runbook.md`, `docs/rollback-and-recovery.md` and `docs/reference-data.md`. §L to §N are kept. **Nothing here ran in CI, on Linux, in a real browser outside Playwright, or against any hosted project.** R-18 and R-19 stay open.

### Verified tree
Fresh LF clone of `47a4e77` plus the 94 changed or new files (9,470 lines added, 378 removed), made from the local repository only (`verify-final.sh`). Tree id `8a89876dff5daa72f80a7b2b9ad9d096316e8418`. No `VITE_` variable in the environment. This section, the pointer in `docs/verification-report.md` and two status notes in the execution controller and traceability were added afterwards; no other file changed.

| Command (CI=1, Windows) | Exit | Result |
|---|---|---|
| `npm ci --offline --no-audit --no-fund` | 0 | installed |
| `npm run check` (375 s) | 0 | lint 0 errors, 5 warnings (the 5 that exist at baseline); Prettier, tokens, typecheck pass; unit and component **496 passed** (37 files); database **462 passed** (13 files); release **120 passed** (4 files); no skips |
| `npm run build -w apps/web` | 0 | |
| `npm run weight -w apps/web` | 0 | first load **248,117 B of 256,000 B** (7,883 B left; 246,051 at `47a4e77`, +2,066). `budget.json` unchanged |
| plain build with a dummy `apps/web/.env.local` holding two random markers | 0 | markers found in `dist`: **0** (file removed afterwards); then rebuilt and weighed again (exit 0, same size) |
| `npm run test:e2e` (45.9 min) | 0 | 784 tests: **778 passed, 6 skipped, 0 failed**. Chromium 366 passed; Firefox 207 passed, 2 skipped; WebKit 205 passed, 4 skipped. The skips: two older WebKit conditional ones (J2 song playback, skip link) and four by-design cases that pick from an open select list, which only Chromium supports |

An earlier full run of the same tree before one test fix (45.3 min): 777 passed, 6 skipped, **1 failed**: `a11y-reflow.spec.ts` "focus entering a header that stays leaves the reader where they were" (Chromium; page at 169 instead of 600). Cause: the test scrolled in the same frame as its focus change, and the page's own one-frame answer to a focus change then scrolled back. Reproduced 3 of 40 times, fixed by waiting one frame after the focus change (test only), then 100 of 100 passed. The final run above is on the fixed tree. Not a limit, retry or skip change.

### Failure-first evidence (recorded by the agents and the orchestrator; dated 2026-11-28 to 2026-12-02)
| Work | Against | Result |
|---|---|---|
| Language fixes (F1 to F3, A4-2, T-1 to T-6) | `47a4e77` sources | unit: 57 failed, 392 passed; Chromium browser 9 failed, 42 passed; notice spec 15 of 15 failed in 3 engines; F2 router tests 11 of 17 failed; 19 deliberate breaks of the final code all caught |
| Save ordering in the database | `47a4e77` code, orchestrator | `saveOrder.test.ts` 7 of 11 failed; the independent reviewer then broke the version condition in the final code: 6 failed |
| Accessibility (A4-1, A4-3) | stubs of the old behaviour | unit 29 failed, 7 passed; `Layout.test` 1 failed; browser: first version of the new specs 59 failed, 22 passed in Chromium; 21 deliberate breaks of the final code caught. Two breaks survived (open-list picks cannot be driven in headless Chromium; text contrast over the gradient cannot be judged by axe) |
| Reference data, maintenance SQL, migration recovery | round-one files | 32 failed, 90 passed |
| Release build | round-one scripts | release safety 32 failed, 5 passed; the orchestrator's second-review cases 6 of 6 failed on the round-two script |
| Maintenance blocks | round-two document | 8 failed (typed commit, delete and re-insert) |

### What did not go cleanly
- All three working agents and the reviewer hit the 5-hour usage limit at least once and were resumed. Runs cut off by this were rerun from the start, as noted in the agents' reports.
- One WebKit run of `notice-focus.spec.ts` stalled for 168 s in a wait for two animation frames (1 of 296 runs on that state); one WebKit `a11y-reflow` case stalled once in a similar wait. Neither recurred in the final runs; cause not established (R-35).
- One earlier browser run of the accessibility agent was contaminated by running at the same time as another agent's, and was discarded.
- The accessibility agent copied a wrong path by mistake into its own scratch folder (Git for Windows installation files, about 320 MB) and removed it. Nothing outside its scratch folder was touched.
- The release agent and the reviewer used throwaway local PostgreSQL 16 and 18 servers on 127.0.0.1, stopped and deleted afterwards. No hosted database was contacted.
- A leftover `tail` process of the reviewer was stopped by the orchestrator after its command line was checked.
- Two of the accessibility agent's commands were blocked (a removal safety check and the auto-mode classifier); nothing in either ran. It then edited `notice-focus.spec.ts` (stricter: the header exemption was removed), later also with Python scripts; the orchestrator reviewed that diff. `keyboard.spec.ts` was replaced by the orchestrator after the owner approved it (D-051).

### Changes to earlier tests (all listed; none loosened)
`languageSwitch.test.tsx` "does not download it twice" replaced by two cases (one further attempt); `languageSave.test.tsx` "sends one write at a time" replaced (PD-4) and three cases reworked; `lib/auth.test.ts` mock follows the new query; shared fakes and browser helpers emulate the database's choice version; `account-i18n.spec.ts` Arabic switch no longer mocks the answer; `keyboard.spec.ts` "language select and filters work from the keyboard" replaced (D-051); `notice-focus.spec.ts` exemption removed; `releaseOrder.test.ts` retitled. No timeout, retry, worker, budget or CI setting changed; no test skipped or deleted.

### Not verified
CI on these changes; Ubuntu or any non-Windows system; hosted Supabase (reads, saves through PostgREST, RLS, migration 9, the delete-account function, SQL editor behaviour); real devices, screen readers, real zoom, operating-system select lists; installed-app update behaviour; the production reference-data script on any hosted project; native review of `nav.applyLanguage` and all other strings.

## P. Owner decisions PD-1 to PD-9 (2026-12-08; local, uncommitted, on `47a4e77`)
Decisions: milestone §16. Approval summary: `specs/07-governance/product-owner-approval-report.md`. §O is kept. **Nothing here ran in CI, on Linux, in Safari or on any device, or against any hosted project.**

### Verified tree
Fresh LF clone of `47a4e77` plus the working-tree changes, from the local repository only. Tree id `076437fc874ac7598318854bce50a790d7798f58`. It also held one stray build-info file left by a manual `tsc -b` (not part of the change set, not copied back; the project's own typecheck, `tsc --noEmit`, does not read it). Added or edited afterwards, documents only: this section, the approval report, the pointer in `docs/verification-report.md`, and items 11 and 12 in the execution controller's approval list.

| Command (CI=1, Windows) | Exit | Result |
|---|---|---|
| `npm ci --offline --no-audit --no-fund` | 0 | installed |
| `npm run check` (317 s) | 0 | lint 0 errors, 5 warnings (those at baseline); Prettier, tokens, typecheck pass; unit and component **511 passed** (38 files); database **462 passed** (13 files); release **120 passed** (4 files); no skips |
| `npm run build -w apps/web`, `npm run weight -w apps/web` | 0, 0 | first load **248,251 B of 256,000 B** (7,749 B left; +134 B on §O). `budget.json` unchanged |
| build with a dummy `.env.local` holding two random markers (in the scratch clone) | 0 | markers in `dist`: **0** |
| `npm run test:e2e` (42.7 min, retries 0) | 0 | 796 tests: **790 passed, 6 skipped, 0 failed**. Chromium 370 passed; Firefox 211 passed, 2 skipped; WebKit 209 passed, 4 skipped. Skips as in §O |

Not run: `npm run test:integration` (needs a hosted staging project).

### Failure first
- PD-9, component tests against the earlier `ParentArea`: 11 of 13 failed. Browser account tests against it: 9 failed (three engines).
- WebKit defect, before the fix: 2 component tests failed; the header and account browser cases failed in WebKit; the account case failed 10 of 10 repeats.

### Corrections to §O
- "No timeout… setting changed" left out that a new test in `a11y-focus.spec.ts` used `test.slow()`, which triples its limit. It is removed. Without it the slowest such cases took 53.8 s of 90 s (Chromium), 54.6 s and 51.0 s of 180 s (Firefox, WebKit) here. It also left out that the new release suite sets 120 s limits.
- The header selector was reported as verified with the WebKit defect above in it: no test moved to the same language again after Escape.
- The documents and specs among the 94 files numbered 22, not 21.


## Q. Staff controls, migration gate and `delete-account` hardening (2026-12-09; local, uncommitted, on `47a4e77`)
Full detail and the failure-first replays: `specs/07-governance/pre-push-safety-audit.md`. Clean LF clone, Windows, `CI=1`, retries 0.

| Command | Exit | Result |
|---|---|---|
| `npm run check` (rerun after one test-scope fix) | 0 | lint 0 errors / 5 warnings; **593** unit and component, **490** database, **136** release tests passed. First run exit 1: one release test looped over the new variable; fixed by scoping the loop, nothing weakened |
| `npm run build -w apps/web` | 0 | |
| `npm run weight -w apps/web` | 0 | **248,551 B of 256,000 B** |
| `npm run test:e2e` (57.2 min) | 0 | **793 passed, 6 skipped, 0 failed** (chromium 371, firefox 212, webkit 210); same six skips as §P |

**What it shows:** J9b (staff edit category, country, thumbnail and age range) passes on all three engines; the old local repository code failed it (check-constraint violation). The 13 behaviour and 3 static tests of the `delete-account` suite that distinguish the new function from the old one fail against the old source. **What it does not show:** the function under Deno or deployed, the migration statement being true of a real project, CI, real devices.

**Rerun on the final code tree (2026-12-09):** `npm run test:e2e` exit 0, 799 tests, 793 passed, 6 skipped (same six), 0 failed, 63.5 min (chromium 371, firefox 212, webkit 210). Only documents changed afterwards. Status: READY FOR STAGING CODE; **not** HOSTED STAGING VERIFIED (`specs/07-governance/pre-push-approval-package.md` §1).
