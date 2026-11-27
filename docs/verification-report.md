# Verification report (2026-11-25, local only)

> Superseded for current numbers by `docs/staging-acceptance-report.md` §L (language reliability, 2026-11-27: 329 unit, 313 DB, Chromium 214, Firefox 57, WebKit 55 + 2 skipped; 245,513 B first load; one earlier run had 2 intermittent WebKit failures, R-23). The tables below are the 2026-11-25 record.

All results below were produced in this working tree; nothing was run against hosted infrastructure.

| Check | Command | Result |
|---|---|---|
| Lint + format | `npm run lint` | 0 errors, 5 warnings (react-refresh) |
| Typecheck | `npm run typecheck` | clean |
| Token gate | `npm run tokens` | pass |
| Unit/component | `npm test` | 173 passed (21 files). Flaky route test mitigated (async query timeout 5 s); passed on repeated runs |
| Database (real SQL + RLS, PGlite) | `npm run test:db` | 34 passed |
| Playwright, Chromium (full, final) | `npx playwright test --project=chromium` | **135 passed, 0 failed** (6.2 min) — includes responsive, bidi, keyboard, SEO, axe, signed-in grown-up area |
| Playwright, Firefox (journeys, keyboard, bidi) | `--project=firefox` | 19 passed |
| Playwright, WebKit (same specs) | `--project=webkit` | 16 passed, 2 skipped (no WebAudio / Tab-to-links in this engine), 1 flaky under load (J9 passed alone) |
| Production build + weight | `npm run build -w apps/web && npm run weight -w apps/web` | first load 241,154 B / 256,000 B (gzip) |
| Responsive audit | `responsive.spec.ts` | 10 routes × en/ar/ta × 360/768/1280: no horizontal overflow, no control < 44 px |
| Accessibility (axe WCAG 2.2 A/AA) | `audits.spec.ts` | no violations on audited states |
| Slow network | `slow-network.spec.ts` | app shell visible in 8.4 s at 400 kbps/400 ms latency (e2e build) |
| Dependencies | `npm audit` | runtime: none; 4 moderate dev/build-time, accepted (R-12) |

## Incident found during verification
Running `npm run build` while the e2e preview server was serving `apps/web/dist` replaced the e2e bundle with the production bundle and made 72 tests fail ("unconfigured"). Fixed: Playwright now builds and serves `dist-e2e`.

## Could NOT be tested here (not claimed)
- Real Safari (macOS/iOS) — Playwright WebKit only approximates it; no read-aloud/WebAudio in that build.
- Screen readers (NVDA, JAWS, VoiceOver, TalkBack) — none available; axe + keyboard tests only.
- Real mobile devices, real slow-network content latency against a backend.
- Hosted Supabase: auth, storage, delete-account function, CMS roles (see `docs/staging-checklist.md`).
- Production-header enforcement on a live host.

## Defects found and fixed during this round
- Unknown catalogue sections were indexable (soft 404): now `noindex` (found by new `seo.spec.ts`).
- English content in an Arabic page had mis-placed punctuation: content now carries its own `lang`/`dir`.
- Grown-up area used a physical `mr-4` margin (wrong in RTL): now `me-4`.
- Home/search touch targets under 44 px: fixed.
- Older Safari exposes only `webkitAudioContext`: fallback added.
