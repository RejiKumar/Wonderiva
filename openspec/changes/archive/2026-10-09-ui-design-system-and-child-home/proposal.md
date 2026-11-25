# Proposal: UI Design System and Child Home

## Why

The app is functional but visually generic — identical rounded cards, no identity, child home a plain text list. It misses the promised calm Tamil-nostalgia experience, and hard-coded copy and presentation makes redesign and content growth expensive.

## What Changes

- **BREAKING (display):** product renamed **Thinnai Kids → Mannvaasam** — i18n title, PWA manifest, document title, README, expected strings in tests (test intent unchanged).
- **Scene objects become data:** `content/scene.manifest.json` defines every tappable object (id, labelKey, noteKey, animation, art, position/size, `target: null` until content arrives) — a fourth object is a data entry, zero code change. `getSceneManifest()` validates it with zod: dev fails loudly, prod skips invalid entries. The manifest ships in the build (offline); later swapped to Supabase without touching components.
- **No hard-coded text:** all strings live in locale files (`en`, `ta` scene namespaces); components use keys only; Tamil carries `needsReview: true` until native review. A lint rule fails the build on JSX string literals.
- **No hard-coded visuals:** design tokens as CSS variables — one source of truth for colour, fluid type, spacing, radius, elevation; no hex or pixel values in components.
- **Behaviour is configuration:** note duration, throttle window and minimum hit areas in typed `src/config/ui.config.ts`; page budget in `budget.json`.
- Self-hosted fonts (Baloo Thambi 2, Hind Madurai, subset woff2, no CDN); components `Button`, `ObjectTile`, `ParentPanel`, `TextField`, `Toast`.
- Child home becomes an illustrated village scene: time-of-day sky from the device clock, one rain moment, then stillness; taps give local reactions only (animation + 2–4s note — no navigation, network, or storage).
- Parent area restyled calm/muted; gates: 56px/44px targets, WCAG AA, visible focus, no h-scroll at 360/768/1280, reduced-motion, ≤250KB, screenshots at all three widths.

Contracts and wireframes in `design.md`; testable acceptance criteria in the capability specs.

## Capabilities

### New Capabilities
- `ui-design-system`: tokens, typography, component contracts, data-driven strings/config, quality gates, accessibility/layout/weight criteria, identity.
- `child-home`: scene composition, time-of-day lighting, rain moment, manifest-driven objects and notes, validation behaviour, reduced-motion.

### Modified Capabilities
None — routes, auth, data and parent-account requirements are unchanged.

## Non-goals

- No route, business-logic, auth, data or test-intent changes.
- No story/game/rhyme content screens (tap notes only); no Supabase-hosted manifest (later change swaps the loader source).
- No audio; no language switcher (Tamil stored for review, UI stays English); no dark mode; no Rive/Lottie/icon/CDN dependencies.

## Assumptions

1. Rename to Mannvaasam — **confirmed**.
2. First-load budget ≤250KB gzip — **confirmed**, declared in `budget.json`.
3. Scene taps are local-only (one note at a time, `aria-live`, reduced-motion drops animation).
4. Time-of-day lighting reads the device clock only — no network, no storage.
5. New dev deps **zod** and **eslint-plugin-i18next** are user-mandated, exempt from the no-new-deps rule.

Scene taps produce zero network or analytics requests (calm, ad-free, no tracking).

## Impact

`apps/web` (tokens, fonts, components, restyled routes, i18n split, eslint config, tests, screenshots), new `content/scene.manifest.json`, `budget.json` + weight/token scripts, `content/licenses.md`. New dev deps: `zod`, `eslint-plugin-i18next`. No backend, Supabase or runtime-behaviour changes.
