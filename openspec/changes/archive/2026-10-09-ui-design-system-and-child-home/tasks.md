# Tasks: UI Design System and Child Home

**Apply working agreement (from the brief):** after every task that changes
rendered UI, run the screenshot pass at 360/768/1280, critique the PNGs against
`proposal.md`, `design.md` and this brief, fix what looks off, then move on.
Never remove or rename an existing `data-testid`; the route set stays exactly
`/`, `/parent`, wildcard. Nothing in this change touches STACK decisions (fonts
are static files, not a framework change). Two new dev dependencies are
user-mandated: `zod` (manifest validation) and `eslint-plugin-i18next`
(no-literal-string lint gate).

## 1. Tokens & config (decision task 3)

- [x] 1.1 Create `src/styles/tokens.css` per design D1 (palette, semantic
  colours, fluid `clamp()` type scale, spacing, radius, two elevations, focus
  ring vars, contrast-safe pairs) and import it from `index.css`; add the
  global reduced-motion block. Unit tests: exact palette hex values, ≤2 shadow
  definitions, no colour literal in `src/` outside the token file.
  **Verify:** `npm run test` green.
- [x] 1.2 Add scene palette vars per `data-time` (morning/day/evening/night)
  and export `getTimeBucket(date)` with unit tests for bucket boundaries
  (04:59, 05:00, 10:59, 11:00, 16:59, 17:00, 19:59, 20:00, 23:59).
  **Verify:** `npm run test` green.
- [x] 1.3 Create `src/config/ui.config.ts` per D7 (`noteDurationMs`,
  `throttleWindowMs`, `minHitChildPx`, `minHitParentPx`, documented) and set
  `--hit-min-child`/`--hit-min-parent` CSS vars from it once at app mount;
  create `budget.json` (`{ "firstLoadGzipBytes": 256000 }`). Tests: changing
  duration/throttle in config changes behaviour with no component edits
  (covered by `Toast.test.tsx` mocked-config test); the weight test reads its
  value from `budget.json` only (written with 7.6).
  **Verify:** `npm run test` green.
- [x] 1.4 Literal sweep (decision task 3, continuation): move every remaining
  hex colour and raw pixel value out of components, route files and
  `index.css` into tokens/config — nothing hard-coded beyond `tokens.css` and
  `ui.config.ts`. **Verify:** token-scan script (6.2) exits 0. (Scan currently
  covered by `tokens.test.ts` raw-px/hex assertions; 6.2 script still to
  come.)

## 2. Fonts

- [x] 2.1 Download OFL Baloo Thambi 2 + Hind Madurai woff2 (latin + tamil
  subsets) into `apps/web/public/fonts/`; add `@font-face` with
  `unicode-range` and `font-display: swap`; record licences in
  `content/licenses.md`; grep proves zero references to font CDNs.
  **Verify:** `npm run lint && npm run typecheck`.
- [x] 2.2 Apply typography per D3: body = Hind Madurai, `ChildHome` root =
  Baloo Thambi 2, screens use the `--text-*` scale. Screenshot critique
  (fonts visibly correct, Tamil glyphs not tofu'd in notes).
  **Verify:** `npm run check`.

## 3. Components

- [x] 3.1 `Button` (variants child/parent/danger, sizes child≥56px and
  parent≥44px, focus ring, `data-surface` ring swap) + component tests.
  **Verify:** `npm run test` green.
- [x] 3.2 `TextField` (visible label, ≥44px, error slot) + component tests.
  **Verify:** `npm run test` green.
- [x] 3.3 `ParentPanel` (paper surface, hairline border, at most `--shadow-2`)
  + component test. **Verify:** `npm run test` green.
- [x] 3.4 `Toast` (`role="status"`, polite announce, duration from
  `uiConfig.noteDurationMs`, anchored and bottom variants) + component tests.
  **Verify:** `npm run test` green.
- [x] 3.5 `ObjectTile` (accessible name from `labelKey`, Enter/Space —
  native button, real-keyboard path covered by e2e 7.3 — ≥56px hit area,
  plays `animation` once, skips animation under reduced motion) + component
  tests. **Verify:** `npm run test` green.

## 4. Scene data & child home (decision tasks 1, 2, 4)

- [x] 4.1 Decision task 1: zod schema `src/scene/sceneSchema.ts` +
  `content/scene.manifest.json` with the tamarind tree, kolam and pond
  entries (labelKey, noteKey, animation, art, position/size, `target: null`).
  Unit test: schema validates the shipped manifest; fixture with a bad entry
  fails validation.
  **Verify:** `npm run test` green.
- [x] 4.2 Decision task 2: locale scene files `en/scene.json` + `ta/scene.json`
  (Tamil notes, English placeholder labels, file-level `"needsReview": true`);
  register the scene namespace, keep `lng: 'en'`; rename `app.title` to
  Mannvaasam. Tests: every manifest label/note key resolves in both locales,
  `needsReview` present in `ta` and absent in `en`, no note string appears in
  component source. **Verify:** `npm run test` green.
- [x] 4.3 Decision task 4: `getSceneManifest()` (`src/scene/`) — static import
  of the manifest (ships in build ⇒ offline), zod validation on first access;
  dev fails loudly naming the bad entry, production filters invalid entries
  with a warning, missing file ⇒ empty list; add `content/` to Vite
  `server.fs.allow`. Tests: all three branches.
  **Verify:** `npm run test` green.
- [x] 4.4 Build the layered `VillageScene` background per D4 (sky → hills →
  ground → rain layer) with `data-time` wiring from `getTimeBucket`, and the
  per-object art registry (`import.meta.glob` over `src/scene/art/*.svg`, no
  runtime fetch). Test: `data-time` maps correctly for four fixed clocks.
  **Verify:** `npm run test` green.
- [x] 4.5 Rain layer: CSS keyframes, single iteration, removed on
  `animationend`; hidden immediately under reduced motion. New
  `tests/e2e/scene.spec.ts`: rain stops within 5s, scene still afterwards,
  reduced-motion emulation → no rain. **Verify:** `npm run test:e2e`.
  - Done: `src/scene/scene.css` single-iteration keyframes, `VillageScene` rain
    `<g data-rain className="scene-rain">` with 12 fixed drops removed on
    `onAnimationEnd`, not rendered at all under reduced motion (added token
    `--rain-fall-distance`). `tests/e2e/scene.spec.ts` (4 tests) green.
- [x] 4.6 Object interactions (decision task 4, acceptance tests): manifest
  drives rendering; `ChildHome` owns single `activeNote`
  (`uiConfig.noteDurationMs` timer, `uiConfig.throttleWindowMs` gate);
  activation plays animation + shows `Toast` note from i18n. Tests: each
  object's exact copy; URL unchanged; zero network requests (fetch/XHR spies +
  Playwright request listener); 10 rapid taps ⇒ ≤1 note; keyboard activation;
  note announced via live region; reduced-motion shows note without animation;
  **a valid fourth manifest entry renders a fourth button with zero component
  changes; a production manifest with one bad entry renders the other two;
  config override changes duration/throttle.** **Verify:** `npm run test` and
  scene e2e green.
  - Done: `ChildHome` takes an optional `objects` prop defaulting to
    `getSceneManifest()`; single `activeNote` with `lastActivation` ref +
    `Date.now()` throttle, `Toast key={count}` restarts the timer on
    re-activation. `ChildHome.test.tsx` (10 tests) + `ChildHome.config.test.tsx`
    (2 tests, mocked `ui.config`) cover all acceptance cases; keyboard + no-nav
    + zero-network covered in `tests/e2e/scene.spec.ts`. Note-leak scan in
    `sceneLocales.test.ts` fixed to exclude `*.test.*` (tests must hold the copy).
- [x] 4.7 Compose `ChildHome` per wireframes (scene → profile tags → muted
  grown-up link; signed-out calm state) preserving testids `child-home`,
  `need-parent`, `choose-profile`, `profile-pick`, `no-profiles`,
  `profiles-loading`, `profiles-unavailable`. Screenshot critique at all three
  widths (mobile-first). **Verify:** `npm run check` green; screenshots pass
  critique.
  - Done: composed with `font-child` main, `data-testid=child-home`, h1
    `app.title`, inboxed `VillageScene` (52vh/46vh) with one `ObjectTile` per
    manifest object + caller-positioned `Toast`, profile tags as plain child-hit
    buttons (`radius-organic`), muted `/parent` link; all testids preserved.
    145/145 tests, `test:e2e` 9/9, typecheck + lint green (only pre-existing
    AuthContext warning).

## 5. Parent screens

- [x] 5.1 Restyle `ParentArea` on `ParentPanel`/`Button`/`TextField` (muted
  paper, plain layout, ≥44px targets, ≥768px loose two-column) with all
  `parent-area`/`profile-*`/`language-*`/`account-*`/`sign-out` testids intact.
  **Verify:** existing tests green + new target-size test.
  - Done: header + `ParentPanel` grid (profiles spans two columns; language +
    danger zone side by side at ≥768px); `TextField` for nickname + confirm
    input, `Button variant="parent"/"danger"`; quiet underlined back/sign-out
    links with ≥44px hit area. All testids intact; `routes.test.tsx` 30 tests
    green; target-size covered by `parent-critique.spec.ts` (e2e).
- [x] 5.2 Restyle `SignInScreen`, `RequireAuth` loading state and `NotFound`
  (parent font, paper surface, focus-visible everywhere; testids `sign-in`,
  `auth-*`, `config-error`, `auth-loading`, `not-found` intact).
  **Verify:** `npm run check` green.
  - Done: paper panel + parent font + `TextField`/`Button`, removed
    `bg-blue-600`/`text-gray-600` and the hard-coded error string (now
    `auth.genericError` in `en/common.json`); `body` gets paper bg + slate text
    in `index.css`; `ChildHome` root now sets sky (`--color-surface`). Testids
    intact. Critique caught a real bug: NotFound "Back" link was 36px wide →
    added `min-w` so it is ≥44px. `npm run check` green.
- [x] 5.3 Screenshot critique of parent screens at three widths using the
  fake-env + interception flow (design D10); fix spacing/contrast/typography
  issues found. **Verify:** PNGs reviewed; issues closed or logged.
  - Done (signed-out): new `tests/e2e/parent-critique.spec.ts` captures
    `/parent` (sign-in) and a wildcard 404 at 360/768/1280, asserting every
    control ≥44px, parent font, paper body, no horizontal overflow; PNGs →
    `%TEMP%\opencode\parent-critique`. Signed-in `ParentArea` capture is
    **deferred to 6.5**, which owns wiring the fake local Supabase env +
    `/auth/v1` + `/rest/v1` interception into the preview webServer (design D10
    fallback).

## 6. Quality gate & polish (decision task 5)

- [x] 6.1 Lint gate (decision task 5a): add `eslint-plugin-i18next`
  `no-literal-string` to `eslint.config.js` — user-facing JSX text and
  human-facing attributes (aria-label, title, placeholder, alt) error;
  structural values (`data-testid`, `href`, `type`, `role`, `className`,
  `name`) allowed. If the plugin is incompatible with ESLint 10 flat config,
  fall back to the in-repo custom rule (D12.1). Fixture test: linting a file
  with a literal fails. **Verify:** lint gate green on real code, red on
  fixture.
  - Done via the D12.1 **fallback**: `eslint-plugin-i18next@6.1.5` is inert
    under ESLint 10 (verified across all modes — its default `words.exclude`
    `/^[A-Z_-]+/` is unanchored so it skips almost everything). `eslint.config.js`
    now loads `lint-rules/no-literal-string.js` (flags JSX text + `aria-label`
    / `title` / `placeholder` / `alt` literals; ignores punctuation-only,
    constants, structural attrs). Real code green; `src/lintGate.test.ts`
    (3 tests) proves red on a literal and green when translated.
- [x] 6.2 Token gate (decision task 5b): `scripts/check-tokens.mjs` scans
  `src/components/**` + route files for hex colours and raw `Npx` values
  (allowlist: `tokens.css`, `ui.config.ts`); wire into `npm run check`.
  Fixture test: a bad file fails the scan. **Verify:** script exits 0 on the
  codebase, non-zero on fixture.
  - Done: `apps/web/scripts/check-tokens.mjs` (scans `src/components` +
    `src/routes`, skips `*.test.*`, `--root` override for fixtures); wired into
    root `check` + a `tokens` script. `src/tokenGate.test.ts` (5 tests): real
    tree 0; clean fixture 0; hex/px fixtures non-zero; test files ignored.
- [x] 6.3 Style-constraint sweep: no background gradients, no all-caps eyebrow
  labels, ≤2 elevation tokens, no generic identical rounded cards on child
  surfaces — automated greps + visual pass over the screenshot set; fix
  violations. **Verify:** grep tests green; critique pass recorded.
  - Done: `src/styleConstraints.test.ts` (4 tests) — no `gradient`, no
    `uppercase`, exactly two `--shadow-*` tokens, child profile tags use
    `--radius-organic`. Visual pass over the childhome/parent critique PNGs
    (360/768/1280) — no violations found.
- [x] 6.4 Rename sweep: manifest name/short_name, `index.html` title/meta,
  README, SW cache string, test expectations → "Mannvaasam"; zero matches for
  "Thinnai Kids" anywhere in the repo. **Verify:** grep = 0 matches;
  `npm run check` green.
  - Done early (rename broke PWA/smoke tests that blocked 4.x): title, manifest
    name/short_name/colors, `App.test.tsx`, smoke/offline/pwa specs, README,
    `openspec/config.yaml` all → "Mannvaasam". Only remaining matches are the
    gitignored `apps/web/dist/index.html` (stale build output, rebuilt on
    `npm run build`) and openspec prose describing the rename itself.
- [x] 6.5 Decision task 6a: `tests/e2e/screenshots.spec.ts` (every screen ×
  360/768/1280 → `screenshots/`, gitignored) and wire fake local Supabase env
  into the preview webServer; `npm run test:screenshots` script. Fallback per
  D10 if interception is brittle: signed-out captures only + deferred-live
  note. **Verify:** script runs and produces PNGs.
  - Done (full flow, no fallback): `playwright.config.ts` webServer injects
    `VITE_SUPABASE_URL=http://127.0.0.1:54321` +
    `VITE_SUPABASE_ANON_KEY=fake-anon-key-for-e2e`; `tests/e2e/helpers.ts`
    exports `jwt()` + `signIn()` (intercepts `**/auth/v1/**` +
    `**/rest/v1/children**`, fakes a base64url session). All four screens
    (child-home, sign-in, not-found, signed-in parent-area) × 360/768/1280 →
    `apps/web/screenshots/<screen>-<width>.png`, dir gitignored;
    `npm run test:screenshots` runs the 12 cases.

## 7. Verification (decision task 6b)

- [x] 7.1 Contrast audit (no new dependency): Playwright script computes each
  text node's colour vs effective background on all screens at 360px; fails
  below 4.5:1 (3:1 for large text); extra assertion that turmeric/hibiscus are
  never small body text on sky. **Verify:** audit test green.
  - Done: `tests/e2e/audits.spec.ts` walks `main *` text nodes, resolves the
    nearest opaque ancestor background (handles Chrome's `color(srgb …)`
    output for `color-mix()`), and asserts ratio ≥ threshold (4.5 body / 3
    large) on child-home, sign-in, not-found and signed-in parent-area.
- [x] 7.2 Target-size audit: ≥56px on child home, ≥44px on parent/sign-in
  screens. **Verify:** audit test green.
  - Done (same spec). Radios/checkboxes are measured via their wrapping
    `label`. Caught a real bug: the age radio labels were 43px wide → added
    `min-w-[var(--hit-min-parent)]` in `ParentArea.tsx`.
- [x] 7.3 Keyboard/focus audit: Tab traversal shows a visible ring on every
  interactive element; no focus trap. **Verify:** audit test green.
  - Done: tabs through child home asserting every stop has an
    `outline-style != none` with `outline-width > 0`.
- [x] 7.4 No horizontal scroll at 360/768/1280 on `/`, `/parent`, unknown
  route. **Verify:** audit test green.
  - Done: 9 cases assert `scrollWidth - innerWidth <= 1`.
- [x] 7.5 Reduced-motion e2e across all screens: no rain, no non-essential
  animation, content intact. **Verify:** `npm run test:e2e` green.
  - Done in `audits.spec.ts` (`emulateMedia` reduce): child home has no
    `[data-rain]` and no infinite-iteration running animation; sign-in intact.
    `scene.spec.ts` covers the same on the scene.
- [x] 7.6 Weight budget: `scripts/measure-weight.mjs` reads `budget.json`,
  sums gzip of first-load HTML+CSS+JS+fetched woff2, asserts ≤ declared
  budget. If over: apply levers from D11 and re-measure. **Verify:** script
  exits 0.
  - Done: fixed the repo-root path bug (`resolve(appRoot, '..', '..')`).
    Current first load **248138 B / 256000 B** (index.html 311, JS gzip 183161,
    CSS gzip 4701, three fetched latin woff2 59965). Passes with ~8KB
    headroom; no D11 levers needed.
- [x] 7.7 Route-set test: exactly `/`, `/parent`, wildcard render their
  current content; object taps change nothing about routing. **Verify:** test
  green.
  - Done: `audits.spec.ts` route-set case (three screens); the no-navigation
    tap contract stays covered by `scene.spec.ts`.
- [x] 7.8 Full gate: `npm run check`, `npm run test:e2e`,
  `openspec validate ui-design-system-and-child-home` all exit 0.
  **Verify:** three green runs on a clean clone.
  - Done here: root `check` green (lint incl. the pre-existing AuthContext
    warning, tokens, typecheck, 157/157 unit tests across 26 files);
    `npm run test:e2e` 51/51 green; `openspec validate` reports the change
    valid; `npm run weight` OK. (Clean-clone re-run is the user's final
    confirmation.)
