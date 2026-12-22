# Deployment, operations and release

**Nothing has been deployed.** No production system, domain, hosting account or paid service was touched. Everything below is prepared and must be executed by the owner.

| Read this | For |
|---|---|
| `docs/release-runbook.md` | **The ordered release procedure** for staging and production: target check, database, Auth, e-mail, Edge Function, reference data, build, deploy, verification |
| `docs/rollback-and-recovery.md` | Updates on installed apps, identifying the served version, rollback, artifact retention, reversibility of each migration, backup and restore, rehearsal |
| `docs/reference-data.md` | The production reference data and the choices waiting for the owner |
| This file | Environments, notes on individual migrations, maintenance SQL, monitoring |

## Infrastructure required (all external, owner action)
| Need | Notes |
|---|---|
| Supabase project (staging + production) | Postgres, Auth, Storage. Free tier suffices for staging; production plan/cost is an owner decision. |
| Static hosting with a CDN | Any host serving `apps/web/dist` with SPA fallback (all paths → `/index.html`) and the headers in `apps/web/public/_headers` (Netlify/Cloudflare Pages format; translate for other hosts). |
| Domain + TLS | Needed for canonical URLs/hreflang: generate and commit the sitemap with the real domain before choosing the commit to release (`docs/release-runbook.md` step 1). |
| Error monitoring (optional) | None integrated; adding a vendor is a privacy/cost decision (SEC-6). |
| Real media | Replace sample content; upload to the `media` bucket. |

## Environments
| Env | Data source | Config |
|---|---|---|
| Dev | in-browser Postgres | `.env.development` (`VITE_DATA_SOURCE=local`) |
| E2E | in-browser Postgres | `.env.e2e` |
| Staging / Production | Supabase | `RELEASE_MIGRATIONS_VERIFIED` (newest migration applied and checked on the target, an attestation), `RELEASE_TARGET`, `RELEASE_PROJECT_REF`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` supplied to `npm run build:release` (host build command or shell). Never set `VITE_DATA_SOURCE` or any other `VITE_` variable. |

**No build reads a `.env` file** (since 2026-11-28, OPS-3). `npm run build` is an unconfigured verification build used by CI: it refuses `VITE_` variables and `RELEASE_TARGET`, and its output has no data source. Only `npm run build:release` produces something to deploy; a direct `vite build` does not accept the release variables. The development server (`npm run dev`) still reads the `.env` files.

## Release steps
The full procedure, in order, is `docs/release-runbook.md`. In short:

1. `npm run check` and `npm run test:e2e` green; `npm run build -w apps/web` then `npm run weight -w apps/web` within budget.
2. Verify the target project, then apply `supabase/migrations/*.sql` in file-name order. There are **9**: 6 grants API access (the app does not work without it on a project without default grants), 7 completes existing accounts, 8 narrows the grants and adds the translation edit-time trigger, 9 records the chosen interface language and **must be applied and checked before any app version that reads the new column is released** (see "Language choice migration"). Never apply `supabase/seed.sql` to production (sample content, flagged `is_sample`).
3. Configure Auth and e-mail; deploy the `delete-account` function.
4. Apply the production reference data (`supabase/reference/production-reference-data.sql`). Without it no content can be created.
5. Create the first staff user and insert the `admin` role (see `docs/api-and-database.md`).
6. Only after steps 2 to 5 and their checks have passed: `npm run build:release`. Deploy exactly that `apps/web/dist`, and keep a copy.
7. Verify the served version and run the smoke checks.

*Correction 2026-11-28 (OPS-3).* This section used to say to build with `VITE_SUPABASE_URL=… VITE_SUPABASE_ANON_KEY=… npm run build`. That syntax does not work in PowerShell, the build silently read `apps/web/.env.local`, succeeded with no configuration at all, and checked neither the project nor the key. That command is now refused.

## Rollback
Procedure, installed-app behaviour, artifact retention, database reversibility, backup and restore: `docs/rollback-and-recovery.md`. Never edit an applied migration. Roll the app back **before** removing anything it reads.

*Correction 2026-11-28 (OPS-5).* This section used to say "migrations are additive". **That was false.** Several migrations remove or replace privileges, constraints, a function signature and rows; they cannot be undone by running something in reverse without the care described in `docs/rollback-and-recovery.md` "Each migration". It also said the service worker "updates with `registerType: 'prompt'`" without saying that an installed app keeps its old version until all its windows are closed.

### Grants migration `20261127100000_explicit_grants.sql`
It changes privileges only: no table, row, policy or RLS setting.

**Before applying to a project that already has data or manual grants**, save the current privileges (read-only):
```sql
select grantee, table_name, privilege_type from information_schema.role_table_grants
 where table_schema = 'public' and grantee in ('PUBLIC','anon','authenticated','service_role') order by 1,2,3;
select grantee, table_name, column_name, privilege_type from information_schema.column_privileges
 where table_schema = 'public' and grantee in ('anon','authenticated','service_role') order by 1,2,3,4;
select pg_get_userbyid(defaclrole) as owner, defaclobjtype, defaclacl from pg_default_acl;
```
It also removes anything granted by hand to those roles on the listed objects, including all `service_role` access.

**Recovery**
- Symptom: `permission denied for table …` (code 42501). Add the single missing privilege in a **new** migration, with its justification and test. This is the preferred fix.
- Emergency: grant that one privilege in the SQL editor, then record it in a migration. Do not use `grant all`: it restores `TRUNCATE`, which RLS does not restrict.
- To return to the intended state, run this file **and then** `20261127120000_grant_cleanup_and_translation_time.sql` (tested locally). Running this one alone grants back three removed privileges. If either stops part-way, fix the cause and run it again.
- **Do not reverse this migration by restoring the saved privileges on a project that has migration 9.** The saved list is a record for diagnosis, not a recovery. Restoring it can give API roles a table-wide privilege on `parents`, which includes the choice record `language_selected_at` that only the database may write (DB-4, tested in `maintenanceSql.test.ts`), and `TRUNCATE`, which row-level security does not restrict. On a project that had no default grants, the previous state also leaves signed-in parents without access.
- If privileges were restored or granted by hand: run this file and then `20261127120000` again, then check. Both queries return `false`. If function privileges were restored too, also run `20261127130000` again (recorded choices are kept).
```sql
select has_column_privilege('authenticated', 'public.parents', 'language_selected_at', 'update');
select has_table_privilege('authenticated', 'public.parents', 'truncate');
```
- *Correction 2026-11-28.* The line removed here read "Full reversal: restore the saved privileges", without the warning above.
- On the current empty staging project, dropping the created objects or recreating the project loses nothing.

### Account backfill migration `20261127110000_backfill_parents.sql`
Inserts one `parents` row for each live account that has none. No table, policy, privilege or function change.

**Sequence:** apply it after migrations 1–6, in the same `db push` or later. It needs no maintenance window: accounts created meanwhile get their row from the trigger, and a conflict is ignored.

**Check before and after** (read-only, SQL editor):
```sql
select count(*) from auth.users u left join public.parents p on p.id = u.id
 where p.id is null and u.deleted_at is null;
```
After applying it must return 0.

**Recovery**
- If it fails (for example the migration role cannot read `auth.users`), no row is written: fix the cause and run it again. Not verified on hosted Supabase.
- If a row is missing later, run the same file again.
- Do not delete backfilled rows to undo it: deleting a `parents` row also deletes that account's child profiles. An unused row holds only the account id, language and a timestamp, and is removed when the account is deleted.

### Grant cleanup and translation time `20261127120000_grant_cleanup_and_translation_time.sql`
Adds one function and trigger, and removes three privileges. No row, policy or RLS change.

**Sequence:** after migration 6 (and normally 7), in the same `db push` or later. Release the application in the same or an earlier step: it never used the removed privileges. A local development build older than this change writes `updated_at` and would be refused.

**Check after applying** (read-only, SQL editor): the first three return `false`, the last returns one row with the trigger's name. No row means the trigger is missing **or not enabled** (`tgenabled` must be `O`; corrected 2026-11-28, the earlier query also passed for a disabled trigger).
```sql
select has_table_privilege('authenticated', 'public.languages', 'select');
select has_table_privilege('authenticated', 'public.content_items', 'delete');
select has_column_privilege('authenticated', 'public.content_translations', 'updated_at', 'update');
select tgname from pg_trigger where tgrelid = 'public.content_translations'::regclass and tgname = 'content_translations_touch' and tgenabled = 'O';
```

**Recovery / rollback** (write it as a **new** migration, with the reason)
- A signed-in feature needs the language list: `grant select on table public.languages to authenticated;`
- Content must be deletable through the API (needs a requirement and an admin workflow first): `grant delete on table public.content_items to authenticated;` the admin-only policy then applies.
- The trigger misbehaves: `drop trigger content_translations_touch on public.content_translations;` Edit times then stop moving. Do not grant `updated_at` back to clients.
- Edit times written before this migration are not corrected: they may show the creation time.

### Billing function (Stripe) — not deployed, owner-gated (D-082)
`supabase/functions/billing` starts Stripe's hosted checkout and portal for a signed-in grown-up and records Stripe's reports in `subscriptions`. It has been tested with stand-ins only. **Nothing below has been done, and none of it may be done without the owner's approval.**

1. In Stripe (test mode first): create the product with a monthly and a yearly price, and the customer portal, with `STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-test-setup.mjs` (it only says what it would make; add `--apply` to make it; it refuses a live key and prints the two price ids). Prices default to the placeholder 4.99 and 39.99 USD: pass `--monthly=` and `--yearly=` in cents for others. Then, in the Stripe dashboard: add a webhook endpoint `https://<project>.supabase.co/functions/v1/billing/webhook` for `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`; turn on the customer portal (cancel, update card).
2. Set the function's secrets (never in the repository, never in a `VITE_` variable): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PLUS_MONTHLY`, `STRIPE_PRICE_PLUS_YEARLY`, `SITE_URL`; and for the lower regional tier (D-083) `STRIPE_PRICE_PLUS_MONTHLY_LOWER` and `STRIPE_PRICE_PLUS_YEARLY_LOWER` (without them everyone pays the standard price). Optionally `COUNTRY_HEADER`, the name of the request header in which the edge puts the caller's country (default `cf-ipcountry`; check that your project's edge sets it: with no such header the device's language setting decides the tier, which a person can change) (the app's address with its base path, no trailing slash needed). `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are given to the function by the platform.
3. Deploy with `supabase functions deploy billing --no-verify-jwt` (Stripe sends no Supabase token; the webhook checks Stripe's signature, and checkout and portal check the caller's token themselves). Migration 10 must be applied first.
4. Build the app with `VITE_BILLING=stripe` (a development build only: a release build still refuses `VITE_BILLING`, and accepting it is a separate owner decision).
5. Test with Stripe's test cards, in this order: subscribe (the row appears, the premium items open), cancel in the portal (the row says cancel at period end; access stays), let it end (Stripe's test clock), a failed card. Send the same event twice and a changed body: the second does nothing new and the changed body is refused with 400.
6. **Roll back:** delete the webhook endpoint in Stripe and the function (`supabase functions delete billing`); `subscriptions` keeps what it holds and nothing else writes it.

### Subscriptions migration `20261219100000_subscriptions.sql`
Adds one column (`content_items.access`, every existing item stays `free`) and one table (`subscriptions`). It changes no existing value, grant or policy and can be run twice. **It is not applied to any hosted project.** Applying it is owner-gated, like every migration.

- **Order:** migration first, then the app. The app reads `access` for every item, so an app without the column cannot list content. `RELEASE_MIGRATIONS_VERIFIED` must now name `20261219100000` or newer.
- **Billing stays off in a release.** `VITE_BILLING` is a development and test switch: a release build refuses it (as it refuses every other `VITE_` variable except those it lists), so a released app has no paywall, shows no price and locks nothing. Switching real billing on needs a payment provider, its server side (Edge Functions and a webhook) and owner decisions (D-081); none of that exists.
- **Nothing in the app can write `subscriptions`.** Signed-in grown-ups may read their own row; no API role may insert, update or delete. Only the service role may insert and update.
- **Check after applying** (read-only):
```sql
select count(*) from public.content_items where access = 'premium';
select has_table_privilege('authenticated', 'public.subscriptions', 'insert');
select relrowsecurity from pg_class where oid = 'public.subscriptions'::regclass;
```
  The second returns `false`, the third `true`. The first returns the number of premium items the seed or the editors marked (the demonstration seed marks six).
- **Undo:** `alter table public.content_items drop column access;` makes every item free again; `drop table public.subscriptions;` loses every record (the provider keeps its own). Both are safe for the earlier app only if it does not read `access`.

### Language choice migration `20261127130000_language_choice.sql`
Adds one nullable column, one function and one trigger. No existing value, grant or policy changes.

**Mandatory prerequisite (owner decision PD-4, 2026-12-08): the new application is not released before this migration is applied and verified on the target project.** No tool enforces it (`docs/release-runbook.md` §11).

**Release order: the migration strictly first, then the app.** Not in one simultaneous step:
1. Apply the migration.
2. Run the checks below. All three must give the expected result.
3. Only then release an app version that reads `language_selected_at`, and confirm that a signed-in grown-up sees no "saved language could not be loaded" message (the hosted API must have picked up the new column; not verified on hosted Supabase).

The earlier app keeps working with the new column, and choices it saves are recorded.

**If the app is released first** (checked against the database in `apps/web/tests/db/releaseOrder.test.ts` and `saveOrder.test.ts`):
- every signed-in grown-up's read of the saved language **fails**: the account area shows the message with Retry, and `/` and the account screens use the fallback;
- **saves fail as well**: the app looks up `language_selected_at` before it writes, so nothing is written and the screen says that the language was not saved;
- Remedy: apply the migration at once; do not edit `parents` rows to invent markers (D5).

*Correction 2026-11-30.* This list said that saves could still succeed in that window, with the selection unrecorded. That describes app versions up to commit `47a4e77`, which write `language` without looking at the record: with such a version, **English chosen in that window cannot be told from the default and is not applied** after the migration until the grown-up chooses it again, and the migration cannot recover it. A version with the conditional save (I18N-9, 2026-11-30) cannot save at all without migration 9.

**Check after applying** (read-only, SQL editor): the first returns `0` immediately after applying to a project with no choices made since, the second `false`, the third one row with the trigger's name. No row means the trigger is missing **or not enabled** (`tgenabled` must be `O`; corrected 2026-11-28, the earlier query also passed for a disabled trigger).
```sql
select count(*) from public.parents where language_selected_at is not null;
select has_column_privilege('authenticated', 'public.parents', 'language_selected_at', 'update');
select tgname from pg_trigger where tgrelid = 'public.parents'::regclass and tgname = 'parents_language_selected' and tgenabled = 'O';
```

**Locking.** The migration briefly takes an `ACCESS EXCLUSIVE` lock on `parents` and sets no `lock_timeout` of its own: if a long transaction holds the table, it waits, and account requests queue behind it. Apply it when traffic is low and stop it if it does not finish promptly (the whole file is then not applied).

**Maintenance rules** (all checked in `apps/web/tests/db/maintenanceSql.test.ts`, which runs the SQL below exactly as written here).

What counts as a choice: a row with `language_selected_at` set, **or** a row without it whose language is another one the app offers (`ta`, `ml`, `hi`, `ar`, `es`, `fr`, `ja`, `zh`). `en` without a record, and a code the app does not offer, count as no choice.

| Owner statement | What happens to the record |
|---|---|
| `update` that names `language` (one row or all, same value or new) | The trigger sets `language_selected_at` to now, **also when the statement supplies another value**: it cannot be preserved or restored this way |
| Upsert (`insert … on conflict do update set language = …`) onto an existing row | The same: recorded as chosen now |
| `insert` of a row | Kept exactly as supplied (the trigger does not run) |
| Restoring a full dump into an empty database | Kept: rows are loaded before triggers are created (verify in the restore rehearsal) |
| Loading rows into a database that already has the triggers | See `docs/rollback-and-recovery.md` "Restoring" |
| Any statement while `session_replication_role = replica` | Trigger skipped, but so are other triggers and foreign-key checks. Do not use it; whether the hosted owner role may set it is unverified |

Also, without any record: **changing an unrecorded row to another offered language makes it count as that person's choice**, and changing an unrecorded offered language to `en` discards it. A correction must do neither.

Each block below is **one statement** (a `do` block). However a tool runs it (whole, statement by statement, continuing after errors, or with psql's `ON_ERROR_ROLLBACK`), it either completes every step or changes nothing; it never leaves the trigger off, and a trigger found disabled stays disabled. Paste it into the SQL editor, or save it to a file and run `psql -X --set ON_ERROR_STOP=1 --host <db host> --port 5432 --username <db user> --dbname postgres --password --file <file>` (`-X` ignores personal start-up settings; same line in PowerShell and POSIX shells). Do not add `begin` or `commit`, and run nothing else with it.

**Correcting `parents.language`** (owner decision for each use). Replace only the statements between the two `correction` lines, with plain `update` statements. The example turns the unoffered code `en-GB` into `en`. The block stops before changing anything unless the trigger exists and is enabled; any error also undoes the `disable`; it holds back account saves until it ends; and it refuses a correction that would change a record's time, give a recorded row a language the app does not offer, create or lose a choice on an unrecorded row, add or remove account rows, or remove child profiles (deleting an account row and adding it again removes them; a child profile deleted by its parent while the block runs also makes it refuse: run it again). A **recorded** row whose language you change stays recorded, with its old time: the grown-up will see the new value as their choice.
```sql
do $correction$
begin
  perform set_config('lock_timeout', '5s', true);
  lock table public.parents in share row exclusive mode;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.parents'::regclass
                  and tgname = 'parents_language_selected' and tgenabled = 'O') then
    raise exception 'parents_language_selected is missing or not enabled: find out why before changing parents';
  end if;
  create temporary table parents_before on commit drop as
    select id, language, language_selected_at from public.parents;
  create temporary table children_before on commit drop as
    select id from public.children;
  alter table public.parents disable trigger parents_language_selected;
  begin -- a `commit` typed below is refused inside this inner block
-- >>> correction
update public.parents set language = 'en' where language = 'en-GB';
-- <<< correction
  exception when others then
    raise;
  end;
  alter table public.parents enable trigger parents_language_selected;
  if exists (select 1 from children_before b left join public.children c on c.id = b.id
              where c.id is null) then
    raise exception 'refused: child profiles would be removed';
  end if;
  if exists (select 1 from parents_before b full join public.parents p on p.id = b.id
              where b.id is null or p.id is null) then
    raise exception 'refused: account rows would be added or removed';
  end if;
  if exists (select 1 from parents_before b join public.parents p on p.id = b.id
              where p.language_selected_at is distinct from b.language_selected_at) then
    raise exception 'refused: a recorded choice time would change';
  end if;
  if exists (select 1 from parents_before b join public.parents p on p.id = b.id
              where b.language_selected_at is null
                and (case when p.language in ('ta','ml','hi','ar','es','fr','ja','zh') then p.language end)
                    is distinct from
                    (case when b.language in ('ta','ml','hi','ar','es','fr','ja','zh') then b.language end)) then
    raise exception 'refused: a row without a record would start to count as chosen, or lose its choice';
  end if;
  if exists (select 1 from parents_before b join public.parents p on p.id = b.id
              where p.language_selected_at is not null and p.language is distinct from b.language
                and p.language <> 'en'
                and p.language not in ('ta','ml','hi','ar','es','fr','ja','zh')) then
    raise exception 'refused: a recorded choice would become a language the app does not offer';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.parents'::regclass
                  and tgname = 'parents_language_selected' and tgenabled = 'O') then
    raise exception 'refused: the trigger would be left off';
  end if;
end
$correction$;
```
Afterwards run the third query of "Check after applying" again: it must return one row. If it ever returns none, run `alter table public.parents enable trigger parents_language_selected;` and find out which choices were saved while it was off (they were not recorded).

**Putting `language` values back from a backup** onto rows that exist (a plain update or upsert would record every row as chosen now). Load the backup rows between the two `backup rows` lines, for example with `insert into parents_restore values ('<id>', 'ta', null), …;`. It changes only rows whose id is in both; it does not create accounts.
```sql
do $restore$
begin
  perform set_config('lock_timeout', '5s', true);
  lock table public.parents in share row exclusive mode;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.parents'::regclass
                  and tgname = 'parents_language_selected' and tgenabled = 'O') then
    raise exception 'parents_language_selected is missing or not enabled: find out why before changing parents';
  end if;
  create temporary table parents_restore
    (id uuid primary key, language text not null, language_selected_at timestamptz) on commit drop;
  begin -- a `commit` typed below is refused inside this inner block
-- >>> backup rows
-- <<< backup rows
  exception when others then
    raise;
  end;
  if not exists (select 1 from parents_restore) then
    raise exception 'no backup rows loaded: nothing to restore';
  end if;
  alter table public.parents disable trigger parents_language_selected;
  update public.parents p set language = r.language, language_selected_at = r.language_selected_at
    from parents_restore r where p.id = r.id;
  alter table public.parents enable trigger parents_language_selected;
end
$restore$;
```
Restoring overwrites choices made since the backup: that is a decision for the owner.

*Correction 2026-11-30, re-verification.* A `commit` typed between the marker lines could commit a refused change and leave the trigger off, and a correction that deleted an account row and added it again passed the checks while removing that account's child profiles. Both blocks now run the typed lines inside an inner block, where `commit` is refused, and the correction block checks the child profiles.

*Correction 2026-11-28, second review (M-2).* The first corrected blocks were several statements between `begin` and `commit`. Their guards held only when the tool stopped at the first error and ran them in one piece: with psql's `ON_ERROR_ROLLBACK=on`, or statements run one at a time, a refused correction could still be committed, and the trigger could be left off or switched back on.

*Correction 2026-11-28 (DB-1, DB-2).* The earlier instruction here was only "disable the trigger inside the same transaction and enable it again" around the correction. That was incomplete: an unrecorded row changed to another offered language still counted as a choice in the app, rows already recorded stayed "chosen" with the new value without this being said, nothing checked that the trigger was enabled before or after, and the check query passed for a disabled trigger.

**Recovery / rollback: the app strictly first, then the database** (the reverse of release).
1. Release an app version that does not read the column. An installed copy of the newer app can keep running from its cache until all its windows are closed (the service worker waits; not verified on a real redeployment). While it does, step 3 makes its reads fail as above, and its saves fail too (before 2026-11-30 only the reads did).
2. Confirm the older app is the one being served.
3. Only if the column itself must go, apply a **new** migration (these statements are tested locally):
```sql
drop trigger parents_language_selected on public.parents;
drop function public.parents_language_selected();
alter table public.parents drop column language_selected_at;
```
Usually keep the column: the earlier app ignores it. Dropping it keeps every language value and **loses every recorded choice**: a chosen English can no longer be told from the default, and applying migration 9 again starts with empty markers. If either direction stops part-way, fix the cause and run the file again; running it twice is safe.

## Backups
Procedure, scope and restore steps: `docs/rollback-and-recovery.md` "Backup" and "Restoring".

*Correction 2026-11-28 (OPS-5).* This section used to say to run `pg_dump` of `public` before each migration. A dump of `public` alone is **not** a usable backup of this application: it lacks the accounts (`auth`), the sign-up trigger on `auth.users`, the storage rows and policies, and the media files, and no restore steps were given.

## Health checks and monitoring
Static `/health.json` for uptime monitors (it says only that the host serves files); `/version.json` says which release is served (`docs/rollback-and-recovery.md` "Which version is served"); Supabase dashboard for DB/API metrics and logs (provider-managed IP logs are the only request logs — see `docs/decisions.md`).

## Operational runbook
| Symptom | Check | Fix |
|---|---|---|
| Home shows error states | Supabase status; browser console for 401/permission errors | Verify env vars at build time; confirm RLS migrations applied |
| "The data source is not configured" | The deployed build was not a release build | Deploy the output of `npm run build:release` |
| "Release configuration refused" | The message names each variable | Fix the variables (`docs/release-runbook.md` "Build") |
| Creating content fails with `content_items_original_language_fkey` | `select count(*) from public.languages` is 0 | Apply the production reference data (`docs/reference-data.md`) |
| An installed app still shows the old version | `/version.json` against the app's `wonder-version` tag | Close all its windows and reopen (`docs/rollback-and-recovery.md`) |
| Admin says "no editor access" | `select * from user_roles` | insert role row |
| Publish rejected | message from DB | add thumbnail + complete English translation |
| Search returns nothing in a language | translations `status='complete'`? `search_text` populated? | complete translation (trigger refreshes `search_text`) |

## Release checklist
- [ ] Native-speaker review of all non-English UI and content (R-04)
- [ ] Child-privacy legal review for target markets: COPPA, GDPR-K/UK AADC, India DPDP (R-05)
- [ ] Sample content replaced or clearly kept as sample
- [ ] Production Supabase configured, migrations applied, reference data applied and its list approved, first admin created
- [ ] `docs/release-runbook.md` followed in order, with evidence
- [ ] Headers/CSP verified on the live host; TLS + HSTS
- [ ] Backups enabled and a restore rehearsed
- [ ] `docs/known-limitations.md` reviewed with the owner

## Staging acceptance (owner provides a staging Supabase project)
1. `supabase db push` (or apply `supabase/migrations/*` in order) to the **staging** project only.
2. Apply the reference data (`docs/reference-data.md`).
3. With `STAGING_SUPABASE_URL` and `STAGING_ANON_KEY` set (both shells: `docs/release-runbook.md` step 12), `node scripts/staging-smoke.mjs --i-confirm-staging` — anon-only checks: 9 languages, no non-published rows, roles/children/parents unreadable, anon writes rejected, and the Tamil search call answers (its results are not checked). The script refuses to run without the flag and never creates data.
4. Create one staff user, insert its `user_roles` row, and run the CMS publish journey manually (J9 equivalent).
5. Only then record staging acceptance in `specs/07-governance/project-status.md`. Until this passes, the hosted path is **unverified**.
