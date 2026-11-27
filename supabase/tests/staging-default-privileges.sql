-- Reproduces, for local tests only, the statement logged on the staging project on 2026-11-25 11:40:25 UTC
-- (source "api"). Never applied to a real Supabase project by this repository.
alter default privileges for role postgres in schema public revoke select, insert, update, delete on tables from anon;
alter default privileges for role postgres in schema public revoke execute on functions from anon;
alter default privileges for role postgres in schema public revoke usage, select, update on sequences from anon;
alter default privileges for role postgres in schema public revoke select, insert, update, delete on tables from authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from authenticated;
alter default privileges for role postgres in schema public revoke usage, select, update on sequences from authenticated;
alter default privileges for role postgres in schema public revoke select, insert, update, delete on tables from service_role;
alter default privileges for role postgres in schema public revoke execute on functions from service_role;
alter default privileges for role postgres in schema public revoke usage, select, update on sequences from service_role;
alter default privileges for role postgres in schema public revoke execute on functions from public;
