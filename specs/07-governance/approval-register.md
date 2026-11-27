# Outstanding decisions and approval register (2026-11-27)

On 2026-11-27 the owner approved operation 1 only. It is carried out as a local commit (not pushed). Operations 2–4 are **not approved** and have not been executed. The order and numbering match "Next milestone" in `specs/05-implementation/execution-controller.md`.

## A. Consolidated approval request
| # | Operation | Impact | Status |
|---|---|---|---|
| 1 | Commit the proposed file set (`docs/staging-acceptance-report.md` §D) | Local history only; no push | **Approved 2026-11-27** (local commit). **Push not approved** (a push also starts CI) |
| 2 | `supabase db push` of the **5** migrations to `wonder-staging` (`htvwbvkeeyghsknocxbl`) | Creates schema, RLS, storage bucket/policies; empty migration history on 2026-11-27; additive | **Not approved** |
| 3 | Set staging Auth settings by hand in the dashboard: Site URL; redirect allow-list incl. `/parent`, `/parent/reset`; minimum password length 8 | External settings change. Read on 2026-11-27: Site URL `http://localhost:3000`, allow-list empty, email confirmation **on**, minimum password length **6** | **Not approved** |
| 4 | Deploy edge function `delete-account` to staging | Needs the service-role secret to exist server-side in the project (set by Supabase; not shared with the assistant) | **Not approved** |

`supabase config push` is **not** part of this request. It would also change email confirmation, OTP length, TOTP MFA, SMS confirmation, redirect URLs, Site URL, password length, pooler and storage settings (`supabase config diff`, 2026-11-27).

## B. Other open decisions
| Decision | Owner | Notes |
|---|---|---|
| Keep email confirmation on for staging | Owner | Currently on remotely; local `config.jsonc` has it off |
| Staging front-end origin | Owner | None exists; only localhost URLs can be allow-listed today |
| Temporary database login role used by the preflight | Owner | Confirmed on 2026-11-27. Decide whether to require `SUPABASE_DB_PASSWORD`; no cleanup performed. `docs/staging-acceptance-report.md` §E |
| Clear the password-recovery state on sign-out | Owner / engineering | `docs/staging-acceptance-report.md` §C |
| Require re-authentication to change a password from an ordinary signed-in session | Owner | ACC-3 currently allows it |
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
| Minimum password length (2026-11-27) | Intended value is 8: the app enforces it, the requirements record it, `config.jsonc` now declares it. Staging still has 6 until operation 3 is approved |
| "production" label on the staging project (2026-11-27) | Expected. CLI 3.4.0 labels a target `production` when it is a project and `branch` when it is a preview branch; the name plays no part. The project has no branches. Details in `docs/staging-acceptance-report.md` §E |
| Staging project name (2026-11-27) | `wonder-staging` (formerly `wonderiva-staging`), ref unchanged; confirmed by `supabase projects list` |
