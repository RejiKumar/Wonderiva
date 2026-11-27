# Outstanding decisions and approval register (2026-11-27)

On 2026-11-27 the owner approved local engineering work and two local commits: `54c9d19`, and the password-security follow-up. **Nothing is pushed. Operations 2–5 are not approved and have not been executed.** The numbering matches "Next milestone" in `specs/05-implementation/execution-controller.md`.

## A. Approval requests
| # | Operation | Impact | Status |
|---|---|---|---|
| 1 | Local commits | Local history only | **Approved 2026-11-27** (`54c9d19`, then the follow-up) |
| 2 | `supabase db push` of the **5** migrations to `wonder-staging` (`htvwbvkeeyghsknocxbl`) | Creates schema, RLS, storage bucket/policies; empty migration history on 2026-11-27 | **Not approved. Blocked:** see the table-grants decision below |
| 3 | Set staging Auth settings by hand in the dashboard: Site URL; redirect allow-list incl. `/parent`, `/parent/reset`; minimum password length 8; require current password on | External settings change. Read on 2026-11-27: Site URL `http://localhost:3000`, allow-list empty, email confirmation **on** (keep), minimum password length **6**, current password required **off** | **Not approved** |
| 4 | Deploy edge function `delete-account` to staging | Needs the service-role secret to exist server-side in the project (set by Supabase; not shared with the assistant) | **Not approved** |
| 5 | Push local commits to GitHub `main` | Publishes the work and starts CI | **Not approved** |

`supabase config push` is **not** part of this register. It would apply every local default that differs from staging (OTP length, TOTP MFA, SMS confirmation, pooler, storage and more), not only the settings in operation 3 (`supabase config diff`, 2026-11-27).

## B. Other open decisions
| Decision | Owner | Notes |
|---|---|---|
| **Table grants on staging** (blocks operation 2) | Owner / engineering | Default grants for `anon`, `authenticated`, `service_role` were revoked on 2026-11-25 11:40 UTC. Choose: add a migration with explicit grants (recommended; works either way), or restore the default grants in the project. `docs/supabase-login-role-report.md` §Related finding |
| Temporary database login role | Owner | Evidence in `docs/supabase-login-role-report.md`; no cleanup performed. Decide whether to inspect/remove the role and to require `SUPABASE_DB_PASSWORD` for future preflights |
| Staging front-end origin | Owner | None exists; only localhost URLs can be allow-listed today |
| Brand: proceed with bare WONDER or a distinctive extension; commission professional clearance | Owner + counsel | `docs/brand-clearance-report.md` |
| ADR-006 pre-rendering for SEO | Owner | Proposed |
| Real domain | Owner | Placeholder `wonder.example` |
| Contact address for child-safety reports | Owner | Missing from parents page |
| Native-speaker translation review; licensed media; logo artwork | Owner / external | `docs/content-readiness.md` |
| Legal/privacy review | Counsel | No compliance claim made |
| Bundling Noto fonts (size vs rendering consistency) | Owner/engineering | `docs/content-readiness.md` |

## C. Closed
| Item | Result |
|---|---|
| Recovery state after sign-out (2026-11-27) | Fixed; ACC-3 and D-016 |
| Current password for ordinary changes (2026-11-27) | Required (owner decision, ACC-7, D-014). Server setting pending operation 3 |
| Email confirmation (2026-11-27) | Stays on (owner decision, D-015). `config.jsonc` now declares it |
| Minimum password length (2026-11-27) | Intended value is 8: app, requirements and `config.jsonc`. Staging still has 6 until operation 3 is approved |
| "production" label on the staging project (2026-11-27) | Expected. CLI 3.4.0 labels a target `production` when it is a project and `branch` when it is a preview branch; the name plays no part. Details in `docs/staging-acceptance-report.md` §E |
| Staging project name (2026-11-27) | `wonder-staging` (formerly `wonderiva-staging`), ref unchanged; confirmed by `supabase projects list` |
