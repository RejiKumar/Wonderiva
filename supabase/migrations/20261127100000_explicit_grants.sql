-- SEC-8: explicit, least-privilege grants for the API roles. Additive migration; earlier files are not edited.
--
-- Why: new Supabase projects do not grant the API roles access to new tables automatically (staging had those
-- default privileges revoked on 2026-11-25), so every access must be granted here. Older projects grant
-- everything, including TRUNCATE, which row-level security does not restrict. This file therefore removes all
-- privileges first and then grants exactly what is needed, giving the same result on both kinds of project.
--
-- Grants decide whether a role may attempt an operation. Row-level security still decides which rows; no policy
-- and no RLS setting is changed here. Full justification per grant: docs/api-and-database.md "Privileges".
-- Safe to run again. Rollback: docs/deployment.md "Grants migration".

-- ───────── 1. future objects: nothing reaches the API without a grant in a migration ─────────
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
-- Not changed: Postgres still lets PUBLIC execute newly created functions (a per-schema revoke cannot remove
-- that, and a global one would affect other schemas). Every migration that adds a function must revoke it, as
-- below; apps/web/tests/db/grants.test.ts fails if one is missed.

-- ───────── 2. start from nothing on every application object ─────────
revoke all on table
  public.parents, public.children, public.user_roles,
  public.languages, public.countries, public.cultures, public.categories, public.topics,
  public.content_items, public.content_translations, public.media_assets, public.content_topics
from public, anon, authenticated, service_role;

revoke all on function
  public.handle_new_user(),
  public.has_role(text),
  public.is_staff(),
  public.content_items_guard(),
  public.refresh_search_text(uuid),
  public.translations_search_trg(),
  public.search_content(text, text[], text, text, int, text, text, int, int, int, int)
from public, anon, authenticated, service_role;

grant usage on schema public to anon, authenticated;

-- ───────── 3. public browsing (CAT-3): read only; RLS limits rows to published content ─────────
grant select on table
  public.languages, public.countries, public.cultures, public.categories, public.topics,
  public.content_items, public.content_translations, public.media_assets, public.content_topics
to anon, authenticated;

-- search_content runs with the caller's rights (I18N-8). is_staff() appears in read policies, so a role needs
-- EXECUTE on it to read at all; for anon it always returns false.
grant execute on function public.search_content(text, text[], text, text, int, text, text, int, int, int, int)
  to anon, authenticated;
grant execute on function public.is_staff() to anon, authenticated;

-- ───────── 4. grown-up account (ACC-4, MOD-PARENT): RLS limits every row to the signed-in parent ─────────
grant select on table public.parents to authenticated;
grant update (language) on table public.parents to authenticated;
-- No INSERT (the sign-up trigger creates the row) and no DELETE (account deletion cascades from auth.users).
grant select, delete on table public.children to authenticated;
grant insert (parent_id, nickname, age_range) on table public.children to authenticated;
-- No UPDATE: child profiles are not editable.

-- ───────── 5. staff content management (CMS-1..4): RLS limits all of these to editors/admins ─────────
grant insert (slug, content_type, original_language, age_min, age_max, thumbnail_url, category_id, country_code)
  on table public.content_items to authenticated;
-- search_text is written by refresh_search_text(), which runs as the editor when a translation changes.
grant update (age_min, age_max, thumbnail_url, category_id, country_code, status, featured, search_text)
  on table public.content_items to authenticated;
grant delete on table public.content_items to authenticated; -- policy: admin only

grant insert (content_id, language, title, description, body, status)
  on table public.content_translations to authenticated;
-- An upsert updates every column it sends, including the key.
grant update (content_id, language, title, description, body, status, updated_at)
  on table public.content_translations to authenticated;

grant insert (content_id, kind, language, url, mime, label) on table public.media_assets to authenticated;
grant delete on table public.media_assets to authenticated;

grant execute on function public.refresh_search_text(uuid) to authenticated;

-- ───────── 6. roles (SEC-1): read only through the API ─────────
-- The admin screen reads the caller's own role. Roles are granted in the SQL editor, never through the API.
grant select on table public.user_roles to authenticated;
grant execute on function public.has_role(text) to authenticated;

-- service_role receives nothing: no server code reads or writes these tables (the delete-account function
-- calls the Auth admin API and the rows cascade).
