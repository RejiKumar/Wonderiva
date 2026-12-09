# Requirements Traceability Matrix

Status key: **V** verified by automated tests · **I** implemented, partly/manually verified · **P** partial · **N** not implemented · **B** blocked on owner/external.
Tests: `U` = `apps/web/src/**` (Vitest), `DB` = `apps/web/tests/db`, `E2E` = `apps/web/tests/e2e`.

| Req | Spec | Architecture / implementation | Test | Status |
|---|---|---|---|---|
| I18N-1 nine languages, extensible | features.md §Routing | `i18n/languages.ts`, `locales/*`, `languages` table | U `locales.test.ts` | V |
| I18N-2 independent axes | features.md §Localization | `AppState.prefs.contentLang`, URL `:ui` | U `App.test.tsx`; E2E J1 | V |
| I18N-3 RTL | design-system | `i18n/index.ts` `show` sets dir/lang | U `App.test.tsx`; E2E J7 | V |
| I18N-4 fonts (Latin+Tamil bundled; others system) | localization.md | `languages.ts` font stacks | U `locales.test.ts` | P (stacks set; Noto fonts not bundled) |
| I18N-5 fallback | features.md | `content/localize.ts` | U `content.test.ts`; E2E | V |
| I18N-6 translation availability | api-and-database.md | `content_translations.status`, CMS coverage | DB; E2E J9 | V |
| I18N-7 localized URLs/hreflang/sitemap | features.md | `lib/seo.ts`, `scripts/gen-sitemap.mjs`, `_redirects`, ADR-006 (proposed) | U `seo.test.ts` | P (client-side only; sitemap from sample; placeholder domain) |
| I18N-8 multilingual search | features.md §Search | `search_content` RPC | DB (ta/ja/ar/hi/zh); E2E J5 | V |
| ACC-1 registration, ACC-2 session | requirements.md §ACC | `lib/auth.ts`, `AuthContext`, `SignInScreen` | U `auth.test.ts`, `configPolicy.test.ts`; E2E `recovery.spec.ts` (simulated auth) | P (hosted auth unverified) |
| ACC-3 password recovery | requirements.md §ACC | `AuthContext` recovery state, `routes/ResetPassword.tsx` | U `auth.test.ts`, `recovery.test.tsx`; E2E `recovery.spec.ts` | P (simulated auth; hosted email and token checks unverified) |
| ACC-7 password change | requirements.md §ACC | `routes/ChangePassword.tsx`, `lib/auth.ts` | U `auth.test.ts`; E2E `recovery.spec.ts`, `account-i18n` | P (server setting not applied to staging) |
| ACC-8 account rows | requirements.md §ACC, api-and-database.md "Account rows" | `migrations/20261127110000_backfill_parents.sql` | DB `backfill.test.ts` (open and revoked baselines) | P (local Postgres only; hosted unverified) |
| ACC-4 language saving, ACC-6 no raw error text | requirements.md §ACC | `lib/auth.ts` (`updateLanguage`), `routes/ParentArea.tsx`, `lib/children.ts`, `lib/authMessage.ts` | U `auth.test.ts`, `parentArea.test.tsx`; E2E `account-narrow` (9 languages × 2 widths × 3 engines) | P (simulated server) (2026-11-28: the `account-i18n` Arabic selector case passes without the selector, T-3) (2026-12-08: PD-1, PD-2, PD-5 approved; PD-9 `components/useHeldChoice.ts`, `ParentArea.tsx`: U `accountSelector.test`, E2E `a11y-keyboard`; local only) |
| I18N-9 reliable language switching (A-1 to A-10) | requirements.md §I18N-9, milestone-language-reliability.md §5, §12 and §13 | `i18n/controller.ts`, `i18n/bundles.ts`, `i18n/accountLanguage.tsx`, `components/LanguageNotice.tsx`, `Layout.tsx`, `App.tsx`, `ParentArea.tsx` | U `controller.test`, `controllerRestore.test`, `languageOverlap.test`, `bundles.test`, `startup.test`, `languageSwitch.test`, `languageSave.test`; E2E `language-switch` (3 engines), `pwa` offline | P (2026-11-28 correction: was recorded V. F2 and F3 open; font and audio/subtitle clauses untested; account-change and kept-language release not guarded, milestone §14. Local; simulated account; CI not run) (2026-12-02: F1 to F3 and the test gaps addressed in the uncommitted working tree: `languageRecovery`, `languageLeaving`, `saveOrder`, `notice-focus`, `language-recovery`; report §O; CI not run) (2026-12-08: PD-1 to PD-6 decided, A-8 reworded; milestone §16; report §P) |
| ACC-10 saved language restored (B-1 to B-17) | requirements.md §ACC-10, milestone-language-reliability.md §6, §12 and §13 | `lib/auth.ts` (`readLanguage`, `chosenLanguage`), `AuthContext`, `i18n/accountLanguage.tsx`, `deviceLanguage.ts`, `useStartPageLanguage.ts`, `App.tsx`, `ParentArea.tsx`, migration `20261127130000` | U `auth.test`, `savedLanguage.test`, `languageOverlap.test`; DB `languageChoice.test`, `releaseOrder.test`; E2E `saved-language` (3 engines) | P (local; simulated account; hosted unverified) (2026-11-28: account change of C-2 not guarded by a test, T-4; PD-3 pending; CI not run) (2026-12-08: PD-3, PD-4 approved; migration 9 is a release prerequisite, `docs/release-runbook.md` §11) |
| ACC-9 specific localized grown-up messages | requirements.md §ACC | — | — | N (next localization work item) |
| ACC-5 deletion function (OPS-7, D-070) | requirements.md | `supabase/functions/delete-account/handler.ts`, `index.ts` | `src/deleteAccountFunction.test.ts` (29 incl. config pins) | V (stand-in clients; not run under Deno) |
| OPS-9 migration statement gate (D-069) | PD-4 | `scripts/release-env.mjs`, `release-build.mjs` | `tests/release/migrationGate.test.ts` | V (attestation, cannot see the project) |
| ACC-5 delete confirmation, NFR-4 grown-up area | requirements.md | `routes/ParentArea.tsx` | E2E `account-narrow.spec.ts` (9 languages × 320/360 px, Chromium, Firefox, WebKit) | V (simulated auth; no real devices) |
| CAT-1..4 content model, constraints, migrations | api-and-database.md | `migrations/` (9 files) | DB | V |
| CAT-3 only published public | architecture.md | RLS policies | DB RLS suite | V |
| CAT-5 sample content flagged | features.md | `supabase/seed/catalogue.mjs` → `seed.sql` | DB | V |
| MOD-HOME | features.md §Home | `pages/Home.tsx` | U `App.test.tsx`; E2E `childhome-critique`, J10 | V |
| MOD-STORY | features.md §Stories | `pages/views.tsx StoryView` | U; E2E J1 | V (read-aloud depends on device voices) |
| MOD-MUSIC | features.md §Songs | `SongView`, `lib/melody.ts` | E2E J2 | V (synthesized audio only) |
| MOD-GAME | features.md §Games | `games/logic.ts`, `games/Games.tsx` | U `logic.test.ts`; E2E J3/J3b | V |
| MOD-EXPLORE | features.md §Explore | `pages/Explore.tsx` | E2E J4 | V |
| MOD-CREATE | features.md §Create | `create/Create.tsx` | E2E J11 | P (modest scope) |
| MOD-MEMORY | features.md §Memories | content type + `FactsView` | E2E J10 | I |
| MOD-SEARCH | features.md §Search | `pages/SearchPage.tsx` | E2E J5, J6 | V |
| MOD-PARENT | features.md §Parents | `pages/Parents.tsx`, `/parent` (localized, privacy disclosure) | E2E J8, `account-i18n` (ar/ta/ja) | V (sign-in verified; signed-in flows only with fake session) |
| CMS-1, CMS-2, CMS-4 | features.md §CMS | `pages/Admin.tsx`, `content/admin.ts`, workflow trigger | DB; U; E2E J9 | V |
| CMS-1 details (category, country, thumbnail edit, age-range edit; D-065, thumbnail by address D-066, address rule D-067 approved with bucket SVG refused, D-071) | features.md §CMS "Details" | `pages/AdminDetails.tsx`, `pages/Admin.tsx`, `content/admin.ts` (`validateMeta`, `isThumbnailUrl`, `MetaPatch`), `content/localRepository.ts`, `content/supabaseAdmin.ts` (`updateMeta`), `state/useAdminLists.ts`, `admin.*` strings (English) | U `adminMeta.test`, `adminDetails.test`; DB `staffMeta.test` (both default-privilege baselines); E2E J9b (3 engines) | Implemented 2026-12-09; verification state in `docs/staging-acceptance-report.md` §Q |
| ACC-11 parent profile editing | requirements §ACC | **explicit v1 non-goal** (D-063); nothing to implement | none | Closed as non-goal |
| ACC-12 / PD-10 child profiles used by the child experience | requirements §ACC; `07-governance/child-profile-decision.md` | listed on `/parent` only (`routes/ParentArea.tsx`, `lib/children.ts`) | U, DB for the list | **Unresolved product decision**, limitation recorded |
| SD-1 staff-created games (game kind) | `docs/staff-games-security-decision.md` | none (option A approved, D-076; no migration file, no control) | `tests/db/gameKindProposal.test.ts` runs the record's exact SQL and rollback on migrations 1 to 9; `staffMeta.test` pins the current absence of the grant | Approved as reviewed SQL; implementation and GATE B pending |
| CMS-3 | features.md §CMS | translations, media, featured flag | DB; E2E J9 | **P** (PARTIAL: no categories, countries or cultures management; needs a dedicated secure admin workflow, D-019) |
| CMS-5 media storage | api-and-database.md | `migrations/…media_storage.sql`, `…hardening.sql` (SVG ban) | DB `hardening.test.ts` (against a storage stub) | P (policy logic tested; real bucket needs hosted Supabase) |
| SEC-1 | security.md | RLS, role-escalation + legacy account isolation, definer search_path | DB `catalogue.test.ts`, `authz.test.ts`, `hardening.test.ts` (313 database tests in total, 2026-11-27) | V (local Postgres only; hosted Supabase unverified) |
| SEC-8 least-privilege grants | requirements.md, api-and-database.md "Privileges", ADR-007 | `migrations/20261127100000_explicit_grants.sql`; `localRepository.ts` applies all migrations | DB `cleanup.test.ts` (removed privileges, edit-time trigger), `grants.test.ts` (open and revoked default privileges, cross-parent, upgrade path), `authz.test.ts`; E2E J9 (staff flow through the grants) | P (local Postgres only; hosted unverified) |
| SEC-2/6 no trackers/UGC | security.md | — | E2E third-party request test | V |
| SEC-3/7 gates | security.md | `ui/ParentGate.tsx` | E2E J8 | V |
| SEC-4 validation | security.md | `content/admin.ts` | U, DB | V |
| SEC-5 headers | deployment.md | `public/_headers` (strict CSP, COOP) | U `headers.test.ts` | P (policy verified statically; enforcement on live host unverified) |
| A11Y-1..4 | design-system.md | skip link, focus, aria, reduced motion, content `lang`/`dir` | E2E `audits.spec.ts` (axe), `keyboard.spec.ts`, `bidi.spec.ts` | V (no screen-reader testing) (2026-12-02: A4-1 to A4-3 found; fixes uncommitted; new E2E `a11y-reflow`, `a11y-focus`, `a11y-keyboard`, `notice-focus`; manual checks not done, `docs/accessibility-testing.md`) (2026-12-08: PD-7 provisional, PD-8, PD-9 approved; U `InterfaceLanguageSelect.test`, `accountSelector.test`, `useStickyHeader.test`; R-45 open) |
| SEO-1 | features.md | `lib/seo.ts`, WebSite + item JSON-LD, og tags, noscript, noindex on soft-404/admin/search | U `seo.test.ts`; E2E `seo.spec.ts` | P (client-rendered only; ADR-006 proposed) |
| NFR-1 budget | requirements.md | code split admin + language bundles | `npm run weight` (246,051 B / 256,000 B, 2026-11-28) | V |
| NFR-2 query perf | api-and-database.md | trigram index on `search_text`, partial indexes | — | I (not benchmarked) |
| NFR-3 slow networks | — | lazy images, PWA shell cache | E2E offline (shell); `slow-network.spec.ts` (shell 8.4 s @ 400 kbps; content latency unverified) | P |
| NFR-4 responsive | design-system.md | CSS grid/rails, 44 px targets | E2E `responsive.spec.ts`: 10 routes × en/ar/ta × 360/768/1280, no overflow, no undersized controls | V (2026-12-02: reflow at 320×256 and 200% text added, `a11y-reflow.spec.ts`) |
| NFR-6 deploy docs | deployment.md | `_headers`, `health.json`, CI | — | I (nothing deployed) |
