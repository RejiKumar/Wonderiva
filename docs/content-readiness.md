# Content, media, translation and privacy readiness (M6)

Status: **preparation only.** Nothing here is approved, licensed or legally reviewed. Owners are people outside this repository.

## 1. Media architecture (as implemented)
- `media_assets` rows belong to a `content_item` (kind: image, audio, video, subtitle, lyrics), carry `url` (http(s) or site-relative, constrained), `label`, optional `language`, duration, and are publicly readable only when the parent item is published (RLS, verified by DB tests).
- The card thumbnail is `content_items.thumbnail_url`. A catalogue item cannot be **published** without a thumbnail and a complete English translation (database trigger, verified).
- Files live in the Supabase Storage bucket `media` (migration `20261125110000_media_storage.sql`; **unverified** — needs a hosted project). The CMS stores URLs; there is no upload UI (known limitation 7).
- CSP restricts images/audio/video to this origin and `*.supabase.co`, so media hosted elsewhere will not load. Using a CDN requires an explicit header change plus a security review.
- Current assets: generated SVG thumbnails (`scripts/gen-thumbs.mjs`, original to this project, no third-party material), browser speech for narration, WebAudio synthesized melodies. No third-party media is used.

- **Fonts:** only Latin and Tamil faces are bundled (`content/licenses.md`, OFL). Arabic, Devanagari, Malayalam, Japanese and Chinese rely on system fonts, so rendering varies by device (I18N-4 partial). Bundling subsetted Noto families would add several hundred KB of lazily loaded font data; license is OFL, no cost, but it needs a size decision against the performance budget.

## 2. Asset requirements for launch (owner to source)
| Asset | Requirement |
|---|---|
| Thumbnails/illustrations | Original or licensed for commercial, worldwide, perpetual web use; 4:3, ≥ 800 px, ≤ 150 KB (WebP/AVIF/SVG); alt text in each content language where text appears |
| Narration audio | Native speaker, signed release; MP3/AAC ≤ 128 kbps; transcript stored as the story text |
| Songs | Original compositions or public-domain **with verified provenance**; separate rights for lyrics, melody and recording; no "traditional" claims without a source |
| Cultural content | Reviewed by a member of or advisor from the relevant culture before publish; no sacred/restricted material (see §5) |
| Logo | Original artwork with ownership documented |

**Licence register.** Every non-generated asset needs a row in `content/licenses.md`: asset path, author, licence/contract, scope, date, evidence link. CMS publishing policy: an item with an unregistered asset must not leave `review`. (Process control only — the schema does not yet enforce a licence field; candidate improvement, needs a migration.)

## 3. Translation review
- Run `node scripts/gen-translation-review.mjs` to produce `content/translation-review/<lang>.csv` (UI strings + sample content; ~300 rows/language, 2,456 total).
- **Every row is `machine-draft`.** Reviewer columns are intentionally blank. Nothing in this repository records a translation as human-approved, and none should until a named native reviewer fills `reviewer_name`, `reviewer_decision` and `reviewed_on`.
- Coverage today: all UI namespaces are present in all 9 languages **except** the staff CMS (`admin.*`, 38 keys, English only by decision) and the endonym `language.english`.
- Tamil, Malayalam, Hindi, Arabic, Japanese, Chinese, Spanish and French are all machine-quality; highest-risk for errors: Malayalam, Tamil, Arabic (diacritics, register, gender), Japanese (reading level for ages 3–10).
- Re-import path: reviewer corrections are applied by editing `locales/<lang>/common.json` and `supabase/seed/catalogue.mjs`, then `npm run seed:gen`. A CSV importer is not built.

## 4. Child-safety and moderation requirements (from the constitution)
Implemented: no ads, chat, comments, child uploads, accounts for children or behavioural tracking; age range on every item; external links behind an arithmetic grown-up gate; staff-only publishing with an enforced draft → review → published workflow; sample content flagged.
Process requirements before launch (owner/editorial, not code):
1. Written editorial policy: age-appropriateness, violence/fear thresholds, stereotypes, religious/political neutrality.
2. Two-person rule: author ≠ publisher (the workflow allows it, policy must require it; role separation exists: editor/admin).
3. Takedown procedure: archive an item (status `archived`) within an agreed time after a report; contact route published on the parents page (**not yet present** — needs a real contact address from the owner).
4. Periodic audit of published items and of staff accounts (`user_roles`).

## 5. Legal / privacy review pack (for a qualified lawyer — not legal advice)
Facts to hand over:
- Children use the site without accounts; progress, playlists and drawings are stored only in the browser (`localStorage`, prefix `wonderiva.`). No analytics, ads or third-party requests (verified by an e2e test).
- Optional grown-up account (Supabase Auth): email + password hash, UI language, and per-child **nickname + age band** (`parents`, `children` tables). Deletion removes all of it (cascade verified by DB test; the `delete-account` edge function is **unverified**).
- Hosting/Supabase providers will log IP addresses and requests.
- Privacy text shown to users: `parents.privacy1–4` (9 languages, machine-quality).
Questions for counsel: COPPA (US, under-13 directed service, verifiable parental consent for the grown-up account?), GDPR / GDPR-K (lawful basis, DPIA, representative, age of digital consent per country), India DPDP Act 2023 (verifiable parental consent for children's data), UK Children's Code; terms of use, privacy policy, cookie/storage disclosure for `localStorage`, data-processing agreement with Supabase, data-retention and breach-notification procedures.
No compliance claim is made anywhere in this repository.
