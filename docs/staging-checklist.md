# Staging acceptance checklist (M8)

Run only against a **staging** Supabase project created by the owner. Never production. Tick each item with evidence (command output / screenshot) in `specs/07-governance/project-status.md`. Until every box is ticked the hosted path is **unverified**.

Work from top to bottom. Commands, settings and shell syntax: `docs/release-runbook.md`.

*Changed 2026-11-28 (OPS-9, OPS-1, OPS-3): the order could not be followed (checks needed accounts, reference data or a running app that came later), the language check expected nine languages while the only data that provided them was optional, and the build step did not produce a checked build. Items were moved and split, the reference data became required, and sections 0 and A2 to A4 were added. Section letters A to H keep their subjects; no check was dropped.*

## Inputs needed from the owner
- Staging project URL, ref and public key (never the service-role key in the repo or CI logs), and the database password on the owner's machine.
- A staging front-end origin (none exists yet), or a decision to run `npm run preview` locally against staging.
- E-mail delivery (SMTP) settings; a test email inbox for sign-up confirmation; one staff test user; one throwaway account to delete.
- Approval of the reference data list (`docs/reference-data.md`).

## 0. Target
- [ ] Project name and ref confirmed in the dashboard; the linked ref matches; `SUPABASE_DB_PASSWORD` set; `node scripts/staging-preflight.mjs` passes (runbook step 2).
- [ ] If the project already holds data: a backup, and a restore into a scratch project (`docs/rollback-and-recovery.md`).

## A. Database (migrations)
- [ ] Apply `supabase/migrations/*` in order to the staging project (`supabase db push` or SQL editor). No errors. All **9** apply.
- [ ] ACC-8: the query in `docs/deployment.md` "Account backfill migration" returns 0.
- [ ] RLS is enabled on every `public` table (`select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity` returns no rows).
- [ ] SEC-8: run the three privilege queries in `docs/deployment.md` "Grants migration"; the results match `docs/api-and-database.md` "Privileges", with nothing for `service_role`.
- [ ] SEC-8: the four queries in `docs/deployment.md` "Grant cleanup and translation time" give the expected results.
- [ ] ACC-10: the three queries in `docs/deployment.md` "Language choice migration" give the expected results.
- [ ] Order: migration 9 was applied and checked **before** any app version that reads `language_selected_at` was released to this environment. Mandatory (PD-4): keep the output of the checks as evidence; without it the application is not released.
- [ ] PD-7: native review of `nav.applyLanguage` recorded for the eight non-English languages (a release gate).
- [ ] After applying `…hardening.sql`: `select allowed_mime_types from storage.buckets where id='media'` has no `image/svg+xml`; `select count(*) from storage.objects where bucket_id='media' and name ilike '%.svg'` = 0 (delete any found).

## A2. Auth, e-mail and the Edge Function
- [ ] Auth settings (runbook step 5): email confirmation **on**; minimum password length **8**; **require current password** on; Site URL and redirect allow-list include `/parent` and `/parent/reset` on the staging origin.
- [ ] E-mail delivery and the two templates set up (runbook step 6).
- [ ] Deploy `supabase/functions/delete-account` to staging with token verification on; a request without a token answers 401 (runbook step 7).

## A3. Reference data (required)
- [ ] Apply `supabase/reference/production-reference-data.sql`; the check in `docs/reference-data.md` returns 9 languages, 12 countries, 17 categories.
- [ ] Optional, after the line above: load `supabase/seed.sql` into staging only (sample content, flagged `is_sample`, with sample cultures and topics).

## A4. Build and deploy
- [ ] `npm run build:release` with `RELEASE_TARGET=staging` and the staging variables (runbook step 10) passes its checks and the weight budget.
- [ ] The artifact is retained; that exact output is served; `/version.json` shows its commit and project ref (runbook steps 11 and 12).
- [ ] The staging smoke script (runbook step 12): all PASS.

## B. Authentication and roles
- [ ] Sign up a grown-up on `/parent`; confirmation email arrives; signing in before confirming is refused; after confirming it works; wrong password shows localized error.
- [ ] Recovery: the emailed link opens the form and saves a new password **without** the old one (confirms the server exempts recovery sessions).
- [ ] Recovery: a used link, an expired link, and Back after sign-out show no form.
- [ ] Change password while signed in: a wrong current password is refused; a direct API update without `current_password` from an ordinary password session is rejected.
- [ ] A direct API sign-up or update with a 7-character password is rejected.
- [ ] `parents` row is auto-created (trigger `on_auth_user_created`).
- [ ] ACC-8: an account that existed before the migrations can add a child profile (if there is none, note it).
- [ ] Create two child profiles; a second grown-up account cannot see them (two browsers).
- [ ] SEC-8: as a signed-in parent, read the account, change language, add and delete a child profile; a second parent's rows are never returned or changed. As anon, `children`, `parents` and `user_roles` return 42501.
- [ ] SEC-8: as a signed-in user, reading `languages` through the API returns 42501 while anon still lists nine.
- [ ] ACC-10: choosing a language on `/parent` sets `language_selected_at`; a direct API update of that column is refused (42501); signing in on a second device shows the chosen language.
- [ ] ACC-4: changing the language on `/parent` shows "saved" and the new value is in `parents.language`; with the request blocked, a failure is shown and the saved language returns; while a save is outstanding the screen says it is saving.
- [ ] On a 320 px wide phone view in Tamil and Malayalam, the account-deletion field shows `DELETE` in full and the buttons are whole.
- [ ] Insert a `user_roles` row (editor) for the staff user via SQL editor; `/en/admin` opens for staff, shows "no access" for a normal grown-up.

## C. CMS and workflow
- [ ] Create a draft item; it is invisible to an anonymous browser.
- [ ] SEC-8: as an editor, save a **new and then an existing** translation through the app (checks the upsert column grants against real PostgREST).
- [ ] CAT-1: editing a translation moves its `updated_at`; saving it unchanged does not.
- [ ] Publishing without a thumbnail or without a complete English translation is rejected with a readable message.
- [ ] Add a translation (e.g. ta); review → published; anonymous visitor sees it, with content-language fallback working.
- [ ] Neither editor nor admin can delete content through the API (42501). An editor can archive it, which hides it from anonymous visitors; the owner deletes in the SQL editor.

## D. Storage
- [ ] Bucket `media` exists (migration `…_media_storage.sql`); public read of an uploaded test image works; anonymous upload is rejected; staff upload works.
- [ ] CSP allows the Supabase storage origin for images/audio (see `public/_headers`); test image renders with no console CSP errors.

## E. Account deletion
- [ ] With the throwaway account: "Delete my account" on `/parent` removes `parents`, `children` and the auth user; signing in again fails (query in runbook step 7).

## F. Error handling
- [ ] Block the Supabase host in dev tools: home shows the localized error state with retry, no blank screen.
- [ ] Wrong anon key / missing env: app shows the "not configured" message (not a crash). To see the missing case, preview an `npm run build` output; a wrong key is refused by the server, so expect the error state there.

## G. Front-end acceptance (against staging data)
- [ ] The served build is the one from A4 (`/version.json`), within the weight budget.
- [ ] Re-run Playwright core journeys against the staging build (J1–J12 need the local data source; add a staging project config when credentials exist).
- [ ] Lighthouse on `/en`, `/ar`, `/ta` (mobile): record performance/accessibility/SEO.
- [ ] Screen-reader pass (NVDA + Firefox, VoiceOver + Safari/iOS, TalkBack) on home, a story, a game, the parents gate.

## H. Release gate
- [ ] `docs/deployment.md` release checklist complete; rollback rehearsed (`docs/rollback-and-recovery.md` "Rehearsal and acceptance": redeploy the retained previous build; restore a DB backup to a scratch project).
- [ ] Legal/privacy review, native translation review and media licence register complete (`docs/content-readiness.md`).
