import { expect, test } from '@playwright/test'

test('hero animates normally and is still under reduced motion', async ({
  browser,
}) => {
  const normal = await browser.newPage()
  await normal.goto('/en')
  await expect(normal.getByTestId('hero')).toBeVisible({ timeout: 30_000 })
  const anim = await normal
    .locator('.wv-hero__orbit span')
    .first()
    .evaluate((el) => getComputedStyle(el).animationName)
  expect(anim).not.toBe('none')
  await normal.close()

  const ctx = await browser.newContext({ reducedMotion: 'reduce' })
  const calm = await ctx.newPage()
  await calm.goto('/en')
  await expect(calm.getByTestId('hero')).toBeVisible({ timeout: 30_000 })
  const calmAnim = await calm
    .locator('.wv-hero__orbit span')
    .first()
    .evaluate((el) => getComputedStyle(el).animationName)
  expect(calmAnim).toBe('none')
  await ctx.close()
})
