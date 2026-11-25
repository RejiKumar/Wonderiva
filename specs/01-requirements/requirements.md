# WONDERIVA Requirements (PRD + FR + NFR)

Vision: a safe, magical, multilingual universe where children discover stories, songs, games, cultures and creativity. Audiences: children (3–10, no accounts), parents/guardians (accounts), content admins (editor), platform admins (admin).
Priority: P0 launch-critical, P1 important, P2 later. Verification: UT unit, IT integration (DB), CT component, E2E, A11Y, SEC, MAN manual/doc.
Each row: **ID — description. Rationale. Priority. Deps. Acceptance. Verify.**

## Internationalization (I18N)
- **I18N-1** Interface supports en, ta, ml, hi, ar, es, fr, ja, zh; adding a language needs only a locale folder + a row in `languages`. *Global reach.* P0. Acc: language registry in DB and `src/i18n/languages.ts`; test adds a fake language without routing changes. Verify UT/IT.
- **I18N-2** Interface language, content language filter, audio language, subtitle language, country, cultural origin, user region are independent state. *Core principle.* P0. Acc: switching UI to ml keeps content filter `ta`. Verify E2E.
- **I18N-3** RTL (ar) sets `dir=rtl` and `lang`; layout uses logical properties. P0. Verify CT/E2E.
- **I18N-4** Per-language font stacks incl. Tamil, Malayalam, Devanagari, Arabic, CJK. P0. Verify UT.
- **I18N-5** Translation fallback chain: requested → base language → English → original. UI marks fallback. P0. Verify UT/IT.
- **I18N-6** Translation availability tracked per content item per language (`content_translations.status`). P0. Verify IT.
- **I18N-7** Localized URLs `/:ui/…`, hreflang, canonical, localized meta, sitemap. P1. Verify UT/E2E.
- **I18N-8** Multilingual search across localized titles/descriptions regardless of UI language. P0. Verify IT/E2E.

## Content & catalogue (CAT)
- **CAT-1** Content item model with all required fields (id, titles, descriptions, category, type, language, country, culture, age band, duration, thumbnail, media, audio versions, subtitles, topics, status, featured, timestamps). P0. Verify IT.
- **CAT-2** Translations and media versions are child rows, not duplicated items. P0. Verify IT.
- **CAT-3** Public can read only `published` items; drafts/review/archived are staff-only (RLS). P0. Verify IT/SEC.
- **CAT-4** DB constraints, indexes, migrations for all of the above. P0. Verify IT.
- **CAT-5** Sample content flagged `is_sample`, seeded by documented script, original/CC0 only. P0. Verify IT/MAN.

## Modules (MOD)
- **MOD-STORY** Stories: discovery, category/language/age filter, detail, paged text reading, illustrations, audio narration, reading progress (local), related, age badge. P0.
- **MOD-MUSIC** Songs: discovery, audio/video player, playlists (local), lyrics, language versions, repeat, related. P0.
- **MOD-GAME** Games: catalogue, detail, instructions, playable games (memory match, sequence, counting), completion state, local progress, accessible controls. P0.
- **MOD-EXPLORE** Explore: countries, cultures, geography/nature/animals/science/space/festivals/traditions; country pages list related content. P0.
- **MOD-CREATE** Create: drawing canvas (download/save on device), colouring, challenges, crafts, story starter. No upload to server. P1.
- **MOD-MEMORY** Childhood Memories: traditional games, toys, folk songs, traditions, school, grandparents' stories as content type/categories. P0.
- **MOD-SEARCH** Search: multilingual, suggestions, filters (type, language, country, age), sort, empty and error states. P0.
- **MOD-PARENT** Parent: info pages (safety, privacy, how it works), settings (max age band, content-language prefs), account controls (sign-in, delete account). P0.
- **MOD-HOME** Home with 10 sections (hero, stories, songs, games, explore, cultures, memories, create, recommended, recently added). Every nav item resolves to a working page. P0.
Acceptance per module: spec in `04-features/`, working route(s) on real DB data, tests, a11y check.

## CMS
- **CMS-1** Admin area `/admin` (roles editor/admin) to create, edit, list, filter content of all types. P0.
- **CMS-2** Workflow draft → review → published → archived, enforced in DB (transition trigger) and UI. P0.
- **CMS-3** Manage translations (per-language status), media assets/versions, subtitle tracks, categories, countries, cultures, featured flag. P0.
- **CMS-4** Validation: publish blocked without thumbnail, English title and age band. P0.
- **CMS-5** Media in Supabase Storage bucket `media`; URLs recorded in `media_assets`. Hosted storage needs remote credentials. P1.

## Safety, privacy, security (SEC)
- **SEC-1** RLS on every table; roles via `user_roles`; no client trust. P0. Verify IT/SEC.
- **SEC-2** No chat, comments, UGC upload, ads, third-party trackers. Drawings stay on device. P0. Verify SEC review.
- **SEC-3** External links only via parent-gated confirm dialog with `rel=noopener noreferrer`. P0. Verify CT.
- **SEC-4** Input validation on admin forms; DB checks. P0.
- **SEC-5** Security headers + CSP in deploy config; no secrets in repo. P0. Verify MAN.
- **SEC-6** No analytics by default; any future analytics aggregate, opt-in, no IDs. P0.
- **SEC-7** Parent gate (localized arithmetic challenge) before parent settings and external links. P0. Verify CT.

## Accessibility (A11Y)
- **A11Y-1** Keyboard operable, visible focus, landmarks, skip link. P0.
- **A11Y-2** Contrast AA, 200% text resize, child targets ≥44px. P0.
- **A11Y-3** `prefers-reduced-motion` disables decorative animation. P0.
- **A11Y-4** Captions/transcript/lyrics where available; accessible media controls. P0.

## SEO
- **SEO-1** Per-route title/description/canonical/hreflang/JSON-LD client-side; `sitemap.xml` + `robots.txt`. P1. (SPA; prerender recommended post-launch — ADR-005.)

## Non-functional (NFR)
- **NFR-1** First-load JS ≤ 250 KB gzip (budget.json); route-level code splitting. P0. Verify `npm run weight`.
- **NFR-2** Catalogue list query p95 < 300 ms on seed-size data; indexes on filter/search columns. P1.
- **NFR-3** 3G-friendly: lazy images, PWA shell caching. P1.
- **NFR-4** Responsive 360/768/1280 verified by Playwright. P0.
- **NFR-5** Tests: unit, component, DB integration, e2e journeys per `06-quality/test-strategy.md`. P0.
- **NFR-6** Deploy docs, env template, migrations, health check, rollback, runbook. P0.
