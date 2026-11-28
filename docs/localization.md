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
- A language selector shows `selectorValue(useLanguageState())`.
- `<LanguageNotice>` reports a failed download. Place it after the page content so it stays at the bottom of the window.
- To put a saved language back, use `restoreLanguage(code)`: a newer choice and its notice stay. Give a language selector `data-language-control`, where focus goes after a successful retry.
- Each non-English bundle is built twice: the chunk (precached) and the file used only to retry after a failed import.

## Saved language (ACC-10)
- Stored in `parents.language`; `parents.language_selected_at` records that it was chosen (`docs/api-and-database.md` "Language choice").
- Read once per sign-in by `i18n/accountLanguage.tsx`; saved only after it is shown, one write at a time.
- Device copy: `localStorage` `wonderiva.uiLang`, a language code only, removed at sign-out.
- Four strings await native review: `common.languageFailed`, `common.reload`, `parentArea.languageNotLoaded` (2026-11-27) and `parentArea.languageSaving` (2026-11-28).

## Fallback (I18N-5)
`localize(item, [contentLang?, ui])` → requested → base → `en` → original → first complete. The detail page shows a note when the shown language differs from the first preference. Only `complete` translations are public.

## Availability (I18N-6)
Tracked per item per language in `content_translations.status`. The CMS shows "Missing: …" per item.

## Fonts and direction (I18N-3/4)
`html[lang][dir]` and `--font-ui` are set together with the text by the language controller (`i18n/index.ts`). Stacks use Noto families with system fallbacks (no font download for non-Latin scripts; an installed Noto/OS font is used). Layout uses logical CSS properties (`inline-start`, `padding-inline`, …). Arabic is the RTL language.

## Translation workflow
1. UI strings: `apps/web/src/i18n/locales/<code>/common.json`; parity/placeholder tests fail on missing keys. The strings added on 2026-11-27 (`common.languageFailed`, `common.reload`) await native review.
2. Content: CMS → translation editor → status draft → review → complete.
3. **All non-English strings and sample translations shipped now are draft-quality and need native-speaker review before launch** (risk R-04). Legacy grown-up account screens and the staff CMS are English-only and fall back to English.
