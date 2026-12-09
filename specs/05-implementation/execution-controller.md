# SDD Execution Controller (single authoritative execution record)

Updated: 2026-11-28 (**pre-push review findings corrected and verified locally, not pushed**: `docs/staging-acceptance-report.md` §M; last CI run passed on `14e9870`; **9 migrations**, none applied to a hosted project). Source of truth for requirement state. `requirements.md` defines *what*, `traceability.md` maps *where*, this file records *how far along* and *what evidence exists*.

**Records corrected 2026-11-28 (`milestone-language-reliability.md` §14), state of `47a4e77`:** the "corrected and verified" statement above is overstated: F2 and F3 are open, some breaks would pass the tests (T-1 to T-4), and PD-1 to PD-3 are not approved. R-18 and R-19 are open and unverified in CI and in any hosted environment.

**2026-12-08:** the product owner decided PD-1 to PD-9 (D-054 to D-060; milestone §16). PD-9 is implemented. Everything since `47a4e77` is **uncommitted**, verified locally only (`docs/staging-acceptance-report.md` §P), and not run in CI or against a hosted project. Release gates: migration 9 applied and verified on the target project (PD-4); native review of `nav.applyLanguage` (PD-7). No state below is raised.

**2026-12-09:** product-owner scope clarifications recorded: parent profile editing is an explicit v1 non-goal (D-063, ACC-11); staff category, country, thumbnail edit and age-range edit are confirmed v1 scope (D-065) and are **IMPLEMENTED** in the uncommitted working tree (CMS-1; local verification in `docs/staging-acceptance-report.md` §Q; no state raised until that run is recorded). **Owner decisions of 2026-12-09 (recorded D-071 to D-077):** D-067 (with SVG refused in bucket addresses), D-069 and D-070 approved; PD-10 list-only; PD-11 no upload in v1; SD-1 option A approved as reviewed SQL only (no migration file, nothing applied); GATE A: one commit on `wonder/rc1-pre-staging`, conditional push. **Status words:** *READY FOR STAGING CODE* (local gates green, met) is not *HOSTED STAGING VERIFIED* (nothing has run against a hosted project; not met), see `07-governance/pre-push-approval-package.md` §1. The six decisions are in `07-governance/product-owner-decision-brief.md` (now decided). Open: adding migration 10 and the "Kind of game" control (SD-1 implementation), the `/parent` sentence (PD-10 follow-up), the optional SD-1 hardenings. The pre-push safety audit is `07-governance/pre-push-safety-audit.md`. Nothing committed, pushed, deployed or applied.

## State model
`PROPOSED` → `SPECIFIED` → `APPROVED` → `IMPLEMENTING` → `IMPLEMENTED` → `LOCALLY_VERIFIED` → `STAGING_VERIFIED` → `PRODUCTION_READY`

`PARTIAL` marks a requirement with only part of its scope built; it cannot advance until the rest is built or the requirement is changed.

Rules: a state needs evidence (test name, log or screenshot). Nothing is `STAGING_VERIFIED` until it ran against the hosted staging project; nothing is `PRODUCTION_READY` while legal, licensing, native-translation and hosted verification gates are open. Approval column: `owner` = approved by owner instruction (recorded in `decision-log.md`), `pending` = needs an explicit owner approval. In the register below, Approval `owner` covers the requirement itself, not any remote operation or commit (see `specs/07-governance/approval-register.md`).

## Gates (global, external)
| Gate | Status |
|---|---|
| Remote migrations applied to staging (`wonder-staging`, ref `htvwbvkeeyghsknocxbl`) | **Awaiting owner approval** — **9** migrations in the repository. The preflight on 2026-11-27 listed the first 5; later ones did not exist yet. Remote history empty at that check. No user tables and no buckets as of 2026-11-26 (not re-checked). No hosted check since |
| Brand clearance for WONDER (trademark/domain/app stores) | External — preliminary report only (`docs/brand-clearance-report.md`); legal review required |
| Staging auth/email settings (site URL, redirect URLs, password length, current-password rule) | Awaiting owner approval (external settings change). Read 2026-11-27: Site URL `http://localhost:3000`, allow-list empty, confirmation on (intended), minimum password length 6 (target 8), current password not required (target required) |
| Legal/privacy review, native translation review, media licensing | External, not started |
| Prerender/SSR (ADR-006) | Proposed, awaiting owner approval |
| Commits and CI | `54c9d19`, `56f8eb6`, `ea74541`, `5fcef4a`, `f3e1105`, `14e9870` are on GitHub `main` (2026-11-27). CI **failed** on `5fcef4a` (one test race), fixed in `f3e1105`; **CI passed** on it: run [45978872373](https://github.com/RejiKumar/Wonderiva/actions/runs/45978872373), 224 unit/component, 283 DB, browser 269 passed + 1 skipped (§K). CI also passed on `14e9870` (run [45983392510](https://github.com/RejiKumar/Wonderiva/actions/runs/45983392510): same test counts). Local only, not pushed and **not run in CI**: `d688131`, `da9f600`, `21ce60f`, `81817f4`, `c3b4955`, `bf645ee`, `107ac5e`, `5e85d3e` (§L) and the correction commit after them (§M) |

## Requirement register
Test refs: **U** `apps/web/src/**` · **DB** `apps/web/tests/db` · **E2E** `apps/web/tests/e2e`. Evidence = latest recorded result in `docs/staging-acceptance-report.md` unless noted.

| ID | Spec | State | Implementation | Tests | Deps | Blocker / next | Approval |
|---|---|---|---|---|---|---|---|
| I18N-1 nine languages | requirements, features | LOCALLY_VERIFIED | `i18n/languages.ts`, `locales/*`, `languages` table | U `locales.test.ts` | — | staging: seed `languages` | owner |
| I18N-2 independent axes | features | LOCALLY_VERIFIED | `AppState`, `/:ui` | U `App.test`; E2E J1 | I18N-1 | — | owner |
| I18N-3 RTL + content dir | design | LOCALLY_VERIFIED | `i18n/index.ts` `show`, content `lang`/`dir` | E2E J7, `bidi`, `account-i18n` | I18N-1 | real-device RTL unverified | owner |
| I18N-4 fonts | design | IMPLEMENTED | font stacks; Latin+Tamil bundled | U `locales.test.ts` | — | bundle Noto subsets (size decision) | owner |
| I18N-5 fallback | features | LOCALLY_VERIFIED | `content/localize.ts` | U `content.test`; E2E | — | — | owner |
| I18N-6 translation availability | api-db | LOCALLY_VERIFIED | `content_translations`, CMS coverage | DB; E2E J9 | CAT-1 | native review pending (external) | owner |
| I18N-7 URLs/hreflang/sitemap | features | IMPLEMENTED | `lib/seo.ts`, `gen-sitemap.mjs`, `_redirects` | U `seo.test`; E2E `seo` | — | real domain; ADR-006 prerender | pending (ADR-006) |
| I18N-8 multilingual search | features | LOCALLY_VERIFIED | `search_content` | DB; E2E J5 | CAT-1 | staging check (smoke script) | owner |
| CAT-1..4 content model | api-db | LOCALLY_VERIFIED | migrations 20261125100000/110000/120000 | DB | — | **apply to staging** | owner |
| CAT-3 published-only public | architecture | LOCALLY_VERIFIED | RLS | DB `catalogue`, `authz` | CAT-1 | staging smoke | owner |
| CAT-5 sample flagged | features | LOCALLY_VERIFIED | `seed/catalogue.mjs` | DB | — | replace with licensed content (external) | owner |
| MOD-HOME | features | LOCALLY_VERIFIED | `pages/Home.tsx` | U, E2E, `responsive` | — | — | owner |
| MOD-STORY / MUSIC / GAME / EXPLORE | features | LOCALLY_VERIFIED | `pages/views.tsx`, `games/*`, `Explore.tsx` | E2E J1–J4 (+Firefox/WebKit; engine capability skips) | — | real media (external) | owner |
| MOD-CREATE | features | IMPLEMENTED | `create/Create.tsx` | E2E J11 | — | scope modest | owner |
| MOD-MEMORY | features | IMPLEMENTED | content type + `FactsView` | E2E J10 | — | real content (external) | owner |
| MOD-SEARCH | features | LOCALLY_VERIFIED | `SearchPage.tsx` | E2E J5/J6 | I18N-8 | — | owner |
| MOD-PARENT | features | LOCALLY_VERIFIED | `Parents.tsx`, `/parent` | E2E J8, `account-i18n` | ACC-* | staging verify | owner |
| CMS-1, CMS-2, CMS-4 (and CMS-1 details, D-065 to D-067) | features | LOCALLY_VERIFIED | `Admin.tsx`, workflow trigger | DB; E2E J9 | CAT-1, SEC-1, SEC-8 | staging role test | owner |
| CMS-3 | features | **PARTIAL** | translations, media, featured | DB; E2E J9 | CMS-1, SEC-8 | **categories, countries, cultures management not built; needs a dedicated secure admin workflow (D-019); no client API write** | owner (restriction, 2026-11-27) |
| CMS-5 media storage | api-db | IMPLEMENTED | `…media_storage.sql`, `…hardening.sql` | DB `hardening` (storage stub) | CMS-1 | staging bucket + upload test | owner |
| SEC-1 RLS/authz | security | LOCALLY_VERIFIED | RLS, definer hardening | DB `authz`, `hardening` | — | staging RLS probe | owner |
| SEC-2/6 no trackers/UGC | security | LOCALLY_VERIFIED | — | E2E third-party test | — | — | owner |
| SEC-3/7 gates | security | LOCALLY_VERIFIED | `ParentGate` | E2E J8, `keyboard` | — | — | owner |
| SEC-4 validation | security | LOCALLY_VERIFIED | `content/admin.ts`, DB constraints | U, DB | — | — | owner |
| SEC-5 headers | deployment | IMPLEMENTED | `public/_headers` | U `headers.test` | — | live-host enforcement unverified | owner |
| **SEC-8** least-privilege grants | requirements, api-and-database, ADR-007 | LOCALLY_VERIFIED (new) | `20261127100000_explicit_grants.sql`, `20261127120000_…` | DB `grants.test`, `cleanup.test` on both default-privilege baselines; E2E J9 | SEC-1 | **not applied to staging; real PostgREST behaviour unverified** | owner (2026-11-27 instruction) |
| A11Y-1..4 | design | LOCALLY_VERIFIED | skip link, focus, aria, `lang`/`dir` | E2E `audits` (axe), `keyboard`, `responsive` | — | screen-reader testing (external) **2026-12-02: reviewed `47a4e77` found A4-1 to A4-3 and R-42, R-43; fixes uncommitted, automated checks only (report §O); the state is not raised and no manual check is done.** **2026-12-08: PD-7 (provisional), PD-8 and PD-9 accepted; R-45 (Safari) unverified.** | owner |
| SEO-1 | features | IMPLEMENTED | `lib/seo.ts`, JSON-LD, noindex | U; E2E `seo` | — | ADR-006 | pending |
| NFR-1 budget | requirements | LOCALLY_VERIFIED | code split | `npm run weight` 246,051 / 256,000 B without Supabase variables (local replay, 2026-11-28) | — | — | owner |
| NFR-2 query perf | api-db | IMPLEMENTED | trigram + partial indexes | — | — | not benchmarked | owner |
| NFR-3 slow networks | requirements | IMPLEMENTED | lazy images, PWA shell | E2E `slow-network` (shell ~8.6 s @ 400 kbps) | — | content latency needs staging | owner |
| NFR-4 responsive | design | LOCALLY_VERIFIED | grid/rails, 44 px targets | E2E `responsive` (10 routes × en/ar/ta × 3 widths), `account-narrow` (9 languages × 320/360, 3 engines) | — | — **2026-12-02: A4-1 (header over the whole window at 320×256 and 400% zoom) and sideways scroll on ta/ml pages found and fixed in the uncommitted working tree (report §O); the earlier checks did not cover them.** | owner |
| NFR-6 deploy docs | deployment | IMPLEMENTED | docs, CI, preflight scripts | — | — | staging acceptance | owner |
| **ACC-1** registration + confirmation | requirements §ACC | IMPLEMENTED | `lib/auth.ts` (`emailRedirectTo`), `SignInScreen` | U `auth.test`; DB `authz` (no self-assigned role); E2E `recovery` (mocked auth) | SEC-1 | staging: real email, redirect URL allow-list | owner (2026-11-25 instruction) |
| **ACC-2** sign-in/out/session | requirements §ACC | IMPLEMENTED | `AuthContext`, `lib/supabase.ts` (`persistSession`) | U; E2E (mocked) | — | staging E2E | owner |
| **ACC-3** password recovery | requirements §ACC | LOCALLY_VERIFIED | `AuthContext` (recovery state), `lib/auth.ts`, `SignInScreen`, `routes/ResetPassword.tsx`, route `/parent/reset` | U `auth.test`, `routes/recovery.test`; E2E `recovery.spec` (Back after sign-out, forged/expired/used links, ordinary session refused, valid recovery, 9 languages × mobile/desktop) | ACC-2 | **hosted email delivery, real token validation, redirect allow-list, rate limits NOT verified (staging only)** | owner |
| **ACC-4** language preference | requirements §ACC | LOCALLY_VERIFIED | `ParentArea`, `hardening.sql` | DB `hardening`; U `routes.test`, `parentArea.test`, `languageSave.test`, `savedLanguage.test`, `auth.test`; E2E `account-i18n`, `account-narrow` (2026-11-28: the `account-i18n` Arabic selector case is not evidence, T-3; PD-1 and PD-2 pending) (2026-12-08: PD-1, PD-2, PD-5 accepted; PD-9 implemented, `accountSelector.test`, E2E `a11y-keyboard`.) | I18N-1 | staging | owner |
| **ACC-5** account deletion | requirements §ACC | IMPLEMENTED | edge function `delete-account`, cascades | DB cascade (`authz`, `hardening`); E2E `account-narrow` (confirmation box) | SEC-1 | **hardened and tested locally (D-070, 29 tests); never run under Deno or deployed; deploy to staging needs approval** | owner |
| **I18N-9** reliable language switching | `milestone-language-reliability.md` §5, §12, §13 | IMPLEMENTED (2026-11-28: LOCALLY_VERIFIED withdrawn; A-7 not met in one case, item 6 not met in F3, font and audio/subtitle clauses untested) | `i18n/controller.ts`, `bundles.ts`, `accountLanguage.tsx`, `LanguageNotice.tsx`, `Layout.tsx` | U 7 files incl. `controllerRestore`, `languageOverlap`; E2E `language-switch`, `saved-language`, `pwa` | I18N-1, I18N-3 | CI not run; real devices and screen readers; native review; owner confirmations §13.3 **Open: R-31, R-32, R-33; PD-1, PD-2.** **2026-12-02: F1, F2, F3 and A4-2 fixed in the uncommitted working tree; PD-4 to PD-6 pending; local evidence in report §O; CI not run. State not raised.** **2026-12-08: PD-1 to PD-9 decided; A-8 reworded (PD-6). Gate: migration 9 before release (PD-4); native review (PD-7).** | owner (2026-11-27) |
| **ACC-10** saved language restored | `milestone-language-reliability.md` §6, §12, §13 | LOCALLY_VERIFIED (new) | migration `20261127130000_language_choice.sql`, `lib/auth.ts`, `i18n/accountLanguage.tsx`, `deviceLanguage.ts`, `useStartPageLanguage.ts` | U `auth.test`, `savedLanguage.test`, `languageOverlap.test`; DB `languageChoice.test`, `releaseOrder.test`; E2E `saved-language` (incl. B-6, B-7, B-16) | I18N-9, ACC-4 | **migration not applied; hosted reading and cross-device behaviour unverified**; CI not run; native review **2026-11-28: account-change coverage of C-2 overstated (T-4); F3 affects the read Retry; PD-3 pending.** **2026-12-08: PD-3 and PD-4 accepted; migration 9 must be applied and verified before the new application is released.** | owner (2026-11-27) |
| **ACC-6** localized account messages | requirements §ACC | LOCALLY_VERIFIED (new) | `AuthResult.code`, `lib/authMessage.ts`, `auth.err.*` ×9 | U `auth.test`; E2E `recovery.spec` (text equals each locale's string, no English fallback; Malayalam overflow found and fixed) | I18N-1 | native review of strings | owner |
| **ACC-9** specific localized grown-up messages | requirements §ACC | SPECIFIED | — | — | ACC-6 | **next localization work item**; native review | pending |
| **ACC-7** password change with current password | requirements §ACC | IMPLEMENTED (new) | `routes/ChangePassword.tsx`, `lib/auth.ts` (`changePassword`), `config.jsonc` | U `auth.test`, `configPolicy.test`; E2E `recovery.spec`, `account-i18n` | ACC-2 | **staging `require_current_password` is off; server enforcement unverified**; native review of strings | owner (2026-11-27 instruction) |
| **ACC-8** account rows for existing accounts | requirements §ACC | LOCALLY_VERIFIED (new) | `20261127110000_backfill_parents.sql` | DB `backfill.test` | ACC-1, SEC-8 | **not applied to staging; reading `auth.users` in a hosted migration unverified** | owner (2026-11-27) |

| **AGE-1** age bands 0–3/4–6/7–9/10–12 | requirements §AGE | LOCALLY_VERIFIED (new) | migration `20261126100000_age_bands.sql`, `lib/ageBands.ts`, `Catalogue.tsx`, `Parents.tsx`, `ParentArea.tsx`, `types.ts` | DB `agebands.test` (7); U `types.test`; E2E J13 | CAT-1 | staging apply (5th migration) | owner (2026-11-26 instruction) |
| **BRAND-1** WONDER product identity | `specs/03-design/brand.md` | IMPLEMENTED (product-facing) | locales ×9, `index.html`, manifest, `seo.ts`, JSON-LD, docs | U `locales.test`, `seo.test`; E2E `pwa`, `smoke` | — | brand clearance (external, legal); no logo artwork | owner (working name; clearance pending) |

## Language reliability (implemented locally)
`specs/05-implementation/milestone-language-reliability.md` (R-19, then R-18). Decisions D1–D8 in its §4.1, evidence in its §12, review corrections in its §13. I18N-9 and ACC-10 are LOCALLY_VERIFIED. Open: push and CI, migration 9 on staging, staging checks, R-22, owner confirmations (§13.3, §13.5), native review. **Correction 2026-11-28 (§14):** I18N-9 is no longer recorded as LOCALLY_VERIFIED; F2, F3, the test gaps and PD-1 to PD-3 are also open. R-18 and R-19 stay open, unverified in CI and hosted environments. **2026-12-08:** the owner confirmations of §13.3 are given (PD-1 to PD-3); the acceptances of R-24, R-25 and R-27 (§13.5) are not.

## Next localization work item
ACC-9 (`requirements.md`): specific, localized messages in the grown-up screens, with the six acceptance criteria listed there. Not started.

## Next milestone
Done: local regression (re-run 2026-11-27) → `docs/staging-acceptance-report.md`.

Owner approval status (same numbering as `specs/07-governance/approval-register.md` §A; 2–4, and any push under 8, 9 or 10, are **not approved**):
1. ~~Local commits~~ `54c9d19`, `56f8eb6`, `ea74541`, `5fcef4a`, approved 2026-11-27.
2. Apply the **9** migrations to `wonder-staging` (then run the checks in `docs/staging-checklist.md` §A).
3. Set staging Auth settings: Site URL, redirect allow-list, minimum password length, require current password.
4. Deploy `delete-account` to staging.
5. ~~Push the local commits~~ done 2026-11-27.
6. ~~Commit and push the CI fix, then confirm the CI run~~ done 2026-11-27: `f3e1105`, CI passed.
7. ~~Push the CI closure record~~ done 2026-11-27: `14e9870`, CI passed.
8. ~~Commit the language-reliability planning records~~ done 2026-11-27: `d688131`; push not approved.
9. ~~Implement the milestone with local commits~~ done 2026-11-27; push not approved.
10. Pre-push corrections: local commit instructed 2026-11-28; push not approved.
11. Commit and push the remediation work after `47a4e77` (including the 2026-12-08 changes): **not approved**; uncommitted.
12. Run the production reference-data script on a hosted project: **not approved**.

After 2–4: staging verification of ACC-1..8, ACC-10, CMS-5, SEC-1, SEC-8, I18N-8 using real staging; screenshots; promote states to `STAGING_VERIFIED` with evidence.
