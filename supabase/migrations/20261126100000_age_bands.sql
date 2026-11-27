-- AGE-1: product age bands 0–3, 4–6, 7–9, 10–12.
-- (1) Child profiles store a band. The two legacy values ('4-5','6-7') stay valid so existing rows are never rejected;
--     the app offers only the new bands. Conditional: the table is absent on installs without the grown-up-account migration.
do $$
begin
  if to_regclass('public.children') is not null then
    alter table public.children drop constraint if exists children_age_range_check;
    alter table public.children add constraint children_age_range_check
      check (age_range in ('0-3','4-6','7-9','10-12','4-5','6-7'));
  end if;
end $$;

-- (2) search_content gains an overlap filter (p_age_min/p_age_max): an item matches a band when its [age_min, age_max]
--     range overlaps the band. p_age (single age) keeps its meaning. The old signature is dropped first so the
--     function is not overloaded (an overload would make named-argument RPC calls ambiguous).
drop function if exists public.search_content(text, text[], text, text, int, text, text, int, int);
create or replace function public.search_content(
  q text default null, p_types text[] default null, p_content_lang text default null,
  p_country text default null, p_age int default null, p_category text default null,
  p_sort text default 'newest', p_limit int default 24, p_offset int default 0,
  p_age_min int default null, p_age_max int default null
) returns setof public.content_items
language sql stable as $$
  select i.* from public.content_items i
  where i.status = 'published'
    and (p_types is null or i.content_type = any (p_types))
    and (p_country is null or i.country_code = p_country)
    and (p_age is null or (i.age_min <= p_age and i.age_max >= p_age))
    and (p_age_min is null or i.age_max >= p_age_min)
    and (p_age_max is null or i.age_min <= p_age_max)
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
