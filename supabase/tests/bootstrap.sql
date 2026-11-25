-- Minimal Supabase stand-in for plain Postgres (ADR-003). Never applied to a real Supabase project.
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
grant usage on schema public, auth to anon, authenticated;
-- Hosted Supabase grants all privileges on new public tables to these roles; RLS is the only gate. Mirror that.
alter default privileges in schema public grant all on tables to anon, authenticated;
