-- CMS-5: public-read media bucket, staff-only write. Runs only on Supabase (storage schema present);
-- a no-op on plain Postgres (tests). Requires credentials only when applied to a hosted project.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('media', 'media', true, 52428800,
            array['image/png','image/jpeg','image/webp','image/svg+xml','audio/mpeg','audio/ogg','audio/mp4','video/mp4','video/webm','text/vtt'])
    on conflict (id) do nothing;

    execute 'create policy "media public read" on storage.objects for select using (bucket_id = ''media'')';
    execute 'create policy "media staff insert" on storage.objects for insert to authenticated with check (bucket_id = ''media'' and public.is_staff())';
    execute 'create policy "media staff update" on storage.objects for update to authenticated using (bucket_id = ''media'' and public.is_staff())';
    execute 'create policy "media staff delete" on storage.objects for delete to authenticated using (bucket_id = ''media'' and public.is_staff())';
  end if;
end $$;
