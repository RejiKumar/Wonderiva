# WONDER: pre-push approval package (GATE A), 2026-12-09

Written for: the product owner, who decides whether anything may be committed and pushed. Nothing was staged, committed, pushed, fetched, tagged, deployed or applied, and no remote service was contacted. **No owner decision is recorded as approved.** Companion documents: `product-owner-decision-brief.md` (six decisions), `pre-push-safety-audit.md` (evidence), `docs/release-runbook.md` (what comes after).

## 1. Two statuses that must not be confused

| Status | Meaning | Now |
|---|---|---|
| **READY FOR STAGING CODE** | The code, tests and records in the working tree pass every check that can run on this machine, so it is fit to be put on a staging project | **Met** (section 2) |
| **HOSTED STAGING VERIFIED** | The same code has been run against a real hosted project (migrations applied, sign-in, e-mail, saves through the hosted API, the function deployed, the release build smoke-checked) | **Not met. Nothing has run against any hosted project.** |

What READY FOR STAGING CODE does **not** say: that CI passes on Linux; that the migrations apply cleanly to the hosted project (they apply to an in-memory Postgres in tests); that `delete-account` runs under Deno or that the hosted platform enforces token verification; that e-mail confirmation and authenticator sign-in work on hosted Auth; that anything works on a real device or in real Safari; that the production prerequisites exist (domains, e-mail sender, backups, native language review). Items needed for the second status are listed in `docs/staging-checklist.md` and `docs/release-runbook.md`.

**Verdicts:** READY FOR STAGING CODE. NOT HOSTED STAGING VERIFIED. NOT READY FOR PRODUCTION PUBLISHING.

## 2. Evidence (details and the failure-first replays: `pre-push-safety-audit.md`)
Clean LF clone of this tree, `CI=1`, retries 0, 2 workers for browsers. The code and tests are final; only documents changed after the runs below.

| Command | Exit | Result |
|---|---|---|
| `npm run check` | 0 | lint 0 errors, 5 warnings (the same 5 as earlier runs); unit **593**, database **490**, release **136** tests passed |
| `npm run build -w apps/web`, `npm run weight -w apps/web` | 0, 0 | first load **248,551 B** of 256,000 B |
| `npm run test:e2e`, first run (57.2 min) | 0 | 793 passed, 6 skipped, 0 failed |
| `npm run test:e2e`, rerun on the final code tree | 0 | 799 tests: **793 passed, 6 skipped (the same six), 0 failed, 0 flaky**, 63.5 min; chromium 371, firefox 212, webkit 210; J9b (staff details) passed on all three |

Why the e2e was rerun: the first run started before one test-file change (a unit-level `releaseEnv` loop, no browser code) and before documentation edits. No application or browser-test file changed in between (checked byte for byte against the clone). The rerun is the full suite, not a subset, because no browser test is affected by that change and a subset would prove nothing about it.

Six skips are conditional in the test code (two list-picking tests on Firefox and WebKit, WebKit song playback without `AudioContext`, WebKit skip link). They are why a real-Safari check stays a production blocker.

## 3. Is the five-way commit split necessary?
**No.** It is not needed for safety or correctness. Be clear about what it is: a readability choice. The tree has been verified only **as a whole**; none of the intermediate states below has been run. Choose one:

| Option | Cost | Benefit |
|---|---|---|
| **1. One commit** on top of the 9 unpushed ones, a message that lists the themes | None. Matches what was verified | History is coarse; a revert takes the lot |
| **2. Five commits (below)** | One hunk-level split of one file (`en/common.json`, two hunks); `npm run check` per intermediate state, about 9 minutes each, ideally in a scratch clone, before pushing. Without that run, an intermediate commit may not be green | Reviewable, revertable by theme (the release build and the function can be reverted without touching the language work) |

**Recommendation:** option 2 only if the owner or a reviewer wants theme-by-theme history; otherwise option 1. Do not push a split that has not had its per-commit check. I have not created any commit.

Already unpushed on `master` (9 commits, `origin/main..master`, as of the last fetch): `d688131` to `47a4e77`. They include **migration 9** (`21ce60f`) and the language code. The split concerns only the uncommitted work on top.

Files per proposed commit, assigned by path rules (full lists in Appendix A; **confirm with `git diff` before staging**, because a few documents mention several themes):

| # | Commit | Purpose | Files | Depends on |
|---|---|---|---|---|
| C1 | Account language reliability and accessibility | The language hold-and-confirm, recovery, focus and reflow work; nine locale files; accessibility test suites; `docs/localization.md`, `docs/accessibility-testing.md` | 53 | Nothing |
| C2 | Release build, reference data and runbooks | `build:release`, bundle verification, migration statement gate (D-069), `test:release` wired into `check`, reference-data SQL and its tests, release, rollback and staging docs | 32 | Nothing in code. Docs point to D-069/D-070 text that lands in C5 |
| C3 | `delete-account` hardening (D-070) | `handler.ts`, `index.ts`, `verify_jwt`, 29 tests | 4 | Reads `src/lib/auth.ts` and `supabase/config.jsonc` (both in the same state in any order) |
| C4 | Staff content controls (CMS-1, D-065 to D-067) | Category, country, thumbnail and age range editing; unit, database and browser tests (J9b) | 11 | **C1**, because `en/common.json` carries both language strings and the new `admin.*` strings: its hunks must be split between C1 and C4 (`git add -p`). No other file is shared |
| C5 | Governance records | Decision, risk, approval registers, controller, traceability, requirements, features, reports, audit, brief, this package, changelog, known limitations | 20 | Refers to all of the above; last |

Order C1, C2, C3, C4, C5. C2, C3 and C4 are independent of each other in code.

## 4. Records reconciled (2026-12-09)
| Item | Where recorded |
|---|---|
| D-063 to D-068 | `decision-log.md`; owner-facing: approval register rows |
| D-069 migration statement gate, D-070 `delete-account` | `decision-log.md`, `approval-register.md`, `traceability.md`, `execution-controller.md` |
| PD-10, PD-11, SD-1 (pending) | `approval-register.md`, `decision-log.md`, controller, `known-limitations.md`, the brief |
| R-37, R-46 to R-52, R-40 (updated) | `risk-register.md` |
| Staff controls CMS-1 | `requirements.md`, `features.md`, `traceability.md`, controller, `test-strategy.md` (J9b) |
| Test numbers | this package §2, `docs/staging-acceptance-report.md` §Q, owner report update. Earlier sections keep their dated numbers (511/462/120 on 2026-12-09 baseline) on purpose, as history |
| Finding this round (not yet a decision) | D-067 refinement: the media bucket refuses SVG but the rule accepts a bucket `.svg` address; recorded in the brief |

Statuses in the controller remain at **LOCALLY_VERIFIED** / **IMPLEMENTED, unverified on hosted**, nothing is raised to a hosted-verified state.

## 5. External checks still needed (none was run; each needs network or an account)
`origin` is `https://github.com/RejiKumar/Wonderiva.git`. Commands use the GitHub CLI and are read-only unless stated. **Run them, or authorise me to, before pushing.**

1. **Remote branch history.** Local knowledge is only the last fetch: `origin/main` was `14e9870` ("Record the passing CI run for f3e1105 and close R-20"), `master` is 9 ahead and 0 behind it. The remote may have moved.
   - `git ls-remote --heads origin` (read-only, no local change)
   - after approval to fetch: `git fetch origin` then `git rev-list --left-right --count master...origin/main` (expect `9 0`) and `git merge-base master origin/main`.
   - **Target branch:** `master` is configured to track `origin/main` (`branch.master.merge = refs/heads/main`), so a plain `git push` would update `main`. Decide explicitly: push to a **new branch** first (for example `git push origin master:rc1-candidate`) so CI runs without touching `main`, then open a pull request.
2. **Linux CI.** `.github/workflows/ci.yml` runs on **every push and pull request**: `npm ci`, `npm run check`, build, weight, `npx playwright install --with-deps chromium firefox webkit`, `npm run test:e2e` on `ubuntu-latest`, Node 24 (local Node is 24.13.1). No job timeout is set (platform default). Expect the e2e step to take roughly the local 57 minutes, perhaps more on a shared runner. After pushing: `gh run list --branch <branch> --limit 3`, `gh run watch <id>`; record the commit hash, the run URL, pass or fail, and the skip count (expect 6). Known unknowns on Linux: the WebKit stalls (R-35, R-51) were seen on Windows; no Linux e2e result exists for this tree.
3. **Repository visibility.** `gh repo view RejiKumar/Wonderiva --json visibility,isPrivate,url,defaultBranchRef`. If public, everyone can read `docs/` and `specs/` (they name the staging project ref and the Supabase table design, never a key) and the unpushed history.
4. **Secret scanning.** Local part is done: a pattern scan of the working tree and of all 24 commits found only invented test values (`sb_secret_InventedForTests…`) and nothing else. Remote part: `gh api repos/RejiKumar/Wonderiva --jq '.security_and_analysis'` (needs admin rights) or Settings, Code security: secret scanning and **push protection** on. A dedicated scanner over the full history is a stronger check than the pattern scan.
5. **Automatic deployment status.** Local facts: the workflow has **no deploy step**; the repository holds no Netlify, Vercel, Cloudflare, Firebase or Render configuration; `apps/web/public/_headers` and `_redirects` exist, which suggests a host that reads them. Remote checks, because a **connected integration can act on a push without any file in the repository**:
   - Hosting provider dashboard: is a project connected to this repository, and which branch is the production branch?
   - `gh api repos/RejiKumar/Wonderiva/hooks`, `.../deployments`, `.../environments`, and the installed GitHub Apps list (account Settings, Applications).
   - **Supabase dashboard, Integrations, GitHub (and Branching): if connected, a push of `supabase/migrations/` or `supabase/functions/` could apply migrations or deploy `delete-account` automatically.** The nine unpushed commits already contain migration 9 and this tree changes `delete-account`. Confirm it is **not** connected to this repository, or accept consciously that it is.
   - Repository secrets and variables, names only: `gh api repos/RejiKumar/Wonderiva/actions/secrets --jq '.secrets[].name'`.
6. **Branch protection and who can push** (not asked, but decides whether step 1 can reach `main`): `gh api repos/RejiKumar/Wonderiva/branches/main/protection`.

## 6. What comes after the push (not part of this gate)
GATE B: apply migrations 1 to 9 to `wonder-staging` and run the checks; GATE C: Auth settings and e-mail; GATE D: deploy `delete-account` to staging and verify the **(verify)** items; GATE E: production prerequisites. Each is its own approval, in `docs/release-runbook.md` and `approval-register.md`.

## 7. Decisions needed from you now
1. GATE A: commit, as one commit or five; and which branch to push to.
2. The six decisions in `product-owner-decision-brief.md` (D-067 with its refinement, D-069, D-070, PD-10, PD-11, SD-1). None blocks a push of the current tree except D-070 if you do not want the old function behaviour on staging, and PD-10 if you want the sentence on `/parent` before staging users see it.
3. Permission for the external checks in section 5, and for any `fetch`.

## Appendix A: files per proposed commit (120 files in the tree, by path rules)

### C1 Account language reliability and accessibility (53 files)
- `apps/web/playwright.config.ts`
- `apps/web/src/auth/AuthContext.tsx`
- `apps/web/src/components/LanguageNotice.tsx`
- `apps/web/src/components/useFocusKeptClear.ts`
- `apps/web/src/components/useHeldChoice.ts`
- `apps/web/src/i18n/accountLanguage.tsx`
- `apps/web/src/i18n/bundles.test.ts`
- `apps/web/src/i18n/bundles.ts`
- `apps/web/src/i18n/controller.test.ts`
- `apps/web/src/i18n/controller.ts`
- `apps/web/src/i18n/index.ts`
- `apps/web/src/i18n/languageSwitch.test.tsx`
- `apps/web/src/i18n/locales/ar/common.json`
- `apps/web/src/i18n/locales/en/common.json`
- `apps/web/src/i18n/locales/es/common.json`
- `apps/web/src/i18n/locales/fr/common.json`
- `apps/web/src/i18n/locales/hi/common.json`
- `apps/web/src/i18n/locales/ja/common.json`
- `apps/web/src/i18n/locales/ml/common.json`
- `apps/web/src/i18n/locales/ta/common.json`
- `apps/web/src/i18n/locales/zh/common.json`
- `apps/web/src/layout/InterfaceLanguageSelect.test.tsx`
- `apps/web/src/layout/InterfaceLanguageSelect.tsx`
- `apps/web/src/layout/Layout.test.tsx`
- `apps/web/src/layout/Layout.tsx`
- `apps/web/src/layout/useStickyHeader.test.tsx`
- `apps/web/src/layout/useStickyHeader.ts`
- `apps/web/src/lib/auth.test.ts`
- `apps/web/src/lib/auth.ts`
- `apps/web/src/routes/ParentArea.tsx`
- `apps/web/src/routes/accountSelector.test.tsx`
- `apps/web/src/routes/languageLeaving.test.tsx`
- `apps/web/src/routes/languageOverlap.test.tsx`
- `apps/web/src/routes/languageRecovery.test.tsx`
- `apps/web/src/routes/languageSave.test.tsx`
- `apps/web/src/styles/wonderiva.css`
- `apps/web/src/test/bundles.ts`
- `apps/web/src/test/fakes.ts`
- `apps/web/tests/db/migrationRecovery.test.ts`
- `apps/web/tests/db/releaseOrder.test.ts`
- `apps/web/tests/db/saveOrder.test.ts`
- `apps/web/tests/e2e/a11y-focus.spec.ts`
- `apps/web/tests/e2e/a11y-keyboard.spec.ts`
- `apps/web/tests/e2e/a11y-reflow.spec.ts`
- `apps/web/tests/e2e/a11y.ts`
- `apps/web/tests/e2e/account-i18n.spec.ts`
- `apps/web/tests/e2e/keyboard.spec.ts`
- `apps/web/tests/e2e/language-recovery.spec.ts`
- `apps/web/tests/e2e/language.ts`
- `apps/web/tests/e2e/notice-focus.spec.ts`
- `apps/web/tests/e2e/saved-language.spec.ts`
- `docs/accessibility-testing.md`
- `docs/localization.md`

### C2 Release build, reference data and runbooks (32 files)
- `apps/web/.env.example`
- `apps/web/package.json`
- `apps/web/scripts/build-info.d.mts`
- `apps/web/scripts/build-info.mjs`
- `apps/web/scripts/measure-weight.mjs`
- `apps/web/scripts/release-build.mjs`
- `apps/web/scripts/release-env.d.mts`
- `apps/web/scripts/release-env.mjs`
- `apps/web/scripts/verify-bundle.d.mts`
- `apps/web/scripts/verify-bundle.mjs`
- `apps/web/tests/db/maintenanceSql.test.ts`
- `apps/web/tests/db/referenceData.test.ts`
- `apps/web/tests/db/runners.ts`
- `apps/web/tests/release/buildEnv.test.ts`
- `apps/web/tests/release/faults.mjs`
- `apps/web/tests/release/harness.ts`
- `apps/web/tests/release/migrationGate.test.ts`
- `apps/web/tests/release/releaseBuild.test.ts`
- `apps/web/tests/release/releaseEnv.test.ts`
- `apps/web/tests/release/releaseSafety.test.ts`
- `apps/web/vite.config.ts`
- `apps/web/vitest.release.config.ts`
- `docs/deployment.md`
- `docs/reference-data.md`
- `docs/release-runbook.md`
- `docs/rollback-and-recovery.md`
- `docs/security.md`
- `docs/setup.md`
- `docs/staging-checklist.md`
- `package.json`
- `scripts/staging-preflight.mjs`
- `supabase/reference/production-reference-data.sql`

### C3 delete-account hardening (4 files)
- `apps/web/src/deleteAccountFunction.test.ts`
- `supabase/config.jsonc`
- `supabase/functions/delete-account/handler.ts`
- `supabase/functions/delete-account/index.ts`

### C4 Staff content controls (11 files)
- `apps/web/src/content/admin.ts`
- `apps/web/src/content/adminMeta.test.ts`
- `apps/web/src/content/localRepository.ts`
- `apps/web/src/content/supabaseAdmin.test.ts`
- `apps/web/src/content/supabaseAdmin.ts`
- `apps/web/src/pages/Admin.tsx`
- `apps/web/src/pages/AdminDetails.tsx`
- `apps/web/src/pages/adminDetails.test.tsx`
- `apps/web/src/state/useAdminLists.ts`
- `apps/web/tests/db/staffMeta.test.ts`
- `apps/web/tests/e2e/journeys.spec.ts`

### C5 Governance records (20 files)
- `CHANGELOG.md`
- `docs/api-and-database.md`
- `docs/known-limitations.md`
- `docs/staff-games-security-decision.md`
- `docs/staging-acceptance-report.md`
- `docs/verification-report.md`
- `specs/01-requirements/requirements.md`
- `specs/04-features/features.md`
- `specs/05-implementation/execution-controller.md`
- `specs/05-implementation/milestone-language-reliability.md`
- `specs/05-implementation/traceability.md`
- `specs/06-quality/test-strategy.md`
- `specs/07-governance/approval-register.md`
- `specs/07-governance/child-profile-decision.md`
- `specs/07-governance/decision-log.md`
- `specs/07-governance/pre-push-approval-package.md`
- `specs/07-governance/pre-push-safety-audit.md`
- `specs/07-governance/product-owner-approval-report.md`
- `specs/07-governance/product-owner-decision-brief.md`
- `specs/07-governance/risk-register.md`

`apps/web/src/i18n/locales/en/common.json` is listed under C1 but its two hunks (language strings; `admin.*` strings of the staff controls) must be split: C1 takes the first, C4 the second.


## 8. Update after the owner's decisions (2026-12-09, later)
- **Decisions recorded** (decision log D-071 to D-077, approval register, controller, traceability): D-067 (with SVG refused in bucket addresses), D-069, D-070, PD-10 (list only), PD-11 (no upload), SD-1 option A as reviewed SQL only; GATE A terms (one commit, branch `wonder/rc1-pre-staging`, conditional push).
- **Code change:** a media bucket address ending in `.svg` is refused (D-071), red then green; the staff message now says which types each source takes. Site paths may still be SVG. Reading of the approval is recorded in D-071.
- **SD-1 SQL reviewed:** `tests/db/gameKindProposal.test.ts` extracts the grant and rollback from the record and runs them on migrations 1 to 9 (both baselines): 9 tests pass; with the grant widened to table level, 7 of 9 fail. No migration file 10, no control, nothing applied.
- **Results on this tree** (clean LF clone, `CI=1`): `npm run check` exit 0 (unit **595**, database **499**, release **136**); J9 and J9b on all three engines pass (6 of 6). The full e2e of §2 was run before this change; the change touches only the staff details rule, covered by J9/J9b, and the full suite runs on Linux CI.
- **Remote, read-only (authorised):** `git fetch --no-tags origin`: the remote has one branch, `main` at `14e9870`; `master` is 9 ahead, 0 behind; no `wonder/*` branch exists. The repository is **private** (the unauthenticated API answers 404 while an authenticated fetch works). **Not established:** secret scanning and push protection, branch protection and rulesets, workflow permissions and secrets, webhooks and installed apps, hosting and Supabase integrations; they need an authenticated GitHub API or the web settings, and the one stored credential is Git's own, which this session was not allowed to reuse for API calls.
- **Evidence on automatic deployment (not proof):** the repository has no deploy step and no hosting configuration; the records name no hosting provider; the staging dry run of 2026-11-27 still listed pending migrations although migration files were already on `origin/main`, and `delete-account` was on `main` but never deployed, so a push to `main` did not apply migrations or deploy the function. Nothing shows what a push of a **new branch** does to a hosting provider's preview builds or to Supabase Branching.
- **Push:** conditional on every check passing. They did not all pass (the items above are unknown), so **the branch was not pushed**.
