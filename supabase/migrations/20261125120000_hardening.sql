-- Hardening (follow-up to review of 20261007120000, 20261125100000, 20261125110000). Additive; never edits applied migrations.

-- (1) Public media bucket must not accept SVG: SVG can carry script and would be served from the project origin.
--     Already-uploaded SVG objects (if any) are NOT removed here; audit `storage.objects` after applying.
--     Runs only where the storage schema exists (hosted Supabase); no-op on plain Postgres.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    update storage.buckets
       set allowed_mime_types = array_remove(allowed_mime_types, 'image/svg+xml')
     where id = 'media';
  end if;
end $$;

-- (2) Staff roles must not outlive their auth user. Remove existing orphans, then enforce with a cascading FK.
delete from public.user_roles r
 where not exists (select 1 from auth.users u where u.id = r.user_id);
alter table public.user_roles
  add constraint user_roles_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete cascade;

-- (4) parents.language was limited to 'en'. Allow any well-formed language code (same shape as public.languages.code);
--     the app restricts the choice to supported languages. Not a FK to public.languages: that table is seed data and
--     an empty table would then break sign-up (the handle_new_user trigger inserts the default 'en').
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.parents'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%language%'
  loop
    execute format('alter table public.parents drop constraint %I', c);
  end loop;
end $$;
alter table public.parents
  add constraint parents_language_check
  check (language ~ '^[a-z]{2,3}(-[A-Za-z]{2,4})?$');
