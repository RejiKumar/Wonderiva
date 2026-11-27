# API and database reference

The backend is Supabase Postgres. The "API" is PostgREST (auto-generated from tables, constrained by **grants and RLS**) plus one RPC. There is no custom server (ADR-001). Authoritative DDL: `supabase/migrations/`.

## Tables
"Write" is what the API allows. Anything not listed is done by the owner in the SQL editor.

| Table | Purpose | Public read | API write |
|---|---|---|---|
| `languages` | registry (code, native/English name, dir, enabled, sort) | yes | none |
| `countries`, `cultures`, `categories`, `topics` | taxonomy (`names` jsonb with at least `en`) | yes | none |
| `content_items` | one row per piece of content (type, category, original language, country, culture, age_min/max, duration, thumbnail, game_kind, status, featured, is_sample, published_at, search_text) | **published only** | staff: insert, update listed columns; admin: delete |
| `content_translations` | `(content_id, language)` → title, description, `body` jsonb, status draft/review/complete | **complete** translations of published items | staff: insert, update |
| `media_assets` | images, audio versions, video, subtitles, lyrics; optional `language` | of published items | staff: insert, delete |
| `content_topics` | item ↔ topic | of published items | none |
| `user_roles` | `editor` or `admin` per auth user | no | none (read: own row; admin: all) |
| `parents` | grown-up account | no | owner: update `language` |
| `children` | child profile (nickname + coarse age band only) | no | owner: insert, delete |

`body` shapes: story `{pages:[{text}]}` · song `{lyrics:[…], melody:{tempo, notes:[[midi,beats]…]}}` · game `{instructions:[…], config:{…}}` · discovery `{facts:[…]}` · memory `{sections:[…]}` · activity `{kind, steps, prompts?}`.

## Privileges (SEC-8, migration `20261127100000_explicit_grants.sql`)
Two independent layers: a **grant** decides whether an API role may attempt an operation; an **RLS policy** decides which rows. The migration removes every privilege of `public`, `anon`, `authenticated` and `service_role` on the 12 tables and 7 application functions, then grants only the following. `apps/web/tests/db/grants.test.ts` asserts this inventory exactly.

### Why each grant exists
| Grant | Role | Needed by | Rows limited by |
|---|---|---|---|
| `USAGE` on schema `public` | anon, authenticated | reaching any object | — |
| `SELECT` on `countries`, `cultures`, `categories`, `topics` | anon, authenticated | browsing filters, item pages, search by category (CAT-3) | public read |
| `SELECT` on `languages` | anon, authenticated | public reference data (policy "languages public read"); read by the staging smoke check, **not queried by the app** | public read |
| `SELECT` on `content_items`, `content_translations`, `media_assets`, `content_topics` | anon, authenticated | catalogue, reader, search (CAT-3, I18N-8); staff lists drafts (CMS-1) | published / complete only unless staff |
| `EXECUTE search_content` | anon, authenticated | search and listing RPC (runs with the caller's rights) | policies above |
| `EXECUTE is_staff` | anon, authenticated | read policies call it; without it no public read works. Returns false for anon | — |
| `SELECT` on `parents` | authenticated | account page; filter for the language update (ACC-4) | `auth.uid() = id` |
| `UPDATE (language)` on `parents` | authenticated | saving the interface language (ACC-4) | own row |
| `SELECT` on `children` | authenticated | listing own profiles; returning the new row | `auth.uid() = parent_id` |
| `INSERT (parent_id, nickname, age_range)` on `children` | authenticated | adding a profile; `id` and `created_at` stay server-set | own `parent_id` |
| `DELETE` on `children` | authenticated | removing a profile | own rows |
| `INSERT (slug, content_type, original_language, age_min, age_max, thumbnail_url, category_id, country_code)` on `content_items` | authenticated | CMS "create draft" (CMS-1). `status` and `featured` cannot be set at creation, so the workflow cannot be skipped | staff |
| `UPDATE (age_min, age_max, thumbnail_url, category_id, country_code, status, featured)` on `content_items` | authenticated | CMS edits, workflow, featured toggle (CMS-2, CMS-3) | staff; transitions checked by trigger |
| `UPDATE (search_text)` on `content_items` | authenticated | the translation trigger rewrites the search index with the editor's rights (I18N-8) | staff |
| `DELETE` on `content_items` | authenticated | documented admin-only deletion (staging checklist §C) | `has_role('admin')` |
| `INSERT (content_id, language, title, description, body, status)` on `content_translations` | authenticated | saving a translation (CMS-3) | staff |
| `UPDATE (content_id, language, title, description, body, status, updated_at)` on `content_translations` | authenticated | the same save when the row exists: an upsert updates every column it sends, including the key; the local repository also sets `updated_at` | staff |
| `INSERT (content_id, kind, language, url, mime, label)`, `DELETE` on `media_assets` | authenticated | adding and removing media (CMS-3) | staff |
| `EXECUTE refresh_search_text` | authenticated | called by the translation trigger with the editor's rights; for non-staff it changes nothing (RLS) | staff update policy |
| `SELECT` on `user_roles` | authenticated | the admin screen checks the caller's role (CMS-1) | own row, or admin |
| `EXECUTE has_role` | authenticated | admin and delete policies | caller only |

**Deliberately not granted:** any access for `service_role` (no server code uses these tables; `delete-account` calls the Auth admin API and rows cascade) · API writes to taxonomy, topics, `content_topics`, `languages` or `user_roles` · `UPDATE` on `children` or `media_assets` · `DELETE` on translations or accounts · `TRUNCATE`, `REFERENCES`, `TRIGGER` anywhere. The policies that would allow staff or admin writes on those tables remain in place but are unreachable until a migration grants the operation.

### `service_role`
It holds no privilege on any application table or function. It bypasses RLS, so grants are its only limit here: with the secret key, reads and writes on these tables are refused (42501). Sign-up and account deletion are unaffected (trigger and cascades do not use it). Storage and Auth privileges are managed by Supabase and not changed. Server code that needs a table must add a narrow grant in a new migration, with justification and a test. Tested: no table, column or function privilege on either default-privilege baseline.

### Grants beyond what the deployed app calls
Checked locally on 2026-11-27 by removing each of the 69 anon/authenticated grants in turn and running 29 operations modelled on the app's queries: 65 are needed by an app operation. The other four:

| Grant | Kept because |
|---|---|
| `anon`: `SELECT languages` | staging smoke check; public reference data |
| `authenticated`: `SELECT languages` | same visibility signed in as signed out; no operation used it |
| `authenticated`: `DELETE content_items` (admin by policy) | documented admin check (staging checklist §C); no button in the app |
| `authenticated`: `UPDATE (updated_at) content_translations` (staff by policy) | only the local development data source writes it |

### CMS-3 limitation (PARTIAL)
Managing categories, countries and cultures (CMS-3), and also topics, languages and role assignment, is **not available through the ordinary client API**. The owner uses the dashboard SQL editor. Future management requires a **dedicated, secure administrative workflow**, specified and approved before any privilege is added (who may act, server-side authorization, audit record, tests, new migration). Granting these writes to the ordinary client API, or weakening RLS, is not an acceptable shortcut.

### Rules for later migrations
1. New tables, sequences and functions get **no** API access from default privileges; grant explicitly, enable RLS, and add the grant to the table above and to `grants.test.ts`.
2. Postgres still lets `PUBLIC` execute a new function. Revoke it in the same migration; the test fails otherwise.
3. A CMS field not listed above needs a column grant.

## Rules enforced in the database (not just the UI)
- Slugs `^[a-z0-9-]+$`, `age_min ≤ age_max`, media URL must start with `http(s)://` or `/`, title 1–200 chars, description ≤ 2000.
- Workflow trigger: `draft→review|archived`, `review→draft|published|archived`, `published→draft|archived`, `archived→draft`. Anything else raises `invalid status transition`.
- Publishing requires a thumbnail and a **complete English translation**; sets `published_at`.
- `search_text` is maintained by trigger from all complete translations (+ slug), lower-cased.
- RLS enabled on every table. Roles: `has_role('editor'|'admin')` / `is_staff()` (security definer, fixed search_path).

## RPC
`search_content(q, p_types[], p_content_lang, p_country, p_age, p_category, p_sort['newest'|'featured'|'shortest'], p_limit ≤100, p_offset, p_age_min, p_age_max)` → published `content_items`. Substring match on `search_text` (any script), `%`/`_` stripped from the query. Content-language filter = a *complete* translation exists in that language (independent of interface language).

## Client contract
`ContentRepository` (`apps/web/src/content/types.ts`): `list`, `get`, `related`, `countries`, `categories`, `contentLanguages`. Implementations: Supabase (`supabaseRepository.ts`), local PGlite (`localRepository.ts`, which applies every migration, so the same grants apply). `AdminRepository` (`admin.ts`) mirrors it for the CMS.

## Making the first admin
After the first staff member signs up (Supabase Auth), in the dashboard SQL editor:
`insert into public.user_roles values ('<auth user uuid>', 'admin');`

## Migrations (6)
| # | File | Content |
|---|---|---|
| 1 | `20261007120000_parent_child.sql` | `parents`, `children`, sign-up trigger, owner-only policies |
| 2 | `20261125100000_wonderiva_catalogue.sql` | catalogue, roles, workflow, search, RLS, initial catalogue grants |
| 3 | `20261125110000_media_storage.sql` | `media` bucket and storage policies |
| 4 | `20261125120000_hardening.sql` | see below |
| 5 | `20261126100000_age_bands.sql` | age bands, `search_content` overlap filter |
| 6 | `20261127100000_explicit_grants.sql` | privileges above; no table, row, policy or RLS change |

None of the six is recorded as applied to a hosted project (staging history empty on 2026-11-27). Published migration files are never edited.

## Hardening migration `20261125120000_hardening.sql`
- `media` bucket no longer accepts `image/svg+xml` (SVG can carry script). Existing SVG objects are not deleted: audit `storage.objects` after applying.
- `user_roles.user_id` now references `auth.users(id) on delete cascade`; orphaned roles are removed during the migration.
- `parents.language` accepts any well-formed language code (`^[a-z]{2,3}(-[A-Za-z]{2,4})?$`), not only `en`; the app offers the nine supported languages. It is deliberately not a foreign key to `languages` (seed data; an empty table would break sign-up).
