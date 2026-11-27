import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { signIn } from './helpers'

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

// Signed-in grown-up area (fake local session): localized, RTL-aware, no overflow, 44 px targets.
const area = ['ar', 'ta', 'ml', 'hi', 'es', 'fr', 'ja', 'zh'].map((locale) => ({
  locale,
  dir: locale === 'ar' ? 'rtl' : 'ltr',
  heading: (
    JSON.parse(
      readFileSync(
        join(process.cwd(), 'src/i18n/locales', locale, 'common.json'),
        'utf8',
      ),
    ) as { parentArea: { profiles: string } }
  ).parentArea.profiles,
}))
for (const c of area)
  for (const vp of [
    { name: 'mobile', width: 360, height: 740 },
    { name: 'desktop', width: 1280, height: 800 },
  ])
    test(`signed-in grown-up area is localized for ${c.locale} @ ${vp.name}`, async ({
      browser,
    }) => {
      const ctx = await browser.newContext({
        locale: c.locale,
        viewport: { width: vp.width, height: vp.height },
      })
      const page = await ctx.newPage()
      await signIn(page)
      await expect(page.locator('html')).toHaveAttribute('dir', c.dir)
      await expect(page.getByText(c.heading).first()).toBeVisible()
      await expect(page.getByText('Mila')).toBeVisible()
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        ),
      ).toBe(false)
      const small = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            'button, input, select, a[href]',
          ),
        ]
          // A radio/checkbox is operated through its label, so the label is the touch target.
          .map(
            (e) =>
              [e, (e.closest('label') ?? e).getBoundingClientRect()] as const,
          )
          .filter(([, r]) => r.width > 0 && Math.min(r.width, r.height) < 43.5)
          .map(
            ([e, r]) =>
              `${e.tagName}#${e.getAttribute('data-testid') ?? e.className} ${Math.round(r.width)}x${Math.round(r.height)}`,
          ),
      )
      expect(small).toEqual([])
      await page.screenshot({
        path: join(outDir, `area-${c.locale}-${vp.name}.png`),
        fullPage: true,
      })
      await ctx.close()
    })

// NFR-4: on narrow screens every control in the grown-up area shows its whole label. A page-level
// overflow check alone misses a button whose text spills out of its own box.
for (const locale of ['en', ...area.map((c) => c.locale)])
  for (const width of [320, 360])
    test(`grown-up area buttons are not clipped: ${locale} @ ${width}px`, async ({
      browser,
    }) => {
      const ctx = await browser.newContext({
        locale,
        viewport: { width, height: 800 },
      })
      const page = await ctx.newPage()
      await signIn(page)
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await page.getByTestId('delete-profile').click() // opens the second button row
      await expect(page.getByTestId('delete-confirm')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll('button')]
          .filter(
            (b) =>
              b.scrollWidth > b.clientWidth + 1 ||
              b.scrollHeight > b.clientHeight + 1,
          )
          .map(
            (b) =>
              `${b.dataset.testid} box ${b.clientWidth} content ${b.scrollWidth}`,
          ),
      )
      expect(clipped).toEqual([])
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBe(0)
      await ctx.close()
    })

test('grown-up can switch the interface to Arabic from the account language setting', async ({
  page,
}) => {
  await page.route('**/rest/v1/parents**', (r) =>
    r.fulfill({ status: 204, body: '' }),
  )
  await signIn(page)
  await page.getByTestId('language-select').selectOption('ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByText('ملفات الأطفال').first()).toBeVisible()
  await expect(page.getByTestId('language-select')).toHaveValue('ar')
})
