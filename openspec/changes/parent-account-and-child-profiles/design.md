# Design: Parent Account and Child Profiles

## Context

First product change after `add-vite-pwa-scaffold` (must be implemented
first — this design assumes the app shell, routes, and i18n exist). Stack is
user-fixed: Supabase for auth/Postgres. Motivation in proposal.md.

## Goals / Non-Goals

**Goals:**

- Data model + RLS that makes cross-account access structurally impossible,
  verified by test, not by convention.
- A written data inventory: every stored field has a stated purpose.
- A deletion path that works end-to-end for both one profile and the whole
  account.

**Non-Goals:** payments, reels, notifications, profile editing, dedicated
parent gate (PIN/biometric), analytics/telemetry, multi-language content.

## Decisions

### D1. Supabase schema

```sql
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

-- table UNIQUE constraints take column names only → expression unique index
create unique index children_nickname_unique_per_parent
  on public.children (parent_id, lower(btrim(nickname)));

alter table public.parents    enable row level security;
alter table public.children   enable row level security;
```

- `parents` row is created by an `on_auth_user_created` trigger on
  `auth.users` (single insert path; no client-side upsert to race with).
- Duplicate-nickname rule is enforced in the database (expression unique
  constraint) so races and direct API calls cannot bypass it. Client-side
  check is UX-only.
- Age range is a two-value enum, not a birthdate: coarser data, same
  usefulness for now.

### D2. Row-level security

```sql
-- parents
create policy "parent reads own row"   on public.parents
  for select using (auth.uid() = id);
create policy "parent updates own row" on public.parents
  for update using (auth.uid() = id) with check (auth.uid() = id);
-- no INSERT policy: row comes from the trigger; no DELETE policy: row
-- cascades from auth.users deletion only.

-- children
create policy "parent reads own children"    on public.children
  for select using (auth.uid() = parent_id);
create policy "parent inserts own children"  on public.children
  for insert with check (auth.uid() = parent_id);
create policy "parent deletes own children"  on public.children
  for delete using (auth.uid() = parent_id);
-- no UPDATE policy: profiles are not editable in v1.
```

- `anon` role gets no policies → an unauthenticated request (child-facing
  device with no session) reads nothing. This is what "children never log in"
  means at the database layer.
- Every write path is `auth.uid() = parent_id`; there is no admin bypass from
  the client because the client only ever holds the anon key.

### D3. Auth flow

- Email + password via `@supabase/supabase-js`; `persistSession` in local
  storage so the session survives restarts (spec: session survives restart).
- Sign-in errors are mapped centrally: any `invalid credentials`-class error →
  the same generic string "Incorrect email or password" (unknown email and
  wrong password are indistinguishable).
- Password policy: minimum 8 characters (stated on the sign-up screen).
- Email confirmation: ON (Supabase default) — see assumption A4.

### D4. Data inventory — everything stored, and why

| Where | Field | Why | Leaves server? |
|---|---|---|---|
| `auth.users` | email | parent login identity | — (stored) |
| `auth.users` | password (hashed by Supabase) | parent login | never stored in plain form |
| `public.parents` | `id`, `language` | ownership key; UI language | read by client |
| `public.children` | `nickname` | profile picker label | read by client |
| `public.children` | `age_range` | coarse age-appropriateness now; future content defaults | read by client |
| both tables | `created_at` | ordering/support | read by client |

**Never collected:** child name beyond nickname, child photo, child email,
birthdate, address, phone, payment details, usage analytics, device data.
Supabase platform logs (IP, requests) are provider-managed — noted in
docs/decisions.md as an accepted platform behaviour, retention set in the
Supabase dashboard.

### D5. Deletion flow

**Delete one profile (client-side, RLS-scoped):**
```
parent confirms → delete from children where id = X
  → RLS guarantees only own rows affected → list refetches → gone everywhere
```
Hard delete, no soft-delete column, no undo (spec says permanent).

**Delete whole account (two steps because the client cannot delete its own
auth record):**
```
1. client: delete from children where parent_id = auth.uid()   (RLS)
2. client: invoke Edge Function `delete-account` with session JWT
   └─ function verifies JWT uid, then (service role):
        admin.deleteUser(uid)  →  auth.users row gone
        → on delete cascade removes public.parents row
3. client: local sign-out + clear cached state
```
- The Edge Function refuses requests without a valid JWT and only ever
  deletes `sub` of the provided token — it cannot be pointed at other users
  from the client.
- Service-role key exists only as a function secret; never in `VITE_*` env.
- Post-deletion verification: re-login fails AND `select count(*)` on both
  tables for that uid = 0 (task 4.3).

### D6. Route guard and child-area access

- `/parent` and children routes require an active session; otherwise redirect
  to sign-in (spec: profile access requires parent session).
- No PIN/biometric gate in this change — see assumption A5.

## Assumptions (every one, flagged)

- **A1** — Auth is email + password only. No magic links, OTP, SSO, or phone.
- **A2** — Age ranges are exactly `4-5` and `6-7` (covers product's 4–7 band);
  `check` constraint hard-codes the two values. Different bands = migration.
- **A3** — Duplicate nickname = case-insensitive, whitespace-trimmed match
  **within one parent account only**; two accounts may both have "Kavi".
- **A4** — Email confirmation is ON. Trade-off: one extra step at sign-up
  vs. verified email ownership. Flip to OFF is a dashboard toggle, but that
  weakens "wrong password" testing realism.
- **A5** — The v1 "parent gate" is simply a valid persisted session; anyone
  with the unlocked device can reach `/parent`. A real gate (PIN/biometric)
  is a separate future change — **if you want it now, say so before
  approving.**
- **A6** — No profile editing in v1: a wrong nickname means delete and
  recreate. Flagged because it's a deliberate UX omission.
- **A7** — Language is one value per parent account (household-level), and
  only `'en'` passes the constraint; adding a language = i18n content + a
  constraint migration.
- **A8** — Hard deletes everywhere; no grace period or undo for profile or
  account deletion.
- **A9** — Supabase project is created by you (me: I write the migration and
  config; you: create project and paste `VITE_SUPABASE_URL` /
  `VITE_SUPABASE_ANON_KEY`). Edge Function requires Supabase CLI deploys.
- **A10** — Depends on `add-vite-pwa-scaffold` being implemented first.
- **A11** — Password reset ("forgot password") email flow is out of scope v1;
  a parent who forgets the password has no recovery path yet. **This is the
  assumption most likely to hurt you — flag if you disagree.**

## Risks / Trade-offs

- [RLS policy typo exposes rows] → tasks include a two-account isolation
  test executed against the real database, not mocks.
- [Service-role key leak via Edge Function] → key in function secrets only;
  function accepts only "delete self" semantics.
- [Sign-up requires confirmed email → parent friction] → A4; revisit after
  first real users.
- [No password recovery (A11)] → acceptable only for a pre-launch cohort;
  must be resolved before public launch.
- [Session expiry kicks parent mid-management flow] → sign-in redirect with
  return path; child picker shows a calm "ask a grown-up" state instead of an
  error wall.
