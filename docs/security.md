# Security, privacy and child safety

## Controls implemented
| ID | Control | Evidence |
|---|---|---|
| SEC-1 | RLS on every table; role helpers are `security definer` with fixed `search_path`; staff = `user_roles` | `tests/db/catalogue.test.ts` (anon/non-staff/editor/admin matrix) |
| SEC-2 | No chat, comments, UGC upload, ads or third-party requests. Drawings stay on device (PNG download only) | e2e "no third-party requests", `Create.tsx` |
| SEC-3 | External links only through a grown-up check + confirm dialog, `rel="noopener noreferrer"`, http(s) only | `ui/ParentGate.tsx` |
| SEC-4 | Input validation in `content/admin.ts` + DB constraints (slug, age, URL scheme, lengths); `javascript:`/`data:` URLs rejected | `content.test.ts`, DB tests |
| SEC-5 | CSP, frame denial, nosniff, referrer, permissions policy, HSTS in `public/_headers`; no secrets in source | `apps/web/public/_headers`; `.env.local` git-ignored |
| SEC-6 | No analytics, no cookies beyond Supabase auth storage for grown-up accounts | code review |
| SEC-7 | Parent gate: random localized arithmetic before settings/links | e2e J8 |
| SEC-8 | Least-privilege grants: column-level writes, no `service_role` table access, no `TRUNCATE`; new objects start with no API access | `20261127100000_explicit_grants.sql`, `20261127120000_…`; `tests/db/grants.test.ts`, `cleanup.test.ts` on both default-privilege baselines (local Postgres; hosted unverified) |

## Build and release configuration (SEC-5, OPS-3; added 2026-11-28)
- Everything in a `VITE_` variable is public. No build reads a `.env` file; a plain build refuses `VITE_` variables; `npm run build:release` accepts only the project URL and the public key, which must match the separately stated project ref, and refuses secret and `service_role` keys and any other `VITE_` variable (`apps/web/scripts/release-env.mjs`).
- A direct `vite build` refuses the release variables, and `dist` appears only after every check of the release command has passed.
- The built output is checked for secrets, other projects, local and test values (`verify-bundle.mjs`). The check looks for known shapes; it cannot recognise every possible secret, and a publishable key does not name its project.
- `/version.json` and the `wonder-version` tag publish the commit id, build time, release target and project ref; none is secret.
- Server-side secrets (service-role key, database password, SMTP password, access tokens) stay with the owner and the provider. `supabase config push` is not to be used (`docs/release-runbook.md`).
- Tests: `apps/web/tests/release/`.

## Grown-up passwords (ACC-3, ACC-7)
- Recovery (`/parent/reset`) works only in the session created by the emailed link; ordinary changes require the current password. At least 8 characters.
- The app's checks run in the browser and can be bypassed by calling the API. The enforcing controls are the Supabase settings (minimum length, current password required, email confirmation), declared in `supabase/config.jsonc`; **hosted staging does not yet match** (`specs/07-governance/approval-register.md`).
- Residual risks: the auth library leaves the link token in browser history (it is rejected once the session is signed out on the server; unverified on hosted Supabase); sessions from other emailed links (confirmation, magic link) may also be exempt from the current-password rule on the server.

## Data inventory
Children: nothing server-side. Device only: content-language and max-age preferences, reading progress, completed games, playlist (`localStorage`, key prefix `wonderiva.`).
Signed-in grown-up, on the device: the interface language code (`wonderiva.uiLang`), no account identifier; removed at sign-out and for any signed-out visit, and ignored unless it is a supported code (ACC-10, D6). The app reads and writes a language only for the account signed in at that moment; row-level security limits both to the owner.
Grown-up accounts (legacy, optional): email, password hash (Supabase), UI language and when it was chosen, child nickname + age band. See `docs/decisions.md`.

## Known gaps / owner decisions
- A parent gate is a deterrent, not authentication.
- CSP uses `style-src 'unsafe-inline'` (inline style attributes) and `'wasm-unsafe-eval'` only for the dev/e2e local database; production builds without `VITE_DATA_SOURCE=local` do not need wasm (tighten if desired).
- No rate limiting or bot protection beyond Supabase defaults.
- Legal review (COPPA/GDPR-K/DPDP) and a cookie/consent decision are outstanding (R-05).
- `apps/web/.env.local` in this workspace contains a real Supabase project URL/key from the legacy project; it is git-ignored. Rotate if the repository is ever shared.
- Update 2026-11-28: builds no longer read that file. The development server still does, so local development with it signs in against that project.
- No critical/high issues known in implemented code; an independent security review is recommended before launch.

## Dependency advisories
Runtime dependencies: 0 known advisories (`zod` fixed). Dev/build-time: 4 moderate (glob, minimatch via vite-plugin-pwa/workbox-build); no compatible fix exists; accepted as R-12.
