# API and database reference

The backend is Supabase Postgres. The "API" is PostgREST (auto-generated from tables, constrained by RLS) plus one RPC. There is no custom server (ADR-001). Authoritative DDL: `supabase/migrations/`.

## Tables
| Table | Purpose | Public read | Write |
|---|---|---|---|
| `languages` | registry (code, native/English name, dir, enabled, sort) | yes | staff |
| `countries`, `cultures`, `categories`, `topics` | taxonomy (`names` jsonb with at least `en`) | yes | staff |
| `content_items` | one row per piece of content (type, category, original language, country, culture, age_min/max, duration, thumbnail, game_kind, status, featured, is_sample, published_at, search_text) | **published only** | staff (delete: admin) |
| `content_translations` | `(content_id, language)` → title, description, `body` jsonb, status draft/review/complete | **complete** translations of published items | staff |
| `media_assets` | images, audio versions, video, subtitles, lyrics; optional `language` | of published items | staff |
| `content_topics` | item ↔ topic | of published items | staff |
| `user_roles` | `editor` or `admin` per auth user | own row | admin |
| `parents`, `children` | legacy grown-up account (nickname + coarse age band only) | owner only | owner |

`body` shapes: story `{pages:[{text}]}` · song `{lyrics:[…], melody:{tempo, notes:[[midi,beats]…]}}` · game `{instructions:[…], config:{…}}` · discovery `{facts:[…]}` · memory `{sections:[…]}` · activity `{kind, steps, prompts?}`.

## Rules enforced in the database (not just the UI)
- Slugs `^[a-z0-9-]+$`, `age_min ≤ age_max`, media URL must start with `http(s)://` or `/`, title 1–200 chars, description ≤ 2000.
- Workflow trigger: `draft→review|archived`, `review→draft|published|archived`, `published→draft|archived`, `archived→draft`. Anything else raises `invalid status transition`.
- Publishing requires a thumbnail and a **complete English translation**; sets `published_at`.
- `search_text` is maintained by trigger from all complete translations (+ slug), lower-cased.
- RLS enabled on every table. Roles: `has_role('editor'|'admin')` / `is_staff()` (security definer, fixed search_path).

## RPC
`search_content(q, p_types[], p_content_lang, p_country, p_age, p_category, p_sort['newest'|'featured'|'shortest'], p_limit ≤100, p_offset)` → published `content_items`. Substring match on `search_text` (any script), `%`/`_` stripped from the query. Content-language filter = a *complete* translation exists in that language (independent of interface language).

## Client contract
`ContentRepository` (`apps/web/src/content/types.ts`): `list`, `get`, `related`, `countries`, `categories`, `contentLanguages`. Implementations: Supabase (`supabaseRepository.ts`), local PGlite (`localRepository.ts`). `AdminRepository` (`admin.ts`) mirrors it for the CMS.

## Making the first admin
After the first staff member signs up (Supabase Auth), in the SQL editor with the service role:
`insert into public.user_roles values ('<auth user uuid>', 'admin');`

## Hardening migration `20261125120000_hardening.sql`
- `media` bucket no longer accepts `image/svg+xml` (SVG can carry script). Existing SVG objects are not deleted: audit `storage.objects` after applying.
- `user_roles.user_id` now references `auth.users(id) on delete cascade`; orphaned roles are removed during the migration.
- `parents.language` accepts any well-formed language code (`^[a-z]{2,3}(-[A-Za-z]{2,4})?$`), not only `en`; the app offers the nine supported languages. It is deliberately not a foreign key to `languages` (seed data; an empty table would break sign-up).
