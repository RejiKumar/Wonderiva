-- WONDER production reference data (OPS-1). Guide and approval list: docs/reference-data.md.
--
-- This is NOT the development seed. supabase/seed.sql holds sample content and must never be loaded into
-- production; this file holds only the rows staff need before they can create and publish their own content:
--   9 interface and content languages (content_items.original_language and translations refer to them),
--   17 categories (the slugs the interface translates; the home page asks for 'festivals'),
--   12 countries (the home page, the explore pages and the country filter list them).
-- It creates no user, role, content, culture or topic, changes no grant or policy, and holds no secret.
--
-- Run after all migrations, as the database owner (SQL editor: the whole file at once; or
-- psql -X --set ON_ERROR_STOP=1 --file supabase/reference/production-reference-data.sql). Not part of
-- `db push`. Safe to run again: it only inserts rows that are missing and never updates or deletes, so later
-- edits to names, order and positions are kept. All the work is ONE statement (the DO block below): it
-- commits completely or not at all, however the tool runs the file, and changes nothing if a required row
-- cannot be there or an existing one contradicts what the app needs (a language's writing direction, a
-- category's content type, a missing English name).

-- The file is UTF-8 and holds native language names. Without this line psql on Windows may read it in the
-- console's code page.
set client_encoding = 'UTF8';

do $reference$
declare
  problems text;
begin
  if to_regclass('public.categories') is null
     or to_regprocedure('public.parents_language_selected()') is null then
    raise exception 'reference data refused: apply all files of supabase/migrations first';
  end if;

  create temporary table wonder_ref_languages
    (code text primary key, name_native text not null, name_en text not null, dir text not null, sort int not null)
    on commit drop;
  insert into wonder_ref_languages values
    ('en', 'English', 'English', 'ltr', 1),
    ('ta', 'தமிழ்', 'Tamil', 'ltr', 2),
    ('ml', 'മലയാളം', 'Malayalam', 'ltr', 3),
    ('hi', 'हिन्दी', 'Hindi', 'ltr', 4),
    ('ar', 'العربية', 'Arabic', 'rtl', 5),
    ('es', 'Español', 'Spanish', 'ltr', 6),
    ('fr', 'Français', 'French', 'ltr', 7),
    ('ja', '日本語', 'Japanese', 'ltr', 8),
    ('zh', '中文', 'Chinese', 'ltr', 9);

  -- Stop if the names did not arrive as written: their length and first character (as a number) are
  -- stated here in plain ASCII. Change both lines together.
  if exists (
    select 1 from wonder_ref_languages r
      join (values ('en', 7, 69), ('ta', 5, 2980), ('ml', 6, 3374), ('hi', 6, 2361), ('ar', 7, 1575),
                   ('es', 7, 69), ('fr', 8, 70), ('ja', 3, 26085), ('zh', 2, 20013))
           as written (code, length, first) on written.code = r.code
     where char_length(r.name_native) <> written.length or ascii(r.name_native) <> written.first
  ) then
    raise exception 'reference data refused: the file was read with the wrong encoding (it is UTF-8)';
  end if;

  create temporary table wonder_ref_countries
    (code text primary key, name_en text not null, region text not null, lat numeric(8,5), lng numeric(8,5))
    on commit drop;
  insert into wonder_ref_countries values
    ('IN', 'India', 'asia', 20.6, 78.9),
    ('JP', 'Japan', 'asia', 36.2, 138.3),
    ('CN', 'China', 'asia', 35.9, 104.2),
    ('EG', 'Egypt', 'africa', 26.8, 30.8),
    ('KE', 'Kenya', 'africa', 0.0, 37.9),
    ('ES', 'Spain', 'europe', 40.5, -3.7),
    ('FR', 'France', 'europe', 46.2, 2.2),
    ('MX', 'Mexico', 'americas', 23.6, -102.5),
    ('BR', 'Brazil', 'americas', -14.2, -51.9),
    ('PE', 'Peru', 'americas', -9.2, -75.0),
    ('AU', 'Australia', 'oceania', -25.3, 133.8),
    ('IS', 'Iceland', 'europe', 64.9, -19.0);

  create temporary table wonder_ref_categories
    (slug text primary key, content_type text not null, name_en text not null, sort int not null)
    on commit drop;
  insert into wonder_ref_categories values
    ('fairy-tales', 'story', 'Fairy tales', 0),
    ('animal-tales', 'story', 'Animal tales', 10),
    ('bedtime-stories', 'story', 'Bedtime stories', 20),
    ('lullabies', 'song', 'Lullabies', 30),
    ('rhymes', 'song', 'Rhymes & action songs', 40),
    ('folk-songs', 'song', 'Folk songs', 50),
    ('puzzle-games', 'game', 'Puzzles', 60),
    ('memory-games', 'game', 'Memory & focus', 70),
    ('countries', 'discovery', 'Countries', 80),
    ('nature', 'discovery', 'Nature & animals', 90),
    ('space-science', 'discovery', 'Space & science', 100),
    ('festivals', 'discovery', 'Festivals & traditions', 110),
    ('drawing', 'activity', 'Draw & colour', 120),
    ('crafts', 'activity', 'Crafts & challenges', 130),
    ('traditional-games', 'memory', 'Traditional games', 140),
    ('toys-and-school', 'memory', 'Toys & school days', 150),
    ('grandparents', 'memory', 'Grandparents'' stories', 160);

  insert into public.languages (code, name_native, name_en, dir, sort)
  select code, name_native, name_en, dir, sort from wonder_ref_languages
  on conflict (code) do nothing;

  insert into public.countries (code, names, region, lat, lng)
  select code, jsonb_build_object('en', name_en), region, lat, lng from wonder_ref_countries
  on conflict (code) do nothing;

  insert into public.categories (slug, content_type, names, sort)
  select slug, content_type, jsonb_build_object('en', name_en), sort from wonder_ref_categories
  on conflict (slug) do nothing;

  select string_agg(problem, '; ' order by problem) into problems from (
    select format('language %s is missing', r.code) as problem
      from wonder_ref_languages r left join public.languages l on l.code = r.code where l.code is null
    union all
    select format('language %s has direction %s, the app needs %s', r.code, l.dir, r.dir)
      from wonder_ref_languages r join public.languages l on l.code = r.code where l.dir <> r.dir
    union all
    select format('country %s is missing', r.code)
      from wonder_ref_countries r left join public.countries c on c.code = r.code where c.code is null
    union all
    select format('country %s has no English name', r.code)
      from wonder_ref_countries r join public.countries c on c.code = r.code
     where jsonb_typeof(c.names -> 'en') is distinct from 'string' or c.names ->> 'en' !~ '\S'
    union all
    select format('category %s is missing', r.slug)
      from wonder_ref_categories r left join public.categories c on c.slug = r.slug where c.slug is null
    union all
    select format('category %s is for %s content, the app needs %s', r.slug, c.content_type, r.content_type)
      from wonder_ref_categories r join public.categories c on c.slug = r.slug
     where c.content_type <> r.content_type
    union all
    select format('category %s has no English name', r.slug)
      from wonder_ref_categories r join public.categories c on c.slug = r.slug
     where jsonb_typeof(c.names -> 'en') is distinct from 'string' or c.names ->> 'en' !~ '\S'
  ) found;
  if problems is not null then
    raise exception 'reference data refused, nothing was changed: %', problems;
  end if;
  if exists (select 1 from public.content_items where is_sample) then
    raise notice 'sample content is present (is_sample). It must not be in production.';
  end if;
end
$reference$;
