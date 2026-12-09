# Product-owner decision brief (2026-12-09)

Written for: the product owner, who decides six open items before anything is committed, pushed, deployed or applied.
**Update 2026-12-09: the owner decided all six (decision log D-071 to D-076), D-067 with SVG refused in bucket addresses; PD-10 list-only; PD-11 no upload; SD-1 option A as reviewed SQL only. The text below is the brief as it was put to the owner.** Before that update, none was approved. Each says what is proposed, what exists today, the security effect, the exact SQL where there is any, how to undo it, and what happens if you say no. "Not built" means no code exists. Nothing here was run against any hosted project.

| # | Decision | Needs a database change? | Code today | Recommendation |
|---|---|---|---|---|
| D-067 | Which thumbnail addresses staff may use | No | Built, local tests pass | **Approve**, with one refinement (below) |
| D-069 | Release build refuses without a statement that migrations are applied | No | Built, tested | **Approve** |
| D-070 | `delete-account` function hardened | No | Built, tested locally; **never run under Deno or deployed** | **Approve the code**; deployment is a separate gate |
| PD-10 | What child profiles do in v1 | Only options C/D | Nothing built | **Option A** (list only), C as first follow-up |
| PD-11 | Thumbnail file upload in v1? | No | Not built (address field shipped) | **No for v1** (address field only) |
| SD-1 | Let staff set a game's kind (database permission) | **Yes, one line** | Not built, no migration file | **Option A**, one column grant |

## D-067: thumbnail addresses (CMS-1)
- **Proposed behaviour.** Create and edit accept a thumbnail only if it is (a) a path on this site, such as `/thumbs/a.png` (starts with a single `/`; no spaces, `?` or `#`), or (b) `https://<project>.supabase.co/storage/v1/object/public/media/<file>`; and ends in `.png`, `.jpg`, `.jpeg`, `.webp` or `.svg`. A published item cannot lose its thumbnail through the staff screen. The staff screen shows the current and the new image before saving.
- **Why.** The page policy (`_headers`) lets only this site and `*.supabase.co` load images. Any other address would let an item publish with a thumbnail that never shows.
- **Implementation.** `apps/web/src/content/admin.ts` (`isThumbnailUrl`), tests `adminMeta.test.ts`, `adminDetails.test.tsx`, browser test J9b on three engines. No database change; the database itself only requires a non-empty thumbnail to publish.
- **Security.** Narrows what staff can enter; no new permission. It does not stop a staff member choosing a wrong but well-formed image.
- **Refinement found while preparing this brief.** The media bucket **refuses SVG** (`20261125120000_hardening.sql`), but the rule accepts a bucket address ending in `.svg`, and a code comment says the bucket accepts it. Such an object cannot exist, so the effect is only a thumbnail address that never loads. Proposed: refuse `.svg` for bucket addresses, keep it for site paths (the sample content uses `/thumbs/*.svg`), and correct the comment. Not changed yet, because the final test run was in progress; it is a two-line change plus a test.
- **Rollback.** Revert the code; no data is affected. Existing items keep their stored addresses.
- **If rejected.** Staff could again enter any text as a thumbnail address; items could publish with an image that never loads. Tell me the rule you prefer and I will change it.

## D-069: migration statement required to build a release
- **Proposed behaviour.** `npm run build:release` stops, builds nothing and leaves nothing to deploy unless `RELEASE_MIGRATIONS_VERIFIED` holds a 14-digit migration version at least as new as the newest file in `supabase/migrations/` (today `20261127130000`, migration 9). A newer value is accepted so an older build can be redeployed in a rollback. The message names the version needed and `docs/deployment.md`; it never prints what was typed.
- **Why.** Owner decision PD-4: migration 9 (`parents.language_selected_at`) must be applied and verified before any app that reads it is released.
- **Implementation.** `scripts/release-env.mjs`, `release-build.mjs`; `tests/release/migrationGate.test.ts` (shown to fail when the gate is removed); runbook steps 10 and 11.
- **Security / risk (R-52).** It is an **attestation**, not a check. The build cannot see the project, so a person can state a version that is not true. It prevents forgetting, not lying. The checks of `docs/deployment.md` "Language choice migration" remain what makes the statement true, and the staging smoke check detects a miss.
- **Rollback.** Remove the check from `release-build.mjs`; no data or database effect.
- **If rejected.** The release command no longer reminds the operator; PD-4 then rests on the runbook alone.

## D-070: `delete-account` hardened
- **Proposed behaviour.** POST only. Before, **any** method with a valid token (a GET included) deleted the account. Requires a `Bearer` header; deletes only the user of the verified token; on failure returns a fixed sentence and keeps the detail in the server log; the client library import is pinned to `npm:@supabase/supabase-js@2.117.2` (equal to the app's, pinned by a test); `supabase/config.jsonc` declares `verify_jwt = true`.
- **Implementation.** `supabase/functions/delete-account/handler.ts` (behaviour) and `index.ts` (entry); `deleteAccountFunction.test.ts`. Against the previous source, 13 behaviour tests and 3 static tests fail (shown), so the tests do detect the old defects.
- **Security.** Closes: deletion by a simple GET (for example a link or a cross-site request that carries a token), leaking internal error text, unpinned code running with the service-role key. Does not change who can delete: only the signed-in parent, their own account.
- **Not shown, and cannot be shown locally.** That it runs under Deno; that the pinned `npm:` specifier resolves in the hosted runtime; that the platform enforces token verification. These are **(verify)** items at the first deployment (R-40).
- **Rollback.** Redeploy the previous function source, or delete the function (then "Delete my account" tells the parent it could not be deleted).
- **If rejected.** The code in the repository stays as the old function. It has never been deployed, so nothing live changes, but the GET-deletes behaviour would go to staging.

## PD-10: child profiles in v1
- **Today.** A parent can add, list and delete a child profile (nickname and age band). **Nothing in the child experience reads it.** No edit (explicit v1 non-goal, ACC-11). The device-wide "hide content above" setting is what limits content.
- **Options.** **A**: keep as a list and say so in one sentence on `/parent` (nine-language string needing review). **B**: remove from v1. **C**: the selected child's band feeds the existing age filter, chosen device-locally behind the parent gate (new child-facing UI, tests in nine languages and three engines; no database change). **D**: C plus a language per child (migration, grant, interacts with PD-1 to PD-9).
- **Recommendation.** A for v1; C as the first follow-up. The product brief names child-specific age and language, but no requirement, column or test expresses a per-child language.
- **Security / privacy.** A and B add nothing. C reads data already held; D adds a column. The data held today (nickname, band) is unused, which constitution §3 calls out as data without a purpose; B removes that.
- **If undecided.** Nothing is built; the limitation stays in `docs/known-limitations.md`. Choosing C or D before launch delays it.
- Paper: `specs/07-governance/child-profile-decision.md`.

## PD-11: thumbnail upload
- **Today.** Staff type or paste an address (D-066). No file upload exists; the repository never specified it.
- **If yes.** New scope: storage client in the staff screen, a stand-in for local mode, size and type limits (the bucket refuses SVG), progress and failure handling, tests on three engines, and a check of the existing storage policy (`"media staff insert"` already lets staff insert into the `media` bucket, so no database change is expected, but that was not tested for this use).
- **Recommendation.** No for v1; staff can place images on the site or in the bucket by the dashboard and paste the address.
- **If rejected (no upload).** Nothing changes; staff need the dashboard for images.

## SD-1: game kind permission (the only one that changes the database)
Full record: `docs/staff-games-security-decision.md`.
- **Problem.** A game is playable only if `content_items.game_kind` is `memory`, `sequence` or `counting`. A staff-created game has none, so it shows a Start button that does nothing (R-37). Staff cannot set the column because no privilege covers it.
- **Exact current grants** (migration 6, `20261127100000_explicit_grants.sql`; delete revoked in 8). Role `authenticated` has **column-level UPDATE** on exactly: `age_min, age_max, thumbnail_url, category_id, country_code, status, featured, search_text`. INSERT on `slug, content_type, original_language, age_min, age_max, thumbnail_url, category_id, country_code`. No table-level UPDATE, no DELETE. `anon` has nothing on writes.
- **RLS interaction** (migration 1). `"items staff update"`: `for update using (public.is_staff()) with check (public.is_staff())`. A privilege lets a role *try* an update; the policy admits only editors and admins. A trigger (`content_items_guard`) governs status changes and publishing. The column has `check (game_kind is null or game_kind in ('memory','sequence','counting'))`.
- **Proposed SQL** (migration 10, only after approval):
  ```sql
  grant update (game_kind) on table public.content_items to authenticated;
  ```
- **Rollback** (existing values stay):
  ```sql
  revoke update (game_kind) on table public.content_items from authenticated;
  ```
- **Least privilege, demonstrated** (run on a throwaway in-memory database, migrations 1 to 9 plus the one line, on both default-privilege baselines; not a hosted project. The throwaway script was deleted after the run and its output is the table below; the permanent tests are proposed in the record §7):

  | Check | Result |
  |---|---|
  | Columns `authenticated` may update, before | the 8 above |
  | Columns added by the grant | **exactly `game_kind`**; nothing else; `anon` gains nothing; table-level UPDATE stays false |
  | Running the grant twice | no change |
  | Editor sets `memory` | 1 row changed |
  | Editor sets `chess` | refused by the CHECK |
  | Editor changes `slug` or `content_type` | `permission denied` (unchanged) |
  | Signed-in user with no role sets a kind | **0 rows** (RLS) |
  | Anonymous | `permission denied` |
  | Rollback statement | privilege list returns to the original 8; the stored value stays |
  Why this is the least that works: one column, one operation, the role that already holds the other staff column grants, and the existing RLS and CHECK decide who and what. Alternatives are heavier: a definer function adds a privileged surface (option B), granting INSERT adds nothing needed (C), and table-level UPDATE would let staff change slug, type, `created_by` and more (D, rejected).
- **Consequences of rejection.** Staff-created games stay unplayable until you set `game_kind` in the SQL editor for each one; do not let staff publish games meanwhile (R-37). No code change either way until approved.
- **If approved, my work:** migration file 10, the "Kind of game" control, the tests of the record §7, a release-order update, and the gate that the app with the control is not released before migration 10 is applied and verified on the target (as for migration 9). **Applying it to any hosted project stays a separate gate.**
- **Optional hardening, each its own decision:** refuse publishing a game without a kind (guard function change); refuse a kind on a non-game (a CHECK; first confirm no existing row violates it, **not verified**).

## How to answer
Reply with the item numbers and "approved", "approved with changes: …" or "rejected". Silence is not approval. Recording approvals is my next step; none has been recorded.
