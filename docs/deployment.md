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
2. Staging Supabase: apply `supabase/migrations/*.sql` in order (SQL editor or `supabase db push`). Do **not** apply `supabase/seed.sql` to production (sample content, flagged `is_sample`); use it on staging only if wanted. There are **6** migrations; the last one grants API access, so the app does not work if it is skipped on a project without default grants.
3. Create the first staff user and insert the `admin` role (see `docs/api-and-database.md`).
4. Build: `VITE_SUPABASE_URL=… VITE_SUPABASE_ANON_KEY=… npm run build`. Deploy `apps/web/dist`.
5. Smoke: `/health.json` returns `{"status":"ok"}`; `/en` shows catalogue rows; `/en/admin` requires sign-in; headers present (`curl -I`).
6. Submit `/sitemap.xml` to search engines after the domain is live.

## Rollback
- Front end: redeploy the previous build artifact (keep the last 3 `dist` bundles). The service worker updates with `registerType: 'prompt'`.
- Database: migrations are additive. To roll back, restore from backup (below) or write a reversing migration; never edit an applied migration.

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
- The file can be run again to return to the intended state (tested locally). If it stops part-way, fix the cause and run it again.
- Full reversal: restore the saved privileges. On a project that had no default grants, the previous state leaves signed-in parents without access, so reversal is not a recovery there.
- On the current empty staging project, dropping the created objects or recreating the project loses nothing.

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
