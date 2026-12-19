# Updates, rollback, backup and recovery

Written 2026-11-28. **Nothing here has been rehearsed on a hosted project.** "Verify" marks what is not established from this repository.

## How an installed app updates
From the generated service worker (`vite-plugin-pwa`, `registerType: 'prompt'`) and the application source:

- `registerSW.js` registers `/sw.js` when the page loads. The app shows **no** update message, never asks the waiting worker to take over (`SKIP_WAITING` is never sent) and the worker does not claim open pages.
- All scripts, styles, pages, images and fonts are cached by the worker. Navigation is answered from that cache, so an installed app keeps running the cached version, also offline.
- After a deployment the browser notices the changed `/sw.js` when it checks (on a visit; browsers also check periodically). The new version downloads in the background and then **waits**.
- It takes over only when **every** tab and installed window of the old version is closed. Reloading one open tab is not enough. So the first visit after a release normally still shows the old version.
- A device that stays offline, or never closes the app, stays on the old version for any length of time.

This is standard service-worker behaviour; it has **not** been observed here across a real redeployment (verify in the rehearsal, including on iOS and Android installed apps).

Consequences for every release: the database must serve the previous app version and the new one at the same time. Apply database changes first, keep them compatible, and remove nothing an older app reads until it is gone. There is no way to force installed copies to update; adding one (an update prompt, or a worker that takes over immediately) is an application change.

For one device: close all windows of the app and open it again. If it is still old, clear the site's data in the browser (this also removes the on-device reading progress, playlist and sign-in).

## Which version is served
| Question | Answer |
|---|---|
| What does the host serve? | `/version.json`: `commit`, `uncommittedChanges`, `builtAt`, `release`, `supabaseProjectRef`. PowerShell `curl.exe -s https://<origin>/version.json`, elsewhere `curl -s …` |
| What is this device running? | In the browser console: `document.querySelector('meta[name="wonder-version"]')?.content` (first 12 characters of the commit; it is in the cached page) |
| Are they the same? | If not, the device has not switched yet (see above) |
| Is the host up? | `/health.json`. It says only that files are served, not which version or whether the database answers |

Neither file is precached, and the service worker does not answer for them. Builds made before 2026-11-28 have neither stamp: there `/version.json` returns the app page through the host's fallback.

## Artifact retention
Keep every deployed build; do not rebuild an old commit to roll back (dependencies, settings and variables may differ). Keep at least the current and the three previous production releases **(owner: longer if wanted)**, outside the repository, because the next release build deletes `apps/web/dist`.

The same commands work in PowerShell and POSIX shells (create the folder first):
```
tar -czf ../wonder-releases/wonder-<target>-<commit>.tar.gz -C apps/web/dist .
```
Record next to it: SHA-256 (PowerShell `Get-FileHash -Algorithm SHA256 <file>`, Linux `sha256sum <file>`, macOS `shasum -a 256 <file>`), the release target and project ref, the migrations applied at that time, and the date. The artifact contains the public key and the project address and no secret. A host's own list of previous deployments is a convenience, not the retained copy (verify how long it keeps them).

## Rolling back the front end
1. Decide whether the database must also change. If the older app cannot work with the current database, stop and plan that first. After migration 9 the earlier app works and its saves are recorded (`docs/deployment.md` "Language choice migration").
2. Unpack the retained artifact into a **new empty** folder and check its checksum.
3. With the four release variables of that target set (`docs/release-runbook.md` step 10), verify it: `node scripts/verify-bundle.mjs --dist=<that folder>` run in `apps/web`. Artifacts from before 2026-11-28 have no `version.json` and fail that one check; verify them by hand.
4. Deploy that folder unchanged and confirm `/version.json` shows its commit.
5. Installed apps return to the old version the same way they update: after all windows are closed. Until then both versions are in use. A rollback therefore does **not** stop a faulty version immediately on devices that already have it.

## Each migration
Migrations are applied forward only. **An applied file is never edited.** Undoing means a **new** migration, written and tested for the purpose, or a restore. *Correction 2026-11-28: `docs/deployment.md` said "migrations are additive". That was false, as the table shows.*

"Run again" is checked in `apps/web/tests/db/migrationRecovery.test.ts` on local Postgres: "fails" means the file stops with "already exists" and nothing of it is applied (verify that the hosted runner also applies a file as a whole).

| File | Changes | Only adds? | Run again | Undoing it, and what is lost | Back up first |
|---|---|---|---|---|---|
| `20261007120000_parent_child.sql` | `parents`, `children`, sign-up trigger on `auth.users`, policies | new objects, but the trigger affects every sign-up | fails | dropping removes all profiles; only on an empty project | any existing data |
| `20261125100000_wonderiva_catalogue.sql` | catalogue tables, roles, functions, triggers, policies, broad grants | yes | fails | dropping removes all content and roles | any existing data |
| `20261125110000_media_storage.sql` | `media` bucket and four storage policies | yes | fails where storage exists | drop the policies; remove the bucket only after its files are saved | storage policies |
| `20261125120000_hardening.sql` | **removes** SVG from the bucket's types; **deletes** role rows without an account; adds a cascading foreign key; **replaces** the language constraint | **no** | fails | deleted role rows come back only from a backup; the old `en`-only constraint cannot return once other languages are saved; allowing SVG again reopens a script risk | `user_roles`, `parents` |
| `20261126100000_age_bands.sql` | **replaces** the age constraint; **drops** `search_content` and creates it with new parameters | **no** | no change | the old constraint rejects profiles saved with new bands | `children` |
| `20261127100000_explicit_grants.sql` | **removes** every API privilege, then grants a minimum; changes default privileges | **no** (privileges only) | **gives back three privileges that file 8 removes**: run file 8 after it | `docs/deployment.md` "Grants migration"; never restore old table-wide grants | privilege listing |
| `20261127110000_backfill_parents.sql` | inserts missing `parents` rows | yes (data) | no change | do not delete them: that deletes their child profiles | `parents` |
| `20261127120000_grant_cleanup_and_translation_time.sql` | translation time trigger; **removes** three privileges | **no** | no change | a new migration granting the one privilege needed | privilege listing |
| `20261127130000_language_choice.sql` | nullable column, function, trigger; brief exclusive lock on `parents` | yes | no change (recorded choices kept) | app first; dropping the column **loses every recorded choice** (`docs/deployment.md`) | `parents` |
| `20261219100000_subscriptions.sql` | column `content_items.access` (default `free`), table `subscriptions` with RLS, one select grant, a service-role grant | yes | no change | app first; dropping the table **loses every subscription record** (the provider's own records remain); dropping the column makes premium items free again | `subscriptions` |

Before any migration on a project with data: a backup as below, the privilege listing of "Grants migration", and a written decision on how to go back.

## Backup
What has to be saved, because no single dump of `public` covers it:

| Part | Where it is | How it comes back |
|---|---|---|
| Application tables, functions, triggers, policies, grants | schema `public` | dump |
| Which migrations ran | schema `supabase_migrations` (exists when applied with the CLI) | dump |
| Accounts and password hashes | `auth.users`, `auth.identities` (managed by Supabase) | data dump or platform restore |
| Sign-up trigger `on_auth_user_created` | on `auth.users`: **not** in a `public` dump | statement in migration 1 |
| Bucket and file list; storage policies | `storage.buckets`, `storage.objects`; policies on `storage.objects` | data dump; statements in migrations 3 and 4 |
| Media files themselves | object storage, **not in any database dump** | separate download or copy |
| Auth settings, redirect URLs, e-mail templates, SMTP, function deployment and secrets, API keys and signing keys | project configuration | written record; set again by hand |

1. Platform backups: turn on daily backups or point-in-time recovery for production **(owner: plan and cost)**. What they include (Auth: expected; media files: expected **not**) and how a restore behaves must be verified.
2. Logical dumps before each migration and on a schedule **(owner)**. Connection values come from the dashboard; the password is typed at the prompt, never put on the command line. `pg_dump` must be at least the server's major version (17 in `config.jsonc`; verify the hosted one). **These commands have not been run against any hosted project**; whether the hosted owner role may read the `auth` and `storage` tables must be verified. The same lines work in both shells.
```
pg_dump --host <db host> --port 5432 --username <db user> --dbname postgres --password --format=custom --schema=public --schema=supabase_migrations --file=wonder-public-<date>.dump
pg_dump --host <db host> --port 5432 --username <db user> --dbname postgres --password --format=custom --data-only --table=auth.users --table=auth.identities --file=wonder-auth-<date>.dump
pg_dump --host <db host> --port 5432 --username <db user> --dbname postgres --password --format=custom --data-only --table=storage.buckets --table=storage.objects --file=wonder-storage-<date>.dump
```
If `supabase_migrations` does not exist, leave that `--schema` out.
3. Copy the media bucket's files (dashboard, storage API or S3-compatible access; verify), or enable versioning where offered **(owner)**.
4. A dump holds personal data and password hashes: encrypt it, limit access, set a retention period **(owner)**, never commit it.
5. A backup counts only once it has been restored somewhere.

## Restoring
Prefer the platform restore for a damaged project **(verify its steps, downtime and what it overwrites)**. Restore a logical dump into a **new scratch project** first, never straight over production. The commands work in PowerShell and POSIX shells. The order was rehearsed on a throwaway local PostgreSQL with stand-ins for the Supabase schemas; **nothing here has been run against a hosted project**, where ownership and permissions differ (verify).

1. New project. A schema dump does not create extensions:
```
psql -X --host <db host> --port 5432 --username <db user> --dbname postgres --password --set ON_ERROR_STOP=1 --command "create extension if not exists pg_trgm with schema public"
```
2. Load the account data **before** the sign-up trigger exists. If the trigger already exists, each restored account gets a default `parents` row, and the real rows then collide with it.
```
pg_restore --host <db host> --port 5432 --username <db user> --dbname postgres --password --data-only --single-transaction --exit-on-error wonder-auth-<date>.dump
```
3. Restore the `public` (and `supabase_migrations`) dump, schema and data together: triggers are then created after the rows are loaded.
```
pg_restore --host <db host> --port 5432 --username <db user> --dbname postgres --password wonder-public-<date>.dump
```
   **One error is expected:** `schema "public" already exists`, with `warning: errors ignored on restore: 1` at the end and exit code 1. Do **not** add `--exit-on-error` or `--single-transaction` here: the restore would stop at that error. Read every error; for any other one, find the cause and start again on a new project. A hosted project may report more, for example for default privileges of roles you may not change (verify).

   Loading rows into tables that already have the triggers is different and is **not** safe: a published item is refused until its translations exist, item edit times are replaced, and an update or upsert of `parents.language` records a choice (`migrationRecovery.test.ts`, `maintenanceSql.test.ts`). For `parents` values only, use the restore block in `docs/deployment.md`.
4. Create the sign-up trigger (from migration 1):
```sql
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
```
5. Storage: restore the bucket row, upload the saved files with the storage tools (uploading creates their rows; loading `storage.objects` rows directly is unverified), then run the four `create policy` statements of migration 3, and confirm the bucket refuses SVG (migration 4).
```
pg_restore --host <db host> --port 5432 --username <db user> --dbname postgres --password --data-only --table=buckets --exit-on-error wonder-storage-<date>.dump
```
6. Privileges: run migrations 6, 8, 9 and 10 again, in that order, so grants and default privileges are the intended ones whatever the new project added (9 takes away the permission to execute its trigger function; recorded choices are kept; 6 clears the privileges on every table, so 10 must follow it to give `subscriptions` its two grants back). Each file:
```
psql -X --host <db host> --port 5432 --username <db user> --dbname postgres --password --set ON_ERROR_STOP=1 --single-transaction --file supabase/migrations/20261127100000_explicit_grants.sql
psql -X --host <db host> --port 5432 --username <db user> --dbname postgres --password --set ON_ERROR_STOP=1 --single-transaction --file supabase/migrations/20261127120000_grant_cleanup_and_translation_time.sql
psql -X --host <db host> --port 5432 --username <db user> --dbname postgres --password --set ON_ERROR_STOP=1 --single-transaction --file supabase/migrations/20261127130000_language_choice.sql
psql -X --host <db host> --port 5432 --username <db user> --dbname postgres --password --set ON_ERROR_STOP=1 --single-transaction --file supabase/migrations/20261219100000_subscriptions.sql
```
7. Set Auth settings, SMTP, templates and the function again (runbook steps 5 to 7). A new project has new keys and a new address: build a new release for it; everyone signs in again.
8. Check, and compare counts with the source:
```sql
select c.relname, t.tgname, t.tgenabled from pg_trigger t join pg_class c on c.oid = t.tgrelid
 where t.tgname in ('on_auth_user_created', 'content_items_guard_trg', 'translations_search', 'content_translations_touch', 'parents_language_selected')
 order by 1, 2;
select (select count(*) from auth.users) accounts, (select count(*) from public.parents) parents,
       (select count(*) from public.children) children, (select count(*) from public.content_items) items,
       (select count(*) from public.content_translations) translations,
       (select count(*) from public.parents where language_selected_at is not null) recorded_choices;
select count(*) from public.parents p left join auth.users u on u.id = p.id where u.id is null;
```
Five triggers, each `O`; equal counts; zero orphans. Then the checks of "Grants migration", "Grant cleanup" and "Language choice" in `docs/deployment.md`.

## Rehearsal and acceptance
Required on staging before the first production release, and after any change to the schema or the caching:

- [ ] Backup taken and **restored into a scratch project**; the checks above pass; a test account signs in; its saved language and child profiles are there; a published item and its media show.
- [ ] Front-end rollback: release A, then B, then A again from the retained artifact; `/version.json` correct each time; one installed app observed through both switches, noting what had to be closed.
- [ ] The older app version used against the current database.
- [ ] Recorded: duration, data lost between backup and restore, who can do it. **(owner)** decides the acceptable data loss and downtime and whether these results meet them.
