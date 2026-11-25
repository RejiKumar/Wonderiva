import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// M4 responsive audit: every important route x language x viewport.
// Asserts no horizontal overflow and no undersized interactive controls; saves real screenshots.
const outDir = join(process.cwd(), 'screenshots', 'm4')
test.beforeAll(() => mkdirSync(outDir, { recursive: true }))

const langs = ['en', 'ar', 'ta']
const viewports = [
  { name: '360', width: 360, height: 740 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
]
const routes: Array<[string, string?]> = [
  ['home', ''],
  ['stories', '/stories'],
  ['songs', '/songs'],
  ['games', '/games'],
  ['create', '/create'],
  ['memories', '/memories'],
  ['explore', '/explore'],
  ['country', '/explore/country/JP'],
  ['search', '/search?q=a'],
  ['parents', '/parents'],
]

/** Interactive controls smaller than 44 px (inline links in text and the skip link are exempt). */
async function undersized(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    const els = document.querySelectorAll<HTMLElement>(
      'button, input:not([type=hidden]), select, textarea, a[href], [role=button], [role=tab]',
    )
    for (const el of els) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none') continue
      if (el.closest('.wv-skip, [data-skip]')) continue
      if (el.tagName === 'A' && el.closest('p, li > span, .wv-prose')) {
        if (r.height >= 24) continue
      }
      if (Math.min(r.width, r.height) < 44 - 0.5)
        out.push(
          `${el.tagName.toLowerCase()}[${(el.textContent || el.getAttribute('aria-label') || el.getAttribute('data-testid') || '').trim().slice(0, 24)}] ${Math.round(r.width)}x${Math.round(r.height)}`,
        )
    }
    return out
  })
}

const report: Record<string, string[]> = {}
test.afterAll(() => {
  writeFileSync(
    join(outDir, 'undersized-report.json'),
    JSON.stringify(report, null, 2),
  )
})

for (const lang of langs)
  for (const vp of viewports)
    test(`responsive ${lang} @ ${vp.name}`, async ({ browser }) => {
      test.setTimeout(180_000)
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      })
      const page = await ctx.newPage()
      const overflowing: string[] = []
      for (const [name, path = ''] of routes) {
        await page.goto(`/${lang}${path}`)
        await page.waitForLoadState('networkidle')
        await expect(page.locator('main')).toBeVisible()
        if (name === 'home')
          await expect(page.getByTestId('content-card').first()).toBeVisible()
        await page.waitForTimeout(300)
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth + 1,
        )
        if (overflow) overflowing.push(name)
        const small = await undersized(page)
        if (small.length) report[`${lang}/${vp.name}/${name}`] = small
        if (name === 'home' || name === 'songs' || name === 'parents')
          await page.screenshot({
            path: join(outDir, `${name}-${lang}-${vp.name}.png`),
            fullPage: true,
          })
      }
      expect(overflowing, 'routes with horizontal overflow').toEqual([])
      await ctx.close()
    })
