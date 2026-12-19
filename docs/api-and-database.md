# API and database reference

The backend is Supabase Postgres. The "API" is PostgREST (auto-generated from tables, constrained by **grants and RLS**) plus one RPC. There is no custom server (ADR-001). Authoritative DDL: `supabase/migrations/`.

## Tables
"Write" is what the API allows. Anything not listed is done by the owner in the SQL editor.

| Table | Purpose | Public read | API write |
|---|---|---|---|
| `languages` | registry (code, native/English name, dir, enabled, sort) | anonymous only | none |
| `countries`, `cultures`, `categories`, `topics` | taxonomy (`names` jsonb with at least `en`) | yes | none |
| `content_items` | one row per piece of content (type, category, original language, country, culture, age_min/max, duration, thumbnail, game_kind, status, featured, is_sample, published_at, search_text) | **published only** | staff: insert, update listed columns; no delete |
| `content_translations` | `(content_id, language)` → title, description, `body` jsonb, status draft/review/complete | **complete** translations of published items | staff: insert, update |
| `media_assets` | images, audio versions, video, subtitles, lyrics; optional `language` | of published items | staff: insert, delete |
| `content_topics` | item ↔ topic | of published items | none |
| `user_roles` | `editor` or `admin` per auth user | no | none (read: own row; admin: all) |
| `parents` | grown-up account (`language`; `language_selected_at`, set by the database when the language is chosen) | no | owner: update `language` |
| `children` | child profile (nickname + coarse age band only) | no | owner: insert, delete |

`body` shapes: story `{pages:[{text}]}` · song `{lyrics:[…], melody:{tempo, notes:[[midi,beats]…]}}` · game `{instructions:[…], config:{…}}` · discovery `{facts:[…]}` · memory `{sections:[…]}` · activity `{kind, steps, prompts?}`.

## Privileges (SEC-8, migrations `20261127100000` and `20261127120000`)
Two independent layers: a **grant** decides whether an API role may attempt an operation; an **RLS policy** decides which rows. The first removes every privilege of `public`, `anon`, `authenticated` and `service_role` on the 12 tables and the 7 application functions that existed then, then grants; `20261127120000_grant_cleanup_and_translation_time.sql` then removes three that nothing needs. The result is the following. `apps/web/tests/db/grants.test.ts` asserts this inventory exactly. Migration `20261127130000` adds a column and one trigger function with no `EXECUTE` for any API role: no grant is added.

### Why each grant exists
| Grant | Role | Needed by | Rows limited by |
|---|---|---|---|
| `USAGE` on schema `public` | anon, authenticated | reaching any object | — |
| `SELECT` on `countries`, `cultures`, `categories`, `topics` | anon, authenticated | browsing filters, item pages, search by category (CAT-3) | public read |
| `SELECT` on `languages` | **anon only** | public reference data (policy "languages public read"); read by the staging smoke check. The app does not query it | public read |
| `SELECT` on `content_items`, `content_translations`, `media_assets`, `content_topics` | anon, authenticated | catalogue, reader, search (CAT-3, I18N-8); staff lists drafts (CMS-1) | published / complete only unless staff |
| `EXECUTE search_content` | anon, authenticated | search and listing RPC (runs with the caller's rights) | policies above |
| `EXECUTE is_staff` | anon, authenticated | read policies call it; without it no public read works. Returns false for anon | — |
| `SELECT` on `parents` | authenticated | account page; reading the saved language and its marker (ACC-10); filter for the language update (ACC-4) | `auth.uid() = id` |
| `UPDATE (language)` on `parents` | authenticated | saving the interface language (ACC-4) | own row |
| `SELECT` on `children` | authenticated | listing own profiles; returning the new row | `auth.uid() = parent_id` |
| `INSERT (parent_id, nickname, age_range)` on `children` | authenticated | adding a profile; `id` and `created_at` stay server-set | own `parent_id` |
| `DELETE` on `children` | authenticated | removing a profile | own rows |
| `INSERT (slug, content_type, original_language, age_min, age_max, thumbnail_url, category_id, country_code)` on `content_items` | authenticated | CMS "create draft" (CMS-1). `status` and `featured` cannot be set at creation, so the workflow cannot be skipped | staff |
| `UPDATE (age_min, age_max, thumbnail_url, category_id, country_code, status, featured)` on `content_items` | authenticated | CMS edits, workflow, featured toggle (CMS-2, CMS-3) | staff; transitions checked by trigger |
| `UPDATE (search_text)` on `content_items` | authenticated | the translation trigger rewrites the search index with the editor's rights (I18N-8) | staff |
| `INSERT (content_id, language, title, description, body, status)` on `content_translations` | authenticated | saving a translation (CMS-3) | staff |
| `UPDATE (content_id, language, title, description, body, status)` on `content_translations` | authenticated | the same save when the row exists: an upsert updates every column it sends, including the key | staff |
| `INSERT (content_id, kind, language, url, mime, label)`, `DELETE` on `media_assets` | authenticated | adding and removing media (CMS-3) | staff |
| `EXECUTE refresh_search_text` | authenticated | called by the translation trigger with the editor's rights; for non-staff it changes nothing (RLS) | staff update policy |
| `SELECT` on `user_roles` | authenticated | the admin screen checks the caller's role (CMS-1) | own row, or admin |
| `EXECUTE has_role` | authenticated | role read policy (and the admin-only delete policy, which no grant currently reaches) | caller only |

**Deliberately not granted:** any access for `service_role` (no server code uses these tables; `delete-account` calls the Auth admin API and rows cascade) · API writes to taxonomy, topics, `content_topics`, `languages` or `user_roles` · `UPDATE` on `children` or `media_assets` · `DELETE` on content items, translations or accounts · `UPDATE (updated_at)` on translations · `UPDATE (language_selected_at)` on `parents` · signed-in `SELECT` on `languages` · `TRUNCATE`, `REFERENCES`, `TRIGGER` anywhere. The policies that would allow staff or admin writes on those tables remain in place but are unreachable until a migration grants the operation.

### `service_role`
It holds no privilege on any application table or function. It bypasses RLS, so grants are its only limit here: with the secret key, reads and writes on these tables are refused (42501). Sign-up and account deletion are unaffected (trigger and cascades do not use it). Storage and Auth privileges are managed by Supabase and not changed. Server code that needs a table must add a narrow grant in a new migration, with justification and a test. Tested: no table, column or function privilege on either default-privilege baseline.

### Grant review outcome (2026-11-27, approved)
Of the 69 grants held after `20261127100000`, four were not needed by the deployed app. Migration `20261127120000` leaves 66.

| Grant | Outcome |
|---|---|
| `anon`: `SELECT languages` | **Kept** for the staging smoke check |
| `authenticated`: `SELECT languages` | **Removed**: no app query, script or requirement |
| `authenticated`: `DELETE content_items` | **Removed**: no screen or query. Staff archive (CMS-2); the owner deletes in the SQL editor. Deletion cascades to translations and media and cannot be undone |
| `authenticated`: `UPDATE (updated_at) content_translations` | **Removed**: the database now sets the time (below) |

The policies "items admin delete" and "languages staff write" are unchanged; without a grant they cannot be reached through the API.

### CMS-3 limitation (PARTIAL)
Managing categories, countries and cultures (CMS-3), and also topics, languages and role assignment, is **not available through the ordinary client API**. The owner uses the dashboard SQL editor. Future management requires a **dedicated, secure administrative workflow**, specified and approved before any privilege is added (who may act, server-side authorization, audit record, tests, new migration). Granting these writes to the ordinary client API, or weakening RLS, is not an acceptable shortcut.

### Rules for later migrations
1. New tables, sequences and functions get **no** API access from default privileges; grant explicitly, enable RLS, and add the grant to the table above and to `grants.test.ts`.
2. Postgres still lets `PUBLIC` execute a new function. Revoke it in the same migration; the test fails otherwise.
3. A CMS field not listed above needs a column grant.
4. If `20261127100000` is ever run again, run `20261127120000` after it: the first grants back what the second removes.

## Rules enforced in the database (not just the UI)
- Slugs `^[a-z0-9-]+$`, `age_min ≤ age_max`, media URL must start with `http(s)://` or `/`, title 1–200 chars, description ≤ 2000.
- Workflow trigger: `draft→review|archived`, `review→draft|published|archived`, `published→draft|archived`, `archived→draft`. Anything else raises `invalid status transition`.
- Publishing requires a thumbnail and a **complete English translation**; sets `published_at`.
- `search_text` is maintained by trigger from all complete translations (+ slug), lower-cased.
- `content_translations.updated_at` is set by the database (CAT-1): the default on insert, and trigger `content_translations_touch` when the title, description, body, status or key changes. Saving identical values leaves it. API roles cannot write it. The function runs with the caller's rights (no `SECURITY DEFINER`), because assigning a column of the row being written needs no privilege.
- `parents.language_selected_at` is set by the database (ACC-10): trigger `parents_language_selected` whenever an update names `language`, also with the same value. API roles cannot write it; the function runs with the caller's rights.
- RLS enabled on every table. Roles: `has_role('editor'|'admin')` / `is_staff()` (security definer, fixed search_path).

## RPC
`search_content(q, p_types[], p_content_lang, p_country, p_age, p_category, p_sort['newest'|'featured'|'shortest'], p_limit ≤100, p_offset, p_age_min, p_age_max)` → published `content_items`. Substring match on `search_text` (any script), `%`/`_` stripped from the query. Content-language filter = a *complete* translation exists in that language (independent of interface language).

## Client contract
`ContentRepository` (`apps/web/src/content/types.ts`): `list`, `get`, `related`, `countries`, `categories`, `contentLanguages`. Implementations: Supabase (`supabaseRepository.ts`), local PGlite (`localRepository.ts`, which applies every migration, so the same grants apply). `AdminRepository` (`admin.ts`) mirrors it for the CMS.

## Making the first admin
After the first staff member signs up (Supabase Auth), in the dashboard SQL editor:
`insert into public.user_roles values ('<auth user uuid>', 'admin');`

## Migrations (9)
| # | File | Content |
|---|---|---|
| 1 | `20261007120000_parent_child.sql` | `parents`, `children`, sign-up trigger, owner-only policies |
| 2 | `20261125100000_wonderiva_catalogue.sql` | catalogue, roles, workflow, search, RLS, initial catalogue grants |
| 3 | `20261125110000_media_storage.sql` | `media` bucket and storage policies |
| 4 | `20261125120000_hardening.sql` | see below |
| 5 | `20261126100000_age_bands.sql` | age bands, `search_content` overlap filter |
| 6 | `20261127100000_explicit_grants.sql` | privileges above; no table, row, policy or RLS change |
| 7 | `20261127110000_backfill_parents.sql` | adds the missing `parents` row for existing accounts (data only) |
| 8 | `20261127120000_grant_cleanup_and_translation_time.sql` | translation edit-time trigger; removes three privileges. No row, policy or RLS change |
| 9 | `20261127130000_language_choice.sql` | `parents.language_selected_at` and its trigger. No existing value, grant or policy changes |
| 10 | `20261219100000_subscriptions.sql` | `content_items.access` (`free` default, or `premium`; staff may set it) and `subscriptions` (a grown-up reads only their own row; no API role writes it; only the service role, used by the payment provider's server side once chosen, may insert and update). No existing value, grant or policy changes |

None of the ten is recorded as applied to a hosted project (staging history empty at the last check, 2026-11-27). Published migration files are never edited.

## Account rows (ACC-8)
A `parents` row is created by the `on_auth_user_created` trigger (migration 1) when an account is inserted. The trigger does not run for accounts that already exist, so migration 1 alone leaves them without a row: adding a child profile then fails on `children_parent_id_fkey`, and saving the language updates nothing. It is a missing row, not a privilege or policy refusal (the table owner is refused too). Migration 7 inserts the missing rows with the trigger's defaults (`language = 'en'`, `created_at` = time of the migration, not of sign-up), skips soft-deleted accounts, and is safe to run again.

## Language choice (ACC-10)
`parents.language` is `not null default 'en'`, so a stored `en` cannot show whether it was chosen: the sign-up trigger and migration 7 write it, only `en` was allowed before migration 4, and the table has no edit time. Migration 9 records choices from then on and rewrites nothing.

| `language` | `language_selected_at` | Meaning to the app |
|---|---|---|
| any supported | set | the grown-up's choice, including English |
| not `en` | null | chosen before migration 9 (the default is `en`, so someone wrote it): applied |
| `en` | null | unknown: kept, not applied; the browser language is used |
| unsupported code | any | ignored |

Limit: whoever chose English before migration 9 must choose it once more to have it restored. An owner's SQL edit of `language` also records a choice.

**Saving the choice** (uncommitted work after `47a4e77`; approved 2026-12-08, PD-4 and PD-5. The application must not be released before migration 9 is applied and verified on the target project). The app reads `id, language_selected_at` of the signed-in parent, then updates `language` only where `language_selected_at` still has that value (`is null` when none is recorded). The trigger records a new value with every such write, so an older request that arrives late matches no row. It retries, up to five writes, only when an earlier save from the same page was still unanswered. Saving therefore needs migration 9 as well as reading. No grant, policy or migration changed. Tested against the migrations in PGlite (`tests/db/saveOrder.test.ts`); not verified through PostgREST or a hosted project.

## Hardening migration `20261125120000_hardening.sql`
- `media` bucket no longer accepts `image/svg+xml` (SVG can carry script). Existing SVG objects are not deleted: audit `storage.objects` after applying.
- `user_roles.user_id` now references `auth.users(id) on delete cascade`; orphaned roles are removed during the migration.
- `parents.language` accepts any well-formed language code (`^[a-z]{2,3}(-[A-Za-z]{2,4})?$`), not only `en`; the app offers the nine supported languages. It is deliberately not a foreign key to `languages` (seed data; an empty table would break sign-up).
