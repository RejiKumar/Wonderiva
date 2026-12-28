# Design system — "A Universe of Wonder"

Direction: magical, immersive, playful, premium, inclusive. A deep indigo night sky with aurora/sun accents; rounded organic shapes; gentle floating motion.

## Tokens (single source: `apps/web/src/styles/tokens.css`; gates forbid hex/px elsewhere)
| Token | Use |
|---|---|
| `--wv-bg`, `--wv-bg-2` | page background (radial) |
| `--wv-surface`, `--wv-surface-2`, `--wv-line` | cards, panels, borders |
| `--wv-text` (≈15:1 on bg), `--wv-muted` (≈9:1) | text |
| `--wv-sun` + `--wv-ink` | primary action and active nav (ink on sun ≈11:1) |
| `--wv-aurora` + `--wv-ink` | pressed/selected state |
| `--wv-violet`, `--wv-coral` | decoration, sample badge (ink text) |
| `--wv-danger`, `--wv-ok` | error / success text on dark |
| `--text-xs…3xl`, `--space-*`, `--shadow-*` | shared scales; `--text-3xl` is the display size (32px on a phone to 48px), `--text-2xl` the headline (28px) |
| `--radius-sm` 6px, `-default` 12px, `-md` 14px, `-lg` 16px (content cards), `-xl` 24px, `-round` | shapes: pills for buttons, chips and badges |
| `--wv-dur-state` 150ms, `--wv-dur-card` 200ms, `--wv-dur-page` 350ms, `--wv-ease-card` | motion |
| `--font-ui` | per-language stack set at runtime |
| `--hit-min-child` (56px), `--hit-min-parent` (44px) | minimum targets (ui.config.ts) |

## Components (`wonderiva.css`)
`wv-btn` (primary/ghost/small, pressed), `wv-card` (thumbnail, title, 2-line description, chips: type, ages, language, sample), `wv-rail`, `wv-grid`, `wv-tile` (countries/sections), `wv-filters`, `wv-panel`, `wv-reader`, `wv-memory`/`wv-pad`/`wv-numbers` (games), `wv-canvas`/`wv-swatch` (create), `wv-dialog`, `wv-note`, `wv-status` (loading/empty/error), header/nav/skip link/footer.

## Layout & responsive
Container max 74rem (`--wv-container`), page margin 1.25rem, 1.5rem from 48rem (`--wv-margin`); grids `auto-fill` (13rem min); rails scroll-snap horizontally; header wraps. Verified at 360/768/1280 (no horizontal scroll).

## States
Loading `role=status`; error `role=alert` + Try again; empty with explanatory text; fallback-language note; disabled buttons.

## Motion
Hero star twinkle + floating emoji, card lift, page fade, reader art float, memory-card transition. All disabled under `prefers-reduced-motion` (global rule + component rule; e2e verified).

## Accessibility
Skip link; landmarks; focus moves to `<main>` on navigation; visible 3px sun focus ring; axe-core WCAG 2.2 A/AA clean on 12 page states incl. Arabic/Tamil; targets ≥ 44px (child controls ≥ 56px via `.wv-btn`); text resize 200% tested; `aria-live` for game/search feedback; canvas has a text alternative and download, colouring regions are keyboard operable.

## Brand
Wordmark "WONDER" (never translated) with sun→aurora gradient text; tagline localized. No separate logo artwork exists yet (owner/design decision).
