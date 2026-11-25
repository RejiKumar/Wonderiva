import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyUiConfigCssVars, uiConfig } from './ui.config'

const repoRoot = join(process.cwd(), '..', '..')

describe('ui configuration (D7)', () => {
  it('documents the agreed behaviour numbers', () => {
    expect(uiConfig.noteDurationMs).toBe(3000)
    expect(uiConfig.noteDurationMs).toBeGreaterThanOrEqual(2000)
    expect(uiConfig.noteDurationMs).toBeLessThanOrEqual(4000)
    expect(uiConfig.throttleWindowMs).toBeGreaterThan(0)
    expect(uiConfig.minHitChildPx).toBeGreaterThanOrEqual(56)
    expect(uiConfig.minHitParentPx).toBeGreaterThanOrEqual(44)
  })

  it('exports hit areas as CSS custom properties', () => {
    const root = document.createElement('div')
    applyUiConfigCssVars(root)
    expect(root.style.getPropertyValue('--hit-min-child')).toBe(
      `${uiConfig.minHitChildPx}px`,
    )
    expect(root.style.getPropertyValue('--hit-min-parent')).toBe(
      `${uiConfig.minHitParentPx}px`,
    )
  })

  it('budget.json is the single declared page-weight budget', () => {
    const budget = JSON.parse(
      readFileSync(join(repoRoot, 'budget.json'), 'utf8'),
    )
    expect(budget.firstLoadGzipBytes).toBe(256000)
    expect(Number.isInteger(budget.firstLoadGzipBytes)).toBe(true)
  })
})
