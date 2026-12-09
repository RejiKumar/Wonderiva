# WONDER: product-owner approval report (2026-12-08)

**State:** all work is on top of `47a4e77`, **uncommitted and unstaged**. Nothing was committed, pushed, fetched, deployed or migrated, GitHub and Supabase were not contacted, and `.env.local` was not opened. CI, Linux and hosted behaviour are **not** verified.

**What this is ready for:** your approval of the work and, separately, of a commit and push. **It is not ready for a production release** (section 6).

## 1. Decisions closed
| ID | Your decision | Evidence (local, automated) |
|---|---|---|
| PD-1 | Accept: return to the saved language at once after a failed save | `languageOverlap.test`, E2E `saved-language` |
| PD-2 | Accept: "Saving your language…" until the account answers | `languageSave.test`, E2E `saved-language` |
| PD-3 | Accept: keep the earlier language, with a notice, after an early failed choice | `languageOverlap.test`, E2E `saved-language` (B-7) |
| PD-4 | Accept: saves conditional on the choice version. **Migration 9 applied and verified on the target project before the new app is released** | `auth.test`, `languageSave.test`; database `saveOrder`, `releaseOrder`; gate in `docs/release-runbook.md` §11 |
| PD-5 | Accept: a choice stored elsewhere is not overwritten | database `saveOrder` |
| PD-6 | Keep the behaviour; reword A-8 | A-8 reworded (milestone §5); `languageOverlap.test`, E2E `saved-language` "A-8 …" |
| PD-7 | Accept provisionally; native review of `nav.applyLanguage` is a release gate | `InterfaceLanguageSelect.test`, E2E `a11y-keyboard`, `keyboard`. **Gate open: no review recorded** |
| PD-8 | Accept the one-third rule | `useStickyHeader.test`, E2E `a11y-reflow` |
| PD-9 | Accept: same hold-and-confirm on the account selector | **Implemented today**: `useHeldChoice.ts`, `ParentArea.tsx`; `accountSelector.test` (14), E2E `a11y-keyboard`. 11 component and 9 browser cases failed against the old code first |

Recorded as D-054 to D-061 in the decision log and in milestone §16. Migration 9 is a **manual** gate: no script stops a release without it.

**Two readings for you to confirm**
1. PD-7: the review gate is recorded as applying to **production**, so that reviewers can see the string on staging.
2. PD-8: only the one-third rule is recorded as approved. Three changes listed with it (tighter header spacing in narrow windows, a new page shown from its start, long words broken) were not named in your decision. They are in the working tree.

**Found while implementing PD-9**
- **A defect in the header selector I had reported as verified.** In WebKit, after Escape, moving to the same language again offered nothing. Fixed for the keyboard in both selectors.
- **Not settled (R-45):** in real Safari, picking that language by pointer or touch may also do nothing. This can also follow a refused save, which predates this work. It cannot be tested here; manual check K10 in `docs/accessibility-testing.md`.

## 2. Decisions still pending
Not approved, and nothing was decided for you:
- Production domains and e-mail sender configuration.
- Production backup frequency, retention and restore policy.
- Installed-app update prompt (not implemented).
- Production build policy on uncommitted changes. **The release command in the working tree already refuses them**; keep or change that.
- Staging search-engine visibility (nothing in the repository restricts it).
- Any Git commit, push, CI run, deployment, migration or Supabase operation.

Open from earlier:
- Approve the production reference lists; are cultures and topics needed? (R-37)
- Is public sign-up open in production?
- Accept or change R-24 (second account briefly sees the first one's language, longer if reads fail), R-25 (no timeouts) and R-27 (the shown language cannot be saved without choosing another first).
- English chosen before migration 9 is not restored (R-22).
- Should `/parent/reset` report a failed read of the saved language?
- Audio language (A-9 is not met as worded).
- After sign-out, keep the language or return to the browser's?

## 3. Files changed
**Superseded 2026-12-09:** the tree now holds more files than the 98 counted below (staff controls, migration gate, `delete-account` hardening, decision papers); current counts are in `pre-push-approval-package.md` §2. The text below is the 2026-12-08 count.

**98 files** against `47a4e77`: **57 modified, 41 new, 0 deleted, 0 staged.** By kind: 38 application, script and configuration; 36 tests and test helpers; 23 documents and specifications; 1 reference-data SQL. `git status --short` shows 93 lines because two new folders (7 files) are each one line. Full output in the appendix.

The earlier report said 94. Today adds 4: `ParentArea.tsx`, `useHeldChoice.ts`, `accountSelector.test.tsx` and this report. In all, today touched 28 files: 9 code and test files and 19 documents.

## 4. Tests and exact results
Fresh local clone, Windows, `CI=1`, retries 0.

| Command | Exit | Result |
|---|---|---|
| `npm ci --offline --no-audit --no-fund` | 0 | installed |
| `npm run check` | 0 | lint 0 errors, 5 warnings (same as before); format, tokens, types pass; **511** unit and component, **462** database, **120** release tests passed; none skipped |
| `npm run build -w apps/web` | 0 | |
| `npm run weight -w apps/web` | 0 | **248,251 B of 256,000 B** |
| build with dummy secret markers in `.env.local` (scratch copy) | 0 | markers in output: 0 |
| `npm run test:e2e` (42.7 min) | 0 | **790 passed, 6 skipped, 0 failed** (Chromium 370; Firefox 211 + 2 skipped; WebKit 209 + 4 skipped) |

**Skipped:** four cases that pick from an open list (only Chromium can do it: Firefox 2, WebKit 2), and two older WebKit skips (song playback J2, skip link). **Not run:** `npm run test:integration` (needs hosted staging).

After that run only documents changed (the results section, this report, a pointer, and two lines in the execution controller). Details: `docs/staging-acceptance-report.md` §P.

**Update 2026-12-09 (tree of 111 paths, after the staff controls, migration gate and `delete-account` hardening):** `npm run check` 0 (**593** unit, **490** database, **136** release); weight **248,551 B**; `npm run test:e2e` 0 with **793 passed, 6 skipped (the same six), 0 failed** in 57.2 min. Decisions awaiting you: D-067, D-069, D-070, PD-10, PD-11, SD-1. The e2e was rerun on the final code tree: exit 0, 793 passed, 6 skipped, 0 failed (63.5 min). See `specs/07-governance/pre-push-safety-audit.md`, `pre-push-approval-package.md` and `product-owner-decision-brief.md`.

## 5. Review of the changes
This pass was targeted: protected files, configuration, test differences, evidence claims and documents. It was not a line-by-line re-read of all application code.

- **Unchanged:** migrations, the Edge Function, Supabase configuration, CI workflow, bundle budget, dependency lockfile, published static files, lint and type settings. No new grant or policy.
- **Gates:** no existing timeout, retry, worker or skip setting was loosened. `check` now also runs the release tests, and the weight script now fails on a missing build.
- **Tests replaced, not just added:** the one-write-at-a-time cases (PD-4), "does not download it twice" (one further attempt), and the keyboard test that asserted one arrow key changes the language (you approved that one).
- **Scope:** I found no change outside the remediation items and PD-9.

**Corrections to my earlier report**
- It said no timeout changed, but a new accessibility test tripled its own limit (`test.slow()`). Removed; the slowest of those cases took about 55 s here, against 90 s in Chromium. A slower CI runner could exceed that (R-36).
- The new release tests set their own 120 s limits.
- Documents numbered 22 of the 94, not 21.

## 6. Remaining production blockers
| Class | Blocker |
|---|---|
| Product | Domain and hosting (also needed for the committed sitemap) and e-mail sender not decided |
| Product | Backup and restore policy not decided |
| Product | Reference lists not approved; without reference data no content can be created (R-37) |
| Product | No contact address for child-safety reports (R-10); first administrator not named |
| Product | No licensed narration, songs or final artwork; shipped content is sample content (R-04) |
| Engineering | Nothing since `14e9870` has been pushed or run in CI: nine local commits and this uncommitted work |
| Engineering | `delete-account` function: unpinned import, token check not declared, no tests (R-40) |
| Engineering | Safari selector behaviour unverified (R-45) |
| Engineering | Staff-created games are unplayable and the staff form has no category or country control (R-37): blocks only if staff are to publish games |
| Operations | No migration applied to any hosted project, including **migration 9**; hosted sign-in, storage and roles never exercised (R-07) |
| Operations | Staging sign-in and e-mail settings not set; function not deployed; no front-end origin |
| Operations | Backup, restore, rollback and installed-app update never rehearsed on a host (R-39, R-41) |
| Operations | The risk register records a live Supabase key in your local `.env.local` (R-01, High; I did not open the file): confirm it is only a public key, otherwise rotate it |
| Localization | **Native review of `nav.applyLanguage` (release gate, PD-7)** |
| Localization | No translated string has a recorded native review (R-04) |
| Accessibility | No manual check done: screen readers, real zoom, devices, system select lists, contrast over the background (R-43) |
| Legal | Children's privacy review (COPPA, GDPR-K) not done (R-05) |
| Legal | Brand clearance for WONDER; media licensing |

**Also unverified:** Linux; real Safari and devices; saves through the hosted API; the reference-data script on a hosted database; the SQL editor.

## 7. Recommended next milestone: commit, CI, then staging
Each step needs your separate approval.
1. Commit and push (GATE A; the approval package is `pre-push-approval-package.md`, the decisions are in `product-owner-decision-brief.md`). Note that the local `master` is configured to track `origin/main`, so a plain `git push` would push to `main`; confirm the target branch and that nothing deploys automatically from the repository (checks listed in the package §3). Watch run time and the WebKit stall seen once (R-35, R-36).
2. On staging: apply migrations 1 to 9, run and keep the checks, set sign-in and e-mail settings, deploy `delete-account`.
3. Approve the reference lists and load them; make a staging release build; run the account journeys.
4. In parallel: native review of `nav.applyLanguage`, Safari check K10, screen-reader pass, and the legal review.

## Appendix: `git status --short`
```
 M CHANGELOG.md
 M apps/web/.env.example
 M apps/web/package.json
 M apps/web/playwright.config.ts
 M apps/web/scripts/measure-weight.mjs
 M apps/web/src/auth/AuthContext.tsx
 M apps/web/src/components/LanguageNotice.tsx
 M apps/web/src/i18n/accountLanguage.tsx
 M apps/web/src/i18n/bundles.test.ts
 M apps/web/src/i18n/bundles.ts
 M apps/web/src/i18n/controller.test.ts
 M apps/web/src/i18n/controller.ts
 M apps/web/src/i18n/index.ts
 M apps/web/src/i18n/languageSwitch.test.tsx
 M apps/web/src/i18n/locales/ar/common.json
 M apps/web/src/i18n/locales/en/common.json
 M apps/web/src/i18n/locales/es/common.json
 M apps/web/src/i18n/locales/fr/common.json
 M apps/web/src/i18n/locales/hi/common.json
 M apps/web/src/i18n/locales/ja/common.json
 M apps/web/src/i18n/locales/ml/common.json
 M apps/web/src/i18n/locales/ta/common.json
 M apps/web/src/i18n/locales/zh/common.json
 M apps/web/src/layout/Layout.tsx
 M apps/web/src/lib/auth.test.ts
 M apps/web/src/lib/auth.ts
 M apps/web/src/routes/ParentArea.tsx
 M apps/web/src/routes/languageOverlap.test.tsx
 M apps/web/src/routes/languageSave.test.tsx
 M apps/web/src/styles/wonderiva.css
 M apps/web/src/test/bundles.ts
 M apps/web/src/test/fakes.ts
 M apps/web/tests/db/releaseOrder.test.ts
 M apps/web/tests/e2e/account-i18n.spec.ts
 M apps/web/tests/e2e/keyboard.spec.ts
 M apps/web/tests/e2e/language.ts
 M apps/web/tests/e2e/saved-language.spec.ts
 M apps/web/vite.config.ts
 M docs/api-and-database.md
 M docs/deployment.md
 M docs/known-limitations.md
 M docs/localization.md
 M docs/security.md
 M docs/setup.md
 M docs/staging-acceptance-report.md
 M docs/staging-checklist.md
 M docs/verification-report.md
 M package.json
 M scripts/staging-preflight.mjs
 M specs/01-requirements/requirements.md
 M specs/04-features/features.md
 M specs/05-implementation/execution-controller.md
 M specs/05-implementation/milestone-language-reliability.md
 M specs/05-implementation/traceability.md
 M specs/07-governance/approval-register.md
 M specs/07-governance/decision-log.md
 M specs/07-governance/risk-register.md
?? apps/web/scripts/build-info.d.mts
?? apps/web/scripts/build-info.mjs
?? apps/web/scripts/release-build.mjs
?? apps/web/scripts/release-env.d.mts
?? apps/web/scripts/release-env.mjs
?? apps/web/scripts/verify-bundle.d.mts
?? apps/web/scripts/verify-bundle.mjs
?? apps/web/src/components/useFocusKeptClear.ts
?? apps/web/src/components/useHeldChoice.ts
?? apps/web/src/layout/InterfaceLanguageSelect.test.tsx
?? apps/web/src/layout/InterfaceLanguageSelect.tsx
?? apps/web/src/layout/Layout.test.tsx
?? apps/web/src/layout/useStickyHeader.test.tsx
?? apps/web/src/layout/useStickyHeader.ts
?? apps/web/src/routes/accountSelector.test.tsx
?? apps/web/src/routes/languageLeaving.test.tsx
?? apps/web/src/routes/languageRecovery.test.tsx
?? apps/web/tests/db/maintenanceSql.test.ts
?? apps/web/tests/db/migrationRecovery.test.ts
?? apps/web/tests/db/referenceData.test.ts
?? apps/web/tests/db/runners.ts
?? apps/web/tests/db/saveOrder.test.ts
?? apps/web/tests/e2e/a11y-focus.spec.ts
?? apps/web/tests/e2e/a11y-keyboard.spec.ts
?? apps/web/tests/e2e/a11y-reflow.spec.ts
?? apps/web/tests/e2e/a11y.ts
?? apps/web/tests/e2e/language-recovery.spec.ts
?? apps/web/tests/e2e/notice-focus.spec.ts
?? apps/web/tests/release/
?? apps/web/vitest.release.config.ts
?? docs/accessibility-testing.md
?? docs/reference-data.md
?? docs/release-runbook.md
?? docs/rollback-and-recovery.md
?? specs/07-governance/product-owner-approval-report.md
?? supabase/reference/
```

## Appendix: `git diff --stat` (tracked files; the 41 new files are not in it)
```
 CHANGELOG.md                                              |   8 ++
 apps/web/.env.example                                     |   9 +-
 apps/web/package.json                                     |   3 +
 apps/web/playwright.config.ts                             |   4 +-
 apps/web/scripts/measure-weight.mjs                       |  23 +++-
 apps/web/src/auth/AuthContext.tsx                         |  22 +++-
 apps/web/src/components/LanguageNotice.tsx                |  11 +-
 apps/web/src/i18n/accountLanguage.tsx                     | 148 +++++++++++++-----------
 apps/web/src/i18n/bundles.test.ts                         |  44 ++++++++
 apps/web/src/i18n/bundles.ts                              |  13 ++-
 apps/web/src/i18n/controller.test.ts                      | 117 +++++++++++++++++++
 apps/web/src/i18n/controller.ts                           |  67 ++++++++---
 apps/web/src/i18n/index.ts                                |   7 +-
 apps/web/src/i18n/languageSwitch.test.tsx                 |  87 ++++++++++++---
 apps/web/src/i18n/locales/ar/common.json                  |   1 +
 apps/web/src/i18n/locales/en/common.json                  |   1 +
 apps/web/src/i18n/locales/es/common.json                  |   1 +
 apps/web/src/i18n/locales/fr/common.json                  |   1 +
 apps/web/src/i18n/locales/hi/common.json                  |   1 +
 apps/web/src/i18n/locales/ja/common.json                  |   1 +
 apps/web/src/i18n/locales/ml/common.json                  |   1 +
 apps/web/src/i18n/locales/ta/common.json                  |   1 +
 apps/web/src/i18n/locales/zh/common.json                  |   1 +
 apps/web/src/layout/Layout.tsx                            |  41 +++----
 apps/web/src/lib/auth.test.ts                             | 205 +++++++++++++++++++++++++++++++++-
 apps/web/src/lib/auth.ts                                  |  82 ++++++++++++--
 apps/web/src/routes/ParentArea.tsx                        |  57 ++++++----
 apps/web/src/routes/languageOverlap.test.tsx              | 117 +++++++++++++++++++
 apps/web/src/routes/languageSave.test.tsx                 | 161 ++++++++++++++++++++++----
 apps/web/src/styles/wonderiva.css                         |  73 ++++++++++--
 apps/web/src/test/bundles.ts                              |  37 ++++--
 apps/web/src/test/fakes.ts                                |  79 ++++++++++---
 apps/web/tests/db/releaseOrder.test.ts                    |   5 +-
 apps/web/tests/e2e/account-i18n.spec.ts                   |  19 ++--
 apps/web/tests/e2e/keyboard.spec.ts                       |  14 ++-
 apps/web/tests/e2e/language.ts                            |  44 ++++++--
 apps/web/tests/e2e/saved-language.spec.ts                 |  88 +++++++++++++++
 apps/web/vite.config.ts                                   | 143 ++++++++++++++++--------
 docs/api-and-database.md                                  |   2 +
 docs/deployment.md                                        | 198 ++++++++++++++++++++++++++------
 docs/known-limitations.md                                 |  19 +++-
 docs/localization.md                                      |  28 ++++-
 docs/security.md                                          |   9 ++
 docs/setup.md                                             |  25 ++++-
 docs/staging-acceptance-report.md                         |  98 +++++++++++++++-
 docs/staging-checklist.md                                 |  64 +++++++----
 docs/verification-report.md                               |   8 ++
 package.json                                              |   4 +-
 scripts/staging-preflight.mjs                             |  16 ++-
 specs/01-requirements/requirements.md                     |  28 ++++-
 specs/04-features/features.md                             |   4 +-
 specs/05-implementation/execution-controller.md           |  18 ++-
 specs/05-implementation/milestone-language-reliability.md | 132 +++++++++++++++++++---
 specs/05-implementation/traceability.md                   |  10 +-
 specs/07-governance/approval-register.md                  |  25 ++++-
 specs/07-governance/decision-log.md                       |  17 +++
 specs/07-governance/risk-register.md                      |  25 ++++-
 57 files changed, 2062 insertions(+), 405 deletions(-)
```
