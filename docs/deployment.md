# Deployment, operations and release

**Nothing has been deployed.** No production system, domain, hosting account or paid service was touched. Everything below is prepared and must be executed by the owner.

## Infrastructure required (all external, owner action)
| Need | Notes |
|---|---|
| Supabase project (staging + production) | Postgres, Auth, Storage. Free tier suffices for staging; production plan/cost is an owner decision. |
| Static hosting with a CDN | Any host serving `apps/web/dist` with SPA fallback (all paths → `/index.html`) and the headers in `apps/web/public/_headers` (Netlify/Cloudflare Pages format; translate for other hosts). |
| Domain + TLS | Needed for canonical URLs/hreflang: run `SITE_URL=https://<domain> npm run sitemap` before building. |
| Error monitoring (optional) | None integrated; adding a vendor is a privacy/cost decision (SEC-6). |
| Real media | Replace sample content; upload to the `media` bucket. |

## Environments
| Env | Data source | Config |
|---|---|---|
| Dev | in-browser Postgres | `.env.development` (`VITE_DATA_SOURCE=local`) |
| E2E | in-browser Postgres | `.env.e2e` |
| Staging / Production | Supabase | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` set as **build-time** env in the host. Never set `VITE_DATA_SOURCE` there. |

## Release steps
1. `npm run check && npm run test:e2e` green; `npm run weight -w apps/web` within budget.
2. Staging Supabase: apply `supabase/migrations/*.sql` in order (SQL editor or `supabase db push`). Do **not** apply `supabase/seed.sql` to production (sample content, flagged `is_sample`); use it on staging only if wanted. There are **9** migrations, applied in file-name order in one run: 6 grants API access (the app does not work without it on a project without default grants), 7 completes existing accounts, 8 narrows the grants and adds the translation edit-time trigger, 9 records the chosen interface language and **must be applied and checked before any app version that reads the new column is released** (see "Language choice migration").
3. Create the first staff user and insert the `admin` role (see `docs/api-and-database.md`).
4. Only after step 2 and its checks have passed: build `VITE_SUPABASE_URL=… VITE_SUPABASE_ANON_KEY=… npm run build`. Deploy `apps/web/dist`.
5. Smoke: `/health.json` returns `{"status":"ok"}`; `/en` shows catalogue rows; `/en/admin` requires sign-in; headers present (`curl -I`).
6. Submit `/sitemap.xml` to search engines after the domain is live.

## Rollback
- Front end: redeploy the previous build artifact (keep the last 3 `dist` bundles). The service worker updates with `registerType: 'prompt'`.
- Database: migrations are additive. To roll back, restore from backup (below) or write a reversing migration; never edit an applied migration. Roll the app back **before** removing anything it reads.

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
- Full reversal: restore the saved privileges. On a project that had no default grants, the previous state leaves signed-in parents without access, so reversal is not a recovery there.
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

**Check after applying** (read-only, SQL editor): the first three return `false`, the last returns the trigger's name.
```sql
select has_table_privilege('authenticated', 'public.languages', 'select');
select has_table_privilege('authenticated', 'public.content_items', 'delete');
select has_column_privilege('authenticated', 'public.content_translations', 'updated_at', 'update');
select tgname from pg_trigger where tgrelid = 'public.content_translations'::regclass and tgname = 'content_translations_touch';
```

**Recovery / rollback** (write it as a **new** migration, with the reason)
- A signed-in feature needs the language list: `grant select on table public.languages to authenticated;`
- Content must be deletable through the API (needs a requirement and an admin workflow first): `grant delete on table public.content_items to authenticated;` the admin-only policy then applies.
- The trigger misbehaves: `drop trigger content_translations_touch on public.content_translations;` Edit times then stop moving. Do not grant `updated_at` back to clients.
- Edit times written before this migration are not corrected: they may show the creation time.

### Language choice migration `20261127130000_language_choice.sql`
Adds one nullable column, one function and one trigger. No existing value, grant or policy changes.

**Release order: the migration strictly first, then the app.** Not in one simultaneous step:
1. Apply the migration.
2. Run the checks below. All three must give the expected result.
3. Only then release an app version that reads `language_selected_at`, and confirm that a signed-in grown-up sees no "saved language could not be loaded" message (the hosted API must have picked up the new column; not verified on hosted Supabase).

The earlier app keeps working with the new column, and choices it saves are recorded.

**If the app is released first** (checked against the database in `apps/web/tests/db/releaseOrder.test.ts`):
- every signed-in grown-up's read of the saved language **fails**: the account area shows the message with Retry, and `/` and the account screens use the fallback;
- **saves can still succeed** (the app writes `language` and reads back `id, language`), and the screen says "saved", but nothing records the selection;
- after the migration is applied, another language than English saved in that window is still applied, but **English chosen in that window cannot be told from the default and is not applied** until the grown-up chooses it again. The migration cannot recover it.
- Remedy: apply the migration at once; do not edit `parents` rows to invent markers (D5).

**Check after applying** (read-only, SQL editor): the first returns `0` immediately after applying to a project with no choices made since, the second `false`, the third the trigger's name.
```sql
select count(*) from public.parents where language_selected_at is not null;
select has_column_privilege('authenticated', 'public.parents', 'language_selected_at', 'update');
select tgname from pg_trigger where tgrelid = 'public.parents'::regclass and tgname = 'parents_language_selected';
```

**Maintenance rule.** The trigger records a choice for **any** update that names `language`, including one the owner runs in the SQL editor (`releaseOrder.test.ts`). A bulk or corrective update would mark rows as chosen. If one is ever needed, disable the trigger inside the same transaction and enable it again:
```sql
begin;
alter table public.parents disable trigger parents_language_selected;
-- the correction
alter table public.parents enable trigger parents_language_selected;
commit;
```

**Recovery / rollback: the app strictly first, then the database** (the reverse of release).
1. Release an app version that does not read the column. An installed copy of the newer app can keep running from its cache until all its windows are closed (the service worker waits; not verified on a real redeployment). While it does, step 3 makes its reads fail as above.
2. Confirm the older app is the one being served.
3. Only if the column itself must go, apply a **new** migration (these statements are tested locally):
```sql
drop trigger parents_language_selected on public.parents;
drop function public.parents_language_selected();
alter table public.parents drop column language_selected_at;
```
Usually keep the column: the earlier app ignores it. Dropping it keeps every language value and **loses every recorded choice**: a chosen English can no longer be told from the default, and applying migration 9 again starts with empty markers. If either direction stops part-way, fix the cause and run the file again; running it twice is safe.

## Backups
Enable Supabase daily backups / point-in-time recovery on the production project. Before each migration run `pg_dump` of `public` (owner action). Media bucket: enable bucket versioning or periodic export.

## Health checks and monitoring
Static `/health.json` for uptime monitors; Supabase dashboard for DB/API metrics and logs (provider-managed IP logs are the only request logs — see `docs/decisions.md`).

## Operational runbook
| Symptom | Check | Fix |
|---|---|---|
| Home shows error states | Supabase status; browser console for 401/permission errors | Verify env vars at build time; confirm RLS migrations applied |
| "The data source is not configured" | Build lacked Supabase env | Rebuild with env set |
| Admin says "no editor access" | `select * from user_roles` | insert role row |
| Publish rejected | message from DB | add thumbnail + complete English translation |
| Search returns nothing in a language | translations `status='complete'`? `search_text` populated? | complete translation (trigger refreshes `search_text`) |

## Release checklist
- [ ] Native-speaker review of all non-English UI and content (R-04)
- [ ] Child-privacy legal review for target markets: COPPA, GDPR-K/UK AADC, India DPDP (R-05)
- [ ] Sample content replaced or clearly kept as sample
- [ ] Production Supabase configured, migrations applied, first admin created
- [ ] Headers/CSP verified on the live host; TLS + HSTS
- [ ] Backups enabled and a restore rehearsed
- [ ] `docs/known-limitations.md` reviewed with the owner

## Staging acceptance (owner provides a staging Supabase project)
1. `supabase db push` (or apply `supabase/migrations/*` in order) to the **staging** project only.
2. `STAGING_SUPABASE_URL=... STAGING_ANON_KEY=... node scripts/staging-smoke.mjs --i-confirm-staging` — anon-only checks: 9 languages, no non-published rows, roles/children/parents unreadable, anon writes rejected, Tamil search works. The script refuses to run without the flag and never creates data.
3. Create one staff user, insert its `user_roles` row, and run the CMS publish journey manually (J9 equivalent).
4. Only then record staging acceptance in `specs/07-governance/project-status.md`. Until this passes, the hosted path is **unverified**.
