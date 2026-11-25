-- WONDERIVA catalogue, CMS roles, RLS, search (specs: CAT-1..4, CMS-2, SEC-1, I18N-6, I18N-8)

create extension if not exists pg_trgm;

-- ───────── reference data ─────────
create table public.languages (
  code        text primary key check (code ~ '^[a-z]{2,3}(-[A-Za-z]{2,4})?$'),
  name_native text not null,
  name_en     text not null,
  dir         text not null default 'ltr' check (dir in ('ltr','rtl')),
  enabled     boolean not null default true,
  sort        int not null default 100
);

create table public.countries (
  code   text primary key check (code ~ '^[A-Z]{2}$'),
  names  jsonb not null check (jsonb_typeof(names) = 'object' and names ? 'en'),
  region text not null check (region in ('africa','americas','asia','europe','oceania','antarctica')),
  lat    numeric(8,5), lng numeric(8,5)
);

create table public.cultures (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]+$'),
  names        jsonb not null check (jsonb_typeof(names) = 'object' and names ? 'en'),
  country_code text references public.countries(code)
);

create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]+$'),
  content_type text not null check (content_type in ('story','song','video','game','discovery','activity','memory')),
  names        jsonb not null check (jsonb_typeof(names) = 'object' and names ? 'en'),
  sort         int not null default 100
);

create table public.topics (
  id    uuid primary key default gen_random_uuid(),
  slug  text not null unique check (slug ~ '^[a-z0-9-]+$'),
  names jsonb not null check (jsonb_typeof(names) = 'object' and names ? 'en')
);

-- ───────── content ─────────
create table public.content_items (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9-]+$'),
  content_type      text not null check (content_type in ('story','song','video','game','discovery','activity','memory')),
  category_id       uuid references public.categories(id),
  original_language text not null references public.languages(code),
  country_code      text references public.countries(code),
  culture_id        uuid references public.cultures(id),
  age_min           smallint not null default 3 check (age_min between 0 and 18),
  age_max           smallint not null default 10 check (age_max between 0 and 18),
  duration_sec      int check (duration_sec is null or duration_sec >= 0),
  thumbnail_url     text,
  game_kind         text check (game_kind is null or game_kind in ('memory','sequence','counting')),
  status            text not null default 'draft' check (status in ('draft','review','published','archived')),
  featured          boolean not null default false,
  is_sample         boolean not null default false,
  search_text       text not null default '',
  published_at      timestamptz,
  created_by        uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (age_min <= age_max),
  check (status <> 'published' or published_at is not null)
);
create index content_items_list_idx on public.content_items (content_type, status, published_at desc);
create index content_items_country_idx on public.content_items (country_code) where status = 'published';
create index content_items_featured_idx on public.content_items (featured) where status = 'published';
create index content_items_search_trgm on public.content_items using gin (search_text gin_trgm_ops);

create table public.content_translations (
  content_id  uuid not null references public.content_items(id) on delete cascade,
  language    text not null references public.languages(code),
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  body        jsonb,            -- story pages [{text, image}] or lyrics lines, per type
  status      text not null default 'draft' check (status in ('draft','review','complete')),
  updated_at  timestamptz not null default now(),
  primary key (content_id, language)
);
create index content_translations_lang_idx on public.content_translations (language, status);

create table public.media_assets (
  id           uuid primary key default gen_random_uuid(),
  content_id   uuid not null references public.content_items(id) on delete cascade,
  kind         text not null check (kind in ('image','audio','video','subtitle','lyrics')),
  language     text references public.languages(code),  -- audio / subtitle language
  url          text not null check (url ~ '^(https?://|/)'),
  mime         text,
  duration_sec int check (duration_sec is null or duration_sec >= 0),
  label        text,
  sort         int not null default 0,
  created_at   timestamptz not null default now()
);
create index media_assets_content_idx on public.media_assets (content_id, kind);

create table public.content_topics (
  content_id uuid not null references public.content_items(id) on delete cascade,
  topic_id   uuid not null references public.topics(id) on delete cascade,
  primary key (content_id, topic_id)
);
create index content_topics_topic_idx on public.content_topics (topic_id);

create table public.user_roles (
  user_id uuid not null,
  role    text not null check (role in ('editor','admin')),
  primary key (user_id, role)
);

-- ───────── role helpers ─────────
create or replace function public.has_role(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid()
                 and (role = r or (r = 'editor' and role = 'admin')));
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('editor');
$$;

-- ───────── workflow + validation + search_text triggers ─────────
create or replace function public.content_items_guard() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if not (
      (old.status = 'draft'     and new.status in ('review','archived')) or
      (old.status = 'review'    and new.status in ('draft','published','archived')) or
      (old.status = 'published' and new.status in ('archived','draft')) or
      (old.status = 'archived'  and new.status = 'draft')
    ) then
      raise exception 'invalid status transition % -> %', old.status, new.status using errcode = '23514';
    end if;
  end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    if new.thumbnail_url is null or btrim(new.thumbnail_url) = '' then
      raise exception 'cannot publish without thumbnail' using errcode = '23514';
    end if;
    if not exists (select 1 from public.content_translations
                   where content_id = new.id and language = 'en' and status = 'complete') then
      raise exception 'cannot publish without complete English translation' using errcode = '23514';
    end if;
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;
-- INSERT as published is only reachable by bypassing the workflow; the guard checks translations which cannot exist yet.
create trigger content_items_guard_trg before insert or update on public.content_items
  for each row execute function public.content_items_guard();

create or replace function public.refresh_search_text(cid uuid) returns void
language sql as $$
  update public.content_items ci set search_text = lower(coalesce((
    select string_agg(t.title || ' ' || t.description, ' ' order by t.language)
    from public.content_translations t where t.content_id = cid and t.status = 'complete'), '') || ' ' || ci.slug)
  where ci.id = cid;
$$;
create or replace function public.translations_search_trg() returns trigger
language plpgsql as $$
begin
  perform public.refresh_search_text(coalesce(new.content_id, old.content_id));
  return null;
end $$;
create trigger translations_search after insert or update or delete on public.content_translations
  for each row execute function public.translations_search_trg();

-- ───────── RLS ─────────
alter table public.languages enable row level security;
alter table public.countries enable row level security;
alter table public.cultures enable row level security;
alter table public.categories enable row level security;
alter table public.topics enable row level security;
alter table public.content_items enable row level security;
alter table public.content_translations enable row level security;
alter table public.media_assets enable row level security;
alter table public.content_topics enable row level security;
alter table public.user_roles enable row level security;

-- reference tables: public read, staff write
do $$ declare t text; begin
  foreach t in array array['languages','countries','cultures','categories','topics'] loop
    execute format('create policy "%1$s public read" on public.%1$s for select using (true)', t);
    execute format('create policy "%1$s staff write" on public.%1$s for all using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;

create policy "items public read published" on public.content_items for select using (status = 'published' or public.is_staff());
create policy "items staff insert" on public.content_items for insert with check (public.is_staff());
create policy "items staff update" on public.content_items for update using (public.is_staff()) with check (public.is_staff());
create policy "items admin delete" on public.content_items for delete using (public.has_role('admin'));

create policy "trans public read" on public.content_translations for select using (
  public.is_staff() or (status = 'complete' and exists (
    select 1 from public.content_items i where i.id = content_id and i.status = 'published')));
create policy "trans staff write" on public.content_translations for all using (public.is_staff()) with check (public.is_staff());

create policy "media public read" on public.media_assets for select using (
  public.is_staff() or exists (select 1 from public.content_items i where i.id = content_id and i.status = 'published'));
create policy "media staff write" on public.media_assets for all using (public.is_staff()) with check (public.is_staff());

create policy "ctopics public read" on public.content_topics for select using (
  public.is_staff() or exists (select 1 from public.content_items i where i.id = content_id and i.status = 'published'));
create policy "ctopics staff write" on public.content_topics for all using (public.is_staff()) with check (public.is_staff());

create policy "roles read own" on public.user_roles for select using (user_id = auth.uid() or public.has_role('admin'));
create policy "roles admin write" on public.user_roles for all using (public.has_role('admin')) with check (public.has_role('admin'));

grant select on public.languages, public.countries, public.cultures, public.categories, public.topics,
  public.content_items, public.content_translations, public.media_assets, public.content_topics to anon, authenticated;
grant insert, update, delete on public.languages, public.countries, public.cultures, public.categories, public.topics,
  public.content_items, public.content_translations, public.media_assets, public.content_topics to authenticated;
grant select, insert, update, delete on public.user_roles to authenticated;

-- ───────── search RPC (I18N-8) ─────────
create or replace function public.search_content(
  q text default null, p_types text[] default null, p_content_lang text default null,
  p_country text default null, p_age int default null, p_category text default null,
  p_sort text default 'newest', p_limit int default 24, p_offset int default 0
) returns setof public.content_items
language sql stable as $$
  select i.* from public.content_items i
  where i.status = 'published'
    and (p_types is null or i.content_type = any (p_types))
    and (p_country is null or i.country_code = p_country)
    and (p_age is null or (i.age_min <= p_age and i.age_max >= p_age))
    and (p_category is null or i.category_id = (select id from public.categories where slug = p_category))
    and (p_content_lang is null or exists (select 1 from public.content_translations t
         where t.content_id = i.id and t.language = p_content_lang and t.status = 'complete'))
    and (q is null or btrim(q) = '' or i.search_text like '%' || lower(replace(replace(btrim(q), '%', ''), '_', '')) || '%')
  order by (case when p_sort = 'featured' and i.featured then 0 else 1 end),
           (case when p_sort = 'shortest' then i.duration_sec end) asc nulls last,
           i.published_at desc, i.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$$;
grant execute on function public.search_content to anon, authenticated;
