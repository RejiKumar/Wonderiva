# Staging acceptance checklist (M8)

Run only against a **staging** Supabase project created by the owner. Never production. Tick each item with evidence (command output / screenshot) in `specs/07-governance/project-status.md`. Until every box is ticked the hosted path is **unverified**.

## Inputs needed from the owner
- Staging project URL and anon key (never the service-role key in the repo or CI logs).
- A test email inbox for sign-up confirmation; one staff test user.
- A staging hosting target (or run `npm run build && npm run preview` locally against staging).

## A. Database (migrations)
- [ ] Apply `supabase/migrations/*` in order to the staging project (`supabase db push` or SQL editor). No errors. All **9** apply.
- [ ] ACC-8: the query in `docs/deployment.md` "Account backfill migration" returns 0. An account that existed before the push can add a child profile.
- [ ] `select count(*) from public.languages` = 9; RLS enabled on every `public` table (`select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity` returns no rows).
- [ ] SEC-8: run the three privilege queries in `docs/deployment.md` "Grants migration"; the results match `docs/api-and-database.md` "Privileges", with nothing for `service_role`.
- [ ] SEC-8: as a signed-in parent, read the account, change language, add and delete a child profile; a second parent's rows are never returned or changed. As anon, `children`, `parents` and `user_roles` return 42501.
- [ ] SEC-8: as an editor, save a **new and then an existing** translation through the app (checks the upsert column grants against real PostgREST).
- [ ] SEC-8: the four queries in `docs/deployment.md` "Grant cleanup and translation time" give the expected results; as a signed-in user, reading `languages` through the API returns 42501 while anon still lists nine.
- [ ] Order: migration 9 was applied and checked **before** any app version that reads `language_selected_at` was released to this environment.
- [ ] ACC-10: the three queries in `docs/deployment.md` "Language choice migration" give the expected results; choosing a language on `/parent` sets `language_selected_at`; a direct API update of that column is refused (42501); signing in on a second device shows the chosen language.
- [ ] CAT-1: editing a translation moves its `updated_at`; saving it unchanged does not.
- [ ] ACC-4: changing the language on `/parent` shows "saved" and the new value is in `parents.language`; with the request blocked, a failure is shown and the saved language returns; while a save is outstanding the screen says it is saving.
- [ ] Optional: load `supabase/seed.sql` into staging only (sample content, flagged `is_sample`).
- [ ] `STAGING_SUPABASE_URL=… STAGING_ANON_KEY=… node scripts/staging-smoke.mjs --i-confirm-staging` → all PASS.

## B. Authentication and roles
- [ ] Auth settings: email confirmation **on**; minimum password length **8**; **require current password** on; Site URL and redirect allow-list include `/parent` and `/parent/reset`.
- [ ] Sign up a grown-up on `/parent`; confirmation email arrives; signing in before confirming is refused; after confirming it works; wrong password shows localized error.
- [ ] Recovery: the emailed link opens the form and saves a new password **without** the old one (confirms the server exempts recovery sessions).
- [ ] Recovery: a used link, an expired link, and Back after sign-out show no form.
- [ ] Change password while signed in: a wrong current password is refused; a direct API update without `current_password` from an ordinary password session is rejected.
- [ ] A direct API sign-up or update with a 7-character password is rejected.
- [ ] `parents` row is auto-created (trigger `on_auth_user_created`).
- [ ] Create two child profiles; a second grown-up account cannot see them (two browsers).
- [ ] On a 320 px wide phone view in Tamil and Malayalam, the account-deletion field shows `DELETE` in full and the buttons are whole.
- [ ] Insert a `user_roles` row (editor) for the staff user via SQL editor; `/en/admin` opens for staff, shows "no access" for a normal grown-up.

## C. CMS and workflow
- [ ] Create a draft item; it is invisible to an anonymous browser.
- [ ] Publishing without a thumbnail or without a complete English translation is rejected with a readable message.
- [ ] Add a translation (e.g. ta); review → published; anonymous visitor sees it, with content-language fallback working.
- [ ] Neither editor nor admin can delete content through the API (42501). An editor can archive it, which hides it from anonymous visitors; the owner deletes in the SQL editor.

## D. Storage
- [ ] After applying `…hardening.sql`: `select allowed_mime_types from storage.buckets where id='media'` has no `image/svg+xml`; `select count(*) from storage.objects where bucket_id='media' and name ilike '%.svg'` = 0 (delete any found).
- [ ] Bucket `media` exists (migration `…_media_storage.sql`); public read of an uploaded test image works; anonymous upload is rejected; staff upload works.
- [ ] CSP allows the Supabase storage origin for images/audio (see `public/_headers`); test image renders with no console CSP errors.

## E. Account deletion
- [ ] Deploy `supabase/functions/delete-account` to staging; "Delete my account" on `/parent` removes `parents`, `children` and the auth user; signing in again fails.

## F. Error handling
- [ ] Block the Supabase host in dev tools: home shows the localized error state with retry, no blank screen.
- [ ] Wrong anon key / missing env: app shows the "not configured" message (not a crash).

## G. Front-end acceptance (against staging data)
- [ ] `npm run build -w apps/web` with staging env; `npm run weight -w apps/web` within budget.
- [ ] Re-run Playwright core journeys against the staging build (J1–J12 need the local data source; add a staging project config when credentials exist).
- [ ] Lighthouse on `/en`, `/ar`, `/ta` (mobile): record performance/accessibility/SEO.
- [ ] Screen-reader pass (NVDA + Firefox, VoiceOver + Safari/iOS, TalkBack) on home, a story, a game, the parents gate.

## H. Release gate
- [ ] `docs/deployment.md` release checklist complete; rollback rehearsed (redeploy previous build; restore DB backup to a scratch project).
- [ ] Legal/privacy review, native translation review and media licence register complete (`docs/content-readiness.md`).
