# WONDER Requirements (PRD + FR + NFR)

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
- **I18N-9** Reliable interface-language switching. P0. Deps I18N-2, I18N-3. Verify UT, CT, E2E (three engines). One controller owns the interface language. Acceptance (detail in `05-implementation/milestone-language-reliability.md` §5):
  1. The most recent request wins, whatever order downloads finish in; a superseded request has no effect.
  2. While a language downloads, the previous one stays complete and the selector shows the choice, marked busy.
  3. If the download fails, the address keeps the chosen language, the text, selector, `lang`, `dir` and font show the language in use, and a localized alert names the failed language with **Try again** and **Reload page**. It stays visible on narrow screens, and no save result or account answer removes it. Try again keeps keyboard focus while it tries, then focus moves to the language selector.
  4. Try again, or choosing the language again, works without a reload once the network is back; choosing another language removes the alert.
  5. Back, forward, route changes and leaving a screen end in the destination's language; no screen changes the language after it has been left; a choice not yet shown when the grown-up area is left is given up.
  6. In the grown-up area a language is saved only after it is shown, one write at a time, never to another account; until the account confirms it the screen says it is saving; "saved" is never shown beside another language; a refused save returns the screen to the saved language, or the fallback when nothing is saved.
  7. Content, audio and subtitle language are unaffected.
  8. Moving `/` to the saved language (ACC-10) does not move keyboard focus.

## Content & catalogue (CAT)
- **CAT-1** Content item model with all required fields (id, titles, descriptions, category, type, language, country, culture, age band, duration, thumbnail, media, audio versions, subtitles, topics, status, featured, timestamps). P0. Verify IT. Translation edit time (`content_translations.updated_at`) is maintained by the database: it moves when the translation's content or status changes and cannot be written by API roles.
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
- **CMS-2** Workflow draft → review → published → archived, enforced in DB (transition trigger) and UI. P0. Content is retired by archiving; there is no delete through the API (D-022).
- **CMS-3** Manage translations (per-language status), media assets/versions, subtitle tracks, categories, countries, cultures, featured flag. P0. *Status 2026-11-27: **PARTIAL** (owner decision D-018, D-019). Translations, media and the featured flag work. Categories, countries and cultures have no admin screen and no API write (SEC-8); they are maintained in the SQL editor. Future management, including role assignment, requires a dedicated, secure administrative workflow that is specified and approved before any privilege is added; the ordinary client API and RLS are not to be loosened for it.*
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
- **SEC-8** Least-privilege database grants. API roles (`public`, `anon`, `authenticated`, `service_role`) hold only the table, column and function privileges listed in `docs/api-and-database.md` "Privileges"; every grant has a stated need. The result is the same whether the project grants new objects to those roles by default or not. A signed-in parent can reach only their own account and child profiles; anonymous visitors read published content only. RLS stays enabled and its policies unchanged. New objects get no API access without a grant. P0. Deps SEC-1. No grant exists without a current need: signed-in users cannot read the language registry (anonymous can, for the smoke check), no API role can delete content items, and no client can write translation edit times. Verify IT (both default-privilege baselines, permitted and denied operations, cross-parent), staging.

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

## Grown-up account (ACC) — added 2026-11-25 on owner instruction (staging integration objective)
- **ACC-1** Registration with email + password; **email confirmation is on**; the confirmation link returns to `/parent`; no privileged role can be self-assigned. *Parents need accounts; children never do.* P0. Deps SEC-1. Acc: sign-up passes `emailRedirectTo`; new `parents` row has no role; `user_roles` insert by a non-admin is rejected; `config.jsonc` declares confirmation on. Verify UT, IT (DB), staging E2E.
- **ACC-2** Sign-in, sign-out and session persistence/refresh; wrong email and wrong password are indistinguishable. P0. Acc: session survives reload; sign-out clears it. Verify UT, E2E, staging.
- **ACC-3** Password recovery: "Forgot password" sends a reset link that lands on `/parent/reset`. The page offers the form **only in the recovery session that link creates**, and does not ask for the old password. An ordinary signed-in session, or a forged, expired or used link, gets no form. Recovery state is held in memory, tied to that user, and ends on sign-out, successful save, any other sign-in, reload, or a back/forward-cache restore; browser Back must not bring the form back without a valid recovery session. The request outcome never reveals whether an account exists; invalid/expired links are reported. P0. Deps ACC-2. Verify UT, CT, E2E, staging E2E.
- **ACC-4** Interface language preference stored on the account (`parents.language`, any supported language), applied immediately, nine languages incl. Arabic RTL; one parent cannot change another's. P1. Verify IT (DB), CT, E2E, staging. The chosen language is shown first and saved after it has loaded (D2, I18N-9); "saved" is shown only after the account row is returned holding the new value; an error or an update that matches no row shows a localized failure and returns to the saved language, or to the fallback when nothing is saved. Until the account answers, the screen says it is saving. A language that fails to load is not saved. The selector shows the choice while it loads, then the language in use.
- **ACC-5** Account deletion removes the auth user, `parents`, `children` and staff roles (cascade); only the caller's own account. P0. Verify IT (DB), staging (edge function). The confirmation asks for the exact word `DELETE`: the translated instruction is in the field label, the placeholder shows only that word, and only an exact match enables deletion. Fits at 320 and 360 px in every language (E2E `account-narrow`, three engines).
- **ACC-6** All account messages (errors, notices, validation) are localized in every supported language via stable result codes. P1. Verify UT, CT. Server, database and library error text is never shown in the grown-up screens.
- **ACC-7** Ordinary password change by a signed-in grown-up, in the account area: **the current password is required**. The app reauthenticates with it before updating and sends it with the update; the Supabase project must also require it (`require_current_password`), because a client-side check can be bypassed. A failed check changes nothing; a rate limit or outage is not reported as a wrong password. P0. Deps ACC-2. Verify UT, E2E, staging.
- **ACC-8** Every live account has a `parents` row, including accounts that existed before the schema was applied. The sign-up trigger covers new accounts; a forward-only migration fills in older ones without changing existing rows, privileges or policies, and without giving API roles a way to insert into `parents`. Soft-deleted accounts get none. P0. Deps ACC-1, SEC-8. Verify IT (fresh project, one run over existing accounts, upgrade from migration 6, cross-parent denial, re-run), staging.
- **ACC-9** *(next localization work item, not built)* Every message in the grown-up screens (`/parent`, sign-in, password reset) is localized and specific. P1. Deps ACC-6. Acceptance:
  1. Nickname required, nickname too long, duplicate nickname and invalid age band return stable codes and show distinct messages from the locale files (today they are English text written by the app).
  2. Loading, adding and removing profiles, saving the language and deleting the account each show their own localized failure (today removal uses the general message).
  3. The "app is not connected" notice on the sign-in screen uses the locale string.
  4. All nine languages have every key, with no English fallback; no server or database text appears.
  5. Tests: a unit test per code; a browser test per language at 320 px comparing the exact locale string, in Chromium, Firefox and WebKit.
  6. A native speaker's review of the new strings (and of those added on 2026-11-27) is recorded.
  Out of scope: the staff content studio, which still shows database messages to staff.
- **ACC-10** The saved interface language is restored. P1. Deps ACC-4, ACC-8, I18N-9. Verify UT, CT, E2E, IT (DB), staging. Acceptance (detail in `05-implementation/milestone-language-reliability.md` §6):
  1. It applies on the grown-up screens and on `/`, on later visits, after reload and on another device; an explicit language in the address wins (D3). The child-area selector never changes it (D4).
  2. "Never chosen" is distinct from chosen English (`parents.language_selected_at`). Without a recorded choice, a non-English value counts as chosen and English counts as unknown: it is not applied and not changed (D5). Unsupported values are ignored. Reading never writes.
  3. Reading never blocks the screen; a choice made meanwhile wins. Writes are sent one at a time.
  4. A failed read is reported in the grown-up area with Retry, with a fallback and no claim of restoration (D7).
  5. The device copy holds only the language code, is validated and is removed at sign-out (D6).
  6. A parent reads and writes only their own value; API roles cannot write the marker. No new grant or policy.
  7. Content, audio and subtitle language are unaffected.

**Password rules (ACC-1, ACC-3, ACC-7):** at least 8 characters at registration, recovery and ordinary change. The app checks this (`PASSWORD_MIN_LENGTH`). The **intended** Supabase Auth settings, declared in `supabase/config.jsonc` and guarded by `configPolicy.test.ts`, are: minimum password length 8, email confirmation on, current password required. Hosted staging (read 2026-11-27) has confirmation on, but length 6 and current-password requirement off.

## Age bands (AGE) — added 2026-11-26 on owner instruction
- **AGE-1** Product age bands are 0–3, 4–6, 7–9 and 10–12. Content keeps a continuous `age_min`/`age_max`; a band matches an item when the ranges **overlap**. The catalogue age filter, the parents' "hide content above" setting (band upper bounds 3/6/9/12) and child profiles (`children.age_range`) use these bands. Existing legacy profile values `4-5` and `6-7` remain valid in the database but are no longer offered. *Age-appropriate experiences.* P0. Deps CAT-1. Acc: filtering by a band never returns an item entirely outside it; invalid bands are rejected by the database. Verify DB (`agebands.test.ts`), UT, E2E J13.
