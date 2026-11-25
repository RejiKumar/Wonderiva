## 1. Workspace setup

- [x] 1.1 Create root `package.json` with npm workspaces (`apps/*`) and scripts
  (`dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `check`) → run
  `npm install`
- [x] 1.2 Scaffold `apps/web` Vite + React + TypeScript project (tsconfig
  strict, `noUncheckedIndexedAccess`) → run `npm run typecheck -w apps/web`
- [x] 1.3 Add Tailwind CSS and Prettier → run `npm run lint`

## 2. App shell and routes

- [x] 2.1 Add route table (`/`, `/parent`, `*`) with `ChildHome`, `ParentArea`,
  `NotFound` (not-found links back to `/`) → component test: unknown URL
  renders not-found; `/parent` renders parent placeholder
- [x] 2.2 Add react-i18next init with `lng: 'en'`, no language detection;
  move all UI strings to `src/i18n/locales/en/common.json` → test: renders
  English text with no stored preference

## 3. PWA

- [x] 3.1 Add `vite-plugin-pwa` (`generateSW`, shell-only precache,
  `registerType: 'prompt'`), manifest (name, icons, start URL) and icons →
  `npm run build` emits manifest + service worker; no runtime caching rules
  for media
- [x] 3.2 Test: all `script[src]` sources on the built page are first-party
  (no ads/trackers)

## 4. Quality gates

- [x] 4.1 ESLint (typescript-eslint, react-hooks, react-refresh) + Prettier
  config → `npm run lint`
- [x] 4.2 Vitest + jsdom + Testing Library setup with tests from 2.1–3.2 →
  `npm run test`
- [x] 4.3 Root `npm run check` runs lint → typecheck → test in sequence and
  passes clean

## 5. E2E smoke tests (Playwright)

- [x] 5.1 Add `@playwright/test` (chromium-only project) with `webServer`
  running `npm run build && vite preview`; root script `test:e2e` →
  `npm run test:e2e` passes with a trivial first spec
- [x] 5.2 `offline.spec.ts`: load app once → `setOffline(true)` → reload →
  shell renders from cache and route navigation works → `npm run test:e2e`
- [x] 5.3 `pwa.spec.ts`: manifest fetches and validates (name, icons, start
  URL) and service worker reaches activated state → `npm run test:e2e`

## 6. CI

- [x] 6.1 GitHub Actions workflow running `npm ci`, browser install, then
  `npm run check` + `npm run test:e2e` on push and PR → workflow passes on a
  branch push

## 7. Docs and manual verification

- [x] 7.1 Update `README.md` with setup, scripts (incl. `test:e2e`), and repo
  layout
- [ ] 7.2 Manual check automation cannot cover: install the app on a real
  device home screen → opens on `/` with app name and icon (record result in
  the PR description)
  - Steps are documented in README ("Manual PWA verification (task 7.2)").
    **Remaining (you):** install on a real device and record the result.
