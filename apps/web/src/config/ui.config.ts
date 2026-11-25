/**
 * Behaviour numbers for the UI (design D7). Components read these —
 * never literals. Changing a value here changes behaviour with no
 * component edits (spec: configuration drives behaviour).
 */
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

export type UiConfig = typeof uiConfig

/**
 * Publishes the hit-area sizes as CSS custom properties on the document
 * root. Runs once at app module load; component CSS reads
 * `var(--hit-min-child)` / `var(--hit-min-parent)` with no px literals.
 */
export function applyUiConfigCssVars(
  root: HTMLElement = document.documentElement,
): void {
  root.style.setProperty('--hit-min-child', `${uiConfig.minHitChildPx}px`)
  root.style.setProperty('--hit-min-parent', `${uiConfig.minHitParentPx}px`)
}
