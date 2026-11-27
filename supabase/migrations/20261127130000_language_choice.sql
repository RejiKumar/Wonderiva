-- ACC-10 / D5: tell a grown-up's chosen interface language apart from the column default.
--
-- parents.language is `not null default 'en'`, so a stored 'en' cannot show whether it was chosen: the sign-up
-- trigger and the backfill write it too, only 'en' was allowed before 20261125120000, and the table has no
-- edit time. This adds a marker that is set when the language is chosen from now on.
--
-- Forward-only and safe to run again. No existing value is changed and no choice is invented: older rows keep
-- their language with a null marker. No grant or policy changes; authenticated already reads the table and
-- updates only `language`, so no API role can write the marker. Recovery notes: docs/deployment.md
-- "Language choice migration".

alter table public.parents add column if not exists language_selected_at timestamptz;

comment on column public.parents.language_selected_at is
  'When the interface language was last chosen. Null: no choice recorded.';

-- Runs with the caller's rights (no SECURITY DEFINER): it only assigns a column of the row being written,
-- which needs no privilege, reads nothing and calls only now().
create or replace function public.parents_language_selected() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.language_selected_at := now();
  return new;
end $$;

-- A trigger fires without EXECUTE on its function, so no role is given any (SEC-8 rule for new functions).
revoke all on function public.parents_language_selected() from public, anon, authenticated, service_role;

drop trigger if exists parents_language_selected on public.parents;
-- Fires whenever an update names `language`, also with the value it already holds: choosing English again
-- is a choice.
create trigger parents_language_selected
  before update of language on public.parents
  for each row execute function public.parents_language_selected();
