# Changelog

## Unreleased — release-review remediation (2026-12-01, not committed)
- Changed (tests, owner decision): the recorded-story playback tests in WebKit are their own Playwright project, `webkit-playback`, with one retry (the only retry in the suite); CI names it beside `webkit`. Known limitation 32. Also: the header check that scrolls a focused control from under a sticky header samples the middle of the covered part (it failed on CI's Firefox at the Malayalam stories page), and the keyboard-focus failure message says more.
- Changed (design system, from the Stitch export): the container is 74rem with a page margin of 20px (24px from a tablet up), held in `--wv-container` and `--wv-margin`; radii of 12px, 16px (content cards) and 24px are added to the 6px, 14px and pill ones; the display and headline sizes are 32 to 48px and 28px; the motion durations (150, 200 and 350 ms) and the card easing are tokens and used where they were one-off numbers. The colours and the two fonts already matched, as did the 56px and 44px targets. The body and label sizes are unchanged (the fluid scale is close to Stitch's and changing it risks the nine languages). Checked in Chromium only: unit tests and the layout specs (64).
- Added (D-083): regional prices for a worldwide audience. Two tiers (`standard`, `lower`; a placeholder list of 33 countries) with Stripe prices for each, chosen from the edge's country header or a device-language hint (neither stored nor logged); a `prices` route so the plans screen shows Stripe's own amount and currency, including yen-style currencies; no price is shown or startable until known; `scripts/stripe-test-setup.mjs` makes the four test prices (`--lower-monthly`, `--lower-yearly`). Local-currency prices, tax, local payment methods and the merchant-of-record question are open (D-083). Tested locally with stand-ins only.
- Added (D-082): `scripts/stripe-test-setup.mjs`, one command that makes the Wonder Plus product, its two prices and the customer portal in a Stripe TEST account (dry run by default, `--apply` to make it; refuses a live key; safe to run again). Not run: there is no Stripe account or key yet.
- Added (D-082): real billing through Stripe, built and tested locally only. A `billing` Edge Function (checkout, portal, and a webhook that believes Stripe only on a right, fresh signature and then reads the subscription from Stripe again), billing mode `stripe` in the app, and the grown-up's account read back onto the device. No Stripe account, key or deployment exists; a release build still refuses `VITE_BILLING`. Machine-drafted `plus.manageBilling` and `plus.checkoutError` in nine languages need native review.
- Changed (voice, no recording touched): stories and songs have separate configurations in `scripts/voice-config.mjs` (`STORY_PROFILES` and `SONG_CONFIG`); two candidate story profiles (calm, lively) exist but no category uses them until they have been listened to (`docs/voice-tuning.md`). All 328 recordings stay current.
- Added (D-081): Wonder Plus, a subscription for a children's learning and entertainment catalogue, in TEST billing only. Items are `free` or `premium` (migration 10, `20261219100000_subscriptions.sql`, **not applied to any hosted project**); where billing is on, premium items are shut for a device without a subscription (badge on the card, "ask a grown-up" on the page, no player), and a grown-up starts, cancels and resumes a test subscription in their account area. Children see no prices. A release build always has billing off. No payment provider is connected: that needs owner decisions.
- Added (D-080): songs are now sung. Each song is made by ElevenLabs' music model, one section for each line of the words, so that the line being sung is known and lit (`sing` in `scripts/gen-voice.mjs`); where a language cannot be sung, the words are spoken over the tune as before. Nine new items from the public domain, retold: five of Aesop's fables (the tortoise and the hare, the lion and the mouse, the ant and the grasshopper, the fox and the grapes, the boy who cried wolf) and four traditional rhymes (Twinkle, Twinkle, Little Star; Mary Had a Little Lamb; Row, Row, Row Your Boat; Baa, Baa, Black Sheep), each in English and one more language, in both voices. Their other-language words are machine drafts needing native review. Humpty Dumpty is set aside until credits renew. A recording that fails to play now counts as failed only if playback stops after the browser reports an error (a browser with no sound device, such as a headless Linux Firefox, reports a sound-output error and goes on playing). The generator now keeps its list if a run stops partway (`--adopt` takes in files that were made but never listed).
- Added (D-079): stories and songs play recordings made with neural voices (212 clips: every story page and song in a woman's voice and a man's, `scripts/gen-voice.mjs`, `public/voice/`; a Woman/Man choice sits beside Read aloud and Play and is remembered on the device; new `voice.*` text in nine languages, needing native review; the recordings can be made again with ElevenLabs by setting `ELEVENLABS_API_KEY` in the environment: `node scripts/gen-voice.mjs --provider=elevenlabs`). The committed recordings are the ElevenLabs ones, kept at the speed the voice speaks at (nothing is sped up, slowed or changed in pitch afterwards). In a song, each line is spoken as it is and the tune is slowed to give it room instead of the browser's robotic voice. "Read aloud" reads a whole story page by page and ends at "The end"; a song's words are spoken in rhythm over the tune and the line being sung is lit. Without a recording the browser's voice is used where the device has one for the language, and otherwise the page says so (new `song.noVoice` text in nine languages, needing native review). The read-aloud control is not shown until it is known whether there is a voice, so that it never appears and is taken back.
- Fixed: "Stop" during "Play all", or leaving the page, started the next song in the playlist instead of ending it.
- Fixed: tapping a right answer twice in a counting game counted it twice and skipped a round.
- Fixed: blocks with no space between them on list, search, country, not-found and colouring screens; the brush size slider was too small to tap; long words were cut off in cards.
- Changed (redesign, second pass, 2026-12-16): the language selector sits beside the logo and its "Apply" button is a tick in a reserved place, so the header does not change size while a choice is held; quieter "Sample" badges; more space in the hero and on item pages; chips that only state a fact are compact. Two keyboard tests were updated for the new header order.
- Changed (redesign, 2026-12-16, D-078): the home page keeps six shelves (stories, songs, games, world, memories, create) and no longer repeats "recommended", "recent" or the one-card "cultures"; shelves show whole cards (three, then five) and the start of the next card on a phone; the "Sample" badge sits on the card picture; a richer hero; numbered how-to steps; list and editor side by side on the staff screen; colours for shadows and the hero glow are tokens.
- Fixed: a link styled as a button (the hero "Start exploring") took the paragraph colour, pale on yellow; a new test measures the text colour of every filled button.
- Fixed: a missing item or empty country page put a heading and paragraph inside a `<p>` (invalid HTML, a React hydration warning).
- Fixed: the colour game (Colour Echo) needed two Start presses; it now begins after one, and a journey test (J3c) plays its first round.
- Fixed: `npm run dev` could not load the in-browser database's files (the dev server's file allow-list omitted `node_modules`).
- Tests/CI: accessibility scans wait for page fades to end; WebKit runs alone with one worker in CI; failed CI runs list the failing tests and upload traces.
- Added: staff can set category and country and edit thumbnail address and age range after creation (CMS-1, D-065); thumbnail addresses are limited to this site or the media bucket and image types (D-067); a media bucket address ending in `.svg` is refused because the bucket refuses SVG (D-071).
- Added: `npm run build:release` refuses without `RELEASE_MIGRATIONS_VERIFIED` naming a migration at least as new as the commit's newest (OPS-9, D-069).
- Fixed: the `delete-account` function no longer deletes on a GET with a token, no longer returns internal error text, and its client import is pinned (D-070). Not deployed.
- Fixed: choosing another language and back now retries a language download that never ends, and a later save is no longer held behind one that never ends. Each save writes only over the version it looked up (approved 2026-12-08). Saving needs migration 9, which **must be applied and verified on the target project before this version is released**.
- Fixed: a download ending as the account area is left is no longer shown or saved (completes the entry of 2026-11-28 below, which was only partly true); Retry during a save keeps the chosen language and "Saving your language…".
- Fixed: the language failure notice no longer hides the focused control.
- Fixed: the page header no longer covers the whole window at 320×256 or 400% zoom (it scrolls away when it would take more than a third of the window); sideways scroll on Tamil and Malayalam pages; one arrow key press no longer changes the header language (Enter or a new "Change language" button applies it; accepted provisionally 2026-12-08, native review of the new string outstanding). The account selector now works the same way and no longer saves each language a key passes. In WebKit, moving to the same language again after Escape offers it again.
- Added: a production release build that takes only explicit release variables and checks the result (`npm run build:release`), and a script for production reference data (not run on any hosted project).
- Docs: release runbook, rollback and recovery, reference data; maintenance SQL rewritten to run as single guarded statements.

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
