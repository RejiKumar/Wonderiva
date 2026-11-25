# Repository Assessment (Phase 0) — 2026-11-25

## Found
| Area | Existing state | Verdict |
|---|---|---|
| Product | "Mannvaasam": Tamil-first PWA, ages 4–7, finite daily reels | Superseded by WONDERIVA (approved: *evolve*) |
| Frontend | React 19, TS 6 strict, Vite 8, Tailwind 4, react-router 7, vite-plugin-pwa | **Preserve** |
| i18n | react-i18next, `en` common + `en/ta` scene namespaces, custom no-literal-string ESLint rule | **Improve** (9 languages, RTL, content-language separation) |
| Backend | Supabase (Postgres+RLS+Auth). One migration: `parents`, `children` | **Preserve**, extend with catalogue schema |
| Auth | Supabase email/password via `AuthContext`, `RequireAuth` | **Preserve**, add roles |
| Edge fn | `delete-account` | Preserve |
| Screens | ChildHome (village scene), SignIn, ParentArea, NotFound | ChildHome replaced by WONDERIVA home; others kept |
| Design system | `tokens.css`, token gate script, Button/TextField/Toast/ObjectTile/ParentPanel | Preserve infra, re-theme tokens |
| Tests | 26 Vitest files / 157 tests green; Playwright e2e (smoke, pwa, offline, a11y audits); opt-in RLS integration test | Preserve and extend |
| CI | GitHub Actions: check + e2e | Extend |
| Content | `content/scene.manifest.json`, licenses.md, no media | Replace with seeded catalogue |
| Spec system | `openspec/` | Archived as legacy; `specs/` is source of truth (approved) |
| Git | No commits yet; everything untracked | Risk: no history |

## Risks
- R-01 `apps/web/.env.local` holds a live Supabase project key. It must not be committed (check `.gitignore`). Approved scope: local Supabase only; remote untouched.
- R-02 No commits: no rollback baseline. Mitigation: first commit after this phase (needs user request).
- R-03 Legacy constraint "finite daily reels / no endless scroll" conflicts with open catalogue. Decision D-002: keep *no autoplay chains, no ads, no comments*; drop the daily cap.
- R-04 `supabase` CLI not installed; Docker available. Plain Postgres in Docker used for DB tests (ADR-003).
