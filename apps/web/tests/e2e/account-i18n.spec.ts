import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { signIn } from './helpers'
import { accountRow } from './language'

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

test('grown-up can switch the interface to Arabic from the account language setting', async ({
  page,
}) => {
  // The account holds no choice: nothing but the selector can bring Arabic.
  const account = await accountRow(page, {
    language: 'en',
    language_selected_at: null,
  })
  await signIn(page)
  await expect.poll(() => account.reads()).toBeGreaterThan(0)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await page.getByTestId('language-select').selectOption('ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(page.getByText('ملفات الأطفال').first()).toBeVisible()
  await expect(page.getByTestId('language-select')).toHaveValue('ar')
  await expect(page.getByTestId('language-saved')).toBeVisible()
  expect(account.writes).toEqual(['ar'])
})
