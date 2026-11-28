# Feature Specifications (summary per module)

Requirement IDs refer to `01-requirements/requirements.md`.

## Routing & language (I18N-2, I18N-7)
- `/` redirects to `/<language>`: for a signed-in grown-up the saved language (ACC-10), otherwise the detected one. `/:ui/...` with unsupported `ui` is redirected to the detected language with the path preserved.
- Interface language = URL prefix. Content language preference = device pref `contentLang` (null = any). Changing one never changes the other.
- Switching (I18N-9): the latest choice wins; while it downloads the previous language stays. If it cannot be downloaded the address keeps the choice, the page stays in the language in use, and an alert at the bottom of the window offers Try again and Reload page.
- Saving (ACC-4): on the account screen a choice is saved after it appears; the panel says it is saving, then saved or not saved. A refused save brings the saved language back and leaves any newer failure alert in place.
- Saved language (ACC-10): applies on `/parent`, `/parent/reset` and `/`; never to an explicit `/:ui` address. Order on the grown-up screens: this visit's choice, the saved value, the device copy while it is read, the browser language. `/` opens at once and that one history entry moves to the saved language when it arrives, unless the reader has gone elsewhere. A failed read shows a note with Retry in the language panel.
- Routes: `/:ui` home · `/:ui/{stories|songs|games|create|memories}` catalogues · `/:ui/explore` (+ `/explore/country/:code`) · `/:ui/:section/:slug` detail · `/:ui/search?q=` · `/:ui/parents` · `/:ui/admin` · `/parent` (legacy grown-up account: child profiles, delete account).

## Localization behaviour (I18N-5, I18N-6)
`localize(item, [contentLang?, ui])`: tries each, then base language, `en`, original language, first complete translation. `isFallback` is true when the shown language differs from the first preference; UI shows a note. Only `complete` translations are public (RLS).

## Home (MOD-HOME)
Hero; featured stories; songs; games; Explore the World (countries); Cultural discoveries (festivals category); Memories; Create; Recommended (featured first); Recently added. Each rail has loading/error/empty states and a "see all" link where a destination exists.

## Stories (MOD-STORY)
Catalogue filters: content language, category, age, country, sort. Reader: paged text, thumbnail illustration, progress bar (ARIA progressbar), prev/next, resume from saved page (device), read aloud via browser speech synthesis in the shown language (feature-detected; message if unavailable), optional recorded narration `<audio>` when a `media_assets(kind=audio, language)` exists. End-of-story state with "read again". Related stories.

## Songs (MOD-MUSIC)
Player synthesizes `body.melody` with WebAudio (no files needed); native `<audio>/<video>` used when media assets exist. Lyrics list with current-line highlight, repeat toggle (`aria-pressed`), playlist add/remove (device), "play all", now-playing status.

## Games (MOD-GAME)
Instructions + Start; kinds `memory`, `sequence`, `counting` (DB `game_kind`); completion saved on device and shown as "Completed"; memory best (fewest moves). Buttons are ≥ child hit size; cards have accessible names; feedback via `aria-live`.

## Explore (MOD-EXPLORE)
Countries tiles (flag emoji + localized name from `Intl.DisplayNames`), discovery catalogue with categories (countries, nature, space-science, festivals); country page lists all published content from that country.

## Create (MOD-CREATE)
Drawing board (pointer events; colour, brush, undo, clear, download PNG — nothing uploaded); colouring page (keyboard-operable regions); story starter (random who/where/what from content `body.prompts`); crafts/challenges as step lists.

## Memories (MOD-MEMORY)
`memory` content type with categories traditional-games, toys-and-school, grandparents; sections list view.

## Search (MOD-SEARCH)
`search_content` RPC over aggregated localized text (any language). Filters type/content language/country/age/sort; suggestions; empty and error states; `noindex` on result pages.

## Parents (MOD-PARENT, SEC-3, SEC-7)
Safety/privacy/how-it-works info (localized). Settings (max age, preferred content language) behind arithmetic gate. Link to legacy grown-up account. External links use `ExternalLink` (gate + confirm dialog).

## CMS (CMS-1..5)
`/admin`: list/filter content by status/type/search; create draft (validated); per-language translation editor with status; media assets (URL validated; kind/language); workflow buttons restricted to allowed transitions (also enforced by DB trigger); featured toggle; translation coverage indicator. Staff = `user_roles` editor|admin (DB RLS). Local data source runs as built-in dev staff.
