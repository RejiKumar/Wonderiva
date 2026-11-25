# WONDERIVA — A Universe of Wonder

A safe, multilingual (en, ta, ml, hi, ar, es, fr, ja, zh) children's platform for stories, songs, games, discoveries, creative play and childhood memories. React + TypeScript + Vite PWA on Supabase (Postgres, Auth, Storage). Built spec-first: **`specs/` is the source of truth.**

> Status: foundation implemented and tested locally; **not deployed**. See `specs/07-governance/project-status.md` and `docs/known-limitations.md`.

## Quick start
```bash
npm ci
npm run dev        # http://localhost:5173 (real SQL in in-browser Postgres; /en/admin works as dev staff)
npm run check      # lint, token gate, typecheck, unit/component + DB tests
npm run test:e2e   # Playwright journeys, axe a11y, responsive (needs: npx playwright install chromium)
```
No Docker, Supabase CLI or credentials are needed for development. Details: `docs/setup.md`.

## Where things are
| Path | Contents |
|---|---|
| `specs/` | assessment, constitution, requirements, architecture/ADRs, features, design system, test strategy, traceability, decision & risk logs, project status |
| `docs/` | setup, API & database, localization, security, deployment/runbook, known limitations, legacy decisions |
| `supabase/migrations`, `seed/`, `seed.sql`, `tests/` | schema + RLS + search, sample catalogue, DB test bootstrap |
| `apps/web/src` | `content/` (domain + repositories), `pages/`, `games/`, `create/`, `i18n/`, `state/`, `ui/`, `styles/` |
| `apps/web/tests` | `db/` (real Postgres), `e2e/` (Playwright) |

## Principles
No ads, chat, comments or uploads by children; children never create accounts; progress and drawings stay on the device; external links sit behind a grown-up check. See `specs/07-governance/constitution.md`.

Legacy note: the earlier "Mannvaasam" village-scene files remain unrouted on disk pending owner approval to delete (decision D-007).
