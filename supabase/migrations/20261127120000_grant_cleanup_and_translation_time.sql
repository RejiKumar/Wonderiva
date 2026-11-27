-- SEC-8 / CAT-1: remove three API privileges nothing needs, and let the database keep translation edit times.
-- Forward-only. No row, policy or RLS setting changes. Safe to run again.
-- If 20261127100000_explicit_grants.sql is ever run again, run this file after it: that one grants these back.

-- ───────── 1. translation edit time (CAT-1) ─────────
-- The app never sent updated_at, so it did not move when a translation was edited. The trigger sets it.
-- It runs with the caller's rights (no SECURITY DEFINER): it only assigns a column of the row being written,
-- which needs no privilege, reads nothing and calls only now().
create or replace function public.content_translations_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- A trigger fires without EXECUTE on its function, so no role is given any (SEC-8 rule for new functions).
revoke all on function public.content_translations_touch() from public, anon, authenticated, service_role;

drop trigger if exists content_translations_touch on public.content_translations;
-- Only a real content change moves the time. Saving identical values leaves it, and the owner can still
-- correct a time by hand.
create trigger content_translations_touch
  before update on public.content_translations
  for each row
  when ((old.content_id, old.language, old.title, old.description, old.body, old.status)
        is distinct from (new.content_id, new.language, new.title, new.description, new.body, new.status))
  execute function public.content_translations_touch();

-- ───────── 2. privileges (SEC-8) ─────────
-- Clients can no longer write the time: the insert grant never included it.
revoke update (updated_at) on table public.content_translations from authenticated;

-- No app query, script or requirement reads the language registry as a signed-in user. Anonymous read stays:
-- the staging smoke check uses it.
revoke select on table public.languages from authenticated;

-- No screen deletes content. Deleting cascades to translations and media; staff archive instead (CMS-2), and
-- the owner deletes in the SQL editor. The admin-only delete policy is left in place.
revoke delete on table public.content_items from authenticated;
