# Risk Register
| ID | Risk | Sev | Mitigation | Status |
|---|---|---|---|---|
| R-01 | Live Supabase key in .env.local | High | gitignored; local DB only | Open |
| R-02 | No git history | Med | local commits made (owner authorized 2026-11-25); pushed to GitHub `main` up to `f3e1105` (2026-11-27) | Mitigated |
| R-03 | Legacy constraint conflict | Low | D-004 | Closed |
| R-04 | No real media/narration/translation professionals | High | sample content flagged; translations need human review before launch | Open |
| R-05 | COPPA/GDPR-K legal review not performed | High | needs counsel; data-minimal design | Open |
| R-06 | Offline/CDN/Domain/Hosting unknown | Med | documented as external dependencies | Open |
| R-07 | Hosted Supabase path (auth, storage bucket, delete-account function, CMS roles) never exercised | High | local PGlite RLS tests (34); `scripts/staging-smoke.mjs` + `docs/staging-checklist.md` ready for a staging project | Open (external) |
| R-08 | Non-Latin/Tamil fonts not bundled; rendering varies by device | Med | system font stacks; bundling decision in `docs/content-readiness.md` | Open |
| R-09 | SPA-only SEO: weak non-Google indexing, no rich previews | Med | ADR-006 proposes prerender; awaiting approval | Open |
| R-10 | No published takedown/contact route for child-safety reports | Med | needs owner-supplied contact; process in `docs/content-readiness.md` §4 | Open |
| R-11 | Slow-network content latency unmeasured against real backend | Low | shell load measured under throttling (8.4 s @ 400 kbps, e2e build); content needs staging | Open |
| R-12 | 4 moderate npm advisories (glob/minimatch via vite-plugin-pwa → workbox-build) | Low | Build-time only (runs on our own file tree in CI/dev; nothing ships to users). The only `npm audit fix --force` path downgrades vite-plugin-pwa to 1.1.0, incompatible with Vite 8 — not applied. Re-check when workbox-build updates. | Accepted (2026-11-25) |
| R-13 | WebKit admin test lost a typed slug once (2026-11-27) | Low | Trigger identified (typing while the in-browser database blocked the page); engine mechanism not established and not reproduced. Test now waits for the data-ready signal and checks field values. Local data source only | Monitoring |
| R-14 | The placeholder in the account-deletion box ("type DELETE") is cut off on narrow screens: Tamil at 320 and 360 px, Malayalam at 320 px (also 360 px in Firefox) | Low | The visible label above the box shows the same text in full. Fix: shorter placeholder or none. Measured 2026-11-27 | Fixed 2026-11-27 (D-021) |
| R-15 | An account created before migration 1 gets no `parents` row, so it cannot add child profiles | Med | Migration 7 backfills the rows (ACC-8), tested locally; hosted behaviour unverified | Fixed in the repository 2026-11-27; not applied to any hosted project |
| R-16 | The deployed app never updated `content_translations.updated_at` | Low | Database trigger (D-022, D-023); earlier times are not corrected | Fixed in the repository 2026-11-27; not applied |
| R-17 | Grown-up screens showed raw database text, and a language save that changed nothing reported success | Low | Raw text removed and the save is confirmed (D-024, D-025). Some messages are still English text written by the app (nickname validation, duplicate nickname, not-connected notice): ACC-9 | Partly fixed; localization open |
| R-18 | The language saved on the account is never read back, so a later visit or another device uses the browser language | Low | Found 2026-11-27 while fixing the save. Needs a read on sign-in with its own acceptance test | Open |
| R-19 | A slow earlier interface-language load can override a later choice (I18N-2, I18N-3) | Low | Found 2026-11-27. **Reproduced at loader level only:** with the Malayalam bundle delayed, `loadLanguage('ml')` then `loadLanguage('en')` ends in `ml`. **Inferred from code, not reproduced in the interface:** choosing a second language while the first is downloading would leave the interface in the first, with the address and selector showing the second. `loadLanguage` should apply only the latest request, with a test | Open |
| R-20 | CI failed on `fca10f8` and `5fcef4a`: a test read `<html lang>` before the lazy language bundle had arrived, so later CI steps never ran | Med | Test waits for the switch (D-026); reproduced and verified locally, then CI run 45978872373 passed on `f3e1105` (`docs/staging-acceptance-report.md` §K) | Closed 2026-11-27 |
