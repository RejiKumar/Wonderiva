# Project Status (checkpoint)
Updated: 2026-11-25

## Completed and verified (automated)
- Phase 0–1 specs; DB schema/RLS/workflow/search (19 DB tests); 9-language UI incl. RTL; home + 6 content modules + search + parents + CMS; PWA/SEO helpers; deploy docs.
- Gates: `tsc` clean, ESLint 0 errors, token gate pass, 227 unit/component tests, 19 DB tests, Playwright e2e (journeys J1–J12, axe on 12 page states, responsive 360/768/1280, reduced motion, no third-party requests, PWA/offline shell), first-load 241.5 KB / 256 KB gzip.

## Not done / blocked (see docs/known-limitations.md)
- Remote Supabase never touched (owner decision) → live-project integration, storage bucket, real auth for CMS untested. **B**
- No real media, human-reviewed translations, logo artwork. **B (owner/content)**
- Prerender/SSR for SEO (needs approval, ADR-005). Legal child-privacy review (R-05).
- (resolved D-008) legacy scene/ChildHome code removed.

## Pending owner decisions
1. (done) legacy cleanup.
2. Hosting target, domain, Supabase production plan (costs).
3. Source for real media and native-speaker translation review.
4. Approve prerender/SSR as a major architectural change?

## Next actions
Provision staging Supabase → apply migrations → run integration smoke; replace sample content; native review; legal review; then deployment per docs/deployment.md.

## Pre-production audit log
### M0 (2026-11-25) — audit, read-only
Findings: F-1 legacy `/parent` account stores child nickname+age band server-side (allowed by constitution §3, but routed code is English-only, unaudited for a11y/i18n); F-2 legacy Mannvaasam scene/ChildHome still on disk, unrouted, not imported by live routes (needs owner OK to delete); F-3 `zod` high advisory; F-4 no git commits (no recovery point); F-5 `dev-server.log` untracked/unignored; F-6 CMS gate relies on `user_roles` RLS only — untested against a real Supabase; F-7 `.env.local` holds a real remote key (git-ignored).
Verified: production build contains no PGlite/local data source.
### M1 (partial)
Done: F-3 (`npm audit fix`; 4 moderate remain, all build-time via workbox/glob), F-5 (.gitignore). Gates re-run green: tsc, 227 unit, build, weight 241.6 KB/256 KB.

### M1/M2/M3 (2026-11-25) done
- Commits: 546c248 baseline; legacy removal + authz tests + CSP. Legacy scene/ChildHome/ObjectTile/Toast removed (import graph proved unused).
- DB: 34 tests incl. role escalation, non-staff CMS writes, parent/child isolation, nickname/age constraints, cascade delete, SECURITY DEFINER search_path.
- Security headers tightened + `headers.test.ts`. Privacy page discloses grown-up account data (9 languages).
- Grown-up account localized (9 languages, RTL verified); fixed /parent ignoring browser language.
- Test fix: J5 no longer depends on result order (seed ids random).
- Gates: tsc clean, lint 0 errors, 173 unit, 34 DB, e2e 112 (J5 fixed after run).

### M4–M8 local work (2026-11-25) — see docs/verification-report.md and progress-log.md
- Done: responsive/RTL/Tamil audits (no overflow, 44 px targets), content `lang`/`dir` fix, signed-in grown-up area verified in ar/ta (physical `mr-4` → `me-4`), keyboard tests, Firefox + WebKit runs, slow-network measurement, translation review sheets (2,456 rows, none approved), content/legal readiness pack, ADR-006 (proposed), staging checklist + smoke script, CI installs Firefox/WebKit.
- Blocked/external: hosted Supabase verification, native translation review, media licensing, legal review, real-domain sitemap, prerender approval (ADR-006), screen-reader testing, real Safari/devices.
