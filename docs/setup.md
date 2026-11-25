# Developer setup

Prerequisites: Node 24+, npm 10+. (Docker and the Supabase CLI are **not** required for development or tests.)

```bash
npm ci
npm run dev            # http://localhost:5173 — uses VITE_DATA_SOURCE=local (.env.development)
```

`local` data source = the real SQL migrations + seed running in in-browser Postgres (PGlite). It exercises the same schema, RLS policies, triggers and `search_content` RPC as Supabase. Data resets on every page load. The built-in dev identity is an `admin`, so `/en/admin` works without sign-in.

## Commands (repo root)
| Command | Purpose |
|---|---|
| `npm run check` | lint + token gate + typecheck + unit/component tests + DB tests |
| `npm run test:db` | migrations, RLS, workflow, search against real Postgres (PGlite) |
| `npm run test:e2e` | builds with `--mode e2e` and runs Playwright journeys, a11y and PWA checks |
| `npm run seed:gen` | regenerate `supabase/seed.sql` and `public/thumbs/*.svg` from `supabase/seed/catalogue.mjs` |
| `npm run sitemap` | regenerate `sitemap.xml`/`robots.txt` (`SITE_URL=https://… npm run sitemap`) |
| `npm run weight -w apps/web` | first-load budget gate (≤ 250 KB gzip) |

Playwright needs Chromium: `npx playwright install chromium`.

## Add a language
1. `apps/web/src/i18n/languages.ts` — add code, native name, `dir`, font stack, speech tag.
2. `apps/web/src/i18n/locales/<code>/common.json` — copy `en`, translate (parity tests enforce keys and placeholders).
3. Add the code to `supabase/seed/catalogue.mjs` `languages` (and to the live `languages` table via `insert`).
4. Add its UI strings review to the translation checklist in `docs/localization.md`. No routing/code changes are needed.

## Add content
Use `/<lang>/admin` (staff), or add to `supabase/seed/catalogue.mjs` for sample content and run `npm run seed:gen`.
