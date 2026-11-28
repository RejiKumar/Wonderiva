# Architecture

- **Client**: React 19 SPA/PWA (Vite). Routes `/:ui/*`. UI language + preferences in a context persisted to localStorage; data via a `ContentRepository` interface.
- **Data access**: Supabase implementation (PostgREST + RPC `search_content`). Component tests use an in-memory fake; integration tests hit real Postgres. No mock API ships in production code.
- **Backend**: Supabase Postgres with RLS, Auth, Storage. Logic in SQL (constraints, triggers, RPC); no custom server (ADR-001).
- **Admin**: same SPA, lazy chunk `/admin`, guarded by role from `user_roles`.
- **Child state** (reading progress, game completion, playlists, drawings): localStorage/IndexedDB only; no server PII.
- **i18n**: UI strings in `src/i18n/locales/<lng>/*.json`; content translations in DB (`content_translations`). One controller (`src/i18n/controller.ts`) owns the interface language: screens only request a language, the latest request wins, and text, `<html lang/dir>` and font change together (I18N-9). Bundles are lazy chunks, precached by the service worker; after a failed import the same bundle is fetched as a file, because some engines remember a failed import until reload. `src/i18n/accountLanguage.tsx` reads the signed-in grown-up's saved language once, decides what the grown-up screens and `/` use, saves new choices after they are shown, and keeps a code-only device copy (ACC-10). A fallback is put back with the controller's `restore`, which is not a new request: it never cancels a newer download or removes its failure. The provider holds the saved language, the kept screen language, the unshown choice and the outstanding save as separate facts (`05-implementation/milestone-language-reliability.md` §13.2).
- **Search**: trigram + ILIKE over aggregated `search_text` (ADR-002).

## ADRs
- **ADR-001** Supabase-only backend (RLS + RPC). Alt: custom Node API, rejected (more ops, no benefit).
- **ADR-002** Search uses `pg_trgm`/ILIKE over `search_text`, not tsvector, because Tamil/Malayalam/CJK tokenise poorly. Alt: external search, rejected (cost).
- **ADR-003** DB integration tests run in Dockerised Postgres with a minimal `auth` stub (`auth.uid()`, roles `anon`/`authenticated`) since Supabase CLI is not installed. Migrations are plain SQL, Supabase-compatible.
- **ADR-004** UI language is a URL prefix; content language is a filter parameter (`?cl=`).
- **ADR-005** SPA with client-side SEO; prerender/SSR is a post-launch follow-up (major change, needs approval).
- **ADR-006** (proposed, not approved) prerendering options for SEO: `adr-006-prerendering.md`.
- **ADR-007** Explicit least-privilege grants in migrations (2026-11-27). Access needs both a grant (operation, columns) and an RLS policy (rows). Grants never depend on a project's default privileges, which differ between older and newer Supabase projects; migration `20261127100000` revokes everything first and stops new objects being granted automatically. Alt: restore the default grants on the project, rejected (includes `TRUNCATE`, which RLS does not restrict; hosted-only state not in the repository).

## Data model (authoritative DDL in `supabase/migrations`, 9 files)
`languages` · `countries` · `cultures` · `categories` · `topics` · `content_items` · `content_translations(content_id, language)` · `media_assets` · `content_topics` · `user_roles` · legacy `parents`, `children`.
Content types: story, song, video, game, discovery, activity, memory.
Privileges per role: `docs/api-and-database.md` "Privileges".
Grown-up accounts: one `parents` row per `auth.users` row, made by trigger for new accounts and by backfill migration for older ones (ACC-8).
Record times that clients must not set (translation edit time, language choice) are maintained by database triggers running with the caller's rights.
