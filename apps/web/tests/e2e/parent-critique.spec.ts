import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const outDir = join(tmpdir(), 'opencode', 'parent-critique')
const viewports = [
  { name: 'mobile-360', width: 360, height: 740 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 900 },
]
const screens = [
  { path: '/parent', testId: 'sign-in', name: 'sign-in', minTargets: 3 },
]

function hexToRgb(hex: string): string {
  const parts = hex.replace('#', '').match(/../g) ?? []
  return `rgb(${parts.map((part) => parseInt(part, 16)).join(', ')})`
}

test.beforeAll(() => {
  mkdirSync(outDir, { recursive: true })
})

for (const viewport of viewports) {
  for (const screen of screens) {
    test(`${screen.name} critique @ ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      })
      await page.goto(screen.path)
      await expect(page.getByTestId(screen.testId)).toBeVisible()

      const probe = await page.evaluate((testId) => {
        const rootStyle = getComputedStyle(document.documentElement)
        const minHit = parseFloat(
          rootStyle.getPropertyValue('--hit-min-parent'),
        )
        const parentFont = rootStyle
          .getPropertyValue('--font-parent')
          .split(',')[0]!
          .replace(/['"]/g, '')
          .trim()
        const paper = rootStyle.getPropertyValue('--color-paper').trim()

        const root = document.querySelector(`[data-testid="${testId}"]`)!
        const targets = Array.from(
          root.querySelectorAll('button, a[href], input, select'),
        )
        const undersized = targets
          .map((el) => {
            const rect = el.getBoundingClientRect()
            return {
              name:
                el.getAttribute('data-testid') ??
                el.textContent?.trim() ??
                el.tagName,
              w: Math.round(rect.width),
              h: Math.round(rect.height),
            }
          })
          .filter((t) => t.w < minHit - 0.5 || t.h < minHit - 0.5)

        const heading = root.querySelector('h1')!
        return {
          undersized,
          targetCount: targets.length,
          headingFont: getComputedStyle(heading).fontFamily,
          parentFont,
          bodyBg: getComputedStyle(document.body).backgroundColor,
          paper,
          horizontalOverflow:
            document.documentElement.scrollWidth > window.innerWidth + 1,
        }
      }, screen.testId)

      await page.screenshot({
        path: join(outDir, `${screen.name}-${viewport.name}.png`),
        fullPage: true,
      })

      expect(probe.undersized, JSON.stringify(probe.undersized)).toEqual([])
      expect(probe.targetCount).toBeGreaterThanOrEqual(screen.minTargets)
      expect(probe.headingFont).toContain(probe.parentFont)
      expect(probe.bodyBg).toBe(hexToRgb(probe.paper))
      expect(probe.horizontalOverflow).toBe(false)
    })
  }
}
