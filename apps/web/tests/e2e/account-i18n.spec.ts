import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

// I18N-3 / MOD-PARENT: the grown-up account (/parent) follows the visitor's language, incl. RTL.
const outDir = join(process.cwd(), 'screenshots', 'm3-account')
test.beforeAll(() => mkdirSync(outDir, { recursive: true }))

const cases = [
  { locale: 'ar', dir: 'rtl', heading: 'تسجيل الدخول' },
  { locale: 'ta', dir: 'ltr', heading: 'உள்நுழை' },
  { locale: 'ja', dir: 'ltr', heading: 'ログイン' },
]

for (const c of cases)
  for (const vp of [
    { name: 'mobile', width: 360, height: 740 },
    { name: 'desktop', width: 1280, height: 800 },
  ])
    test(`sign-in is localized for ${c.locale} @ ${vp.name}`, async ({
      browser,
    }) => {
      const ctx = await browser.newContext({
        locale: c.locale,
        viewport: { width: vp.width, height: vp.height },
      })
      const page = await ctx.newPage()
      await page.goto('/parent')
      await expect(page.getByTestId('sign-in')).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', c.locale)
      await expect(page.locator('html')).toHaveAttribute('dir', c.dir)
      await expect(page.getByRole('heading', { name: c.heading })).toBeVisible()
      // No horizontal scroll at this width.
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      )
      expect(overflow).toBe(false)
      await page.screenshot({
        path: join(outDir, `sign-in-${c.locale}-${vp.name}.png`),
        fullPage: true,
      })
      await ctx.close()
    })
