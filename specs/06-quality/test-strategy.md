# Test Strategy

| Layer | Tool | Location | Run |
|---|---|---|---|
| Unit (logic, i18n, validation, SEO) | Vitest | `apps/web/src/**/*.test.ts` | `npm test` |
| Component | Vitest + Testing Library (jsdom) | `src/**/*.test.tsx` | `npm test` |
| Database / RLS / workflow / search (real Postgres via PGlite, ADR-003) | Vitest (node) | `apps/web/tests/db` | `npm run test:db -w apps/web` |
| End-to-end journeys, responsive, a11y, RTL | Playwright (chromium) against `vite build --mode e2e` (local data source = real SQL in browser) | `apps/web/tests/e2e` | `npm run test:e2e` |
| Security | RLS tests (DB), CSP/headers review, link-gate component test | DB + CT + `07-governance/security.md` | with above |
| Performance | `npm run weight` budget (≤250 KB gz first load), DB index review | `scripts/measure-weight.mjs` | CI |

## Mandatory E2E journeys (06-quality/e2e-journeys)
J1 Language independence (spec §17 example): UI en → Stories → content language Tamil → open Tamil story → read aloud control present → back → switch UI to Malayalam → content language still Tamil.
J2 Song: open song → play → stop → repeat toggle → add to playlist → playlist shows.
J3 Game: open memory game → start → cards flip; counting game answer feedback.
J4 Explore: Explore → country tile → country page lists content.
J5 Search: search Tamil/Japanese word from English UI → results; nonsense → empty state.
J6 Filter/sort: Songs → category filter reduces results.
J7 Language switch + RTL: switch to Arabic → `html[dir=rtl]`, lang=ar.
J8 Parents: info page visible; gate rejects wrong answer; correct answer reveals settings; max-age hides content.
J9 Admin publish: new draft → add English translation → thumbnail → review → published → appears in public catalogue; publish without translation is rejected.
J9b Admin details: category and country chosen at creation, then age range, category, country and thumbnail edited, saved together and read back; a refused range is explained and nothing is stored (CMS-1). Unit: `adminMeta.test` (age and thumbnail rules), `adminDetails.test` (form loads stored values, sends only changes, refusals, failed save, category/type rule, list failure). DB: `staffMeta.test` (writable columns pinned, one-statement range change, FK and check refusals, non-staff and anonymous, visibility after publish; both default-privilege baselines).
J10 Navigation integrity: every header nav link loads a non-error page.

Language ordering (I18N-9, ACC-10) is tested with downloads and account answers that the test releases: `src/test/bundles.ts` in components, `tests/e2e/language.ts` in browsers (service worker blocked; the offline case is in `pwa.spec`). Overlapping save and download results are covered in `routes/languageOverlap.test.tsx`; a notice that might be removed is asserted again after the page has settled.

Failures are fixed and re-run; remaining blockers are logged in project-status.md.
