# Tasks: Parent Account and Child Profiles

Each task ends with a **Verify:** line — the check you (the user) can run to
confirm it. Depends on `add-vite-pwa-scaffold` being implemented.

## 1. Contract / data

- [x] 1.1 Define shared TS types + runtime schemas: `SignUpInput`,
  `SignInInput` (email, password ≥ 8), `ChildProfileInput` (nickname 1–30
  trimmed, `age_range ∈ {'4-5','6-7'}`), `Parent`, `ChildProfile`.
  **Verify:** `npm run typecheck` passes; schema unit tests for each boundary
  (7-char password rejected, 31-char nickname rejected, bad age range
  rejected) pass under `npm run test`.
- [ ] 1.2 Write SQL migration `supabase/migrations/*_parent_child.sql`:
  `parents` + `children` tables, constraints, expression unique index,
  `on_auth_user_created` trigger, RLS policies exactly as design.md D1–D2.
  **Verify:** you run the file in the Supabase SQL editor; `\d children`
  shows the unique constraint; `select policyname from pg_policies where
  schemaname='public'` returns the 5 policies listed in D2.
  - Source exists at `supabase/migrations/20261007120000_parent_child.sql`
    (tables, constraints, expression unique index, trigger, 5 RLS policies per
    D1–D2). **Remaining (you):** run it in the Supabase SQL editor and record
    the `\d children` / `pg_policies` checks.
- [x] 1.3 Record the data inventory + accepted platform-log behaviour in
  `docs/decisions.md`.
  **Verify:** file contains one row per stored field matching design.md D4,
  with a "why" for each.
- [ ] 1.4 Create two test parent accounts (SQL inserts into `auth.users` via
  Supabase dashboard signup, or via app once 3.2 exists) for isolation tests.
  **Verify:** `select id, email from auth.users` shows both accounts.
  - **Remaining (you):** create both confirmed accounts in the dashboard; the
    integration runner (4.1) consumes their email/password via env.

## 2. Backend

- [x] 2.1 Supabase client factory (anon key from `VITE_*` env, session
  persistence enabled) + env type declarations.
  **Verify:** `npm run lint && npm run typecheck`; app boots with env vars
  set and factory returns a client.
- [x] 2.2 Auth wrapper: `signUp`, `signIn`, `signOut`, `getSession`, with
  central error mapping (unknown email and wrong password → identical
  "Incorrect email or password").
  **Verify:** unit tests with a mocked client assert the generic message for
  both error codes and distinct messages for weak password / duplicate email;
  `npm run test` green.
- [x] 2.3 Children data wrapper: `listChildren`, `createChild`,
  `deleteChild` (no update call exists in the API surface).
  **Verify:** unit tests assert create passes only nickname + age_range, and
  delete is by id; `npm run test` green.
- [ ] 2.4 Edge Function `delete-account`: validates session JWT, deletes only
  `sub`, cascades remove `parents` + `children`.
  **Verify:** `supabase functions deploy delete-account`; authenticated curl
  deletes test account; unauthenticated curl returns 401; after deletion
  `select count(*) from children where parent_id = '<uid>'` = 0.
  - Source exists at `supabase/functions/delete-account/index.ts` (caller JWT
    validated via anon credentials, service-role `admin.deleteUser`, target =
    caller's own `sub`). **Remaining (you):** deploy + run the curl/SQL checks.

## 3. Frontend

- [x] 3.1 Route guard: `/parent` and profile-dependent routes redirect to
  sign-in when no session; return to intended path after sign-in.
  **Verify:** component test — signed-out render of `/parent` shows sign-in;
  component test — signed-in render shows parent area.
- [x] 3.2 Sign-up and sign-in screens (email, password, stated ≥8 rule,
  generic error slot).
  **Verify:** component tests: wrong-password path shows "Incorrect email or
  password"; weak password shows policy error; duplicate email sign-up shows
  error; `npm run test` green.
- [x] 3.3 Profile management UI: list, create form (nickname + age-range
  radio), delete with confirmation dialog; duplicate and validation errors
  render inline.
  **Verify:** component tests: cancel in dialog keeps profile; duplicate
  submit shows error and calls create once; created profile appears in list.
- [x] 3.4 Language setting in parent area (default `en`, stored on parent
  row, applied via i18n on next render).
  **Verify:** component test — setting persists the value to the mocked
  client; manual: reload shows chosen language once a second locale exists
  (for now, English is the only option and the control shows it selected).
- [x] 3.5 Account deletion UI: confirmation step (type-to-confirm), calls
  Edge Function, clears session, lands signed out.
  **Verify:** component test — cancel keeps session; confirm invokes
  `delete-account` once and navigates to sign-in.
- [x] 3.6 Child-facing profile picker reads profiles through the parent
  session; with no session it shows a calm "ask a grown-up to sign in"
  state, not an error.
  **Verify:** component test for both states; `npm run check` green.

## 4. Verification

- [ ] 4.1 Two-account isolation integration test against the real (staging)
  Supabase project: A creates profile → B's `listChildren` omits it → B's
  `deleteChild` on A's id is a no-op (0 rows).
  **Verify:** `npm run test:integration` passes against the staging env vars.
  - Runner + spec added: `apps/web/vitest.integration.config.ts` +
    `apps/web/tests/integration/isolation.test.ts`, `test:integration` scripts
    (root + web), README + `.env.example` docs. Covers A/B isolation, B delete
    no-op, anon read = 0 rows, anon insert rejected. Env-gated (skipped unless
    `INTEGRATION_SUPABASE_URL`/`_ANON_KEY` + `INTEGRATION_PARENT_A/B_*` set), so
    `npm run check`/CI stay green. **Remaining (you):** run the migration
    (1.2), create the two confirmed accounts (1.4), then run it with real
    staging values.
- [x] 4.2 Failure-path pass (design.md scenarios): wrong password, unknown
  email (identical message), duplicate email sign-up, 7-char password,
  duplicate nickname case-insensitive, empty/oversize nickname, cancel
  delete, cancel account deletion.
  **Verify:** scripted or manual checklist in the PR description — every row
  shows the expected error text and unchanged state.
- [ ] 4.3 End-to-end deletion: create parent + 2 profiles → delete account →
  re-login fails → SQL shows 0 rows in `children` and `parents` for that uid.
  **Verify:** you run the three SQL/login checks yourself and record results.
  - **Remaining (you):** run the checks against staging once 2.4 is deployed.
- [x] 4.4 Full gate: `npm run check` (lint → typecheck → unit) and
  `npm run test:e2e` (Playwright) both pass; `openspec validate
  parent-account-and-child-profiles` clean.
  **Verify:** both commands exit 0 on a clean clone.
