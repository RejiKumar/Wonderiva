-- Parent account + child profiles (see design.md D1–D2)
-- Run in the Supabase SQL editor (or `supabase db push`) on a fresh project.

create table public.parents (
  id         uuid primary key references auth.users (id) on delete cascade,
  language   text not null default 'en'
             check (language in ('en')),
  created_at timestamptz not null default now()
);

create table public.children (
  id         uuid primary key default gen_random_uuid(),
  parent_id  uuid not null references public.parents (id) on delete cascade,
  nickname   text not null
             check (char_length(btrim(nickname)) between 1 and 30),
  age_range  text not null check (age_range in ('4-5', '6-7')),
  created_at timestamptz not null default now()
);

-- Case-insensitive, whitespace-trimmed uniqueness per parent. A table UNIQUE
-- constraint accepts column names only, so this uses a unique expression index.
create unique index children_nickname_unique_per_parent
  on public.children (parent_id, lower(btrim(nickname)));

-- One parents row per auth user, created by the trigger (no client upsert race).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.parents (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.parents enable row level security;
alter table public.children enable row level security;

-- parents: read/update own row only. No INSERT policy (trigger only),
-- no DELETE policy (row cascades when auth user is deleted).
create policy "parent reads own row" on public.parents
  for select using (auth.uid() = id);

create policy "parent updates own row" on public.parents
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- children: read/insert/delete own rows only. No UPDATE policy (no edits in v1).
-- The anon role gets no policies: no session -> no rows (children never log in).
create policy "parent reads own children" on public.children
  for select using (auth.uid() = parent_id);

create policy "parent inserts own children" on public.children
  for insert with check (auth.uid() = parent_id);

create policy "parent deletes own children" on public.children
  for delete using (auth.uid() = parent_id);
