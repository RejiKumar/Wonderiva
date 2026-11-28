# Changelog

## Unreleased — language corrections (2026-11-28)
- Fixed: after a failed save, the account area could keep an unsaved language, or drop a failed choice without saying so; putting the saved language back no longer removes a newer failure notice.
- Fixed: a download ending just after the account area was left, or during sign-out, could still take over the screen and be saved.
- Added: "Saving your language…" until the account confirms a choice.
- Fixed: Try again keeps keyboard focus; moving the start page to the saved language no longer moves focus; the account language selector has an accessible name.
- Docs: migration 9 must be applied strictly before the app that reads its column; rollback order.

## Unreleased — saved language (2026-11-27)
- Added: the grown-up's saved interface language is restored on the account screens and at the start page, on any device; a failed read is reported with Retry; a code-only device copy is removed at sign-out.
- Added migration `20261127130000_language_choice.sql` (9th): records when the interface language was chosen; no existing value changes (not applied to any hosted project).

## Unreleased — reliable language switching (2026-11-27)
- Fixed: a slow language download could replace a later choice; the account area could report "saved" for a language the account did not hold.
- Added: a notice with Try again and Reload page when a language cannot be downloaded; the selector shows a download in progress.
- Changed: the grown-up area saves a language after it is shown, one write at a time.

## Unreleased — CI fix (2026-11-27)
- Tests: the interface-language test waits for the new language to be applied, fixing a race that failed CI. No application change.

## Unreleased — readiness fixes (2026-11-27)
- Added migration `20261127110000_backfill_parents.sql` (7th): accounts that existed before the schema can use the grown-up area (not applied to any hosted project).
- Fixed: the account-deletion placeholder was cut off in Tamil and Malayalam on narrow screens; it now shows the word to type.
- Added migration `20261127120000_grant_cleanup_and_translation_time.sql` (8th): signed-in language read, API content deletion and client timestamp writes removed; the database keeps translation edit times (not applied to any hosted project).
- Fixed: saving a language could report nothing wrong when no account row changed; the selector could show the wrong language; raw database error text appeared in the grown-up area.
- Tests: narrow-screen grown-up area in Chromium, Firefox and WebKit.

## Unreleased — least-privilege grants (2026-11-27)
- Added migration `20261127100000_explicit_grants.sql` (6th): the app works on projects without default table grants; write access narrowed to the columns the app uses (not applied to any hosted project).
- Fixed: Malayalam buttons in the grown-up area were clipped and widened the page on narrow screens.
- Tests: authorization matrix on two privilege baselines; the admin browser test waits for the data to be ready.

## Unreleased — password security (2026-11-27)
- Fixed: the reset form could return with browser Back after signing out, and was offered to any signed-in session.
- Added: change password in the grown-up area, requiring the current password.
- Intended Auth settings declared: 8-character minimum, email confirmation on, current password required (not yet applied to any hosted project).

## Unreleased — WONDER (2026-11-26): rebrand from WONDERIVA (product-facing), age bands, account recovery
- Product renamed WONDER (working name, clearance pending); technical identifiers unchanged. Age bands 0–3/4–6/7–9/10–12 (migration `20261126100000`). Password recovery (`/parent/reset`), localized auth messages.

## Foundation — originally named WONDERIVA (2026-11-25)
### Added
- Specification repository `specs/` (assessment, constitution, requirements, architecture + ADRs, features, design system, test strategy, traceability, decision/risk logs, status).
- Catalogue schema, RLS, workflow + publish validation triggers, multilingual search RPC, storage migration; PGlite-based DB test harness (19 tests).
- 39 sample items across stories, songs, games, discoveries, activities, memories in 9 languages (flagged sample); generated SVG thumbnails.
- App: language-prefixed routes, home with 10 sections, catalogues with filters, story reader (+read-aloud), song player (WebAudio), 3 playable games, explore/country pages, drawing/colouring/story-starter, multilingual search, parents area with gate and device settings, staff CMS with workflow/translations/media.
- i18n for en/ta/ml/hi/ar/es/fr/ja/zh incl. RTL; SEO helpers, sitemap/robots generators, security headers, health file.
- Playwright journeys J1–J12, axe-core a11y audits, responsive, reduced-motion, no-third-party tests.
### Security / privacy
- Authorization DB tests, tighter CSP, privacy disclosure for grown-up account data, `zod` advisory fixed.
### Changed
- Product rebranded from Mannvaasam to WONDERIVA (owner-approved). Superseded Mannvaasam tests updated; legacy scene/ChildHome code removed (D-008); grown-up account localized.
- Fixed: counting-game distractor generator could loop forever at range edges (found by unit test).
