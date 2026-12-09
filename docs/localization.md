# Localization guide

## Independent axes (I18N-2)
| Axis | Where it lives | Changed by |
|---|---|---|
| Interface language | URL prefix `/:ui`; outside it, the grown-up's saved choice (ACC-10) | header selector (address only, never the account); account language panel (saved) |
| Content language preference | device pref `contentLang` (localStorage `wonderiva.prefs`) | filter bar, "available in" buttons, parent settings |
| Audio / subtitle language | `media_assets.language` | per-asset |
| Country / cultural origin | `content_items.country_code`, `culture_id` | CMS |
| User region | not collected | — |

Switching the interface language **never** changes the content-language preference (tested in `App.test.tsx` and e2e J1).

## Switching (I18N-9)
- Ask for a language with `requestLanguage(code)`; never call `i18n.changeLanguage` from a screen. The request reports `applied`, `superseded` or `failed` and never throws.
- A language selector shows `selectorValue(useLanguageState())` and takes its events from `useHeldChoice`, so that a key which only moves it changes nothing (PD-7, PD-9).
- `<LanguageNotice>` reports a failed download. Place it after the page content so it stays at the bottom of the window.
- To put a saved language back, use `restoreLanguage(code)`: a newer choice and its notice stay. Give a language selector `data-language-control`, where focus goes after a successful retry.
- Each non-English bundle is built twice: the chunk (precached) and the file used only to retry after a failed import.

## Saved language (ACC-10)
- Stored in `parents.language`; `parents.language_selected_at` records that it was chosen (`docs/api-and-database.md` "Language choice").
- Read once per sign-in by `i18n/accountLanguage.tsx`; saved only after it is shown. Each save writes only over the choice version it looked up (PD-4; `docs/api-and-database.md`).
- Device copy: `localStorage` `wonderiva.uiLang`, a language code only, removed at sign-out.
- This feature and I18N-9 added four strings: `common.languageFailed`, `common.reload`, `parentArea.languageNotLoaded` (2026-11-27) and `parentArea.languageSaving` (2026-11-28). They are not the only strings awaiting review: see "Native review" below.

## Fallback (I18N-5)
`localize(item, [contentLang?, ui])` → requested → base → `en` → original → first complete. The detail page shows a note when the shown language differs from the first preference. Only `complete` translations are public.

## Availability (I18N-6)
Tracked per item per language in `content_translations.status`. The CMS shows "Missing: …" per item.

## Fonts and direction (I18N-3/4)
`html[lang][dir]` and `--font-ui` are set together with the text by the language controller (`i18n/index.ts`). Stacks use Noto families with system fallbacks (no font download for non-Latin scripts; an installed Noto/OS font is used). Layout uses logical CSS properties (`inline-start`, `padding-inline`, …). Arabic is the RTL language.

## Translation workflow
1. UI strings: `apps/web/src/i18n/locales/<code>/common.json`; parity/placeholder tests fail on missing keys.
2. Content: CMS → translation editor → status draft → review → complete.
3. **All non-English strings and sample translations shipped now are draft-quality and need native-speaker review before launch** (risk R-04). The staff CMS (`admin.*`) is English-only and falls back to English. The grown-up account screens are translated in all nine languages, except messages the app still writes in English (ACC-9).

## Native review (counted 2026-11-28 at `47a4e77`)
| What | Count |
|---|---|
| Interface strings in `en` | 303 |
| Translated in each of the 8 other locales, **none recorded as reviewed** | 259 per locale (2,072 in all) |
| English only (`admin.*` 43, `language.english` 1) | 44 |
| Translated strings missing from the review sheets | 28 per locale (224 in all) |
| Sheet rows whose text differs from the current string | 4 in `ta`, `ml`, `hi`; 3 in `ar`, `es`, `fr`, `ja`, `zh` |

The sheets in `content/translation-review/` date from 2026-11-25 and no reviewer column is filled. The 28 missing keys were added after that: 21 `auth.*`, `parentArea.changePassword`, `parentArea.languageSaved`, `parentArea.languageNotSaved`, and the four language strings above. Regenerate the sheets (`node scripts/gen-translation-review.mjs`) before sending them to reviewers; this correction did not.

**Correction 2026-11-28.** Earlier text of this guide listed four strings as awaiting review in one place and two (`common.languageFailed`, `common.reload`) in another, and called the grown-up account screens English-only. All three statements were wrong or incomplete.

## Recount 2026-12-02 (uncommitted working tree)
The accessibility fix added one string, `nav.applyLanguage` (the "Change language" button of the header selector), in all nine languages. Counts are now: 304 interface strings in `en`; 260 translated in each of the 8 other locales (2,080 in all), none recorded as reviewed; 29 translated strings per locale (232 in all) missing from the review sheets. The earlier table is kept as counted at `47a4e77`. The translations of the new string are machine-quality and need native review (PD-7).

**2026-12-08.** The account selector uses the same button and string (PD-9); no string was added, so the counts are unchanged. **Release gate (owner decision PD-7):** native-language review of `nav.applyLanguage` in ar, es, fr, hi, ja, ml, ta and zh. None is recorded.
