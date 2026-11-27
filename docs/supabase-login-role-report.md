# Supabase temporary CLI login role: evidence report, 25–27 November 2026

Project: `wonder-staging` (ref `htvwbvkeeyghsknocxbl`). Written 2026-11-27. **Read-only investigation: no remote cleanup or change was performed.**

## Findings
1. The database role `cli_login_postgres` was used on staging on **25, 26 and 27 November**.
2. The CLI switches that session to the `postgres` role after connecting, so it ran with **full project-owner database rights**.
3. The only statements logged for the role are six failed reads of the migration history table (the table does not exist yet). **No schema statement by this role appears in the logs.** The logs do not record ordinary successful queries, so they cannot list everything the sessions did.
4. The 27 November use was the assistant running `scripts/staging-preflight.mjs`. The 25 November use began 85 seconds after the local `supabase link`. The logs do not identify the person or program behind the 25 and 26 November connections.
5. Whether the role still exists was **not checked**.

## Why the role appears
From the installed CLI (3.4.0 binary):
- When a command needs the database and no password is supplied, it prints `Initialising login role...` and calls `POST /v1/projects/{ref}/cli/login-role` with `read_only: false`.
- The response holds a role name (prefix `cli_login_`), a password and a lifetime (`ttl_seconds`).
- On connecting as a `cli_login_` role the CLI runs `SET SESSION ROLE postgres`.

Supabase's [troubleshooting guide](https://supabase.com/docs/guides/troubleshooting/permission-denied-when-deleting-the-cli_login_postgres-role-808bae) calls the role temporary, says such roles are typically set to expire "within a few hundred seconds of creation", and documents `DELETE /v1/projects/{ref}/cli/login-role` to remove it. A later password-less command creates it again.

## Timeline (UTC; India time is UTC+5:30)
| Time | Source | Event |
|---|---|---|
| 25 Nov 09:58 | project metadata | project created |
| 25 Nov 11:40:25 | Postgres log | statement from the Supabase management API revokes default privileges (not the CLI role; see Related finding) |
| 25 Nov 12:26:53–55 | API gateway log + local files | `SupabaseCLI/3.4.0` requests; local link files written at the same seconds (`supabase link` on this machine) |
| 25 Nov 12:28:20–21 | pooler + Postgres logs | role connects; failed history read at 12:28:21 |
| 25 Nov 12:28:36–37 | pooler + Postgres logs | role connects; failed history read at 12:28:37 |
| 25 Nov 12:29:41 | pooler log | role connects; no statement logged |
| 25 Nov 12:30:22 | API gateway + storage logs | CLI lists storage buckets (HTTP API, not this role) |
| 25 Nov 12:31:41 | pooler log | idle connection pool for the role shut down |
| 26 Nov 08:12:21 | Postgres log | direct connection (not via pooler), client `@effect/sql-pg`; failed history read |
| 26 Nov 08:12:26 | Postgres log | same |
| 27 Nov 03:51:08–10 | pooler + Postgres logs | assistant's preflight, `migration list`; failed history read at 03:51:10 |
| 27 Nov 03:51:21–23 | pooler + Postgres logs | assistant's preflight, `db push --dry-run`; failed history read at 03:51:23 |

No use of the role appears after 03:51:23 on 27 November, in the logs captured at 04:13:56 or in a second check of the Postgres and pooler logs covering 04:00:00 to 04:52:17.

On each day there are two failed history reads 5–16 seconds apart, which is consistent with a migration-list command followed by a dry run. That attribution is an inference for 25 and 26 November; project records mention a preflight on 26 November.

## What the evidence does not show
- The statement that first created the role, or the Management API calls that issued passwords (project logs do not include them).
- Successful reads or data changes: only errors and schema-type statements appear in the Postgres log.
- Who or what ran the 25 and 26 November connections. Client addresses do not settle it (pooled connections show the pooler's address) and are omitted here.
- Whether the role still exists, its expiry time, or whether it can still log in.
- Anything older than the log retention available at capture time.

## Method
- `supabase logs --remote` for `postgres`, `supavisor`, `pgbouncer`, `auth`, `auth-audit`, `postgrest`, `edge` and `storage`, one query per day, captured 2026-11-27 04:13:56 UTC (433 rows). None of these calls printed `Initialising login role`.
- Raw JSON and `SHA256SUMS` are in `verification-logs/login-role-evidence/` (git-ignored, on this machine only). SHA-256 of `SHA256SUMS`: `3b8da9e2961edc6c2566819d2d5cb3b1fa52d30c672981ed112e30b36f3ddd68`. Hosted logs expire, so keep that folder if the evidence matters.
- The log entries contain client addresses; they are not reproduced in this report.
- No database connection was opened and no migration command was run for this investigation.

## Options for the owner (none performed)
1. Inspect, in the dashboard SQL editor (read-only): `select rolname, rolcanlogin, rolvaliduntil from pg_roles where rolname like 'cli\_login%';`
2. Remove the role with the documented `DELETE` call, using your own access token.
3. For future preflights set `SUPABASE_DB_PASSWORD` on your machine, so the CLI connects as `postgres` without requesting a temporary role.
4. Review the access tokens on the Supabase account: any holder of a suitable token can request this role.

## Related finding: default table grants were revoked on staging
Not part of the login-role question, but found in the same logs and it **blocks the pending migrations**.

- 25 Nov 11:40:25 UTC, source "api": default privileges for objects created by `postgres` in `public` were revoked from `anon`, `authenticated` and `service_role` (tables, functions, sequences), plus function execute from `public`. This matches turning off automatic exposure of new tables in the project settings; the log does not say who did it.
- The repository's database tests assume the opposite (`supabase/tests/bootstrap.sql` grants all on new tables).
- **Local simulation** (in-process Postgres, repository migrations and seed, the logged revokes applied first): public browsing and search still work because the catalogue migration grants them explicitly. A signed-in grown-up gets `permission denied` for `parents` and `children`: reading the account, saving the language, and listing, adding or deleting child profiles all fail. `service_role` can read none of the public tables.
- Not verified on staging itself. Script and output: `verification-logs/login-role-evidence/grants-sim.{mjs,log}`.
- **Update, later on 2026-11-27:** this is Supabase's documented behaviour for new projects, not a fault. Its [changelog](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically) says new projects stopped exposing new `public` tables automatically from 30 May 2026, and the [API security guide](https://supabase.com/docs/guides/api/securing-your-api) shows the matching revoke statements. The staging project was created on 25 November. The log shows the statement was issued through the management API; it does not show whether a person or the platform's project setup triggered it. The revoke covers `SELECT`, `INSERT`, `UPDATE`, `DELETE`, sequences and function execute, so any other default rights on new tables, such as `TRUNCATE`, would remain (reproduced locally). No later grant or revoke statement appeared in the Postgres log up to 05:09 UTC on 27 November.
- **Fix prepared locally (not applied):** migration `20261127100000_explicit_grants.sql`, tested with and without the revoke (SEC-8).
