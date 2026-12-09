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
| 11 | Commit the release-review remediation of 2026-12-01 and push it | Application, tests, scripts, records; a push starts CI | **Not approved.** Uncommitted in the working tree **2026-12-08:** still not approved; the tree now also holds the PD-9 change and the decision records. |
| 12 | Run `supabase/reference/production-reference-data.sql` on a hosted project | Inserts languages, countries and categories | **Not approved.** The lists need approval first (R-37) |

**2026-12-08:** the product owner decided PD-1 to PD-9 (section B) and approved **no** Git commit, push, CI run, deployment, migration or Supabase operation.

`supabase config push` is **not** part of this register. It would apply every local default that differs from staging (OTP length, TOTP MFA, SMS confirmation, pooler, storage and more), not only the settings in operation 3 (`supabase config diff`, 2026-11-27).

## B. Other open decisions
| Decision | Owner | Notes |
|---|---|---|
| Should English saved before choices were recorded be restored? (R-22) | Owner | Default under D5: kept, not applied. Restoring it would treat every old default as a choice. No change without a decision |
| Confirm the correction's readings of D1 and the new "saving" status (milestone §13.3) | Owner | **Decided 2026-12-08:** accepted (PD-1 to PD-3) |
| After sign-out the screen keeps the previous language (B-11): keep, or return to the browser language? | Owner | The plan keeps it; the D6 wording covers only the stored copy |
| Accept R-24, R-25 and R-27, or ask for a change | Owner | Milestone §13.5 |
| PD-1: after a failed save, return to the saved language at once even while a newer language downloads? | Owner | **Accepted 2026-12-08** (D-054) |
| PD-2: keep "Saving your language…" until the account confirms? | Owner | **Accepted 2026-12-08** (D-054). R-25 stays a separate open acceptance |
| PD-3: after a choice fails before the saved language appears, keep the earlier language with a notice until the user leaves? | Owner | **Accepted 2026-12-08** (D-054) |
| PD-4: send a later save at once, ordered by the choice version, with one extra read per save (replaces one write at a time)? | Owner | **Accepted 2026-12-08** (D-055): migration 9 applied and verified on the target project before the new application is released |
| PD-5: leave a choice stored elsewhere in place and report "not saved"? | Owner | **Accepted 2026-12-08** (D-056) |
| PD-6: reword A-8, or change what shows when the saved language cannot be downloaded? | Owner | **Decided 2026-12-08** (D-057): behaviour retained, A-8 reworded |
| PD-7: keep the held choice and "Change language" button on the header selector (new string, unreviewed)? | Owner | **Accepted provisionally 2026-12-08** (D-058). Open gate: native review of `nav.applyLanguage` |
| PD-8: header stays only up to one third of the window (alternative: one quarter); navigation reached by scrolling up in small windows? | Owner | **Accepted 2026-12-08** (D-059): one third |
| PD-9: apply the same hold-and-confirm to the account-screen selector (R-42)? | Owner | **Accepted 2026-12-08** (D-060); implemented, uncommitted |
| Approve the production reference lists; are cultures and topics needed? | Owner | R-37; `docs/reference-data.md` |
| **Decided 2026-12-09 (D-063):** parent profile editing is an explicit v1 non-goal | Product owner | Not built, not a defect (ACC-11) |
| **Decided 2026-12-09 (D-065):** staff set category and country, and edit thumbnail and age range after creation, in v1 | Product owner | Implemented in the working tree, local checks only (CMS-1) |
| **PD-10: decided 2026-12-09 (D-074):** child profiles remain a list in v1 (option A). The `/parent` sentence is not added, awaiting nine-language review | Product owner | `07-governance/child-profile-decision.md`; R-49 stays open as a documented limitation |
| **PD-11: decided 2026-12-09 (D-075):** thumbnail file upload is outside v1; the address field stays | Product owner | D-066 |
| **SD-1: option A approved 2026-12-09 (D-076),** subject to the exact reviewed SQL and rollback (reviewed and tested in memory) | Product owner | `docs/staff-games-security-decision.md`. **No migration file exists and nothing is applied.** Adding migration 10 and the control, and applying it anywhere (GATE B), each need their own approval. Optional hardenings not approved |
| **D-069 approved 2026-12-09 (D-072); D-070 approved as code (D-073)** | Product owner | Deploying `delete-account` is not approved (controller item 4) |
| **D-067 approved 2026-12-09 with SVG refused in bucket addresses (D-071)** | Product owner | Reading recorded in D-071: site `/thumbs/*.svg` stays allowed |
| **GATE A terms 2026-12-09 (D-077):** one consolidated local commit on `wonder/rc1-pre-staging`; read-only fetch and checks; push of that branch only, if every check passes; no merge to `main` | Product owner | `07-governance/pre-push-approval-package.md`; result in the controlled pre-staging release report |
| Production domains and e-mail sender configuration | Owner | **Pending, not approved** (2026-12-08). `docs/release-runbook.md` §0, §6 |
| Production backup frequency, retention and restore policy | Owner | **Pending, not approved** (2026-12-08). `docs/rollback-and-recovery.md` |
| Add an update prompt for installed apps? | Owner | **Pending, not approved** (2026-12-08). Not implemented (R-39) |
| Whether public sign-up is open in production | Owner | Pending. `docs/release-runbook.md` §0 |
| Production build policy on uncommitted changes | Owner | **Pending, not approved** (2026-12-08). The release command in the working tree already refuses a production build with uncommitted changes, including files hidden only by a personal ignore list (D-049, an engineering choice) |
| Keep staging out of search engines? | Owner | **Pending, not approved** (2026-12-08). Nothing in the repository does this |
| Corrected descriptions of R-24 and R-25 | Owner | The request above for R-24 and R-25 rested on wrong statements (milestone §14.1 R1, R5). Decide on the corrected text |
| Should `/parent/reset` also report a failed read of the saved language (D7)? | Owner | Added 2026-11-28. At `47a4e77` only `/parent` does |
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
| Product decisions PD-1 to PD-9 (2026-12-08) | Decided by the owner: D-054 to D-060, milestone §16. PD-7 is provisional and PD-4 carries a release prerequisite |
| Grant review (2026-11-27) | Approved and implemented (D-022): migration `20261127120000`. Takes effect on staging only with operation 2 |
| API writes to taxonomy, topics, languages and roles (2026-11-27) | Stay restricted (owner, D-018); CMS-3 recorded as PARTIAL |
| Table grants on staging (2026-11-27) | Addressed locally by migration `20261127100000_explicit_grants.sql` (D-017). The revocation matches Supabase's default for new projects. Takes effect on staging only with operation 2 |
| Recovery state after sign-out (2026-11-27) | Fixed; ACC-3 and D-016 |
| Current password for ordinary changes (2026-11-27) | Required (owner decision, ACC-7, D-014). Server setting pending operation 3 |
| Email confirmation (2026-11-27) | Stays on (owner decision, D-015). `config.jsonc` now declares it |
| Minimum password length (2026-11-27) | Intended value is 8: app, requirements and `config.jsonc`. Staging still has 6 until operation 3 is approved |
| "production" label on the staging project (2026-11-27) | Expected. CLI 3.4.0 labels a target `production` when it is a project and `branch` when it is a preview branch; the name plays no part. Details in `docs/staging-acceptance-report.md` §E |
| Staging project name (2026-11-27) | `wonder-staging` (formerly `wonderiva-staging`), ref unchanged; confirmed by `supabase projects list` |
