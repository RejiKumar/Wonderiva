-- ACC-8: every live account has a `parents` row, including accounts older than the schema.
--
-- Cause: 20261007120000 creates that row from an AFTER INSERT trigger on auth.users and does not fill in
-- accounts that already existed. Such an account cannot add a child profile (children.parent_id foreign key),
-- and saving its language changes no row. No privilege or policy is involved.
--
-- Forward-only and data only: inserts the missing rows with the same defaults the trigger uses. No table,
-- policy, RLS setting, privilege or function changes; API roles still cannot insert into parents. It runs as
-- the owner of the migration, which row-level security does not restrict. Safe to run again.
-- Recovery notes: docs/deployment.md "Account backfill migration".
insert into public.parents (id)
select u.id
  from auth.users u
 where not exists (select 1 from public.parents p where p.id = u.id)
   -- A soft-deleted account gets nothing. Read through jsonb because plain-Postgres stand-ins lack the column.
   and to_jsonb(u) ->> 'deleted_at' is null
on conflict (id) do nothing;
