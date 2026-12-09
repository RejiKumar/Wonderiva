# Release runbook: staging and production

Written 2026-11-28. **No step here has been run against a hosted project by the author of this text.** Do the steps in this order, for staging first and then for production, and keep the output of each as evidence.

Marks used below: **(owner)** only the owner can decide or hold this value. **(verify)** not established from this repository; confirm on the hosted service before relying on it. Everything else is read from the code, the migrations or local tests.

Commands are for the repository root. Where PowerShell and a POSIX shell differ, both are given.

## 0. Values to decide before starting
| Value | Staging | Production |
|---|---|---|
| Supabase project name and 20-letter ref | `wonder-staging`, `htvwbvkeeyghsknocxbl` (`supabase/config.jsonc`) | none exists **(owner)** |
| Front-end origin, for example `https://<domain>` | none exists **(owner)** | **(owner)** domain and hosting |
| E-mail provider, sender address and name, sending domain | **(owner)** | **(owner)** |
| E-mail template wording and language | **(owner)** | **(owner)** |
| Reference data list (`docs/reference-data.md`) | **(owner)** approves | **(owner)** approves |
| Plan, backups, recovery targets | **(owner)** | **(owner)** |
| First administrator account | **(owner)** | **(owner)** |
| Whether public sign-up is open | open (acceptance needs it) | **(owner)** |

Passwords, the database password, access tokens, the `service_role` / secret key and the SMTP password stay with the owner. None of them belongs in the repository, in a `VITE_` variable, in a build log or in a chat.

> **Do not run `supabase db reset --linked`.** It is understood to wipe the linked hosted database and rebuild it from the migrations and the configured seed, and `supabase/config.jsonc` enables seeding with `seed.sql`, which is sample content. *(Unverified CLI behaviour: do not try it to find out.)*

> **Do not run `supabase config push`.** `supabase/config.jsonc` describes **local development**: its Site URL and redirect list are `localhost` only, and other defaults differ from the staging settings (TOTP MFA, OTP length, SMS confirmation and more; `config diff` of 2026-11-27, approval register). A push would replace protected Auth settings on the hosted project with them. Change hosted settings by hand in the dashboard (step 5). `supabase config diff` only shows differences **(verify before use)**.

## 1. Choose the commit, then the local gates
**Sitemap first.** `apps/web/public/sitemap.xml` and `robots.txt` are committed files that carry the public domain. Generate them with the production domain, review and commit them **now**:
- PowerShell: `$env:SITE_URL = 'https://<domain>'; npm run sitemap; Remove-Item Env:SITE_URL`
- POSIX: `SITE_URL=https://<domain> npm run sitemap`

Everything after this, staging acceptance and the production build included, uses that one commit. Staging then serves the production sitemap **(owner: keep staging out of search engines)**. A later change to either file is a new commit: run the gates and staging acceptance again. The generator lists the **sample** catalogue's pages, which production does not have **(owner: submit the sitemap to search engines only once it matches published content)**.

**Local gates**, on a clean checkout of that commit (`git status` shows nothing):

```
npm ci
npm run check
npm run test:e2e
npm run build -w apps/web
npm run weight -w apps/web
```
`npm run build` is an unconfigured verification build; it is **not** the thing to deploy. Record the commit: `git rev-parse HEAD`.

## 2. Verify the target project
1. In the dashboard, open the project and note its name and ref (the first part of the API URL `https://<ref>.supabase.co`). Write the ref down separately: it is typed again as `RELEASE_PROJECT_REF`, and the two must agree.
2. If the CLI is used: `npx supabase projects list` shows name and ref **(verify)**.
3. Set the database password for this shell **before** linking or running any database command. Without it the CLI creates a temporary database login role with owner rights (`docs/supabase-login-role-report.md`).
   - PowerShell: `$env:SUPABASE_DB_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'Database password' -AsSecureString)).Password`
   - POSIX: `stty -echo; read -r SUPABASE_DB_PASSWORD; stty echo; export SUPABASE_DB_PASSWORD`
4. Link, then confirm what is linked: `npx supabase link --project-ref <ref>`, then read the file `supabase/.temp/project-ref` (`Get-Content` or `cat`). It must hold exactly the intended ref.
5. Staging only: the preflight checks the link, lists the migration history and runs `db push --dry-run`. It applies nothing, but it does connect to the database, and it refuses to run without `SUPABASE_DB_PASSWORD`.
   - PowerShell: `$env:STAGING_PROJECT_REF = 'htvwbvkeeyghsknocxbl'; node scripts/staging-preflight.mjs`
   - POSIX: `STAGING_PROJECT_REF=htvwbvkeeyghsknocxbl node scripts/staging-preflight.mjs`

   There is no preflight script for production: repeat items 1 to 4 and have a second person confirm the ref.

## 3. Back up (any project that already holds data)
`docs/rollback-and-recovery.md` "Backup". Do not continue without a backup you know how to restore.

## 4. Database migrations
1. Apply the **9** files of `supabase/migrations/` in file-name order: `npx supabase db push` (preview first with `--dry-run`), or the SQL editor one file at a time. Use one method for a project: files run in the SQL editor are not recorded in the CLI's migration history, so a later `db push` would try to run them again and stop **(verify)**.
2. **Migration 9 (`20261127130000_language_choice.sql`) is applied and checked strictly BEFORE any application version that reads `language_selected_at` is released.** Never in the same step as the application. **Mandatory** (owner decision PD-4, 2026-12-08): see the gate in step 11.
3. Run the checks in `docs/deployment.md` for "Grants migration", "Account backfill migration", "Grant cleanup and translation time" and "Language choice migration", and the `storage` checks of `docs/staging-checklist.md` (the `media` bucket exists and refuses SVG).
4. Do not apply `supabase/seed.sql` to production. It is sample content.

## 5. Auth settings (dashboard, by hand)
The application checks some of these in the browser only; the project setting is what enforces them. Labels and locations in the dashboard may differ **(verify)**.

| Setting | Required value | Why |
|---|---|---|
| Site URL | `https://<front-end origin>` **(owner)** | base of links in e-mails |
| Redirect URLs | exactly `<origin>/parent` and `<origin>/parent/reset`, for **every** origin people can open the app on | sign-up sends `/parent`, password recovery sends `/parent/reset`, both built from the address the page was opened on (`apps/web/src/lib/auth.ts`) |
| E-mail provider | enabled; new sign-ups per step 0 | the only sign-in method the app has |
| Confirm e-mail | **on** | ACC-1 |
| Minimum password length | **8** | the app's `PASSWORD_MIN_LENGTH` (ACC-1, ACC-3, ACC-7) |
| Password character requirements | none **(owner)** | the app checks length only; a stricter server rule shows a general error |
| Require current password when changing it | **on** | ACC-7: only the server stops a direct API call |
| Secure password change (recent sign-in or a code) | off | the app has no step for a re-authentication code **(verify)** |
| CAPTCHA protection | off | the app sends no CAPTCHA token, so sign-up, sign-in and recovery would fail |
| Anonymous sign-ins, phone, third-party providers | off | the app has none |
| Link lifetime, rate limits, session limits | **(owner)** | the local file's e-mail rate (2 per hour) is not suitable for users |
| Data API | `public` schema exposed; new tables **not** exposed automatically is fine | migrations grant every access explicitly |

Remove `localhost` addresses from the production project. On staging, add `http://localhost:4173/parent` and `http://localhost:4173/parent/reset` only if acceptance is run from a local preview. What the service does with a redirect that is not listed is not established here **(verify)**.

Last read of hosted staging (2026-11-27, approval register): Site URL `http://localhost:3000`, no redirect URLs, confirmation on, minimum length 6, current password not required. Changing them is a separate approval.

## 6. E-mail delivery and templates
- Configure the project's own SMTP server **(owner)**: host, port, user, password (typed only into the dashboard), sender address and name. Set SPF, DKIM and DMARC for the sending domain. The built-in sender is meant for testing and is restricted and rate-limited **(verify)**.
- Templates "Confirm sign-up" and "Reset password" must keep the standard confirmation link, `{{ .ConfirmationURL }}`. The app uses the client library's default browser flow: the link comes back to the app with the session in the address, and a recovery link is recognised as such. A custom link built from a token hash would need an application change.
- Templates are one language per project while the app has nine **(owner)**.
- Some mail scanners open links before the recipient does and use them up **(verify with the chosen mail systems)**.

## 7. `delete-account` Edge Function
Source: `supabase/functions/delete-account/handler.ts` (the behaviour, tested in `apps/web/src/deleteAccountFunction.test.ts`) and `index.ts` (the entry point and the pinned import). Hardened 2026-12-09 (OPS-7, local tests only; **never run under Deno or deployed**): it accepts only POST (a GET with a token deletes nothing, 405), requires a `Bearer` header, takes the user only from the verified token (never from the request), and returns a fixed sentence on failure while the detail goes to the server log. Until it is deployed, "Delete my account" reports that the account could not be deleted.

- It reads `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` on the server. Hosted functions are normally given these by the platform **(verify, including on a project that uses the newer publishable and secret keys)**; without any of them it answers 500 "Server is not configured". The service key is never copied into the app or this repository.
- Deploy, naming the target: `npx supabase functions deploy delete-account --project-ref <ref>`. Keep token verification on: **do not** pass `--no-verify-jwt`. `supabase/config.jsonc` now declares `verify_jwt = true` for it (a test pins that); confirm in the dashboard after deploying that token verification is on **(verify)**: `supabase config push` is not part of this process.
- Its import is now pinned to `npm:@supabase/supabase-js@2.117.2` (the version in `apps/web/package.json`); that this exact specifier resolves in the hosted runtime is **(verify)** at the first deployment. Record the date and commit of every deployment.
- Verify, in PowerShell use `curl.exe`, elsewhere `curl`:
  1. `curl -i -X POST https://<ref>.supabase.co/functions/v1/delete-account` answers **401**.
  2. `curl -i -X OPTIONS https://<ref>.supabase.co/functions/v1/delete-account` answers 200 with `Access-Control-Allow-Origin` (the browser needs it) **(verify with token verification on)**.
  3. After step 11, with a **throwaway** account made for this (never a real person's): add a child profile, choose "Delete my account"; the app signs out; signing in again fails; and this returns four zeros:
     ```sql
     select (select count(*) from auth.users where id = '<id>'),
            (select count(*) from public.parents where id = '<id>'),
            (select count(*) from public.children where parent_id = '<id>'),
            (select count(*) from public.user_roles where user_id = '<id>');
     ```

## 8. Reference data
Apply `supabase/reference/production-reference-data.sql` and run its check: `docs/reference-data.md`. It is not part of `db push`. Without it no content can be created.

## 9. First staff user
Create the account (through the dashboard, or by signing up once the app is deployed), confirm it, then as the owner in the SQL editor:
`insert into public.user_roles values ('<auth user uuid>', 'admin');`

## 10. Build
Only after steps 2 to 8 and their checks have passed.

Build the commit of step 1, unchanged.

**Release variables.** The only inputs of a release build. Take the URL and the public key from the dashboard of the project in step 2.

| Variable | Value |
|---|---|
| `RELEASE_MIGRATIONS_VERIFIED` | the 14-digit version of the newest file in `supabase/migrations/` of the commit you build (for the current commit `20261127130000`, migration 9), **stated by you after** you applied and checked the migrations on the target project (step 4 and step 11, gate 1). A statement of an older version is refused. A statement that is newer is accepted, so that an older build can be redeployed for a rollback |
| `RELEASE_TARGET` | `staging` or `production` |
| `RELEASE_PROJECT_REF` | the 20-letter ref you intend to release for, typed from step 2, not copied out of the URL |
| `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the publishable key (`sb_publishable_…`) or the legacy `anon` key. **Never** a secret or `service_role` key |

PowerShell:
```powershell
$env:RELEASE_TARGET = 'staging'
$env:RELEASE_PROJECT_REF = 'REPLACE_WITH_REF'
$env:VITE_SUPABASE_URL = 'https://REPLACE_WITH_REF.supabase.co'
$env:VITE_SUPABASE_ANON_KEY = 'REPLACE_WITH_PUBLIC_KEY'
npm run build:release
Remove-Item Env:RELEASE_TARGET, Env:RELEASE_PROJECT_REF, Env:VITE_SUPABASE_URL, Env:VITE_SUPABASE_ANON_KEY
```
POSIX:
```sh
RELEASE_TARGET=staging \
RELEASE_PROJECT_REF='REPLACE_WITH_REF' \
VITE_SUPABASE_URL='https://REPLACE_WITH_REF.supabase.co' \
VITE_SUPABASE_ANON_KEY='REPLACE_WITH_PUBLIC_KEY' \
npm run build:release
```
The release command removes the previous `apps/web/dist` before it builds, and again just before it publishes: anything that appeared there meanwhile is deleted, never merged. It refuses empty option values and unknown arguments (and then touches only the default `dist`). Do not run two releases in one checkout.

On a hosting service, set the four variables in its settings and use `npm run build:release` as the build command. It needs a git checkout, or `RELEASE_COMMIT` set to the commit id. Where there is no checkout at all it cannot tell whether files were changed, so the production check for uncommitted changes does not apply there. Where there is a checkout that git cannot read, a production build is refused.

These variables are used by `npm run build:release` only: `npm run build` and a direct `vite build` refuse them.

What the command does, in order. `apps/web/dist` appears only at the very end; if anything fails or the process is stopped, there is no `dist/index.html`:
1. Removes the previous output, `index.html` first (keep copies of released builds elsewhere, step 11). If another program holds the folder, the command stops and says so; do not deploy what is left.
2. Refuses: an unknown argument; a missing or malformed variable, **including a missing or older `RELEASE_MIGRATIONS_VERIFIED`** (the message names the version the commit needs and points to `docs/deployment.md`; it never prints what you typed); a URL for another project than `RELEASE_PROJECT_REF`; a secret, `service_role` or other non-`anon` key; any other `VITE_` variable, including `VITE_DATA_SOURCE`; a `NODE_ENV` other than `production`.
3. Builds into a temporary folder under `node_modules/.cache`, reading no `.env` file. A production build stops here if anything is uncommitted: a changed or staged file, any untracked file (also one that personal git settings hide), or any uncommitted file under `apps/web/public`, ignored or not, because everything there is published. Files ignored by a `.gitignore` elsewhere are not counted. Staging builds, and records the fact.
4. Verifies the output: the intended URL and key are in it; no other project, secret, token, local address, test key, placeholder, in-browser test database or environment file; the value of no password, token or secret variable of the building shell.
5. Applies the weight budget (`budget.json`), then moves the folder to `apps/web/dist`.

Limits: a publishable key does not name its project, so a publishable key of **another** project passes; the smoke check of step 12 detects it. A custom API domain is refused (the CSP in `apps/web/public/_headers` also allows only `*.supabase.co`). Messages name variables and never print their values.

## 11. Keep the artifact, then deploy
**Release gates. Do not deploy unless both hold.** The release command does not check gate 2. For gate 1 it checks only that you *stated* the version (`RELEASE_MIGRATIONS_VERIFIED`, step 10): it cannot look at the project, so the statement is your attestation and is only as true as the checks behind it (OPS-9, D-069; approved by the owner 2026-12-09, D-072).
1. **Migration 9 is applied and verified on the target project** (owner decision PD-4). Run the three checks of `docs/deployment.md` "Language choice migration" against **that** project, now, and keep their output with the release record. A check made on another project, or the migration merely being in the repository, does not count. An app released without it can neither read nor save the account language.
2. **Native-language review of `nav.applyLanguage`** is recorded (owner decision PD-7; `docs/localization.md`). Read here as a gate for production; staging is where reviewers can see the string **(owner: confirm)**.

1. Keep a copy first: `docs/rollback-and-recovery.md` "Artifact retention".
2. Deploy **that** `apps/web/dist`, unchanged, with SPA fallback (every unknown path serves `/index.html`) and the headers of `_headers` (translate them for hosts that do not read the file). Do not rebuild between verification and deployment.

## 12. Verify what is served
PowerShell: use `curl.exe` for `curl`.
1. `curl -s https://<origin>/version.json`: `commit`, `release` and `supabaseProjectRef` are the ones built, `uncommittedChanges` is `false`. An HTML page here means the served build is older than this file or the fallback answered.
2. `curl -s https://<origin>/health.json` returns `{ "status": "ok", ... }`.
3. `curl -sI https://<origin>/` shows the security headers; `curl -sI https://<origin>/sw.js` and `/version.json` are not cached for long **(verify the host's defaults)**.
4. `/en` loads without the "not configured" message; the browser's network panel shows requests to `https://<ref>.supabase.co` only, answered without 401.
5. Smoke checks (anonymous, creates nothing). **Staging only**:
   - PowerShell: `$env:STAGING_SUPABASE_URL = 'https://<ref>.supabase.co'; $env:STAGING_ANON_KEY = '<public key>'; node scripts/staging-smoke.mjs --i-confirm-staging`
   - POSIX: `STAGING_SUPABASE_URL='https://<ref>.supabase.co' STAGING_ANON_KEY='<public key>' node scripts/staging-smoke.mjs --i-confirm-staging`

   Its Tamil search check only confirms that the call answers; with no Tamil content published it proves nothing about results. Do not point it at production.
6. The account journeys of `docs/staging-checklist.md` section B: confirmation link lands on `/parent`, recovery link opens the form on `/parent/reset`, a wrong current password and a 7-character password are refused.

## 13. Record
Target, ref, commit, artifact name and checksum, migrations applied, the output of the migration 9 checks of step 11, function deployment, Auth settings read back, who did it and when. A release is not accepted until the rehearsal requirements of `docs/rollback-and-recovery.md` are met.

## Staging and production differences
| | Staging | Production |
|---|---|---|
| Sample content (`seed.sql`) | optional, after the reference data | never |
| `localhost` redirect URLs | only for local preview acceptance | never |
| Smoke script | yes | no |
| Uncommitted changes in a release build | allowed, recorded | refused |
| Order | first | only after staging acceptance of the same commit (step 1) |
