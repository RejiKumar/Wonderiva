# Changelog

## Unreleased — WONDERIVA foundation (2026-11-25)
### Added
- Specification repository `specs/` (assessment, constitution, requirements, architecture + ADRs, features, design system, test strategy, traceability, decision/risk logs, status).
- Catalogue schema, RLS, workflow + publish validation triggers, multilingual search RPC, storage migration; PGlite-based DB test harness (19 tests).
- 39 sample items across stories, songs, games, discoveries, activities, memories in 9 languages (flagged sample); generated SVG thumbnails.
- App: language-prefixed routes, home with 10 sections, catalogues with filters, story reader (+read-aloud), song player (WebAudio), 3 playable games, explore/country pages, drawing/colouring/story-starter, multilingual search, parents area with gate and device settings, staff CMS with workflow/translations/media.
- i18n for en/ta/ml/hi/ar/es/fr/ja/zh incl. RTL; SEO helpers, sitemap/robots generators, security headers, health file.
- Playwright journeys J1–J12, axe-core a11y audits, responsive, reduced-motion, no-third-party tests.
### Changed
- Product rebranded from Mannvaasam to WONDERIVA (owner-approved). Superseded Mannvaasam tests updated; legacy files left unrouted.
- Fixed: counting-game distractor generator could loop forever at range edges (found by unit test).
