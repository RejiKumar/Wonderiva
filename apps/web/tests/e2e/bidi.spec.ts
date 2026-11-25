import { expect, test } from '@playwright/test'

// I18N-3: content text carries its own language/direction, independent of the interface language.
// Card order is not deterministic (random seed ids), so select cards by their content language.
test('English content in an Arabic UI stays left-to-right; Arabic content is right-to-left', async ({
  page,
}) => {
  await page.goto('/ar/stories')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByTestId('content-card').first()).toBeVisible()

  const en = page.locator('.wv-card__title[lang="en"]').first()
  await expect(en).toHaveAttribute('dir', 'ltr')
  const ar = page.locator('.wv-card__title[lang="ar"]').first()
  await expect(ar).toHaveAttribute('dir', 'rtl')

  // Interface chips keep the interface direction (no forced dir on the chip row).
  await expect(
    page.getByTestId('content-card').first().locator('.wv-chips'),
  ).not.toHaveAttribute('dir', /.+/)
})
