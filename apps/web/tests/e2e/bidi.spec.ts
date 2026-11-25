import { expect, test } from '@playwright/test'

// I18N-3: content text carries its own language/direction, independent of the interface language.
test('English content in an Arabic UI keeps left-to-right text; Arabic content is RTL', async ({
  page,
}) => {
  await page.goto('/ar/stories')
  const card = page.getByTestId('content-card').first()
  await expect(card).toBeVisible()
  const title = card.locator('.wv-card__title')
  await expect(title).toHaveAttribute('dir', 'ltr')
  await expect(title).toHaveAttribute('lang', 'en')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  // Interface chips stay in the interface direction.
  await expect(card.locator('.wv-chips')).not.toHaveAttribute('dir', 'ltr')

  await page.getByTestId('filter-content-language').selectOption('ar')
  const arCard = page.getByTestId('content-card').first()
  await expect(arCard.locator('.wv-card__title')).toHaveAttribute('dir', 'rtl')
})
