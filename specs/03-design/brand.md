# WONDER — Brand Specification (canonical)

Status: **working name, owner-selected 2026-11-26.** Brand clearance is a separate, pending decision (`docs/brand-clearance-report.md`). Nothing here claims trademark, domain, company-name or app-store availability.

| | |
|---|---|
| **Brand** | WONDER |
| **Tagline** | A Universe of Wonder |
| **Category** | Global children's entertainment, storytelling, creativity and learning platform |
| **Previous name** | WONDERIVA (superseded as the product-facing name; see D-012) |

## Principles
Magical and imaginative · premium and modern · child-friendly and parent-trusted · globally inclusive · culturally respectful · suitable for stories, songs, animation, games and learning. These sit on top of the constitution (no ads, chat or tracking; children never create accounts).

## Visual identity
Unchanged. The approved design system (`design-system.md`: night theme, aurora/sun accents, token-only colours, logical properties for RTL) and the text wordmark remain. The wordmark is the brand name rendered through the `app.title` string with the existing gradient; there is **no logo artwork** yet (owner/design dependency, tracked in `docs/known-limitations.md`). Launcher icons (`public/icons`) are generated shapes with no lettering, so they need no change.

## Usage rules
- Product-facing name is **WONDER**, written in Latin capitals in all nine languages (not transliterated or translated) until the owner decides otherwise.
- Page titles: `<page title> · WONDER`. Home title: `WONDER — A Universe of Wonder`.
- The tagline is localized per language (`app.tagline`); the English form is the reference.
- Do not use WONDER in a way that implies affiliation with any third party (see clearance report).

## Identifiers that intentionally keep the old name
Changing these would break history, stored data or external systems without any user-visible benefit.

| Identifier | Why it stays |
|---|---|
| `supabase/migrations/20261125100000_wonderiva_catalogue.sql` (file name) | Applied/applyable migration history is keyed by file name; never rename a migration. |
| localStorage key prefix `wonderiva.` (`lib/localState.ts`) | Renaming would silently discard a device's saved progress/preferences. Revisit only with a migration shim. |
| `apps/web/src/styles/wonderiva.css`, CSS prefix `wv-` | Internal code names; no user impact. |
| GitHub repository `RejiKumar/Wonderiva`, npm package `thinnai-kids`, `supabase/config.jsonc` `project_id` | External resources and local identifiers; renaming is an owner action with side effects (URLs, links, CLI linkage). |
| Supabase project ref `htvwbvkeeyghsknocxbl` | Fixed by Supabase. The project's display name is now `wonder-staging` (formerly `wonderiva-staging`; confirmed 2026-11-27). |
| Historical specs/logs (decision log, progress log, changelog entries, verification reports) | They record what was true when written. |
| Git history | Preserved. |

Placeholder domain in generated files is `wonder.example` (RFC 2606 reserved); it is not a claim about any real domain.
