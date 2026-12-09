# Developer setup

Prerequisites: Node 24+, npm 10+. (Docker and the Supabase CLI are **not** required for development or tests.)

```bash
npm ci
npm run dev            # http://localhost:5173 — uses VITE_DATA_SOURCE=local (.env.development)
```

`local` data source = the real SQL migrations + seed running in in-browser Postgres (PGlite). It exercises the same schema, RLS policies, triggers and `search_content` RPC as Supabase. Data resets on every page load. The built-in dev identity is an `admin`, so `/en/admin` works without sign-in.

## Environment files and builds
| Command | Reads `.env` files | `VITE_` variables from the shell | Result |
|---|---|---|---|
| `npm run dev` | yes (`.env.development`, `.env.local`, …) | yes | development server |
| `npm run build` | **no** | **refused** (so is `RELEASE_TARGET`) | unconfigured verification build (CI); the app shows "not configured" |
| `npm run build:release` | **no** | only the two listed, checked | deployable build (`docs/release-runbook.md` "Build") |
| `vite build --mode e2e --outDir dist-e2e` | the committed `.env.e2e` only; process values win | yes; release variables refused | test build; may not be written to `dist` or below it |

Changed 2026-11-28 (OPS-3): builds used to read `apps/web/.env.local` and could carry its values into the bundle. To try a build against a Supabase project, use `build:release` with `RELEASE_TARGET=staging`, then `npm run preview -w apps/web`.

## Commands (repo root)
| Command | Purpose |
|---|---|
| `npm run check` | lint + token gate + typecheck + unit/component tests + DB tests + release tooling tests |
| `npm run test:db` | migrations, RLS, workflow, search, reference data and documented SQL against real Postgres (PGlite) |
| `npm run test:release` | what a build may read and ship, the release command and the weight gate (real Vite builds, invented values) |
| `npm run build:release` | checked, deployable build; deploys nothing |
| `npm run test:e2e` | builds with `--mode e2e` and runs Playwright journeys, a11y and PWA checks |
| `npm run seed:gen` | regenerate `supabase/seed.sql` and `public/thumbs/*.svg` from `supabase/seed/catalogue.mjs` |
| `npm run sitemap` | regenerate `sitemap.xml`/`robots.txt` with `SITE_URL` set (both shells: `docs/release-runbook.md` step 1) |
| `npm run weight -w apps/web` | first-load budget gate (≤ 250 KB gzip); run `npm run build -w apps/web` first |

Playwright needs Chromium: `npx playwright install chromium`.

**Line endings (Windows).** The repository is stored with LF endings. If your Git has `core.autocrlf=true`, a plain clone is checked out with CRLF and `npm run check` fails at the formatting step. Clone with `git -c core.autocrlf=false clone <url>` (or set `core.autocrlf=false` for this repository) before running the checks.

## Add a language
1. `apps/web/src/i18n/languages.ts` — add code, native name, `dir`, font stack, speech tag.
2. `apps/web/src/i18n/locales/<code>/common.json` — copy `en`, translate (parity tests enforce keys and placeholders).
3. Add the code to `supabase/seed/catalogue.mjs` `languages` and to `supabase/reference/production-reference-data.sql`, then run that file on each hosted project (`docs/reference-data.md`).
4. Add the code to the two language lists in the correction block of `docs/deployment.md` "Language choice migration" (a test fails until then).
5. Add its UI strings review to the translation checklist in `docs/localization.md`. No routing/code changes are needed.

## Add content
Use `/<lang>/admin` (staff), or add to `supabase/seed/catalogue.mjs` for sample content and run `npm run seed:gen`.
