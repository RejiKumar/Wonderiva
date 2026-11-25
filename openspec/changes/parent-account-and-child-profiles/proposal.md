# Parent Account and Child Profiles

## Why

Nothing in the product can function without a parent identity: the daily reel
limit, language, wishlist, and future purchases all hang off an account, and
child profiles are the unit those features attach to. This is the first
product capability after the scaffold.

## What Changes

- Parent sign-up, sign-in, sign-out with **email + password** (Supabase Auth);
  session persists on the device across restarts.
- Parent creates and deletes **child profiles**: nickname and age range only —
  no email, no photo, no birthdate, no password. Children never authenticate;
  no child credential type exists anywhere in the product.
- Parent selects the app **language** (stored per parent; English only in v1).
- **Data deletion**: a child profile can be deleted instantly by the parent;
  deleting the parent account removes the account and all child profiles.

**Product rules enforced:** children never create accounts; minimum data
collected (email, language, nickname, age range — nothing else).

**Non-goals:** payments, reels, notifications, profile editing (delete +
recreate in v1), dedicated parent gate (PIN/biometric — separate change),
analytics of any kind.

## Capabilities

### New Capabilities

- `parent-account`: how a parent registers, signs in and out, selects the app
  language, and deletes their account and all associated data — including all
  failure cases.
- `child-profiles`: how a parent creates, lists, and deletes child profiles
  within strict input limits, how duplicates are rejected, how profiles are
  isolated between accounts, and the guarantee that children never log in.

### Modified Capabilities

_None — `openspec/specs/` contains only the scaffold-pending `app-shell`
delta; no requirements of it change here._

## Impact

- **Depends on** `add-vite-pwa-scaffold` being implemented first (app shell,
  routes, i18n seam exist).
- New dependency: `@supabase/supabase-js`; new env vars `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_ANON_KEY` (public by design).
- New backend objects: Supabase project config, `parents` and `children`
  tables + RLS, one Edge Function (`delete-account`, service-role key).
- New UI: sign-up/sign-in screens, route guard on `/parent`, profile
  management, language setting, account deletion.
- Touches: `README.md` (env setup), `docs/decisions.md` (data inventory
  decision).
- No changes to reels/content, payments, or notification behaviour (none
  exist).
