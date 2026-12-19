-- SUB-1..SUB-6: what makes a parent's subscription, and which content is part of it.
--
-- Two additions, nothing existing is changed or removed:
--   1. content_items.access: 'free' (the default: every existing item stays free) or 'premium'.
--   2. public.subscriptions: one row for each grown-up who has one. A grown-up may only READ their own row. No API
--      role can write it: the payment provider's server side (an Edge Function holding the service role, written
--      when the owner chooses a provider) records what the provider reports. Nothing in the app can grant itself
--      a subscription.
--
-- Forward-only and safe to run again. The app reads `access` for every item, so this migration must be applied
-- before the app build that reads it (the release build asks the operator to state the newest migration, OPS-9).
-- Recovery notes: docs/deployment.md "Subscriptions migration".

-- ───────── 1. which content is part of the subscription ─────────
alter table public.content_items
  add column if not exists access text not null default 'free';

do $$ begin
  alter table public.content_items
    add constraint content_items_access_check check (access in ('free', 'premium'));
exception when duplicate_object then null;
end $$;

comment on column public.content_items.access is
  'free: for everyone. premium: part of the subscription. Where billing is switched off, premium items open too.';

-- Staff set it with the other editorial fields (RLS limits every update to editors and admins).
grant update (access) on table public.content_items to authenticated;

-- ───────── 2. a grown-up's subscription ─────────
create table if not exists public.subscriptions (
  parent_id            uuid primary key references public.parents (id) on delete cascade,
  plan                 text not null check (plan in ('plus_monthly', 'plus_yearly')),
  status               text not null check (status in ('trialing', 'active', 'canceled', 'expired')),
  -- the end of what has been paid for: access lasts until then, also after cancelling
  current_period_end   timestamptz not null,
  cancel_at_period_end boolean not null default false,
  provider             text not null check (provider in ('stripe')),
  provider_ref         text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

comment on table public.subscriptions is
  'One row for each grown-up with a subscription. Written only by the payment provider''s server side.';

alter table public.subscriptions enable row level security;

drop policy if exists "parent reads own subscription" on public.subscriptions;
create policy "parent reads own subscription" on public.subscriptions
  for select using (auth.uid() = parent_id);
-- No insert, update or delete policy and no grant: the service role (which bypasses RLS) is the only writer.

revoke all on table public.subscriptions from public, anon, authenticated, service_role;
grant select on table public.subscriptions to authenticated;
-- The provider's server side (an Edge Function with the service role) records what the provider reports. It bypasses
-- RLS but still needs privileges, which this project no longer grants by default (20261127100000). No delete: a
-- row goes when its grown-up's account does.
grant select, insert, update on table public.subscriptions to service_role;
