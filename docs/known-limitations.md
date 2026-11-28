# Known limitations (honest status)

1. **No real media.** Thumbnails are generated SVG illustrations; story narration uses browser speech synthesis (voice availability varies by device/language); songs are WebAudio-synthesized melodies. The schema, player and CMS support real audio/video/subtitle files, but none are shipped. `video` content type has no sample items.
2. **Sample content, draft translations.** 39 original sample items; non-English text is machine-quality and needs native review (R-04). Items are flagged `is_sample` and shown with a "Sample" chip.
3. **Remote Supabase not provisioned or tested.** Per owner decision, only the local (PGlite) database was exercised. The Supabase repository/admin code and RLS migrations are covered by SQL tests and type checks, but not by a live-project integration run. Storage bucket migration is a no-op locally.
4. **Client-side SEO only** (SPA): titles/hreflang/JSON-LD are set after JS runs. Prerender/SSR recommended post-launch (ADR-005, needs approval). Sitemap is generated from the sample catalogue, not the live DB.
5. **Offline** covers the app shell only; catalogue data is not cached offline.
6. **Create module** is intentionally modest (one drawing board, one colouring page, story starter, step-based crafts); no sharing by design.
7. **Staff CMS is English-only** (the grown-up account is localized in all 9 languages, machine-quality). No media upload UI (URL entry; upload to the `media` bucket via the Supabase dashboard).
8. **Taxonomy names** (categories) are translated in locale files; countries use `Intl.DisplayNames`; cultures and topics have English names only.
9. **Legacy Mannvaasam files** (village scene, ChildHome, scene art, their tests) remain on disk, unrouted, pending the owner's approval to delete (decision D-007).
10. **Not verified:** real-device screen readers (only axe-core), non-Chromium browsers, slow-network throttling, load/performance beyond the first-load budget.
9. **Hardening migration untested on hosted Supabase.** Verified on local Postgres (11 tests, including the upgrade path with orphaned roles and a storage-schema stub). Run the staging checklist before relying on it.
11. **Saved interface language** (ACC-10) is verified only against a simulated account. A grown-up who chose English before choices were recorded sees the browser language until choosing English again (R-22). The four newest interface strings await native review.
12. **A language that cannot be downloaded** leaves the page in the previous language with a notice, while the address (and any content fallback that follows it) names the chosen one (decision D1).
13. **Shared device, second account without sign-out** (R-24): the earlier account's language can show until the new account's saved language is read.
14. **No timeouts** (R-25): a download that never ends shows no failure notice; a save that never ends keeps "Saving…" and holds back later saves until reload.
15. **Offline retry** (R-26): after a failed language import, retrying without a network needs a reload.
16. **The language already shown** (R-27) cannot be saved by selecting it again; choose another and return.
17. **A choice that fails before the saved language appears** leaves the account screen in the earlier language, with the notice, until the area is left.
