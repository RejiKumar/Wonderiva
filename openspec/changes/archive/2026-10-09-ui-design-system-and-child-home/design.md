# Design: UI Design System and Child Home

## Context

See `proposal.md` — Why. Current state relevant to this design:

- Tailwind v4 utilities + a few hand-written classes; no token layer, no shared components.
- `ChildHome` renders text + profile buttons; `ParentArea`/`SignInScreen` are functional but styled ad hoc. All `data-testid`s asserted by existing tests must survive unchanged.
- i18n: single `en` locale in `src/i18n/locales/en/common.json`, `lng: 'en'`.
- Build: Vite + vite-plugin-pwa (generateSW). E2E via Playwright preview on :4173; no Supabase env vars in e2e.
- Product rules constraining this change: *calm, ad-free, no tracking*; *every asset carries a licence record* (fonts); *children never authenticate* (grown-up access must stay reachable from child home).

## Goals / Non-Goals

**Goals:**

- One token file that fully determines colour, type, spacing, radius, elevation — no hex or pixel values in components or component styles.
- Zero user-facing string literals in JSX; every visible string resolves from a locale file (en, ta).
- Scene content (objects, notes, art, positions) defined by data: `content/scene.manifest.json` + locale files + `ui.config.ts`.
- Five reusable components (`Button`, `ObjectTile`, `ParentPanel`, `TextField`, `Toast`) consumed by the restyled screens.
- Child home = illustrated scene with the interaction contract from the specs.
- Every acceptance criterion in `specs/*/spec.md` has an automated test.

**Non-Goals:** (beyond `proposal.md`)

- No Tailwind rewrite: utilities keep handling layout; tokens handle identity. No custom Tailwind theme beyond exposing token vars.
- No design tool exports / Storybook; the component tests + screenshots are the review surface.
- No Supabase-hosted manifest delivery — a later change swaps `getSceneManifest()`'s source.

## Decisions

### D1 — Token layer: plain CSS custom properties in `src/styles/tokens.css`

Imported once by `index.css`. Alternative considered: Tailwind 4 `@theme` (rejected: the grep-able single file is what the "stray colour literal" test and human review need; `@theme` can layer on later without moving tokens). Structure:

```css
:root {
  /* colour — named palette (source of truth, spec: approved palette values) */
  --color-sky:      #CFE8E4;
  --color-neem:     #4F8F3A;
  --color-soil:     #4A3224;
  --color-turmeric: #F2B632;
  --color-hibiscus:  #D94F7A;
  --color-slate:    #2B3A47;
  /* semantic surfaces/text (pairs chosen for AA — see contrast table) */
  --color-paper:        #FBF8F3;  /* parent surfaces */
  --color-surface:      var(--color-sky);   /* child surfaces */
  --color-text:         var(--color-slate); /* body on light */
  --color-text-warm:    var(--color-soil);  /* child headings on sky */
  --color-on-dark:      #FFFFFF;            /* labels on soil/slate fills */
  --color-danger:       color-mix(in srgb, var(--color-hibiscus) 50%, var(--color-soil));
                        /* destructive fill — white label ≈6.9:1 (hibiscus alone fails AA) */

  /* fluid type scale (clamp: min → fluid → max) */
  --font-child:  'Baloo Thambi 2', 'Noto Sans Tamil', sans-serif;
  --font-parent: 'Hind Madurai', 'Noto Sans Tamil', sans-serif;
  --text-xs:   clamp(0.75rem,  0.72rem + 0.15vw, 0.8125rem);
  --text-sm:   clamp(0.8125rem, 0.78rem + 0.2vw, 0.9375rem);
  --text-base: clamp(1rem,     0.96rem + 0.3vw, 1.125rem);
  --text-lg:   clamp(1.125rem, 1.05rem + 0.5vw, 1.375rem);
  --text-xl:   clamp(1.375rem, 1.2rem + 1vw,    1.75rem);
  --text-2xl:  clamp(1.75rem,  1.4rem + 2vw,    2.5rem);
  --text-3xl:  clamp(2.25rem,  1.7rem + 3vw,    3.5rem);

  /* spacing — 4px base */
  --space-1: 0.25rem;  --space-2: 0.5rem;   --space-3: 0.75rem;
  --space-4: 1rem;     --space-6: 1.5rem;   --space-8: 2rem;
  --space-12: 3rem;    --space-16: 4rem;

  /* radius — deliberately not one shape for everything */
  --radius-sm: 6px;      /* parent controls, plain UI */
  --radius-md: 14px;     /* parent panels */
  --radius-organic: 58% 42% 55% 45% / 45% 55% 45% 55%; /* child tags/tiles */
  --radius-round: 999px;

  /* elevation — exactly two (spec: ≤2 distinct shadows) */
  --shadow-1: 0 2px 10px rgb(43 58 71 / 0.14);  /* floating child elements */
  --shadow-2: 0 1px 3px rgb(43 58 71 / 0.10);   /* parent panels */

  /* focus — per-surface so the ring always contrasts (WCAG 2.4.11) */
  --focus-ring-color: var(--color-slate);
  --focus-ring: 3px solid var(--focus-ring-color);
  --focus-offset: 2px;
}
[data-surface='dark'] { --focus-ring-color: var(--color-sky); } /* soil/slate fills */
```

**Contrast table (ratios precomputed; the audit test re-verifies against rendered pixels):**

| fg | bg | ratio | allowed use |
|---|---|---|---|
| soil | sky | 9.2:1 | child body/heading text |
| slate | sky | 9.1:1 | body text |
| slate | paper | ~11.4:1 | all parent body text |
| white | soil | 11.9:1 | button labels on soil |
| white | slate | ~13.5:1 | parent primary button |
| neem | sky | 3.1:1 | borders, icons, large text only |
| hibiscus | sky | 3.05:1 | child highlights, large text only (child-side only) |
| turmeric | sky | 1.4:1 | decorative fills only — **never text** |

### D2 — Fonts: self-hosted OFL woff2, split by script

Baloo Thambi 2 (child) and Hind Madurai (parent), downloaded from the upstream Google Fonts repository (OFL licence), stored in `apps/web/public/fonts/`, served same-origin with `font-display: swap`. Each face is split into `latin` and `tamil` `unicode-range` subsets so a first load in English fetches only what it renders — this is the main lever keeping the 250KB budget honest. Licence records added to `content/licenses.md` (product rule: every asset carries a licence record). Alternative: `@fontsource` packages (rejected: adds npm deps for what is six static files).

### D3 — Typography application

`body` = Hind Madurai (parent default; also sign-in, guard, not-found — the "grown-up" surfaces). `ChildHome` root sets `--font-child`. No per-component font choices — screens decide, components inherit.

### D4 — Scene composition: inline SVG background + manifest-driven objects

The scene splits into (a) a background SVG (sky rect → hills → ground, inline, `viewBox`-scaled) carrying the rain layer, and (b) one art file per manifest object (`src/scene/art/*.svg`) resolved through an eager `import.meta.glob` registry — **no runtime fetch**, so everything bundles and works offline. Tappable objects are DOM `<button>`s (`ObjectTile`) positioned and sized from the manifest's `position`/`size` viewBox units, with ≥56px hit boxes, real focus order, and accessible names. Alternative: one monolithic SVG with native SVG buttons (rejected: the decision requires per-object art paths in the manifest, and SVG-native focus/hit-area behaviour is inconsistent across browsers).

### D5 — Time-of-day lighting: clock → data attribute → CSS vars

Pure function `getTimeBucket(date): 'morning' | 'day' | 'evening' | 'night'` (buckets 05–11, 11–17, 17–20, 20–05) runs on mount from `new Date()` (device clock — no network, no storage) and sets `data-time` on the scene root. Scene palette vars (`--scene-sky`, `--scene-light`, `--scene-ground`) are redeclared per attribute in `tokens.css`. Unit-test the function with fixed dates; Playwright `page.clock` covers the rendered mapping. Alternative: JS colour interpolation (rejected: untestable mush, unnecessary).

### D6 — Rain: CSS-only, runs once

A dedicated rain layer inside the SVG scene: CSS keyframes with `animation-iteration-count: 1`, layer removed (`hidden` state) on `animationend` (~3s). `prefers-reduced-motion: reduce` hides the layer at frame one and disables every other `animation`/`transition` via a global reduced-motion block. No JS animation loop, no Rive/Lottie (that stays out of scope).

### D7 — Data-driven scene: manifest, locales, config (user DECISION)

Nothing about the scene is hard-coded in components. Components contain structure and behaviour only.

**Manifest — `content/scene.manifest.json`** (repo-root `content/`, ships in the build ⇒ offline):

```json
{
  "version": 1,
  "objects": [
    {
      "id": "tree",
      "labelKey": "scene.tree.label",
      "noteKey": "scene.tree.note",
      "animation": "leaf-fall",
      "art": "tree.svg",
      "position": { "x": 6, "y": 46 },
      "size": { "w": 28, "h": 34 },
      "target": null
    },
    { "id": "kolam", "labelKey": "scene.kolam.label", "noteKey": "scene.kolam.note",
      "animation": "kolam-glow", "art": "kolam.svg",
      "position": { "x": 42, "y": 66 }, "size": { "w": 24, "h": 16 }, "target": null },
    { "id": "pond",  "labelKey": "scene.pond.label", "noteKey": "scene.pond.note",
      "animation": "pond-ripple", "art": "pond.svg",
      "position": { "x": 66, "y": 56 }, "size": { "w": 30, "h": 28 }, "target": null }
  ]
}
```

`position`/`size` are viewBox units, not CSS pixels. `target` stays `null` until the content change fills it with a route; a `null` target means "note only". Adding a fourth object = one manifest entry, no code change.

**Loader — `getSceneManifest()`** (`src/scene/getSceneManifest.ts`): the single access point; components never read the JSON directly. Today it reads the local file; a later change swaps the source to a Supabase table (public read, RLS) without touching components. The manifest is validated with a **zod** schema (`src/scene/sceneSchema.ts`) on first access:

- **development** (`import.meta.env.DEV`): invalid manifest → throw with a message naming the entry and field (fail loudly, red screen, clear text);
- **production**: invalid/missing entries are filtered out with a `console.warn`; valid objects still render;
- missing file entirely → empty object list, background scene only.

**Locales — `src/i18n/locales/<lang>/scene.json`** (en, ta): labels and notes only; shared app strings stay in `common.json`. Components receive keys (`labelKey`/`noteKey`), never text. The Tamil file carries `"needsReview": true`; a test asserts the flag exists in `ta` and is absent in `en`, and disappears only after native review. `i18n/index.ts` registers both namespace files; `lng` stays `'en'`.

**Behaviour numbers — `src/config/ui.config.ts`** (typed, documented, no literals in components):

```ts
export const uiConfig = {
  /** How long a scene note stays visible (spec: 2–4 s). */
  noteDurationMs: 3000,
  /** Activations closer together than this are ignored (spec: one note at a time). */
  throttleWindowMs: 400,
  /** Minimum hit area, child-facing (spec: ≥56 px). */
  minHitChildPx: 56,
  /** Minimum hit area, parent-facing (spec: ≥44 px). */
  minHitParentPx: 44,
} as const
```

JS reads `noteDurationMs`/`throttleWindowMs` directly; hit areas are exposed as CSS custom properties (`--hit-min-child`, `--hit-min-parent`) set once from `uiConfig` at app mount, so component CSS contains zero pixel values.

**Tap behaviour (unchanged from the brief):** local reaction only — play the object's animation, show its note from the locale file for `noteDurationMs`. No navigation, no routes, no stored state, no network or analytics calls.

### D8 — Component contracts

| Component | Key props | Behaviour & a11y | Token usage |
|---|---|---|---|
| `Button` | `variant: 'child' \| 'parent' \| 'danger'`, `size: 'child' \| 'parent'`, `disabled`, `onClick` | Real `<button>`; `size="child"` ⇒ min 56×56, `size="parent"` ⇒ min 44×44; focus ring via `--focus-ring` (ring colour inherits page context — light pages get the slate ring; a dark container sets `data-surface="dark"` on itself so descendants inherit the sky ring) | fills = soil/slate/danger (hibiscus–soil mix), labels = `--color-on-dark`, radius by side |
| `ObjectTile` | `id`, `labelKey`, `animation`, `position`, `size`, `art`, `onActivate` | Accessible name from `labelKey` (e.g. "Tamarind tree, stories"); Enter/Space activate (native button); ≥56px; plays `animation` once via `object-art--<name>` class, cleared on `animationend`, skipped entirely under reduced motion; owns its focus ring | transparent hit area containing the object art, positioned from manifest viewBox units; the note itself stays owned by `ChildHome` |
| `ParentPanel` | `title`, `children` | Plain section: paper bg, hairline border, no decorative flourish; heading in parent font | `--color-paper`, `--radius-md`, `--shadow-2` at most |
| `TextField` | `label`, `error`, `type`, form attrs | Label always visible (not placeholder-only); error text slot keeps consumer testids; input ≥44px | borders = slate, error = hibiscus (parent-side large/bold ok) |
| `Toast` | `message`, `anchor?`, `durationMs=3000` | `role="status"`, polite announce; anchored bubble (child note) or bottom strip (parent feedback); auto-dismiss; single instance per surface | `--shadow-1`, organic radius when anchored |

Existing screens consume these components; **every current `data-testid` stays on the same element/role** so test intent is untouched.

### D9 — Screens

#### Layout concept — child home wireframes

Mobile first (360 × ~640, the primary target):

```
┌──────────────────────────────────────────┐
│  Mannvaasam                              │  identity: Baloo Thambi 2,
│ ┌──────────────────────────────────────┐ │  --text-lg, soil on sky
│ │  ~~~~ sky (time-of-day token) ~~~~~~ │ │
│ │      .  .   rain .  .   .            │ │  scene block ≈52vh,
│ │   .     (plays once ≈3s)    .        │ │  inline SVG, viewBox-fit
│ │                                      │ │
│ │   🌳              ((( )))        〜〜 │ │  tree = left mid,
│ │  [ObjectTile]     [kolam]     [pond] │ │  kolam = centre front,
│ │   🍃 leaf-fall    glow      ripple   │ │  pond = right lower
│ │        ╭──────────────────────╮      │ │
│ │        │ note (one at a time, │      │ │  Toast bubble anchored to
│ │        │  3s, aria-live)      │      │ │  the tapped object,
│ │        ╰──────────────────────╯      │ │  never over 56px targets
│ └──────────────────────────────────────┘ │
│                                          │
│  Who's watching?                         │  --text-lg, parent font
│   ╭────────╮   ╭────────╮               │  profile tags: organic
│   │ Mila   │   │ Tara   │               │  radius, ≥56px, NOT
│   ╰────────╯   ╰────────╯               │  rounded cards
│                                          │
│      ·  Grown-up area  ·                │  muted link, ≥56px target
└──────────────────────────────────────────┘
        signed-out: scene stays, below it only
        "Ask a grown-up to sign in to pick a profile."
        (no profile tags, no error styling)
```

Tablet (768 × ~1024): same vertical order, scene gains width not height:

```
┌────────────────────────────────────────────────────────────┐
│  Mannvaasam                                                │
│ ┌────────────────────────────────────────────────────────┐ │
│ │                                                        │ │
│ │    🌳 〜〜〜            ☁  .  rain(once)  .       〜〜〜  │ │
│ │   [tree]      ((( kolam )))               [pond]      │ │  scene ≈46vh,
│ │                  ╭────────────────╮                    │ │  objects spaced
│ │                  │ anchored note  │                    │ │  across width
│ │                  ╰────────────────╯                    │ │
│ │                                                        │ │
│ │     ~~~~ sky / hills / ground layers ~~~~              │ │
│ └────────────────────────────────────────────────────────┘ │
│                                                            │
│              Who's watching?                               │  centred column
│        Mila (4-5)        Tara (6-7)                        │  tags in a row,
│                                                            │  generous spacing
│              ·   Grown-up area   ·                        │
└────────────────────────────────────────────────────────────┘
```

Parent area (either width — plain, muted, single column ≤640px, loose
two-column ≥768px):

```
┌──────────────────────────────────────────────┐
│  Grown-up area                       Sign out │  Hind Madurai, quiet
│ ┌ ParentPanel ──────────────────────────────┐ │
│ │  Child profiles                          │ │  paper bg, hairline
│ │  Mila (4-5)                     [Delete] │ │  border, --shadow-2
│ │  Tara (6-7)                     [Delete] │ │  at most
│ │  ─────────────────────────────────────── │ │
│ │  Nickname [ __________ ]  Age (•4-5 ○6-7)│ │  TextField + radios
│ │                            [ Add profile ]│ │  Button ≥44px
│ └──────────────────────────────────────────┘ │
│ ┌ ParentPanel ─ Language ── [ English ▾ ] ─┐ │
│ ┌ ParentPanel ─ Danger zone ───────────────┐ │
│ │  Type DELETE to confirm                  │ │  hibiscus used only for
│ │  [ DELETE ] (disabled)   [ Cancel ]      │ │  destructive affordance
│ └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

#### Screen composition

- `ChildHome`: scene block (~52vh mobile) → "Who's watching?" profile tags (organic radius, ≥56px, **not** rounded cards) → muted "Grown-up area" link (≥56px target, `nav.parentArea` key kept — offline e2e clicks it by name). Signed-out shows only scene + calm `need-parent` text.
- `ParentArea`: `ParentPanel` sections (profiles, language, danger zone), muted paper background, `Button`/`TextField` throughout, sign-out as quiet button. Layout single column ≤640px, loose two-column at ≥768px.
- `SignInScreen` / `RequireAuth` loading / `NotFound`: parent font, paper surface, same controls.

### D10 — Screenshots & review loop

`tests/e2e/screenshots.spec.ts` loads each screen at 360/768/1280 (`setViewportSize`) and writes PNGs to `screenshots/` (gitignored). Signed-in parent states need a session: the preview build is created with **fake local env vars** (`VITE_SUPABASE_URL=http://127.0.0.1:54321`, dummy anon key — no real project, no traffic leaves the machine) and Playwright `page.route()` intercepts `/auth/v1/*` + `/rest/v1/*` with canned responses. Fallback if interception proves brittle: capture signed-out states only and append signed-in captures to the existing deferred-live checklist. **Working agreement (per brief): after each apply task I run the relevant screenshots, critique them against this design and the brief, and fix what looks off before the next task.**

### D11 — Weight budget gate

The budget lives in data: `budget.json` at the repo root (`{ "firstLoadGzipBytes": 256000 }` — 250 KB). `scripts/measure-weight.mjs` reads it, sums gzip sizes of `dist/index.html`, all JS/CSS referenced by it, and the woff2 files actually fetched at first load (latin subsets); fails if over the declared value. The weight test imports the same value — no number is repeated in code. Measured on the production build during verification; if over budget the levers are: narrower font subsetting, code-splitting the Supabase auth stack (dynamic import behind `/parent`), trimming the i18n bundle.

### D12 — Quality gate: hard-coded-scan, token scan, locale coverage

Three automated checks join `npm run check` (all deterministic, no network):

1. **No user-facing literals in JSX** — `eslint.config.js` adds `eslint-plugin-i18next`'s `no-literal-string` rule (user-mandated), configured to flag string literals in JSX text and human-facing attributes (aria-label, title, placeholder, alt) while allowing structural values (`data-testid`, `href`, `type`, `role`, `className`, `name`). **Risk:** the plugin predates ESLint 10's flat config — if it fails to load, fall back to a small in-repo custom rule using ESLint's public rule API with the same effect; acceptance is "lint fails on a user-facing literal in JSX", plugin optional.
2. **Token scan** — `scripts/check-tokens.mjs` scans `src/components/**` and route files for hex colours (`#rgb`, `#rrggbb`) and raw `\d+px` values; the only allowlisted source is `tokens.css` (and `ui.config.ts` for the intentional min-hit numbers). A fixture test feeds a bad file and asserts failure.
3. **Locale/manifest coverage** — a Vitest test loads `scene.manifest.json`, every supported locale's `scene.json` + `common.json`, and asserts: every `labelKey`/`noteKey` resolves in every locale; `ta/scene.json` carries `needsReview: true` and `en` does not.

**File layout (new files this change):**

```
content/scene.manifest.json                      # scene objects (data)
budget.json                                      # 250 KB gate value
scripts/measure-weight.mjs                       # reads budget.json
scripts/check-tokens.mjs                         # hex/px scan
apps/web/src/config/ui.config.ts                 # behaviour numbers
apps/web/src/styles/tokens.css                   # design tokens (only hex/px source)
apps/web/src/scene/{sceneSchema.ts, getSceneManifest.ts, SceneRenderer.tsx, SceneObject.tsx}
apps/web/src/scene/art/{tree,kolam,pond}.svg     # object art referenced by manifest
apps/web/src/i18n/locales/{en,ta}/scene.json     # labels + notes (ta: needsReview)
apps/web/public/fonts/*.woff2                    # OFL subsets, licence in content/licenses.md
tests/e2e/{scene,screenshots}.spec.ts
```

## Risks / Trade-offs

- [Budget overrun: current React+supabase-js bundle plus two Tamil-capable fonts] → latin/tamil unicode-range split (D2), early measurement task, code-split auth as fallback lever (D11).
- [Signed-in screenshot interception brittle against supabase-js internals] → documented fallback to signed-out captures + deferred live list (D10); no product code changes either way.
- [Scene SVG hand-drawn by code, may look crude on first pass] → iterate in the apply-time critique loop; keep art grouped and token-driven so palette fixes are one-line.
- [Contrast failures on scene-internal art text (if any)] → rule: no text inside SVG art; all copy is DOM text audited by the contrast test.
- [Rename misses a hidden string (SW cache name, meta description)] → exhaustive grep task + PWA manifest assertions in tests.
- [Reduced-motion global block accidentally killing functional transitions (e.g. toast fade)] → keep essential state changes instant under reduced motion; only decorative motion is disabled — asserted per spec scenario.
- [New dependencies `zod` + `eslint-plugin-i18next` (user-mandated)] → recorded in proposal Impact; if the plugin breaks under ESLint 10 flat config, the in-repo custom rule fallback (D12.1) satisfies the same spec scenario.
- [`content/scene.manifest.json` lives outside the Vite root] → add `content/` to `server.fs.allow` in the Vite config (dev only); the JSON is statically imported so it bundles into `dist` — offline guarantee unaffected.
- [Manifest/art add ~1–2KB to first load] → measured by the budget gate; SVGs are small, art is shared with the scene background.

## Migration Plan

No data or API migration. PWA users receive the redesign through the existing update prompt (`registerType: 'prompt'`); old caches age out per current service-worker behaviour. Rollback = revert commit.

## Open Questions

None — name, budget, interaction contract, screenshot strategy and the "nothing hard-coded in components" decision (manifest + locales + `ui.config` + `budget.json` + lint/token gates) were confirmed by the user before implementation begins.
