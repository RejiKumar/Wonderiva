# Outstanding decisions and approval register (2026-11-27)

On 2026-11-27 the owner approved local engineering work and these local commits: `54c9d19`, `56f8eb6`, `ea74541`, `5fcef4a` (backfill / grant cleanup), `f3e1105` (CI fix) and `14e9870` (CI closure record). GitHub `main` is at `14e9870` and its CI run passed. On the same day the owner approved the language-reliability plan with decisions D1–D8 and local commits for it; they are made (`d688131`, `da9f600`, `21ce60f`, `81817f4`, `c3b4955`, `bf645ee`, `107ac5e` and a final records commit) and **not pushed**. **Operations 2–4, and any push under 8 or 9, are not approved and have not been executed.** The numbering matches "Next milestone" in `specs/05-implementation/execution-controller.md`. On 2026-11-28 the owner instructed the pre-push corrections with a local commit once all local checks pass (the commit holding this text); no push.

## A. Approval requests
| # | Operation | Impact | Status |
|---|---|---|---|
| 1 | Local commits | Local history only | **Approved 2026-11-27** (`54c9d19`, `56f8eb6`, `ea74541`, `5fcef4a`) |
| 2 | `supabase db push` of the **9** migrations to `wonder-staging` (`htvwbvkeeyghsknocxbl`) | Creates schema, RLS, grants, trigger, storage bucket/policies; completes any existing accounts; adds the language-choice column and trigger (no value changed). Staging migration history empty at the last check (2026-11-27) | **Not approved.** Set `SUPABASE_DB_PASSWORD` to avoid a temporary login role |
| 3 | Set staging Auth settings by hand in the dashboard: Site URL; redirect allow-list incl. `/parent`, `/parent/reset`; minimum password length 8; require current password on | External settings change. Read on 2026-11-27: Site URL `http://localhost:3000`, allow-list empty, email confirmation **on** (keep), minimum password length **6**, current password required **off** | **Not approved** |
| 4 | Deploy edge function `delete-account` to staging | Needs the service-role secret to exist server-side in the project (set by Supabase; not shared with the assistant) | **Not approved** |
| 5 | Push local commits to GitHub `main` | Publishes the work and starts CI | **Approved 2026-11-27** for the four commits; done. CI then failed on `5fcef4a` |
| 6 | Commit the CI fix and its records, and push it | Local commit; the push starts CI again | Commit **approved 2026-11-27** (`f3e1105`); pushed to `main`; CI run [45978872373](https://github.com/RejiKumar/Wonderiva/actions/runs/45978872373) **passed** |
| 7 | Push the CI closure record (documents only) to GitHub `main` | Publishes the record and starts CI | **Approved 2026-11-27** (`14e9870`); done; CI run [45983392510](https://github.com/RejiKumar/Wonderiva/actions/runs/45983392510) **passed** |
| 8 | Commit the language-reliability planning records (documents only), and push them | Local commit; a push starts CI | Committed **2026-11-27** (`d688131`); push **not approved** |
| 9 | Implement the language-reliability milestone with local commits, and push them | Application, tests, one new migration file, records; a push starts CI | Local commits **done 2026-11-27**; push **not approved** |
| 10 | Correct the pre-push review findings with a local commit, and push it | Application, tests, records; one new interface string; a push starts CI | Local commit **instructed 2026-11-28**; push **not approved** |

`supabase config push` is **not** part of this register. It would apply every local default that differs from staging (OTP length, TOTP MFA, SMS confirmation, pooler, storage and more), not only the settings in operation 3 (`supabase config diff`, 2026-11-27).

## B. Other open decisions
| Decision | Owner | Notes |
|---|---|---|
| Should English saved before choices were recorded be restored? (R-22) | Owner | Default under D5: kept, not applied. Restoring it would treat every old default as a choice. No change without a decision |
| Confirm the correction's readings of D1 and the new "saving" status (milestone §13.3) | Owner | Needed before the language work is accepted |
| After sign-out the screen keeps the previous language (B-11): keep, or return to the browser language? | Owner | The plan keeps it; the D6 wording covers only the stored copy |
| Accept R-24, R-25 and R-27, or ask for a change | Owner | Milestone §13.5 |
| Specify the dedicated, secure administrative workflow (CMS-3, role assignment) | Owner | PARTIAL until then (D-018, D-019) |
| Temporary database login role | Owner | Evidence in `docs/supabase-login-role-report.md`; no cleanup performed. Decide whether to inspect/remove the role |
| Staging front-end origin | Owner | None exists; only localhost URLs can be allow-listed today |
| Brand: proceed with bare WONDER or a distinctive extension; commission professional clearance | Owner + counsel | `docs/brand-clearance-report.md` |
| ADR-006 pre-rendering for SEO | Owner | Proposed |
| Real domain | Owner | Placeholder `wonder.example` |
| Contact address for child-safety reports | Owner | Missing from parents page |
| Native-speaker translation review; licensed media; logo artwork | Owner / external | `docs/content-readiness.md` |
| Legal/privacy review | Counsel | No compliance claim made |
| Bundling Noto fonts (size vs rendering consistency) | Owner/engineering | `docs/content-readiness.md` |

## D. Prepared external operations (none approved)
| Operation | Target and command | Effect | Rollback |
|---|---|---|---|
| Push (rows 8–10) | GitHub `main`: `git push origin HEAD:refs/heads/main` from local `master`, never forced. First confirm no hosting service deploys automatically from the repository | Publishes the nine local commits and starts CI. Migration files are published, not applied | New revert commits, pushed with approval; history is not rewritten |
| Apply migrations (row 2) | `wonder-staging`: `supabase db push` with `SUPABASE_DB_PASSWORD`, **before** any app release that reads `language_selected_at` | All 9 migrations; checks in `docs/staging-checklist.md` §A | Per migration in `docs/deployment.md`; for 9: roll the app back first, then drop trigger, function and column (values kept, recorded choices lost) |

## C. Closed
| Item | Result |
|---|---|
| Language reliability decisions D1–D8 (2026-11-27) | Decided by the owner and recorded in `specs/05-implementation/milestone-language-reliability.md` §4.1. D5 forbids clearing existing English values |
| Grant review (2026-11-27) | Approved and implemented (D-022): migration `20261127120000`. Takes effect on staging only with operation 2 |
| API writes to taxonomy, topics, languages and roles (2026-11-27) | Stay restricted (owner, D-018); CMS-3 recorded as PARTIAL |
| Table grants on staging (2026-11-27) | Addressed locally by migration `20261127100000_explicit_grants.sql` (D-017). The revocation matches Supabase's default for new projects. Takes effect on staging only with operation 2 |
| Recovery state after sign-out (2026-11-27) | Fixed; ACC-3 and D-016 |
| Current password for ordinary changes (2026-11-27) | Required (owner decision, ACC-7, D-014). Server setting pending operation 3 |
| Email confirmation (2026-11-27) | Stays on (owner decision, D-015). `config.jsonc` now declares it |
| Minimum password length (2026-11-27) | Intended value is 8: app, requirements and `config.jsonc`. Staging still has 6 until operation 3 is approved |
| "production" label on the staging project (2026-11-27) | Expected. CLI 3.4.0 labels a target `production` when it is a project and `branch` when it is a preview branch; the name plays no part. Details in `docs/staging-acceptance-report.md` §E |
| Staging project name (2026-11-27) | `wonder-staging` (formerly `wonderiva-staging`), ref unchanged; confirmed by `supabase projects list` |
