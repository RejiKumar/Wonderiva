import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { signIn } from './helpers'

// NFR-4 / ACC-5 / I18N: the grown-up area on narrow screens, in every language. Runs in all three engines.
const LOCALES = ['en', 'ta', 'ml', 'hi', 'ar', 'es', 'fr', 'ja', 'zh']
const strings = (locale: string) =>
  JSON.parse(
    readFileSync(
      join(process.cwd(), 'src/i18n/locales', locale, 'common.json'),
      'utf8',
    ),
  ) as {
    account: { typeDelete: string; deletePrompt: string }
    parentArea: { languageSaved: string; languageNotSaved: string }
  }

for (const locale of LOCALES)
  for (const width of [320, 360])
    test(`grown-up area fits and the delete box works: ${locale} @ ${width}px`, async ({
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

      // Every control shows its whole label. A page-level overflow check alone misses a button whose
      // text spills out of its own box.
      const clipped = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            'h1, h2, h3, p, label, span, button',
          ),
        ]
          .filter(
            (e) =>
              e.clientWidth > 0 &&
              (e.scrollWidth > e.clientWidth + 1 ||
                (e.tagName === 'BUTTON' &&
                  e.scrollHeight > e.clientHeight + 1)),
          )
          .map(
            (e) =>
              `${e.tagName} ${e.dataset.testid ?? ''} box ${e.clientWidth} content ${e.scrollWidth}`,
          ),
      )
      expect(clipped).toEqual([])
      const noSidewaysScroll = () =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        )
      expect(await noSidewaysScroll()).toBe(0)

      // The instruction and the label carry the meaning, in the visitor's language.
      const input = page.getByTestId('delete-account-input')
      const t = strings(locale).account
      await expect(page.getByLabel(t.typeDelete)).toHaveCount(1)
      await expect(page.getByText(t.deletePrompt)).toBeVisible()
      expect(t.typeDelete).toContain('DELETE')

      // The placeholder is the exact word to type, and it fits.
      await expect(input).toHaveAttribute('placeholder', 'DELETE')
      const spare = await input.evaluate((el: HTMLInputElement) => {
        const s = getComputedStyle(el)
        const c = document.createElement('canvas').getContext('2d')!
        c.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
        const room =
          el.clientWidth -
          parseFloat(s.paddingLeft) -
          parseFloat(s.paddingRight)
        return room - c.measureText(el.placeholder).width
      })
      expect(spare).toBeGreaterThan(0)

      // Usable: large enough to touch, only the exact word enables deletion, cancel clears it.
      const box = (await input.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(43.5)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      const remove = page.getByTestId('delete-account')
      const cancel = page.getByTestId('cancel-account-delete')
      await expect(remove).toBeDisabled()
      for (const wrong of ['delete', 'DELET', 'DELETE ']) {
        await input.fill(wrong)
        await expect(remove).toBeDisabled()
      }
      await input.fill('DELETE')
      await expect(input).toHaveValue('DELETE')
      await expect(remove).toBeEnabled()
      for (const button of [remove, cancel]) {
        await button.scrollIntoViewIfNeeded()
        await expect(button).toBeInViewport({ ratio: 1 })
      }
      expect(await noSidewaysScroll()).toBe(0)
      await cancel.click()
      await expect(input).toHaveValue('')
      await expect(remove).toBeDisabled()

      // ACC-4: a save the server does not confirm is reported in the visitor's language and undone.
      const other = locale === 'en' ? 'fr' : 'en'
      let confirmed = false
      await page.route('**/rest/v1/parents**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          // an update that matched no row answers 200 with an empty list
          body: JSON.stringify(
            confirmed ? [{ id: 'parent-1', language: other }] : [],
          ),
        }),
      )
      const language = page.getByTestId('language-select')
      await expect(language).toHaveValue(locale)
      await language.selectOption(other)
      await expect(page.getByTestId('language-error')).toHaveText(
        strings(locale).parentArea.languageNotSaved,
      )
      await expect(language).toHaveValue(locale)
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.getByTestId('language-saved')).toHaveCount(0)
      expect(await noSidewaysScroll()).toBe(0)

      confirmed = true
      await language.selectOption(other)
      await expect(page.getByTestId('language-saved')).toHaveText(
        strings(other).parentArea.languageSaved,
      )
      await expect(language).toHaveValue(other)
      await expect(page.getByTestId('language-error')).toHaveCount(0)
      expect(await noSidewaysScroll()).toBe(0)
      await ctx.close()
    })
