## Context

Empty repo; OpenSpec initialized. This is the first code change. See
proposal.md for motivation. Stack is fixed by the user: React + TypeScript +
Vite + Tailwind, PWA first, react-i18next (English only for now).

## Goals / Non-Goals

**Goals:**

- One reviewable scaffold: `npm install && npm run dev` works; lint, typecheck,
  and test all pass from one command.
- PWA manifest + service worker generated as part of the build, not hand-rolled.
- Routing and i18n seams exist so later changes only add screens/locales.

**Non-Goals:**

- Supabase, any backend, any environment-variable wiring for secrets.
- Caching of media (reels/audio) — only the shell is precached.
- Design system / theming beyond Tailwind defaults; visual design comes later.
- Capacitor.

## Decisions

### 1. npm workspaces, app at `apps/web`

- `package.json` at root with `"workspaces": ["apps/*"]`; the Vite project is
  `apps/web`. Root scripts delegate: `npm run dev` → `npm run dev -w apps/web`.
- Alternatives: single root app (rejected — user reserved `apps/` for apps and
  keeps root free for `content/`, `docs/`, `openspec/`); pnpm (rejected pending
  user preference — assumption #1 in proposal).

### 2. PWA via `vite-plugin-pwa` (Workbox generateSW)

- Manifest + service worker come from the plugin; precache only HTML/JS/CSS/
  icons (shell). Runtime caching: none for now — media caching is a future
  capability and must not sneak in early.
- `registerType: 'prompt'` (not `autoUpdate`) so a future update never
  interrupts a child mid-reel.
- Alternatives: hand-written SW (rejected — more code to review, easy to get
  precaching wrong); Serwist (rejected — newer, migration possible later if
  needed).

### 3. Routing: `react-router` v7 (library mode, not framework mode)

- Routes: `/` (child-facing placeholder, default), `/parent` (parent
  placeholder), `*` (not-found with link to `/`).
- Library mode keeps Vite as the only build system and avoids Remix-style
  data APIs we don't need yet.
- File layout:

```
apps/web/
  index.html
  vite.config.ts          # Vite + tailwind + vite-plugin-pwa
  src/
    main.tsx              # providers: i18n, router
    App.tsx               # route table
    routes/
      ChildHome.tsx
      ParentArea.tsx
      NotFound.tsx
    i18n/
      index.ts            # react-i18next init, lng: 'en'
      locales/en/common.json
    test/setup.ts
```

### 4. i18n: react-i18next, `lng: 'en'`, no language detection

- Detection plugins auto-selected based on browser locale would violate the
  spec (default must be English regardless of device). No
  `i18next-browser-languagedetector` in this change; a stored preference and
  detection are a future capability.
- All UI strings live in `locales/en/common.json`; no literals in components.

### 5. Testing: Vitest (unit) + Playwright (browser smoke)

- **Unit/component:** Vitest + jsdom + Testing Library + `@testing-library/jest-dom`
  covers jsdom-testable spec scenarios (routing, not-found, English default,
  no third-party `script[src]`).
- **Browser smoke:** Playwright, chromium only, runs against `vite preview`
  (production build — the service worker does not run in dev):
  - `offline.spec.ts` — load app once, `context.setOffline(true)`, reload →
    shell renders and routes navigate.
  - `pwa.spec.ts` — manifest fetches and validates (name, icons, start URL),
    service worker registers and activates (= browser installability
    criteria).
- Alternatives: jsdom-only with manual checks (rejected — user asked for
  Playwright); multi-browser matrix (rejected — chromium-only keeps CI fast;
  expand later if needed).

### 6. Quality gates

- ESLint (typescript-eslint, react-hooks, react-refresh) + Prettier.
- `tsconfig.json`: `strict: true`, `noUncheckedIndexedAccess: true`.
- Root scripts: `lint`, `typecheck`, `test` (Vitest), `test:e2e` (Playwright),
  `check` (= lint + typecheck + test). CI workflow (GitHub Actions) runs
  `check` and `test:e2e` on push/PR.

### 7. No third-party scripts — enforced structurally

- No analytics/ad SDKs in dependencies at all (nothing to disable later).
- A test asserts `document.querySelectorAll('script[src]')` sources are all
  first-party, and the manifest contains no external `url` entries.

## Risks / Trade-offs

- [vite-plugin-pwa ties us to Workbox] → API is stable; SW is config-only, so
  swapping later is a contained change.
- [Offline shell may serve stale app after deploy] → Workbox cleanup + `prompt`
  update mode; user confirms before reload.
- [Playwright adds CI time and a browser download] → chromium-only project,
  browser cached between CI runs via `actions/cache`/Playwright's install step.
- [Service-worker registration timing can flake in CI] → tests await
  service-worker `ready` (and offline reload uses a hard navigation) before
  asserting; retries disabled to surface real failures.
- [npm vs pnpm assumed] → one-line migration later if user prefers pnpm.

## Open Questions

_None. Decided with user: Playwright smoke tests are **in scope** for this
change (earlier deferral reversed); only real-device home-screen install
remains a manual check (tasks.md 7.2)._
