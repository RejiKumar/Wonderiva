# Pre-push safety audit (GATE A)

Date: 2026-12-09. Status: **for owner review. Nothing was staged, committed, pushed, fetched, tagged, deployed or applied to any Supabase project.** Every result below was produced locally; none of it is CI, Linux, hosted-staging or real-device evidence.

## 1. What is being audited
- Branch `master` at `47a4e77` (`main` is the usual PR target). Working tree at the final update: **120 files (65 modified, 55 new), nothing staged** (`git status --short` shows fewer lines because `tests/release/` and `supabase/reference/` are one line each). The baseline recorded at the start of this work was 98 paths; the 13 added since are the staff controls, the migration gate, the `delete-account` hardening and their records.
- Untracked files that belong in the commit include `apps/web/scripts/release-*.mjs`, `verify-bundle.mjs`, `tests/release/`, `supabase/functions/delete-account/handler.ts`, `supabase/reference/`, `docs/release-runbook.md`, `docs/rollback-and-recovery.md`, `docs/reference-data.md`, `docs/accessibility-testing.md`, `docs/staff-games-security-decision.md`, `specs/07-governance/child-profile-decision.md`, `specs/07-governance/product-owner-approval-report.md` and this file.
- Not in the tree to commit: `apps/web/.env.local` (ignored by `*.local`; never opened). Tracked env files are `.env.development`, `.env.e2e`, `.env.example` only.

## 2. Results (clean LF clone of this tree, `CI=1`, 2 workers for e2e)
The clone is made with `git -c core.autocrlf=false clone` because this machine's global `core.autocrlf=true` otherwise produces a CRLF checkout that prettier rejects (a property of this machine, not of the repository). The working tree was copied into the clone (`git ls-files -m -o --exclude-standard`; deleted files removed); the clone's status listed the same 111 paths.

| Command | Exit | Time | Result |
|---|---|---|---|
| `npm run check`, first run | **1** | 624 s | 593 unit and 490 database tests passed. `tests/release/releaseEnv.test.ts` failed 1 of 137: "requires RELEASE_MIGRATIONS_VERIFIED". |
| fix | | | The loop `it.each(Object.keys(releaseEnv))` also covered the new variable, which `validateReleaseEnv` does not own (the release command checks it with `migrationProblem`, proven by `migrationGate.test.ts`). The loop now excludes that one name, with a comment. No assertion was removed, no timeout or retry changed. |
| `npm run check`, rerun | **0** | 519 s | lint 0 errors / 5 warnings (all `react-refresh/only-export-components`: `AuthContext`, `Catalogue`, `AppState`, `DataContext`; the same count of 5 as the earlier 2026-12-08 run, so none are new), tokens, `tsc`, **unit 42 files / 593 tests**, **db 14 files / 490 tests**, **release 5 files / 136 tests**. |
| `npm run build -w apps/web` | **0** | 12 s | Unconfigured verification build (not a release artifact). |
| `npm run weight -w apps/web` | **0** | 1 s | first load **248,551 B** of the 256,000 B budget. |
| `npm run test:e2e` | **0** | 3,438 s (57.2 min) | **799 tests: 793 passed, 6 skipped, 0 failed, 0 flaky**. By engine: chromium 371, firefox 212, webkit 210 passed. |

Notes on the evidence:
- The e2e run started before the one test-file change above and before this file; those do not touch the application or e2e code. The rerun of `npm run check` covers the change. No test, gate, timeout, retry count or browser was removed or reduced.
- Compared with the earlier clean run of 2026-12-08 (790 passed, 6 skipped, same skips) and the 2026-12-09 baseline (511 unit / 462 db / 120 release; e2e exit 1 with four WebKit animation-frame timeouts, R-51), this run's e2e did not reproduce those timeouts. That is one clean run, not proof they are gone; R-35 and R-51 stay open.
- **6 skips, all conditional in the test code:** Firefox and WebKit skip two tests that open a language list with Space and Alt+ArrowDown (`a11y-keyboard.spec.ts:195`, "this engine shows no list here that a test can drive"; Chromium runs them); WebKit skips J2 song playback when no `AudioContext` exists (`journeys.spec.ts:50`) and the skip-link tab test (`keyboard.spec.ts:26`, "WebKit skips links when tabbing by default"). These are coverage gaps for **real Safari**, which is why the Safari check on a device stays a production blocker.

### Failure-first checks for the 29 `delete-account` and config-policy tests
Replayed in the clone only, then restored (files compared byte for byte with the working tree).
- **Behaviour (24 tests of `deleteAccountFunction.test.ts`)**, run through an adapter that transpiles the previous `index.ts` from `git HEAD` and runs it with stand-in `Deno` and client: **13 fail on the old code, 7 pass on both**, 4 are the static group (below). Genuine old defects found: any method with a token deleted the account (GET, PUT, PATCH, DELETE answered 200); `Basic` and empty `Bearer` headers were passed on to the client; the platform's error text was returned to the caller; a thrown exception escaped; no server log; the preflight did not declare its methods. The 7 that pass on both are regression guards (own account only, ignore ids in the request, keys never returned, missing or invalid token refused).
- **Static pins (4 tests):** run against the old `index.ts` and old `config.jsonc`: the exact-version import, the no-floating-import and the `verify_jwt` tests **fail** (old import was `jsr:@supabase/supabase-js@2`, no `verify_jwt`); the "app calls with POST" test passes on both. The sub-check "the handler source has no import statement" cannot be replayed (the old code had no separate handler).
- **`configPolicy.test.ts` (5 tests):** pass on old and new; they do not cover `delete-account`. Counted in the 29 but **not** evidence for it.
- Migration gate: 3 of its tests were shown to fail with the gate removed (earlier in this work).
- **Not replayable, and so not evidenced:** that the function runs under Deno, that `npm:@supabase/supabase-js@2.117.2` resolves in the hosted runtime, and that the platform enforces `verify_jwt`. They are **(verify)** items of `docs/release-runbook.md` §7 (R-40).

## 3. Safety review of the change
- **Secrets.** A pattern scan of every modified and new file (JWT-shaped strings, `sb_secret_`, `service_role` assignments, private key blocks) matched only `tests/release/releaseBuild.test.ts` and `releaseEnv.test.ts`, which hold the invented value `sb_secret_InventedForTests0000_abcd1234` to prove the release build refuses a secret key. No real key, URL of a real project, or `.env.local` content is in the tree.
- **Legacy project.** No project ref appears in code or tests (only invented refs); this audit did not search for the legacy project's ref, which is not recorded in the repository records read here.
- **Database.** No new migration since migration 9. `game_kind` still has no `UPDATE` grant (SD-1 is a proposal only, `docs/staff-games-security-decision.md`). Staff category, country, thumbnail and age-range edits use the existing column grants and RLS, shown by `tests/db/staffMeta.test.ts`.
- **Release path.** `npm run build:release` additionally refuses without `RELEASE_MIGRATIONS_VERIFIED` (D-069). This is an attestation, not a check of the project (R-52).
- **Function.** `delete-account` hardened (D-070), never run under Deno, never deployed.

## 4. What this audit cannot show (check on the real remote before or after the push)
1. CI on Linux with the pushed commit (last known green: `f3e1105`, 2026-11-27, long before this tree).
2. That the remote `main` and `master` histories match what is assumed, and what is pushed to which branch.
3. Whether the GitHub repository is public, and so who can read `docs/` and `specs/` (they name the staging project ref, never a key).
4. Repository secret scanning and push protection settings.
5. Line endings of the committed files: the index holds 264 LF files, 39 with no line endings and 8 binary; a developer's `core.autocrlf=true` checkout fails prettier (not documented in `docs/setup.md` or `docs/verification-report.md`; add one line to `docs/setup.md`).

## 5. Gate and decisions
**GATE A (commit and push) is not approved.** Recommended commit split, for the owner to confirm: (1) account language and reliability work, (2) release build and runbook, (3) staff content controls (CMS-1), (4) `delete-account` hardening, (5) governance records. Recommendation: **safe to commit locally once approved**; push after item 4 of section 4 is looked at. Open owner decisions: PD-10, PD-11, SD-1, D-067, D-069, D-070; see `approval-register.md`.

## 6. Final rerun (2026-12-09, later)
The full `npm run test:e2e` was rerun on the final code tree (byte-identical to the working tree for every non-document file): **exit 0, 799 tests, 793 passed, 6 skipped (the same six), 0 failed, 0 flaky, 63.5 min** (chromium 371, firefox 212, webkit 210; J9b on all three). `npm run check` (exit 0, 593/490/136) was run on the final code after the test-scope fix and the setup note. The approval package is `pre-push-approval-package.md`; the decisions are in `product-owner-decision-brief.md`.
