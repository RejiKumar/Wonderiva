# Add Vite PWA Scaffold

## Why

The repo is empty — there is no application to build features on. Every subsequent
change (parent auth, child profiles, daily reel feed) needs a runnable, typed,
linted React app with PWA and i18n foundations in place first.

## What Changes

- Create a React + TypeScript + Vite + Tailwind app under `apps/` using an npm
  workspace so `content/` and root tooling stay independent.
- PWA foundation: web manifest, service worker (offline app shell), installable
  on mobile and desktop.
- Routing skeleton with three top-level areas: child-facing shell, parent area
  (placeholder), and a "not found" route.
- i18n wired with react-i18next, single locale (English), translation files
  externalized from day one.
- Quality gates: ESLint, TypeScript strict, Vitest + Testing Library, and a CI
  script that runs lint → typecheck → test.
- Playwright smoke tests (chromium) for the two browser-only PWA scenarios:
  offline shell and installability; CI runs them against a production build.
- No third-party scripts, ads, analytics, or trackers of any kind.

**Product rule enforced:** calm/ad-free foundation — the shell ships with zero
third-party scripts and no notification plumbing.

## Capabilities

### New Capabilities

- `app-shell`: how the application boots and behaves as an installable PWA —
  initial load, offline behaviour of the shell, installability metadata,
  absence of ads/trackers, default language, and route navigation between
  child and parent areas.

### Modified Capabilities

_None — no existing specs._

## Impact

- New: `apps/` workspace (Vite project, config, source, tests), root
  `package.json` workspaces + scripts, CI workflow.
- Touched: `README.md` (run instructions).
- No changes to `content/`, Supabase, or any backend (none exists yet).
- Dependencies added: React, Vite, Tailwind, react-i18next, react-router,
  vite-plugin-pwa, ESLint/Prettier, Vitest, @playwright/test.

## Assumptions

1. npm (not pnpm/yarn) as package manager — no preference stated; swap on request.
2. The child area and parent area exist as empty placeholder routes; real
   screens arrive in later changes.
3. Service worker caches only the app shell, not content reels (media caching
   comes with the reel capability).
4. No Supabase wiring in this change — auth is a separate proposal.
