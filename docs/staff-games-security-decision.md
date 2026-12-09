# Staff-created games: database permission, security decision record (SD-1)

**Status: proposal for the product owner. Nothing is implemented, nothing is applied, no migration file exists for it.** The SQL below is text in this document only. No remote database was contacted.

Prepared 2026-12-09. Related: R-37 (staff-created games unplayable), CMS-1, SEC-8, D-018/D-019, `docs/reference-data.md` "Limits in the application".

## 1. The problem
A game item is playable only when `content_items.game_kind` is one of `memory`, `sequence`, `counting` (`GameView` in `pages/views.tsx`). A game created in the staff screen has `game_kind = null`, so it shows its instructions and a **Start** button that then shows nothing (constitution §6: every visible control works). Staff cannot set the column: migration `20261127100000_explicit_grants.sql` grants INSERT and UPDATE on `content_items` for named columns only, and `game_kind` is not one of them. Today the owner sets it in the SQL editor.

What a game needs besides its kind is already writable: the instructions and `config` (pairs, buttons, target, rounds, max, icon) are JSON in the translation `body`, and `content_translations` writes are granted to staff. Every config value has a default in `games/Games.tsx`, so **the kind alone makes a game playable.**

## 2. Exact objects and operation (items 1 and 2)
| | |
|---|---|
| Table | `public.content_items` only |
| Column | `game_kind` (`text`, `check (game_kind is null or game_kind in ('memory','sequence','counting'))`) |
| Operation | **UPDATE** of that one column |
| Not needed | INSERT (the kind is set from the details form after the item exists, like the other details), DELETE, any other table, any other column, any function |

## 3. Existing privileges and policies (items 3 and 6)
- `authenticated` holds column-level UPDATE on exactly: `age_min, age_max, thumbnail_url, category_id, country_code, status, featured, search_text` (migration 6 of 9, `explicit_grants.sql`), and INSERT on `slug, content_type, original_language, age_min, age_max, thumbnail_url, category_id, country_code`. Pinned by `tests/db/staffMeta.test.ts` ("the writable columns are exactly the ones the staff screen edits") and `grants.test.ts`.
- `anon` and `public` hold no UPDATE on `content_items`.
- RLS on `content_items`: `"items staff update"` is `for update using (public.is_staff()) with check (public.is_staff())`. A privilege lets a role *attempt* the update; the policy then admits only editors and admins. A signed-in user with no staff role matches no row.
- The guard trigger `content_items_guard` runs before every update; it governs status transitions and publishing, and is not affected.

## 4. Proposed change
Migration file to be added **only after approval**, as number 10: `supabase/migrations/20261209100000_game_kind_grant.sql`.

```sql
-- CMS-1 / R-37: staff set the kind of a game, so a staff-created game can be played.
-- One column, UPDATE only. RLS ("items staff update", is_staff()) still decides who may update a row, and the
-- column's CHECK still limits the value to memory, sequence or counting. No other privilege or policy changes.
-- Safe to run again (a repeated GRANT changes nothing).
grant update (game_kind) on table public.content_items to authenticated;
```

Rollback (documented, safe while no row depends on it; existing values stay):
```sql
revoke update (game_kind) on table public.content_items from authenticated;
```

## 5. Is it limited to the intended role? (items 5 and 7)
- **Role:** `authenticated` only, the role every signed-in user has. It is the same role that already holds the other staff column grants; there is no separate staff database role in this design. The restriction to staff is done by RLS, as for every other content write.
- **Anonymous:** gains nothing (`anon` is not named; `public` is not named).
- **Ordinary signed-in users (parents):** gain the *privilege* but not the *ability*: `is_staff()` is false for them, the update matches no row (PostgREST reports success with zero rows, which is why the staff screen now asks for the row back and refuses to report success without it). The tests prove this on both default-privilege baselines.
- **No broad grant:** nothing is granted at table level, and no existing column grant is widened.

## 6. Abuse and data-integrity implications (item 8)
| Concern | Assessment |
|---|---|
| A staff member sets a wrong kind | Harm limited to that game not playing as intended or falling back to defaults. Staff can already publish wrong content; no new class of harm. Reversible by another update |
| Kind set on a non-game item (a story) | Nothing reads `game_kind` outside `GameView`; the value is inert. Optional hardening below |
| A game published without a kind | Still possible today and after this grant; the guard checks thumbnail and English translation only. Optional hardening below |
| Kind and `config` do not match (memory kind, counting config) | Defaults apply; no error, no unsafe rendering (the config values are rendered as text by React) |
| Value outside the three kinds | Rejected by the existing CHECK, even for an admin |
| Write by a non-staff signed-in user | Matches no row (RLS) |
| Direct API write bypassing the screen | Same rules: column grant + RLS + CHECK. No new bypass |
| Audit trail | None exists for any content edit (not specific to this grant); `updated_at` moves via the guard trigger |

## 7. Tests required before the change is accepted (item 9)
Database (both default-privilege baselines, `open` and `revoked`):
1. `has_column_privilege('authenticated', …, 'game_kind', 'UPDATE')` is true; **every other column keeps its previous result**; `anon` and `public` stay false (extend `staffMeta.test.ts` and `grants.test.ts`).
2. An editor sets `memory`, `sequence`, `counting` on a game item, and may set it back to null.
3. An invalid value (`'chess'`) is refused and the row is unchanged.
4. A signed-in user with no role changes nothing (zero rows); `anon` gets `permission denied`.
5. The migration can be run twice; migration order test knows ten migrations (`releaseOrder.test.ts`, `migrationRecovery.test.ts`); upgrade from migration 9 with existing rows leaves every value unchanged.
6. Rollback statement runs and returns the privilege to false.
Application: unit tests for the new "Kind of game" control (shown for games only, loads the stored value, sends only a change, reports a refused save); browser test (three engines): staff create a game, set its kind, publish it, and a visitor plays it to completion.
Release gate: the application that offers the control must not be released before this migration is applied and verified on the target project, the same rule as migration 9 (PD-4).

## 8. Alternatives and recommendation (item 10)
| Option | Privilege | Consequences |
|---|---|---|
| **A. Column UPDATE grant (recommended)** | `UPDATE (game_kind)` to `authenticated` | Smallest possible change; same model as every other staff column; RLS and CHECK apply; one line, one-line rollback |
| B. Staff-only function `set_game_kind(item, kind)` (`SECURITY DEFINER`, checks `is_staff()` and `content_type = 'game'`, `EXECUTE` to `authenticated`) | `EXECUTE` on one function | Can also enforce "games only" and a non-null kind at publish; but adds a definer function (a new privileged surface that SEC-8 reviews tightly), more code and tests. Reasonable if the owner wants the type rule enforced in the database |
| C. Grant INSERT as well | `INSERT (game_kind)` too | Lets staff set the kind at creation, but nothing needs it (the details form edits after creation). Rejected as not needed |
| D. Table-level UPDATE | broad | **Rejected.** Would let staff change slug, type, `is_sample`, `published_at`, `created_by` |
| E. No change; the owner keeps setting it in the SQL editor | none | Staff-created games stay unplayable (R-37); acceptable only if staff will not publish games |

### Optional hardening, separate decision (not part of the grant)
- Refuse publishing a game without a kind: one added condition in `content_items_guard` (a function replacement, so a migration of its own).
- Refuse a kind on a non-game: `check (game_kind is null or content_type = 'game')`. Needs a check that no existing row violates it (the sample games carry kinds; that no other item does has **not** been verified).
- Refuse clearing the thumbnail of a published item (`staffMeta.test.ts` "known limit"): only the staff screen prevents it today.
Each is a migration and needs approval of its own.

## 9. Decision requested
1. Approve option **A** (the one-line grant above), or choose B or E.
2. Approve or decline each optional hardening.
3. Approve the **release gate** wording: the application containing the "Kind of game" control is not released to a project before migration 10 is applied there and verified.

Until approved: no migration file, no code for the control, no remote operation. Approval of this record does not authorize applying it to any hosted project (GATE B).

## 10. Demonstration that the grant is minimal (2026-12-09, throwaway in-memory database)
Migrations 1 to 9 were applied to an in-memory Postgres (the repository's test harness, on both default-privilege baselines, `open` and `revoked`), then the one-line grant of §4, then the rollback. The script was a scratch test and was deleted; the permanent tests are those of §7.
- Columns `authenticated` may update, before: `age_max, age_min, category_id, country_code, featured, search_text, status, thumbnail_url`. After: the same eight plus **`game_kind`, and nothing else**. Table-level UPDATE stayed false. `anon` gained nothing. Running the grant twice changed nothing.
- An editor set `memory` (1 row). An editor setting `chess` was refused by the existing CHECK. An editor changing `slug` or `content_type` still got `permission denied`. A signed-in user without a role changed **0 rows** (RLS). Anonymous got `permission denied`.
- The rollback returned the privilege list to the original eight; the stored value stayed.
- Both baselines gave identical results. **Not shown:** behaviour on a hosted project (nothing was run there).
